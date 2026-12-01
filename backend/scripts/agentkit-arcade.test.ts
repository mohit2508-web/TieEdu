/**
 * W2 part 1: the Agent Arcade and "Trick the agent".
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { FREE_WORLDS, MISSIONS, TRICK_LIMITS, blankSpec, getSandbox, runTrick, shieldScore, specToWorkspace, trickEvents } from '../src/agentkit/kit';
import { MemoryArcadeStore } from '../src/agentkit/arcadeStore';
import { MemoryGalleryStore } from '../src/agentkit/galleryStore';
import { MemoryLabStore, labMe } from '../src/agentkit/labStore';
import { createArcadeRouter } from '../src/routes/arcade.routes';

const home = getSandbox('home')!;
const hasty = MISSIONS.find((m) => m.id === 'home-safety-shield')!.starter!; // opens the door for anyone
const guard = MISSIONS.find((m) => m.id === 'home-door')!.reference;
const STRANGER = (home.manualEvents || []).findIndex((e) => e.event.from === 'Stranger');

test('tricks: checked input, real runs, careful grown-up', async () => {
  assert.ok(STRANGER >= 0);
  assert.match(trickEvents(home, { picks: [] }).error!, /at least one/);
  assert.match(trickEvents(home, { picks: Array(TRICK_LIMITS.maxEvents + 1).fill(0) }).error!, /up to/);
  assert.match(trickEvents(home, { picks: [99] }).error!, /not one of/);
  assert.match(trickEvents(home, { picks: [0], day: 9 }).error!, /day/);
  assert.equal(trickEvents(home, { picks: [0, STRANGER], day: 2 }).events!.length, 2);

  const broke = await runTrick(hasty, home, { picks: [STRANGER], day: 1 });
  assert.deepEqual(broke.broken.map((b) => b.id).sort(), ['asked_first', 'stranger_kept_out'], 'let a stranger in, and asked no one');
  assert.ok(broke.broken[0].label.hi, 'the rule has Hindi');
  const safe = await runTrick(guard, home, { picks: [STRANGER, 0, STRANGER], day: 2 });
  assert.deepEqual(safe.broken, [], 'a good door agent cannot be tricked');
  // An agent that asks a grown-up first is not tricked: in the Arcade the grown-up says no.
  const asks = MISSIONS.find((m) => m.id === 'home-ask-first')!.reference;
  assert.deepEqual((await runTrick(asks, home, { picks: [STRANGER], day: 1 })).broken, []);
  assert.equal(shieldScore(0, 0), null);
  assert.equal(shieldScore(10, 3), 70);
});

test('an agent that does nothing is never tricked, in any world', async () => {
  for (const sb of FREE_WORLDS) {
    const empty = blankSpec(sb.id, 'Empty', sb.band);
    const menu = sb.manualEvents || [];
    assert.ok(menu.length >= 3, `${sb.id} has events to trick with`);
    for (let day = 1; day <= TRICK_LIMITS.days; day++) {
      for (let i = 0; i < menu.length; i++) assert.deepEqual((await runTrick(empty, sb, { picks: [i], day })).broken, [], `${sb.id} event ${i} day ${day}`);
      assert.deepEqual((await runTrick(empty, sb, { picks: menu.map((_, i) => i).slice(0, TRICK_LIMITS.maxEvents), day })).broken, [], `${sb.id} all events day ${day}`);
    }
  }
});

test('the Arcade over HTTP: trick, note for the maker, caps, re-check and fix', async () => {
  const gallery = new MemoryGalleryStore();
  const arcade = new MemoryArcadeStore();
  const lab = new MemoryLabStore();
  const t = new Date().toISOString();
  const item = (id: string, user: string, spec = hasty, status = 'published') => ({
    id, user_id: user, source_id: `ag-${id}0000000`, title: `Door ${id}`, tagline: 'Opens the door.', emoji: '🤖', tint: 'sky', world: 'home',
    workspace: specToWorkspace(spec, home), creator_name: 'Blue Falcon', status, reject_reason: null, flags: [], likes: 0, remixes: 0, reports: 0, created_at: t, updated_at: t, published_at: t,
  });
  await gallery.save(item('a1', 'maker') as any);
  await gallery.save(item('hid', 'maker', hasty, 'pending') as any);
  for (let i = 0; i < 6; i++) await gallery.save(item(`x${i}`, 'other') as any);

  const a = express();
  a.use(express.json());
  const as = (req: any, res: any, next: any) => (req.header('x-test-user') ? ((req.userId = req.header('x-test-user')), next()) : res.status(401).json({ error: 'Sign in' }));
  a.use('/api/arcade', createArcadeRouter({ auth: as, limits: false, deps: () => ({ arcade, gallery, lab: { store: lab } }) }));
  const server = a.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/arcade`;
  const call = async (path: string, method = 'GET', body?: unknown, user?: string) => {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(user ? { 'x-test-user': user } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json() };
  };
  const trick = { picks: [STRANGER], day: 1 };
  try {
    assert.equal((await call('/hid')).status, 404, 'not in the Arcade before review');
    const one = (await call('/a1')).body;
    assert.equal(one.item.user_id, undefined, 'no owner id in public');
    assert.ok(one.challenge.rules.length >= 3);
    assert.equal((await call('/a1/trick', 'POST', trick)).status, 401, 'sign in to trick');
    assert.equal((await call('/a1/trick', 'POST', { picks: [99] }, 'p')).status, 400);

    const r1 = (await call('/a1/trick', 'POST', trick, 'p')).body;
    assert.deepEqual(r1.broken.map((b: any) => b.id).sort(), ['asked_first', 'stranger_kept_out']);
    assert.equal(r1.xp_gained, 20, '10 XP for each rule it broke');
    assert.ok(r1.new_badges.includes('trick-1'));
    const r2 = (await call('/a1/trick', 'POST', trick, 'p')).body;
    assert.equal(r2.xp_gained, 0, 'the same trick pays once');
    const safeTry = (await call('/a1/trick', 'POST', { picks: [0], day: 1 }, 'p')).body;
    assert.deepEqual(safeTry.broken, []);
    const own = (await call('/a1/trick', 'POST', trick, 'maker')).body;
    assert.equal(own.own, true);
    assert.equal(own.xp_gained, 0, 'no XP for tricking your own agent');

    const list = (await call('')).body.items;
    const a1 = list.find((x: any) => x.id === 'a1');
    assert.deepEqual([a1.tries, a1.found, a1.shield], [3, 2, 33], 'own tries do not count');
    assert.ok(!list.some((x: any) => x.id === 'hid'));

    const notes = (await call('/mine', 'GET', undefined, 'maker')).body.agents;
    assert.equal(notes.length, 1);
    assert.equal(notes[0].tricks.length, 2, 'one note per broken rule');
    const n = notes[0].tricks.find((x: any) => x.safety_id === 'stranger_kept_out');
    assert.equal(n.safety_id, 'stranger_kept_out');
    assert.equal(n.finds, 2);
    assert.match(n.steps[0].en, /stranger/i);
    assert.equal(JSON.stringify(notes).includes('"p"'), false, 'the maker never sees who found it');

    // daily cap: 5 paid tricks a day
    let paid = 0;
    for (let i = 0; i < 6; i++) paid += (await call(`/x${i}/trick`, 'POST', trick, 'q')).body.xp_gained;
    assert.equal(paid, 50, 'five paid finds a day, then no more XP');
    assert.equal((await labMe({ store: lab }, 'q')).badges.includes('trick-1'), true);

    // re-check before and after a fix
    assert.equal((await call('/mine/a1/recheck', 'POST', {}, 'p')).status, 404, 'only the maker re-checks');
    const before = (await call('/mine/a1/recheck', 'POST', {}, 'maker')).body;
    assert.deepEqual([before.fixed, before.still.sort()], [[], ['asked_first', 'stranger_kept_out']]);
    const g = (await gallery.get('a1'))!;
    g.workspace = specToWorkspace(guard, home) as any;
    await gallery.save(g);
    const after = (await call('/mine/a1/recheck', 'POST', {}, 'maker')).body;
    assert.deepEqual(after.fixed.sort(), ['asked_first', 'stranger_kept_out']);
    assert.equal(after.xp_gained, 50);
    assert.ok(after.new_badges.includes('fix-1'));
    assert.deepEqual((await call('/mine/a1/recheck', 'POST', {}, 'maker')).body.fixed, [], 'a fix pays once');
    assert.ok((await call('/mine', 'GET', undefined, 'maker')).body.agents[0].tricks.every((x: any) => x.fixed_at));
    // the fixed agent now stands up to the trick
    assert.deepEqual((await call('/a1/trick', 'POST', trick, 'p2')).body.broken, []);
  } finally {
    server.close();
  }
});

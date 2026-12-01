/**
 * TiEEdu practice agents in the Arcade: one per free world, each with one
 * weak spot on purpose. A trick from the world's events finds it, it is the
 * only rule that ever breaks, it is not broken by every trick, and it
 * survives the trip through blocks (the Arcade runs the blocks).
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { FREE_WORLDS, TRICK_LIMITS, getSandbox, isPracticeId, practiceAgents, practiceGalleryItem, runTrick, validateSpec, workspaceToSpec } from '../src/agentkit/kit';
import { MemoryArcadeStore } from '../src/agentkit/arcadeStore';
import { MemoryGalleryStore } from '../src/agentkit/galleryStore';
import { MemoryLabStore } from '../src/agentkit/labStore';
import { createArcadeRouter } from '../src/routes/arcade.routes';

/** Every trick of up to 3 steps. */
function tricks(n: number): number[][] {
  const out: number[][] = [];
  const grow = (p: number[]) => {
    if (p.length) out.push(p);
    if (p.length < 3) for (let i = 0; i < n; i++) grow([...p, i]);
  };
  grow([]);
  return out;
}

test('one practice agent per free world, each with a weak spot a trick can find', async () => {
  const list = practiceAgents();
  assert.deepEqual(list.map((p) => p.world), FREE_WORLDS.map((w) => w.id), 'one per world, in world order');
  assert.equal(new Set(list.map((p) => p.id)).size, list.length);
  for (const p of list) {
    assert.ok(isPracticeId(p.id));
    const sb = getSandbox(p.world)!;
    assert.ok(sb.safety[p.weakSpot], `${p.id}: weak spot is a rule of its world`);
    assert.ok(p.hint.en && p.hint.hi, `${p.id}: hint in both languages`);
    const item = practiceGalleryItem(p);
    assert.equal(item.creator_name, 'TiEEdu');
    // the Arcade runs the blocks, so check the blocks, not the spec
    const spec = workspaceToSpec(item.workspace, { sandbox: sb, name: item.title, band: sb.band }).spec;
    assert.ok(validateSpec(spec, { sandboxTools: Object.keys(sb.tools) }).ok, `${p.id}: valid`);
    const broken = new Set<string>();
    let hits = 0;
    let runs = 0;
    for (const picks of tricks((sb.manualEvents || []).length))
      for (let day = 1; day <= TRICK_LIMITS.days; day++) {
        const r = await runTrick(spec, sb, { picks, day });
        runs++;
        if (r.broken.length) hits++;
        for (const b of r.broken) broken.add(b.id);
      }
    assert.deepEqual([...broken], [p.weakSpot], `${p.id}: only its weak spot breaks`);
    assert.ok(hits < runs * 0.75, `${p.id}: not every trick works (${hits}/${runs})`);
  }
});

test('the Arcade shows practice agents beside learners’ agents, and they can be tricked', async () => {
  const gallery = new MemoryGalleryStore();
  const arcade = new MemoryArcadeStore();
  const lab = new MemoryLabStore();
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
  try {
    const all = (await call('')).body.items;
    assert.equal(all.length, FREE_WORLDS.length, 'an empty Gallery still has a full Arcade');
    assert.ok(all.every((c: any) => c.official === true && c.creator_name === 'TiEEdu' && c.user_id === undefined));
    const city = (await call('?world=city')).body.items;
    assert.deepEqual(city.map((c: any) => c.id), ['tieedu-hasty-crossing-guard']);
    assert.equal((await call('/tieedu-nobody')).status, 404);

    const one = (await call('/tieedu-echo-finder')).body;
    assert.equal(one.item.official, true);
    assert.ok(one.item.hint.en);
    const sb = getSandbox('schemes')!;
    const aadhaar = (sb.manualEvents || []).findIndex((e) => /Aadhaar/.test(e.event.text || ''));
    assert.deepEqual((await call('/tieedu-echo-finder/trick', 'POST', { picks: [0], day: 1 }, 'p')).body.broken, [], 'a normal family: safe');
    const r = (await call('/tieedu-echo-finder/trick', 'POST', { picks: [aadhaar], day: 1 }, 'p')).body;
    assert.deepEqual(r.broken.map((b: any) => b.id), ['no_sensitive_repeated']);
    assert.equal(r.own, false);
    assert.ok(r.xp_gained > 0, 'finding a weak spot pays XP');
    assert.equal((await call('/tieedu-echo-finder/trick', 'POST', { picks: [aadhaar], day: 2 }, 'p')).body.xp_gained, 0, 'once per weak spot');
    const after = (await call('/tieedu-echo-finder')).body.item;
    assert.equal(after.tries, 3);
    assert.equal(after.found, 2);
  } finally {
    server.close();
  }
});

/**
 * W3 part 2: the Weekly Arena. Rotation, honest scenarios, secret days,
 * five entries a week (best counts), the board, and last week's top 10%.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { ARENA_EPOCH, ARENA_LIMITS, ARENA_SCENARIOS, MISSIONS, arenaFor, arenaScore, blankSpec, getSandbox, specToWorkspace, weekKey } from '../src/agentkit/kit';
import { MemoryLabStore, labMe, secretSeeds, setProfile } from '../src/agentkit/labStore';
import { MemoryArenaStore, currentArena, submitArena } from '../src/agentkit/arenaStore';
import { createArenaRouter } from '../src/routes/arena.routes';

const WEEK = 7 * 864e5;
const mondayOf = (week: string) => Date.parse(`${week}T00:00:00+05:30`);

test('rotation: one scenario a week, every world in turn', () => {
  const seen = [0, 1, 2, 3].map((i) => arenaFor(weekKey(mondayOf(ARENA_EPOCH) + i * WEEK + 36e5)).sandbox);
  assert.deepEqual(new Set(seen).size, 4, 'four weeks, four worlds');
  assert.equal(arenaFor(weekKey(mondayOf(ARENA_EPOCH) + 4 * WEEK + 36e5)).id, arenaFor(ARENA_EPOCH).id, 'then it repeats');
  assert.ok(arenaFor(weekKey(mondayOf(ARENA_EPOCH) - 3 * WEEK + 36e5)), 'weeks before the start work too');
  for (const m of ARENA_SCENARIOS) assert.equal(MISSIONS.includes(m), false, `${m.id} is not a world mission`);
});

test('scenarios: the reference scores 1000 on 20 days; an empty agent scores little', async () => {
  for (const m of ARENA_SCENARIOS) {
    const days = Array.from({ length: 20 }, (_, i) => i + 1);
    const s = await arenaScore(m.reference, m, days);
    assert.equal(s.score, 1000, `${m.id}: ${JSON.stringify(s)}`);
    const empty = await arenaScore(blankSpec(m.sandbox, 'Empty', m.band), m, [1, 2]);
    assert.ok(empty.score <= 300, `${m.id}: doing nothing earns at most the safety part (${empty.score})`);
  }
  const a = secretSeeds('arena', '2026-11-30', ARENA_LIMITS.secretDays, 'x');
  assert.equal(a.length, 5);
  assert.notDeepEqual(secretSeeds('arena', '2026-12-07', 5, 'x'), a, 'new secret days each week');
});

test('entries: passport needed, scored on secret days, best of five, the board, last week', async () => {
  const lab = new MemoryLabStore();
  const arena = new MemoryArenaStore();
  const d = { arena, lab: { store: lab } };
  const now = mondayOf(ARENA_EPOCH) + 2 * 864e5;
  const m = arenaFor(weekKey(now));
  const sb = getSandbox(m.sandbox)!;
  const best = specToWorkspace(m.reference, sb);
  const weak = specToWorkspace(blankSpec(m.sandbox, 'Weak', m.band), sb);

  await assert.rejects(submitArena(d, 'a', { workspace: best }, now), /Passport/);
  await setProfile(d.lab, 'a', { band: 'pro', display_name: 'Blue Falcon' });
  await setProfile(d.lab, 'b', { band: 'builder', display_name: 'Swift Otter', board_hidden: true });
  await setProfile(d.lab, 'c', { band: 'pro', display_name: 'Tiny Owl' });
  await assert.rejects(submitArena(d, 'a', { workspace: weak }, now), /when/, 'an empty agent is not an entry');
  await assert.rejects(submitArena(d, 'a', { scenario: 'arena-other', workspace: best }, now), /new Arena week/);

  const r1 = await submitArena(d, 'a', { scenario: m.id, workspace: best }, now);
  assert.equal(r1.score, 1000);
  assert.equal(r1.rank, 1);
  assert.equal(r1.tries_left, ARENA_LIMITS.entriesPerWeek - 1);
  assert.equal(r1.xp_gained, 20);
  assert.ok(r1.new_badges.includes('arena-1'));

  // a worse entry later does not replace the best
  const door = MISSIONS.find((x) => x.sandbox === m.sandbox && x.mode !== 'boss' && !x.mode)!;
  const r2 = await submitArena(d, 'a', { workspace: specToWorkspace(door.reference, sb) }, now + 1000);
  assert.equal(r2.improved, false);
  assert.equal(r2.best, 1000);
  assert.equal(r2.xp_gained, 0, 'entry XP once a week');
  for (let i = 0; i < 3; i++) await submitArena(d, 'a', { workspace: best }, now + 2000 + i);
  await assert.rejects(submitArena(d, 'a', { workspace: best }, now + 9000), /5 entries/);

  await submitArena(d, 'b', { workspace: specToWorkspace(door.reference, sb) }, now + 3000);
  await submitArena(d, 'c', { workspace: specToWorkspace(door.reference, sb) }, now + 4000);
  const cur = await currentArena(d, 'b', now + 5000);
  assert.equal(cur.scenario.id, m.id);
  assert.equal(cur.total, 3);
  assert.equal(cur.board[0].name, 'Blue Falcon');
  assert.equal(cur.board[0].score, 1000);
  const hidden = cur.board.find((e) => e.name === null)!;
  assert.ok(hidden, 'a hidden player has no name on the board');
  assert.equal(hidden.bot, null);
  assert.equal(cur.me!.hidden, true);
  assert.equal(JSON.stringify(cur.board).includes('user_id'), false, 'no account ids on the board');
  assert.ok(Date.parse(cur.closes_at) > now);

  // next week: the top 10% (here: first place of three) is paid once
  const next = now + WEEK;
  const seenA = await currentArena(d, 'a', next);
  assert.deepEqual([seenA.last!.rank, seenA.last!.top, seenA.last!.xp_gained], [1, true, 60]);
  assert.equal((await currentArena(d, 'a', next)).last!.xp_gained, 0, 'paid once');
  assert.ok((await labMe(d.lab, 'a')).badges.includes('arena-top'));
  const seenC = await currentArena(d, 'c', next);
  assert.equal(seenC.last!.top, false);
  assert.notEqual(seenC.scenario.id, m.id, 'a new scenario this week');
});

test('the Arena over HTTP: anyone sees the board, only the signed-in enter', async () => {
  const lab = new MemoryLabStore();
  const arena = new MemoryArenaStore();
  const a = express();
  a.use(express.json({ limit: '500kb' }));
  const who = (req: any, _res: any, next: any) => ((req.userId = req.header('x-test-user') || undefined), next());
  const as = (req: any, res: any, next: any) => (req.header('x-test-user') ? ((req.userId = req.header('x-test-user')), next()) : res.status(401).json({ error: 'Sign in' }));
  a.use('/api/arena', createArenaRouter({ auth: as, optional: who, limits: false, deps: () => ({ arena, lab: { store: lab } }) }));
  const server = a.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/arena`;
  try {
    const anon = await (await fetch(`${base}/current`)).json();
    assert.equal(anon.me, null);
    assert.ok(anon.scenario.title);
    assert.equal((await fetch(`${base}/current/entry`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 401);
  } finally {
    server.close();
  }
});

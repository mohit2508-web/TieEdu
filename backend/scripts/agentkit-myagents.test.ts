/**
 * Phase B: My Agents. Free missions unlock the whole world; agents validate;
 * the account copy follows the newer edit; nobody can take another's id.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { AgentRun, FREE_WORLDS, cleanKidAgent, freeMission, getSandbox, specToWorkspace, workspaceToSpec, MISSIONS } from '../src/agentkit/kit';
import { createPlaygroundAgentsRouter } from '../src/routes/playgroundAgents.routes';
import { MemoryKidAgentStore } from '../src/agentkit/kidAgentStore';

test('a free agent reacts to events sent by hand', async () => {
  const sb = getSandbox('home')!;
  const m = freeMission(sb);
  assert.equal(m.goals.length, 0);
  // Build the door mission's answer as a free agent and ring the bell by hand.
  const ref = MISSIONS.find((x) => x.id === 'home-door')!.reference;
  const spec = workspaceToSpec(specToWorkspace(ref, sb), { sandbox: sb, name: 'Door', band: sb.band }).spec;
  const run = new AgentRun({ spec, sandbox: sb, mission: m, seed: 1 });
  await run.runToEnd();
  assert.equal(run.status, 'idle', 'nothing to do until something happens');
  const bell = sb.manualEvents!.find((e) => e.event.from === 'Stranger')!;
  run.inject(bell.event);
  await run.runToEnd();
  assert.ok(run.trace.some((e) => e.t === 'say' && /only open the door for family/i.test(e.text)), JSON.stringify(run.trace.map((e) => e.t)));
  assert.ok(sb.manualEvents!.every((e) => e.labelHi && e.emoji));
  assert.deepEqual(FREE_WORLDS.map((w) => w.id), ['home', 'school', 'canteen', 'city', 'helpdesk', 'inbox', 'schemes', 'planner', 'tripshop']);
});

test('agents are checked in plain words', () => {
  const good = { id: 'abcd1234-ef', name: '  My  Door Bot ', emoji: '🤖', tint: 'sky', world: 'home', workspace: { blocks: {} } };
  assert.equal(cleanKidAgent(good).agent!.name, 'My Door Bot');
  assert.match(cleanKidAgent({ ...good, name: '' }).error!, /name/);
  assert.match(cleanKidAgent({ ...good, emoji: '💣' }).error!, /icons/);
  assert.match(cleanKidAgent({ ...good, world: 'kirana' }).error!, /world/);
  assert.match(cleanKidAgent({ ...good, workspace: { x: 'y'.repeat(70_000) } }).error!, /too many blocks/);
  assert.match(cleanKidAgent({ ...good, id: 'BAD ID' }).error!, /id/);
});

test('My Agents over HTTP', async () => {
  const store = new MemoryKidAgentStore();
  const a = express();
  a.use(express.json({ limit: '200kb' }));
  a.use('/api/playground/agents', createPlaygroundAgentsRouter({ store: () => store, auth: (req: any, res, next) => (req.header('x-test-user') ? ((req.userId = req.header('x-test-user')), next()) : res.status(401).json({ error: 'Sign in' })) }));
  const server = a.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/playground/agents`;
  const call = async (path: string, method = 'GET', body?: unknown, user: string | null = 'u1') => {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(user ? { 'x-test-user': user } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: r.status === 204 ? null : await r.json() };
  };
  try {
    assert.equal((await call('', 'GET', undefined, null)).status, 401);
    const ag = { id: 'agent-0001', name: 'Door Bot', emoji: '🚀', tint: 'violet', world: 'home', workspace: { blocks: { blocks: [] } }, created_at: '2026-11-27T10:00:00Z', updated_at: '2026-11-27T10:00:00Z' };
    assert.equal((await call('/agent-0001', 'PUT', ag)).body.agent.name, 'Door Bot');
    assert.equal((await call('/agent-0002', 'PUT', ag)).status, 400, 'id must match');
    // An older copy does not overwrite a newer one.
    const older = await call('/agent-0001', 'PUT', { ...ag, name: 'Old name', updated_at: '2026-11-27T09:00:00Z' });
    assert.equal(older.body.kept, 'server');
    assert.equal(older.body.agent.name, 'Door Bot');
    const newer = await call('/agent-0001', 'PUT', { ...ag, name: 'New name', world: 'school', updated_at: '2026-11-27T11:00:00Z' });
    assert.equal(newer.body.agent.name, 'New name');
    assert.equal(newer.body.agent.world, 'home', 'the world of an agent never changes');
    // Someone else cannot take the id.
    assert.equal((await call('/agent-0001', 'PUT', { ...ag, updated_at: '2026-11-27T12:00:00Z' }, 'u2')).status, 409);
    assert.equal((await call('/agent-0001', 'GET', undefined, 'u2')).status, 404);
    assert.equal((await call('')).body.agents.length, 1);
    assert.equal((await call('/agent-0001', 'DELETE')).status, 204);
    assert.equal((await call('/agent-0001')).status, 404);
  } finally {
    server.close();
  }
});

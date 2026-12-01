/**
 * W4 part 3: team-up suggestions, for your own agents and across a squad.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { TEAM_MISSIONS, getSandbox, playMission, specToWorkspace, suggestTeamUps, teamSpec } from '../src/agentkit/kit';
import type { AgentForTeam } from '../src/agentkit/kit';
import { MemoryLabStore, approveConsent, requestConsent, setProfile } from '../src/agentkit/labStore';
import { MemorySquadStore, borrowAgent, createSquad, joinSquad, squadTeamUps } from '../src/agentkit/squadStore';
import { MemoryKidAgentStore } from '../src/agentkit/kidAgentStore';

const parcel = TEAM_MISSIONS.find((m) => m.id === 'team-parcel')!;
const fest = TEAM_MISSIONS.find((m) => m.id === 'team-fest')!;
const [door, feeder] = parcel.team!.starters;
const ag = (key: string, s: { name: string; emoji: string; spec: any }, world: string, mine = true, owner = 'me'): AgentForTeam => ({ key, name: s.name, emoji: s.emoji, owner, mine, world, spec: s.spec });

test('suggestions: a winning team from the agents you have, and what is missing', async () => {
  const ups = suggestTeamUps([ag('a', door, 'home'), ag('b', feeder, 'home')]);
  const p = ups.find((u) => u.mission_id === 'team-parcel')!;
  assert.equal(p.complete, true);
  assert.deepEqual(p.routes.sort((x, y) => x.on.localeCompare(y.on)), [{ on: 'doorbell', to: 'a' }, { on: 'message', to: 'b' }]);
  // the suggested team really wins
  const sb = getSandbox('home')!;
  const spec = teamSpec(sb, [{ name: 'a', spec: door.spec }, { name: 'b', spec: feeder.spec }], p.routes, parcel.band);
  for (const seed of parcel.seeds!) assert.equal((await playMission(spec, sb, parcel, seed, { approver: () => true })).grade.stars, 3);

  const half = suggestTeamUps([ag('a', door, 'home')]).find((u) => u.mission_id === 'team-parcel')!;
  assert.equal(half.complete, false);
  assert.deepEqual(half.missing, ['message'], 'it says what to build next');
  assert.equal(suggestTeamUps([ag('x', door, 'city')]).length, 0, 'other worlds do not count');

  // a friend is needed for a squad team-up
  assert.equal(suggestTeamUps([ag('a', door, 'home'), ag('b', feeder, 'home')], { needFriend: true }).length, 0);
  const withFriend = suggestTeamUps([ag('a', door, 'home'), ag('b', feeder, 'home', false, 'Swift Otter')], { needFriend: true });
  assert.equal(withFriend[0].complete, true);
  assert.deepEqual(withFriend[0].picks.map((x) => [x.owner, x.mine]).sort(), [['Swift Otter', false], ['me', true]]);
  const festUp = suggestTeamUps(fest.team!.starters.map((s, i) => ag(`f${i}`, s, 'canteen')));
  assert.equal(festUp[0].complete, true);
});

test('squad team-ups: friends’ agents, safe text only, borrow a copy', async () => {
  const sent: string[] = [];
  const lab = { store: new MemoryLabStore(), mail: async (_t: string, l: string) => (sent.push(l), true) };
  const agents = new MemoryKidAgentStore();
  const d = { squads: new MemorySquadStore(), lab, agents };
  for (const [u, n] of [['k1', 'Blue Falcon'], ['k2', 'Swift Otter'], ['k3', 'Tiny Owl']]) {
    await setProfile(lab, u, { band: 'builder', display_name: n });
    await requestConsent(lab, u, { guardian_email: `${u}@example.com` }, 'https://tieedu.in');
    await approveConsent(lab, sent.at(-1)!.split('token=')[1]);
  }
  const sb = getSandbox('home')!;
  const t = new Date().toISOString();
  const save = (uid: string, id: string, name: string, spec: any) => agents.put(uid, { id, name, emoji: '🤖', tint: 'sky', world: 'home', workspace: specToWorkspace(spec, sb), created_at: t, updated_at: t });
  await save('k1', 'ag-doorbot0001', 'Door Bot', door.spec);
  await save('k2', 'ag-feedbot0001', 'Feeder', feeder.spec);
  // an agent whose text has a phone number never reaches the squad
  const leaky = JSON.parse(JSON.stringify(feeder.spec).replace('Yum! Bruno is eating.', 'Call me on 9876543210'));
  await save('k2', 'ag-leakbot0001', 'Leaky', leaky);

  const code = (await createSquad(d, 'k1', { name: 'The Brave Falcons' })).squad!.code;
  await joinSquad(d, 'k2', { code });
  const { teamups } = await squadTeamUps(d, 'k1');
  const p = teamups.find((u) => u.mission_id === 'team-parcel')!;
  assert.equal(p.complete, true);
  assert.deepEqual(p.picks.map((x) => `${x.owner}:${x.name}`).sort(), ['Blue Falcon:Door Bot', 'Swift Otter:Feeder']);
  assert.equal(JSON.stringify(teamups).includes('Leaky'), false, 'flagged text is never shown');
  assert.equal(JSON.stringify(teamups).includes('k2'), false, 'no account ids');

  await assert.rejects(squadTeamUps(d, 'k3'), /not in a squad/);
  const mineKey = p.picks.find((x) => x.mine)!.key;
  await assert.rejects(borrowAgent(d, 'k1', { key: mineKey }), /not in your squad/);
  const friendKey = p.picks.find((x) => !x.mine)!.key;
  const got = await borrowAgent(d, 'k1', { key: friendKey });
  assert.equal(got.agent.name, 'Feeder (from Swift Otter)');
  assert.notEqual(got.agent.id, 'ag-feedbot0001', 'a copy, not the friend’s agent');
  assert.equal((await agents.list('k1')).length, 2);
  assert.equal((await agents.list('k2')).length, 2, 'the friend keeps theirs');
  const leakyKey = `1:ag-leakbot0001`;
  await assert.rejects(borrowAgent(d, 'k1', { key: leakyKey }), /not in your squad/, 'a flagged agent cannot be borrowed');
});

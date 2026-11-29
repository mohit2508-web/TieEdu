/**
 * W3 part 3: the Team Board. Forwarded hand-offs, team missions that need
 * teamwork, contract warnings, and team runs scored on the server.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { MISSIONS, TEAM_MISSIONS, cleanTeam, getSandbox, handles, playMission, referenceTeam, specToWorkspace, teamEventKinds, teamSpec, teamWarnings } from '../src/agentkit/kit';
import { MemoryLabStore, labMe, recordTeamRun } from '../src/agentkit/labStore';

test('team missions need a team: the reference wins every day, one member alone does not', async () => {
  for (const m of TEAM_MISSIONS) {
    assert.equal(MISSIONS.includes(m), false, `${m.id} lives on the Team Board, not the mission list`);
    const sb = getSandbox(m.sandbox)!;
    for (let seed = 1; seed <= 20; seed++) {
      const { grade: g } = await playMission(referenceTeam(sb, m), sb, m, seed, { approver: () => true });
      assert.equal(g.stars, 3, `${m.id}: the reference team wins day ${seed}`);
    }
    for (const st of m.team!.starters) {
      const solo = teamSpec(sb, [{ name: st.name, spec: st.spec }], m.team!.routes.filter((r) => r.to === st.name), m.band);
      assert.equal((await playMission(solo, sb, m, 1, { approver: () => true })).grade.stars, 0, `${m.id}: ${st.name} alone cannot do it`);
    }
    assert.ok(m.hi?.title && m.story?.hi, `${m.id}: Hindi`);
    assert.ok(m.team!.starters.every((s) => s.role.hi), `${m.id}: starter roles in Hindi`);
  }
});

test('forwarded hand-offs: the member answers with its own blocks, the trace shows who did what', async () => {
  const m = TEAM_MISSIONS.find((x) => x.id === 'team-parcel')!;
  const sb = getSandbox('home')!;
  const { run } = await playMission(referenceTeam(sb, m), sb, m, 2, { approver: () => true });
  const agents = new Set(run.trace.filter((e) => e.agent).map((e) => e.agent));
  assert.deepEqual([...agents].sort(), ['Bruno Feeder', 'Door Keeper']);
  const events = run.trace.filter((e) => e.t === 'event');
  assert.ok(events.every((e) => !e.agent), 'each event is in the trace once, under the Captain');
  assert.equal(events.length, 4);
});

test('the board warns in plain words, and checks every plan', () => {
  const m = TEAM_MISSIONS.find((x) => x.id === 'team-parcel')!;
  const sb = getSandbox('home')!;
  const [door, feeder] = m.team!.starters.map((s) => ({ name: s.name, spec: s.spec }));
  assert.deepEqual(teamEventKinds(m).sort(), ['doorbell', 'message', 'start']);
  assert.equal(handles(door.spec, 'doorbell'), true);
  assert.equal(handles(door.spec, 'message'), false);
  assert.deepEqual(teamWarnings(sb, m, [door, feeder], m.team!.routes), [], 'the right arrows: no warnings');
  const wrong = teamWarnings(sb, m, [door, feeder], [{ on: 'doorbell', to: 'Bruno Feeder' }]);
  assert.ok(wrong.some((w) => /Bruno Feeder has no "when the doorbell rings" block/.test(w.en)));
  assert.ok(wrong.some((w) => /Nobody sends anything to Door Keeper/.test(w.en)));
  assert.ok(wrong.some((w) => /When a message comes, nobody/.test(w.en)));
  assert.ok(wrong.every((w) => w.hi));

  assert.match(cleanTeam(sb, m, [door], m.team!.routes).error!, /at least 2/);
  assert.match(cleanTeam(sb, m, [door, { ...feeder, name: 'Door Keeper' }], m.team!.routes).error!, /same name/);
  assert.match(cleanTeam(sb, m, [door, { ...feeder, name: 'Captain' }], m.team!.routes).error!, /short name/);
  assert.match(cleanTeam(sb, m, [door, feeder], [{ on: 'doorbell', to: 'Nobody' }]).error!, /not in this mission/);
  assert.match(cleanTeam(sb, m, [door, feeder], [{ on: 'light', to: 'Door Keeper' }]).error!, /not in this mission/);
  assert.match(cleanTeam(sb, m, [door, feeder], []).error!, /who gets what/);
  const canteenAgent = TEAM_MISSIONS.find((x) => x.id === 'team-fest')!.team!.starters[0];
  assert.match(cleanTeam(sb, m, [door, { name: 'Cook', spec: canteenAgent.spec }], m.team!.routes).error!, /another world/);
  assert.ok(cleanTeam(sb, m, [door, feeder], m.team!.routes).spec);
});

test('team runs on the server: own blocks or starters, wrong arrows lose, XP and badges once', async () => {
  const store = new MemoryLabStore();
  const d = { store };
  const m = TEAM_MISSIONS.find((x) => x.id === 'team-parcel')!;
  const sb = getSandbox('home')!;
  const [door, feeder] = m.team!.starters;
  await assert.rejects(recordTeamRun(d, 'k', { mission_id: 'nope' }), /Unknown team mission/);
  await assert.rejects(recordTeamRun(d, 'k', { mission_id: m.id, members: [{ name: 'X', starter: 'Ghost' }], routes: [] }), /Unknown starter/);

  const crossed = await recordTeamRun(d, 'k', { mission_id: m.id, members: [{ name: 'Door Keeper', starter: door.name }, { name: 'Bruno Feeder', starter: feeder.name }], routes: [{ on: 'doorbell', to: 'Bruno Feeder' }, { on: 'message', to: 'Door Keeper' }] });
  assert.equal(crossed.stars, 0, 'crossed arrows do not work');

  // the learner's own blocks for the door, a starter for Bruno
  const mine = await recordTeamRun(d, 'k', {
    mission_id: m.id,
    members: [{ name: 'My Door Bot', workspace: specToWorkspace(door.spec, sb) }, { name: 'Bruno Feeder', starter: feeder.name }],
    routes: [{ on: 'doorbell', to: 'My Door Bot' }, { on: 'message', to: 'Bruno Feeder' }],
  });
  assert.equal(mine.stars, 3);
  assert.equal(mine.xp_gained, 50);
  assert.ok(mine.new_badges.includes('team-1'));
  const again = await recordTeamRun(d, 'k', { mission_id: m.id, members: [{ name: 'Door Keeper', starter: door.name }, { name: 'Bruno Feeder', starter: feeder.name }], routes: m.team!.routes });
  assert.equal(again.xp_gained, 0, 'once only');

  const fest = TEAM_MISSIONS.find((x) => x.id === 'team-fest')!;
  const both = await recordTeamRun(d, 'k', { mission_id: fest.id, members: fest.team!.starters.map((s) => ({ name: s.name, starter: s.name })), routes: fest.team!.routes });
  assert.equal(both.stars, 3);
  assert.ok(both.new_badges.includes('team-all'), 'every team mission won');
  assert.equal((await labMe(d, 'k')).stats.stars >= 0, true);
});

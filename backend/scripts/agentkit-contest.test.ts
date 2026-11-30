/**
 * W5 part 1: Team Arena and Agent Jam. Squads only, own agents only, scored
 * on secret days, five entries, the best counts; top squads' members get XP
 * once; the Jam's scenario is a surprise until it opens.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CONTEST_SCENARIOS, JAM_SCENARIOS, TEAM_ARENA_SCENARIOS, TEAM_CONTEST_LIMITS, XP_RULES, arenaScore, blankSpec, getSandbox, jamAt, jamFor, jamWindow, lastJam,
  referenceTeam, specToWorkspace, teamArenaFor, weekKey,
} from '../src/agentkit/kit';
import type { Mission } from '../src/agentkit/kit';
import { MemoryLabStore, approveConsent, requestConsent, setProfile } from '../src/agentkit/labStore';
import { MemorySquadStore, createSquad, joinSquad } from '../src/agentkit/squadStore';
import { squadNameChoices } from '../src/agentkit/kit';
import { MemoryContestStore, currentJam, currentTeamArena, submitContest } from '../src/agentkit/contestStore';

const IST = (s: string) => Date.parse(`${s}+05:30`);

test('schedule: weekly rotation, the Jam is the first weekend of the month', () => {
  const w1 = teamArenaFor('2026-11-30');
  const w2 = teamArenaFor('2026-12-07');
  assert.notEqual(w1.id, w2.id);
  assert.equal(teamArenaFor('2026-12-14').id, w1.id);
  const dec = jamWindow('2026-12');
  assert.equal(new Date(dec.opens).toISOString(), '2026-12-04T18:30:00.000Z', 'Saturday 5 Dec, 00:00 IST');
  assert.equal(dec.closes - dec.opens, 2 * 864e5);
  assert.equal(jamAt(IST('2026-12-02T10:00:00')).state, 'soon');
  assert.equal(jamAt(IST('2026-12-05T09:00:00')).state, 'open');
  assert.equal(jamAt(IST('2026-12-06T23:59:00')).state, 'open');
  const after = jamAt(IST('2026-12-07T00:01:00'));
  assert.equal(after.month, '2027-01');
  assert.equal(after.state, 'soon');
  assert.equal(lastJam(IST('2027-01-01T10:00:00')).month, '2026-12');
  assert.equal(lastJam(IST('2026-12-05T10:00:00')).month, '2026-11', 'while open, the last one is the month before');
  assert.notEqual(jamFor('2026-12').id, jamFor('2027-01').id);
  assert.ok(JAM_SCENARIOS.every((m) => !TEAM_ARENA_SCENARIOS.includes(m)), 'Jam scenarios are never weekly ones');
});

test('every contest scenario: the reference team wins 1000 on secret days, an empty agent does not', async () => {
  const days = Array.from({ length: 12 }, (_, i) => 2000 + i * 613);
  for (const m of CONTEST_SCENARIOS) {
    const sb = getSandbox(m.sandbox)!;
    assert.equal((await arenaScore(referenceTeam(sb, m), m, days)).score, 1000, m.id);
    assert.ok((await arenaScore(blankSpec(sb.id, 'E', m.band), m, days)).score <= 300, m.id);
    assert.ok(m.team && m.team.starters.length >= 2, m.id);
  }
});

const teamBody = (m: Mission, starters = false) => {
  const sb = getSandbox(m.sandbox)!;
  return {
    scenario: m.id,
    members: m.team!.starters.map((s) => (starters ? { name: s.name, starter: s.name } : { name: s.name, workspace: specToWorkspace(s.spec, sb) })),
    routes: m.team!.routes,
  };
};

async function setup() {
  const sent: string[] = [];
  const lab = { store: new MemoryLabStore(), agentCount: async () => 0, mail: async (_t: string, l: string) => (sent.push(l), true) };
  const squads = new MemorySquadStore();
  const d = { contest: new MemoryContestStore(), squads, lab };
  const kid = async (uid: string, name: string) => {
    await setProfile(lab, uid, { band: 'builder', display_name: name });
    await requestConsent(lab, uid, { guardian_email: `${uid}@example.com` }, 'https://tieedu.in');
    await approveConsent(lab, sent.at(-1)!.split('token=')[1]);
  };
  return { d, lab, squads, kid };
}

test('Team Arena: squads only, own agents, five entries, XP, board, and top squads paid next week', async () => {
  const { d, lab, squads, kid } = await setup();
  const at = IST('2026-12-02T10:00:00');
  const m = teamArenaFor(weekKey(at));
  await kid('a1', 'Blue Falcon');
  await assert.rejects(submitContest(d, 'tarena', 'a1', teamBody(m), at), /squad first/);
  const sd = { squads, lab };
  const nameA = squadNameChoices('a1')[0];
  const nameB = squadNameChoices('b1')[0];
  const codeA = (await createSquad(sd, 'a1', { name: nameA, emoji: '🦅' })).squad!.code;
  await kid('a2', 'Swift Otter');
  await joinSquad(sd, 'a2', { code: codeA });
  await kid('b1', 'Mighty Lynx');
  await createSquad(sd, 'b1', { name: nameB, emoji: '🐼' });

  await assert.rejects(submitContest(d, 'tarena', 'a1', teamBody(m, true), at), /own agents/);
  await assert.rejects(submitContest(d, 'tarena', 'a1', { ...teamBody(m), scenario: 'jam-home' }, at), /new Team Arena week/);
  const r = await submitContest(d, 'tarena', 'a1', teamBody(m), at);
  assert.equal(r.score, 1000);
  assert.equal(r.xp_gained, XP_RULES.teamArena);
  assert.equal((await submitContest(d, 'tarena', 'a2', teamBody(m), at + 1000)).xp_gained, XP_RULES.teamArena, 'each member who enters gets it once');
  assert.equal((await submitContest(d, 'tarena', 'a1', teamBody(m), at + 2000)).xp_gained, 0);
  // a weaker team from the other squad
  const weak = teamBody(m);
  weak.members[0] = { name: weak.members[0].name, workspace: specToWorkspace(blankSpec(m.sandbox, 'x', m.band), getSandbox(m.sandbox)!) };
  const rb = await submitContest(d, 'tarena', 'b1', weak, at + 3000);
  assert.ok(rb.score < 1000);
  assert.equal(rb.rank, 2);

  const view = await currentTeamArena(d, 'a2', at + 4000);
  assert.equal(view.scenario.id, m.id);
  assert.deepEqual(view.board.map((x) => x.name), [nameA, nameB]);
  assert.ok(!JSON.stringify(view.board).includes('a1') && !JSON.stringify(view.board).includes('workspace'), 'no accounts or blocks on the board');
  assert.equal(view.mine!.tries, 3);
  assert.equal(view.mine!.tries_left, 2);
  await submitContest(d, 'tarena', 'a1', teamBody(m), at + 5000);
  await submitContest(d, 'tarena', 'a2', teamBody(m), at + 6000);
  await assert.rejects(submitContest(d, 'tarena', 'a1', teamBody(m), at + 7000), /5 entries/);

  // next week: last week is settled once; every member of a top squad gets XP
  const next = at + 7 * 864e5;
  const before = await lab.store.xpTotal('a2');
  const v2 = await currentTeamArena(d, 'a2', next);
  await currentTeamArena(d, 'b1', next + 1000);
  assert.equal((await lab.store.xpTotal('a2')) - before, XP_RULES.teamArenaTop);
  assert.equal(v2.last!.rank, 1);
  assert.equal(v2.last!.top, true);
  assert.notEqual(v2.scenario.id, m.id, 'a new scenario this week');
  assert.equal(v2.board.length, 0);
});

test('Agent Jam: a surprise until it opens, entries only while open, showcase and badge after', async () => {
  const { d, lab, squads, kid } = await setup();
  await kid('a1', 'Blue Falcon');
  await createSquad({ squads, lab }, 'a1', { name: squadNameChoices('a1')[0], emoji: '🦅' });
  const soon = IST('2026-12-03T10:00:00');
  const v0 = await currentJam(d, 'a1', soon);
  assert.equal(v0.state, 'soon');
  assert.equal(v0.scenario, null, 'the theme is a surprise');
  const m = jamFor('2026-12');
  await assert.rejects(submitContest(d, 'jam', 'a1', teamBody(m), soon), /not open/);

  const open = IST('2026-12-05T11:00:00');
  const v1 = await currentJam(d, 'a1', open);
  assert.equal(v1.state, 'open');
  assert.equal(v1.scenario!.id, m.id);
  const r = await submitContest(d, 'jam', 'a1', teamBody(m), open);
  assert.equal(r.score, 1000);
  assert.equal(r.xp_gained, XP_RULES.jam);
  assert.ok(r.new_badges.includes('jam-1'), 'Jammer badge');

  const before = await lab.store.xpTotal('a1');
  const v2 = await currentJam(d, 'a1', IST('2026-12-10T10:00:00'));
  assert.equal(v2.state, 'soon');
  assert.equal(v2.month, '2027-01');
  assert.equal(v2.showcase.length, 1);
  assert.equal(v2.showcase[0].winners[0].name, squadNameChoices('a1')[0]);
  assert.equal((await lab.store.xpTotal('a1')) - before, XP_RULES.jamTop, 'top squad paid once');
  await currentJam(d, 'a1', IST('2026-12-11T10:00:00'));
  assert.equal((await lab.store.xpTotal('a1')) - before, XP_RULES.jamTop);
  assert.ok(TEAM_CONTEST_LIMITS.showcase >= 1);
});

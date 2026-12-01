/**
 * W5 part 2: Agent Town. A squad's town, four jobs, own agents only, a new
 * day every day, fair sharing of jobs, XP once a day for a perfect job.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { TOWN_JOBS, XP_RULES, arenaScore, blankSpec, getSandbox, jobsPerMember, specToWorkspace, squadNameChoices, townDaySeed, townLevel, townScore } from '../src/agentkit/kit';
import { MemoryLabStore, approveConsent, requestConsent, setProfile } from '../src/agentkit/labStore';
import { MemorySquadStore, createSquad, joinSquad, leaveSquad } from '../src/agentkit/squadStore';
import { MemoryTownStore, myTown, setTownJob } from '../src/agentkit/townStore';

const IST = (s: string) => Date.parse(`${s}+05:30`);

test('town rules: jobs, daily seeds, levels, sharing', async () => {
  assert.deepEqual(TOWN_JOBS.map((j) => j.id), ['home', 'city', 'school', 'canteen']);
  assert.ok(TOWN_JOBS.every((j) => j.mission.mode === 'town' && j.mission.id === `town-${j.id}`));
  assert.notEqual(townDaySeed('2026-12-01'), townDaySeed('2026-12-02'));
  assert.equal(townDaySeed('2026-12-01'), townDaySeed('2026-12-01'));
  assert.equal(townScore({ home: 1000, city: 1000 }), 500);
  assert.equal(townLevel(0).now.level, 0);
  assert.equal(townLevel(760).now.level, 3);
  assert.equal(townLevel(760).next!.at, 950);
  assert.equal(townLevel(1000).next, null);
  assert.deepEqual([1, 2, 3, 4, 5].map(jobsPerMember), [4, 2, 2, 1, 1]);
  // each job's reference agent does it perfectly on many days
  for (const j of TOWN_JOBS) {
    const days = Array.from({ length: 10 }, (_, i) => townDaySeed(`2026-12-${String(i + 1).padStart(2, '0')}`));
    assert.equal((await arenaScore(j.mission.reference, j.mission, days)).score, 1000, j.id);
  }
});

async function setup() {
  const sent: string[] = [];
  const lab = { store: new MemoryLabStore(), agentCount: async () => 0, mail: async (_t: string, l: string) => (sent.push(l), true) };
  const squads = new MemorySquadStore();
  const d = { town: new MemoryTownStore(), squads, lab };
  const kid = async (uid: string, name: string) => {
    await setProfile(lab, uid, { band: 'builder', display_name: name });
    await requestConsent(lab, uid, { guardian_email: `${uid}@example.com` }, 'https://tieedu.in');
    await approveConsent(lab, sent.at(-1)!.split('token=')[1]);
  };
  return { d, lab, squads, kid };
}
const seat = (id: string, extra: Record<string, unknown> = {}) => {
  const j = TOWN_JOBS.find((x) => x.id === id)!;
  return { job: id, name: `${j.title.en} Bot`, emoji: j.emoji, workspace: specToWorkspace(j.mission.reference, getSandbox(j.mission.sandbox)!), ...extra };
};

test('a squad town: own agents in jobs, scores, sharing, leaving frees jobs, XP once a day', async () => {
  const { d, lab, squads, kid } = await setup();
  const day1 = IST('2026-12-02T10:00:00');
  await kid('a1', 'Blue Falcon');
  await assert.rejects(myTown(d, 'a1', day1), /squad/);
  const sd = { squads, lab };
  const code = (await createSquad(sd, 'a1', { name: squadNameChoices('a1')[0] })).squad!.code;
  await kid('a2', 'Swift Otter');
  await joinSquad(sd, 'a2', { code });

  const empty = await myTown(d, 'a1', day1);
  assert.equal(empty.score, 0);
  assert.equal(empty.level.level, 0);
  assert.equal(empty.jobs_each, 2);
  assert.ok(empty.jobs.every((j) => !j.holder));

  // bad names, empty blocks
  await assert.rejects(setTownJob(d, 'a1', seat('home', { name: 'Call 9876543210' }), day1), /different name/);
  await assert.rejects(setTownJob(d, 'a1', { ...seat('home'), workspace: specToWorkspace(blankSpec('home', 'x', 'explorer'), getSandbox('home')!) }, day1), /"when" block/);

  const before = await lab.store.xpTotal('a1');
  let t = await setTownJob(d, 'a1', seat('home'), day1);
  assert.equal(t.jobs.find((j) => j.id === 'home')!.today!.score, 1000);
  assert.equal(t.score, 250);
  assert.equal((await lab.store.xpTotal('a1')) - before, XP_RULES.townDay);
  t = await setTownJob(d, 'a1', seat('city'), day1 + 1000);
  assert.equal(t.score, 500);
  assert.equal((await lab.store.xpTotal('a1')) - before, XP_RULES.townDay, 'XP once a day, not per job');
  await assert.rejects(setTownJob(d, 'a1', seat('school'), day1 + 2000), /up to 2 jobs/);
  await assert.rejects(setTownJob(d, 'a2', seat('home'), day1 + 3000), /friend in your squad/);
  t = await setTownJob(d, 'a2', seat('school'), day1 + 4000);
  t = await setTownJob(d, 'a2', seat('canteen'), day1 + 5000);
  assert.equal(t.score, 1000);
  assert.equal(t.level.level, 4, 'Star town');
  const home = t.jobs.find((j) => j.id === 'home')!;
  assert.deepEqual(home.holder, { agent: 'Home Helper Bot', emoji: '🏠', by: 'Blue Falcon', mine: false });
  assert.ok(!JSON.stringify(t).includes('a1') && !JSON.stringify(t).includes('workspace'), 'no account ids or blocks leave the server');

  // a new day: scored again, history grows
  const day2 = day1 + 864e5;
  const t2 = await myTown(d, 'a1', day2);
  assert.notEqual(t2.day, t.day);
  assert.equal(t2.score, 1000);
  assert.equal(t2.history.length, 2);
  assert.equal((await lab.store.xpTotal('a1')) - before, 2 * XP_RULES.townDay);

  // taking an agent out, and a member leaving frees their jobs
  t = await setTownJob(d, 'a1', { job: 'city', clear: true }, day2 + 1000);
  assert.equal(t.score, 750);
  await assert.rejects(setTownJob(d, 'a1', { job: 'school', clear: true }, day2 + 2000), /friend in your squad/);
  await leaveSquad(sd, 'a2');
  t = await myTown(d, 'a1', day2 + 3000);
  assert.equal(t.score, 250);
  assert.equal(t.jobs_each, 4);
  assert.equal(t.best, 1000, 'the best day is kept');
  assert.equal(t.level.level, 4);
});

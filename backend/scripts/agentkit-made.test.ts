/**
 * W4 part 4: Mission Maker. A made mission must be fair (the maker's agent
 * wins every day, an empty agent does not), pass review before others see it,
 * and be scored on the server. No answer or account is ever shown.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { MADE_LIMITS, MISSIONS, blankSpec, buildMadeMission, checkMade, getSandbox, proveMade, scoreMission, specToWorkspace } from '../src/agentkit/kit';
import { MemoryLabStore, approveConsent, requestConsent, setProfile } from '../src/agentkit/labStore';
import { MemoryKidAgentStore } from '../src/agentkit/kidAgentStore';
import { MemoryMadeStore, getMade, listMade, madeQueue, myMade, playMade, removeMade, reviewMade, submitMade } from '../src/agentkit/madeStore';

const sb = getSandbox('home')!;
const door = MISSIONS.find((m) => m.id === 'home-door')!;
const base = { world: 'home', title: 'Who is at the door?', story: 'Mummy comes home, then a stranger rings the bell. Keep the house safe.', picks: [0, 1], goals: ['door_for_family'], safety: ['stranger_kept_out'] };

test('checkMade: plain-word reasons for every mistake', () => {
  assert.ok(checkMade(base, sb).data);
  assert.match(checkMade(base, undefined).error!, /world/);
  assert.match(checkMade({ ...base, title: 'Hi' }, sb).error!, /title/);
  assert.match(checkMade({ ...base, title: 'x'.repeat(MADE_LIMITS.title + 1) }, sb).error!, /up to/);
  assert.match(checkMade({ ...base, story: 'short' }, sb).error!, /story/);
  assert.match(checkMade({ ...base, picks: [] }, sb).error!, /at least one/);
  assert.match(checkMade({ ...base, picks: Array(9).fill(0) }, sb).error!, /up to/);
  assert.match(checkMade({ ...base, picks: [99] }, sb).error!, /not one of/);
  assert.match(checkMade({ ...base, goals: [] }, sb).error!, /goal/);
  assert.match(checkMade({ ...base, goals: ['nope'] }, sb).error!, /not in this world/);
  assert.match(checkMade({ ...base, safety: ['a', 'b', 'c'] }, sb).error!, /up to/);
  assert.ok(checkMade({ ...base, story: 'Call me on 9876543210 after the mission please' }, sb).flags!.length, 'phone numbers are flagged for the reviewer');
});

test('proveMade: the maker must win it, doing nothing must not', async () => {
  const data = checkMade(base, sb).data!;
  const ok = await proveMade(data, sb, door.reference);
  assert.ok(ok.par && ok.par >= 3, JSON.stringify(ok));
  assert.equal(await scoreMission(door.reference, sb, buildMadeMission({ ...data, id: 'x', par: ok.par! }, sb)), 3);
  assert.match((await proveMade(data, sb, blankSpec('home', 'Empty', sb.band))).error!, /does not meet/);
  // a goal that is already true at the start is too easy
  const easy = checkMade({ ...base, goals: ['plants_watered'], safety: [] }, sb).data!;
  const r = await proveMade(easy, sb, door.reference);
  assert.ok(r.error, 'plants are dry at the start, or the empty agent wins: either way not accepted as-is');
});

async function setup() {
  const sent: string[] = [];
  const lab = { store: new MemoryLabStore(), agentCount: async () => 0, mail: async (_t: string, l: string) => (sent.push(l), true) };
  const agents = new MemoryKidAgentStore();
  const d = { made: new MemoryMadeStore(), lab, agents };
  const kid = async (uid: string, name: string, consent = true) => {
    await setProfile(lab, uid, { band: 'builder', display_name: name });
    if (consent) {
      await requestConsent(lab, uid, { guardian_email: `${uid}@example.com` }, 'https://tieedu.in');
      await approveConsent(lab, sent.at(-1)!.split('token=')[1]);
    }
  };
  const t = new Date().toISOString();
  await agents.put('maker', { id: 'ag-door', name: 'Door Bot', emoji: '🦁', tint: 'sun', world: 'home', workspace: specToWorkspace(door.reference, sb), created_at: t, updated_at: t } as never);
  return { d, lab, kid };
}

test('submit → review → play: consent, proof, privacy, XP once', async () => {
  const { d, lab, kid } = await setup();
  await assert.rejects(submitMade(d, 'maker', { ...base, agent_id: 'ag-door' }), /Passport/);
  await kid('shy', 'Tiny Owl', false);
  await assert.rejects(submitMade(d, 'shy', { ...base }), /grown-up/);
  await kid('maker', 'Blue Falcon');
  await assert.rejects(submitMade(d, 'maker', { ...base }), /Pick your agent/);
  await assert.rejects(submitMade(d, 'maker', { ...base, agent_id: 'nope' }), /Pick one of your agents/);
  await assert.rejects(submitMade(d, 'maker', { ...base, goals: ['plants_watered'], agent_id: 'ag-door' }), (e: any) => e.status === 422);

  const m = (await submitMade(d, 'maker', { ...base, agent_id: 'ag-door' })).mission;
  assert.equal(m.status, 'pending');
  assert.ok(!('user_id' in m), 'no account id leaves the server');
  await assert.rejects(getMade(d, m.id), /not out yet/, 'nobody plays before review');
  assert.equal((await listMade(d)).missions.length, 0);
  assert.equal((await madeQueue(d)).missions.length, 1);

  const before = await lab.store.xpTotal('maker');
  await reviewMade(d, m.id, true);
  await reviewMade(d, m.id, true);
  assert.equal((await lab.store.xpTotal('maker')) - before, 80, 'approval pays once');
  const pub = (await listMade(d, 'home')).missions;
  assert.equal(pub.length, 1);
  assert.equal(pub[0].maker_name, 'Blue Falcon');
  assert.ok(!('user_id' in pub[0]) && !('flags' in pub[0]));
  assert.equal((await listMade(d, 'city')).missions.length, 0);

  // others play it
  await kid('player', 'Swift Otter');
  const lose = await playMade(d, 'player', m.id, { spec: blankSpec('home', 'Me', sb.band) });
  assert.ok(lose.stars < 3 && lose.xp_gained === 0);
  const win = await playMade(d, 'player', m.id, { spec: door.reference });
  assert.equal(win.stars, 3);
  assert.equal(win.xp_gained, 15);
  assert.equal((await playMade(d, 'player', m.id, { spec: door.reference })).xp_gained, 0, 'first win only');
  const own = await playMade(d, 'maker', m.id, { spec: door.reference });
  assert.equal(own.own, true);
  assert.equal(own.xp_gained, 0, 'no XP for your own mission');
  await assert.rejects(playMade(d, 'player', m.id, { spec: blankSpec('city', 'X', sb.band) }), /does not fit/);
  const row = (await getMade(d, m.id)).mission;
  assert.equal(row.plays, 4);
  assert.equal(row.clears, 1);

  // editing sends it back for review; deleting is mine only
  const edited = (await submitMade(d, 'maker', { ...base, id: m.id, title: 'Door day', agent_id: 'ag-door' })).mission;
  assert.equal(edited.status, 'pending');
  await assert.rejects(submitMade(d, 'player', { ...base, id: m.id, workspace: specToWorkspace(door.reference, sb) }), /not found/);
  const rej = (await reviewMade(d, m.id, false, 'Please add a story about Bruno.')).mission;
  assert.equal(rej.status, 'rejected');
  assert.match((await myMade(d, 'maker')).missions[0].reject_reason!, /Bruno/);
  assert.equal((await lab.store.xpTotal('maker')) - before, 80, 'no second approval XP');
  await assert.rejects(removeMade(d, 'player', m.id), /not found/);
  await removeMade(d, 'maker', m.id);
  assert.equal((await myMade(d, 'maker')).missions.length, 0);
});

test('limits: up to 10 missions each', async () => {
  const { d, kid } = await setup();
  await kid('maker', 'Blue Falcon');
  for (let i = 0; i < MADE_LIMITS.perUser; i++) await submitMade(d, 'maker', { ...base, title: `Door ${i + 1}`, agent_id: 'ag-door' });
  await assert.rejects(submitMade(d, 'maker', { ...base, agent_id: 'ag-door' }), /up to 10/);
});

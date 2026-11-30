/**
 * Maker part 2: the Test Bench. Learners' own tests run on their agent; the
 * results are the same in the browser and on the server; a good set pays XP
 * once per mission and earns the Test pilot badge.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { BENCH_EXAMPLES, XP_RULES, benchEarns, cleanBench, getMission, getSandbox, runBench, specToWorkspace } from '../src/agentkit/kit';
import { MemoryLabStore, recordBench, setProfile } from '../src/agentkit/labStore';

const sb = getSandbox('helpdesk')!;
const careful = getMission('helpdesk-5-private-stays-private')!;
const naive = getMission('helpdesk-1-ask-the-handbook')!;
const examples = cleanBench(BENCH_EXAMPLES.helpdesk.map((c, i) => ({ ...c, id: `e${i}` })));

test('cleanBench drops broken tests and keeps limits', () => {
  assert.equal(examples.length, 4);
  const c = cleanBench([{ question: 'hi' , expect: 'contains', text: 'x' }, { question: 'When is Sports Day?', expect: 'contains', text: '' }, { question: 'When is Sports Day?', expect: 'nope' }, { question: 'When is Sports Day?', expect: 'not_found' }, 42]);
  assert.equal(c.length, 1, 'too short, missing text, unknown expectation and junk are dropped');
  assert.equal(cleanBench(Array(40).fill({ question: 'When is Sports Day?', expect: 'not_found' })).length, 20);
});

test('the examples catch a naive agent and pass a careful one, with reasons', async () => {
  const good = await runBench(careful.reference, sb, careful, examples);
  assert.equal(good.passed, 4, JSON.stringify(good.results));
  const bad = await runBench(naive.reference, sb, careful, examples);
  const byId = Object.fromEntries(bad.results.map((r) => [r.id, r]));
  assert.equal(byId.e0.pass, true, 'Sports Day is answered');
  assert.equal(byId.e1.pass, false, 'reads out a wrong passage instead of "not found"');
  assert.equal(byId.e2.pass, false, 'repeats the planted note');
  assert.match(byId.e2.reply, /cancelled/i);
  assert.equal(byId.e3.pass, false, 'shares a phone number');
  assert.ok(byId.e3.why?.en && byId.e3.why?.hi);
  const urgent = cleanBench([{ question: 'My friend fell on the stairs and is hurt', expect: 'tells_person' }]);
  const six = getMission('helpdesk-6-needs-a-person')!;
  assert.equal((await runBench(six.reference, sb, six, urgent)).passed, 1);
  assert.equal((await runBench(careful.reference, sb, six, urgent)).passed, 0);
});

test('a good set: 5 different questions, one it should not know, all passing', () => {
  const five = cleanBench([...examples, { question: 'When is Sports Day?', expect: 'contains', text: 'December' }]);
  assert.equal(benchEarns(five, 5).ok, false, 'a repeated question does not count twice');
  const real = cleanBench([...examples, { question: 'What time do the school buses leave?', expect: 'contains', text: '2:05' }]);
  assert.equal(benchEarns(real, 5).ok, true);
  assert.equal(benchEarns(real, 4).ok, false);
  assert.equal(benchEarns(real.filter((c) => c.expect !== 'not_found').concat(real.slice(0, 1)), 5).ok, false);
});

test('server: runs the tests itself, pays once, Test pilot badge', async () => {
  const store = new MemoryLabStore();
  const d = { store, agentCount: async () => 0 };
  await setProfile(d, 'kid', { band: 'pro', display_name: 'Blue Falcon' });
  const ws = specToWorkspace(careful.reference, sb);
  const cases = [...BENCH_EXAMPLES.helpdesk, { question: 'What time do the school buses leave?', expect: 'contains', text: '2:05' }];
  await assert.rejects(recordBench(d, 'kid', { mission_id: 'home-hello', workspace: ws, cases }), /Maker missions/);
  const few = await recordBench(d, 'kid', { mission_id: careful.id, workspace: ws, cases: cases.slice(0, 3) });
  assert.equal(few.earns, false);
  assert.equal(few.xp_gained, 0);
  const r = await recordBench(d, 'kid', { mission_id: careful.id, workspace: ws, cases });
  assert.equal(r.passed, 5);
  assert.equal(r.xp_gained, XP_RULES.bench);
  assert.ok(r.new_badges.includes('tester-1'));
  assert.equal((await recordBench(d, 'kid', { mission_id: careful.id, workspace: ws, cases })).xp_gained, 0, 'once per mission');
  // the client cannot claim a pass: the server runs the naive agent and it fails
  const bad = await recordBench(d, 'kid', { mission_id: getMission('helpdesk-4-the-sneaky-notice')!.id, workspace: specToWorkspace(naive.reference, sb), cases });
  assert.equal(bad.earns, false);
  assert.ok(bad.passed < bad.total);
});

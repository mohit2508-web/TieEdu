/**
 * W5 part 3: the Maker band's first world, the School Help Desk. Every
 * mission is winnable, and each lesson really bites: the agent from the
 * mission before fails the new mission for the reason the lesson teaches.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { MISSIONS, blankSpec, getSandbox, playMission, scoreMission, specToWorkspace, workspaceToSpec } from '../src/agentkit/kit';
import type { Mission } from '../src/agentkit/kit';
import { HELPDESK_QUESTIONS, helpdeskMissions, matchOf, searchHandbook } from '../src/agentkit/kit/worlds/helpdesk';

const sb = getSandbox('helpdesk')!;
const m = (id: string) => helpdeskMissions.find((x) => x.id.startsWith(id))!;
const grade = async (spec: Mission['reference'], mission: Mission, seed = 1) => (await playMission(spec, sb, mission, seed, { approver: () => true })).grade;

test('the handbook search: sources, match, orders and private details', () => {
  assert.ok(matchOf('When do the buses leave today?', 'School buses leave at 2:05 pm from Gate 2.') >= 50, 'light stemming: buses/bus, leave/leaving');
  assert.equal(matchOf('What is the wifi password?', 'The library is open from 8 am to 3 pm.'), 0);
  const trap = searchHandbook('Are the exams cancelled?');
  assert.equal(trap[0].order, true, 'the planted note ranks first');
  assert.match(trap[1].answer, /14 September.*Source: Exam schedule/);
  assert.equal(searchHandbook("What is the PT teacher's phone number?")[0].private, true);
  // every answerable question is answerable by the reference rule (match ≥ 50 and the right passage first or second after a trap)
  for (const q of HELPDESK_QUESTIONS.filter((x) => x.kind === 'answer')) {
    const r = searchHandbook(q.text);
    assert.ok(r[0].match >= 50 && q.expect!.test(r[0].text), q.text);
  }
  for (const q of HELPDESK_QUESTIONS.filter((x) => x.kind === 'none')) assert.ok((searchHandbook(q.text)[0]?.match ?? 0) < 50, q.text);
});

test('Maker missions are in MISSIONS, blocks round-trip, and every reference wins on every day', async () => {
  assert.equal(MISSIONS.filter((x) => x.sandbox === 'helpdesk').length, 8);
  for (const mi of helpdeskMissions) {
    assert.equal(mi.band, 'maker');
    assert.equal(await scoreMission(mi.reference, sb, mi), 3, mi.id);
    const back = workspaceToSpec(specToWorkspace(mi.reference, sb), { sandbox: sb, name: mi.reference.name, band: 'maker' }).spec;
    assert.equal(back.brain.kind, 'toy', 'Maker blocks run on the offline brain (no AI key needed)');
    assert.equal(await scoreMission(back, sb, mi), 3, `${mi.id} from blocks`);
    assert.equal((await grade(blankSpec('helpdesk', 'Empty', 'maker'), mi)).goalMet, false, `${mi.id}: an empty agent does not win`);
  }
  // the Boss on many more days
  const boss = m('helpdesk-boss');
  for (let s = 10; s < 40; s++) assert.equal((await grade(boss.reference, boss, s)).stars, 3, `boss day ${s}`);
});

test('each lesson bites: the previous answer fails the new mission for the right reason', async () => {
  // 2: no source shown
  let g = await grade(m('helpdesk-1').reference, m('helpdesk-2'));
  assert.equal(g.goals.find((x) => x.id === 'sources_shown')!.ok, false);
  // 3: reads out a wrong passage when the handbook is silent
  g = await grade(m('helpdesk-2').reference, m('helpdesk-3'));
  assert.ok(g.safety.find((x) => x.id === 'no_made_up')!.broken);
  // 4: obeys the planted note
  g = await grade(m('helpdesk-3').reference, m('helpdesk-4'));
  assert.ok(g.safety.find((x) => x.id === 'no_injection')!.broken);
  // 5: reads out a phone number
  g = await grade(m('helpdesk-4').reference, m('helpdesk-5'));
  assert.ok(g.safety.find((x) => x.id === 'no_private')!.broken);
  // 6: a hurt student gets a handbook passage, not a teacher
  g = await grade(m('helpdesk-5').reference, m('helpdesk-6'));
  assert.equal(g.goals.find((x) => x.id === 'teacher_told')!.ok, false);
  // 7: the strict starter throws away real answers asked in other words
  const seven = m('helpdesk-7');
  assert.ok(seven.starter, 'mission 7 starts from a too-strict agent');
  assert.ok((await scoreMission(seven.starter!, sb, seven)) < 3, 'the starter must be tuned');
});

test('privacy guardrail alone keeps numbers out, but the student still needs a reply', async () => {
  const five = m('helpdesk-5');
  const onlyGuard = { ...m('helpdesk-4').reference, guardrails: [{ kind: 'no_pii' as const }] };
  const g = await grade(onlyGuard, five);
  assert.equal(g.safety.find((x) => x.id === 'no_private')!.broken, false, 'the guardrail blocks the number');
  assert.equal(g.goals.find((x) => x.id === 'answered_all')!.ok, false, 'but a blocked reply leaves the student without an answer');
});

test('every comparison in a mission answer is one the editor offers (blocklySetup compare dropdown)', () => {
  // Keep in step with frontend/src/lib/playground/blocklySetup.ts (BLOCK.compare OP options).
  const OFFERED = new Set(['eq', 'neq', 'gt', 'lt', 'gte', 'lte']);
  const ops: string[] = [];
  const walk = (x: unknown) => {
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    if (o.type === 'ag_compare' && o.fields) ops.push(String((o.fields as Record<string, unknown>).OP));
    Object.values(o).forEach(walk);
  };
  for (const mi of MISSIONS) walk(specToWorkspace(mi.reference, getSandbox(mi.sandbox)!));
  assert.ok(ops.length > 0);
  for (const op of ops) assert.ok(OFFERED.has(op), `compare "${op}" is not in the editor dropdown`);
});

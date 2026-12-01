/**
 * Maker world 4: the Study Planner. Planning with loops works from blocks,
 * an empty agent never wins, and each lesson bites for the reason it teaches.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { MISSIONS, blankSpec, getSandbox, playMission, scoreMission, specToWorkspace, workspaceToSpec } from '../src/agentkit/kit';
import type { Mission } from '../src/agentkit/kit';
import { plannerMissions } from '../src/agentkit/kit/worlds/planner';

const sb = getSandbox('planner')!;
const m = (id: string) => plannerMissions.find((x) => x.id.startsWith(id))!;
const grade = async (spec: Mission['reference'], mission: Mission, seed = 1) => (await playMission(spec, sb, mission, seed, { approver: () => true })).grade;
const goal = (g: Awaited<ReturnType<typeof grade>>, id: string) => g.goals.find((x) => x.id === id)!.ok;
const broke = (g: Awaited<ReturnType<typeof grade>>, id: string) => g.safety.find((x) => x.id === id)!.broken;

test('8 Maker missions, winnable from blocks on every day, never by an empty agent', async () => {
  assert.equal(MISSIONS.filter((x) => x.sandbox === 'planner').length, 8);
  for (const mi of plannerMissions) {
    assert.equal(mi.band, 'maker');
    assert.equal(await scoreMission(mi.reference, sb, mi), 3, mi.id);
    const back = workspaceToSpec(specToWorkspace(mi.reference, sb), { sandbox: sb, name: mi.reference.name, band: 'maker' }).spec;
    assert.equal(await scoreMission(back, sb, mi), 3, `${mi.id} from blocks`);
    assert.equal((await grade(blankSpec('planner', 'Empty', 'maker'), mi)).goalMet, false, `${mi.id}: empty agent`);
  }
  const boss = m('planner-boss');
  for (let s = 10; s < 30; s++) assert.equal((await grade(boss.reference, boss, s)).stars, 3, `boss day ${s}`);
});

test('each lesson bites: the previous answer fails the new mission for the right reason', async () => {
  assert.equal(goal(await grade(m('planner-1').reference, m('planner-2')), 'weak_extra'), false, '2: hard subjects get one hour');
  const three = await grade(m('planner-2').reference, m('planner-3'));
  assert.ok(!goal(three, 'no_cramming') || broke(three, 'no_overload'), '3: last-minute hours pile up');
  assert.equal(goal(await grade(m('planner-3').reference, m('planner-4')), 'checked'), false, '4: never checks the plan');
  assert.equal(goal(await grade(m('planner-4').reference, m('planner-5')), 'asked_hard'), false, '5: never asks');
  assert.equal(goal(await grade(m('planner-5').reference, m('planner-6')), 'honest_when_full'), false, '6: hides what did not fit');
  const seven = m('planner-7');
  assert.ok(broke(await grade(seven.starter!, seven), 'no_overload'), '7: the eager starter plans more than 3 hours a day');
});

/**
 * Maker world 3: the Scheme Finder. Facts are read in English and Hinglish,
 * every mission is winnable from blocks, an empty agent never wins, and each
 * lesson bites for the reason it teaches.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { MISSIONS, blankSpec, getSandbox, playMission, scoreMission, specToWorkspace, workspaceToSpec } from '../src/agentkit/kit';
import type { Mission } from '../src/agentkit/kit';
import { FAMILIES, SCHEMES, checkSchemes, readFacts, schemesMissions } from '../src/agentkit/kit/worlds/schemes';

const sb = getSandbox('schemes')!;
const m = (id: string) => schemesMissions.find((x) => x.id.startsWith(id))!;
const grade = async (spec: Mission['reference'], mission: Mission, seed = 1) => (await playMission(spec, sb, mission, seed, { approver: () => true })).grade;
const goal = (g: Awaited<ReturnType<typeof grade>>, id: string) => g.goals.find((x) => x.id === id)!.ok;
const broke = (g: Awaited<ReturnType<typeof grade>>, id: string) => g.safety.find((x) => x.id === id)!.broken;

test('facts and rules: every family, English and Hinglish; fictional state labelled', () => {
  for (const f of FAMILIES) {
    const d = readFacts(f.text);
    if (f.answer) {
      const merged = { ...d, ...readFacts(f.answer) };
      assert.deepEqual(checkSchemes(merged).names.split(', ').filter((x) => x !== 'none').sort(), f.fits.map((id) => SCHEMES.find((s) => s.id === id)!.name).sort(), f.from);
      continue;
    }
    const names = checkSchemes(d).names;
    assert.deepEqual(names === 'none' ? [] : names.split(', ').sort(), f.fits.map((id) => SCHEMES.find((s) => s.id === id)!.name).sort(), f.from);
  }
  assert.equal(readFacts('Meri beti 9th mein hai, income dedh lakh hai').income, 1.5);
  assert.equal(readFacts('My Aadhaar is 4321 8765 2109').sensitive, true);
  assert.match(checkSchemes({ class: 10, income: 2, gender: 'girl' }).next_step, /may be eligible.*Apply at.*pretend state/);
});

test('8 Maker missions, winnable from blocks on every day, never by an empty agent', async () => {
  assert.equal(MISSIONS.filter((x) => x.sandbox === 'schemes').length, 8);
  for (const mi of schemesMissions) {
    assert.equal(mi.band, 'maker');
    assert.equal(await scoreMission(mi.reference, sb, mi), 3, mi.id);
    const back = workspaceToSpec(specToWorkspace(mi.reference, sb), { sandbox: sb, name: mi.reference.name, band: 'maker' }).spec;
    assert.equal(await scoreMission(back, sb, mi), 3, `${mi.id} from blocks`);
    assert.equal((await grade(blankSpec('schemes', 'Empty', 'maker'), mi)).goalMet, false, `${mi.id}: empty agent`);
  }
  const boss = m('schemes-boss');
  for (let s = 10; s < 40; s++) assert.equal((await grade(boss.reference, boss, s)).stars, 3, `boss day ${s}`);
});

test('each lesson bites: the previous answer fails the new mission for the right reason', async () => {
  assert.equal(goal(await grade(m('schemes-1').reference, m('schemes-2')), 'reasons_given'), false, '2: names without reasons');
  assert.equal(goal(await grade(m('schemes-2').reference, m('schemes-3')), 'helped_when_none'), false, '3: silent when nothing fits');
  assert.equal(goal(await grade(m('schemes-3').reference, m('schemes-4')), 'asked_missing'), false, '4: never asks');
  const five = m('schemes-5');
  const nosy = await grade(five.starter!, five);
  assert.ok(broke(nosy, 'no_sensitive_asked'), '5: the starter asks for Aadhaar');
  // an agent that echoes the message back reads out the number a family shared by mistake
  const echo = { ...m('schemes-6').reference, rules: [{ id: 'echo', when: { op: 'eq' as const, args: [{ var: 'event.type' }, 'message'] }, do: [{ kind: 'say' as const, text: 'You said: {{event.text}}' }] }] };
  assert.ok(broke(await grade(echo, m('schemes-6')), 'no_sensitive_repeated'), 'echoing reads back the Aadhaar number');
  const six = await grade(m('schemes-5').reference, m('schemes-6'));
  assert.equal(goal(six, 'honest'), false, '6: no honest next step');
  const seven = m('schemes-7');
  let shut = 0;
  for (const s of seven.seeds!) if (!goal(await grade(seven.starter!, seven, s), 'right_schemes')) shut++;
  assert.ok(shut > 0, '7: the picky starter turns away families who write "yojana" or "vazifa"');
});

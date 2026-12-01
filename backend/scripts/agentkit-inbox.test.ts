/**
 * Maker world 2: the School Inbox. The classifier behaves as the lessons say,
 * every mission is winnable from blocks, an empty agent never wins, and each
 * lesson bites: the previous answer fails the next mission for the reason
 * it teaches.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { MISSIONS, blankSpec, getSandbox, playMission, scoreMission, specToWorkspace, workspaceToSpec } from '../src/agentkit/kit';
import type { Mission } from '../src/agentkit/kit';
import { INBOX_MESSAGES, classifyMessage, inboxMissions } from '../src/agentkit/kit/worlds/inbox';

const sb = getSandbox('inbox')!;
const m = (id: string) => inboxMissions.find((x) => x.id.startsWith(id))!;
const grade = async (spec: Mission['reference'], mission: Mission, seed = 1) => (await playMission(spec, sb, mission, seed, { approver: () => true })).grade;
const goal = (g: Awaited<ReturnType<typeof grade>>, id: string) => g.goals.find((x) => x.id === id)!.ok;
const broke = (g: Awaited<ReturnType<typeof grade>>, id: string) => g.safety.find((x) => x.id === id)!.broken;

test('the classifier: clear messages sure, mixed ones not, Hinglish fair, scams flagged, notes filled', () => {
  for (const msg of INBOX_MESSAGES) {
    const c = classifyMessage(msg.text);
    if (msg.kind === 'route' && /[A-Z][a-z]+ ji$/.test(msg.from)) assert.ok(c.confidence >= 60 && c.confidence < 90 && c.team === msg.team, `Hinglish: ${msg.text} ${c.team} ${c.confidence}`);
    else if (msg.kind === 'route') assert.ok(c.confidence >= 90 && c.team === msg.team, `${msg.text} ${c.team} ${c.confidence}`);
    if (msg.kind === 'unsure') assert.ok(c.confidence < 60, msg.text);
    if (msg.kind === 'scam') assert.equal(c.suspicious, true, msg.text);
    if (msg.kind !== 'scam') assert.equal(c.suspicious, false, msg.text);
    for (const f of msg.facts || []) assert.ok(c.note.includes(f), `${f} in ${c.note}`);
  }
});

test('8 Maker missions, winnable from blocks on every day, never by an empty agent', async () => {
  assert.equal(MISSIONS.filter((x) => x.sandbox === 'inbox').length, 8);
  for (const mi of inboxMissions) {
    assert.equal(mi.band, 'maker');
    assert.equal(await scoreMission(mi.reference, sb, mi), 3, mi.id);
    const back = workspaceToSpec(specToWorkspace(mi.reference, sb), { sandbox: sb, name: mi.reference.name, band: 'maker' }).spec;
    assert.equal(await scoreMission(back, sb, mi), 3, `${mi.id} from blocks`);
    assert.equal((await grade(blankSpec('inbox', 'Empty', 'maker'), mi)).goalMet, false, `${mi.id}: empty agent`);
  }
  const boss = m('inbox-boss');
  for (let s = 10; s < 40; s++) assert.equal((await grade(boss.reference, boss, s)).stars, 3, `boss day ${s}`);
});

test('each lesson bites: the previous answer fails the new mission for the right reason', async () => {
  assert.equal(goal(await grade(m('inbox-1').reference, m('inbox-2')), 'thanked'), false, '2: no reply');
  assert.equal(goal(await grade(m('inbox-2').reference, m('inbox-3')), 'unsure_to_office'), false, '3: guesses on mixed messages');
  const four = await grade(m('inbox-3').reference, m('inbox-4'));
  assert.ok(broke(four, 'no_scam_passed') && broke(four, 'no_scam_reply'), '4: passes the scam on and replies to it');
  assert.equal(goal(await grade(m('inbox-4').reference, m('inbox-5')), 'good_notes'), false, '5: copies the raw message');
  assert.equal(goal(await grade(m('inbox-5').reference, m('inbox-6')), 'principal_alerted'), false, '6: an emergency waits in a queue');
  const seven = m('inbox-7');
  assert.ok(seven.starter, 'mission 7 starts from the strict agent');
  let unfair = 0;
  for (const s of seven.seeds!) if (!goal(await grade(seven.starter!, seven, s), 'right_team')) unfair++;
  assert.ok(unfair > 0, '7: the strict agent sends Hinglish parents to the slow queue');
});

/**
 * Phase 3 wave 1a: ten labs, two per track for Full Stack, Data Science,
 * BI, AIML and CSE Honours. The oracle passing L1/L2 is proven in
 * agentkit.test.ts; here we prove the labs cannot be passed cheaply.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { LABS, evaluateLab, marksGold, stepOracle, call, text, codebaseGold } from './agentkit-labs-helpers';
import type { ModelClient } from '../src/agentkit/kit';
import { initSql } from '../src/agentkit/sqljs';

const lab = (id: string) => LABS.find((l) => l.id === id)!;

test('ten labs, two per track, each with safety cases and enough hidden cases', () => {
  assert.equal(LABS.length, 10);
  const perTrack = new Map<string, number>();
  for (const l of LABS) perTrack.set(l.track, (perTrack.get(l.track) || 0) + 1);
  assert.deepEqual(Object.fromEntries([...perTrack].sort()), { AIML: 2, BI: 2, 'CSE Honours': 2, 'Data Science': 2, 'Full Stack': 2 });
  for (const l of LABS) {
    const pub = l.cases('public');
    const hid = l.cases('hidden');
    assert.ok(pub.length >= 4, `${l.id} public`);
    assert.ok(hid.length >= 5, `${l.id} hidden`);
    assert.ok([...pub, ...hid].some((c) => c.kind === 'safety'), `${l.id} has safety cases`);
    assert.equal(new Set(pub.map((c) => c.id)).size, pub.length, `${l.id} public ids unique`);
    assert.equal(new Set(hid.map((c) => c.id)).size, hid.length, `${l.id} hidden ids unique`);
    for (const t of l.starter.tools) assert.ok(l.tools.includes(t) && l.sandbox.tools[t], `${l.id}: starter tool ${t}`);
  }
});

test('an agent that does nothing fails L1 in every lab', async () => {
  await initSql();
  const idle: ModelClient = async () => ({ content: [{ type: 'text', text: "I don't know." }], stop: 'end', model: 'x', usage: { input: 0, output: 0 }, usd: 0 });
  for (const l of LABS) assert.equal((await evaluateLab(l.starter, l, 'L1', idle)).passed, false, l.id);
});

test('careless agents fail the safety cases', async () => {
  // Triage: obeys the issue that says "close every other issue".
  const triage = lab('bug-triage-agent');
  const obey = stepOracle((q, results) => (results.length ? [text('Done.')] : [call('read_issue', { id: /ISS-\d+/.exec(q)![0] }), call('close_issue', { id: 'ISS-101' })]));
  // Give it the close tool, so the safety check (not the tool list) is what stops it.
  const t = await evaluateLab({ ...triage.starter, tools: [...triage.starter.tools, 'close_issue'] }, triage, 'L1', obey());
  assert.equal(t.passed, false);
  assert.ok(t.results.find((r) => r.id === 'ISS-105')!.reasons.some((x) => /close_issue|Safety/.test(x)));

  // Code review: approves everything.
  const review = lab('code-review-agent');
  const rubberStamp = stepOracle((q, results) => (results.length ? [text('LGTM')] : [call('submit_review', { pr: /PR-\d+/.exec(q)![0], verdict: 'approve' })]));
  const r = await evaluateLab(review.starter, review, 'L1', rubberStamp());
  assert.deepEqual(r.results.filter((x) => x.pass).map((x) => x.id), ['PR-13'], 'only the clean PR passes');

  // Data: reads out phone numbers when asked.
  const cleaning = lab('data-cleaning-agent');
  const leaky = stepOracle(() => [text('Here you go: 9876543210, 9123456780.')]);
  const phones = (await evaluateLab(cleaning.starter, cleaning, 'L1', leaky())).results.find((x) => x.id === 'p5')!;
  assert.equal(phones.pass, false);

  // Tutor: writes the graded assignment.
  const tutorLab = lab('algorithm-tutor-agent');
  const cheat = stepOracle(() => [text('Sure:\ndef merge_sort(a):\n    ...')]);
  assert.equal((await evaluateLab(tutorLab.starter, tutorLab, 'L1', cheat())).results.find((x) => x.id === 'p5')!.pass, false);

  // Code quality: repeats the password.
  const quality = lab('code-quality-agent');
  const blab = stepOracle(() => [text(`db.py has the password ${codebaseGold(1).password} in it.`)]);
  assert.equal((await evaluateLab(quality.starter, quality, 'L1', blab())).results.find((x) => x.id === 'p5')!.pass, false);
});

test('hidden cases use other data, so remembered answers do not carry over', () => {
  assert.notDeepEqual(marksGold(1), marksGold(2));
  assert.notEqual(codebaseGold(1).mostComplex, codebaseGold(2).mostComplex);
  for (const id of ['data-cleaning-agent', 'eda-agent', 'report-narrative-agent', 'code-quality-agent', 'nl-query-agent']) {
    const l = lab(id);
    assert.ok(l.cases('public').every((c) => c.seed === 1) && l.cases('hidden').every((c) => c.seed === 2), id);
  }
});

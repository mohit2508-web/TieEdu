/** TiEEdu Exam E3c: results rules (pure). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanRule, decide, decisionsHash, histogram, percentiles, ranks, type ResultRow } from '../src/drives/results';

const row = (id: string, score: number | null, extra: Partial<ResultRow> = {}): ResultRow => ({
  candidate_id: id, appeared: score !== null, score, section_scores: score === null ? null : [{ key: 'apt', title: 'Aptitude', score: score / 2 }, { key: 'code', title: 'Coding', score: score / 2 }],
  flagged: false, override: null, override_reason: null, interview: null, ...extra,
});
const SECTIONS = [{ key: 'apt', max: 50 }, { key: 'code', max: 50 }];

test('rule validation', () => {
  assert.deepEqual(cleanRule({ type: 'cutoff', value: 60 }, SECTIONS).errors, []);
  assert.ok(cleanRule({ type: 'cutoff', value: 120 }, SECTIONS).errors.length);
  assert.ok(cleanRule({ type: 'top_n', value: 2.5 }, SECTIONS).errors.length);
  assert.ok(cleanRule({ type: 'top_percent', value: 0 }, SECTIONS).errors.length);
  assert.ok(cleanRule({ type: 'cutoff', value: 10, section_minimums: { nope: 5 } }, SECTIONS).errors.length);
  assert.deepEqual(cleanRule({ type: 'cutoff', value: 10, section_minimums: { apt: 20, code: '' } }, SECTIONS).rule.section_minimums, { apt: 20 });
  assert.equal(cleanRule({ type: 'cutoff', value: 1 }, SECTIONS).rule.exclude_flagged, true, 'flagged excluded by default');
});

test('percentiles and ranks with ties', () => {
  assert.deepEqual(ranks([90, 70, 70, 50]), [1, 2, 2, 4]);
  assert.deepEqual(percentiles([90, 70, 70, 50]), [100, 50, 50, 0]);
  assert.deepEqual(percentiles([42]), [100]);
});

test('cut-off: absent, flagged and section minimums come first, each with a reason', () => {
  const rows = [row('a', 80), row('b', 59), row('c', null), row('d', 90, { flagged: true }), row('e', 70, { section_scores: [{ key: 'apt', title: 'Aptitude', score: 10 }, { key: 'code', title: 'Coding', score: 60 }] })];
  const d = decide(rows, { type: 'cutoff', value: 60, section_minimums: { apt: 20 }, exclude_flagged: true }, 'assessment');
  assert.deepEqual(d.map((x) => x.decision), ['shortlisted', 'rejected', 'rejected', 'rejected', 'rejected']);
  assert.match(d[1].reason, /Below the cut-off \(60\)/);
  assert.match(d[2].reason, /Did not take the exam/);
  assert.match(d[3].reason, /integrity review/);
  assert.match(d[4].reason, /minimum marks in Aptitude/);
  const keep = decide(rows, { type: 'cutoff', value: 60, section_minimums: {}, exclude_flagged: false }, 'assessment');
  assert.equal(keep[3].decision, 'shortlisted', 'flagged kept when the organisation chooses');
});

test('top N and top %: ties at the boundary all go through', () => {
  const rows = [row('a', 90), row('b', 80), row('c', 80), row('d', 70), row('e', null)];
  assert.deepEqual(decide(rows, { type: 'top_n', value: 2, section_minimums: {}, exclude_flagged: true }, 'assessment').map((x) => x.decision), ['shortlisted', 'shortlisted', 'shortlisted', 'rejected', 'rejected']);
  assert.deepEqual(decide(rows, { type: 'top_percent', value: 25, section_minimums: {}, exclude_flagged: true }, 'assessment').map((x) => x.decision), ['shortlisted', 'rejected', 'rejected', 'rejected', 'rejected'], '25% of the 4 who appeared = 1');
});

test('overrides win and say who decided; interviews need an entry', () => {
  const rows = [row('a', 10, { override: 'include', override_reason: 'Strong project work' }), row('b', 99, { override: 'exclude', override_reason: 'Already employed with us' })];
  const d = decide(rows, { type: 'cutoff', value: 50, section_minimums: {}, exclude_flagged: true }, 'assessment');
  assert.equal(d[0].decision, 'shortlisted');
  assert.match(d[0].reason, /Strong project work/);
  assert.equal(d[1].decision, 'rejected');
  const iv = decide([row('x', null, { interview: 'pass' }), row('y', null, { interview: 'fail' }), row('z', null)], { type: 'cutoff', value: 0, section_minimums: {}, exclude_flagged: true }, 'interview');
  assert.deepEqual(iv.map((x) => x.decision), ['shortlisted', 'rejected', null]);
});

test('decisions hash changes when any decision changes; histogram buckets', () => {
  const a = decisionsHash([{ candidate_id: 'a', decision: 'shortlisted', reason: '' }, { candidate_id: 'b', decision: 'rejected', reason: '' }]);
  assert.equal(a, decisionsHash([{ candidate_id: 'b', decision: 'rejected', reason: 'x' }, { candidate_id: 'a', decision: 'shortlisted', reason: 'y' }]));
  assert.notEqual(a, decisionsHash([{ candidate_id: 'a', decision: 'rejected', reason: '' }, { candidate_id: 'b', decision: 'rejected', reason: '' }]));
  assert.deepEqual(histogram([0, 0.05, 0.55, 1]), [2, 0, 0, 0, 0, 1, 0, 0, 0, 1]);
});

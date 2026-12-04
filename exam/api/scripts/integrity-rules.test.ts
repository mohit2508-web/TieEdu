/** TiEEdu Exam E4c: integrity rating, pair checks and review rules (pure). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { canVote, codeShingles, codeSimilarity, isAnswerPair, outcome, rate, sharedWrong, type IntegrityInput, type Vote } from '../src/runner/integrity';

const base: IntegrityInput = { submitReason: 'candidate', strikes: 0, events: {}, proctorWarnings: 0, durationMs: 3600_000, usedMs: 2400_000, scorePct: 60, pairs: [] };

test('a clean attempt is green; small things amber; serious or combined things red', () => {
  assert.equal(rate(base).rating, 'green');
  assert.equal(rate({ ...base, events: { copy: 5 } }).rating, 'green', 'copy alone is not counted');
  assert.equal(rate({ ...base, strikes: 2 }).rating, 'amber');
  assert.equal(rate({ ...base, events: { no_face: 10 } }).rating, 'amber', 'capped: a long no-face streak alone is amber, not red');
  assert.equal(rate({ ...base, events: { phone_detected: 2 } }).rating, 'red');
  assert.equal(rate({ ...base, submitReason: 'strike_limit' }).rating, 'red');
  assert.equal(rate({ ...base, submitReason: 'terminated' }).rating, 'red');
  assert.equal(rate({ ...base, usedMs: 600_000, scorePct: 95 }).rating, 'amber', 'full marks in a quarter of the time is looked at');
  assert.equal(rate({ ...base, pairs: [{ kind: 'code', otherExamId: 'TX-1', detail: {} }] }).rating, 'amber');
  assert.equal(rate({ ...base, pairs: [{ kind: 'code', otherExamId: 'TX-1', detail: {} }, { kind: 'ip', otherExamId: 'TX-1', detail: {} }] }).rating, 'red', 'copied code from the same network');
  const crowd = rate({ ...base, pairs: ['TX-1', 'TX-2', 'TX-3'].map((o) => ({ kind: 'ip' as const, otherExamId: o, detail: {} })) });
  assert.equal(crowd.rating, 'green', 'sharing a network alone is only a hint');
  assert.equal(crowd.signals.length, 1);
  const r = rate({ ...base, strikes: 1, events: { voice: 2 } });
  assert.ok(r.signals.every((s) => s.label && s.points > 0), 'every point has a reason a person can read');
});

test('identical wrong answers: needs several, and most of them', () => {
  const a = new Map([['q1', '"A"'], ['q2', '"C"'], ['q3', '"D"'], ['q4', '"A"'], ['q5', '"B"']]);
  const b = new Map([['q1', '"A"'], ['q2', '"C"'], ['q3', '"D"'], ['q4', '"A"'], ['q9', '"B"']]);
  assert.ok(isAnswerPair(sharedWrong(a, b)));
  assert.ok(!isAnswerPair(sharedWrong(new Map([['q1', '"A"'], ['q2', '"B"']]), new Map([['q1', '"A"'], ['q2', '"B"']]))), 'two shared wrong answers prove nothing');
});

test('code fingerprint ignores renamed variables, comments and spacing; different solutions differ', () => {
  const orig = `def solve(nums, target):\n    seen = {}\n    for i, x in enumerate(nums):\n        need = target - x\n        if need in seen:\n            return [seen[need], i]\n        seen[x] = i\n    return []\n\nn = int(input())\narr = list(map(int, input().split()))\nt = int(input())\nprint(*solve(arr, t))\n`;
  const renamed = `# my own solution\ndef f(a,   b):\n    d = {}\n    for j, y in enumerate(a):\n        w = b - y\n        if w in d:\n            return [d[w], j]\n        d[y] = j\n    return []\nm = int(input())\nq = list(map(int, input().split()))\nk = int(input())\nprint(*f(q, k))\n`;
  const other = `n = int(input())\narr = list(map(int, input().split()))\nt = int(input())\nfor i in range(n):\n    for j in range(i + 1, n):\n        if arr[i] + arr[j] == t:\n            print(i, j)\n            raise SystemExit\nprint()\n`;
  assert.ok(codeSimilarity(codeShingles(orig), codeShingles(renamed)) >= 0.85);
  assert.ok(codeSimilarity(codeShingles(orig), codeShingles(other)) < 0.5);
  assert.equal(codeSimilarity(codeShingles('print(1)'), codeShingles('print(1)')), 0, 'tiny programs are never compared');
});

test('review: amber cleared by one; invalid always needs two; disagreement goes to a lead', () => {
  const v = (staffId: string, vote: 'clear' | 'invalid', escalation = false): Vote => ({ staffId, vote, escalation });
  assert.equal(outcome('green', []), 'cleared');
  assert.equal(outcome('amber', []), 'needs_review');
  assert.equal(outcome('amber', [v('a', 'clear')]), 'cleared');
  assert.equal(outcome('amber', [v('a', 'invalid')]), 'needs_second');
  assert.equal(outcome('amber', [v('a', 'invalid'), v('b', 'invalid')]), 'invalid');
  assert.equal(outcome('red', [v('a', 'clear')]), 'needs_second', 'red needs two even to clear');
  assert.equal(outcome('red', [v('a', 'invalid'), v('b', 'clear')]), 'escalated');
  assert.equal(outcome('red', [v('a', 'invalid'), v('b', 'clear'), v('c', 'invalid', true)]), 'invalid');
  assert.equal(canVote([v('a', 'invalid')], 'a', true, 'needs_second').ok, false, 'never twice');
  assert.equal(canVote([v('a', 'invalid'), v('b', 'clear')], 'a', true, 'escalated').ok, false, 'a reviewer cannot also be the tie-breaker');
  assert.equal(canVote([v('a', 'invalid'), v('b', 'clear')], 'c', false, 'escalated').ok, false, 'only a lead breaks a tie');
  assert.deepEqual(canVote([v('a', 'invalid'), v('b', 'clear')], 'c', true, 'escalated'), { ok: true, escalation: true });
});

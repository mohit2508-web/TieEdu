/**
 * TiEEdu Exam E2: runner rules (pure) + browser-format encryption + judge.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import crypto from 'node:crypto';

import { drawPaper, type BlueprintSpec, type ItemContent, type PoolItem } from '../src/content/rules';
import {
  acceptsWrites,
  buildPaper,
  canPreload,
  canStart,
  computeEndsAt,
  isBlank,
  leaksSecrets,
  outputMatches,
  receiptHash,
  scoreAttempt,
  strikeCounts,
  type SittingTimes,
} from '../src/runner/rules';
import { decryptFromBrowserFormat, encryptForBrowser } from '../src/lib/crypto';
import { judgeCoding, type CodeExecutor } from '../src/runner/judge';

const T0 = new Date('2026-12-10T10:00:00.000Z');
const min = (m: number) => new Date(T0.getTime() + m * 60_000);
const sched: SittingTimes = { mode: 'scheduled', opens_at: T0, closes_at: min(90), lobby_minutes: 30, duration_minutes: 60 };
const win: SittingTimes = { ...sched, mode: 'window', closes_at: min(240) };

test('lobby, start and close times', () => {
  assert.ok(canPreload(sched, min(-31)));
  assert.equal(canPreload(sched, min(-30)), null);
  assert.ok(canStart(sched, min(-1)), 'no key before the start');
  assert.equal(canStart(sched, T0), null);
  assert.ok(canStart(sched, min(60)), 'scheduled: nothing to start once the duration has passed');
  assert.equal(canStart(win, min(200)), null);
  assert.ok(canStart(win, min(240)));
});

test('server timer: scheduled ends together, window gets full time but never past close', () => {
  assert.equal(computeEndsAt(sched, min(15)).toISOString(), min(60).toISOString(), 'late start loses time');
  assert.equal(computeEndsAt(win, min(10)).toISOString(), min(70).toISOString());
  assert.equal(computeEndsAt(win, min(220)).toISOString(), min(240).toISOString(), 'capped at close');
  assert.equal(computeEndsAt(win, min(10), 5).toISOString(), min(75).toISOString(), 'extra minutes added');
  assert.equal(acceptsWrites(min(60), new Date(min(60).getTime() + 30_000)), true, '30 s grace');
  assert.equal(acceptsWrites(min(60), new Date(min(60).getTime() + 31_000)), false);
});

test('strikes: only L1, only leave-type events, one leave counted once', () => {
  assert.equal(strikeCounts('L0', 'focus_lost', null, T0), false);
  assert.equal(strikeCounts('L1', 'copy', null, T0), false);
  assert.equal(strikeCounts('L1', 'focus_lost', null, T0), true);
  assert.equal(strikeCounts('L1', 'fullscreen_exit', new Date(T0.getTime() - 500), T0), false);
  assert.equal(strikeCounts('L1', 'multi_screen', new Date(T0.getTime() - 3000), T0), true);
});

// ---------------------------------------------------------------------------
const mcq = (id: string, key: string[], kind: 'mcq_single' | 'mcq_multi' = 'mcq_single'): ItemContent => ({
  kind, stem: `Question ${id} asks something long enough to be clear.`, options: ['A', 'B', 'C', 'D'].map((o) => ({ id: o, text: `${id}-${o}` })), answer: key,
  coding: null, sql: null, explanation: `Secret explanation for ${id} that must never be sent.`, source_type: 'original', source_note: '',
});
const coding: ItemContent = {
  kind: 'coding', stem: 'Print twice the number read from input.', options: [], answer: null, sql: null, explanation: 'Read n and print 2n; nothing more to it.', source_type: 'original', source_note: '',
  coding: { languages: ['python'], starter: { python: '# write here' }, reference: { lang: 'python', code: 'print(int(input())*2)  # reference-secret' }, tests: [{ input: '3', output: '6', sample: true }, { input: '7', output: '14-hidden', sample: false }], time_limit_ms: 2000 },
};
const contents = new Map<string, ItemContent>([['q1@1', mcq('q1', ['B'])], ['q2@1', mcq('q2', ['A', 'C'], 'mcq_multi')], ['q3@1', mcq('q3', ['D'])], ['c1@1', coding]]);
const pool: PoolItem[] = [
  { item_id: 'q1', version: 1, bank_id: 'b', topic: 't', difficulty: 'easy', kind: 'mcq_single', passage_id: null, p_value: null },
  { item_id: 'q2', version: 1, bank_id: 'b', topic: 't', difficulty: 'easy', kind: 'mcq_multi', passage_id: null, p_value: null },
  { item_id: 'q3', version: 1, bank_id: 'b', topic: 't', difficulty: 'easy', kind: 'mcq_single', passage_id: null, p_value: null },
  { item_id: 'c1', version: 1, bank_id: 'b', topic: 'code', difficulty: 'easy', kind: 'coding', passage_id: null, p_value: null },
];
const spec: BlueprintSpec = {
  variety: 'fixed', shuffle_options: true, partial_multi: false,
  sections: [
    { key: 'a', title: 'Aptitude', minutes: 20, marks: { correct: 4, wrong: -1 }, passage: false, slots: [{ bank_id: 'b', topic: 't', difficulty: 'easy', count: 3 }] },
    { key: 'c', title: 'Coding', minutes: 30, marks: { correct: 20, wrong: 0 }, passage: false, slots: [{ bank_id: 'b', topic: 'code', difficulty: 'easy', count: 1 }] },
  ],
};

test('the delivered paper has no keys, explanations, hidden tests or reference code', () => {
  const drawn = drawPaper(spec, pool, 7);
  const { ref, delivered } = buildPaper('Mock', spec, drawn, contents, new Map(), 7, 50);
  assert.deepEqual(leaksSecrets(delivered, [...contents.values()]), []);
  const text = JSON.stringify(delivered);
  assert.ok(!text.includes('Secret explanation'));
  assert.ok(!text.includes('reference-secret'));
  assert.ok(!text.includes('14-hidden'));
  assert.ok(text.includes('"6"'), 'sample test is shown');
  assert.equal(delivered.sections.flatMap((s) => s.items).length, 4);
  assert.deepEqual(delivered.sections.flatMap((s) => s.items).map((i) => i.no), [1, 2, 3, 4]);
  for (const s of ref.sections) for (const it of s.items) if (it.kind !== 'coding') assert.deepEqual([...it.option_order].sort(), ['A', 'B', 'C', 'D']);
  // A leak is caught if it ever slips in.
  const leaky = JSON.parse(text);
  leaky.sections[0].items[0].explanation = mcq('q1', ['B']).explanation;
  assert.ok(leaksSecrets(leaky, [...contents.values()]).length > 0);
});

test('option order differs between candidates but scoring uses ids, so it is fair', () => {
  const orders = new Set([1, 2, 3, 4, 5, 6].map((seed) => JSON.stringify(buildPaper('M', spec, drawPaper(spec, pool, seed), contents, new Map(), seed, 50).ref.sections[0].items.map((i) => i.option_order))));
  assert.ok(orders.size > 1);
});

test('scoring: right, wrong (negative), blank (zero), coding by test fraction', () => {
  const { ref } = buildPaper('M', spec, drawPaper(spec, pool, 7), contents, new Map(), 7, 50);
  const answers = new Map<string, unknown>([['q1', ['B']], ['q2', ['A']], ['c1', { lang: 'python', code: 'x' }]]);
  const r = scoreAttempt(ref, contents, answers, new Map([['c1', 0.5]]), { partialMulti: false });
  // q1 right +4, q2 wrong -1, q3 blank 0 → 3 ; coding 0.5 × 20 = 10
  assert.equal(r.sections[0].score, 3);
  assert.equal(r.sections[1].score, 10);
  assert.equal(r.score, 13);
  assert.equal(r.max, 32);
  assert.equal(r.sections[0].attempted, 2);
  const partial = scoreAttempt(ref, contents, answers, new Map(), { partialMulti: true });
  assert.equal(partial.sections[0].score, 6, 'part marks: q2 half right = +2 instead of -1');
});

test('blank detection and receipts', () => {
  assert.ok(isBlank(null) && isBlank('  ') && isBlank([]) && isBlank({ lang: 'python', code: '  ' }) && isBlank({ query: '' }));
  assert.ok(!isBlank(['A']) && !isBlank('0') && !isBlank({ code: 'print(1)' }));
  const a = receiptHash('att', T0, [{ item_id: 'b', response: 1 }, { item_id: 'a', response: ['B'] }]);
  assert.equal(a, receiptHash('att', T0, [{ item_id: 'a', response: ['B'] }, { item_id: 'b', response: 1 }]), 'order-independent');
  assert.notEqual(a, receiptHash('att', T0, [{ item_id: 'a', response: ['C'] }, { item_id: 'b', response: 1 }]));
});

test('browser-format encryption round-trips and fails with the wrong key', () => {
  const key = crypto.randomBytes(32);
  const blob = encryptForBrowser('{"hello":"paper"}', key);
  assert.equal(decryptFromBrowserFormat(blob, key), '{"hello":"paper"}');
  assert.throws(() => decryptFromBrowserFormat(blob, crypto.randomBytes(32)));
  assert.ok(!blob.includes('paper'));
});

test('judge: output comparison and early stop on compile errors', async () => {
  assert.ok(outputMatches('6 \r\n', '6'));
  assert.ok(!outputMatches('6\n7', '6'));
  let calls = 0;
  const doubler: CodeExecutor = { configured: true, execute: async (_l, code, stdin) => { calls++; return code === 'bad' ? { status: 'compile_error', stdout: '', stderr: 'syntax', ms: 1 } : { status: 'ok', stdout: String(Number(stdin) * 2), stderr: '', ms: 1 }; } };
  const tests = [{ input: '1', output: '2' }, { input: '5', output: '10' }, { input: '4', output: '9' }];
  const ok = await judgeCoding(doubler, 'python', 'good', tests, 1000, false);
  assert.equal(ok.passed, 2);
  assert.equal(ok.outcomes[0].stdout, undefined, 'graded runs keep no output');
  calls = 0;
  const bad = await judgeCoding(doubler, 'python', 'bad', tests, 1000, true);
  assert.equal(bad.passed, 0);
  assert.equal(calls, 1, 'stops after a compile error');
});

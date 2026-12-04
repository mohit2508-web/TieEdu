/**
 * TiEEdu Exam E1: content rule tests (pure) + the SQL sandbox.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  coverage,
  drawPaper,
  itemAnalysis,
  nearDuplicates,
  previewDraws,
  scoreObjective,
  sqlResultsMatch,
  validateBlueprint,
  validateItem,
  type BlueprintSpec,
  type ItemContent,
  type ItemMeta,
  type PoolItem,
} from '../src/content/rules';
import { runSql, sqlQueryProblem } from '../src/content/sqlSandbox';

const base = (over: Partial<ItemContent> = {}): ItemContent => ({
  kind: 'mcq_single',
  stem: 'A train covers 120 km in 2 hours. What is its average speed?',
  options: [
    { id: 'A', text: '40 km/h' },
    { id: 'B', text: '60 km/h' },
    { id: 'C', text: '80 km/h' },
    { id: 'D', text: '120 km/h' },
  ],
  answer: ['B'],
  coding: null,
  sql: null,
  explanation: 'Speed is distance divided by time: 120 / 2 = 60 km/h.',
  source_type: 'original',
  source_note: '',
  ...over,
});
const meta = (over: Partial<ItemMeta> = {}): ItemMeta => ({ topic: 'quant', difficulty: 'easy', kind: 'mcq_single', passage_id: null, ...over });
const TOPICS = ['quant', 'logical', 'sql'];

test('a good single-choice question passes', () => {
  assert.deepEqual(validateItem(meta(), base(), TOPICS).errors, []);
});

test('choice questions: key must exist, single has one key, multi needs two, duplicate options refused', () => {
  assert.ok(validateItem(meta(), base({ answer: ['E'] }), TOPICS).errors.some((e) => /does not exist/.test(e)));
  assert.ok(validateItem(meta(), base({ answer: ['A', 'B'] }), TOPICS).errors.some((e) => /exactly one/.test(e)));
  assert.ok(validateItem(meta({ kind: 'mcq_multi' }), base({ kind: 'mcq_multi', answer: ['A'] }), TOPICS).errors.some((e) => /at least two/.test(e)));
  assert.ok(validateItem(meta({ kind: 'mcq_multi' }), base({ kind: 'mcq_multi', answer: ['A', 'B', 'C', 'D'] }), TOPICS).errors.some((e) => /tests nothing/.test(e)));
  const dup = base({ options: [{ id: 'A', text: 'x y' }, { id: 'B', text: 'X  Y' }, { id: 'C', text: 'z' }, { id: 'D', text: 'w' }], answer: ['A'] });
  assert.ok(validateItem(meta(), dup, TOPICS).errors.some((e) => /same/.test(e)));
  assert.ok(validateItem(meta({ topic: 'nope' }), base(), TOPICS).errors.some((e) => /topic/.test(e)));
  assert.ok(validateItem(meta(), base({ explanation: 'short' }), TOPICS).errors.some((e) => /explanation/.test(e)));
  assert.ok(validateItem(meta(), base({ source_type: 'adapted' }), TOPICS).errors.some((e) => /source note/.test(e)));
});

test('numeric and fill questions', () => {
  const num = base({ kind: 'numeric', options: [], answer: { value: 60, tolerance: 0 }, stem: 'A train covers 120 km in 2 hours. Give the speed in km per hour.' });
  assert.deepEqual(validateItem(meta({ kind: 'numeric' }), num, TOPICS).errors, []);
  assert.ok(validateItem(meta({ kind: 'numeric' }), { ...num, answer: { value: NaN, tolerance: 0 } }, TOPICS).errors.length);
  const fill = base({ kind: 'fill', options: [], answer: { accepted: ['photosynthesis'], case_sensitive: false }, stem: 'Plants make food from sunlight by ___ in their leaves.' });
  assert.deepEqual(validateItem(meta({ kind: 'fill' }), fill, TOPICS).errors, []);
  assert.ok(validateItem(meta({ kind: 'fill' }), { ...fill, answer: { accepted: [], case_sensitive: false } }, TOPICS).errors.some((e) => /accepted/.test(e)));
});

test('coding questions need a reference, samples and enough hidden tests', () => {
  const tests = Array.from({ length: 5 }, (_, i) => ({ input: `${i}`, output: `${i * 2}`, sample: false }));
  const c = base({
    kind: 'coding', options: [], answer: null, stem: 'Read an integer n and print twice its value on one line.',
    coding: { languages: ['python', 'cpp'], starter: {}, reference: { lang: 'python', code: 'print(int(input())*2)' }, tests: [...tests, { input: '9', output: '18', sample: true }], time_limit_ms: 2000 },
  });
  assert.deepEqual(validateItem(meta({ kind: 'coding' }), c, TOPICS).errors, []);
  const few = { ...c, coding: { ...c.coding!, tests: c.coding!.tests.slice(2) } };
  assert.ok(validateItem(meta({ kind: 'coding' }), few, TOPICS).errors.some((e) => /hidden tests/.test(e)));
  assert.ok(validateItem(meta({ kind: 'coding' }), { ...c, answer: ['A'] }, TOPICS).errors.some((e) => /answer key/.test(e)));
});

test('scoring: single, multi (all-or-nothing and partial), numeric tolerance, fill', () => {
  assert.equal(scoreObjective(base(), 'B'), 1);
  assert.equal(scoreObjective(base(), ['B', 'C']), 0);
  assert.equal(scoreObjective(base(), []), 0);
  const multi = base({ kind: 'mcq_multi', answer: ['A', 'C'] });
  assert.equal(scoreObjective(multi, ['C', 'A']), 1);
  assert.equal(scoreObjective(multi, ['A']), 0);
  assert.equal(scoreObjective(multi, ['A'], { partialMulti: true }), 0.5);
  assert.equal(scoreObjective(multi, ['A', 'B'], { partialMulti: true }), 0, 'a wrong pick cancels a right one');
  assert.equal(scoreObjective(multi, ['A', 'B', 'C', 'D'], { partialMulti: true }), 0, 'ticking everything earns nothing');
  const num = base({ kind: 'numeric', answer: { value: 3.14, tolerance: 0.01 } });
  assert.equal(scoreObjective(num, '3.15'), 1);
  assert.equal(scoreObjective(num, '3.16'), 0);
  assert.equal(scoreObjective(num, ''), 0);
  assert.equal(scoreObjective(num, '1,000'), 0);
  const fill = base({ kind: 'fill', answer: { accepted: ['New Delhi', 'Delhi'], case_sensitive: false } });
  assert.equal(scoreObjective(fill, '  new   delhi '), 1);
  assert.equal(scoreObjective(fill, 'Mumbai'), 0);
  assert.equal(scoreObjective(base({ kind: 'coding' }), 'x'), null);
});

test('near-duplicates are found', () => {
  const d = nearDuplicates(base(), [
    { item_id: '1', code: 'APT-0001', content: base({ stem: 'A train covers 120 km in 2 hours. What is its average speed?' }) },
    { item_id: '2', code: 'APT-0002', content: base({ stem: 'Which planet is the largest in the solar system?', options: [{ id: 'A', text: 'Mars' }] }) },
  ]);
  assert.deepEqual(d.map((x) => x.code), ['APT-0001']);
});

test('SQL results compare as sets unless order matters', () => {
  const e = { columns: ['name', 'n'], rows: [['a', 1], ['b', 2]] };
  assert.ok(sqlResultsMatch(e, { columns: ['x', 'y'], rows: [['b', '2'], ['a', '1']] }, false));
  assert.ok(!sqlResultsMatch(e, { columns: ['x', 'y'], rows: [['b', 2], ['a', 1]] }, true));
  assert.ok(!sqlResultsMatch(e, { columns: ['x'], rows: [['a'], ['b']] }, false));
});

// ---------------------------------------------------------------------------
// Blueprint and draws
// ---------------------------------------------------------------------------

const banks = new Map([['bank1', { topics: ['quant', 'logical'] }], ['bank2', { topics: ['reading'] }]]);
const spec = (over: Partial<BlueprintSpec> = {}): BlueprintSpec => ({
  variety: 'randomised',
  shuffle_options: true,
  partial_multi: false,
  sections: [
    { key: 'apt', title: 'Aptitude', minutes: 30, marks: { correct: 1, wrong: -0.25 }, passage: false, slots: [{ bank_id: 'bank1', topic: 'quant', difficulty: 'easy', count: 3 }, { bank_id: 'bank1', topic: 'logical', difficulty: 'medium', count: 2 }] },
  ],
  ...over,
});

test('blueprint validation', () => {
  assert.deepEqual(validateBlueprint(spec(), banks), []);
  assert.ok(validateBlueprint(spec({ sections: [] }), banks).some((e) => /at least one section/.test(e)));
  const bad = spec();
  bad.sections[0].marks.wrong = -2;
  assert.ok(validateBlueprint(bad, banks).some((e) => /negative marking/.test(e)));
  const unknownBank = spec();
  unknownBank.sections[0].slots[0].bank_id = 'other-org-bank';
  assert.ok(validateBlueprint(unknownBank, banks).some((e) => /cannot use/.test(e)));
  const twice = spec();
  twice.sections[0].slots.push({ ...twice.sections[0].slots[0] });
  assert.ok(validateBlueprint(twice, banks).some((e) => /listed twice/.test(e)));
});

let n = 0;
const item = (topic: string, difficulty: PoolItem['difficulty'], passage_id: string | null = null, bank_id = 'bank1'): PoolItem => ({ item_id: `i${++n}`, version: 1, bank_id, topic, difficulty, kind: 'mcq_single', passage_id, p_value: null });
const pool: PoolItem[] = [...Array.from({ length: 10 }, () => item('quant', 'easy')), ...Array.from({ length: 7 }, () => item('logical', 'medium'))];

test('draws: right counts, no repeats, same seed = same paper, different seeds differ', () => {
  const p1 = drawPaper(spec(), pool, 42);
  const ids = p1.sections[0].items.map((x) => x.item_id);
  assert.equal(ids.length, 5);
  assert.equal(new Set(ids).size, 5);
  assert.deepEqual(p1.shortages, []);
  assert.deepEqual(drawPaper(spec(), pool, 42), p1);
  assert.notDeepEqual(drawPaper(spec(), pool, 43).sections[0].items, p1.sections[0].items);
});

test('coverage: randomised needs 3x, fixed needs 1x; preview shows spread and overlap', () => {
  const cov = coverage(spec(), pool);
  assert.deepEqual(cov.map((c) => [c.eligible, c.needed, c.ok]), [[10, 9, true], [7, 6, true]]);
  const thin = pool.slice(0, 12);
  assert.equal(coverage(spec(), thin).every((c) => c.ok), false);
  assert.equal(coverage(spec({ variety: 'fixed' }), thin).every((c) => c.ok), true);
  const pv = previewDraws(spec(), pool);
  assert.equal(pv.draws.length, 20);
  assert.equal(pv.within_3pct, true, 'same-level pools give equally hard papers');
  assert.ok(pv.overlap > 0 && pv.overlap < 1);
});

test('a passage section reads ONE passage and never mixes', () => {
  const reading = [...Array.from({ length: 4 }, () => item('reading', 'easy', 'P1', 'bank2')), ...Array.from({ length: 4 }, () => item('reading', 'easy', 'P2', 'bank2'))];
  const s = spec({ sections: [{ key: 'r', title: 'Reading', minutes: 10, marks: { correct: 1, wrong: 0 }, passage: true, slots: [{ bank_id: 'bank2', topic: 'reading', difficulty: 'easy', count: 3 }] }] });
  for (let seed = 1; seed < 10; seed++) {
    const p = drawPaper(s, reading, seed);
    const pid = p.sections[0].passage_id;
    assert.ok(pid);
    const passages = new Set(p.sections[0].items.map((x) => reading.find((r) => r.item_id === x.item_id)!.passage_id));
    assert.deepEqual([...passages], [pid]);
  }
  const tooSmall = drawPaper({ ...s, sections: [{ ...s.sections[0], slots: [{ ...s.sections[0].slots[0], count: 5 }] }] }, reading, 1);
  assert.equal(tooSmall.shortages.length, 1);
});

test('item analysis: p-value, discrimination and flags', () => {
  // Strong candidates (high totals) get it right: positive discrimination.
  const good = Array.from({ length: 40 }, (_, i) => ({ item: i >= 20 ? 1 : 0, total: i }));
  const a = itemAnalysis(good);
  assert.equal(a.p_value, 0.5);
  assert.ok((a.discrimination as number) > 0.5);
  const reversed = Array.from({ length: 40 }, (_, i) => ({ item: i < 20 ? 1 : 0, total: i }));
  assert.ok(itemAnalysis(reversed).flags.some((f) => /Negative discrimination/.test(f)));
  assert.equal(itemAnalysis([{ item: 1, total: 5 }]).p_value, null);
});

// ---------------------------------------------------------------------------
// SQL sandbox (real PGlite in a worker)
// ---------------------------------------------------------------------------

const SETUP = `CREATE TABLE emp (id INT, name TEXT, dept TEXT, salary INT);
INSERT INTO emp VALUES (1,'Asha','eng',90),(2,'Ravi','eng',70),(3,'Meera','ops',60);`;

test('sandbox runs a reference query and returns columns + rows', async () => {
  const r = await runSql(SETUP, 'SELECT dept, COUNT(*) AS n FROM emp GROUP BY dept ORDER BY dept;');
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.columns, ['dept', 'n']);
  assert.deepEqual(r.rows.map((x) => x.map(String)), [['eng', '2'], ['ops', '1']]);
});

test('sandbox refuses writes and multiple statements, reports SQL errors', async () => {
  assert.ok(sqlQueryProblem('DELETE FROM emp'));
  assert.ok(sqlQueryProblem('SELECT 1; DROP TABLE emp'));
  assert.equal(sqlQueryProblem("SELECT 'a;b' AS x"), null, 'a ; inside a string is fine');
  const bad = await runSql(SETUP, 'SELECT nope FROM emp');
  assert.equal(bad.ok, false);
  assert.match(bad.error!, /Query failed/);
  const badSetup = await runSql('CREATE TABL x', 'SELECT 1');
  assert.match(badSetup.error!, /Set-up failed/);
});

test('sandbox stops an endless query at the time limit without blocking the API', async () => {
  const started = Date.now();
  let ticks = 0;
  const timer = setInterval(() => ticks++, 50);
  const r = await runSql(SETUP, 'WITH RECURSIVE t(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM t) SELECT COUNT(*) FROM t', 2500);
  clearInterval(timer);
  assert.equal(r.ok, false);
  assert.match(r.error!, /longer than/);
  assert.ok(Date.now() - started < 6000);
  assert.ok(ticks >= 20, `the main thread kept running (${ticks} ticks)`);
});

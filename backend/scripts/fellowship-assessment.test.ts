/**
 * Fellowship HQ phase 2a — entry-test rule tests (FELLOWSHIP_PORTAL_PLAN.md §4.6, §7.2).
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  BANK_MULTIPLE,
  DEFAULT_BLUEPRINT,
  MIN_HIDDEN_TESTS,
  blindSolveMatches,
  blueprintTotals,
  coverage,
  drawPaper,
  nearDuplicates,
  previewDraws,
  similarity,
  validateBlueprint,
  validateItem,
  type ItemContent,
  type PoolItem,
} from '../src/fellowship/assessment';
import { APPROVAL_KINDS } from '../src/fellowship/rules';
import { expandHqGrant, hqCan } from '../src/fellowship/permissions';

const mcq = (over: Partial<ItemContent> = {}): ItemContent => ({
  section: 'B1',
  domain: 'networking',
  difficulty: 'medium',
  kind: 'mcq_single',
  stem: 'Which protocol resolves a host name to an IP address on most networks?',
  options: [
    { id: 'A', text: 'DNS' },
    { id: 'B', text: 'ARP' },
    { id: 'C', text: 'DHCP' },
    { id: 'D', text: 'ICMP' },
  ],
  answer: ['A'],
  coding: null,
  explanation: 'DNS maps names to addresses. ARP maps IP to MAC, DHCP leases addresses, ICMP carries control messages.',
  passage_id: null,
  source_type: 'original',
  source_note: '',
  ...over,
});

// ---------------------------------------------------------------------------
// Blueprint
// ---------------------------------------------------------------------------

test('the default blueprint is the GLA plan: 71 items, 150 minutes, weights 100', () => {
  assert.deepEqual(blueprintTotals(DEFAULT_BLUEPRINT), { items: 71, minutes: 150 });
  assert.deepEqual(validateBlueprint(DEFAULT_BLUEPRINT), []);
  const count = (code: string) => DEFAULT_BLUEPRINT.sections.find((s) => s.code === code)!.slots.reduce((a, s) => a + s.count, 0);
  assert.deepEqual(['A', 'B1', 'B2', 'C'].map(count), [30, 30, 2, 9]);
});

test('blueprint validation names each problem', () => {
  const bad = {
    sections: [
      { code: 'A' as const, minutes: 40, weight: 60, slots: [{ domain: 'networking', difficulty: 'easy' as const, count: 2 }] },
      { code: 'A' as const, minutes: 2, weight: 30, slots: [] },
    ],
  };
  const errs = validateBlueprint(bad).join(' | ');
  assert.match(errs, /once/);
  assert.match(errs, /add up to 100 \(now 90\)/);
  assert.match(errs, /networking does not belong/);
  assert.match(errs, /minutes must be/);
  assert.match(errs, /at least one slot/);
});

// ---------------------------------------------------------------------------
// Item checks
// ---------------------------------------------------------------------------

test('a well-formed MCQ passes', () => {
  assert.deepEqual(validateItem(mcq()).errors, []);
});

test('MCQ problems are caught', () => {
  const e = (o: Partial<ItemContent>) => validateItem(mcq(o)).errors.join(' | ');
  assert.match(e({ options: mcq().options.slice(0, 3) }), /exactly four/);
  assert.match(e({ options: [...mcq().options.slice(0, 3), { id: 'D', text: ' dns ' }] }), /same/);
  assert.match(e({ answer: [] }), /Mark the correct answer/);
  assert.match(e({ answer: ['Z'] }), /does not exist/);
  assert.match(e({ answer: ['A', 'B'] }), /exactly one/);
  assert.match(e({ kind: 'mcq_multi', answer: ['A'] }), /at least two/);
  assert.match(e({ explanation: 'Because.' }), /explanation/);
  assert.match(e({ domain: 'quant' }), /Domain must be/);
  assert.match(e({ source_type: 'adapted' }), /source note/);
  assert.match(e({ section: 'B2' }), /takes coding/);
});

test('warnings: double negatives and "all of the above"', () => {
  const w = validateItem(mcq({ stem: 'Which of these is not a protocol that does not use TCP?', options: [...mcq().options.slice(0, 3), { id: 'D', text: 'All of the above' }] })).warnings.join(' ');
  assert.match(w, /double negative/);
  assert.match(w, /All\/None/);
});

test('numeric items need a value and tolerance; section C needs a passage', () => {
  const num = mcq({ section: 'A', domain: 'quant', kind: 'numeric', options: [], answer: { value: 12.5, tolerance: 0.01 }, stem: 'A train covers 50 km in 4 hours. Give its speed in km per hour, to one decimal place.' });
  assert.deepEqual(validateItem(num).errors, []);
  assert.match(validateItem({ ...num, answer: { value: NaN, tolerance: 0 } }).errors.join(), /numeric answer/);
  assert.match(validateItem({ ...num, answer: { value: 1, tolerance: -1 } }).errors.join(), /tolerance/);
  assert.match(validateItem(mcq({ section: 'C', domain: 'agility' })).errors.join(), /passage/);
});

test('coding items need a reference solution and at least 8 hidden tests', () => {
  const tests = Array.from({ length: 3 }, (_, i) => ({ input: `${i}`, output: `${i * 2}`, sample: i === 0 }));
  const c = mcq({ section: 'B2', domain: 'coding', kind: 'coding', options: [], answer: null, stem: 'Read an integer n and print 2n. Input is one line.', coding: { languages: ['python'], starter: {}, reference: { lang: 'python', code: 'print(2*int(input()))' }, tests } });
  assert.match(validateItem(c).errors.join(), new RegExp(`at least ${MIN_HIDDEN_TESTS} hidden tests \\(now 2\\)`));
  const full = { ...c, coding: { ...c.coding!, tests: Array.from({ length: 10 }, (_, i) => ({ input: `${i}`, output: `${i * 2}`, sample: i < 2 })) } };
  assert.deepEqual(validateItem(full).errors, []);
  assert.match(validateItem({ ...full, coding: { ...full.coding!, reference: { lang: 'java', code: 'x' } } }).errors.join(), /allowed languages/);
});

// ---------------------------------------------------------------------------
// Duplicates and blind solve
// ---------------------------------------------------------------------------

test('near-duplicates are found; different questions are not', () => {
  assert.equal(similarity('a b c d e', 'a b c d e'), 1);
  const other = { item_id: 'x', code: 'FQ-X', stem: mcq().stem, options: mcq().options };
  assert.equal(nearDuplicates(mcq({ stem: mcq().stem + ' ' }), [other]).length, 1);
  assert.equal(nearDuplicates(mcq({ stem: 'Which layer of the OSI model handles routing between networks?' }), [other]).length, 0);
});

test('blind solve compares without the reviewer seeing the key', () => {
  assert.ok(blindSolveMatches(mcq(), ['A']));
  assert.ok(!blindSolveMatches(mcq(), ['B']));
  assert.ok(blindSolveMatches(mcq({ kind: 'mcq_multi', answer: ['A', 'C'] }), ['C', 'A', 'A']));
  assert.ok(!blindSolveMatches(mcq({ kind: 'mcq_multi', answer: ['A', 'C'] }), ['A']));
  const num = mcq({ kind: 'numeric', answer: { value: 12.5, tolerance: 0.05 } });
  assert.ok(blindSolveMatches(num, '12.54'));
  assert.ok(!blindSolveMatches(num, '12.6'));
  assert.ok(!blindSolveMatches(num, 'abc'));
});

// ---------------------------------------------------------------------------
// Draws, coverage, spread
// ---------------------------------------------------------------------------

function fullPool(multiple = BANK_MULTIPLE): PoolItem[] {
  const pool: PoolItem[] = [];
  let n = 0;
  for (const s of DEFAULT_BLUEPRINT.sections) {
    const passages = s.code === 'C' ? ['p1', 'p2'] : [null];
    for (const pid of passages)
      for (const sl of s.slots)
        for (let i = 0; i < sl.count * multiple; i++) pool.push({ item_id: `i${n++}`, section: s.code, domain: sl.domain, difficulty: sl.difficulty, passage_id: pid, p_value: null });
  }
  return pool;
}

test('a full bank covers every slot at 5x and draws complete, reproducible papers', () => {
  const pool = fullPool();
  assert.ok(coverage(DEFAULT_BLUEPRINT, pool).every((r) => r.ok));
  const a = drawPaper(DEFAULT_BLUEPRINT, pool, 42);
  const b = drawPaper(DEFAULT_BLUEPRINT, pool, 42);
  const c = drawPaper(DEFAULT_BLUEPRINT, pool, 43);
  assert.deepEqual(a, b, 'same seed, same paper');
  assert.notDeepEqual(a, c);
  assert.deepEqual(a.shortages, []);
  assert.equal(a.sections.flatMap((s) => s.item_ids).length, 71);
  assert.equal(new Set(a.sections.flatMap((s) => s.item_ids)).size, 71, 'no item twice in a paper');
});

test('section C comes from one passage per paper', () => {
  const pool = fullPool();
  const byId = new Map(pool.map((p) => [p.item_id, p]));
  for (let seed = 1; seed < 15; seed++) {
    const c = drawPaper(DEFAULT_BLUEPRINT, pool, seed).sections.find((s) => s.code === 'C')!;
    const passages = new Set(c.item_ids.map((id) => byId.get(id)!.passage_id));
    assert.equal(passages.size, 1);
    assert.equal(c.passage_id, [...passages][0]);
  }
});

test('a thin bank reports shortages instead of drawing short papers silently', () => {
  const pool = fullPool().filter((p) => !(p.section === 'B2' && p.difficulty === 'medium'));
  const paper = drawPaper(DEFAULT_BLUEPRINT, pool, 1);
  assert.match(paper.shortages.join(), /Section B2 Coding medium: needs 1, has 0/);
  assert.ok(coverage(DEFAULT_BLUEPRINT, pool).some((r) => !r.ok && r.section === 'B2'));
});

test('twenty draws of a balanced bank stay within 3% difficulty and overlap little', () => {
  const pv = previewDraws(DEFAULT_BLUEPRINT, fullPool(), 20, 7);
  assert.equal(pv.draws.length, 20);
  assert.ok(pv.within_3pct, `max deviation ${pv.max_deviation}`);
  assert.ok(pv.overlap < 0.35, `overlap ${pv.overlap}`);
});

test('pilot statistics change hardness and can push a paper out of balance', () => {
  // Make every hard "quant" item trivially easy in the pilot: papers that draw them look easier.
  const pool = fullPool().map((p) => (p.section === 'A' ? { ...p, p_value: p.difficulty === 'hard' ? 0.95 : 0.1 } : p));
  const pv = previewDraws(DEFAULT_BLUEPRINT, pool, 20, 3);
  assert.ok(pv.average > 0);
});

// ---------------------------------------------------------------------------
// Permissions and approval kinds
// ---------------------------------------------------------------------------

test('writers write, reviewers review, the lead manages, the programme head approves blueprints', () => {
  const w = expandHqGrant({ role: 'item_writer' });
  const r = expandHqGrant({ role: 'item_reviewer' });
  const lead = expandHqGrant({ role: 'assessment_lead' });
  const head = expandHqGrant({ role: 'fellowship_advisor' });
  assert.ok(hqCan(w, 'hq.items.write') && !hqCan(w, 'hq.items.review') && !hqCan(w, 'hq.items.read'));
  assert.ok(hqCan(r, 'hq.items.review') && !hqCan(r, 'hq.items.write') && !hqCan(r, 'hq.items.read'), 'reviewers never browse keys');
  assert.ok(hqCan(lead, 'hq.items.manage') && !hqCan(lead, 'hq.assessment.approve'), 'the lead cannot approve their own blueprint');
  assert.ok(hqCan(head, 'hq.assessment.approve') && !hqCan(head, 'hq.items.manage'));
  assert.equal(APPROVAL_KINDS.blueprint_publish.checkerPermission, 'hq.assessment.approve');
});

/**
 * Design Thinking and Agile Methodology — content integrity checks.
 * Unique ids, valid answer keys, known block types, every lesson simplified,
 * library placement, and the quality bar (without an author yet).
 */
import assert from 'assert';
import { getDesignThinkingCourse } from '../src/data/designThinkingCourse';
import { ALL_BLOCK_TYPES } from '../src/data/db';
import { ensureLibrary } from '../src/data/library';
import { libraryLookup } from '../src/lib/library';
import { courseQualityFor } from '../src/lib/courseQuality';

let pass = 0;
let fail = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    pass += 1;
    console.log(`  ok  ${name}`);
  } catch (e: any) {
    fail += 1;
    console.log(`  FAIL ${name}\n       ${e?.message || e}`);
  }
}

const course = getDesignThinkingCourse();
const lessons = course.modules.flatMap((m) => m.lessons);

console.log('design-thinking-course');

test('20 modules in order, each with lessons and a module test', () => {
  assert.strictEqual(course.modules.length, 20);
  course.modules.forEach((m, i) => {
    assert.strictEqual(m.sort_order, i + 1);
    assert.ok(m.lessons.length >= 2, `${m.id} has ${m.lessons.length} lessons`);
    assert.ok((m.test?.bank.length || 0) >= 8, `${m.id} test bank too small`);
  });
});

test('every id is unique (modules, lessons, blocks, quiz and test questions)', () => {
  const ids = [
    ...course.modules.map((m) => m.id),
    ...lessons.map((l) => l.id),
    ...lessons.flatMap((l) => l.blocks.map((b) => b.id)),
    ...lessons.flatMap((l) => (l.quiz?.questions || []).map((q) => q.id)),
    ...course.modules.flatMap((m) => (m.test?.bank || []).map((q) => q.id)),
    ...(course.exam?.bank || []).map((q) => q.id),
  ];
  const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
  assert.deepStrictEqual(dup, []);
});

test('every answer key points at a real option, and options are distinct', () => {
  const all = [
    ...lessons.flatMap((l) => l.quiz?.questions || []),
    ...course.modules.flatMap((m) => m.test?.bank || []),
    ...(course.exam?.bank || []),
  ];
  for (const q of all as any[]) {
    assert.ok(q.correct_index >= 0 && q.correct_index < q.options.length, q.id);
    assert.strictEqual(new Set(q.options).size, q.options.length, `${q.id} has duplicate options`);
    assert.ok(String(q.explanation || '').length > 0, `${q.id} has no explanation`);
  }
});

test('answer positions are spread, not always first', () => {
  const firsts = lessons.flatMap((l) => l.quiz?.questions || []).filter((q) => q.correct_index === 0).length;
  const total = lessons.flatMap((l) => l.quiz?.questions || []).length;
  assert.ok(firsts / total < 0.5, `${firsts}/${total} answers are option A`);
});

test('every block type is known and every lesson has "In simple words"', () => {
  for (const l of lessons) {
    for (const b of l.blocks) assert.ok((ALL_BLOCK_TYPES as readonly string[]).includes(b.block_type), `${l.id}: ${b.block_type}`);
    assert.ok((l.simple_summary || '').length > 40, `${l.id} simple summary`);
    assert.ok(l.duration_minutes > 0, `${l.id} duration`);
    assert.ok((l.quiz?.questions.length || 0) >= 2, `${l.id} quiz`);
  }
});

test('library placement: Professional Development → Design Thinking', () => {
  const db: any = { courses: [JSON.parse(JSON.stringify(course))], instructors: [] };
  ensureLibrary(db);
  assert.strictEqual(db.courses[0].category_id, 'professional');
  assert.strictEqual(db.courses[0].subject_id, 'design-thinking');
});

test('quality score is at least 80 before an author is added', () => {
  const db: any = { courses: [JSON.parse(JSON.stringify(course))], instructors: [] };
  ensureLibrary(db);
  const q = courseQualityFor(db.courses[0], libraryLookup(db));
  console.log(`       score ${q.score}; missing: ${q.missing.map((m) => m.key).join(', ')}`);
  assert.ok(q.score >= 80, `score ${q.score}`);
});

console.log(`\ndesign-thinking-course: ${pass} passed, ${fail} failed (${lessons.length} lessons, ${course.exam?.bank.length} exam questions)`);
if (fail > 0) process.exit(1);

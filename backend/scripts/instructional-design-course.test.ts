/**
 * Instructional Design & Learner Experience Design — content integrity checks.
 * Unique ids, valid answer keys, known block types, every lesson simplified,
 * library placement, and the quality bar (without an author yet).
 */
import assert from 'assert';
import { getInstructionalDesignCourse } from '../src/data/instructionalDesignCourse';
import { INSTRUCTIONAL_DESIGN_AUTHORS } from '../src/data/instructionalDesignCourse/authors';
import { ALL_BLOCK_TYPES } from '../src/data/db';
import { ensureLibrary } from '../src/data/library';
import { libraryLookup } from '../src/lib/library';
import { courseQualityFor } from '../src/lib/courseQuality';
import { isPreviewLesson, isPreviewModule } from '../src/lib/courses';
import { ensureBookAuthors } from '../src/data/bookAuthors';
import { isPublicAuthor } from '../src/lib/library';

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

const course = getInstructionalDesignCourse();
const lessons = course.modules.flatMap((m) => m.lessons);

console.log('instructional-design-course');

test('14 modules and 61 lessons in order, each module with a test', () => {
  assert.strictEqual(course.modules.length, 14);
  assert.strictEqual(course.modules.flatMap((m) => m.lessons).length, 61);
  course.modules.forEach((m, i) => {
    assert.strictEqual(m.sort_order, i + 1);
    assert.ok(m.lessons.length >= 2, `${m.id} has ${m.lessons.length} lessons`);
    assert.ok((m.test?.bank.length || 0) >= 8, `${m.id} test bank too small`);
  });
});

test('paid at ₹399, professional certificate, unpublished until the owner publishes', () => {
  assert.strictEqual(course.is_free, false);
  assert.strictEqual(course.price_inr, 399);
  assert.strictEqual(course.certificate_tier, 'professional');
  assert.strictEqual(course.published, false);
});

test('Module 1 is a free preview; Module 2 onwards is paid', () => {
  assert.strictEqual(course.free_preview_modules, 1);
  assert.ok(isPreviewModule(course, 'ild-m1'));
  assert.ok(!isPreviewModule(course, 'ild-m2'));
  assert.ok(course.modules[0].lessons.every((l) => isPreviewLesson(course, l.id)));
  assert.ok(!isPreviewLesson(course, course.modules[1].lessons[0].id));
  assert.ok(!isPreviewModule({ ...course, free_preview_modules: 0 }, 'ild-m1'));
});

test('four authors in byline order, no private contact details in any bio', () => {
  assert.deepStrictEqual(course.author_ids, INSTRUCTIONAL_DESIGN_AUTHORS.map((a) => a.id));
  assert.strictEqual(INSTRUCTIONAL_DESIGN_AUTHORS.length, 4);
  for (const a of INSTRUCTIONAL_DESIGN_AUTHORS) {
    const text = `${a.bio} ${a.short_bio} ${a.credentials.join(' ')}`;
    assert.ok(!/@|\b\d{10}\b|lake gardens|kolkata-\s?\d/i.test(text), `${a.id} has contact details`);
  }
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

test('book authors install: Purandar public with photo, others hidden until consent, admin edits kept', () => {
  const db: any = { courses: [JSON.parse(JSON.stringify(course)), { slug: 'design-thinking-agile', author_ids: [] }], instructors: [] };
  assert.strictEqual(ensureBookAuthors(db), true);
  const byId = (id: string) => db.instructors.find((i: any) => i.id === id);
  assert.strictEqual(db.instructors.length, 5);
  assert.ok(isPublicAuthor(byId('inst-purandar-sengupta')));
  assert.match(byId('inst-purandar-sengupta').photo_url, /^\/api\/authors\/photo\/author-\d+-[a-z0-9]{4,10}\.jpg$/);
  for (const id of ['inst-papiya-upadhyay', 'inst-rajdeep-deb', 'inst-venkateshwara-rao-mannem', 'inst-mahesh-kadam']) {
    assert.ok(!isPublicAuthor(byId(id)), `${id} must wait for consent`);
  }
  assert.ok(db.courses[1].author_ids.includes('inst-purandar-sengupta'));
  byId('inst-purandar-sengupta').hidden = true;
  assert.strictEqual(ensureBookAuthors(db), false);
  assert.strictEqual(byId('inst-purandar-sengupta').hidden, true);
});

test('library placement: Professional Development → Teaching & Learning Design', () => {
  const db: any = { courses: [JSON.parse(JSON.stringify(course))], instructors: [] };
  ensureLibrary(db);
  assert.strictEqual(db.courses[0].category_id, 'professional');
  assert.strictEqual(db.courses[0].subject_id, 'learning-design');
});

test('quality score is at least 80 before an author is added', () => {
  const db: any = { courses: [JSON.parse(JSON.stringify(course))], instructors: [] };
  ensureLibrary(db);
  const q = courseQualityFor(db.courses[0], libraryLookup(db));
  console.log(`       score ${q.score}; missing: ${q.missing.map((m) => m.key).join(', ')}`);
  assert.ok(q.score >= 80, `score ${q.score}`);
});

console.log(`\ninstructional-design-course: ${pass} passed, ${fail} failed (${lessons.length} lessons, ${course.exam?.bank.length} exam questions)`);
if (fail > 0) process.exit(1);

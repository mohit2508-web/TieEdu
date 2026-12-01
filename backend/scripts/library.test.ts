/**
 * Course Library tests (COURSE_LIBRARY_PLAN.md). Pure functions, no server.
 *
 * Guards the honesty rules: an unverified or unconsented author is never shown,
 * empty categories are not listed, author numbers come from real rows, and
 * installing the library never overwrites an admin's choice.
 */
import assert from 'assert';
import { Course } from '../src/data/db';
import { DEFAULT_CATEGORIES, DEFAULT_SUBJECTS, ensureLibrary, SEED_COURSE_PLACEMENT } from '../src/data/library';
import {
  authorStats,
  courseAuthors,
  courseCategoryIds,
  isPublicAuthor,
  libraryLookup,
  libraryTree,
  orderForLearning,
  prerequisiteEdges,
} from '../src/lib/library';
import { buildFacets, filterCourses, parseCatalogQuery } from '../src/lib/catalog';
import { courseQualityFor, QUALITY_PUBLISH_MIN } from '../src/lib/courseQuality';
import { logLibrarySearch, smartSearch } from '../src/lib/librarySearch';
import { courseCategoryLabel } from '../src/lib/courseCategory';
import { getSeedCourses } from '../src/data/seedCourses';
import { createGiftForOrder, ownedCourseIdsFor } from '../src/payments/orders';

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

let seq = 0;
function course(over: Partial<Course> = {}): Course {
  seq += 1;
  return {
    id: `c${seq}`,
    slug: `c${seq}`,
    title: `Course ${seq}`,
    subtitle: 'sub',
    description: 'desc',
    category: 'Computer Science',
    level: 'beginner',
    is_free: true,
    price_inr: 0,
    thumbnail_url: '',
    tags: [],
    outcomes: [],
    prerequisite_course_id: null,
    certificate_eligible: true,
    published: true,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    modules: [],
    ...over,
  };
}

const author = (id: string, over: any = {}) => ({
  id,
  name: `Author ${id}`,
  title: 'Teacher',
  bio: 'Bio',
  created_at: '2026-01-01T00:00:00.000Z',
  verified: true,
  consent_at: '2026-01-02T00:00:00.000Z',
  ...over,
});

console.log('library');

test('every seeded course has a placement whose category and subject exist', () => {
  const cats = new Set(DEFAULT_CATEGORIES.map((c) => c.id));
  const subs = new Map(DEFAULT_SUBJECTS.map((s) => [s.id, s]));
  for (const c of getSeedCourses()) {
    const p = SEED_COURSE_PLACEMENT[c.slug];
    assert.ok(p, `no placement for ${c.slug}`);
    assert.ok(cats.has(p.category), `${c.slug}: unknown category ${p.category}`);
    const s = subs.get(p.subject);
    assert.ok(s, `${c.slug}: unknown subject ${p.subject}`);
    assert.strictEqual(s!.category_id, p.category, `${c.slug}: subject not in its category`);
    for (const x of p.secondary || []) assert.ok(subs.has(x), `${c.slug}: unknown secondary ${x}`);
  }
});

test('ensureLibrary installs once and never overwrites an admin choice', () => {
  const db: any = {
    courses: [course({ slug: 'c-programming', category_id: 'tools', subject_id: 'linux' }), course({ slug: 'dsa-mastery' })],
    instructors: [{ id: 'old', name: 'Old', title: '', bio: '', created_at: '2025-01-01T00:00:00.000Z' }],
  };
  assert.strictEqual(ensureLibrary(db), true);
  assert.strictEqual(db.courses[0].category_id, 'tools');
  assert.strictEqual(db.courses[0].subject_id, 'linux');
  assert.strictEqual(db.courses[1].category_id, 'programming');
  assert.strictEqual(db.courses[1].subject_id, 'dsa');
  assert.strictEqual(db.course_categories.length, DEFAULT_CATEGORIES.length);
  // An instructor that already existed stays visible (grandfathered), once.
  assert.strictEqual(db.instructors[0].verified, true);
  assert.strictEqual(db.instructors[0].legacy_grandfathered, true);
  db.course_categories[0].name = 'Renamed';
  assert.strictEqual(ensureLibrary(db), false);
  assert.strictEqual(db.course_categories[0].name, 'Renamed');
});

test('a new instructor after install is NOT auto-verified', () => {
  const db: any = { courses: [], instructors: [] };
  ensureLibrary(db);
  db.instructors.push({ id: 'n', name: 'New', title: '', bio: '', created_at: '2026-01-01T00:00:00.000Z' });
  ensureLibrary(db);
  assert.strictEqual(isPublicAuthor(db.instructors[0]), false);
});

test('only verified + consented + not hidden authors are public', () => {
  assert.strictEqual(isPublicAuthor(author('a') as any), true);
  assert.strictEqual(isPublicAuthor(author('a', { verified: false }) as any), false);
  assert.strictEqual(isPublicAuthor(author('a', { consent_at: null }) as any), false);
  assert.strictEqual(isPublicAuthor(author('a', { hidden: true }) as any), false);
  const db: any = { instructors: [author('a'), author('b', { verified: false })] };
  ensureLibrary(db);
  const c = course({ author_ids: ['a', 'b'] });
  assert.deepStrictEqual(courseAuthors(c, libraryLookup(db)).map((x) => x.id), ['a']);
});

test('legacy instructor_id still resolves as the author', () => {
  const db: any = { instructors: [author('a')] };
  ensureLibrary(db);
  assert.deepStrictEqual(courseAuthors(course({ instructor_id: 'a' }), libraryLookup(db)).map((x) => x.id), ['a']);
});

test('tree hides empty categories and counts secondary subjects', () => {
  const db: any = { courses: [] };
  ensureLibrary(db);
  const lib = libraryLookup(db);
  const nn = course({ category_id: 'ai', subject_id: 'neural-networks', secondary_subject_ids: ['computer-science'] });
  const tree = libraryTree(lib, [nn]);
  assert.deepStrictEqual(tree.map((c) => c.id).sort(), ['academic', 'ai']);
  assert.deepStrictEqual(courseCategoryIds(nn, lib).sort(), ['academic', 'ai']);
  assert.strictEqual(tree.find((c) => c.id === 'academic')!.subjects[0].id, 'computer-science');
  assert.strictEqual(libraryTree(lib, [nn], true).length, DEFAULT_CATEGORIES.length);
});

test('catalogue filters by category, subject, audience, author and certificate', () => {
  const db: any = { instructors: [author('a')] };
  ensureLibrary(db);
  const lib = libraryLookup(db);
  const a = course({ category_id: 'ai', subject_id: 'machine-learning', audiences: ['college'], author_ids: ['a'] });
  const b = course({ category_id: 'tools', subject_id: 'linux', audiences: ['professional'], certificate_eligible: false });
  const q = (raw: Record<string, string>) => ({ ...parseCatalogQuery(raw), lib });
  assert.deepStrictEqual(filterCourses([a, b], q({ cat: 'ai' })).map((c) => c.id), [a.id]);
  assert.deepStrictEqual(filterCourses([a, b], q({ subject: 'linux' })).map((c) => c.id), [b.id]);
  assert.deepStrictEqual(filterCourses([a, b], q({ audience: 'professional' })).map((c) => c.id), [b.id]);
  assert.deepStrictEqual(filterCourses([a, b], q({ author: 'a' })).map((c) => c.id), [a.id]);
  assert.deepStrictEqual(filterCourses([a, b], q({ cert: 'no' })).map((c) => c.id), [b.id]);
  // Search finds a course by its subject name.
  assert.deepStrictEqual(filterCourses([a, b], q({ q: 'machine learning' })).map((c) => c.id), [a.id]);
  const facets = buildFacets([a, b], q({}));
  assert.strictEqual(facets.cat.find((f) => f.key === 'ai')!.label, 'Artificial Intelligence');
  assert.strictEqual(facets.author.length, 1);
});

test('old category labels read as one clean set', () => {
  assert.strictEqual(courseCategoryLabel('Artificial Intelligence'), 'AI & Data Science');
  assert.strictEqual(courseCategoryLabel('Programming'), 'Software Development');
  assert.strictEqual(courseCategoryLabel('Something New'), 'Something New');
});

test('learning order puts prerequisites first, then by level', () => {
  const adv = course({ level: 'advanced', title: 'A adv' });
  const beg = course({ level: 'beginner', title: 'Z beg' });
  const mid = course({ level: 'beginner', title: 'B needs adv', prerequisite_course_id: adv.id });
  const order = orderForLearning([mid, adv, beg]).map((c) => c.id);
  assert.ok(order.indexOf(adv.id) < order.indexOf(mid.id));
  assert.strictEqual(order[0], beg.id);
  assert.deepStrictEqual(prerequisiteEdges([mid, adv, beg]), [{ from: adv.id, to: mid.id }]);
});

test('author stats count real progress rows and hide a rating under 3 reviews', () => {
  const c = course({ author_ids: ['a'] });
  const db: any = {
    course_progress: { u1: { [c.id]: { completed_at: 'x' } }, u2: { [c.id]: { completed_at: null } } },
    course_feedback: [{ course_id: c.id, rating: 5 }, { course_id: c.id, rating: 4 }],
  };
  const s = authorStats(db, 'a', [c]);
  assert.strictEqual(s.learners, 2);
  assert.strictEqual(s.completions, 1);
  assert.strictEqual(s.rating_avg, null);
});

test('quality score: an empty course is below the bar, a complete one passes', () => {
  const db: any = { instructors: [author('a'), author('r')] };
  ensureLibrary(db);
  const lib = libraryLookup(db);
  const bare = course({ subtitle: '' });
  assert.ok(courseQualityFor(bare, lib).score < QUALITY_PUBLISH_MIN);
  const lessons = Array.from({ length: 5 }, (_, i) => ({
    id: `l${i}`,
    module_id: 'm1',
    title: `Lesson ${i}`,
    summary: '',
    simple_summary: 'In simple words.',
    sort_order: i,
    duration_minutes: 10,
    xp_reward: 10,
    blocks: [{ id: 'b', block_type: 'markdown', block_order: 1, payload: { text: 'x' } }],
    quiz: { questions: [{ id: 'q' }] },
  }));
  const full = course({
    category_id: 'ai',
    subject_id: 'ai-literacy',
    course_type: 'skill',
    audiences: ['college'],
    author_ids: ['a'],
    reviewer_ids: ['r'],
    thumbnail_url: '/x.png',
    about_course: 'About',
    outcomes: ['a', 'b', 'c', 'd'],
    prerequisites: ['None'],
    audience: ['Students'],
    exam: { bank: [{ id: 'e' }] } as any,
    modules: [{ id: 'm1', title: 'M', lessons } as any],
  });
  const q = courseQualityFor(full, lib);
  assert.strictEqual(q.score, 100, JSON.stringify(q.missing));
  assert.strictEqual(q.publishable, true);
});

test('smart search tolerates typos and finds lessons and glossary terms', () => {
  const db: any = { instructors: [] };
  ensureLibrary(db);
  const c = course({
    title: 'Deep Learning with Neural Networks',
    category_id: 'ai',
    subject_id: 'neural-networks',
    modules: [
      {
        id: 'm',
        title: 'Basics',
        lessons: [
          {
            id: 'l1',
            title: 'Backpropagation explained',
            summary: '',
            blocks: [{ id: 'b', block_type: 'term', block_order: 1, payload: { term: 'Gradient', meaning: 'Slope' } }],
          },
        ],
      } as any,
    ],
  });
  assert.strictEqual(smartSearch(db, [c], 'nural netwrks').courses.length, 1);
  assert.strictEqual(smartSearch(db, [c], 'backprop').lessons.length, 1);
  assert.strictEqual(smartSearch(db, [c], 'gradient').lessons.length, 1);
  assert.strictEqual(smartSearch(db, [c], 'biotechnology').courses.length, 0);
});

test('search log keeps only the query and counts, never a user', () => {
  const db: any = {};
  logLibrarySearch(db, 'Psychology', 0, 0);
  logLibrarySearch(db, 'psychology ', 0, 1);
  assert.deepStrictEqual(Object.keys(db.library_search_log), ['psychology']);
  assert.strictEqual(db.library_search_log.psychology.count, 2);
  assert.strictEqual(db.library_search_log.psychology.zero, 2);
  assert.deepStrictEqual(Object.keys(db.library_search_log.psychology).sort(), ['count', 'last_at', 'zero']);
});

test('a gift order gives the buyer nothing and becomes a single gift code', () => {
  const db: any = { users: [{ id: 'buyer', name: 'Asha' }], orders: [] };
  const order: any = { id: 'o1', status: 'paid', user_id: 'buyer', items: [{ kind: 'course', id: 'c1', course_id: 'c1' }], gift: { recipient_name: 'Dadi' } };
  db.orders.push(order);
  assert.deepStrictEqual(ownedCourseIdsFor(db, 'buyer'), []);
  const g = createGiftForOrder(db, order, 'buyer');
  assert.ok(g && /^GIFT-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(g.code));
  assert.strictEqual(order.gift_id, g!.id);
  assert.deepStrictEqual(g!.course_ids, ['c1']);
  assert.strictEqual(g!.from_name, 'Asha');
});

console.log(`\nlibrary: ${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);

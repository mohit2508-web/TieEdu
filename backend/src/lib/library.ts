// ============================================================================
// Course Library views — categories, subjects and authors as the API shows them.
// COURSE_LIBRARY_PLAN.md §1-§3.
//
// Honesty rules, same as the rest of the course code:
//   * An author appears publicly only when an admin has VERIFIED them and the
//     author's CONSENT date is recorded, and they are not hidden.
//   * Author numbers are computed from real progress rows, never typed in.
//   * A category or subject with no published course is not listed publicly.
// ============================================================================

import type { Course, Instructor } from '../data/db';
import {
  AUDIENCE_LABELS,
  COURSE_TYPE_LABELS,
  type Audience,
  type CourseType,
  type LibraryCategory,
  type LibrarySubject,
} from '../data/library';

export interface LibraryLookup {
  categories: LibraryCategory[];
  subjects: LibrarySubject[];
  catById: Map<string, LibraryCategory>;
  catBySlug: Map<string, LibraryCategory>;
  subById: Map<string, LibrarySubject>;
  authorsById: Map<string, Instructor>;
}

export function libraryLookup(db: any): LibraryLookup {
  const categories: LibraryCategory[] = (Array.isArray(db.course_categories) ? db.course_categories : [])
    .slice()
    .sort((a: LibraryCategory, b: LibraryCategory) => a.order - b.order || a.name.localeCompare(b.name));
  const subjects: LibrarySubject[] = (Array.isArray(db.course_subjects) ? db.course_subjects : [])
    .slice()
    .sort((a: LibrarySubject, b: LibrarySubject) => a.order - b.order || a.name.localeCompare(b.name));
  return {
    categories,
    subjects,
    catById: new Map(categories.map((c) => [c.id, c])),
    catBySlug: new Map(categories.map((c) => [c.slug, c])),
    subById: new Map(subjects.map((s) => [s.id, s])),
    authorsById: new Map(((db.instructors || []) as Instructor[]).map((i) => [i.id, i])),
  };
}

// ---------------------------------------------------------------------------
// Course placement
// ---------------------------------------------------------------------------

/** Every subject the course is listed under: primary first. */
export function courseSubjectIds(course: Course): string[] {
  const out = [course.subject_id, ...(course.secondary_subject_ids || [])].filter((x): x is string => !!x);
  return Array.from(new Set(out));
}

/** Every category the course is listed under: its own, plus its secondary subjects' categories. */
export function courseCategoryIds(course: Course, lib: LibraryLookup): string[] {
  const out = [course.category_id, ...courseSubjectIds(course).map((s) => lib.subById.get(s)?.category_id)].filter(
    (x): x is string => !!x
  );
  return Array.from(new Set(out));
}

// ---------------------------------------------------------------------------
// Authors
// ---------------------------------------------------------------------------

export function isPublicAuthor(a: Instructor | undefined | null): a is Instructor {
  return !!a && !!a.verified && !!a.consent_at && !a.hidden;
}

export function authorSlug(a: Instructor): string {
  if (a.slug) return a.slug;
  return (
    String(a.name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || a.id
  );
}

/** Author ids in byline order; falls back to the legacy single `instructor_id`. */
export function courseAuthorIds(course: Course): string[] {
  if (Array.isArray(course.author_ids) && course.author_ids.length) return course.author_ids;
  return course.instructor_id ? [course.instructor_id] : [];
}

export interface AuthorChip {
  id: string;
  slug: string;
  name: string;
  title: string;
  photo_url: string | null;
  photo_focus: { x: number; y: number } | null;
}

export function authorChip(a: Instructor): AuthorChip {
  return {
    id: a.id,
    slug: authorSlug(a),
    name: a.name,
    title: a.title || '',
    photo_url: a.photo_url || null,
    photo_focus: a.photo_focus || null,
  };
}

export function courseAuthors(course: Course, lib: LibraryLookup): AuthorChip[] {
  return courseAuthorIds(course)
    .map((id) => lib.authorsById.get(id))
    .filter(isPublicAuthor)
    .map(authorChip);
}

export function courseReviewers(course: Course, lib: LibraryLookup): AuthorChip[] {
  return (course.reviewer_ids || [])
    .map((id) => lib.authorsById.get(id))
    .filter(isPublicAuthor)
    .map(authorChip);
}

/** Real numbers for an author, over their published courses only. */
export function authorStats(db: any, authorId: string, published: Course[]) {
  const mine = published.filter((c) => courseAuthorIds(c).includes(authorId));
  const ids = new Set(mine.map((c) => c.id));
  const learners = new Set<string>();
  let completions = 0;
  // course_progress is { [userId]: { [courseId]: CourseProgress } }.
  const progress = db.course_progress && typeof db.course_progress === 'object' ? db.course_progress : {};
  for (const [userId, byCourse] of Object.entries(progress) as [string, any][]) {
    if (!byCourse || typeof byCourse !== 'object') continue;
    for (const courseId of Object.keys(byCourse)) {
      if (!ids.has(courseId)) continue;
      learners.add(userId);
      if (byCourse[courseId]?.completed_at) completions += 1;
    }
  }
  const ratings = ((db.course_feedback || []) as any[]).filter(
    (f) => f && ids.has(f.course_id) && Number(f.rating) >= 1 && Number(f.rating) <= 5
  );
  const avg = ratings.length ? ratings.reduce((s, f) => s + Number(f.rating), 0) / ratings.length : null;
  return {
    courses: mine.length,
    learners: learners.size,
    completions,
    // Shown only from 3 ratings up, so one review is not presented as a reputation.
    rating_avg: ratings.length >= 3 && avg !== null ? Math.round(avg * 10) / 10 : null,
    rating_count: ratings.length,
  };
}

// ---------------------------------------------------------------------------
// Card / page views
// ---------------------------------------------------------------------------

export function courseLibraryCard(course: Course, lib: LibraryLookup) {
  const cat = course.category_id ? lib.catById.get(course.category_id) : undefined;
  const sub = course.subject_id ? lib.subById.get(course.subject_id) : undefined;
  const type = course.course_type as CourseType | undefined;
  return {
    category: cat ? { id: cat.id, slug: cat.slug, name: cat.name, accent: cat.accent } : null,
    subject: sub ? { id: sub.id, slug: sub.slug, name: sub.name } : null,
    course_type: type || null,
    course_type_label: type ? COURSE_TYPE_LABELS[type] || null : null,
    authors: courseAuthors(course, lib),
    last_reviewed_at: course.last_reviewed_at || null,
    cover_focus: course.cover_focus || null,
  };
}

/** The extra library block on the course detail page. */
export function courseLibraryDetail(course: Course, lib: LibraryLookup) {
  return {
    ...courseLibraryCard(course, lib),
    audiences: (course.audiences || []).map((a) => ({ key: a, label: AUDIENCE_LABELS[a as Audience] || a })),
    reviewers: courseReviewers(course, lib),
    university_map: course.university_map || [],
    edition: course.edition || null,
    changelog: (course.changelog || []).slice(0, 20),
    trailer_url: course.trailer_url || null,
    glossary: (course.glossary || []).filter((g) => g && g.term && g.meaning),
    secondary_subjects: (course.secondary_subject_ids || [])
      .map((id) => lib.subById.get(id))
      .filter((s): s is LibrarySubject => !!s)
      .map((s) => {
        const c = lib.catById.get(s.category_id);
        return { id: s.id, slug: s.slug, name: s.name, category_slug: c?.slug || '' };
      }),
  };
}

export interface SubjectNode {
  id: string;
  slug: string;
  name: string;
  description: string;
  course_count: number;
}

export interface CategoryNode {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  icon: string;
  accent: string;
  cover_url: string | null;
  course_count: number;
  subjects: SubjectNode[];
}

/**
 * The public tree. A course counts in every subject it is listed under, and
 * once per category however many of its subjects sit there. Empty and
 * unpublished nodes are dropped unless `includeEmpty` (admin) is set.
 */
export function libraryTree(lib: LibraryLookup, published: Course[], includeEmpty = false): CategoryNode[] {
  const subCount = new Map<string, number>();
  const catCount = new Map<string, number>();
  for (const c of published) {
    for (const s of courseSubjectIds(c)) subCount.set(s, (subCount.get(s) || 0) + 1);
    for (const k of courseCategoryIds(c, lib)) catCount.set(k, (catCount.get(k) || 0) + 1);
  }
  return lib.categories
    .filter((c) => includeEmpty || (c.published && (catCount.get(c.id) || 0) > 0))
    .map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      tagline: c.tagline,
      description: c.description,
      icon: c.icon,
      accent: c.accent,
      cover_url: c.cover_url || null,
      course_count: catCount.get(c.id) || 0,
      subjects: lib.subjects
        .filter((s) => s.category_id === c.id)
        .filter((s) => includeEmpty || (s.published && (subCount.get(s.id) || 0) > 0))
        .map((s) => ({
          id: s.id,
          slug: s.slug,
          name: s.name,
          description: s.description,
          course_count: subCount.get(s.id) || 0,
        })),
    }));
}

/**
 * Recommended order inside a subject: a course whose prerequisite is also in
 * the list comes after it; otherwise beginner -> intermediate -> advanced.
 */
export function orderForLearning(courses: Course[]): Course[] {
  const rank: Record<string, number> = { beginner: 0, intermediate: 1, advanced: 2 };
  const byLevel = courses
    .slice()
    .sort((a, b) => (rank[a.level] ?? 1) - (rank[b.level] ?? 1) || a.title.localeCompare(b.title));
  const ids = new Set(byLevel.map((c) => c.id));
  const placed = new Set<string>();
  const out: Course[] = [];
  let guard = 0;
  while (out.length < byLevel.length && guard++ < byLevel.length + 2) {
    for (const c of byLevel) {
      if (placed.has(c.id)) continue;
      const pre = c.prerequisite_course_id;
      if (pre && ids.has(pre) && !placed.has(pre)) continue;
      out.push(c);
      placed.add(c.id);
    }
  }
  for (const c of byLevel) if (!placed.has(c.id)) out.push(c);
  return out;
}

/** Prerequisite links between the given courses, for the subject page's map. */
export function prerequisiteEdges(courses: Course[]): { from: string; to: string }[] {
  const ids = new Set(courses.map((c) => c.id));
  return courses
    .filter((c) => c.prerequisite_course_id && ids.has(c.prerequisite_course_id))
    .map((c) => ({ from: c.prerequisite_course_id as string, to: c.id }));
}

/** The full public author profile (author page, course "About the author"). */
export function authorProfile(db: any, a: Instructor, published: Course[]) {
  return {
    ...authorChip(a),
    short_bio: a.short_bio || '',
    bio: a.bio || '',
    credentials: a.credentials || [],
    languages: a.languages || [],
    links: a.links || {},
    intro_video_url: a.intro_video_url || null,
    expertise_subject_ids: a.expertise_subject_ids || [],
    stats: authorStats(db, a.id, published),
  };
}

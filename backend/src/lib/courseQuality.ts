// ============================================================================
// Course quality score — the blueprint (COURSE_LIBRARY_PLAN.md §7).
//
// `courseHealth.ts` answers "can this course physically go live?" (blockers).
// This answers "is it good enough to sit in the library?" — a score out of 100
// across the blueprint every published course should meet, with the missing
// items named. Below QUALITY_PUBLISH_MIN a course cannot be published unless
// an admin records a reason (the override is audited).
//
// Weights add up to 100. Partial items (lesson summaries, module quizzes)
// score in proportion, so a course that is 80% there scores 80% of the item.
// ============================================================================

import type { Course } from '../data/db';
import { courseStats } from './courses';
import { courseAuthorIds, isPublicAuthor, type LibraryLookup } from './library';

export const QUALITY_PUBLISH_MIN = 70;

export interface QualityItem {
  key: string;
  label: string;
  group: 'Library' | 'People' | 'Page' | 'Content' | 'Assessment' | 'Access';
  weight: number;
  /** 0..1 */
  ratio: number;
  points: number;
  /** What to do when not complete. */
  hint: string;
}

export interface CourseQuality {
  score: number;
  publishable: boolean;
  items: QualityItem[];
  missing: QualityItem[];
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);
const filled = (s: unknown) => String(s ?? '').trim().length > 0;

export function courseQualityFor(course: Course, lib: LibraryLookup): CourseQuality {
  const modules = Array.isArray(course.modules) ? course.modules : [];
  const lessons = modules.flatMap((m: any) => (Array.isArray(m?.lessons) ? m.lessons : []));
  const stats = courseStats(course);
  const authors = courseAuthorIds(course).map((id) => lib.authorsById.get(id));
  const hasPublicAuthor = authors.some((a) => isPublicAuthor(a));
  const needsReviewer = course.category_id === 'academic' || course.category_id === 'ai';
  const hasVideo = lessons.some((l: any) => l?.video?.url);
  const modulesWithQuiz = modules.filter(
    (m: any) =>
      (Array.isArray(m?.test?.bank) && m.test.bank.length > 0) ||
      (m?.lessons || []).some((l: any) => Array.isArray(l?.quiz?.questions) && l.quiz.questions.length > 0)
  ).length;
  const hasExam = !!(course.exam && Array.isArray(course.exam.bank) && course.exam.bank.length > 0);
  const withSummary = lessons.filter((l: any) => filled(l?.simple_summary)).length;

  const raw: Array<Omit<QualityItem, 'points'>> = [
    { key: 'placement', group: 'Library', weight: 6, label: 'Category and subject chosen', hint: 'Pick a Category and Subject in the Library panel.',
      ratio: course.category_id && course.subject_id ? 1 : 0 },
    { key: 'type_audience', group: 'Library', weight: 4, label: 'Kind of course and audience set', hint: 'Set the course kind and who it is for.',
      ratio: (course.course_type ? 0.5 : 0) + ((course.audiences || []).length ? 0.5 : 0) },
    { key: 'author', group: 'People', weight: 12, label: 'A verified, public author', hint: 'Assign an author who is verified and has given consent.',
      ratio: hasPublicAuthor ? 1 : 0 },
    { key: 'reviewer', group: 'People', weight: 4, label: needsReviewer ? 'Reviewed by a subject expert' : 'Reviewer (optional for this category)', hint: 'Add a reviewer for Academic and AI courses.',
      ratio: !needsReviewer || (course.reviewer_ids || []).some((id) => isPublicAuthor(lib.authorsById.get(id))) ? 1 : 0 },
    { key: 'cover', group: 'Page', weight: 6, label: 'Cover image uploaded', hint: 'Upload a 1600x900 cover.',
      ratio: filled(course.thumbnail_url) ? 1 : 0 },
    { key: 'subtitle', group: 'Page', weight: 3, label: 'One-line subtitle', hint: 'Write a one-line subtitle.',
      ratio: filled(course.subtitle) ? 1 : 0 },
    { key: 'about', group: 'Page', weight: 4, label: '"About this course" written', hint: 'Write the long About section.',
      ratio: filled(course.about_course) || String(course.description || '').length >= 300 ? 1 : 0 },
    { key: 'outcomes', group: 'Page', weight: 6, label: 'At least 4 learning outcomes', hint: 'List 4+ things a learner will be able to do.',
      ratio: clamp01((course.outcomes || []).filter(filled).length / 4) },
    { key: 'prerequisites', group: 'Page', weight: 3, label: '"What you need first" listed', hint: 'List prerequisites (or "None").',
      ratio: (course.prerequisites || []).length ? 1 : 0 },
    { key: 'audience_bullets', group: 'Page', weight: 3, label: '"Who this is for" listed', hint: 'Describe who the course is for.',
      ratio: (course.audience || []).length ? 1 : 0 },
    { key: 'lessons', group: 'Content', weight: 4, label: 'At least 5 lessons', hint: 'Add more lessons.',
      ratio: clamp01(stats.lesson_count / 5) },
    { key: 'hours', group: 'Content', weight: 4, label: 'Lesson durations filled in', hint: 'Give every lesson a duration.',
      ratio: lessons.length ? lessons.filter((l: any) => Number(l?.duration_minutes) > 0).length / lessons.length : 0 },
    { key: 'simple_summary', group: 'Content', weight: 10, label: '"In simple words" on every lesson', hint: 'Write a 2-3 line plain-language summary for each lesson.',
      ratio: lessons.length ? withSummary / lessons.length : 0 },
    { key: 'module_quizzes', group: 'Assessment', weight: 8, label: 'A quiz or test in every module', hint: 'Add a quiz to each module.',
      ratio: modules.length ? modulesWithQuiz / modules.length : 0 },
    { key: 'final_exam', group: 'Assessment', weight: 6, label: 'Final exam', hint: 'Add a final exam bank.',
      ratio: hasExam ? 1 : 0 },
    { key: 'certificate', group: 'Assessment', weight: 3, label: 'Certificate on completion', hint: 'Turn on the certificate.',
      ratio: course.certificate_eligible ? 1 : 0 },
    { key: 'language', group: 'Access', weight: 3, label: 'Lesson language stated', hint: 'Set the audio language.',
      ratio: filled(course.audio_language) || !hasVideo ? 1 : 0 },
    { key: 'captions', group: 'Access', weight: 6, label: 'Captions on videos', hint: 'Make sure videos have captions and set the caption language.',
      ratio: !hasVideo || filled(course.caption_language) ? 1 : 0 },
    { key: 'preview', group: 'Access', weight: 5, label: 'A free preview lesson with content', hint: 'The first lesson is the free preview — give it content.',
      ratio: lessons.length && ((lessons[0]?.blocks || []).length > 0 || lessons[0]?.video?.url) ? 1 : 0 },
  ];

  const items: QualityItem[] = raw.map((i) => {
    const ratio = clamp01(i.ratio);
    return { ...i, ratio, points: Math.round(i.weight * ratio * 10) / 10 };
  });
  const score = Math.round(items.reduce((s, i) => s + i.points, 0));
  return {
    score,
    publishable: score >= QUALITY_PUBLISH_MIN,
    items,
    missing: items.filter((i) => i.ratio < 1),
  };
}

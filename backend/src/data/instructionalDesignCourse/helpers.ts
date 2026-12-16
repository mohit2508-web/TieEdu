// Instructional Design & Learner Experience Design — ids and module builder.
//
// Source: the book "Instructional Design & Learner Experience Design: The
// Alternative Paradigm for Fostering Inductive Pedagogy & Experiential
// Learning" by Mr. Purandar Sengupta, Dr. Papiya Upadhyay, Dr. Venkateswara Rao
// Mannem and Dr. Rajdeep Deb (Notion Press, 2025; supplied by the owner,
// 2026-12-15). Lessons are written in plain English from the book's eight
// units; the book's own examples are kept as the worked cases. Where research
// has moved on from a classic claim, the lesson says so in an "Evidence note".
//
// Lessons use the Design Thinking course's lesson shape (see
// designThinkingCourse/helpers.ts): In simple words · What you will learn ·
// the lesson · Picture it · From the book · Try it yourself · Common
// mistakes · Remember, plus a quick check.
import type { CourseModule } from '../db';
import { dtLesson, testBank, type LessonSpec, type TQ } from '../designThinkingCourse/helpers';

export type { LessonSpec, TQ };
export { placeOptions } from '../designThinkingCourse/helpers';

export const COURSE_ID = 'crs-instructional-design-lxd';
export const INSTRUCTIONAL_DESIGN_COURSE_SLUG = 'instructional-design-lxd';
export const M = (n: number) => `ild-m${n}`;

export function idModule(n: number, title: string, summary: string, lessons: LessonSpec[], test: TQ[]): CourseModule {
  const id = M(n);
  return {
    id,
    course_id: COURSE_ID,
    title: `Module ${n} — ${title}`,
    summary,
    sort_order: n,
    lessons: lessons.map((l, i) => dtLesson(id, i + 1, l)),
    test: test.length
      ? { question_count: Math.min(10, test.length), passing_percent: 60, retake_cooldown_hours: 0, bank: testBank(id, test) }
      : undefined,
  };
}

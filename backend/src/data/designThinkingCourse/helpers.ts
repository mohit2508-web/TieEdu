// Design Thinking and Agile Methodology — shared lesson builder and ids.
//
// Source: the book "Design Thinking and Agile Methodology for 21st Century
// Enterprises" by Dr. Venkateshwara Rao Mannem, Dr. Mahesh Deo Kadam and
// Mr. Purandar Sengupta (supplied by the owner, 2026-12-01). Lessons are
// written in plain English from the book's units; the book's own examples are
// kept as the worked cases.
//
// Every lesson has the same short parts, in the same order:
//   1. In simple words   — `simple_summary` (shown at the top by the reader)
//   2. What you will learn
//   3. The lesson        — markdown
//   4. Picture it        — optional diagram
//   5. From the book     — a real example / case from the book
//   6. Try it yourself   — a small activity
//   7. Common mistakes   — optional
//   8. Remember          — revision card
// plus a quick check (lesson quiz).
import type { CourseLesson, CourseModule, ExamQuestion } from '../db';
import { md, type BlockSpec } from '../nineBlocks';
import { placeOptions } from '../cnsCourse/helpers';

export { placeOptions };

export const COURSE_ID = 'crs-design-thinking-agile';
export const M = (n: number) => `dt-m${n}`;

/** [prompt, options, index of the correct option, explanation] */
export type Q = [string, string[], number, string];
/** Module-test question: Q plus difficulty. */
export type TQ = [string, string[], number, string, ExamQuestion['difficulty']];

export interface LessonSpec {
  id: string;
  title: string;
  /** One line under the title. */
  summary: string;
  /** "In simple words": 2-3 plain lines a 12-year-old or an 80-year-old can follow. */
  simple: string;
  minutes: number;
  learn: string[];
  body: string;
  diagram?: { title: string; mermaid: string };
  /** A real example or case from the book. */
  example?: { title: string; text: string };
  tryIt?: { title: string; prompt: string; hint?: string };
  mistakes?: { mistake: string; fix: string }[];
  card: string[];
  quiz: Q[];
}

export function dtLesson(moduleId: string, sort: number, s: LessonSpec): CourseLesson {
  const blocks: BlockSpec[] = [
    { block_type: 'objective', payload: { title: 'What you will learn', objectives: s.learn } },
    md(s.body),
    ...(s.diagram ? [{ block_type: 'diagram' as const, payload: { title: s.diagram.title, source: s.diagram.mermaid } }] : []),
    ...(s.example ? [{ block_type: 'callout' as const, payload: { style: 'info', title: `From the book · ${s.example.title}`, text: s.example.text } }] : []),
    ...(s.tryIt ? [{ block_type: 'try_it' as const, payload: { title: s.tryIt.title, prompt: s.tryIt.prompt, ...(s.tryIt.hint ? { hint: s.tryIt.hint } : {}) } }] : []),
    ...(s.mistakes?.length ? [{ block_type: 'mistakes' as const, payload: { title: 'Common mistakes', mistakes: s.mistakes } }] : []),
    { block_type: 'summary', payload: { title: 'Remember', points: s.card } },
  ];
  return {
    id: s.id,
    module_id: moduleId,
    title: s.title,
    summary: s.summary,
    simple_summary: s.simple,
    sort_order: sort,
    duration_minutes: s.minutes,
    xp_reward: 30,
    video: null,
    blocks: blocks.map((spec, i) => ({
      id: `${s.id}-b${String(i + 1).padStart(2, '0')}`,
      block_type: spec.block_type,
      block_order: i + 1,
      payload: spec.payload,
    })),
    quiz: {
      id: `quiz-${s.id}`,
      passing_percent: 60,
      questions: s.quiz.map(([prompt, options, correct, explanation], i) => ({
        id: `${s.id}-q${i + 1}`,
        prompt,
        ...placeOptions(`${s.id}-q${i + 1}`, options, correct),
        explanation,
      })),
    },
  };
}

export function testBank(moduleId: string, items: TQ[]): ExamQuestion[] {
  return items.map(([prompt, options, correct, explanation, difficulty], i) => {
    const id = `${moduleId}-t${String(i + 1).padStart(2, '0')}`;
    return { id, prompt, ...placeOptions(id, options, correct), explanation, difficulty, topic: moduleId };
  });
}

export function dtModule(n: number, title: string, summary: string, lessons: LessonSpec[], test: TQ[]): CourseModule {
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

// Cryptography and Network Security — Complete Exam Preparation.
// Shared lesson builder and ids.
//
// Every lesson in this course has the same eight short sections, in the same
// order, so a student always knows where to look:
//
//   1. In 30 seconds      — objective block, 3–5 points
//   2. The diagram        — one mermaid diagram the whole answer can be rebuilt from
//   3. Memory hook        — one line that helps redraw the diagram in the exam
//   4. Explained in points
//   5. Worked example     — numerical / algorithm topics only
//   6. Write it in the exam — 2-mark, 5-mark and 10-mark answers
//   7. Traps
//   8. Revision card      — the summary; also feeds last-minute revision
//
// plus a five-question quick check (the lesson quiz).
import type { CourseLesson, CourseModule, ExamQuestion } from '../db';
import { md, type BlockSpec } from '../nineBlocks';
import { PYQ_STATS, PYQ_PAPERS, PYQ_UNIVERSITIES, PYQ_YEARS } from './pyqAnalysis';
import { CNS_VIDEOS } from './videos';

const TIER_LABEL: Record<string, string> = {
  most: '🔴 Asked in most papers',
  often: '🟠 Asked often',
  sometimes: '🟡 Asked sometimes',
  rare: '⚪ Rare',
};

/** Real past-paper wordings for a lesson: [year, question]. Never a university name. */
export interface LessonPyq {
  /** Topic family name exactly as in pyqAnalysis.ts. */
  topic: string;
  asked: [string, string][];
}

/**
 * topic → lessons that teach it, filled as lessons are built. Module 20 (built
 * last) reads it to link every PYQ topic to its lessons.
 */
export const TOPIC_LESSONS = new Map<string, { id: string; title: string; asked: [string, string][] }[]>();

/** Throws at build time if a lesson names a topic the analysis does not have. */
export function pyqBlock(p: LessonPyq): BlockSpec {
  const s = PYQ_STATS.find((t) => t.topic === p.topic);
  if (!s) throw new Error(`cnsCourse: unknown PYQ topic "${p.topic}"`);
  const marks = [s.short && `${s.short}× short`, s.medium && `${s.medium}× 5–8 marks`, s.long && `${s.long}× 10+ marks`].filter(Boolean).join(' · ');
  const list = p.asked.map(([y, q]) => `- *(${y})* ${q}`).join('\n');
  return {
    block_type: 'callout',
    payload: {
      style: 'info',
      title: `In past papers · ${TIER_LABEL[s.tier]}`,
      text: `**${s.topic}** came in **${s.papers} of ${PYQ_PAPERS}** papers we analysed (${PYQ_UNIVERSITIES} universities, ${PYQ_YEARS}), last in ${s.last}. Asked as: ${marks}.\n\nReal questions:\n${list}`,
    },
  };
}

export const COURSE_ID = 'crs-cns';
export const M = (n: number) => `cns-m${n}`;

/**
 * Deterministically reorder a question's options from its id, so the correct
 * answer's position varies across the bank instead of sitting where it was
 * authored. Stable across restarts, so a stored attempt grades the same way.
 */
export function placeOptions(id: string, options: string[], correct: number): { options: string[]; correct_index: number } {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0;
  const order = options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const j = h % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { options: order.map((i) => options[i]), correct_index: order.indexOf(correct) };
}

/** [prompt, options, index of the correct option, explanation] */
export type Q = [string, string[], number, string];
/** Module-test / exam question: Q plus difficulty. */
export type TQ = [string, string[], number, string, ExamQuestion['difficulty']];

export interface ExamAnswers {
  /** 2 marks: 2–3 lines. */
  two: [string, string];
  /** 5 marks: a point-wise skeleton. */
  five: [string, string];
  /** 10 marks: the full layout, ending with what the examiner awards marks for. */
  ten: [string, string];
}

export interface Worked {
  title: string;
  problem: string;
  steps: { title: string; desc: string }[];
  solution: string;
}

export interface LessonSpec {
  id: string;
  title: string;
  summary: string;
  minutes: number;
  brief: string[];
  diagram: { title: string; mermaid: string; hook: string };
  points: string;
  /** Tables or a second diagram, placed after the points. Keep it to what the topic needs. */
  extras?: BlockSpec[];
  worked?: Worked;
  /** Past-paper box, shown just before the exam answers. */
  pyq?: LessonPyq[];
  exam: ExamAnswers;
  traps: { mistake: string; fix: string }[];
  card: string[];
  quiz: Q[];
}

const examBlock = (label: string, q: string, a: string): BlockSpec => ({
  block_type: 'exam_angle',
  payload: { title: label, question: q, answer: a },
});

export function cnsLesson(moduleId: string, sort: number, s: LessonSpec): CourseLesson {
  for (const p of s.pyq || []) {
    const list = TOPIC_LESSONS.get(p.topic) || [];
    if (!list.some((l) => l.id === s.id)) list.push({ id: s.id, title: s.title, asked: p.asked });
    TOPIC_LESSONS.set(p.topic, list);
  }
  const blocks: BlockSpec[] = [
    { block_type: 'objective', payload: { title: 'In 30 seconds', objectives: s.brief } },
    { block_type: 'diagram', payload: { title: s.diagram.title, source: s.diagram.mermaid } },
    { block_type: 'callout', payload: { style: 'tip', title: 'Memory hook', text: s.diagram.hook } },
    md(s.points),
    ...(s.extras || []),
    ...(s.worked
      ? [{ block_type: 'worked_example' as const, payload: { title: s.worked.title, problem: s.worked.problem, steps: s.worked.steps, solution: s.worked.solution } }]
      : []),
    ...(s.pyq || []).map(pyqBlock),
    examBlock('Write it in the exam · 2 marks', ...s.exam.two),
    examBlock('Write it in the exam · 5 marks', ...s.exam.five),
    examBlock('Write it in the exam · 10 marks', ...s.exam.ten),
    { block_type: 'mistakes', payload: { title: 'Traps', mistakes: s.traps } },
    { block_type: 'summary', payload: { title: 'Revision card', points: s.card } },
    // Optional videos last, so the lesson itself stays the main path.
    ...(CNS_VIDEOS[s.id] || []).map((v) => ({
      block_type: 'video_link' as const,
      payload: {
        title: `Watch · ${v.lang} · ${v.channel} — ${v.label} (${v.minutes ? `${v.minutes} min` : 'full lecture'})`,
        url: `https://www.youtube.com/watch?v=${v.id}`,
      },
    })),
  ];
  return {
    id: s.id,
    module_id: moduleId,
    title: s.title,
    summary: s.summary,
    sort_order: sort,
    duration_minutes: s.minutes,
    xp_reward: 40,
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

/** Module-test bank from authored tuples, tagged with the module id. */
export function testBank(moduleId: string, items: TQ[]): ExamQuestion[] {
  return items.map(([prompt, options, correct, explanation, difficulty], i) => {
    const id = `${moduleId}-t${String(i + 1).padStart(2, '0')}`;
    return { id, prompt, ...placeOptions(id, options, correct), explanation, difficulty, topic: moduleId };
  });
}

export function cnsModule(n: number, title: string, summary: string, lessons: LessonSpec[], test: TQ[]): CourseModule {
  const id = M(n);
  return {
    id,
    course_id: COURSE_ID,
    title: `Module ${n} — ${title}`,
    summary,
    sort_order: n,
    lessons: lessons.map((l, i) => cnsLesson(id, i + 1, l)),
    test: test.length
      ? { question_count: Math.min(15, test.length), passing_percent: 60, retake_cooldown_hours: 0, bank: testBank(id, test) }
      : undefined,
  };
}

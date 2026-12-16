// Instructional Design & Learner Experience Design — ₹399 professional course.
//
// Built from the book by Mr. Purandar Sengupta, Dr. Papiya Upadhyay,
// Dr. Venkateswara Rao Mannem and Dr. Rajdeep Deb (Notion Press, 2025;
// supplied by the owner, 2026-12-15). 14 modules following the plan at
// https://claude.ai/artifact/RG38cxKjmUgKmsuKqW3MNm, ending in a capstone.
// Ships unpublished: the owner publishes it in admin once all four
// authors have given written permission.
//
// Library placement: Professional Development → Teaching & Learning Design
// (data/library.ts SEED_COURSE_PLACEMENT).
import type { Course, CourseModule, ExamQuestion } from '../db';
import { COURSE_ID, INSTRUCTIONAL_DESIGN_COURSE_SLUG, placeOptions } from './helpers';
import { INSTRUCTIONAL_DESIGN_AUTHORS } from './authors';
import { module1 } from './module1';
import { module2 } from './module2';
import { module3 } from './module3';
import { module4 } from './module4';
import { module5 } from './module5';
import { module6 } from './module6';
import { module7 } from './module7';
import { module8 } from './module8';
import { module9 } from './module9';
import { module10 } from './module10';
import { module11 } from './module11';
import { module12 } from './module12';
import { module13 } from './module13';
import { module14 } from './module14';

export { INSTRUCTIONAL_DESIGN_COURSE_SLUG };

export const modules: CourseModule[] = [module1, module2, module3, module4, module5, module6, module7, module8, module9,
  module10, module11, module12, module13, module14,
];

/** Final test bank: every module-test question, re-keyed so final attempts never share ids with module attempts. */
const examBank: ExamQuestion[] = modules.flatMap((m) =>
  (m.test?.bank || []).map((q) => {
    const id = `ild-final-${q.id}`;
    const correctText = q.options[q.correct_index];
    const orig = q.options.slice();
    return { ...q, id, ...placeOptions(id, orig, orig.indexOf(correctText)) };
  })
);

const totalMinutes = modules.reduce((n, m) => n + m.lessons.reduce((k, l) => k + l.duration_minutes, 0), 0);
const lessonCount = modules.reduce((n, m) => n + m.lessons.length, 0);

/** Course glossary: shown under every lesson that uses the word. */
export const glossary: { term: string; meaning: string }[] = [
  { term: 'instructional design', meaning: 'Planning teaching on purpose, using learning theory, so that people really learn.' },
  { term: 'learner experience design', meaning: 'Designing the whole learning journey: content, activities, emotions, technology and feedback.' },
  { term: 'LXD', meaning: 'Short for learner experience design.' },
  { term: 'instructional strategy', meaning: 'A practical teaching move that puts a learning theory to work.' },
  { term: 'working memory', meaning: 'The short-term memory that holds what you are thinking about right now; it holds only a little.' },
  { term: 'cognitive load', meaning: 'How much mental effort a task demands; too much at once means learners forget.' },
  { term: 'advance organiser', meaning: 'A short frame given before new content so learners have a place to put it.' },
  { term: 'subsumption', meaning: 'Attaching a new idea to one the learner already knows.' },
  { term: 'meaningful learning', meaning: 'Learning that connects new ideas to existing knowledge, as opposed to rote memorising.' },
  { term: 'spiral sequencing', meaning: 'Teaching every topic simply first, then returning to each at a higher level.' },
  { term: 'scaffolding', meaning: 'Temporary support while a learner tries something new, reduced as they gain skill.' },
  { term: 'KWL chart', meaning: 'Three columns: what I Know, what I Want to learn, what I Learned.' },
  { term: 'ARCS', meaning: 'Keller\'s four conditions for motivation: Attention, Relevance, Confidence, Satisfaction.' },
  { term: 'mastery', meaning: 'Being able to do the current step well before moving to the next.' },
  { term: 'retrieval practice', meaning: 'Recalling what you learned from memory, which makes it stick.' },
  { term: 'split attention', meaning: 'Having to combine several separate sources at once, which adds mental load.' },
  { term: 'inductive', meaning: 'Starting from activities and examples, and arriving at the theory afterwards.' },
  { term: 'deductive', meaning: 'Starting from the theory, then giving examples.' },
];

export function getInstructionalDesignCourse(): Course {
  return {
    id: COURSE_ID,
    slug: INSTRUCTIONAL_DESIGN_COURSE_SLUG,
    // 2: all 14 modules. 3: Module 1 free preview (2026-12-15).
    seed_version: 3,
    title: 'Instructional Design & Learner Experience Design',
    subtitle: 'Plan lessons people remember: learning theories, design models, empathy maps, personas and a capstone you can show.',
    description: `**A practical professional course built from the book by Mr. Purandar Sengupta, Dr. Papiya Upadhyay, Dr. Venkateswara Rao Mannem and Dr. Rajdeep Deb.**

- 19 learning theories turned into teaching moves you can use tomorrow
- 12 design models, from ADDIE and SAM to Backward Design, and Kirkpatrick for evaluation
- Learner experience design: empathy maps, personas and research with real learners
- Inductive teaching, Kolb's cycle, Bloom's revised taxonomy and metacognition
- A capstone: design one complete learning experience`,
    category: 'Career',
    level: 'beginner',
    is_free: false,
    price_inr: 399,
    // Module 1 is free to take after signing in (owner, 2026-12-15).
    free_preview_modules: 1,
    thumbnail_url: `/api/covers/course/${INSTRUCTIONAL_DESIGN_COURSE_SLUG}.svg`,
    thumbnail_alt: 'Instructional Design and Learner Experience Design course cover',
    tags: [
      'instructional-design', 'learner-experience-design', 'lxd', 'teaching', 'training', 'pedagogy',
      'learning-theories', 'addie', 'faculty-development', 'nep-2020', 'professional-development',
    ],
    outcomes: [
      'Choose the right learning theory for a lesson and explain why',
      'Plan a course with ADDIE, SAM or Backward Design',
      'Write objectives at every level of Bloom\'s revised taxonomy',
      'Research learners with empathy maps and personas',
      'Run inductive, experiential sessions using Kolb\'s cycle',
      'Build reflection prompts that grow metacognition',
      'Apply Mayer\'s multimedia principles to slides and videos',
      'Evaluate a programme with Kirkpatrick\'s four levels',
    ],
    prerequisite_course_id: null,
    certificate_eligible: true,
    published: false,
    created_at: '2026-12-15T09:00:00.000Z',
    updated_at: '2026-12-15T09:00:00.000Z',
    instructor_id: null,
    author_ids: INSTRUCTIONAL_DESIGN_AUTHORS.map((a) => a.id),
    about_course: `### What you get
- **${modules.length} modules, ${lessonCount} lessons**, built from the book's eight units, ending in a capstone
- **Every lesson:** In simple words · what you will learn · the lesson · a picture where it helps · a case from the book · try it yourself · remember
- A **quick check** after every lesson and a **module test** after every module
- **Evidence notes** where research has moved on from a classic claim
- A **final test** and a **professional certificate**

### Who it is for
Teachers and faculty, corporate trainers and L&D teams, instructional designers and e-learning writers, and education students.

### How to use it
One lesson a day. Do every "Try it yourself" and keep your answers in one place: together they become your capstone, a complete learning experience you design for real learners.`,
    prerequisites: ['None: written for anyone who teaches, trains or designs learning'],
    audience: [
      'School and college teachers, including faculty development under NEP 2020',
      'Corporate trainers and L&D professionals',
      'Instructional designers and e-learning content writers',
      'B.Ed, M.Ed and education students',
    ],
    audio_language: '',
    caption_language: '',
    branch: 'career',
    branch_label: 'Career & Placement',
    certificate_tier: 'professional',
    estimated_hours: Math.max(1, Math.round(totalMinutes / 60)),
    perks: [
      { key: 'certificate', label: 'Certificate of Completion' },
      { key: 'xp', label: 'XP on the leaderboard' },
    ],
    exam: {
      question_count: Math.min(40, examBank.length),
      duration_minutes: 50,
      passing_percent: 60,
      retake_cooldown_hours: 24,
      distinction_percent: 85,
      bank: examBank,
    },
    glossary,
    course_type: 'skill',
    audiences: ['teacher', 'professional', 'college', 'lifelong'],
    modules,
  };
}

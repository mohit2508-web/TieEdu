// Design Thinking and Agile Methodology for 21st Century Enterprises.
//
// Built from the book of the same name by Dr. Venkateshwara Rao Mannem,
// Dr. Mahesh Deo Kadam and Mr. Purandar Sengupta (supplied by the owner,
// 2026-12-01). 20 modules follow the book's 20 units. Lessons are written in
// plain English, keep the book's own cases, and every lesson has an
// "In simple words" summary, a quick check and a module test.
//
// Library placement: Professional Development → Design Thinking
// (data/library.ts SEED_COURSE_PLACEMENT).
import type { Course, CourseModule, ExamQuestion } from '../db';
import { COURSE_ID, placeOptions } from './helpers';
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
import { module15 } from './module15';
import { module16 } from './module16';
import { module17 } from './module17';
import { module18 } from './module18';
import { module19 } from './module19';
import { module20 } from './module20';

export const DESIGN_THINKING_COURSE_SLUG = 'design-thinking-agile';

export const modules: CourseModule[] = [
  module1, module2, module3, module4, module5, module6, module7, module8, module9, module10,
  module11, module12, module13, module14, module15, module16, module17, module18, module19, module20,
];

/** Final test bank: every module-test question, re-keyed so final attempts never share ids with module attempts. */
const examBank: ExamQuestion[] = modules.flatMap((m) =>
  (m.test?.bank || []).map((q) => {
    const id = `dt-final-${q.id}`;
    const correctText = q.options[q.correct_index];
    const orig = q.options.slice();
    return { ...q, id, ...placeOptions(id, orig, orig.indexOf(correctText)) };
  })
);

const totalMinutes = modules.reduce((n, m) => n + m.lessons.reduce((k, l) => k + l.duration_minutes, 0), 0);
const lessonCount = modules.reduce((n, m) => n + m.lessons.length, 0);

/** Course glossary: shown under every lesson that uses the word (reader → "Words in this lesson"). */
export const glossary: { term: string; meaning: string }[] = [
  { term: 'Design Thinking', meaning: 'A human-centred way of solving problems that starts by understanding the people who have them.' },
  { term: 'end user', meaning: 'The person who will actually use the product or service.' },
  { term: 'empathy', meaning: 'Understanding and feeling a problem the way another person experiences it.' },
  { term: 'prototype', meaning: 'An early, cheap, small version of a product made to test an idea.' },
  { term: 'low-fidelity', meaning: 'A rough prototype such as a sketch or drawing; quick and cheap, not interactive.' },
  { term: 'high-fidelity', meaning: 'A working sample of a product that users can actually use.' },
  { term: 'iteration', meaning: 'One round of building, testing and improving; repeated until it works well.' },
  { term: 'divergent thinking', meaning: 'Opening up to many problems and many ideas.' },
  { term: 'convergent thinking', meaning: 'Narrowing many problems or ideas down to the best one.' },
  { term: 'problem statement', meaning: 'One clear description of who is affected, how, why, and the gap to close.' },
  { term: 'Point of View', meaning: 'A guide statement of user, need and insight, with no solution in it.' },
  { term: 'persona', meaning: 'A realistic profile of one typical user.' },
  { term: 'empathy map', meaning: 'A chart of what a user says, thinks, does and feels.' },
  { term: 'stakeholder', meaning: 'Any person or group who can affect or is affected by a project.' },
  { term: 'brainstorming', meaning: 'A group session where everyone shares ideas freely.' },
  { term: 'SCAMPER', meaning: 'Seven ways to improve a solution: Substitute, Combine, Adjust, Modify, Put to another use, Eliminate, Reverse.' },
  { term: 'Six Thinking Hats', meaning: 'Six groups look at one idea from six angles: create, feel, reason, challenge, add, integrate.' },
  { term: 'MVP', meaning: 'Minimum Viable Product: the fewest features a product needs to be sold.' },
  { term: 'frugal engineering', meaning: 'Making a product simpler and cheaper while keeping its core function.' },
  { term: 'bricolage', meaning: 'Building something new by recombining the resources you already have.' },
  { term: 'lean', meaning: 'A way of working that gives maximum value with minimum waste.' },
  { term: 'brand positioning', meaning: 'The special place a brand holds in customers\' minds.' },
  { term: 'brand repositioning', meaning: 'Changing how customers see a brand, often after improving the product.' },
  { term: 'usability testing', meaning: 'Checking whether a product works and is easy to use.' },
  { term: 'positive reinforcement', meaning: 'Appreciating real effort and success to encourage it.' },
  { term: 'SWOT', meaning: 'Strengths, Weaknesses, Opportunities and Threats of an organisation.' },
  { term: 'PESTLE', meaning: 'Political, Economic, Social, Technological, Legal and Environmental factors outside an organisation.' },
  { term: 'Agile', meaning: 'Building in small steps with frequent feedback and willingness to change.' },
  { term: 'Scrum', meaning: 'A lightweight Agile framework of short sprints, three roles and five events.' },
  { term: 'sprint', meaning: 'A short, fixed period in which a Scrum team builds a usable piece of the product.' },
  { term: 'product backlog', meaning: 'The ordered list of everything a product needs.' },
  { term: 'retrospective', meaning: 'A team meeting about what went well, what did not, and how to improve.' },
  { term: 'Definition of Done', meaning: 'The quality rules a piece of work must meet before it counts as finished.' },
];

export function getDesignThinkingCourse(): Course {
  return {
    id: COURSE_ID,
    slug: DESIGN_THINKING_COURSE_SLUG,
    seed_version: 1,
    title: 'Design Thinking and Agile Methodology',
    subtitle: 'Solve real problems for real people — from empathy to prototype to product — and deliver change with Agile and Scrum.',
    description: `**A complete, practical course in Design Thinking and Agile, built from the book by Dr. Venkateshwara Rao Mannem, Dr. Mahesh Deo Kadam and Mr. Purandar Sengupta.**

- The full Design Thinking process: empathise, define, ideate, prototype, test, re-engineer
- 10 practical tools, SCAMPER and Six Thinking Hats
- Over 50 real cases from India and around the world
- Design Thinking in branding, social development, training, HR and strategy
- Agile, Scrum and leading change`,
    category: 'Career',
    level: 'beginner',
    // Paid professional course at ₹499 (owner, 2026-12-15). On a live database
    // the stored price wins over this seed: set it in Admin → Courses → price.
    is_free: false,
    price_inr: 499,
    thumbnail_url: `/api/covers/course/${DESIGN_THINKING_COURSE_SLUG}.svg`,
    thumbnail_alt: 'Design Thinking and Agile Methodology course cover',
    tags: [
      'design-thinking', 'agile', 'scrum', 'innovation', 'empathy', 'prototyping', 'frugal-innovation',
      'product-development', 'branding', 'change-management', 'social-innovation', 'professional-development',
    ],
    outcomes: [
      'Run the six-phase Design Thinking process on a real problem',
      'Use empathy maps, personas, interviews and Point of View statements to find the real problem',
      'Generate ideas with brainstorming, SCAMPER, mind maps, quality circles and Six Thinking Hats',
      'Build and test low- and high-fidelity prototypes with real users',
      'Apply frugal engineering, bricolage and lean thinking to make solutions affordable',
      'Explain how Design Thinking shapes branding, social development, training, HR and strategy',
      'Work in Agile iterations and the Scrum framework, and lead people-centred change',
    ],
    prerequisite_course_id: null,
    certificate_eligible: true,
    published: false,
    created_at: '2026-12-01T09:00:00.000Z',
    updated_at: '2026-12-01T09:00:00.000Z',
    instructor_id: null,
    about_course: `### What you get
- **20 modules, ${lessonCount} lessons** — following the book's 20 units
- **Every lesson:** In simple words · what you will learn · the lesson · a picture where it helps · a real case from the book · try it yourself · remember
- A **quick check** after every lesson and a **module test** after every module
- A **final test** and a **certificate**

### The journey
1. **Modules 1–7:** the Design Thinking process and toolkit — from empathy to product
2. **Modules 8–9:** branding, marketing communication and repositioning
3. **Modules 10–13:** Design Thinking for social good and in companies, with over 40 real cases
4. **Modules 14–17:** better training, empowered employees and business strategy
5. **Modules 18–20:** Agile, Scrum and leading change

### How to use it
Do one lesson a day. Try every "Try it yourself" activity — Design Thinking is learned by doing. Finish with the capstone in Module 20: solve one real problem around you on a single page.`,
    prerequisites: ['None — written for complete beginners', 'Curiosity about people and their problems'],
    audience: [
      'Students who want a practical, job-ready way to solve problems',
      'Working professionals in product, marketing, HR, training or management',
      'Teachers, trainers and facilitators',
      'Entrepreneurs, social-sector workers and anyone who wants to design better solutions',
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
    audiences: ['college', 'professional', 'teacher', 'lifelong'],
    modules,
  };
}

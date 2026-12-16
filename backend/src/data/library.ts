// ============================================================================
// Course Library taxonomy — Categories -> Subjects (COURSE_LIBRARY_PLAN.md §1).
//
// One controlled structure replaces the free-text `category`, the `branch` and
// the `bucket` that grew side by side. Categories and subjects live in the
// store so an admin can rename, reorder, hide or add them; this file only holds
// the defaults that are installed once, and the placement of the courses that
// ship with the codebase.
//
// Installation is additive and idempotent (`ensureLibrary`): a default is added
// only when its id is missing, and a course is placed only when it has no
// `category_id` yet. Nothing an admin set is ever overwritten.
//
// Ids are stable and human (`ai`, `machine-learning`) because filters and
// links use them; `slug` is the public URL piece and may be edited.
// ============================================================================

import type { Course } from './db';

export const COURSE_TYPES = ['syllabus', 'skill', 'career', 'exam_prep', 'short'] as const;
export type CourseType = (typeof COURSE_TYPES)[number];
export const COURSE_TYPE_LABELS: Record<CourseType, string> = {
  syllabus: 'University syllabus',
  skill: 'Skill course',
  career: 'Career & placement',
  exam_prep: 'Exam prep',
  short: 'Short course',
};

export const AUDIENCES = ['school', 'college', 'professional', 'lifelong', 'teacher'] as const;
export type Audience = (typeof AUDIENCES)[number];
export const AUDIENCE_LABELS: Record<Audience, string> = {
  school: 'School students',
  college: 'College students',
  professional: 'Working professionals',
  lifelong: 'Lifelong learners (any age)',
  teacher: 'Teachers',
};

export interface LibraryCategory {
  id: string;
  slug: string;
  name: string;
  /** One line under the name on the Categories grid. */
  tagline: string;
  /** Markdown, shown on the category page. */
  description: string;
  /** lucide-react icon name; the frontend maps it and falls back to a book. */
  icon: string;
  /** Accent colour (hex) for tiles and the cover stripe. */
  accent: string;
  cover_url?: string;
  order: number;
  published: boolean;
  created_at: string;
  updated_at: string;
}

export interface LibrarySubject {
  id: string;
  slug: string;
  category_id: string;
  name: string;
  description: string;
  order: number;
  published: boolean;
  created_at: string;
  updated_at: string;
}

/** "Covers AKTU KCS-301, Units 1–5". Academic courses only; all parts optional but university. */
export interface UniversityMapping {
  university: string;
  semester?: number;
  code?: string;
  units?: string;
}

const T0 = '2026-12-01T00:00:00.000Z';

const cat = (
  id: string,
  order: number,
  name: string,
  tagline: string,
  icon: string,
  accent: string,
  description: string
): LibraryCategory => ({
  id,
  slug: id,
  name,
  tagline,
  description,
  icon,
  accent,
  order,
  published: true,
  created_at: T0,
  updated_at: T0,
});

export const DEFAULT_CATEGORIES: LibraryCategory[] = [
  cat('academic', 1, 'Academic', 'University subjects, mapped to your syllabus', 'GraduationCap', '#1B4A73',
    'Semester subjects taught properly: concepts first, then the exam questions that test them. Engineering, sciences and mathematics, mapped to university syllabi where we can.'),
  cat('ai', 2, 'Artificial Intelligence', 'From "what is AI" to building with it', 'BrainCircuit', '#4B2A80',
    'Understand AI, use it well, and build with it: literacy, machine learning, neural networks, generative AI and LLM applications.'),
  cat('programming', 3, 'Programming & Software', 'Write real code, build real things', 'Code2', '#11665A',
    'Programming languages, data structures and algorithms, web development and databases — hands-on, with practice in every lesson.'),
  cat('tools', 4, 'Tools & Technology', 'The tools every workplace expects', 'Wrench', '#3A4558',
    'Git, Linux, spreadsheets, CAD and the other tools that turn knowledge into work.'),
  cat('life-sciences', 5, 'Life Sciences & Biotech', 'Biology, genetics and the science of life', 'Dna', '#2F6B3A',
    'Biotechnology, genetics, bioinformatics and microbiology, explained clearly from first principles.'),
  cat('mind', 6, 'Mind & Behaviour', 'Psychology and how people think and learn', 'Brain', '#7A1F3A',
    'Psychology, cognitive science and the science of learning — how minds work, backed by research.'),
  cat('professional', 7, 'Professional Development', 'Skills for your career and workplace', 'Briefcase', '#1D5466',
    'Career and placement preparation, communication, design thinking, leadership and the skills that move a career forward.'),
  cat('everyday', 8, 'Everyday Learning', 'Gentle courses for everyone, at any age', 'Sun', '#7A3410',
    'Short, friendly courses for daily life — digital basics, staying safe with money online, and using AI at home. Written for anyone, at any age.'),
];

const sub = (id: string, category_id: string, order: number, name: string, description: string): LibrarySubject => ({
  id,
  slug: id,
  category_id,
  name,
  description,
  order,
  published: true,
  created_at: T0,
  updated_at: T0,
});

export const DEFAULT_SUBJECTS: LibrarySubject[] = [
  sub('computer-science', 'academic', 1, 'Computer Science', 'Core CS subjects: programming in C, operating systems, networks, databases, data structures and security.'),
  sub('electronics', 'academic', 2, 'Electronics & Communication', 'Digital electronics, signals and systems, and the ECE core.'),
  sub('electrical', 'academic', 3, 'Electrical Engineering', 'Circuits, machines and power — the electrical core.'),
  sub('mechanical', 'academic', 4, 'Mechanical Engineering', 'Thermodynamics, fluid mechanics and the mechanical core.'),
  sub('civil', 'academic', 5, 'Civil Engineering', 'Structures, materials and the civil core.'),
  sub('engineering-maths', 'academic', 6, 'Engineering Mathematics', 'The mathematics every engineering branch builds on.'),

  sub('ai-literacy', 'ai', 1, 'AI Literacy', 'What AI is, what it can and cannot do, and how to use it safely.'),
  sub('machine-learning', 'ai', 2, 'Machine Learning', 'Learning from data: the Python, maths and models behind ML.'),
  sub('neural-networks', 'ai', 3, 'Neural Networks & Deep Learning', 'How neural networks learn, and the deep learning built on them.'),
  sub('generative-ai', 'ai', 4, 'Generative AI', 'Models that create text, images and code — and how to use them well.'),
  sub('prompt-engineering', 'ai', 5, 'Prompt Engineering', 'Getting reliable, useful results from AI models.'),
  sub('llm-apps', 'ai', 6, 'Building with LLMs', 'Turning language models into real applications.'),

  sub('programming-languages', 'programming', 1, 'Programming Languages', 'Learn to code from zero: C, Python and more.'),
  sub('dsa', 'programming', 2, 'Data Structures & Algorithms', 'Problem solving for interviews and real systems.'),
  sub('web-development', 'programming', 3, 'Web Development', 'Build websites and web apps end to end.'),
  sub('databases', 'programming', 4, 'Databases & SQL', 'Store, query and design data properly.'),

  sub('version-control', 'tools', 1, 'Git & Version Control', 'Track, share and collaborate on code.'),
  sub('linux', 'tools', 2, 'Linux & the Shell', 'The command line every developer uses.'),
  sub('office-tools', 'tools', 3, 'Spreadsheets & Office Tools', 'Excel and the everyday tools of work.'),
  sub('cad', 'tools', 4, 'CAD & Design Tools', 'AutoCAD and engineering drawing software.'),

  sub('biotechnology', 'life-sciences', 1, 'Biotechnology', 'Using living systems to make products and solve problems.'),
  sub('genetics', 'life-sciences', 2, 'Genetics', 'Genes, inheritance and DNA.'),
  sub('bioinformatics', 'life-sciences', 3, 'Bioinformatics', 'Where biology meets computing and data.'),
  sub('microbiology', 'life-sciences', 4, 'Microbiology', 'The world of microorganisms.'),

  sub('psychology', 'mind', 1, 'Psychology', 'How people think, feel and behave.'),
  sub('cognitive-science', 'mind', 2, 'Cognitive Science', 'Memory, attention, perception and reasoning.'),
  sub('learning-science', 'mind', 3, 'Learning Science', 'How learning works — and how to learn better.'),

  sub('career-placement', 'professional', 1, 'Career & Placement', 'Get ready for campus placements and job interviews.'),
  sub('aptitude', 'professional', 2, 'Aptitude & Reasoning', 'Quantitative aptitude and logical reasoning.'),
  sub('resume-linkedin', 'professional', 3, 'Resume & LinkedIn', 'Present yourself well on paper and online.'),
  sub('communication', 'professional', 4, 'Communication', 'Speak, write and present with confidence.'),
  sub('design-thinking', 'professional', 5, 'Design Thinking', 'A human-centred way to understand problems and create solutions.'),
  sub('leadership', 'professional', 6, 'Leadership & Workplace Skills', 'Lead teams, manage work and grow at work.'),
  sub('learning-design', 'professional', 7, 'Teaching & Learning Design', 'Plan lessons, courses and training that people remember.'),

  sub('digital-basics', 'everyday', 1, 'Digital Basics', 'Phones, apps, email and the internet, step by step.'),
  sub('money-safety', 'everyday', 2, 'Safe Money Online', 'UPI, online banking and avoiding scams.'),
  sub('ai-daily-life', 'everyday', 3, 'AI in Daily Life', 'Using AI helpers at home, simply and safely.'),
];

/** Bump when DEFAULT_CATEGORIES/DEFAULT_SUBJECTS gain entries; missing ids are then added once. */
/** 2: adds the Teaching & Learning Design subject (2026-12-15). */
export const LIBRARY_SEED_VERSION = 2;

interface Placement {
  category: string;
  subject: string;
  type: CourseType;
  audiences: Audience[];
  secondary?: string[];
}

const P = (category: string, subject: string, type: CourseType, audiences: Audience[], secondary?: string[]): Placement => ({
  category,
  subject,
  type,
  audiences,
  secondary,
});

/** Where each course that ships with the codebase sits. Keyed by slug. */
export const SEED_COURSE_PLACEMENT: Record<string, Placement> = {
  'coding-foundations': P('programming', 'programming-languages', 'skill', ['school', 'college', 'lifelong']),
  'c-programming': P('academic', 'computer-science', 'syllabus', ['college'], ['programming-languages']),
  'python-programming': P('programming', 'programming-languages', 'skill', ['school', 'college', 'professional']),
  'advanced-data-structures': P('academic', 'computer-science', 'syllabus', ['college'], ['dsa']),
  'operating-systems': P('academic', 'computer-science', 'syllabus', ['college']),
  'computer-networks': P('academic', 'computer-science', 'syllabus', ['college']),
  dbms: P('academic', 'computer-science', 'syllabus', ['college'], ['databases']),
  'cryptography-network-security': P('academic', 'computer-science', 'exam_prep', ['college']),
  'digital-electronics': P('academic', 'electronics', 'syllabus', ['college']),
  'signals-systems': P('academic', 'electronics', 'syllabus', ['college']),
  'basic-electrical-engineering': P('academic', 'electrical', 'syllabus', ['college']),
  thermodynamics: P('academic', 'mechanical', 'syllabus', ['college']),
  'fluid-mechanics': P('academic', 'mechanical', 'syllabus', ['college'], ['civil']),
  'engineering-maths-one': P('academic', 'engineering-maths', 'syllabus', ['college']),

  'ai-first': P('ai', 'ai-literacy', 'skill', ['school', 'college', 'professional', 'lifelong']),
  'ai-literacy-everyone': P('ai', 'ai-literacy', 'skill', ['school', 'college', 'professional', 'lifelong', 'teacher'], ['ai-daily-life']),
  'python-for-ai': P('ai', 'machine-learning', 'skill', ['college', 'professional'], ['programming-languages']),
  'ml-fundamentals': P('ai', 'machine-learning', 'skill', ['college', 'professional']),
  'deep-learning-neural-networks': P('ai', 'neural-networks', 'skill', ['college', 'professional'], ['computer-science']),
  'generative-ai-students': P('ai', 'generative-ai', 'skill', ['school', 'college']),
  'genai-essentials': P('ai', 'generative-ai', 'skill', ['college', 'professional']),
  'prompt-engineering-masterclass': P('ai', 'prompt-engineering', 'skill', ['college', 'professional', 'lifelong']),
  'llm-app-development': P('ai', 'llm-apps', 'skill', ['college', 'professional']),

  'dsa-mastery': P('programming', 'dsa', 'career', ['college']),
  'web-dev-bootcamp': P('programming', 'web-development', 'skill', ['school', 'college', 'professional']),
  'sql-databases-mastery': P('programming', 'databases', 'skill', ['college', 'professional']),

  'git-github-mastery': P('tools', 'version-control', 'skill', ['college', 'professional']),
  'linux-shell-basics': P('tools', 'linux', 'skill', ['college', 'professional']),
  'excel-for-students': P('tools', 'office-tools', 'skill', ['school', 'college', 'professional', 'lifelong']),
  'autocad-fundamentals': P('tools', 'cad', 'skill', ['college'], ['mechanical', 'civil']),

  'resume-linkedin-building': P('professional', 'resume-linkedin', 'career', ['college', 'professional']),
  'aptitude-reasoning-mastery': P('professional', 'aptitude', 'career', ['college']),
  'design-thinking-agile': P('professional', 'design-thinking', 'skill', ['college', 'professional', 'teacher', 'lifelong'], ['leadership']),
  'instructional-design-lxd': P('professional', 'learning-design', 'skill', ['teacher', 'professional', 'college', 'lifelong'], ['design-thinking']),
};

/** Fallback for courses an admin created before the taxonomy: the old free-text category decides. */
const LEGACY_CATEGORY_PLACEMENT: Array<[RegExp, Placement]> = [
  [/artificial intelligence|\bai\b|data science|machine learning/i, P('ai', 'ai-literacy', 'skill', ['college'])],
  [/programming|software|web|database/i, P('programming', 'programming-languages', 'skill', ['college'])],
  [/electronic/i, P('academic', 'electronics', 'syllabus', ['college'])],
  [/electrical/i, P('academic', 'electrical', 'syllabus', ['college'])],
  [/mechanical/i, P('academic', 'mechanical', 'syllabus', ['college'])],
  [/civil/i, P('academic', 'civil', 'syllabus', ['college'])],
  [/math/i, P('academic', 'engineering-maths', 'syllabus', ['college'])],
  [/tool|cad|design/i, P('tools', 'office-tools', 'skill', ['college'])],
  [/career|placement|aptitude|resume/i, P('professional', 'career-placement', 'career', ['college'])],
  [/computer science/i, P('academic', 'computer-science', 'syllabus', ['college'])],
];

export function placementFor(course: Pick<Course, 'slug' | 'category'>): Placement {
  const seeded = SEED_COURSE_PLACEMENT[course.slug];
  if (seeded) return seeded;
  const legacy = LEGACY_CATEGORY_PLACEMENT.find(([re]) => re.test(String(course.category || '')));
  return legacy ? legacy[1] : P('academic', 'computer-science', 'skill', ['college']);
}

/**
 * Fields the admin owns once the library is installed. A seed content refresh
 * (`seed_version` bump in db.ts) must carry these over from the stored course,
 * the same way it keeps price and cover.
 */
export const LIBRARY_ADMIN_FIELDS = [
  'category_id',
  'subject_id',
  'secondary_subject_ids',
  'course_type',
  'audiences',
  'university_map',
  'author_ids',
  'reviewer_ids',
  'last_reviewed_at',
  'cover_focus',
  'trailer_url',
  'edition',
  'changelog',
  'publish_override_reason',
  'glossary',
  'showcase_rank',
  'free_preview_modules',
] as const;

/**
 * Install the taxonomy and place every course. Returns true when anything changed
 * (so the caller persists). Safe to call on every load.
 */
export function ensureLibrary(db: any): boolean {
  let changed = false;
  if (!Array.isArray(db.course_categories)) {
    db.course_categories = [];
    changed = true;
  }
  if (!Array.isArray(db.course_subjects)) {
    db.course_subjects = [];
    changed = true;
  }
  if ((Number(db.library_seed_version) || 0) < LIBRARY_SEED_VERSION) {
    const haveCat = new Set(db.course_categories.map((c: LibraryCategory) => c.id));
    for (const c of DEFAULT_CATEGORIES) if (!haveCat.has(c.id)) db.course_categories.push({ ...c });
    const haveSub = new Set(db.course_subjects.map((s: LibrarySubject) => s.id));
    for (const s of DEFAULT_SUBJECTS) if (!haveSub.has(s.id)) db.course_subjects.push({ ...s });
    // Instructors an admin added before authors had a verified/consent gate
    // were already being shown on course pages. Keep showing them (the admin
    // chose to publish them) and mark them so the author manager can ask for
    // real consent details. Runs once, with the first library install only.
    if ((Number(db.library_seed_version) || 0) < 1) {
      for (const i of Array.isArray(db.instructors) ? db.instructors : []) {
        if (!i || 'verified' in i) continue;
        i.verified = true;
        i.consent_at = i.created_at || T0;
        i.legacy_grandfathered = true;
      }
    }
    db.library_seed_version = LIBRARY_SEED_VERSION;
    changed = true;
  }
  for (const course of Array.isArray(db.courses) ? db.courses : []) {
    if (!course || typeof course !== 'object') continue;
    if (course.category_id && course.subject_id && course.course_type && Array.isArray(course.audiences)) continue;
    const p = placementFor(course);
    if (!course.category_id) course.category_id = p.category;
    if (!course.subject_id) course.subject_id = p.subject;
    if (!Array.isArray(course.secondary_subject_ids)) course.secondary_subject_ids = p.secondary ? [...p.secondary] : [];
    if (!course.course_type) course.course_type = p.type;
    if (!Array.isArray(course.audiences)) course.audiences = [...p.audiences];
    changed = true;
  }
  return changed;
}

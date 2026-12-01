// ============================================================================
// Course community + trust + author pipeline (COURSE_LIBRARY_PLAN.md §10.3,
// §10.6, §10.7). Mounted at /api/course-community.
//
//   POST /reports                          report a mistake in a course/lesson
//   GET  /lessons/:lessonId/questions      the lesson's Q&A (public read)
//   POST /lessons/:lessonId/questions      ask (enrolled learner, course author or admin)
//   POST /questions/:id/answers            answer (same people)
//   POST /questions/:id/report             report a question  (3 distinct reports hide it)
//   POST /answers/:id/report               report an answer
//   POST /answers/:id/pin                  the course's author pins/unpins an answer as lesson FAQ
//   POST /teach/apply                      apply to write a course (signed in)
//   GET  /teach/mine                       my applications and their stage
//
// Admin moderation and the pipeline board live in libraryAdmin.routes.ts.
// Nothing here is shown publicly until a person wrote it; nothing is invented.
// ============================================================================

import crypto from 'crypto';
import { Request, Response, Router } from 'express';
import { loadDb, saveDb, Course } from '../data/db';
import { optionalAuth, rateLimit, requireAuth } from '../middleware/auth';
import { getProgress } from '../lib/courses';
import { courseAuthorIds } from '../lib/library';

export const courseCommunityRouter = Router();

const str = (v: unknown, max = 400) => String(v ?? '').trim().slice(0, max);
const newId = (p: string) => `${p}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
export const HIDE_AFTER_REPORTS = 3;

export interface LessonAnswer {
  id: string;
  user_id: string;
  user_name: string;
  body: string;
  is_author: boolean;
  is_staff: boolean;
  pinned: boolean;
  hidden: boolean;
  reports: string[];
  created_at: string;
}

export interface LessonQuestion {
  id: string;
  course_id: string;
  lesson_id: string;
  user_id: string;
  user_name: string;
  body: string;
  hidden: boolean;
  reports: string[];
  answers: LessonAnswer[];
  created_at: string;
}

export interface ContentReport {
  id: string;
  course_id: string;
  lesson_id: string | null;
  user_id: string | null;
  kind: 'mistake' | 'unclear' | 'broken' | 'other';
  message: string;
  status: 'open' | 'fixed' | 'dismissed';
  resolution_note: string | null;
  created_at: string;
  resolved_at: string | null;
}

export const PIPELINE_STAGES = ['applied', 'sample_review', 'approved', 'contract', 'writing', 'in_review', 'published', 'rejected'] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];

export interface PipelineItem {
  id: string;
  type: 'application' | 'planned_course';
  stage: PipelineStage;
  /** Course or proposal title. */
  title: string;
  applicant_user_id: string | null;
  applicant_name: string;
  applicant_email: string;
  category_id: string | null;
  subject_area: string;
  credentials: string;
  proposal: string;
  sample_url: string;
  sample_text: string;
  languages: string;
  links: string;
  /** The Author record once one is created for this person. */
  author_id: string | null;
  /** The course once it exists. */
  course_id: string | null;
  due_date: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

const questions = (db: any): LessonQuestion[] => (Array.isArray(db.lesson_questions) ? db.lesson_questions : (db.lesson_questions = []));
const reports = (db: any): ContentReport[] => (Array.isArray(db.content_reports) ? db.content_reports : (db.content_reports = []));
const pipeline = (db: any): PipelineItem[] => (Array.isArray(db.author_pipeline) ? db.author_pipeline : (db.author_pipeline = []));

function findLesson(db: any, lessonId: string): { course: Course; lessonId: string } | null {
  for (const c of (db.courses || []) as Course[]) {
    if (!c.published) continue;
    for (const m of c.modules || []) {
      if ((m.lessons || []).some((l) => l.id === lessonId)) return { course: c, lessonId };
    }
  }
  return null;
}

/** Is this user one of the course's authors (an Author record linked to their account)? */
export function isCourseAuthor(db: any, userId: string, course: Course): boolean {
  const ids = new Set(courseAuthorIds(course));
  return ((db.instructors || []) as any[]).some((a) => a && ids.has(a.id) && a.user_id === userId);
}

function canPost(db: any, user: any, course: Course): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (isCourseAuthor(db, user.id, course)) return true;
  return !!getProgress(db, user.id, course.id);
}

const displayName = (user: any) => str(user?.name || user?.full_name || 'Learner', 60) || 'Learner';

/** A question as the public sees it: hidden items dropped, report lists never sent. */
function publicQuestion(q: LessonQuestion, viewerId: string | null) {
  return {
    id: q.id,
    user_name: q.user_name,
    body: q.body,
    created_at: q.created_at,
    mine: !!viewerId && q.user_id === viewerId,
    reported_by_me: !!viewerId && q.reports.includes(viewerId),
    answers: q.answers
      .filter((a) => !a.hidden)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || Number(b.is_author) - Number(a.is_author) || a.created_at.localeCompare(b.created_at))
      .map((a) => ({
        id: a.id,
        user_name: a.user_name,
        body: a.body,
        is_author: a.is_author,
        is_staff: a.is_staff,
        pinned: a.pinned,
        created_at: a.created_at,
        mine: !!viewerId && a.user_id === viewerId,
        reported_by_me: !!viewerId && a.reports.includes(viewerId),
      })),
  };
}

// ---------------------------------------------------------------------------
// Report a mistake
// ---------------------------------------------------------------------------

courseCommunityRouter.post('/reports', optionalAuth, rateLimit(10), (req: Request, res: Response) => {
  const db = loadDb();
  const b = req.body || {};
  const course = ((db.courses || []) as Course[]).find((c) => c.published && c.slug === str(b.course_slug, 120));
  if (!course) return res.status(404).json({ error: 'Course not found' });
  const lessonId = str(b.lesson_id, 120) || null;
  if (lessonId && !(course.modules || []).some((m) => (m.lessons || []).some((l) => l.id === lessonId))) {
    return res.status(400).json({ error: 'That lesson is not in this course' });
  }
  const kind = (['mistake', 'unclear', 'broken', 'other'] as const).includes(b.kind) ? b.kind : 'mistake';
  const message = str(b.message, 2000);
  if (message.length < 8) return res.status(400).json({ error: 'Tell us what is wrong (a sentence is enough).' });
  const row: ContentReport = {
    id: newId('rep'),
    course_id: course.id,
    lesson_id: lessonId,
    user_id: req.user?.id || null,
    kind,
    message,
    status: 'open',
    resolution_note: null,
    created_at: new Date().toISOString(),
    resolved_at: null,
  };
  reports(db).push(row);
  saveDb(db);
  res.status(201).json({ status: 'success', report_id: row.id });
});

// ---------------------------------------------------------------------------
// Lesson Q&A
// ---------------------------------------------------------------------------

courseCommunityRouter.get('/lessons/:lessonId/questions', optionalAuth, (req: Request, res: Response) => {
  const db = loadDb();
  const found = findLesson(db, String(req.params.lessonId));
  if (!found) return res.status(404).json({ error: 'Lesson not found' });
  const viewer = req.user?.id || null;
  const rows = questions(db)
    .filter((q) => q.lesson_id === found.lessonId && !q.hidden)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const pinned = rows.flatMap((q) =>
    q.answers.filter((a) => a.pinned && !a.hidden).map((a) => ({ question: q.body, answer: a.body, by: a.user_name, is_author: a.is_author }))
  );
  res.json({
    status: 'success',
    can_post: canPost(db, req.user, found.course),
    is_author: !!viewer && isCourseAuthor(db, viewer, found.course),
    pinned,
    questions: rows.map((q) => publicQuestion(q, viewer)),
  });
});

courseCommunityRouter.post('/lessons/:lessonId/questions', requireAuth, rateLimit(6), (req: Request, res: Response) => {
  const db = loadDb();
  const found = findLesson(db, String(req.params.lessonId));
  if (!found) return res.status(404).json({ error: 'Lesson not found' });
  if (!canPost(db, req.user, found.course)) return res.status(403).json({ error: 'Enrol in the course to ask a question.' });
  const body = str(req.body?.body, 2000);
  if (body.length < 10) return res.status(400).json({ error: 'Write your question in a full sentence.' });
  const q: LessonQuestion = {
    id: newId('lq'),
    course_id: found.course.id,
    lesson_id: found.lessonId,
    user_id: req.user!.id,
    user_name: displayName(req.user),
    body,
    hidden: false,
    reports: [],
    answers: [],
    created_at: new Date().toISOString(),
  };
  questions(db).push(q);
  saveDb(db);
  res.status(201).json({ status: 'success', question: publicQuestion(q, req.user!.id) });
});

courseCommunityRouter.post('/questions/:id/answers', requireAuth, rateLimit(10), (req: Request, res: Response) => {
  const db = loadDb();
  const q = questions(db).find((x) => x.id === req.params.id && !x.hidden);
  if (!q) return res.status(404).json({ error: 'Question not found' });
  const course = ((db.courses || []) as Course[]).find((c) => c.id === q.course_id);
  if (!course || !canPost(db, req.user, course)) return res.status(403).json({ error: 'Enrol in the course to answer.' });
  const body = str(req.body?.body, 4000);
  if (body.length < 4) return res.status(400).json({ error: 'Write an answer first.' });
  const a: LessonAnswer = {
    id: newId('la'),
    user_id: req.user!.id,
    user_name: displayName(req.user),
    body,
    is_author: isCourseAuthor(db, req.user!.id, course),
    is_staff: req.user!.role === 'admin',
    pinned: false,
    hidden: false,
    reports: [],
    created_at: new Date().toISOString(),
  };
  q.answers.push(a);
  saveDb(db);
  res.status(201).json({ status: 'success', question: publicQuestion(q, req.user!.id) });
});

function reportItem(item: { reports: string[]; hidden: boolean }, userId: string) {
  if (!item.reports.includes(userId)) item.reports.push(userId);
  if (item.reports.length >= HIDE_AFTER_REPORTS) item.hidden = true;
}

courseCommunityRouter.post('/questions/:id/report', requireAuth, rateLimit(20), (req: Request, res: Response) => {
  const db = loadDb();
  const q = questions(db).find((x) => x.id === req.params.id);
  if (!q) return res.status(404).json({ error: 'Question not found' });
  reportItem(q, req.user!.id);
  saveDb(db);
  res.json({ status: 'success' });
});

courseCommunityRouter.post('/answers/:id/report', requireAuth, rateLimit(20), (req: Request, res: Response) => {
  const db = loadDb();
  for (const q of questions(db)) {
    const a = q.answers.find((x) => x.id === req.params.id);
    if (!a) continue;
    reportItem(a, req.user!.id);
    saveDb(db);
    return res.json({ status: 'success' });
  }
  res.status(404).json({ error: 'Answer not found' });
});

courseCommunityRouter.post('/answers/:id/pin', requireAuth, (req: Request, res: Response) => {
  const db = loadDb();
  for (const q of questions(db)) {
    const a = q.answers.find((x) => x.id === req.params.id);
    if (!a) continue;
    const course = ((db.courses || []) as Course[]).find((c) => c.id === q.course_id);
    const allowed = req.user!.role === 'admin' || (!!course && isCourseAuthor(db, req.user!.id, course));
    if (!allowed) return res.status(403).json({ error: "Only the course's author can pin answers." });
    a.pinned = !a.pinned;
    saveDb(db);
    return res.json({ status: 'success', pinned: a.pinned, question: publicQuestion(q, req.user!.id) });
  }
  res.status(404).json({ error: 'Answer not found' });
});

// ---------------------------------------------------------------------------
// Teach on TiEEdu — applications
// ---------------------------------------------------------------------------

courseCommunityRouter.post('/teach/apply', requireAuth, rateLimit(4), (req: Request, res: Response) => {
  const db = loadDb();
  const b = req.body || {};
  const open = pipeline(db).find(
    (p) => p.type === 'application' && p.applicant_user_id === req.user!.id && !['published', 'rejected'].includes(p.stage)
  );
  if (open) return res.status(409).json({ error: 'You already have an application in progress.', application_id: open.id });
  const title = str(b.title, 160);
  const subject = str(b.subject_area, 160);
  const proposal = str(b.proposal, 4000);
  const credentials = str(b.credentials, 2000);
  if (title.length < 4 || subject.length < 2) return res.status(400).json({ error: 'Add a course title and the subject you would teach.' });
  if (proposal.length < 80) return res.status(400).json({ error: 'Describe the course in a few sentences (80+ characters).' });
  if (credentials.length < 20) return res.status(400).json({ error: 'Tell us about your experience or qualifications.' });
  const sampleUrl = str(b.sample_url, 400);
  const sampleText = str(b.sample_text, 8000);
  if (!sampleUrl && sampleText.length < 200) {
    return res.status(400).json({ error: 'Share a sample lesson: a link, or paste at least 200 characters.' });
  }
  const categories = new Set(((db.course_categories || []) as any[]).map((c) => c.id));
  const now = new Date().toISOString();
  const item: PipelineItem = {
    id: newId('app'),
    type: 'application',
    stage: 'applied',
    title,
    applicant_user_id: req.user!.id,
    applicant_name: str(b.name, 120) || displayName(req.user),
    applicant_email: str(req.user!.email, 200),
    category_id: categories.has(str(b.category_id, 60)) ? str(b.category_id, 60) : null,
    subject_area: subject,
    credentials,
    proposal,
    sample_url: /^https?:\/\//i.test(sampleUrl) ? sampleUrl : '',
    sample_text: sampleText,
    languages: str(b.languages, 200),
    links: str(b.links, 600),
    author_id: null,
    course_id: null,
    due_date: null,
    notes: '',
    created_at: now,
    updated_at: now,
  };
  pipeline(db).push(item);
  saveDb(db);
  res.status(201).json({ status: 'success', application_id: item.id, stage: item.stage });
});

courseCommunityRouter.get('/teach/mine', requireAuth, (req: Request, res: Response) => {
  const db = loadDb();
  const mine = pipeline(db)
    .filter((p) => p.type === 'application' && p.applicant_user_id === req.user!.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((p) => ({ id: p.id, title: p.title, stage: p.stage, created_at: p.created_at, updated_at: p.updated_at }));
  res.json({ status: 'success', applications: mine });
});

// ---------------------------------------------------------------------------
// Public library settings: gifting switch and approximate prices abroad
// ---------------------------------------------------------------------------

courseCommunityRouter.get('/settings', (_req: Request, res: Response) => {
  const db = loadDb();
  const fx = db.settings?.library_fx;
  res.json({
    status: 'success',
    gifts_enabled: db.settings?.gifts_enabled === true,
    // Admin-entered rates (1 INR = rate units), shown only as "approx." — never charged.
    fx: fx && typeof fx === 'object' && fx.rates && Object.keys(fx.rates).length ? fx : null,
  });
});

// ---------------------------------------------------------------------------
// Course gifts (COURSE_LIBRARY_PLAN.md §10.5)
// ---------------------------------------------------------------------------

const gifts = (db: any): any[] => (Array.isArray(db.course_gifts) ? db.course_gifts : []);

function giftView(db: any, g: any) {
  return {
    code: g.code,
    from_name: g.from_name,
    recipient_name: g.recipient_name,
    message: g.message,
    status: g.status,
    created_at: g.created_at,
    redeemed_at: g.redeemed_at,
    courses: (g.course_ids as string[])
      .map((id) => ((db.courses || []) as Course[]).find((c) => c.id === id))
      .filter((c): c is Course => !!c)
      .map((c) => ({ slug: c.slug, title: c.title, subtitle: c.subtitle })),
  };
}

courseCommunityRouter.get('/gifts/mine', requireAuth, (req: Request, res: Response) => {
  const db = loadDb();
  const rows = gifts(db)
    .filter((g) => g.buyer_user_id === req.user!.id)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    .map((g) => ({ ...giftView(db, g), recipient_email: g.recipient_email }));
  res.json({ status: 'success', gifts: rows });
});

courseCommunityRouter.get('/gifts/:code', rateLimit(30), (req: Request, res: Response) => {
  const db = loadDb();
  const g = gifts(db).find((x) => x.code === String(req.params.code).trim().toUpperCase());
  if (!g) return res.status(404).json({ error: 'That gift code was not found.' });
  res.json({ status: 'success', gift: giftView(db, g) });
});

courseCommunityRouter.post('/gifts/:code/redeem', requireAuth, rateLimit(10), (req: Request, res: Response) => {
  const db = loadDb();
  const g = gifts(db).find((x) => x.code === String(req.params.code).trim().toUpperCase());
  if (!g) return res.status(404).json({ error: 'That gift code was not found.' });
  if (g.status === 'redeemed') {
    return res.status(409).json({ error: g.redeemed_by === req.user!.id ? 'You already opened this gift.' : 'This gift has already been opened.' });
  }
  // The recipient owns the courses through an ordinary paid order of ₹0 in
  // their own name, so every existing access check keeps working unchanged.
  const now = new Date().toISOString();
  const order = {
    id: `order_gift_${Date.now()}`,
    entity: 'order',
    amount_paisa: 0,
    base_amount_paisa: 0,
    discount_paisa: 0,
    currency: 'INR',
    status: 'paid',
    user_id: req.user!.id,
    coupon_code: null,
    items: (g.course_ids as string[]).map((id) => {
      const c = ((db.courses || []) as Course[]).find((x) => x.id === id);
      return { kind: 'course', id, course_id: id, slug: c?.slug || '', title: c?.title || '', price: 0 };
    }),
    gift_redemption_of: g.id,
    created_at: now,
    paid_at: now,
  };
  if (!Array.isArray(db.orders)) db.orders = [];
  db.orders.push(order);
  g.status = 'redeemed';
  g.redeemed_by = req.user!.id;
  g.redeemed_at = now;
  saveDb(db);
  res.json({ status: 'success', gift: giftView(db, g) });
});

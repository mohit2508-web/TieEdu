// ============================================================================
// Course Library admin API (COURSE_LIBRARY_PLAN.md §1.3, §2.3, §7, §8).
// Mounted at /api/course-admin/library, behind requireAdmin.
//
//   GET    /tree                         every category + subject (incl. empty/hidden) with counts
//   POST   /categories                   create        PUT /categories/:id   DELETE /categories/:id
//   POST   /subjects                     create        PUT /subjects/:id     DELETE /subjects/:id
//   PUT    /authors/:id                  author profile fields (verified, consent, links…)
//   GET    /courses/:id                  a course's library settings + quality
//   PUT    /courses/:id                  placement, authors, reviewers, mapping, edition, trailer, focus
//   POST   /courses/:id/reviewed         stamp "content reviewed today" (the honest Updated date)
//   POST   /courses/:id/changelog        add a corrections-log line     DELETE /courses/:id/changelog/:i
//   PUT    /lessons/:lessonId/summary    the lesson's "In simple words"
//   GET    /quality                      every course's quality score, worst first
//   GET    /analytics                    coverage map, per category/subject/author/course numbers,
//                                        drop-off lessons, searches with no result
// ============================================================================

import { Request, Response, Router } from 'express';
import { loadDb, saveDb, Course } from '../data/db';
import { requireAdmin } from '../middleware/auth';
import { appendAudit } from '../store/audit';
import { AUDIENCES, COURSE_TYPES, type LibraryCategory, type LibrarySubject } from '../data/library';
import {
  authorSlug,
  courseAuthorIds,
  courseCategoryIds,
  courseSubjectIds,
  isPublicAuthor,
  libraryLookup,
  libraryTree,
} from '../lib/library';
import { courseQualityFor, QUALITY_PUBLISH_MIN } from '../lib/courseQuality';
import { courseStats } from '../lib/courses';
import fs from 'fs';
import path from 'path';
import { AUTHOR_PHOTO_DIR, AUTHOR_PHOTO_MIN, authorPhotoUpload, authorPhotoUrlFor, ownAuthorPhotoName } from '../lib/authorPhotos';
import { imageSizeOfFile } from '../lib/imageSize';
import type { LibraryCredential } from './credentials.routes';
import { PIPELINE_STAGES, type ContentReport, type LessonQuestion, type PipelineItem } from './courseCommunity.routes';

export const libraryAdminRouter = Router();
libraryAdminRouter.use(requireAdmin);

const str = (v: unknown, max = 400) => String(v ?? '').trim().slice(0, max);
const slugify = (v: unknown) =>
  String(v ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
const isHex = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v);
const isHttpUrl = (v: string) => /^https?:\/\/[^\s]+$/i.test(v);
const focus = (v: any): { x: number; y: number } | null => {
  if (!v || typeof v !== 'object') return null;
  const x = Number(v.x);
  const y = Number(v.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x: Math.max(0, Math.min(100, Math.round(x))), y: Math.max(0, Math.min(100, Math.round(y))) };
};

const categories = (db: any): LibraryCategory[] => (Array.isArray(db.course_categories) ? db.course_categories : (db.course_categories = []));
const subjects = (db: any): LibrarySubject[] => (Array.isArray(db.course_subjects) ? db.course_subjects : (db.course_subjects = []));
const findCourse = (db: any, id: string): Course | undefined => ((db.courses || []) as Course[]).find((c) => c.id === id);

// ---------------------------------------------------------------------------
// Taxonomy
// ---------------------------------------------------------------------------

libraryAdminRouter.get('/tree', (_req: Request, res: Response) => {
  const db = loadDb();
  const lib = libraryLookup(db);
  const all = (db.courses || []) as Course[];
  const published = all.filter((c) => c.published);
  const tree = libraryTree(lib, published, true).map((c) => {
    const cat = lib.catById.get(c.id)!;
    return {
      ...c,
      published: cat.published,
      order: cat.order,
      all_course_count: all.filter((x) => courseCategoryIds(x, lib).includes(c.id)).length,
      subjects: c.subjects.map((s) => {
        const sub = lib.subById.get(s.id)!;
        return {
          ...s,
          published: sub.published,
          order: sub.order,
          all_course_count: all.filter((x) => courseSubjectIds(x).includes(s.id)).length,
        };
      }),
    };
  });
  res.json({ status: 'success', categories: tree, course_types: COURSE_TYPES, audiences: AUDIENCES });
});

libraryAdminRouter.post('/categories', async (req: Request, res: Response) => {
  const db = loadDb();
  const b = req.body || {};
  const name = str(b.name, 80);
  if (name.length < 2) return res.status(400).json({ error: 'Category name is required' });
  const id = slugify(b.slug || name);
  if (!id) return res.status(400).json({ error: 'Category slug is required' });
  if (categories(db).some((c) => c.id === id || c.slug === id)) return res.status(409).json({ error: 'A category with that slug exists' });
  const now = new Date().toISOString();
  const row: LibraryCategory = {
    id,
    slug: id,
    name,
    tagline: str(b.tagline, 160),
    description: str(b.description, 4000),
    icon: str(b.icon, 40) || 'BookOpen',
    accent: isHex(str(b.accent)) ? str(b.accent) : '#1B4A73',
    cover_url: str(b.cover_url, 500) || undefined,
    order: Number.isFinite(Number(b.order)) ? Number(b.order) : categories(db).length + 1,
    published: b.published !== false,
    created_at: now,
    updated_at: now,
  };
  categories(db).push(row);
  await appendAudit(db, { actor: req.user?.email, action: 'library.category.create', detail: `Created category "${name}"` });
  saveDb(db);
  res.status(201).json({ status: 'success', category: row });
});

libraryAdminRouter.put('/categories/:id', async (req: Request, res: Response) => {
  const db = loadDb();
  const row = categories(db).find((c) => c.id === req.params.id);
  if (!row) return res.status(404).json({ error: 'Category not found' });
  const b = req.body || {};
  if (b.name !== undefined) {
    const n = str(b.name, 80);
    if (n.length < 2) return res.status(400).json({ error: 'Category name is required' });
    row.name = n;
  }
  if (b.slug !== undefined) {
    const s = slugify(b.slug);
    if (!s) return res.status(400).json({ error: 'Slug cannot be empty' });
    if (categories(db).some((c) => c.id !== row.id && c.slug === s)) return res.status(409).json({ error: 'Slug in use' });
    row.slug = s;
  }
  if (b.tagline !== undefined) row.tagline = str(b.tagline, 160);
  if (b.description !== undefined) row.description = str(b.description, 4000);
  if (b.icon !== undefined) row.icon = str(b.icon, 40) || 'BookOpen';
  if (b.accent !== undefined && isHex(str(b.accent))) row.accent = str(b.accent);
  if (b.cover_url !== undefined) row.cover_url = str(b.cover_url, 500) || undefined;
  if (b.order !== undefined && Number.isFinite(Number(b.order))) row.order = Number(b.order);
  if (b.published !== undefined) row.published = !!b.published;
  row.updated_at = new Date().toISOString();
  await appendAudit(db, { actor: req.user?.email, action: 'library.category.update', detail: `Updated category "${row.name}"` });
  saveDb(db);
  res.json({ status: 'success', category: row });
});

libraryAdminRouter.delete('/categories/:id', async (req: Request, res: Response) => {
  const db = loadDb();
  const row = categories(db).find((c) => c.id === req.params.id);
  if (!row) return res.status(404).json({ error: 'Category not found' });
  const used = ((db.courses || []) as Course[]).filter((c) => c.category_id === row.id).length;
  const subs = subjects(db).filter((s) => s.category_id === row.id).length;
  if (used || subs) {
    return res.status(409).json({ error: `Move its ${used} course(s) and ${subs} subject(s) first, or hide it instead.` });
  }
  db.course_categories = categories(db).filter((c) => c.id !== row.id);
  await appendAudit(db, { actor: req.user?.email, action: 'library.category.delete', detail: `Deleted category "${row.name}"` });
  saveDb(db);
  res.json({ status: 'success' });
});

libraryAdminRouter.post('/subjects', async (req: Request, res: Response) => {
  const db = loadDb();
  const b = req.body || {};
  const name = str(b.name, 80);
  if (name.length < 2) return res.status(400).json({ error: 'Subject name is required' });
  const category_id = str(b.category_id, 60);
  if (!categories(db).some((c) => c.id === category_id)) return res.status(400).json({ error: 'Choose a category' });
  const id = slugify(b.slug || name);
  if (!id) return res.status(400).json({ error: 'Subject slug is required' });
  if (subjects(db).some((s) => s.id === id || s.slug === id)) return res.status(409).json({ error: 'A subject with that slug exists' });
  const now = new Date().toISOString();
  const row: LibrarySubject = {
    id,
    slug: id,
    category_id,
    name,
    description: str(b.description, 2000),
    order: Number.isFinite(Number(b.order)) ? Number(b.order) : subjects(db).filter((s) => s.category_id === category_id).length + 1,
    published: b.published !== false,
    created_at: now,
    updated_at: now,
  };
  subjects(db).push(row);
  await appendAudit(db, { actor: req.user?.email, action: 'library.subject.create', detail: `Created subject "${name}"` });
  saveDb(db);
  res.status(201).json({ status: 'success', subject: row });
});

libraryAdminRouter.put('/subjects/:id', async (req: Request, res: Response) => {
  const db = loadDb();
  const row = subjects(db).find((s) => s.id === req.params.id);
  if (!row) return res.status(404).json({ error: 'Subject not found' });
  const b = req.body || {};
  if (b.name !== undefined) {
    const n = str(b.name, 80);
    if (n.length < 2) return res.status(400).json({ error: 'Subject name is required' });
    row.name = n;
  }
  if (b.slug !== undefined) {
    const s = slugify(b.slug);
    if (!s) return res.status(400).json({ error: 'Slug cannot be empty' });
    if (subjects(db).some((x) => x.id !== row.id && x.slug === s)) return res.status(409).json({ error: 'Slug in use' });
    row.slug = s;
  }
  if (b.category_id !== undefined) {
    const c = str(b.category_id, 60);
    if (!categories(db).some((x) => x.id === c)) return res.status(400).json({ error: 'Unknown category' });
    row.category_id = c;
  }
  if (b.description !== undefined) row.description = str(b.description, 2000);
  if (b.order !== undefined && Number.isFinite(Number(b.order))) row.order = Number(b.order);
  if (b.published !== undefined) row.published = !!b.published;
  row.updated_at = new Date().toISOString();
  await appendAudit(db, { actor: req.user?.email, action: 'library.subject.update', detail: `Updated subject "${row.name}"` });
  saveDb(db);
  res.json({ status: 'success', subject: row });
});

libraryAdminRouter.delete('/subjects/:id', async (req: Request, res: Response) => {
  const db = loadDb();
  const row = subjects(db).find((s) => s.id === req.params.id);
  if (!row) return res.status(404).json({ error: 'Subject not found' });
  const used = ((db.courses || []) as Course[]).filter((c) => courseSubjectIds(c).includes(row.id)).length;
  if (used) return res.status(409).json({ error: `Move its ${used} course(s) first, or hide it instead.` });
  db.course_subjects = subjects(db).filter((s) => s.id !== row.id);
  await appendAudit(db, { actor: req.user?.email, action: 'library.subject.delete', detail: `Deleted subject "${row.name}"` });
  saveDb(db);
  res.json({ status: 'success' });
});

// ---------------------------------------------------------------------------
// Authors
// ---------------------------------------------------------------------------

libraryAdminRouter.get('/authors', (_req: Request, res: Response) => {
  const db = loadDb();
  const all = (db.courses || []) as Course[];
  const rows = ((db.instructors || []) as any[]).map((a) => ({
    ...a,
    slug: authorSlug(a),
    public: isPublicAuthor(a),
    user_email: a.user_id ? String(((db.users || []) as any[]).find((u) => u?.id === a.user_id)?.email || '') : '',
    course_ids: all.filter((c) => courseAuthorIds(c).includes(a.id)).map((c) => c.id),
    reviewed_course_ids: all.filter((c) => (c.reviewer_ids || []).includes(a.id)).map((c) => c.id),
  }));
  res.json({ status: 'success', authors: rows });
});

libraryAdminRouter.put('/authors/:id', async (req: Request, res: Response) => {
  const db = loadDb();
  const a = ((db.instructors || []) as any[]).find((i) => i.id === req.params.id);
  if (!a) return res.status(404).json({ error: 'Author not found' });
  const b = req.body || {};
  if (b.slug !== undefined) {
    const s = slugify(b.slug);
    if (s && ((db.instructors || []) as any[]).some((x) => x.id !== a.id && authorSlug(x) === s)) {
      return res.status(409).json({ error: 'Another author uses that slug' });
    }
    a.slug = s || undefined;
  }
  if (b.short_bio !== undefined) a.short_bio = str(b.short_bio, 240);
  if (b.credentials !== undefined) a.credentials = (Array.isArray(b.credentials) ? b.credentials : []).map((x: any) => str(x, 160)).filter(Boolean).slice(0, 12);
  if (b.languages !== undefined) a.languages = (Array.isArray(b.languages) ? b.languages : []).map((x: any) => str(x, 40)).filter(Boolean).slice(0, 10);
  if (b.expertise_subject_ids !== undefined) {
    const known = new Set(subjects(db).map((s) => s.id));
    a.expertise_subject_ids = (Array.isArray(b.expertise_subject_ids) ? b.expertise_subject_ids : []).map((x: any) => str(x, 60)).filter((x: string) => known.has(x));
  }
  if (b.links !== undefined) {
    const l = b.links || {};
    const out: Record<string, string> = {};
    for (const k of ['linkedin', 'website', 'youtube', 'scholar']) {
      const v = str(l[k], 300);
      if (v && isHttpUrl(v)) out[k] = v;
    }
    a.links = out;
  }
  if (b.intro_video_url !== undefined) {
    const v = str(b.intro_video_url, 300);
    a.intro_video_url = v && isHttpUrl(v) ? v : null;
  }
  if (b.photo_focus !== undefined) a.photo_focus = focus(b.photo_focus);
  if (b.user_email !== undefined) {
    // Links the author to their sign-in account, so their Q&A answers carry
    // the "Author" mark and they can pin answers. Empty unlinks.
    const email = str(b.user_email, 200).toLowerCase();
    if (!email) a.user_id = null;
    else {
      const u = ((db.users || []) as any[]).find((x) => String(x?.email || '').toLowerCase() === email);
      if (!u) return res.status(400).json({ error: 'No account with that email' });
      a.user_id = u.id;
    }
  }
  if (b.hidden !== undefined) a.hidden = !!b.hidden;
  if (b.consent_at !== undefined) {
    // Consent is a fact with a date; the admin records when it was given.
    const d = str(b.consent_at, 40);
    a.consent_at = d && !Number.isNaN(Date.parse(d)) ? new Date(d).toISOString() : null;
  }
  if (b.verified !== undefined) {
    const v = !!b.verified;
    if (v && !a.consent_at) return res.status(400).json({ error: 'Record the consent date before verifying an author.' });
    a.verified = v;
    if (v) delete a.legacy_grandfathered;
  }
  await appendAudit(db, { actor: req.user?.email, action: 'library.author.update', detail: `Updated author profile "${a.name}"` });
  saveDb(db);
  res.json({ status: 'success', author: { ...a, slug: authorSlug(a), public: isPublicAuthor(a) } });
});

// ---------------------------------------------------------------------------
// A course's library settings
// ---------------------------------------------------------------------------

function courseLibrarySettings(db: any, course: Course) {
  const lib = libraryLookup(db);
  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    category_id: course.category_id || null,
    subject_id: course.subject_id || null,
    secondary_subject_ids: course.secondary_subject_ids || [],
    course_type: course.course_type || null,
    audiences: course.audiences || [],
    university_map: course.university_map || [],
    author_ids: courseAuthorIds(course),
    reviewer_ids: course.reviewer_ids || [],
    last_reviewed_at: course.last_reviewed_at || null,
    cover_focus: course.cover_focus || null,
    trailer_url: course.trailer_url || null,
    showcase_rank: Number(course.showcase_rank) > 0 ? Number(course.showcase_rank) : null,
    free_preview_modules: Math.max(0, Math.floor(Number(course.free_preview_modules) || 0)),
    edition: course.edition || null,
    changelog: course.changelog || [],
    glossary: course.glossary || [],
    publish_override_reason: course.publish_override_reason || null,
    quality: courseQualityFor(course, lib),
    quality_min: QUALITY_PUBLISH_MIN,
  };
}

libraryAdminRouter.get('/courses/:id', (req: Request, res: Response) => {
  const db = loadDb();
  const course = findCourse(db, req.params.id);
  if (!course) return res.status(404).json({ error: 'Course not found' });
  res.json({ status: 'success', settings: courseLibrarySettings(db, course) });
});

libraryAdminRouter.put('/courses/:id', async (req: Request, res: Response) => {
  const db = loadDb();
  const course = findCourse(db, req.params.id);
  if (!course) return res.status(404).json({ error: 'Course not found' });
  const b = req.body || {};
  const catIds = new Set(categories(db).map((c) => c.id));
  const subById = new Map(subjects(db).map((s) => [s.id, s]));
  const authorIds = new Set(((db.instructors || []) as any[]).map((a) => a.id));

  if (b.category_id !== undefined) {
    const c = str(b.category_id, 60);
    if (!catIds.has(c)) return res.status(400).json({ error: 'Unknown category' });
    course.category_id = c;
  }
  if (b.subject_id !== undefined) {
    const s = subById.get(str(b.subject_id, 60));
    if (!s) return res.status(400).json({ error: 'Unknown subject' });
    if (s.category_id !== course.category_id) return res.status(400).json({ error: 'That subject belongs to another category' });
    course.subject_id = s.id;
  }
  if (b.secondary_subject_ids !== undefined) {
    const list = (Array.isArray(b.secondary_subject_ids) ? b.secondary_subject_ids : [])
      .map((x: any) => str(x, 60))
      .filter((x: string) => subById.has(x) && x !== course.subject_id);
    course.secondary_subject_ids = Array.from(new Set<string>(list)).slice(0, 3);
  }
  if (b.course_type !== undefined) {
    if (!(COURSE_TYPES as readonly string[]).includes(b.course_type)) return res.status(400).json({ error: 'Unknown course kind' });
    course.course_type = b.course_type;
  }
  if (b.audiences !== undefined) {
    course.audiences = (Array.isArray(b.audiences) ? b.audiences : []).filter((a: any) => (AUDIENCES as readonly string[]).includes(a));
  }
  if (b.university_map !== undefined) {
    course.university_map = (Array.isArray(b.university_map) ? b.university_map : [])
      .map((m: any) => ({
        university: str(m?.university, 80),
        ...(Number(m?.semester) >= 1 && Number(m?.semester) <= 12 ? { semester: Math.round(Number(m.semester)) } : {}),
        ...(str(m?.code, 40) ? { code: str(m.code, 40) } : {}),
        ...(str(m?.units, 80) ? { units: str(m.units, 80) } : {}),
      }))
      .filter((m: any) => m.university)
      .slice(0, 12);
  }
  if (b.author_ids !== undefined) {
    const list = (Array.isArray(b.author_ids) ? b.author_ids : []).map((x: any) => str(x, 80)).filter((x: string) => authorIds.has(x));
    course.author_ids = Array.from(new Set<string>(list)).slice(0, 6);
    // Keep the legacy single field in step for older clients.
    course.instructor_id = course.author_ids[0] || null;
  }
  if (b.reviewer_ids !== undefined) {
    const list = (Array.isArray(b.reviewer_ids) ? b.reviewer_ids : []).map((x: any) => str(x, 80)).filter((x: string) => authorIds.has(x));
    course.reviewer_ids = Array.from(new Set<string>(list)).slice(0, 6);
  }
  if (b.cover_focus !== undefined) course.cover_focus = focus(b.cover_focus);
  if (b.trailer_url !== undefined) {
    const v = str(b.trailer_url, 300);
    course.trailer_url = v && isHttpUrl(v) ? v : null;
  }
  if (b.showcase_rank !== undefined) {
    const n = Math.floor(Number(b.showcase_rank));
    course.showcase_rank = Number.isFinite(n) && n >= 1 && n <= 99 ? n : null;
  }
  if (b.free_preview_modules !== undefined) {
    const n = Math.floor(Number(b.free_preview_modules));
    course.free_preview_modules = Number.isFinite(n) && n > 0 ? Math.min(n, 20) : 0;
  }
  if (b.edition !== undefined) course.edition = str(b.edition, 80) || null;
  if (b.glossary !== undefined) {
    const seen = new Set<string>();
    course.glossary = (Array.isArray(b.glossary) ? b.glossary : [])
      .map((g: any) => ({ term: str(g?.term, 80), meaning: str(g?.meaning, 300) }))
      .filter((g: { term: string; meaning: string }) => {
        const k = g.term.toLowerCase();
        if (!g.term || !g.meaning || seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 300);
  }
  course.updated_at = new Date().toISOString();
  await appendAudit(db, { actor: req.user?.email, action: 'library.course.update', detail: `Updated library settings of "${course.title}"` });
  saveDb(db);
  res.json({ status: 'success', settings: courseLibrarySettings(db, course) });
});

libraryAdminRouter.post('/courses/:id/reviewed', async (req: Request, res: Response) => {
  const db = loadDb();
  const course = findCourse(db, req.params.id);
  if (!course) return res.status(404).json({ error: 'Course not found' });
  course.last_reviewed_at = new Date().toISOString();
  await appendAudit(db, { actor: req.user?.email, action: 'library.course.reviewed', detail: `Marked "${course.title}" as reviewed` });
  saveDb(db);
  res.json({ status: 'success', settings: courseLibrarySettings(db, course) });
});

libraryAdminRouter.post('/courses/:id/changelog', async (req: Request, res: Response) => {
  const db = loadDb();
  const course = findCourse(db, req.params.id);
  if (!course) return res.status(404).json({ error: 'Course not found' });
  const note = str(req.body?.note, 300);
  if (note.length < 4) return res.status(400).json({ error: 'Write what changed' });
  course.changelog = [{ date: new Date().toISOString(), note }, ...(course.changelog || [])].slice(0, 100);
  await appendAudit(db, { actor: req.user?.email, action: 'library.course.changelog', detail: `"${course.title}": ${note}` });
  saveDb(db);
  res.json({ status: 'success', settings: courseLibrarySettings(db, course) });
});

libraryAdminRouter.delete('/courses/:id/changelog/:index', async (req: Request, res: Response) => {
  const db = loadDb();
  const course = findCourse(db, req.params.id);
  if (!course) return res.status(404).json({ error: 'Course not found' });
  const i = Number(req.params.index);
  const log = course.changelog || [];
  if (!Number.isInteger(i) || i < 0 || i >= log.length) return res.status(404).json({ error: 'Entry not found' });
  course.changelog = log.filter((_, k) => k !== i);
  saveDb(db);
  res.json({ status: 'success', settings: courseLibrarySettings(db, course) });
});

libraryAdminRouter.put('/lessons/:lessonId/summary', async (req: Request, res: Response) => {
  const db = loadDb();
  for (const c of (db.courses || []) as Course[]) {
    for (const m of c.modules || []) {
      const l = (m.lessons || []).find((x) => x.id === req.params.lessonId);
      if (!l) continue;
      l.simple_summary = str(req.body?.simple_summary, 600);
      c.updated_at = new Date().toISOString();
      saveDb(db);
      return res.json({ status: 'success', lesson_id: l.id, simple_summary: l.simple_summary });
    }
  }
  res.status(404).json({ error: 'Lesson not found' });
});

// ---------------------------------------------------------------------------
// Quality list (Phase 7)
// ---------------------------------------------------------------------------

libraryAdminRouter.get('/quality', (_req: Request, res: Response) => {
  const db = loadDb();
  const lib = libraryLookup(db);
  const rows = ((db.courses || []) as Course[]).map((c) => {
    const q = courseQualityFor(c, lib);
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      published: !!c.published,
      category: c.category_id ? lib.catById.get(c.category_id)?.name || c.category_id : null,
      score: q.score,
      publishable: q.publishable,
      missing: q.missing.map((m) => ({ key: m.key, label: m.label, hint: m.hint, ratio: m.ratio, weight: m.weight })),
      publish_override_reason: c.publish_override_reason || null,
    };
  });
  rows.sort((a, b) => a.score - b.score || a.title.localeCompare(b.title));
  res.json({ status: 'success', min: QUALITY_PUBLISH_MIN, courses: rows });
});

// ---------------------------------------------------------------------------
// Analytics (Phase 8). Real progress rows only; nothing estimated.
// ---------------------------------------------------------------------------

export function libraryAnalytics(db: any) {
  const lib = libraryLookup(db);
  const all = (db.courses || []) as Course[];
  const published = all.filter((c) => c.published);
  const progress = db.course_progress && typeof db.course_progress === 'object' ? db.course_progress : {};
  const feedback = (Array.isArray(db.course_feedback) ? db.course_feedback : []) as any[];
  const orders = (Array.isArray(db.orders) ? db.orders : []) as any[];

  const perCourse = published.map((c) => {
    const lessonOrder = (c.modules || []).flatMap((m) => (m.lessons || []).map((l) => ({ id: l.id, title: l.title, module: m.title })));
    let enrolled = 0;
    let completed = 0;
    let pctSum = 0;
    const stopAt = new Map<string, number>();
    for (const byCourse of Object.values(progress) as any[]) {
      const p = byCourse && byCourse[c.id];
      if (!p) continue;
      enrolled += 1;
      const done = new Set<string>(Array.isArray(p.completed_lesson_ids) ? p.completed_lesson_ids : []);
      if (p.completed_at) completed += 1;
      pctSum += lessonOrder.length ? done.size / lessonOrder.length : 0;
      if (!p.completed_at) {
        // The first lesson in order the learner has not finished = where they stopped.
        const next = lessonOrder.find((l) => !done.has(l.id));
        if (next) stopAt.set(next.id, (stopAt.get(next.id) || 0) + 1);
      }
    }
    const ratings = feedback.filter((f) => f && f.course_id === c.id && Number(f.rating) >= 1);
    // Paid orders' course lines for this course, scaled by the order's own
    // paid/list ratio so a coupon discount is reflected (rupees, rounded).
    let revenue = 0;
    for (const o of orders) {
      if (!o || o.status !== 'paid' || !Array.isArray(o.items)) continue;
      const ratio = Number(o.base_amount_paisa) > 0 ? Number(o.amount_paisa) / Number(o.base_amount_paisa) : 1;
      for (const line of o.items) {
        if (line && line.kind === 'course' && line.course_id === c.id) revenue += (Number(line.price) || 0) * ratio;
      }
    }
    revenue = Math.round(revenue);
    const dropOff = Array.from(stopAt.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id, learners]) => {
        const l = lessonOrder.find((x) => x.id === id)!;
        return { lesson_id: id, title: l.title, module: l.module, learners };
      });
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      category_id: c.category_id || null,
      subject_ids: courseSubjectIds(c),
      category_ids: courseCategoryIds(c, lib),
      author_ids: courseAuthorIds(c),
      level: c.level,
      enrolled,
      completed,
      completion_percent: enrolled ? Math.round((completed / enrolled) * 100) : null,
      avg_progress_percent: enrolled ? Math.round((pctSum / enrolled) * 100) : null,
      rating_avg: ratings.length ? Math.round((ratings.reduce((s, f) => s + Number(f.rating), 0) / ratings.length) * 10) / 10 : null,
      rating_count: ratings.length,
      revenue_inr: revenue,
      minutes: courseStats(c).total_minutes,
      drop_off: dropOff,
    };
  });

  const roll = (rows: typeof perCourse) => {
    const enrolled = rows.reduce((s, r) => s + r.enrolled, 0);
    const completed = rows.reduce((s, r) => s + r.completed, 0);
    const rated = rows.filter((r) => r.rating_avg !== null);
    return {
      courses: rows.length,
      enrolled,
      completed,
      completion_percent: enrolled ? Math.round((completed / enrolled) * 100) : null,
      revenue_inr: rows.reduce((s, r) => s + r.revenue_inr, 0),
      rating_avg: rated.length ? Math.round((rated.reduce((s, r) => s + (r.rating_avg || 0), 0) / rated.length) * 10) / 10 : null,
    };
  };

  const levels = ['beginner', 'intermediate', 'advanced'];
  const coverage = lib.categories.map((cat) => ({
    category: { id: cat.id, name: cat.name, accent: cat.accent },
    levels: levels.map((lv) => ({ level: lv, count: published.filter((c) => courseCategoryIds(c, lib).includes(cat.id) && c.level === lv).length })),
    subjects: lib.subjects
      .filter((s) => s.category_id === cat.id)
      .map((s) => ({ id: s.id, name: s.name, count: published.filter((c) => courseSubjectIds(c).includes(s.id)).length })),
  }));

  const byCategory = lib.categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    ...roll(perCourse.filter((r) => r.category_ids.includes(cat.id))),
  }));
  const bySubject = lib.subjects
    .map((s) => ({ id: s.id, name: s.name, category_id: s.category_id, ...roll(perCourse.filter((r) => r.subject_ids.includes(s.id))) }))
    .filter((s) => s.courses > 0);
  const byAuthor = ((db.instructors || []) as any[])
    .map((a) => ({ id: a.id, name: a.name, public: isPublicAuthor(a), ...roll(perCourse.filter((r) => r.author_ids.includes(a.id))) }))
    .filter((a) => a.courses > 0);

  const log = (db.library_search_log && typeof db.library_search_log === 'object' ? db.library_search_log : {}) as Record<string, { count: number; zero: number; last_at: string }>;
  const searches = Object.entries(log).map(([q, v]) => ({ q, ...v }));
  const noResult = searches.filter((s) => s.zero > 0).sort((a, b) => b.zero - a.zero).slice(0, 50);
  const topSearches = searches.sort((a, b) => b.count - a.count).slice(0, 30);

  return {
    totals: roll(perCourse),
    coverage,
    by_category: byCategory,
    by_subject: bySubject,
    by_author: byAuthor,
    courses: perCourse.map(({ subject_ids: _s, category_ids: _c, author_ids: _a, ...r }) => r).sort((a, b) => b.enrolled - a.enrolled),
    searches: { no_result: noResult, top: topSearches },
  };
}

libraryAdminRouter.get('/analytics', (_req: Request, res: Response) => {
  res.json({ status: 'success', ...libraryAnalytics(loadDb()) });
});

// ---------------------------------------------------------------------------
// Moderation: mistake reports and lesson Q&A (Phase 10)
// ---------------------------------------------------------------------------

const courseTitle = (db: any, id: string) => ((db.courses || []) as Course[]).find((c) => c.id === id)?.title || id;
const lessonTitle = (db: any, courseId: string, lessonId: string | null) => {
  if (!lessonId) return null;
  const c = ((db.courses || []) as Course[]).find((x) => x.id === courseId);
  for (const m of c?.modules || []) {
    const l = (m.lessons || []).find((x) => x.id === lessonId);
    if (l) return l.title;
  }
  return null;
};

libraryAdminRouter.get('/reports', (req: Request, res: Response) => {
  const db = loadDb();
  const status = String(req.query.status || 'open');
  const rows = ((db.content_reports || []) as ContentReport[])
    .filter((r) => status === 'all' || r.status === status)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 500)
    .map((r) => ({ ...r, course_title: courseTitle(db, r.course_id), lesson_title: lessonTitle(db, r.course_id, r.lesson_id) }));
  res.json({ status: 'success', reports: rows });
});

libraryAdminRouter.put('/reports/:id', async (req: Request, res: Response) => {
  const db = loadDb();
  const r = ((db.content_reports || []) as ContentReport[]).find((x) => x.id === req.params.id);
  if (!r) return res.status(404).json({ error: 'Report not found' });
  const status = req.body?.status;
  if (!['open', 'fixed', 'dismissed'].includes(status)) return res.status(400).json({ error: 'Unknown status' });
  r.status = status;
  r.resolution_note = str(req.body?.resolution_note, 500) || null;
  r.resolved_at = status === 'open' ? null : new Date().toISOString();
  // A fix can be logged publicly in the course's corrections log in the same step.
  const logNote = str(req.body?.changelog_note, 300);
  if (status === 'fixed' && logNote.length >= 4) {
    const course = findCourse(db, r.course_id);
    if (course) course.changelog = [{ date: new Date().toISOString(), note: logNote }, ...(course.changelog || [])].slice(0, 100);
  }
  await appendAudit(db, { actor: req.user?.email, action: 'library.report.resolve', detail: `Report ${r.id} -> ${status}` });
  saveDb(db);
  res.json({ status: 'success', report: r });
});

libraryAdminRouter.get('/questions', (req: Request, res: Response) => {
  const db = loadDb();
  const filter = String(req.query.filter || 'reported');
  const all = (db.lesson_questions || []) as LessonQuestion[];
  const rows = all
    .filter((q) => {
      if (filter === 'all') return true;
      if (filter === 'hidden') return q.hidden || q.answers.some((a) => a.hidden);
      if (filter === 'unanswered') return !q.hidden && q.answers.filter((a) => !a.hidden).length === 0;
      return q.reports.length > 0 || q.answers.some((a) => a.reports.length > 0);
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 300)
    .map((q) => ({
      ...q,
      report_count: q.reports.length,
      reports: undefined,
      answers: q.answers.map((a) => ({ ...a, report_count: a.reports.length, reports: undefined })),
      course_title: courseTitle(db, q.course_id),
      lesson_title: lessonTitle(db, q.course_id, q.lesson_id),
    }));
  res.json({ status: 'success', questions: rows });
});

libraryAdminRouter.put('/questions/:id', async (req: Request, res: Response) => {
  const db = loadDb();
  const q = ((db.lesson_questions || []) as LessonQuestion[]).find((x) => x.id === req.params.id);
  if (!q) return res.status(404).json({ error: 'Question not found' });
  if (req.body?.hidden !== undefined) q.hidden = !!req.body.hidden;
  if (req.body?.clear_reports) q.reports = [];
  await appendAudit(db, { actor: req.user?.email, action: 'library.qa.moderate', detail: `Question ${q.id} hidden=${q.hidden}` });
  saveDb(db);
  res.json({ status: 'success' });
});

libraryAdminRouter.put('/answers/:id', async (req: Request, res: Response) => {
  const db = loadDb();
  for (const q of (db.lesson_questions || []) as LessonQuestion[]) {
    const a = q.answers.find((x) => x.id === req.params.id);
    if (!a) continue;
    if (req.body?.hidden !== undefined) a.hidden = !!req.body.hidden;
    if (req.body?.pinned !== undefined) a.pinned = !!req.body.pinned;
    if (req.body?.clear_reports) a.reports = [];
    await appendAudit(db, { actor: req.user?.email, action: 'library.qa.moderate', detail: `Answer ${a.id} hidden=${a.hidden}` });
    saveDb(db);
    return res.json({ status: 'success' });
  }
  res.status(404).json({ error: 'Answer not found' });
});

libraryAdminRouter.delete('/questions/:id', async (req: Request, res: Response) => {
  const db = loadDb();
  const before = ((db.lesson_questions || []) as LessonQuestion[]).length;
  db.lesson_questions = ((db.lesson_questions || []) as LessonQuestion[]).filter((q) => q.id !== req.params.id);
  if (db.lesson_questions.length === before) return res.status(404).json({ error: 'Question not found' });
  await appendAudit(db, { actor: req.user?.email, action: 'library.qa.delete', detail: `Deleted question ${req.params.id}` });
  saveDb(db);
  res.json({ status: 'success' });
});

// ---------------------------------------------------------------------------
// Author pipeline + content calendar (Phase 11)
// ---------------------------------------------------------------------------

libraryAdminRouter.get('/pipeline', (_req: Request, res: Response) => {
  const db = loadDb();
  const items = ((db.author_pipeline || []) as PipelineItem[]).slice().sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  res.json({ status: 'success', stages: PIPELINE_STAGES, items });
});

libraryAdminRouter.post('/pipeline', async (req: Request, res: Response) => {
  const db = loadDb();
  const b = req.body || {};
  const title = str(b.title, 160);
  if (title.length < 3) return res.status(400).json({ error: 'Give the planned course a title' });
  const now = new Date().toISOString();
  const item: PipelineItem = {
    id: `plan-${Date.now().toString(36)}`,
    type: 'planned_course',
    stage: (PIPELINE_STAGES as readonly string[]).includes(b.stage) ? b.stage : 'writing',
    title,
    applicant_user_id: null,
    applicant_name: '',
    applicant_email: '',
    category_id: categories(db).some((c) => c.id === b.category_id) ? b.category_id : null,
    subject_area: str(b.subject_area, 160),
    credentials: '',
    proposal: str(b.proposal, 4000),
    sample_url: '',
    sample_text: '',
    languages: '',
    links: '',
    author_id: ((db.instructors || []) as any[]).some((a) => a.id === b.author_id) ? b.author_id : null,
    course_id: null,
    due_date: b.due_date && !Number.isNaN(Date.parse(b.due_date)) ? new Date(b.due_date).toISOString().slice(0, 10) : null,
    notes: str(b.notes, 4000),
    created_at: now,
    updated_at: now,
  };
  if (!Array.isArray(db.author_pipeline)) db.author_pipeline = [];
  db.author_pipeline.push(item);
  await appendAudit(db, { actor: req.user?.email, action: 'library.pipeline.create', detail: `Planned "${title}"` });
  saveDb(db);
  res.status(201).json({ status: 'success', item });
});

libraryAdminRouter.put('/pipeline/:id', async (req: Request, res: Response) => {
  const db = loadDb();
  const item = ((db.author_pipeline || []) as PipelineItem[]).find((p) => p.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Item not found' });
  const b = req.body || {};
  if (b.stage !== undefined) {
    if (!(PIPELINE_STAGES as readonly string[]).includes(b.stage)) return res.status(400).json({ error: 'Unknown stage' });
    item.stage = b.stage;
  }
  if (b.title !== undefined) item.title = str(b.title, 160) || item.title;
  if (b.notes !== undefined) item.notes = str(b.notes, 4000);
  if (b.category_id !== undefined) item.category_id = categories(db).some((c) => c.id === b.category_id) ? b.category_id : null;
  if (b.author_id !== undefined) item.author_id = ((db.instructors || []) as any[]).some((a) => a.id === b.author_id) ? b.author_id : null;
  if (b.course_id !== undefined) item.course_id = findCourse(db, String(b.course_id)) ? String(b.course_id) : null;
  if (b.due_date !== undefined) item.due_date = b.due_date && !Number.isNaN(Date.parse(b.due_date)) ? new Date(b.due_date).toISOString().slice(0, 10) : null;
  item.updated_at = new Date().toISOString();
  await appendAudit(db, { actor: req.user?.email, action: 'library.pipeline.update', detail: `"${item.title}" -> ${item.stage}` });
  saveDb(db);
  res.json({ status: 'success', item });
});

libraryAdminRouter.delete('/pipeline/:id', async (req: Request, res: Response) => {
  const db = loadDb();
  const before = ((db.author_pipeline || []) as PipelineItem[]).length;
  db.author_pipeline = ((db.author_pipeline || []) as PipelineItem[]).filter((p) => p.id !== req.params.id);
  if (db.author_pipeline.length === before) return res.status(404).json({ error: 'Item not found' });
  saveDb(db);
  res.json({ status: 'success' });
});

// ---------------------------------------------------------------------------
// Credentials + bundles (Phase 9)
// ---------------------------------------------------------------------------

libraryAdminRouter.get('/credentials', (_req: Request, res: Response) => {
  const db = loadDb();
  res.json({ status: 'success', credentials: (db.library_credentials || []) as LibraryCredential[] });
});

function credentialFromBody(db: any, b: any, prev?: LibraryCredential): LibraryCredential | string {
  const title = str(b.title ?? prev?.title, 120);
  if (title.length < 3) return 'Give the credential a title';
  const slug = slugify(b.slug ?? prev?.slug ?? title);
  if (!slug) return 'Slug is required';
  if (((db.library_credentials || []) as LibraryCredential[]).some((c) => c.slug === slug && c.id !== prev?.id)) return 'Another credential uses that slug';
  const ids = (Array.isArray(b.course_ids) ? b.course_ids : prev?.course_ids || []).map((x: any) => String(x));
  const known = new Set(((db.courses || []) as Course[]).map((c) => c.id));
  const course_ids = Array.from(new Set<string>(ids.filter((x: string) => known.has(x))));
  if (course_ids.length < 2) return 'A credential needs at least two courses';
  const code = str(b.bundle_coupon_code ?? prev?.bundle_coupon_code ?? '', 40).toUpperCase();
  if (code && !((db.coupons || []) as any[]).some((c) => c.code === code)) return 'No coupon with that code';
  const now = new Date().toISOString();
  return {
    id: prev?.id || `cred-${slug}`,
    slug,
    title,
    description: str(b.description ?? prev?.description, 1000),
    category_id: categories(db).some((c) => c.id === (b.category_id ?? prev?.category_id)) ? (b.category_id ?? prev?.category_id) : null,
    course_ids,
    bundle_coupon_code: code || null,
    published: b.published !== undefined ? !!b.published : prev?.published ?? false,
    created_at: prev?.created_at || now,
    updated_at: now,
  };
}

libraryAdminRouter.post('/credentials', async (req: Request, res: Response) => {
  const db = loadDb();
  const made = credentialFromBody(db, req.body || {});
  if (typeof made === 'string') return res.status(400).json({ error: made });
  if (!Array.isArray(db.library_credentials)) db.library_credentials = [];
  db.library_credentials.push(made);
  await appendAudit(db, { actor: req.user?.email, action: 'library.credential.create', detail: `Created credential "${made.title}"` });
  saveDb(db);
  res.status(201).json({ status: 'success', credential: made });
});

libraryAdminRouter.put('/credentials/:id', async (req: Request, res: Response) => {
  const db = loadDb();
  const list = (db.library_credentials || []) as LibraryCredential[];
  const i = list.findIndex((c) => c.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Credential not found' });
  const made = credentialFromBody(db, req.body || {}, list[i]);
  if (typeof made === 'string') return res.status(400).json({ error: made });
  list[i] = made;
  await appendAudit(db, { actor: req.user?.email, action: 'library.credential.update', detail: `Updated credential "${made.title}"` });
  saveDb(db);
  res.json({ status: 'success', credential: made });
});

libraryAdminRouter.delete('/credentials/:id', async (req: Request, res: Response) => {
  const db = loadDb();
  const list = (db.library_credentials || []) as LibraryCredential[];
  const cred = list.find((c) => c.id === req.params.id);
  if (!cred) return res.status(404).json({ error: 'Credential not found' });
  // Issued certificates stay valid; they reference the credential id and title frozen at issue.
  if (((db.certificates || []) as any[]).some((c) => c.course_id === cred.id)) {
    return res.status(409).json({ error: 'Certificates were issued for this credential — unpublish it instead.' });
  }
  db.library_credentials = list.filter((c) => c.id !== cred.id);
  saveDb(db);
  res.json({ status: 'success' });
});

// ---------------------------------------------------------------------------
// Library settings: gifting switch, approximate foreign prices (Phase 6.3 / 12)
// ---------------------------------------------------------------------------

libraryAdminRouter.get('/settings', (_req: Request, res: Response) => {
  const db = loadDb();
  res.json({ status: 'success', gifts_enabled: db.settings?.gifts_enabled === true, fx: db.settings?.library_fx || { rates: {}, updated_at: null } });
});

libraryAdminRouter.put('/settings', async (req: Request, res: Response) => {
  const db = loadDb();
  if (!db.settings) db.settings = {};
  const b = req.body || {};
  if (b.gifts_enabled !== undefined) db.settings.gifts_enabled = !!b.gifts_enabled;
  if (b.fx_rates !== undefined) {
    const rates: Record<string, number> = {};
    for (const [k, v] of Object.entries(b.fx_rates || {})) {
      const code = String(k).toUpperCase();
      const n = Number(v);
      if (/^[A-Z]{3}$/.test(code) && code !== 'INR' && Number.isFinite(n) && n > 0 && n < 10) rates[code] = n;
    }
    db.settings.library_fx = { rates, updated_at: new Date().toISOString() };
  }
  await appendAudit(db, { actor: req.user?.email, action: 'library.settings', detail: `gifts=${db.settings.gifts_enabled === true}; fx=${Object.keys(db.settings.library_fx?.rates || {}).join(',')}` });
  saveDb(db);
  res.json({ status: 'success', gifts_enabled: db.settings.gifts_enabled === true, fx: db.settings.library_fx || { rates: {}, updated_at: null } });
});

// ---------------------------------------------------------------------------
// Author portrait upload (multipart field "file")
// ---------------------------------------------------------------------------

libraryAdminRouter.post('/authors/:id/photo', (req: Request, res: Response) => {
  authorPhotoUpload(req, res, async (err: any) => {
    if (err) {
      const code = err?.code === 'LIMIT_FILE_SIZE' ? 'FILE_TOO_LARGE' : err?.message || 'UPLOAD_FAILED';
      return res.status(code === 'FILE_TOO_LARGE' ? 413 : 400).json({ error: code });
    }
    const file = req.file as Express.Multer.File | undefined;
    if (!file) return res.status(400).json({ error: 'No file uploaded' });
    const stored = path.join(AUTHOR_PHOTO_DIR, file.filename);
    const db = loadDb();
    const a = ((db.instructors || []) as any[]).find((i) => i.id === req.params.id);
    if (!a) {
      fs.rm(stored, { force: true }, () => {});
      return res.status(404).json({ error: 'Author not found' });
    }
    const dims = imageSizeOfFile(stored);
    if (dims && (dims.width < AUTHOR_PHOTO_MIN || dims.height < AUTHOR_PHOTO_MIN)) {
      fs.rm(stored, { force: true }, () => {});
      return res.status(400).json({
        error: `PHOTO_TOO_SMALL: this photo is ${dims.width}x${dims.height}. Use at least ${AUTHOR_PHOTO_MIN}x${AUTHOR_PHOTO_MIN} (600x600 recommended).`,
      });
    }
    const previous = ownAuthorPhotoName(a.photo_url);
    a.photo_url = authorPhotoUrlFor(file.filename);
    a.photo_focus = null;
    await appendAudit(db, { actor: req.user?.email, action: 'library.author.photo', detail: `New photo for "${a.name}"` });
    saveDb(db);
    // Only after the record points at the new file is the old one removed.
    if (previous) fs.rm(path.join(AUTHOR_PHOTO_DIR, previous), { force: true }, () => {});
    res.status(201).json({ status: 'success', photo_url: a.photo_url, width: dims?.width ?? null, height: dims?.height ?? null });
  });
});

libraryAdminRouter.delete('/authors/:id/photo', async (req: Request, res: Response) => {
  const db = loadDb();
  const a = ((db.instructors || []) as any[]).find((i) => i.id === req.params.id);
  if (!a) return res.status(404).json({ error: 'Author not found' });
  const previous = ownAuthorPhotoName(a.photo_url);
  a.photo_url = '';
  a.photo_focus = null;
  await appendAudit(db, { actor: req.user?.email, action: 'library.author.photo', detail: `Removed photo of "${a.name}"` });
  saveDb(db);
  if (previous) fs.rm(path.join(AUTHOR_PHOTO_DIR, previous), { force: true }, () => {});
  res.json({ status: 'success', photo_url: '' });
});

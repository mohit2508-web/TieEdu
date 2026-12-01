// ============================================================================
// Public Course Library API (COURSE_LIBRARY_PLAN.md §1-§3, §10.1).
//
//   GET /api/library                    categories tree + featured authors
//   GET /api/library/search?q=          grouped search: courses, lessons, subjects, authors
//   GET /api/library/:cat               one category: subjects, courses, authors
//   GET /api/library/:cat/:subject      one subject: courses in learning order + prerequisite map
//   GET /api/authors                    verified authors
//   GET /api/authors/:slug              one author: profile + all their courses by category
//
// Every list is built from published courses only, every course card is the
// same `catalogCard` the catalogue uses, and an author appears only when
// verified + consented (lib/library.ts).
// ============================================================================

import { Request, Response, Router } from 'express';
import { loadDb, Course } from '../data/db';
import { optionalAuth } from '../middleware/auth';
import { parseCatalogQuery, runCatalog } from '../lib/catalog';
import {
  authorProfile,
  authorSlug,
  courseAuthorIds,
  courseCategoryIds,
  courseSubjectIds,
  isPublicAuthor,
  libraryLookup,
  libraryTree,
  orderForLearning,
  prerequisiteEdges,
} from '../lib/library';
import { catalogCard, publishedCourses } from './courses.routes';
import { courseStats, getProgress } from '../lib/courses';
import { logLibrarySearch, smartSearch } from '../lib/librarySearch';
import fs from 'fs';
import path from 'path';
import { AUTHOR_PHOTO_DIR, AUTHOR_PHOTO_MIME, AUTHOR_PHOTO_NAME_RE } from '../lib/authorPhotos';

export const libraryRouter = Router();
export const authorsRouter = Router();

/** Run the shared catalogue pipeline for a fixed filter, returning cards. */
function cardsFor(req: Request, filter: Record<string, string>, pageSize = 50) {
  const db = loadDb();
  const userId = req.user?.id || null;
  const role = req.user?.role;
  const query = parseCatalogQuery({ ...filter, page_size: String(pageSize), sort: String(req.query.sort || 'popular') });
  query.lib = libraryLookup(db);
  return runCatalog(
    db,
    publishedCourses(db),
    query,
    (course, signals, badges) => catalogCard(db, userId, course, signals, badges, role),
    {
      isInProgress: (course) => {
        if (!userId) return false;
        const p = getProgress(db, userId, course.id);
        return !!p && !p.completed_at;
      },
    }
  );
}

function publicAuthorsOf(db: any, courses: Course[]) {
  const lib = libraryLookup(db);
  const published = publishedCourses(db);
  const seen = new Set<string>();
  const out: ReturnType<typeof authorProfile>[] = [];
  for (const c of courses) {
    for (const id of courseAuthorIds(c)) {
      if (seen.has(id)) continue;
      const a = lib.authorsById.get(id);
      if (!isPublicAuthor(a)) continue;
      seen.add(id);
      out.push(authorProfile(db, a, published));
    }
  }
  return out.sort((a, b) => b.stats.learners - a.stats.learners || a.name.localeCompare(b.name));
}

libraryRouter.get('/', optionalAuth, (_req: Request, res: Response) => {
  const db = loadDb();
  const lib = libraryLookup(db);
  const published = publishedCourses(db);
  res.json({
    status: 'success',
    categories: libraryTree(lib, published),
    featured_authors: publicAuthorsOf(db, published).slice(0, 12),
    total_courses: published.length,
  });
});

libraryRouter.get('/search', optionalAuth, (req: Request, res: Response) => {
  const db = loadDb();
  const q = String(req.query.q || '').slice(0, 120);
  const result = smartSearch(db, publishedCourses(db), q);
  logLibrarySearch(db, q, result.courses.length + result.lessons.length);
  res.json({ status: 'success', ...result });
});

libraryRouter.get('/:cat', optionalAuth, (req: Request, res: Response) => {
  const db = loadDb();
  const lib = libraryLookup(db);
  const category = lib.catBySlug.get(String(req.params.cat));
  if (!category || !category.published) return res.status(404).json({ error: 'Category not found' });
  const published = publishedCourses(db);
  const tree = libraryTree(lib, published).find((c) => c.id === category.id);
  if (!tree) return res.status(404).json({ error: 'No courses in this category yet' });
  const inCat = published.filter((c) => courseCategoryIds(c, lib).includes(category.id));
  const result = cardsFor(req, { cat: category.id });
  // "Start here": the beginner course with the most learners, else the first beginner one.
  const beginners = result.rows.filter((r: any) => r.level === 'beginner');
  const startHere = beginners[0] || result.rows[0] || null;
  res.json({
    status: 'success',
    category: tree,
    courses: result.rows,
    facets: result.facets,
    start_here: startHere ? startHere.slug : null,
    authors: publicAuthorsOf(db, inCat),
  });
});

libraryRouter.get('/:cat/:subject', optionalAuth, (req: Request, res: Response) => {
  const db = loadDb();
  const lib = libraryLookup(db);
  const category = lib.catBySlug.get(String(req.params.cat));
  if (!category || !category.published) return res.status(404).json({ error: 'Category not found' });
  const subject = lib.subjects.find((s) => s.slug === String(req.params.subject) && s.category_id === category.id);
  if (!subject || !subject.published) return res.status(404).json({ error: 'Subject not found' });
  const published = publishedCourses(db);
  const inSub = published.filter((c) => courseSubjectIds(c).includes(subject.id));
  if (!inSub.length) return res.status(404).json({ error: 'No courses in this subject yet' });
  const ordered = orderForLearning(inSub);
  const result = cardsFor(req, { subject: subject.id });
  const bySlug = new Map(result.rows.map((r: any) => [r.slug, r]));
  const siblings = libraryTree(lib, published).find((c) => c.id === category.id)?.subjects || [];
  res.json({
    status: 'success',
    category: { id: category.id, slug: category.slug, name: category.name, accent: category.accent, icon: category.icon },
    subject: {
      id: subject.id,
      slug: subject.slug,
      name: subject.name,
      description: subject.description,
      course_count: inSub.length,
    },
    sibling_subjects: siblings,
    // Learning order: prerequisites first, then beginner -> advanced.
    courses: ordered.map((c) => bySlug.get(c.slug)).filter(Boolean),
    path: ordered.map((c) => ({
      id: c.id,
      slug: c.slug,
      title: c.title,
      level: c.level,
      minutes: courseStats(c).total_minutes,
    })),
    edges: prerequisiteEdges(inSub),
    authors: publicAuthorsOf(db, inSub),
  });
});

authorsRouter.get('/', optionalAuth, (req: Request, res: Response) => {
  const db = loadDb();
  const lib = libraryLookup(db);
  const published = publishedCourses(db);
  const catFilter = String(req.query.cat || '');
  const all = ((db.instructors || []) as any[]).filter(isPublicAuthor).map((a) => {
    const profile = authorProfile(db, a, published);
    const mine = published.filter((c) => courseAuthorIds(c).includes(a.id));
    const cats = Array.from(new Set(mine.flatMap((c) => courseCategoryIds(c, lib))));
    return {
      ...profile,
      categories: cats
        .map((id) => lib.catById.get(id))
        .filter(Boolean)
        .map((c: any) => ({ id: c.id, slug: c.slug, name: c.name })),
    };
  });
  const authors = (catFilter ? all.filter((a) => a.categories.some((c) => c.slug === catFilter)) : all).sort(
    (a, b) => b.stats.learners - a.stats.learners || a.name.localeCompare(b.name)
  );
  res.json({
    status: 'success',
    authors,
    categories: libraryTree(lib, published).map((c) => ({ id: c.id, slug: c.slug, name: c.name })),
  });
});

/** GET /api/authors/photo/:storedName — public: author pages, cards and og:image need it without a session. */
authorsRouter.get('/photo/:storedName', (req: Request, res: Response) => {
  const { storedName } = req.params;
  if (!AUTHOR_PHOTO_NAME_RE.test(storedName)) return res.status(404).json({ error: 'Invalid file' });
  const filePath = path.join(AUTHOR_PHOTO_DIR, storedName);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File missing on disk' });
  res.setHeader('Content-Type', AUTHOR_PHOTO_MIME[path.extname(storedName).toLowerCase()] || 'application/octet-stream');
  // Names embed a timestamp; a re-upload gets a new name, so cache hard.
  res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(filePath);
});

authorsRouter.get('/:slug', optionalAuth, (req: Request, res: Response) => {
  const db = loadDb();
  const lib = libraryLookup(db);
  const author = ((db.instructors || []) as any[]).find(
    (a) => isPublicAuthor(a) && authorSlug(a) === String(req.params.slug)
  );
  if (!author) return res.status(404).json({ error: 'Author not found' });
  const published = publishedCourses(db);
  const result = cardsFor(req, { author: author.id });
  // Group by primary category, in library order.
  const groups = lib.categories
    .map((cat) => ({
      category: { id: cat.id, slug: cat.slug, name: cat.name, accent: cat.accent },
      courses: result.rows.filter((r: any) => r.library?.category?.id === cat.id),
    }))
    .filter((g) => g.courses.length > 0);
  const beginner = result.rows.filter((r: any) => r.level === 'beginner');
  res.json({
    status: 'success',
    author: authorProfile(db, author, published),
    groups,
    start_with: (beginner[0] || result.rows[0] || null)?.slug || null,
    reviewed: published
      .filter((c) => (c.reviewer_ids || []).includes(author.id))
      .map((c) => ({ slug: c.slug, title: c.title })),
  });
});

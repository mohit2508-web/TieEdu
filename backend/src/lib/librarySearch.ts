// ============================================================================
// Library smart search (COURSE_LIBRARY_PLAN.md §10.1) and the search log (§8).
//
// Typo-tolerant: each query word matches a word in the text when it is a
// substring/prefix of it, or within edit distance 1 (words of 4+ letters) or 2
// (8+ letters). "backprop", "nural netwrk", "pyhton" all find their course.
//
// Results are grouped — courses, lessons, subjects, authors — and only ever
// drawn from published courses and public authors.
//
// The search log keeps only the query text, a count and whether it found
// anything — never who searched. It powers "searches with no result".
// ============================================================================

import type { Course } from '../data/db';
import { saveDb } from '../data/db';
import {
  authorChip,
  authorSlug,
  courseAuthorIds,
  courseLibraryCard,
  isPublicAuthor,
  libraryLookup,
} from './library';

const norm = (s: string) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9+#]+/g, ' ')
    .trim();

const words = (s: string) => norm(s).split(' ').filter(Boolean);

function editDistanceAtMost(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

/** Score of one query word against a list of text words: 3 exact, 2 prefix/substring, 1 fuzzy, 0 none. */
function wordScore(q: string, textWords: string[]): number {
  let best = 0;
  for (const w of textWords) {
    if (w === q) return 3;
    if (w.startsWith(q) || (q.length >= 3 && w.includes(q))) best = Math.max(best, 2);
    else if (q.length >= 4) {
      const max = q.length >= 8 ? 2 : 1;
      if (editDistanceAtMost(q, w.slice(0, q.length + max), max) || editDistanceAtMost(q, w, max)) best = Math.max(best, 1);
    }
  }
  return best;
}

/** All query words must match somewhere; returns 0 when one does not. Weighted by field. */
function scoreText(qWords: string[], fields: Array<[string, number]>): number {
  if (!qWords.length) return 0;
  const fieldWords = fields.map(([t, w]) => [words(t), w] as const);
  let total = 0;
  for (const q of qWords) {
    let best = 0;
    for (const [fw, weight] of fieldWords) best = Math.max(best, wordScore(q, fw) * weight);
    if (best === 0) return 0;
    total += best;
  }
  return total;
}

export function smartSearch(db: any, published: Course[], rawQ: string) {
  const qWords = words(rawQ).slice(0, 8);
  const empty = { q: rawQ, courses: [] as any[], lessons: [] as any[], subjects: [] as any[], authors: [] as any[] };
  if (!qWords.length) return empty;
  const lib = libraryLookup(db);

  const courses = published
    .map((c) => {
      const card = courseLibraryCard(c, lib);
      const score = scoreText(qWords, [
        [c.title, 4],
        [c.subtitle || '', 2],
        [(c.tags || []).join(' '), 2],
        [card.subject?.name || '', 2],
        [card.category?.name || '', 1],
        [card.authors.map((a) => a.name).join(' '), 2],
        [(c.outcomes || []).join(' '), 1],
      ]);
      return { c, card, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.c.title.localeCompare(b.c.title))
    .slice(0, 12)
    .map(({ c, card }) => ({
      slug: c.slug,
      title: c.title,
      subtitle: c.subtitle,
      level: c.level,
      thumbnail_url: c.thumbnail_url || '',
      category: card.category,
      subject: card.subject,
      authors: card.authors,
    }));

  const lessons: any[] = [];
  for (const c of published) {
    const glossary = (c.glossary || []).map((g) => `${g.term} ${g.meaning}`).join(' ');
    for (const m of c.modules || []) {
      for (const l of m.lessons || []) {
        const terms = (l.blocks || [])
          .filter((b: any) => b && b.block_type === 'term')
          .map((b: any) => `${b.payload?.term || ''} ${b.payload?.meaning || ''}`)
          .join(' ');
        // A course glossary term counts for a lesson only when the lesson uses it.
        const lessonText = `${l.title} ${l.summary || ''} ${JSON.stringify((l.blocks || []).map((b: any) => b?.payload ?? ''))}`.toLowerCase();
        const usedTerms = (c.glossary || [])
          .filter((g) => g.term && lessonText.includes(g.term.toLowerCase()))
          .map((g) => `${g.term} ${g.meaning}`)
          .join(' ');
        const score = scoreText(qWords, [
          [l.title, 3],
          [l.summary || '', 1],
          [l.simple_summary || '', 1],
          [`${terms} ${usedTerms}`, 2],
        ]);
        if (score > 0) lessons.push({ score, course_slug: c.slug, course_title: c.title, lesson_id: l.id, title: l.title, module_title: m.title });
      }
    }
  }
  lessons.sort((a, b) => b.score - a.score);

  const subjects = lib.subjects
    .filter((s) => s.published)
    .map((s) => ({ s, score: scoreText(qWords, [[s.name, 3], [s.description, 1]]) }))
    .filter((x) => x.score > 0 && published.some((c) => c.subject_id === x.s.id || (c.secondary_subject_ids || []).includes(x.s.id)))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map(({ s }) => {
      const cat = lib.catById.get(s.category_id);
      return { id: s.id, slug: s.slug, name: s.name, category_slug: cat?.slug || '', category_name: cat?.name || '' };
    });

  const authorIds = new Set(published.flatMap((c) => courseAuthorIds(c)));
  const authors = ((db.instructors || []) as any[])
    .filter((a) => isPublicAuthor(a) && authorIds.has(a.id))
    .map((a) => ({ a, score: scoreText(qWords, [[a.name, 4], [a.title || '', 1], [(a.credentials || []).join(' '), 1]]) }))
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score)
    .slice(0, 6)
    .map(({ a }) => ({ ...authorChip(a), slug: authorSlug(a) }));

  return { q: rawQ, courses, lessons: lessons.slice(0, 12).map(({ score: _s, ...rest }) => rest), subjects, authors };
}

// ---------------------------------------------------------------------------
// Search log — anonymous, aggregated by normalised query.
// ---------------------------------------------------------------------------

const MAX_LOGGED_QUERIES = 2000;
let lastSave = 0;

export function logLibrarySearch(db: any, rawQ: string, resultCount: number, now = Date.now()) {
  const q = norm(rawQ).slice(0, 80);
  if (q.length < 2) return;
  if (!db.library_search_log || typeof db.library_search_log !== 'object') db.library_search_log = {};
  const log = db.library_search_log as Record<string, { count: number; zero: number; last_at: string }>;
  const row = log[q] || (log[q] = { count: 0, zero: 0, last_at: '' });
  row.count += 1;
  if (resultCount === 0) row.zero += 1;
  row.last_at = new Date(now).toISOString();
  const keys = Object.keys(log);
  if (keys.length > MAX_LOGGED_QUERIES) {
    keys
      .sort((a, b) => (log[a].last_at < log[b].last_at ? -1 : 1))
      .slice(0, keys.length - MAX_LOGGED_QUERIES)
      .forEach((k) => delete log[k]);
  }
  // The store is one file: persist search counts at most every 5 minutes.
  if (now - lastSave > 5 * 60 * 1000) {
    lastSave = now;
    try {
      saveDb(db);
    } catch {
      /* analytics must never fail a search */
    }
  }
}

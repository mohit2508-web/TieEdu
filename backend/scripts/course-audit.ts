/**
 * Course audit (COURSE_LIBRARY_PLAN.md Phase 0, §5.1, §7.3).
 *
 *   npx ts-node --transpile-only scripts/course-audit.ts [path/to/db.json] [--out ../COURSE_AUDIT.md]
 *
 * Reads the courses that ship with the codebase — or a real store when a
 * db.json path is given (then enrolments and completions are real too) — and
 * writes a markdown report: quality score and what is missing, image problems
 * (missing cover, image blocks without a URL or alt text), lesson and minute
 * counts, likely overlaps, and a SUGGESTED keep / improve / merge / retire.
 *
 * Suggestions only. The owner decides every merge and retire (plan §11.4);
 * this script never changes data.
 */
import fs from 'fs';
import path from 'path';
import type { Course } from '../src/data/db';
import { getSeedCourses } from '../src/data/seedCourses';
import { ensureLibrary } from '../src/data/library';
import { libraryLookup } from '../src/lib/library';
import { courseQualityFor, QUALITY_PUBLISH_MIN } from '../src/lib/courseQuality';
import { courseStats } from '../src/lib/courses';

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const outPath = path.resolve(outIdx >= 0 ? args[outIdx + 1] : path.join(__dirname, '..', '..', 'COURSE_AUDIT.md'));
const dbPath = args.find((a, i) => !a.startsWith('--') && (outIdx < 0 || i !== outIdx + 1));

const db: any = dbPath ? JSON.parse(fs.readFileSync(path.resolve(dbPath), 'utf-8')) : { courses: getSeedCourses(), instructors: [] };
ensureLibrary(db);
const lib = libraryLookup(db);
const courses: Course[] = db.courses || [];
const progress = db.course_progress && typeof db.course_progress === 'object' ? db.course_progress : {};

const words = (s: string) =>
  new Set(
    String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9 ]+/g, ' ')
      .split(' ')
      .filter((w) => w.length > 2 && !['for', 'and', 'the', 'with', 'your', 'from', 'course', 'students', 'mastery', 'fundamentals', 'basics', 'computer', 'engineering', 'systems', 'introduction', 'interview', 'interviews', 'placement', 'exam', 'semester', 'university', 'beginners'].includes(w))
  );
const jaccard = (a: Set<string>, b: Set<string>) => {
  const inter = [...a].filter((x) => b.has(x)).length;
  const uni = new Set([...a, ...b]).size;
  return uni ? inter / uni : 0;
};

interface Row {
  c: Course;
  score: number;
  missing: string[];
  lessons: number;
  minutes: number;
  enrolled: number | null;
  completed: number | null;
  imageIssues: string[];
  overlaps: string[];
  suggestion: string;
  why: string;
}

const rows: Row[] = courses.map((c) => {
  const q = courseQualityFor(c, lib);
  const st = courseStats(c);
  let enrolled: number | null = null;
  let completed: number | null = null;
  if (dbPath) {
    enrolled = 0;
    completed = 0;
    for (const byCourse of Object.values(progress) as any[]) {
      const p = byCourse && byCourse[c.id];
      if (!p) continue;
      enrolled += 1;
      if (p.completed_at) completed += 1;
    }
  }
  const imageIssues: string[] = [];
  if (!c.thumbnail_url) imageIssues.push('no uploaded cover (generated cover shown)');
  else if (!c.thumbnail_alt) imageIssues.push('cover has no alt text');
  let noUrl = 0;
  let noAlt = 0;
  for (const m of c.modules || []) {
    for (const l of m.lessons || []) {
      for (const b of l.blocks || []) {
        if (b.block_type !== 'image') continue;
        if (!b.payload?.url) noUrl += 1;
        else if (!String(b.payload?.alt || '').trim()) noAlt += 1;
      }
    }
  }
  if (noUrl) imageIssues.push(`${noUrl} image block(s) with no image`);
  if (noAlt) imageIssues.push(`${noAlt} image(s) without alt text`);
  return {
    c,
    score: q.score,
    missing: q.missing.map((m) => m.label),
    lessons: st.lesson_count,
    minutes: st.total_minutes,
    enrolled,
    completed,
    imageIssues,
    overlaps: [],
    suggestion: '',
    why: '',
  };
});

// Overlaps: same subject and similar titles/tags.
for (const a of rows) {
  for (const b of rows) {
    if (a === b) continue;
    const sameSubject = a.c.subject_id && a.c.subject_id === b.c.subject_id;
    const sim = jaccard(words(`${a.c.title} ${(a.c.tags || []).join(' ')}`), words(`${b.c.title} ${(b.c.tags || []).join(' ')}`));
    if ((sameSubject && sim >= 0.34) || sim >= 0.5) a.overlaps.push(b.c.title);
  }
}

for (const r of rows) {
  if (r.lessons === 0) {
    r.suggestion = 'Retire (unpublish)';
    r.why = 'no lessons';
  } else if (r.overlaps.length && r.score < QUALITY_PUBLISH_MIN) {
    r.suggestion = 'Merge';
    r.why = `overlaps ${r.overlaps.join(', ')} and is below the bar`;
  } else if (r.score >= QUALITY_PUBLISH_MIN) {
    r.suggestion = 'Keep';
    r.why = 'meets the bar';
  } else if (r.lessons < 5) {
    r.suggestion = 'Improve or retire';
    r.why = `only ${r.lessons} lesson(s)`;
  } else {
    r.suggestion = 'Improve';
    r.why = `score ${r.score} — finish the missing items`;
  }
}

const catName = (id?: string) => (id && lib.catById.get(id)?.name) || '—';
const subName = (id?: string) => (id && lib.subById.get(id)?.name) || '—';
rows.sort((a, b) => catName(a.c.category_id).localeCompare(catName(b.c.category_id)) || a.score - b.score);

const today = new Date().toISOString().slice(0, 10);
const counts = rows.reduce<Record<string, number>>((m, r) => ((m[r.suggestion] = (m[r.suggestion] || 0) + 1), m), {});
const missingTally = new Map<string, number>();
for (const r of rows) for (const m of r.missing) missingTally.set(m, (missingTally.get(m) || 0) + 1);

const md: string[] = [];
md.push('# Course audit');
md.push('');
md.push(`Generated ${today} by \`backend/scripts/course-audit.ts\` from ${dbPath ? `the store at \`${path.basename(dbPath)}\` (enrolments are real)` : 'the courses that ship with the codebase (no learner data — run it against the live db.json for enrolments)'}.`);
md.push('');
md.push(`**${rows.length} courses.** Quality bar: ${QUALITY_PUBLISH_MIN}/100. Suggestions: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(' · ')}.`);
md.push('');
md.push('> Suggestions only. Nothing is merged or retired until the owner decides course by course (COURSE_LIBRARY_PLAN.md §12.4). Retire means unpublish — nothing is deleted.');
md.push('');
md.push('## What is missing most often');
md.push('');
md.push('| Missing item | Courses |');
md.push('|---|---|');
for (const [k, v] of [...missingTally.entries()].sort((a, b) => b[1] - a[1])) md.push(`| ${k} | ${v} |`);
md.push('');
md.push('## Every course');
md.push('');
md.push(`| Course | Category › Subject | Score | Lessons | Hours | ${dbPath ? 'Enrolled / done | ' : ''}Suggestion | Why |`);
md.push(`|---|---|---|---|---|${dbPath ? '---|' : ''}---|---|`);
for (const r of rows) {
  md.push(
    `| ${r.c.title} | ${catName(r.c.category_id)} › ${subName(r.c.subject_id)} | ${r.score} | ${r.lessons} | ${(r.minutes / 60).toFixed(1)} | ${dbPath ? `${r.enrolled} / ${r.completed} | ` : ''}**${r.suggestion}** | ${r.why} |`
  );
}
md.push('');
md.push('## Overlaps to decide');
md.push('');
const pairs = new Set<string>();
for (const r of rows) for (const o of r.overlaps) pairs.add([r.c.title, o].sort().join(' ↔ '));
if (pairs.size) for (const p of pairs) md.push(`- ${p}`);
else md.push('- None found.');
md.push('');
md.push('## Subjects with more than one course');
md.push('');
md.push('Read these side by side: two courses in one subject should differ in level or purpose, or be merged.');
md.push('');
const bySubject = new Map<string, Row[]>();
for (const r of rows) {
  const k = r.c.subject_id || '';
  if (!k) continue;
  bySubject.set(k, [...(bySubject.get(k) || []), r]);
}
for (const [k, list] of bySubject) {
  if (list.length < 2) continue;
  md.push(`- **${subName(k)}**: ${list.map((r) => `${r.c.title} (${r.c.level}, ${r.score})`).join(' · ')}`);
}
md.push('');
md.push('## Images');
md.push('');
for (const r of rows) if (r.imageIssues.length) md.push(`- **${r.c.title}** — ${r.imageIssues.join('; ')}`);
md.push('');
md.push('## Missing items per course');
md.push('');
for (const r of rows) {
  if (!r.missing.length) continue;
  md.push(`- **${r.c.title}** (${r.score}): ${r.missing.join('; ')}`);
}
md.push('');

fs.writeFileSync(outPath, md.join('\n'), 'utf-8');
console.log(`course-audit: ${rows.length} courses -> ${outPath}`);

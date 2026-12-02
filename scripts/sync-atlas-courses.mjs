// Rewrites the atlas course list (and the course stat) from the live catalogue, so the
// TiEEdu Book and /everything never print a stale course count, title or level.
//   node scripts/sync-atlas-courses.mjs [--from <url>] [--check]
// --check: exit 1 if the atlas differs from the live catalogue (no changes written).
// Reads the public /api/courses list only; no account or personal data is involved.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ATLAS = path.join(here, '..', 'frontend', 'src', 'lib', 'atlas', 'tieeduAtlas.ts');
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const base = (arg('--from') || 'https://tieedu.in').replace(/\/$/, '');
const check = process.argv.includes('--check');

async function liveCourses() {
  const out = [];
  for (let page = 1; page < 20; page++) {
    const r = await fetch(`${base}/api/courses?page=${page}`, { headers: { 'User-Agent': 'tieedu-atlas-sync' } });
    if (!r.ok) throw new Error(`${base}/api/courses?page=${page}: HTTP ${r.status}`);
    const j = await r.json();
    out.push(...(j.courses || []));
    if (!j.has_more) {
      if (typeof j.total === 'number' && j.total !== out.length) throw new Error(`catalogue says ${j.total} courses, read ${out.length}`);
      return out;
    }
  }
  throw new Error('too many pages');
}

const q = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const line = (c) =>
  `    { slug: ${q(c.slug)}, title: ${q(c.title)}, branch: ${q(c.branch)}, level: ${q(c.level)}, hours: ${Number(c.estimated_hours) || 0}, priceInr: ${c.price_inr ? Number(c.price_inr) : 'null'}, certificate: ${q(c.certificate_tier)} },`;

const live = await liveCourses();
const free = live.filter((c) => !c.price_inr).sort((a, b) => a.title.localeCompare(b.title));
const paid = live.filter((c) => c.price_inr).sort((a, b) => a.price_inr - b.price_inr || a.title.localeCompare(b.title));
const block = `  courses: [\n    // Free (${free.length}) — synced from ${base}/api/courses by scripts/sync-atlas-courses.mjs\n${free.map(line).join('\n')}\n    // Paid (${paid.length})\n${paid.map(line).join('\n')}\n  ],`;

const src = fs.readFileSync(ATLAS, 'utf8');
const crlf = src.includes('\r\n');
const text = src.replace(/\r\n/g, '\n');
const start = text.indexOf('  courses: [\n');
const end = text.indexOf('\n  ],', start);
if (start < 0 || end < 0) throw new Error('courses block not found in the atlas');
let next = text.slice(0, start) + block + text.slice(end + '\n  ],'.length);
next = next.replace(/(\{ id: 'courses', label: 'Courses', value: )'\d+'/, `$1'${live.length}'`);

if (next === text) {
  console.log(`atlas courses match the live catalogue (${live.length}: ${free.length} free, ${paid.length} paid)`);
  process.exit(0);
}
if (check) {
  console.error(`atlas courses differ from the live catalogue (${live.length}: ${free.length} free, ${paid.length} paid). Run: node scripts/sync-atlas-courses.mjs`);
  process.exit(1);
}
fs.writeFileSync(ATLAS, crlf ? next.replace(/\n/g, '\r\n') : next);
console.log(`atlas courses synced: ${live.length} (${free.length} free, ${paid.length} paid)`);

/**
 * Adds the three authors of "Design Thinking and Agile Methodology" to a store
 * and links them to the course, in byline order.
 *
 *   npx ts-node --transpile-only scripts/add-design-thinking-authors.ts path/to/db.json [--write]
 *
 * Without --write it only prints what it would do. Authors are added UNVERIFIED
 * with no consent date (they will not show publicly). An admin then records each
 * author's consent date and verifies them in Admin → Course library → Authors.
 * An author whose id already exists is left untouched. Stop the backend before
 * running with --write, or the running server may overwrite the change.
 */
import fs from 'fs';
import path from 'path';
import { DESIGN_THINKING_AUTHORS } from '../src/data/designThinkingCourse/authors';
import { DESIGN_THINKING_COURSE_SLUG } from '../src/data/designThinkingCourse';

const file = process.argv[2];
const write = process.argv.includes('--write');
if (!file) {
  console.error('usage: add-design-thinking-authors.ts path/to/db.json [--write]');
  process.exit(1);
}
const dbPath = path.resolve(file);
const db = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));
if (!Array.isArray(db.instructors)) db.instructors = [];

const now = new Date().toISOString();
for (const a of DESIGN_THINKING_AUTHORS) {
  if (db.instructors.some((i: any) => i.id === a.id)) {
    console.log(`exists: ${a.name}`);
    continue;
  }
  db.instructors.push({ ...a, photo_url: '', verified: false, consent_at: null, created_at: now });
  console.log(`add:    ${a.name} (unverified)`);
}

const course = (db.courses || []).find((c: any) => c.slug === DESIGN_THINKING_COURSE_SLUG);
if (!course) {
  console.log('course not in this store yet — start the backend once so the seed installs it, then rerun');
} else {
  course.author_ids = DESIGN_THINKING_AUTHORS.map((a) => a.id);
  course.instructor_id = course.author_ids[0];
  console.log(`link:   ${course.title} → ${course.author_ids.join(', ')}`);
}

if (write) {
  fs.copyFileSync(dbPath, `${dbPath}.bak-${Date.now()}`);
  fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
  console.log('written (backup saved next to the file)');
} else {
  console.log('dry run — add --write to save');
}

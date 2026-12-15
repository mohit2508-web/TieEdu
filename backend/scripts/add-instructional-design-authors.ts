/**
 * Adds the four authors of "Instructional Design & Learner Experience Design"
 * to a store and links them to the course, in byline order.
 *
 *   npx ts-node --transpile-only scripts/add-instructional-design-authors.ts path/to/db.json [--write] [--refresh]
 *
 * Without --write it only prints what it would do. New authors are added
 * UNVERIFIED with no consent date (they will not show publicly). An admin then
 * records each author's consent date and verifies them in Admin → Course
 * library → Authors. An author who already exists is left untouched, unless
 * --refresh is given: then their title, bios and credentials are replaced with
 * the ones in authors.ts (photo, verification and consent are kept). Stop the
 * backend before running with --write, or the running server may overwrite
 * the change.
 */
import fs from 'fs';
import path from 'path';
import { INSTRUCTIONAL_DESIGN_AUTHORS } from '../src/data/instructionalDesignCourse/authors';
import { INSTRUCTIONAL_DESIGN_COURSE_SLUG } from '../src/data/instructionalDesignCourse/helpers';

const file = process.argv[2];
const write = process.argv.includes('--write');
const refresh = process.argv.includes('--refresh');
if (!file) {
  console.error('usage: add-instructional-design-authors.ts path/to/db.json [--write] [--refresh]');
  process.exit(1);
}
const dbPath = path.resolve(file);
const db = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));
if (!Array.isArray(db.instructors)) db.instructors = [];

const now = new Date().toISOString();
for (const a of INSTRUCTIONAL_DESIGN_AUTHORS) {
  const existing = db.instructors.find((i: any) => i.id === a.id);
  if (existing) {
    if (refresh) {
      Object.assign(existing, { title: a.title, short_bio: a.short_bio, bio: a.bio, credentials: a.credentials });
      console.log(`refresh: ${a.name} (photo, verification and consent kept)`);
    } else {
      console.log(`exists:  ${a.name}`);
    }
    continue;
  }
  db.instructors.push({ ...a, photo_url: '', verified: false, consent_at: null, created_at: now });
  console.log(`add:     ${a.name} (unverified)`);
}

const course = (db.courses || []).find((c: any) => c.slug === INSTRUCTIONAL_DESIGN_COURSE_SLUG);
if (!course) {
  console.log('course not in this store yet: start the backend once so the seed installs it, then rerun');
} else {
  course.author_ids = INSTRUCTIONAL_DESIGN_AUTHORS.map((a) => a.id);
  course.instructor_id = course.author_ids[0];
  console.log(`link:    ${course.title} → ${course.author_ids.join(', ')}`);
}

if (write) {
  fs.copyFileSync(dbPath, `${dbPath}.bak-${Date.now()}`);
  fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
  console.log('written (backup saved next to the file)');
} else {
  console.log('dry run: add --write to save');
}

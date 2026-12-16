// Authors of the book-based courses (Design Thinking and Agile; Instructional
// Design & LXD), installed at load time so no one has to run a script on the
// server. Additive and idempotent:
//
//   - every author of either book is added once if missing, UNVERIFIED and
//     without a consent date, so they stay off public pages until an admin
//     records consent;
//   - authors in OWNER_APPROVED (the owner supplied their profile, photo and
//     signature for publication) are marked verified with a consent date, get
//     their bundled portrait when they have none, and their profile is
//     refreshed once to the newest version;
//   - each book course gets its byline when it has none.
//
// Version-gated by `book_authors_version`, so an admin's later edits (hiding an
// author, a new photo, a new bio) are never overwritten. The portrait file is
// copied into the upload folder whenever it is missing, so a fresh server or a
// wiped upload folder still serves it.
import fs from 'fs';
import path from 'path';
import type { Instructor } from './db';
import { DESIGN_THINKING_AUTHORS } from './designThinkingCourse/authors';
import { INSTRUCTIONAL_DESIGN_AUTHORS } from './instructionalDesignCourse/authors';
import { AUTHOR_PHOTO_DIR, authorPhotoUrlFor } from '../lib/authorPhotos';

export const BOOK_AUTHORS_VERSION = 1;

const ASSET_DIR = path.join(__dirname, '../../assets/authors');

/** Owner-approved for public listing, with the bundled portrait to use. */
export const OWNER_APPROVED: Record<string, { consent_at: string; photo_asset: string; photo_name: string }> = {
  'inst-purandar-sengupta': {
    consent_at: '2026-12-16T00:00:00.000Z',
    photo_asset: 'purandar-sengupta.jpg',
    // Must match AUTHOR_PHOTO_NAME_RE so the public photo route serves it.
    photo_name: 'author-20261216-psengupta.jpg',
  },
};

const BOOK_COURSES: Array<{ slug: string; authorIds: string[] }> = [
  { slug: 'design-thinking-agile', authorIds: DESIGN_THINKING_AUTHORS.map((a) => a.id) },
  { slug: 'instructional-design-lxd', authorIds: INSTRUCTIONAL_DESIGN_AUTHORS.map((a) => a.id) },
];

/** Copy bundled portraits into the upload folder when missing. Never throws. */
export function ensureBundledAuthorPhotos(): void {
  for (const p of Object.values(OWNER_APPROVED)) {
    try {
      const dest = path.join(AUTHOR_PHOTO_DIR, p.photo_name);
      const src = path.join(ASSET_DIR, p.photo_asset);
      if (!fs.existsSync(dest) && fs.existsSync(src)) fs.copyFileSync(src, dest);
    } catch {
      /* a missing portrait falls back to initials; never block loading */
    }
  }
}

/** Returns true when the store changed. */
export function ensureBookAuthors(db: any): boolean {
  ensureBundledAuthorPhotos();
  if ((Number(db.book_authors_version) || 0) >= BOOK_AUTHORS_VERSION) return false;
  if (!Array.isArray(db.instructors)) db.instructors = [];
  const now = new Date().toISOString();

  // Newest profile wins: the Instructional Design list was written later.
  const seeds = new Map<string, (typeof INSTRUCTIONAL_DESIGN_AUTHORS)[number]>();
  for (const a of [...DESIGN_THINKING_AUTHORS, ...INSTRUCTIONAL_DESIGN_AUTHORS]) seeds.set(a.id, a);

  for (const seed of seeds.values()) {
    let row: Instructor | undefined = db.instructors.find((i: Instructor) => i.id === seed.id);
    if (!row) {
      row = { ...seed, photo_url: '', verified: false, consent_at: null, created_at: now } as Instructor;
      db.instructors.push(row);
    }
    const ok = OWNER_APPROVED[seed.id];
    if (ok) {
      Object.assign(row, {
        title: seed.title,
        short_bio: seed.short_bio,
        bio: seed.bio,
        credentials: seed.credentials,
        verified: true,
        consent_at: row.consent_at || ok.consent_at,
        hidden: false,
      });
      if (!row.photo_url) row.photo_url = authorPhotoUrlFor(ok.photo_name);
    }
  }

  for (const bc of BOOK_COURSES) {
    const course = (db.courses || []).find((c: any) => c && c.slug === bc.slug);
    if (!course) continue;
    if (!Array.isArray(course.author_ids) || course.author_ids.length === 0) course.author_ids = [...bc.authorIds];
    if (!course.instructor_id) course.instructor_id = course.author_ids[0];
  }

  db.book_authors_version = BOOK_AUTHORS_VERSION;
  return true;
}

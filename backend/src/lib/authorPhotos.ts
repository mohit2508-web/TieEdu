// ============================================================================
// Author portrait storage (COURSE_LIBRARY_PLAN.md §2.3, §5.7).
//
// Same convention as course covers (courseAdmin.routes.ts): server-generated
// names, an allow-list of image extensions, a size cap, and a public serve route
// whose name pattern is re-checked so a crafted name cannot leave the folder.
// Portraits must be at least 400x400 (600x600 recommended) so the 128px author
// page avatar stays sharp; sizes the header reader cannot read are allowed.
// ============================================================================

import fs from 'fs';
import path from 'path';
import multer from 'multer';
import type { Request } from 'express';

export const AUTHOR_PHOTO_DIR = path.join(__dirname, '../../uploads/author-photos');
fs.mkdirSync(AUTHOR_PHOTO_DIR, { recursive: true });

const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
export const AUTHOR_PHOTO_NAME_RE = /^author-[0-9]+-[a-z0-9]{4,10}\.(jpg|jpeg|png|webp)$/;
export const AUTHOR_PHOTO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};
export const AUTHOR_PHOTO_MIN = 400;

export const authorPhotoUrlFor = (storedName: string) => `/api/authors/photo/${encodeURIComponent(storedName)}`;

/** The stored name inside a photo_url we issued, or null for any other URL. */
export function ownAuthorPhotoName(url: string | undefined | null): string | null {
  const name = String(url || '').split('/').pop() || '';
  return AUTHOR_PHOTO_NAME_RE.test(name) && String(url).startsWith('/api/authors/photo/') ? name : null;
}

export const authorPhotoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, AUTHOR_PHOTO_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      cb(null, `author-${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ALLOWED_EXT.has(ext) ? ext : '.jpg'}`);
    },
  }),
  fileFilter: (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (file.mimetype.startsWith('image/') && ALLOWED_EXT.has(ext)) cb(null, true);
    else cb(new Error('ONLY_JPG_PNG_WEBP'));
  },
  limits: { fileSize: 4 * 1024 * 1024 },
}).single('file');

import { Router, Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import { loadDb, safeSaveDb } from '../data/db';
import { appendAudit } from '../store/audit';
import { EventError, deleteEvent, eventsOf, publicEvents, saveEvent } from '../lib/events';

/**
 * TiEEdu events for /events (lib/events.ts).
 *   GET /api/events                 published events, by date
 *   GET /api/events/media/:name     uploaded speaker photos and covers
 * Admin (/api/admin/events, behind requireAdmin):
 *   GET / · POST / · PUT /:slug · DELETE /:slug · POST /media (one image, field "file")
 */
export const eventsRouter = Router();
export const eventsAdminRouter = Router();

const fail = (res: Response, e: unknown) => {
  if (e instanceof EventError) return res.status(e.status).json({ error: e.message });
  console.error('[events]', e);
  return res.status(500).json({ error: 'Something went wrong' });
};

const MEDIA_DIR = path.join(__dirname, '../../uploads/events');
const NAME_RE = /^ev-\d+-[a-f0-9]{8}\.(jpg|png|webp)$/;
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => { fs.mkdirSync(MEDIA_DIR, { recursive: true }); cb(null, MEDIA_DIR); },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase().replace('.jpeg', '.jpg');
      cb(null, `ev-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${['.jpg', '.png', '.webp'].includes(ext) ? ext : '.jpg'}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (/^image\/(jpeg|png|webp)$/.test(file.mimetype) && ['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) cb(null, true);
    else cb(new Error('Use a JPG, PNG or WebP photo.'));
  },
}).single('file');

eventsRouter.get('/', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'public, max-age=60');
  res.json({ events: publicEvents(loadDb()) });
});

eventsRouter.get('/media/:name', (req: Request, res: Response) => {
  if (!NAME_RE.test(req.params.name)) return res.status(404).end();
  const file = path.join(MEDIA_DIR, req.params.name);
  if (!fs.existsSync(file)) return res.status(404).end();
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(file);
});

// ---- admin
eventsAdminRouter.get('/', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ events: eventsOf(loadDb()).slice().sort((a, b) => b.start.localeCompare(a.start)) });
});

eventsAdminRouter.post('/media', (req: Request, res: Response) => {
  upload(req, res, (err: any) => {
    if (err) return res.status(400).json({ error: err.message || 'Upload failed' });
    const f = (req as any).file;
    if (!f) return res.status(400).json({ error: 'Choose a photo.' });
    res.status(201).json({ url: `/api/events/media/${f.filename}` });
  });
});

eventsAdminRouter.post('/', (req: Request, res: Response) => {
  const db = loadDb();
  try {
    const ev = saveEvent(db, req.body || {});
    void appendAudit(db, { actor: req.userId!, action: 'events.create', detail: ev.slug }).catch(() => undefined);
    safeSaveDb(db);
    res.status(201).json({ event: ev });
  } catch (e) { fail(res, e); }
});

eventsAdminRouter.put('/:slug', (req: Request, res: Response) => {
  const db = loadDb();
  try {
    const ev = saveEvent(db, req.body || {}, req.params.slug);
    void appendAudit(db, { actor: req.userId!, action: 'events.update', detail: ev.slug }).catch(() => undefined);
    safeSaveDb(db);
    res.json({ event: ev });
  } catch (e) { fail(res, e); }
});

eventsAdminRouter.delete('/:slug', (req: Request, res: Response) => {
  const db = loadDb();
  try {
    deleteEvent(db, req.params.slug);
    void appendAudit(db, { actor: req.userId!, action: 'events.delete', detail: req.params.slug }).catch(() => undefined);
    safeSaveDb(db);
    res.json({ ok: true });
  } catch (e) { fail(res, e); }
});

import { Router, Request, Response, RequestHandler } from 'express';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { publicGalleryItem } from '../agentkit/kit';
import { GalleryError, GalleryStore, galleryStore, publishItem, remixItem, reportItem, reviewItem, toggleLike } from '../agentkit/galleryStore';

/**
 * The Agent Gallery (plan §17, phase D).
 *   GET    /api/gallery?world=&sort=new|popular&q=   published agents (anyone)
 *   GET    /api/gallery/mine                         my published agents and their status (signed in)
 *   GET    /api/gallery/:id                          one published agent (anyone; the owner also sees it in review)
 *   POST   /api/gallery                              publish or re-publish one of my agents (signed in) → waits for review
 *   DELETE /api/gallery/:id                          take mine down
 *   POST   /api/gallery/:id/like                     like / unlike (signed in)
 *   POST   /api/gallery/:id/remix                    count a remix (the copy is made in the browser)
 *   POST   /api/gallery/:id/report                   report it; 3 reports hide it until reviewed
 *   GET    /api/gallery/admin/queue                  admins: what waits for review
 *   POST   /api/gallery/admin/:id/review             admins: { approve, reason? }
 */

function ipLimit(perMinute: number): RequestHandler {
  const buckets = new Map<string, { n: number; reset: number }>();
  return (req, res, next) => {
    const key = `${req.ip}|${req.path}`;
    const t = Date.now();
    const b = buckets.get(key);
    if (!b || b.reset < t) {
      if (buckets.size > 5000) buckets.clear();
      buckets.set(key, { n: 1, reset: t + 60_000 });
      return next();
    }
    if (++b.n > perMinute) return res.status(429).json({ error: 'Too many tries. Wait a minute.' });
    next();
  };
}

export function createGalleryRouter(opts: { auth?: RequestHandler; admin?: RequestHandler[]; store?: () => GalleryStore; limits?: boolean } = {}) {
  const router = Router();
  const store = opts.store || galleryStore;
  const auth = opts.auth || requireAuth;
  const admin = opts.admin || [requireAuth, requireAdmin];
  const pass: RequestHandler = (_q, _s, n) => n();
  const lim = (n: number) => (opts.limits === false ? pass : ipLimit(n));
  const route = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    fn(req, res).catch((e: any) => {
      if (e instanceof GalleryError) return res.status(e.status).json({ error: e.message });
      console.error('[gallery]', e?.message || e);
      res.status(500).json({ error: 'That did not work. Try again.' });
    });
  };
  const uid = (req: Request) => String(req.userId);
  const mine = (g: any) => ({ ...publicGalleryItem(g), status: g.status, reject_reason: g.reject_reason, source_id: g.source_id });

  router.get('/', lim(120), route(async (req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=30');
    const sort = req.query.sort === 'popular' ? 'popular' : 'new';
    const items = await store().listPublished({ world: typeof req.query.world === 'string' ? req.query.world : undefined, sort, q: typeof req.query.q === 'string' ? req.query.q.slice(0, 60) : undefined, limit: 60 });
    res.json({ items: items.map(publicGalleryItem) });
  }));
  router.get('/mine', auth, route(async (req, res) => res.json({ items: (await store().listMine(uid(req))).map(mine) })));
  router.get('/admin/queue', ...admin, route(async (_req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ items: (await store().listQueue()).map((g) => ({ ...mine(g), flags: g.flags, reports: g.reports })) });
  }));
  router.post('/admin/:id/review', ...admin, route(async (req, res) => res.json({ item: mine(await reviewItem(store(), req.params.id, !!req.body?.approve, req.body?.reason)) })));
  router.get('/:id', lim(240), route(async (req, res) => {
    const g = await store().get(req.params.id);
    if (!g || g.status !== 'published') throw new GalleryError(404, 'This agent is not in the gallery.');
    res.json({ item: publicGalleryItem(g) });
  }));
  router.post('/', auth, route(async (req, res) => res.status(201).json({ item: mine(await publishItem(store(), uid(req), req.body)) })));
  router.delete('/:id', auth, route(async (req, res) => {
    const g = await store().get(req.params.id);
    if (!g || g.user_id !== uid(req)) throw new GalleryError(404, 'Not found.');
    await store().remove(g.id);
    res.status(204).end();
  }));
  router.post('/:id/like', auth, route(async (req, res) => res.json(await toggleLike(store(), req.params.id, uid(req)))));
  router.post('/:id/remix', lim(30), route(async (req, res) => res.json({ item: publicGalleryItem(await remixItem(store(), req.params.id)) })));
  router.post('/:id/report', lim(10), route(async (req, res) => res.json(await reportItem(store(), req.params.id))));
  return router;
}

export const galleryRouter = createGalleryRouter();

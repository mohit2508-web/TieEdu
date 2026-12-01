import { Router, Request, Response, RequestHandler } from 'express';
import { sharingAllowed } from '../agentkit/labStore';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { StoreError, StoreStore, ownListing, publicListing, requestQuote, reviewListing, storeStore, submitListing, updateDeal, type StoreDeps } from '../agentkit/storeListings';
import { projectStore } from '../agentkit/projectStore';
import { gradeStore } from '../agentkit/gradeStore';
import { galleryStore } from '../agentkit/galleryStore';

/**
 * The TiEEdu Agent Store (plan §17, phase E). Not the TiE Coins store (routes/store.routes.ts).
 *   GET    /api/agent-store/listings?category=&kind=&q=      listed agents (anyone)
 *   GET    /api/agent-store/listings/:id                     one listed agent (anyone)
 *   POST   /api/agent-store/listings/:id/request             "Request this agent" (anyone; TiEEdu sees it, the maker sees only a count)
 *   GET    /api/agent-store/mine                             my listings: status and request counts (signed in)
 *   POST   /api/agent-store/listings                         list or update an agent { kind, source_id, title, ... } (signed in) → review
 *   DELETE /api/agent-store/listings/:id                     withdraw mine
 *   GET    /api/agent-store/admin/listings?status=           admins
 *   POST   /api/agent-store/admin/listings/:id/review        admins: { action: approve | reject | pause, reason? }
 *   GET    /api/agent-store/admin/requests                   admins: the deals pipeline
 *   PATCH  /api/agent-store/admin/requests/:id               admins: { status?, notes? }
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
    if (++b.n > perMinute) return res.status(429).json({ error: 'Too many requests. Wait a minute.' });
    next();
  };
}

export function createAgentStoreRouter(opts: { auth?: RequestHandler; admin?: RequestHandler[]; deps?: () => StoreDeps; limits?: boolean; canShare?: (uid: string) => Promise<boolean> } = {}) {
  const router = Router();
  const canShare = opts.canShare || ((u: string) => sharingAllowed(u));
  const deps = opts.deps || (() => ({ store: storeStore(), projects: projectStore(), grades: gradeStore(), gallery: galleryStore() }));
  const s = (): StoreStore => deps().store;
  const auth = opts.auth || requireAuth;
  const admin = opts.admin || [requireAuth, requireAdmin];
  const pass: RequestHandler = (_q, _r, n) => n();
  const lim = (n: number) => (opts.limits === false ? pass : ipLimit(n));
  const uid = (req: Request) => String(req.userId);
  const route = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    fn(req, res).catch((e: any) => {
      // A bot that filled the hidden field gets a plain "thanks" and nothing is saved.
      if (e instanceof StoreError && e.status === 202) return res.status(201).json({ ok: true });
      if (e instanceof StoreError) return res.status(e.status).json({ error: e.message });
      console.error('[store]', e?.message || e);
      res.status(500).json({ error: 'That did not work. Try again.' });
    });
  };
  const str = (v: unknown) => (typeof v === 'string' && v ? v.slice(0, 60) : undefined);

  router.get('/listings', lim(120), route(async (req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=30');
    const items = await s().listListings({ status: 'listed', category: str(req.query.category), kind: str(req.query.kind), q: str(req.query.q) });
    res.json({ listings: items.map(publicListing) });
  }));
  router.get('/listings/:id', lim(240), route(async (req, res) => {
    const l = await s().getListing(req.params.id);
    if (!l || l.status !== 'listed') throw new StoreError(404, 'This agent is not in the Store.');
    res.json({ listing: publicListing(l) });
  }));
  router.post('/listings/:id/request', lim(5), route(async (req, res) => {
    await requestQuote(s(), req.params.id, req.body);
    res.status(201).json({ ok: true });
  }));
  router.get('/mine', auth, route(async (req, res) => res.json({ listings: (await s().listListings({ userId: uid(req) })).map(ownListing) })));
  router.post('/listings', auth, route(async (req, res) => {
    // A child's agent (kind kid) is listed only after a guardian says yes.
    if (req.body?.kind === 'kid' && !(await canShare(uid(req)))) throw new StoreError(403, 'Ask a grown-up to say yes first. Open your Passport to send them a link.');
    res.status(201).json({ listing: ownListing(await submitListing(deps(), uid(req), req.body)) });
  }));
  router.delete('/listings/:id', auth, route(async (req, res) => {
    const l = await s().getListing(req.params.id);
    if (!l || l.user_id !== uid(req)) throw new StoreError(404, 'Not found.');
    await s().removeListing(l.id);
    res.status(204).end();
  }));

  router.get('/admin/listings', ...admin, route(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const status = str(req.query.status) as any;
    res.json({ listings: (await s().listListings({ status })).map((l) => ({ ...ownListing(l), spec_tools: l.spec.tools, instructions: l.spec.instructions || '' })) });
  }));
  router.post('/admin/listings/:id/review', ...admin, route(async (req, res) => res.json({ listing: ownListing(await reviewListing(s(), req.params.id, req.body?.action, req.body?.reason)) })));
  router.get('/admin/requests', ...admin, route(async (_req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const reqs = await s().listRequests();
    const titles = new Map<string, string>();
    for (const r of reqs) if (!titles.has(r.listing_id)) titles.set(r.listing_id, (await s().getListing(r.listing_id))?.title || '(removed)');
    res.json({ requests: reqs.map((r) => ({ ...r, listing_title: titles.get(r.listing_id) })) });
  }));
  router.patch('/admin/requests/:id', ...admin, route(async (req, res) => res.json({ request: await updateDeal(s(), req.params.id, req.body) })));
  return router;
}

export const agentStoreRouter = createAgentStoreRouter();

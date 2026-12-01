import { Router, Request, Response, RequestHandler } from 'express';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { kidAgentStore } from '../agentkit/kidAgentStore';
import { labStore, LabError, siteCoins } from '../agentkit/labStore';
import { MadeDeps, getMade, listMade, madeQueue, madeStore, myMade, playMade, removeMade, reviewMade, submitMade } from '../agentkit/madeStore';

/**
 * Mission Maker (W4).
 *   GET    /api/missions?world=           community missions (anyone)
 *   GET    /api/missions/mine             my missions and their status (signed in)
 *   GET    /api/missions/:id              one community mission (anyone)
 *   POST   /api/missions                  { id?, world, title, story, picks, goals, safety, agent_id } → checked, waits for review
 *   DELETE /api/missions/:id              delete mine
 *   POST   /api/missions/:id/play         { spec } → scored here (signed in)
 *   GET    /api/missions/admin/queue      admins
 *   POST   /api/missions/admin/:id/review { approve, reason? }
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

const defaultDeps = (): MadeDeps => ({ made: madeStore(), lab: { store: labStore(), agentCount: async (uid) => (await kidAgentStore().list(uid)).length, coins: siteCoins }, agents: kidAgentStore() });

export function createMadeRouter(opts: { auth?: RequestHandler; admin?: RequestHandler[]; deps?: () => MadeDeps; limits?: boolean } = {}) {
  const router = Router();
  const deps = opts.deps || defaultDeps;
  const auth = opts.auth || requireAuth;
  const admin = opts.admin || [requireAuth, requireAdmin];
  const pass: RequestHandler = (_q, _s, n) => n();
  const lim = (n: number) => (opts.limits === false ? pass : ipLimit(n));
  const uid = (req: Request) => String(req.userId);
  const route = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    fn(req, res).catch((e: any) => {
      if (e instanceof LabError) return res.status(e.status).json({ error: e.message });
      console.error('[missions]', e?.message || e);
      res.status(500).json({ error: 'That did not work. Try again.' });
    });
  };
  router.get('/', lim(120), route(async (req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=30');
    res.json(await listMade(deps(), typeof req.query.world === 'string' ? req.query.world : undefined));
  }));
  router.get('/mine', auth, route(async (req, res) => res.json(await myMade(deps(), uid(req)))));
  router.get('/admin/queue', ...admin, route(async (_req, res) => res.json(await madeQueue(deps()))));
  router.post('/admin/:id/review', ...admin, route(async (req, res) => res.json(await reviewMade(deps(), req.params.id, req.body?.approve === true, req.body?.reason))));
  router.get('/:id', lim(240), route(async (req, res) => res.json(await getMade(deps(), req.params.id))));
  router.post('/', auth, lim(10), route(async (req, res) => res.status(201).json(await submitMade(deps(), uid(req), req.body))));
  router.delete('/:id', auth, route(async (req, res) => {
    await removeMade(deps(), uid(req), req.params.id);
    res.status(204).end();
  }));
  router.post('/:id/play', auth, lim(60), route(async (req, res) => res.json(await playMade(deps(), uid(req), req.params.id, req.body))));
  return router;
}

export const madeRouter = createMadeRouter();

import { Router, Request, Response, RequestHandler } from 'express';
import { requireAuth } from '../middleware/auth';
import { kidAgentStore } from '../agentkit/kidAgentStore';
import { labStore, LabError, siteCoins } from '../agentkit/labStore';
import { squadStore } from '../agentkit/squadStore';
import { TownDeps, myTown, setTownJob, townStore } from '../agentkit/townStore';

/**
 * Agent Town for squads (W5).
 *   GET  /api/town/mine        my squad's town today: jobs, holders, scores, level, last week
 *   POST /api/town/mine/job    { job, workspace, name, emoji } or { job, clear: true }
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

const defaultDeps = (): TownDeps => ({ town: townStore(), squads: squadStore(), lab: { store: labStore(), agentCount: async (uid) => (await kidAgentStore().list(uid)).length, coins: siteCoins } });

export function createTownRouter(opts: { auth?: RequestHandler; deps?: () => TownDeps; limits?: boolean } = {}) {
  const router = Router();
  const deps = opts.deps || defaultDeps;
  const auth = opts.auth || requireAuth;
  const pass: RequestHandler = (_q, _s, n) => n();
  const lim = (n: number) => (opts.limits === false ? pass : ipLimit(n));
  const route = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    fn(req, res).catch((e: any) => {
      if (e instanceof LabError) return res.status(e.status).json({ error: e.message });
      console.error('[town]', e?.message || e);
      res.status(500).json({ error: 'That did not work. Try again.' });
    });
  };
  router.get('/mine', auth, lim(60), route(async (req, res) => res.json(await myTown(deps(), String(req.userId)))));
  router.post('/mine/job', auth, lim(20), route(async (req, res) => res.json(await setTownJob(deps(), String(req.userId), req.body))));
  return router;
}

export const townRouter = createTownRouter();

import { Router, Request, Response, RequestHandler } from 'express';
import { requireAuth, optionalAuth } from '../middleware/auth';
import { kidAgentStore } from '../agentkit/kidAgentStore';
import { labStore, LabError, siteCoins } from '../agentkit/labStore';
import { ArenaDeps, arenaStore, currentArena, submitArena } from '../agentkit/arenaStore';

/**
 * The Weekly Arena (W3).
 *   GET  /api/arena/current            this week's scenario and board (anyone); my entry and last week when signed in
 *   POST /api/arena/current/entry      { scenario, workspace } → scored on secret days (signed in)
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

const defaultDeps = (): ArenaDeps => ({ arena: arenaStore(), lab: { store: labStore(), agentCount: async (uid) => (await kidAgentStore().list(uid)).length, coins: siteCoins } });

export function createArenaRouter(opts: { auth?: RequestHandler; optional?: RequestHandler; deps?: () => ArenaDeps; limits?: boolean } = {}) {
  const router = Router();
  const deps = opts.deps || defaultDeps;
  const auth = opts.auth || requireAuth;
  const optional = opts.optional || optionalAuth;
  const pass: RequestHandler = (_q, _s, n) => n();
  const lim = (n: number) => (opts.limits === false ? pass : ipLimit(n));
  const route = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    fn(req, res).catch((e: any) => {
      if (e instanceof LabError) return res.status(e.status).json({ error: e.message });
      console.error('[arena]', e?.message || e);
      res.status(500).json({ error: 'That did not work. Try again.' });
    });
  };
  router.get('/current', lim(120), optional, route(async (req, res) => res.json(await currentArena(deps(), req.userId ? String(req.userId) : null))));
  router.post('/current/entry', auth, lim(10), route(async (req, res) => res.json(await submitArena(deps(), String(req.userId), req.body))));
  return router;
}

export const arenaRouter = createArenaRouter();

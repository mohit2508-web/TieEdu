import { Router, Request, Response, RequestHandler } from 'express';
import { requireAuth, optionalAuth } from '../middleware/auth';
import { kidAgentStore } from '../agentkit/kidAgentStore';
import { labStore, LabError, siteCoins } from '../agentkit/labStore';
import { squadStore } from '../agentkit/squadStore';
import { ContestDeps, contestStore, currentJam, currentTeamArena, submitContest } from '../agentkit/contestStore';

/**
 * Team contests for squads (W5).
 *   GET  /api/contests/team-arena          this week's team scenario and squad board (anyone); my squad's entry when signed in
 *   POST /api/contests/team-arena/entry    { scenario, members: [{ name, workspace }], routes } → scored on secret days
 *   GET  /api/contests/jam                 the Agent Jam: weekend, surprise scenario (while open), board, showcase
 *   POST /api/contests/jam/entry           same body, only while the Jam is open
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

const defaultDeps = (): ContestDeps => ({ contest: contestStore(), squads: squadStore(), lab: { store: labStore(), agentCount: async (uid) => (await kidAgentStore().list(uid)).length, coins: siteCoins } });

export function createContestsRouter(opts: { auth?: RequestHandler; optional?: RequestHandler; deps?: () => ContestDeps; limits?: boolean } = {}) {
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
      console.error('[contests]', e?.message || e);
      res.status(500).json({ error: 'That did not work. Try again.' });
    });
  };
  const who = (req: Request) => (req.userId ? String(req.userId) : null);
  router.get('/team-arena', lim(120), optional, route(async (req, res) => res.json(await currentTeamArena(deps(), who(req)))));
  router.post('/team-arena/entry', auth, lim(10), route(async (req, res) => res.json(await submitContest(deps(), 'tarena', String(req.userId), req.body))));
  router.get('/jam', lim(120), optional, route(async (req, res) => res.json(await currentJam(deps(), who(req)))));
  router.post('/jam/entry', auth, lim(10), route(async (req, res) => res.json(await submitContest(deps(), 'jam', String(req.userId), req.body))));
  return router;
}

export const contestsRouter = createContestsRouter();

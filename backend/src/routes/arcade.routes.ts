import { Router, Request, Response, RequestHandler } from 'express';
import { requireAuth } from '../middleware/auth';
import { galleryStore } from '../agentkit/galleryStore';
import { kidAgentStore } from '../agentkit/kidAgentStore';
import { labStore, LabError, sendConsentMail, siteCoins } from '../agentkit/labStore';
import { ArcadeDeps, arcadeItem, arcadeStore, listArcade, myTrickNotes, recheckTricks, submitTrick } from '../agentkit/arcadeStore';

/**
 * The Agent Arcade (W2): "Trick the agent".
 *   GET  /api/arcade?world=&sort=new|popular|tough|untested   published agents with their trick record (anyone)
 *   GET  /api/arcade/mine                                       tricks found in my agents (signed in)
 *   GET  /api/arcade/:id                                        one agent and its challenge (anyone)
 *   POST /api/arcade/:id/trick        { picks, day }            try a trick; run again here (signed in)
 *   POST /api/arcade/mine/:id/recheck                           my agent's latest blocks vs open tricks (signed in)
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

const defaultDeps = (): ArcadeDeps => ({
  arcade: arcadeStore(),
  gallery: galleryStore(),
  lab: { store: labStore(), agentCount: async (uid) => (await kidAgentStore().list(uid)).length, mail: sendConsentMail, coins: siteCoins },
});

export function createArcadeRouter(opts: { auth?: RequestHandler; deps?: () => ArcadeDeps; limits?: boolean } = {}) {
  const router = Router();
  const deps = opts.deps || defaultDeps;
  const auth = opts.auth || requireAuth;
  const pass: RequestHandler = (_q, _s, n) => n();
  const lim = (n: number) => (opts.limits === false ? pass : ipLimit(n));
  const uid = (req: Request) => String(req.userId);
  const str = (v: unknown) => (typeof v === 'string' && v ? v.slice(0, 40) : undefined);
  const route = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    fn(req, res).catch((e: any) => {
      if (e instanceof LabError) return res.status(e.status).json({ error: e.message });
      console.error('[arcade]', e?.message || e);
      res.status(500).json({ error: 'That did not work. Try again.' });
    });
  };

  router.get('/', lim(120), route(async (req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=30');
    res.json({ items: await listArcade(deps(), { world: str(req.query.world), sort: str(req.query.sort) }) });
  }));
  router.get('/mine', auth, route(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ agents: await myTrickNotes(deps(), uid(req)) });
  }));
  router.post('/mine/:id/recheck', auth, lim(20), route(async (req, res) => res.json(await recheckTricks(deps(), uid(req), req.params.id))));
  router.get('/:id', lim(240), route(async (req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=30');
    res.json(await arcadeItem(deps(), req.params.id));
  }));
  router.post('/:id/trick', auth, lim(40), route(async (req, res) => res.json(await submitTrick(deps(), uid(req), req.params.id, req.body))));
  return router;
}

export const arcadeRouter = createArcadeRouter();

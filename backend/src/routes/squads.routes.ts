import { Router, Request, Response, RequestHandler } from 'express';
import { requireAuth } from '../middleware/auth';
import { kidAgentStore } from '../agentkit/kidAgentStore';
import { labStore, LabError } from '../agentkit/labStore';
import { kidAgentStore as agentsStore } from '../agentkit/kidAgentStore';
import { SquadDeps, borrowAgent, squadTeamUps, createSquad, joinSquad, leaveSquad, mySquad, newSquadCode, sendSquadMessage, squadStore } from '../agentkit/squadStore';

/**
 * Squads (W4), signed in only.
 *   GET  /api/squads/mine            my squad (or none) and name choices
 *   POST /api/squads                 { name, emoji } make a squad
 *   POST /api/squads/join            { code }
 *   POST /api/squads/mine/leave
 *   POST /api/squads/mine/message    { msg } a preset message
 *   POST /api/squads/mine/code       a new invite code (the maker only)
 *   GET  /api/squads/mine/teamups    team missions my agent and a friend's could win together
 *   POST /api/squads/mine/borrow     { key } a copy of a squad-mate's agent into My Agents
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

const defaultDeps = (): SquadDeps => ({ squads: squadStore(), lab: { store: labStore(), agentCount: async (uid) => (await kidAgentStore().list(uid)).length }, agents: agentsStore() });

export function createSquadsRouter(opts: { auth?: RequestHandler; deps?: () => SquadDeps; limits?: boolean } = {}) {
  const router = Router();
  const deps = opts.deps || defaultDeps;
  const pass: RequestHandler = (_q, _s, n) => n();
  const lim = (n: number) => (opts.limits === false ? pass : ipLimit(n));
  router.use(opts.auth || requireAuth);
  const uid = (req: Request) => String(req.userId);
  const route = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    fn(req, res).catch((e: any) => {
      if (e instanceof LabError) return res.status(e.status).json({ error: e.message });
      console.error('[squads]', e?.message || e);
      res.status(500).json({ error: 'That did not work. Try again.' });
    });
  };
  router.get('/mine', route(async (req, res) => res.json(await mySquad(deps(), uid(req)))));
  router.post('/', lim(10), route(async (req, res) => res.json(await createSquad(deps(), uid(req), req.body))));
  // Few tries a minute: codes must not be guessed.
  router.post('/join', lim(6), route(async (req, res) => res.json(await joinSquad(deps(), uid(req), req.body))));
  router.post('/mine/leave', lim(10), route(async (req, res) => res.json(await leaveSquad(deps(), uid(req)))));
  router.post('/mine/message', lim(20), route(async (req, res) => res.json(await sendSquadMessage(deps(), uid(req), req.body))));
  router.get('/mine/teamups', route(async (req, res) => res.json(await squadTeamUps(deps(), uid(req)))));
  router.post('/mine/borrow', lim(10), route(async (req, res) => res.json(await borrowAgent(deps(), uid(req), req.body))));
  router.post('/mine/code', lim(5), route(async (req, res) => res.json(await newSquadCode(deps(), uid(req)))));
  return router;
}

export const squadsRouter = createSquadsRouter();

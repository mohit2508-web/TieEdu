import { Router, Request, Response, RequestHandler } from 'express';
import { requireAuth } from '../middleware/auth';
import { displayNameChoices } from '../agentkit/kit';
import { kidAgentStore } from '../agentkit/kidAgentStore';
import { galleryStore } from '../agentkit/galleryStore';
import { arcadeStore } from '../agentkit/arcadeStore';
import { shieldScore } from '../agentkit/kit';
import {
  LabDeps,
  LabError,
  approveConsent,
  consentInfo,
  labMe,
  labStore,
  mergeDeviceStars,
  recordLabRun,
  recordPrediction,
  recordBench,
  recordTeamRun,
  requestConsent,
  sendConsentMail,
  setProfile,
  setBot,
  buyBotPart,
  siteCoins,
  labCards,
  seasonView,
  summaryByToken,
  startWeeklySummaryScheduler,
} from '../agentkit/labStore';

/**
 * The Agent Lab account (AGENT_LAB_MASTER_PLAN.md W1).
 *   GET  /api/agentlab/me                      profile, stars, XP, level, badges, quests (signed in)
 *   PUT  /api/agentlab/me/profile              { band?, display_name?, avatar? }
 *   POST /api/agentlab/me/consent              { guardian_email } → emails the guardian a link
 *   POST /api/agentlab/me/runs                 { mission_id, spec, work? } → scored here, pays XP once
 *   POST /api/agentlab/me/predict              { mission_id, choice } → only the first guess counts
 *   POST /api/agentlab/me/bench                { mission_id, workspace, cases } → Maker Test Bench, run here; XP once for a good set
 *   PUT  /api/agentlab/me/bot                  { look } → wear My Bot parts that are open
 *   POST /api/agentlab/me/bot/buy              { part } → buy a coin part with earned TiE Coins
 *   GET  /api/agentlab/me/cards                the card album (ideas, Glitches, my agents)
 *   POST /api/agentlab/me/team-runs           { mission_id, members, routes } → a Team Board run, scored here
 *   GET  /api/agentlab/season                   this season (or the next one); my tier when signed in
 *   POST /api/agentlab/me/merge                { stars: { missionId: n } } → this device's stars (no XP)
 *   GET  /api/agentlab/names                   six safe display names to choose from
 *   GET  /api/agentlab/consent/:token          what the guardian is saying yes to (anyone with the link)
 *   POST /api/agentlab/consent/:token/approve  the guardian says yes { weekly?: true } (weekly summary opt-in)
 *   GET  /api/agentlab/summary/:token           weekly summary on or off (the link in the email)
 *   POST /api/agentlab/summary/:token           { on: boolean }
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

const defaultDeps = (): LabDeps => ({
  store: labStore(),
  agentCount: async (uid) => (await kidAgentStore().list(uid)).length,
  mail: sendConsentMail,
  coins: siteCoins,
  agentCards: async (uid) => {
    const mine = (await galleryStore().listMine(uid)).filter((g) => g.status === 'published');
    const st = await arcadeStore().stats(mine.map((g) => g.id));
    return mine.map((g) => ({ id: g.id, title: g.title, emoji: g.emoji, tint: g.tint, world: g.world, status: g.status, likes: g.likes, remixes: g.remixes, tries: st[g.id].tries, found: st[g.id].found, shield: shieldScore(st[g.id].tries, st[g.id].found) }));
  },
});

export function createAgentLabRouter(opts: { auth?: RequestHandler; deps?: () => LabDeps; limits?: boolean; siteBase?: string } = {}) {
  const router = Router();
  const deps = opts.deps || defaultDeps;
  const auth = opts.auth || requireAuth;
  const pass: RequestHandler = (_q, _s, n) => n();
  const lim = (n: number) => (opts.limits === false ? pass : ipLimit(n));
  const uid = (req: Request) => String(req.userId);
  const site = () => opts.siteBase ?? (process.env.PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://tieedu.in').replace(/\/$/, '');
  const route = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    fn(req, res).catch((e: any) => {
      if (e instanceof LabError) return res.status(e.status).json({ error: e.message });
      console.error('[agentlab]', e?.message || e);
      res.status(500).json({ error: 'That did not work. Try again.' });
    });
  };

  router.get('/names', auth, route(async (req, res) => {
    const seed = `${uid(req)}|${Number(req.query.shuffle) || 0}`;
    res.json({ names: displayNameChoices(seed) });
  }));
  router.get('/me', auth, route(async (req, res) => res.json(await labMe(deps(), uid(req)))));
  router.put('/me/profile', auth, lim(30), route(async (req, res) => res.json(await setProfile(deps(), uid(req), req.body))));
  router.post('/me/consent', auth, lim(5), route(async (req, res) => res.json(await requestConsent(deps(), uid(req), req.body, site()))));
  router.post('/me/runs', auth, lim(90), route(async (req, res) => res.json(await recordLabRun(deps(), uid(req), req.body))));
  router.post('/me/predict', auth, lim(30), route(async (req, res) => res.json(await recordPrediction(deps(), uid(req), req.body))));
  router.post('/me/bench', auth, lim(20), route(async (req, res) => res.json(await recordBench(deps(), uid(req), req.body))));
  router.put('/me/bot', auth, lim(60), route(async (req, res) => res.json(await setBot(deps(), uid(req), req.body))));
  router.post('/me/bot/buy', auth, lim(20), route(async (req, res) => res.json(await buyBotPart(deps(), uid(req), req.body))));
  router.get('/season', route(async (req, res) => res.json({ season: await seasonView(deps(), null) })));
  router.get('/me/cards', auth, route(async (req, res) => res.json(await labCards(deps(), uid(req)))));
  router.post('/me/team-runs', auth, lim(40), route(async (req, res) => res.json(await recordTeamRun(deps(), uid(req), req.body))));
  router.post('/me/merge', auth, lim(10), route(async (req, res) => res.json(await mergeDeviceStars(deps(), uid(req), req.body))));
  router.get('/consent/:token', lim(30), route(async (req, res) => res.json(await consentInfo(deps(), req.params.token))));
  router.post('/consent/:token/approve', lim(10), route(async (req, res) => res.json(await approveConsent(deps(), req.params.token, req.body))));
  router.get('/summary/:token', lim(30), route(async (req, res) => res.json(await summaryByToken(deps(), req.params.token))));
  router.post('/summary/:token', lim(10), route(async (req, res) => res.json(await summaryByToken(deps(), req.params.token, req.body?.on === true))));
  return router;
}

export const agentLabRouter = createAgentLabRouter();
export const startAgentLabSchedulers = () => startWeeklySummaryScheduler(defaultDeps);

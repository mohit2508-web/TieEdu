import { Router, Request, Response, RequestHandler } from 'express';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { LeadError, createLead, leadStore, notifyTeam, updateLead, type LeadStore, type SchoolLead } from '../schools/leads';

/**
 * School leads from /schools (SCHOOLS_LANDING_PAGE_PLAN.md §6).
 *   POST  /api/school-leads             the demo form (anyone; rate limited; hidden bot field)
 *   GET   /api/school-leads/admin       admins: every lead, newest first
 *   PATCH /api/school-leads/admin/:id   admins: { status?, notes? }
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

export function createSchoolLeadsRouter(
  opts: { store?: () => LeadStore; admin?: RequestHandler[]; limits?: boolean; notify?: (l: SchoolLead) => Promise<unknown> } = {},
) {
  const router = Router();
  const s = opts.store || leadStore;
  const admin = opts.admin || [requireAuth, requireAdmin];
  const notify = opts.notify || notifyTeam;
  const pass: RequestHandler = (_q, _r, n) => n();
  const lim = (n: number) => (opts.limits === false ? pass : ipLimit(n));
  const route = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    fn(req, res).catch((e: any) => {
      // A bot that filled the hidden field gets a plain "thanks" and nothing is saved.
      if (e instanceof LeadError && e.status === 202) return res.status(201).json({ ok: true });
      if (e instanceof LeadError) return res.status(e.status).json({ error: e.message });
      console.error('[school-leads]', e?.message || e);
      res.status(500).json({ error: 'That did not work. Try again, or WhatsApp us.' });
    });
  };

  router.post('/', lim(5), route(async (req, res) => {
    const lead = await createLead(s(), req.body);
    // The email must never block or fail the parent's request.
    void Promise.resolve(notify(lead)).catch(() => undefined);
    res.status(201).json({ ok: true });
  }));
  router.get('/admin', ...admin, route(async (_req, res) => res.json({ leads: await s().list() })));
  router.patch('/admin/:id', ...admin, route(async (req, res) => res.json({ lead: await updateLead(s(), req.params.id, req.body) })));
  return router;
}

export const schoolLeadsRouter = createSchoolLeadsRouter();

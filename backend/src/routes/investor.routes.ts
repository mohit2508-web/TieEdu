import { Router, Request, Response, NextFunction } from 'express';
import { loadDb, saveDb } from '../data/db';
import { getPool, isConfigured } from '../db/client';
import { requireAuth } from '../middleware/auth';
import { appendAudit } from '../store/audit';
import { RANGE_KEYS, RangeKey, Viewer, _clearSnapshotCache, buildSnapshot, monthWindow, windowFor } from '../investor/metrics';
import { recordBeacon } from '../investor/reach';
import {
  DEAL_KINDS,
  DEAL_STAGES,
  DEAL_STAGE_LABEL,
  Investor,
  InvestorInputError,
  createDeal,
  createInvestor,
  createUpdate,
  deleteDeal,
  deleteUpdate,
  findInvestorByEmail,
  findInvestorById,
  listDeals,
  listInvestors,
  listUpdates,
  listViews,
  logView,
  updateDeal,
  updateInvestor,
} from '../investor/store';

/**
 * Investor Dashboard API (INVESTOR_DASHBOARD_PLAN.md §7).
 *
 * `investorRouter` (/api/investor) is read-only by construction: apart from the
 * anonymous reach beacon, every method other than GET is refused with 405
 * before authentication or any handler runs. An investor cannot change a
 * thing through this router even with a hand-made request.
 *
 * `investorAdminRouter` (/api/admin/investors, mounted behind requireAdmin) is
 * where the owner adds investors, deals and updates.
 */

declare global {
  namespace Express {
    interface Request {
      investorViewer?: Viewer;
    }
  }
}

export const investorRouter = Router();

// Anonymous, count-only page-view beacon. Always 204, whatever happened, so
// it cannot be used to learn anything (e.g. whether a ref code exists).
investorRouter.post('/beacon', (req: Request, res: Response) => {
  try {
    recordBeacon(req.body, req.ip || '', String(req.headers['user-agent'] || ''));
  } catch {
    /* counting is expendable */
  }
  res.status(204).end();
});

investorRouter.use((req: Request, res: Response, next: NextFunction) => {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  res.setHeader('Allow', 'GET');
  return res.status(405).json({ error: 'The investor dashboard is read-only.' });
});

/**
 * Who is looking. An admin may preview any investor with `?as=<id>`. An
 * investor is matched on their sign-in email, and only when TiEEdu has proved
 * they own that inbox (verified email or Google sign-in) — otherwise anyone
 * could sign up with an investor's address and read the dashboard.
 */
function resolveViewer(req: Request, res: Response, next: NextFunction) {
  const u: any = req.user;
  res.setHeader('Cache-Control', 'no-store');
  if (u?.role === 'admin') {
    const as = typeof req.query.as === 'string' ? req.query.as : '';
    req.investorViewer = { kind: 'admin', investor: as ? findInvestorById(as) : null };
    return next();
  }
  const inv = findInvestorByEmail(u?.email);
  if (!inv) return res.status(403).json({ error: 'This account does not have administrator access.', code: 'not_investor' });
  if (!u.email_verified && !u.google_sub) {
    return res.status(403).json({ error: 'Verify your email address to open the Administrator Console.', code: 'verify_email' });
  }
  req.investorViewer = { kind: 'investor', investor: inv };
  logView(inv.id, req.path);
  next();
}

investorRouter.use(requireAuth, resolveViewer);

const publicInvestor = (i: Investor) => ({ id: i.id, name: i.name, firm: i.firm, ref_code: i.ref_code });

investorRouter.get('/me', (req: Request, res: Response) => {
  const v = req.investorViewer!;
  const me = v.investor;
  res.json({
    kind: v.kind,
    investor: me ? publicInvestor(me) : null,
    show_amounts: v.kind === 'admin' || !me ? true : me.show_amounts,
    can_print: v.kind === 'admin' || !me ? true : me.can_print,
    deal_scope: v.kind === 'admin' || !me ? 'all' : me.deal_scope,
    // Only the owner gets the switcher list.
    investors: v.kind === 'admin' ? listInvestors().filter((i) => i.active).map(publicInvestor) : undefined,
  });
});

investorRouter.get('/snapshot', async (req: Request, res: Response) => {
  const range = (RANGE_KEYS as string[]).includes(String(req.query.range)) ? (req.query.range as RangeKey) : '30d';
  try {
    res.json(await buildSnapshot(windowFor(range), req.investorViewer!));
  } catch (err: any) {
    console.error('[investor] snapshot failed:', err?.stack || err?.message);
    res.status(500).json({ error: 'Could not build the dashboard right now. Try again in a moment.' });
  }
});

investorRouter.get('/report', async (req: Request, res: Response) => {
  const v = req.investorViewer!;
  if (v.kind === 'investor' && v.investor && !v.investor.can_print) {
    return res.status(403).json({ error: 'The monthly report is not enabled for this account.' });
  }
  const month = typeof req.query.month === 'string' ? req.query.month : new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 7);
  const win = monthWindow(month);
  if (!win) return res.status(400).json({ error: 'Month must look like 2026-11.' });
  try {
    const snap = await buildSnapshot(win, v);
    const updates = listUpdates().filter((u) => (u.date || '').startsWith(month));
    res.json({ ...snap, month, month_updates: updates });
  } catch (err: any) {
    console.error('[investor] report failed:', err?.stack || err?.message);
    res.status(500).json({ error: 'Could not build the report right now.' });
  }
});

investorRouter.get('/updates', (_req: Request, res: Response) => {
  res.json({ updates: listUpdates() });
});

// ---------------------------------------------------------------------------
// Owner side
// ---------------------------------------------------------------------------

export const investorAdminRouter = Router();

const run =
  (fn: (req: Request) => any, status = 200) =>
  async (req: Request, res: Response) => {
    try {
      const out = await fn(req);
      _clearSnapshotCache();
      res.status(status).json(out ?? { ok: true });
    } catch (err: any) {
      if (err instanceof InvestorInputError) return res.status(err.status || 400).json({ error: err.message });
      console.error('[investor-admin]', err?.stack || err?.message);
      res.status(500).json({ error: 'Something went wrong. Nothing was changed.' });
    }
  };

async function audit(req: Request, action: string, detail: string, target?: string) {
  try {
    const d = loadDb();
    await appendAudit(d, { actor: req.userId || 'admin', action, detail, ...(target ? { target } : {}) } as any);
    saveDb(d);
  } catch {
    /* the change itself already succeeded */
  }
}

investorAdminRouter.get('/', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    investors: listInvestors(),
    deals: listDeals(),
    updates: listUpdates(),
    views: listViews(200),
    stages: DEAL_STAGES.map((s) => ({ key: s, label: DEAL_STAGE_LABEL[s] })),
    kinds: DEAL_KINDS,
  });
});

/** HQ sales leads and school tenants a deal can be linked to. Names only. */
investorAdminRouter.get('/link-options', async (_req: Request, res: Response) => {
  if (!isConfigured()) return res.json({ connected: false, leads: [], schools: [] });
  try {
    const [leads, schools] = await Promise.all([
      getPool().query(`SELECT lead_id AS id, name, city, stage FROM fellow_lead ORDER BY name LIMIT 500`).catch(() => ({ rows: [] })),
      getPool().query(`SELECT school_id AS id, name, city, status FROM school ORDER BY name LIMIT 500`).catch(() => ({ rows: [] })),
    ]);
    res.json({ connected: true, leads: leads.rows, schools: schools.rows });
  } catch {
    res.json({ connected: false, leads: [], schools: [] });
  }
});

investorAdminRouter.post(
  '/',
  run(async (req) => {
    const inv = createInvestor(req.body);
    await audit(req, 'investor.created', `${inv.name} <${inv.email}>`, inv.id);
    return inv;
  }, 201)
);

investorAdminRouter.patch(
  '/:id',
  run(async (req) => {
    const inv = updateInvestor(req.params.id, req.body);
    await audit(req, 'investor.updated', `${inv.name}: ${Object.keys(req.body || {}).join(', ')}`, inv.id);
    return inv;
  })
);

investorAdminRouter.post(
  '/deals',
  run(async (req) => {
    const deal = createDeal(req.body);
    await audit(req, 'investor.deal.created', deal.name, deal.id);
    return deal;
  }, 201)
);

investorAdminRouter.patch(
  '/deals/:id',
  run(async (req) => {
    const deal = updateDeal(req.params.id, req.body);
    await audit(req, 'investor.deal.updated', deal.name, deal.id);
    return deal;
  })
);

investorAdminRouter.delete(
  '/deals/:id',
  run(async (req) => {
    deleteDeal(req.params.id);
    await audit(req, 'investor.deal.deleted', req.params.id, req.params.id);
    return { ok: true };
  })
);

investorAdminRouter.post(
  '/updates',
  run(async (req) => {
    const u = createUpdate(req.body);
    await audit(req, 'investor.update.posted', u.title, u.id);
    return u;
  }, 201)
);

investorAdminRouter.delete(
  '/updates/:id',
  run(async (req) => {
    deleteUpdate(req.params.id);
    await audit(req, 'investor.update.deleted', req.params.id, req.params.id);
    return { ok: true };
  })
);

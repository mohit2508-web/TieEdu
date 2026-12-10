import { Router, type Request, type Response } from 'express';
import { rateLimit, requireAdmin } from '../middleware/auth';
import { requirePlacementAuth, requirePlacementScope } from '../middleware/placementAuth';
import { getPool } from '../db/client';
import { config, effectivePaymentMode } from '../config';
import { getGateway, verifyRazorpaySignature } from '../payments/gateway';
import { generateLaunchToken, getProviderByCode, LAUNCH_TOKEN_TTL_SECONDS, withQuery } from '../lib/bridge/core';
import { isPpConnectionFailure, PP_DB_ERROR, q } from '../pp/db';
import { clearPpCookie, login, sessionIdFromCookie, passwordProblem, requirePp, setPpCookie, type PpRequest } from '../pp/auth';
import * as S from '../pp/service';

/**
 * Company Readiness Programme API — /api/pp (HACKWITHINFY_CAMPUS_PLAN.md §16–§19).
 *
 *   /public/*   tieedu.in programme page, college leads, individual checkout
 *   /auth/*     prep.tieedu.in sign-in (separate accounts, §17.1)
 *   /me/*       the student portal (Today, Train, Test, Track, Interview)
 *   /admin/*    TiEEdu Network Control (platform admins only)
 *   /tpo/*      the college's TPO view of its own cohorts
 */
export const ppRouter = Router();

const handle = (fn: (req: any, res: Response) => Promise<unknown>) => async (req: Request, res: Response) => {
  try {
    const out = await fn(req, res);
    if (!res.headersSent) res.json(out ?? { ok: true });
  } catch (err: any) {
    if (err instanceof S.PpError) return res.status(err.status).json({ error: err.message, code: err.code });
    if (isPpConnectionFailure(err)) return res.status(503).json({ error: PP_DB_ERROR });
    console.error('[pp]', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
};

const actorOf = (req: any) => `user:${req.user?.id || 'unknown'}`;

// ---------------------------------------------------------------------------
// Public (tieedu.in)
// ---------------------------------------------------------------------------

ppRouter.get('/public/programmes', handle(async () => {
  const all = await S.listProgrammes();
  return all.filter((p) => p.status === 'published').map((p) => ({ slug: p.slug, name: p.name, company: p.company, tagline: p.tagline }));
}));

ppRouter.get('/public/programmes/:slug', handle((req) => S.publicProgramme(req.params.slug)));

ppRouter.post('/public/leads', rateLimit(10), handle((req) => S.createLead(req.body)));

ppRouter.post('/public/programmes/:slug/buy', rateLimit(10), handle(async (req) => {
  const pu = await S.startPurchase(req.params.slug, req.body);
  const mode = effectivePaymentMode(null);
  if (mode !== 'razorpay') {
    // No live gateway configured: the order stays "created" and Network Control can confirm it by hand.
    return { ...pu, gateway: 'manual', message: 'Online payment is not switched on yet. The TiEEdu team will contact you to complete the purchase.' };
  }
  const order = await getGateway('razorpay').createOrder({ order_id: pu.purchase_id, amount_paisa: pu.amount_paise, currency: 'INR' });
  await S.setPurchaseOrder(pu.purchase_id, order.gateway_order_id, 'razorpay');
  return { ...pu, gateway: 'razorpay', order_id: order.gateway_order_id, key_id: order.key_id || config.razorpay.keyId };
}));

ppRouter.post('/public/purchases/:id/verify', rateLimit(20), handle(async (req) => {
  const { order_id, payment_id, signature } = req.body || {};
  const pu = (await q(`SELECT * FROM pp_purchase WHERE id=$1`, [req.params.id])).rows[0];
  if (!pu || !pu.order_id || pu.order_id !== order_id) throw new S.PpError(400, 'This payment does not match the order.');
  if (!verifyRazorpaySignature({ order_id, payment_id, signature })) throw new S.PpError(400, 'Payment could not be verified.');
  const out = await S.fulfilPurchase(pu.id, String(payment_id));
  return { ok: true, set_password_token: out.invite, already: out.already };
}));

// ---------------------------------------------------------------------------
// Auth (prep.tieedu.in only)
// ---------------------------------------------------------------------------

ppRouter.post('/auth/login', rateLimit(10), handle(async (req, res) => {
  const out = await login(req.body?.email, req.body?.password, String(req.headers['user-agent'] || ''), req.ip || null, req.body?.replace_session);
  if (!out.ok) {
    res.status(out.status).json({ error: out.error, code: out.code, sessions: out.sessions });
    return;
  }
  setPpCookie(res, out.token);
  return { account: out.account };
}));

ppRouter.post('/auth/logout', handle(async (req, res) => {
  const sid = sessionIdFromCookie(req);
  if (sid) await q(`UPDATE pp_session SET revoked_at=$2 WHERE id=$1`, [sid, new Date().toISOString()]);
  clearPpCookie(res);
  return { ok: true };
}));

ppRouter.post('/auth/set-password', rateLimit(10), handle(async (req) => {
  const problem = passwordProblem(req.body?.password);
  if (problem) throw new S.PpError(400, problem);
  return S.setPasswordWithInvite(req.body?.token, req.body?.password);
}));

ppRouter.get('/auth/me', requirePp as any, handle(async (req: PpRequest) => {
  const p = await S.getProfile(req.pp!.account.id);
  return { account: { ...req.pp!.account, photo_v: p.photo_updated_at || null, college_label: p.college_label }, programmes: await S.myProgrammes(req.pp!.account.id) };
}));

ppRouter.post('/auth/sessions/:id/revoke', requirePp as any, handle(async (req: PpRequest) => {
  if (req.params.id === req.pp!.sid) throw new S.PpError(400, 'Use Sign out for this device.');
  await q(`UPDATE pp_session SET revoked_at=$3 WHERE id=$1 AND account_id=$2 AND revoked_at=''`, [req.params.id, req.pp!.account.id, new Date().toISOString()]);
  return { ok: true };
}));

// Profile and photo. The photo is private: served only to the student, their college's TPO and TiEEdu admins.
const sendPhoto = async (res: Response, accountId: string) => {
  const ph = await S.photoOf(accountId);
  if (!ph) {
    res.status(404).json({ error: 'No photo.' });
    return;
  }
  res.setHeader('Content-Type', ph.type);
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(ph.body);
};
ppRouter.get('/profile', requirePp as any, handle((req: PpRequest) => S.getProfile(req.pp!.account.id)));
ppRouter.put('/profile', requirePp as any, rateLimit(30), handle((req: PpRequest) => S.updateProfile(req.pp!.account.id, req.body)));
ppRouter.get('/photo', requirePp as any, handle(async (req: PpRequest, res) => sendPhoto(res, req.pp!.account.id)));
ppRouter.put('/photo', requirePp as any, rateLimit(10), handle((req: PpRequest) => S.setPhoto(req.pp!.account.id, req.body?.data_url)));
ppRouter.delete('/photo', requirePp as any, handle((req: PpRequest) => S.removePhoto(req.pp!.account.id)));

ppRouter.post('/auth/accept-terms', requirePp as any, handle(async (req: PpRequest) => {
  await q(`UPDATE pp_account SET terms_accepted_at=$2 WHERE id=$1 AND terms_accepted_at=''`, [req.pp!.account.id, new Date().toISOString()]);
  return { ok: true };
}));

ppRouter.get('/auth/sessions', requirePp as any, handle(async (req: PpRequest) => ({
  current: req.pp!.sid,
  sessions: (await q(`SELECT id, device, created_at, last_seen FROM pp_session WHERE account_id=$1 AND revoked_at='' ORDER BY last_seen DESC`, [req.pp!.account.id])).rows,
})));

// ---------------------------------------------------------------------------
// Student portal
// ---------------------------------------------------------------------------

const me = Router();
me.use(requirePp as any);
const ctxOf = (req: PpRequest) => S.studentCtx(req.pp!.account.id, req.params.slug);

me.get('/programmes', handle(async (req: PpRequest) => S.myProgrammes(req.pp!.account.id)));
// Light data for the portal frame on every page: menu sections, track and week.
me.get('/:slug/shell', handle(async (req) => {
  const ctx = await ctxOf(req);
  const c = ctx.programme.config;
  return {
    programme: { slug: ctx.programme.slug, name: ctx.programme.name, company: ctx.programme.company },
    week: ctx.week, weeks: c.weeks,
    tier: c.tiers.find((t) => t.key === ctx.tier) || null,
    sections: c.addons.map((x) => ({ key: x.key, label: x.label, unlocked: ctx.addons.includes(x.key) })),
  };
}));
me.get('/:slug/today', handle(async (req) => S.todayView(await ctxOf(req))));
me.get('/:slug/train', handle(async (req) => S.trainView(await ctxOf(req))));
me.get('/:slug/items/:id', rateLimit(120), handle(async (req: PpRequest) => S.openItem(await ctxOf(req), req.params.id, req.pp!.account)));
me.post('/:slug/items/:id/done', handle(async (req) => S.markItem(await ctxOf(req), req.params.id, req.body)));
me.get('/:slug/video/:id', handle(async (req: PpRequest) => {
  const ctx = await ctxOf(req);
  const item = await S.openItem(ctx, req.params.id, req.pp!.account);
  const raw = await S.getItem(req.params.id);
  // Until a DRM video host is chosen (D17), the embed URL is handed out only after the entitlement check.
  return { url: raw?.video_url || '', watermark: item.watermark };
}));
me.get('/:slug/section/:addon', handle(async (req) => S.sectionView(await ctxOf(req), req.params.addon)));
me.get('/:slug/tests', handle(async (req) => S.testsView(await ctxOf(req))));
me.post('/:slug/tests/:id/start', rateLimit(10), handle(async (req: PpRequest) => {
  const ctx = await ctxOf(req);
  const t = await S.prepareLaunch(ctx, req.params.id);
  const provider = await getProviderByCode(t.provider_code || 'tieedu_exam');
  if (!provider || provider.status !== 'active') throw new S.PpError(503, 'TiEEdu Exam is not reachable right now. Try again in a few minutes.');
  const { token, token_hash, token_jti } = generateLaunchToken();
  const origin = (process.env.PREP_PORTAL_URL || String(req.headers.origin || '')).replace(/\/+$/, '');
  await getPool().query(
    `INSERT INTO drive_launch (token_hash, token_jti, drive_id, test_id, user_id, provider_id, provider_exam_id, return_url, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [token_hash, token_jti, S.PP_DRIVE, t.id, `pp:${ctx.accountId}`, provider.provider_id, t.exam_ref, `${origin}/test`, new Date(Date.now() + LAUNCH_TOKEN_TTL_SECONDS * 1000)]
  );
  return { launch_url: withQuery(provider.launch_url, 'lt', token) };
}));
me.get('/:slug/track', handle(async (req) => S.trackView(await ctxOf(req))));
me.post('/:slug/registered', handle(async (req) => S.markRegistered(await ctxOf(req), req.body?.note)));
me.get('/:slug/doubts', handle(async (req) => S.myDoubts(await ctxOf(req))));
me.post('/:slug/doubts', rateLimit(20), handle(async (req) => S.askDoubt(await ctxOf(req), req.body)));
ppRouter.use('/me', me);

// ---------------------------------------------------------------------------
// TiEEdu Network Control (platform admins)
// ---------------------------------------------------------------------------

const admin = Router();
admin.use(requireAdmin);
admin.get('/overview', handle(() => S.networkOverview()));
admin.get('/programmes', handle(() => S.listProgrammes()));
admin.post('/programmes', handle((req) => S.createProgramme(actorOf(req), req.body)));
admin.get('/programmes/:id', handle(async (req) => {
  const p = await S.getProgramme(req.params.id);
  if (!p) throw new S.PpError(404, 'Programme not found.');
  const [syllabus, tests, plans, cohorts] = await Promise.all([S.getSyllabus(p.id), S.listTests(p.id), S.listPlans(p.id), S.listCohorts({ programme_id: p.id })]);
  return { programme: p, syllabus, tests, plans, cohorts };
}));
admin.put('/programmes/:id', handle((req) => S.updateProgramme(actorOf(req), req.params.id, req.body)));
admin.post('/programmes/:id/copy', handle((req) => S.copyProgramme(actorOf(req), req.params.id, req.body)));
admin.put('/programmes/:id/syllabus', handle((req) => S.setSyllabus(actorOf(req), req.params.id, req.body?.rows)));
admin.post('/programmes/:id/import', handle((req) => S.importContent(actorOf(req), req.params.id, req.body)));
admin.get('/programmes/:id/plans', handle((req) => S.listPlans(req.params.id)));
admin.post('/programmes/:id/plans', handle((req) => S.upsertPlan(actorOf(req), req.params.id, req.body)));
admin.put('/programmes/:id/plans/:planId', handle((req) => S.upsertPlan(actorOf(req), req.params.id, req.body, req.params.planId)));
admin.get('/items', handle((req) => S.listItems({ kind: req.query.kind as string, search: req.query.search as string })));
admin.get('/items/:id', handle((req) => S.getItem(req.params.id)));
admin.post('/items', handle((req) => S.upsertItem(actorOf(req), req.body)));
admin.put('/items/:id', handle((req) => S.upsertItem(actorOf(req), req.body, req.params.id)));
admin.post('/tests', handle((req) => S.createTest(actorOf(req), req.body)));
admin.post('/tests/:id/result', handle(async (req) => {
  const out = await S.recordResult(String(req.body?.account_id || ''), req.params.id, { score: null, max_score: null, pct: Number(req.body?.pct), source: 'manual' });
  await S.audit(actorOf(req), 'result.manual', 'test', req.params.id, { account: req.body?.account_id });
  return out;
}));
admin.get('/cohorts', handle((req) => S.listCohorts({ programme_id: req.query.programme_id as string })));
admin.post('/cohorts', handle((req) => S.createCohort(actorOf(req), req.body)));
admin.put('/cohorts/:id', handle((req) => S.updateCohort(actorOf(req), req.params.id, req.body)));
admin.get('/cohorts/:id/progress', handle((req) => S.cohortProgress(req.params.id)));
admin.post('/cohorts/:id/roster', handle((req) => S.importRoster(actorOf(req), req.params.id, req.body?.csv)));
admin.delete('/cohorts/:id/members/:accountId', handle((req) => S.removeMember(actorOf(req), req.params.id, req.params.accountId)));
admin.post('/cohorts/:id/addon', handle((req) => S.grantAddon(actorOf(req), req.params.id, Array.isArray(req.body?.account_ids) ? req.body.account_ids : [], String(req.body?.addon || 'interview'))));
admin.get('/purchases', handle((req) => S.listPurchases({ programme_id: req.query.programme_id as string, status: req.query.status as string })));
admin.post('/purchases/:id/confirm', handle(async (req) => {
  // Manual confirmation (UPI / bank transfer) when the gateway is off.
  const ref = String(req.body?.payment_ref || '').trim();
  if (!ref) throw new S.PpError(400, 'Enter the payment reference you checked.');
  const out = await S.fulfilPurchase(req.params.id, `manual:${ref}`);
  await S.audit(actorOf(req), 'purchase.confirm_manual', 'purchase', req.params.id, { ref });
  return out;
}));
admin.get('/leads', handle(() => S.listLeads()));
admin.put('/leads/:id', handle((req) => S.updateLead(actorOf(req), req.params.id, req.body)));
admin.get('/flags', handle((req) => S.listFlags(req.query.all !== '1')));
admin.post('/flags/:id/resolve', handle((req) => S.resolveFlag(actorOf(req), req.params.id)));
admin.post('/trace', handle((req) => S.traceLeak(req.body || {})));
admin.get('/accounts', handle((req) => S.findAccounts(String(req.query.search || ''))));
admin.post('/accounts/:id/signout', handle((req) => S.revokeSessions(actorOf(req), req.params.id)));
admin.post('/accounts/:id/status', handle((req) => S.setAccountStatus(actorOf(req), req.params.id, String(req.body?.status || ''))));
admin.post('/accounts/:id/invite', handle(async (req) => ({ token: await S.issueInvite(req.params.id) })));
admin.get('/photo/:accountId', handle(async (req, res) => sendPhoto(res, req.params.accountId)));
admin.get('/doubts', handle((req) => S.doubtQueue(req.query.programme_id as string)));
admin.post('/doubts/:id/answer', handle((req) => S.answerDoubt(actorOf(req), req.params.id, req.body?.answer)));
ppRouter.use('/admin', admin);

// ---------------------------------------------------------------------------
// College TPO (tpo.tieedu.in): only its own college's cohorts.
// ---------------------------------------------------------------------------

const tpo = Router();
tpo.use(requirePlacementAuth as any, requirePlacementScope('placement.students.read') as any);
const collegeOf = (req: any): string => {
  const id = req.placement?.collegeId;
  if (!id) throw new S.PpError(400, 'Select a college first.');
  return id;
};
const ownCohort = async (req: any) => {
  const c = await S.getCohort(req.params.id);
  if (!c || c.college_id !== collegeOf(req) || c.kind !== 'college') throw new S.PpError(404, 'Programme not found for your college.');
  return c;
};
tpo.get('/cohorts', handle(async (req) => S.listCohorts({ college_id: collegeOf(req) })));
tpo.get('/cohorts/:id', handle(async (req) => {
  await ownCohort(req);
  return S.cohortProgress(req.params.id);
}));
tpo.post('/cohorts/:id/addon', requirePlacementScope('placement.imports.write') as any, handle(async (req) => {
  await ownCohort(req);
  return S.grantAddon(`tpo:${req.placement.userId}`, req.params.id, Array.isArray(req.body?.account_ids) ? req.body.account_ids : [], String(req.body?.addon || 'interview'));
}));
tpo.get('/photo/:accountId', handle(async (req, res) => {
  if (!(await S.accountInCollege(req.params.accountId, collegeOf(req)))) throw new S.PpError(404, 'Not found.');
  return sendPhoto(res, req.params.accountId);
}));
ppRouter.use('/tpo', tpo);

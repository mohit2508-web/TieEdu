import { Router, Request, Response, NextFunction } from 'express';
import { loadDb, saveDb } from '../data/db';
import { optionalAuth, rateLimit, requireAuth } from '../middleware/auth';
import { appendAudit } from '../store/audit';
import { AIQ_PG_ERROR, aq, isAiqConnectionFailure } from '../aiq/db';
import * as live from '../aiq/live';
import { readSettings, cleanCode, validateQuestion, isTrack, TRACKS, Switch, inviterFirstName, clampMinutes, readBanner } from '../aiq/engine';
import * as svc from '../aiq/service';
import * as store from '../aiq/store';
import { AiqCertificate, CERT_TITLE, CertKind, buildAiqCertificatePdf } from '../aiq/certificate';
import { buildPartnerPosterPdf } from '../aiq/poster';
import * as warmup from '../aiq/warmup';
import * as aiqEmails from '../aiq/emails';
import { sweepAiqCoins } from '../aiq/coins';
import type { EmailKind } from '../aiq/engine';
import QRCode from 'qrcode';

/**
 * AIQ India 2026 (AIQ_INDIA_2026_PLAN.md).
 *
 * Public:  GET  /api/aiq                         event info, phase, registration count
 *          GET  /api/aiq/institution/:code       name behind a tracking link
 *          GET  /api/aiq/invite/:code            first name behind a referral link (adults only)
 *          GET  /api/aiq/board/institutions      institutions by registrations
 *          GET  /api/aiq/board/states            registrations per state (India map)
 *          GET  /api/aiq/board                   results board (after results)
 * Student: GET  /api/aiq/me · PATCH /api/aiq/me · POST /api/aiq/register
 *          GET/POST /api/aiq/daily · GET/POST /api/aiq/practice
 *          POST /api/aiq/attempt/start · GET /api/aiq/attempt · PUT /api/aiq/attempt/answer
 *          POST /api/aiq/attempt/tab · POST /api/aiq/attempt/submit · GET /api/aiq/result
 * Partner: GET  /api/aiq/partner                    institutions this signed-in contact runs (counts only)
 *          GET  /api/aiq/partner/:code/poster.pdf  A4 notice-board poster with the QR code
 *          GET  /api/aiq/partner/:code/qr.png      the QR code on its own
 * Phase 2: GET  /api/aiq/daily/public/:day?t=      a shared daily question (public)
 *          POST /api/aiq/daily/public/:day/check  check a visitor's answer (nothing stored)
 *          GET  /api/aiq/warmup · POST /warmup/start · GET /warmup/:round · PUT /warmup/answer · POST /warmup/submit
 *          GET  /api/aiq/warmup/:round/board?track=  (public)
 *          GET  /api/aiq/ambassador · POST /ambassador/apply · GET /board/ambassadors (public)
 *          POST /api/aiq/unsubscribe                 reminder-email opt-out (signed link)
 * Admin:   /api/admin/aiq/*
 *
 * No rate limit on the test routes: a whole school lab shares one IP address.
 */
export const aiqRouter = Router();
export const aiqAdminRouter = Router();

const SITE_URL = (process.env.PUBLIC_SITE_URL || 'https://tieedu.in').replace(/\/+$/, '');

type Handler = (req: Request, res: Response) => Promise<unknown>;
const h = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => {
  fn(req, res).catch((e: any) => {
    if (e instanceof svc.AiqError) return res.status(e.status).json({ error: e.message, code: e.code });
    // Anything else is the war room's business (§3.4).
    live.recordError(req.originalUrl || req.path, String(e?.message || e));
    if (isAiqConnectionFailure(e)) return res.status(503).json({ error: AIQ_PG_ERROR });
    next(e);
  });
};

const settings = () => readSettings(loadDb());

/** Audit entries land in the JSON ledger first, so the store must be saved after. */
async function audit(req: Request, action: string, detail: string) {
  const db = loadDb();
  await appendAudit(db, { actor: req.userId || 'admin', action, detail });
  saveDb(db);
}
const noStore = (res: Response) => res.setHeader('Cache-Control', 'private, no-store');

// Registration count is on every landing view; ask the database at most every 30 s.
let countCache: { at: number; total: number } | null = null;
async function registrationsTotal(): Promise<number | null> {
  if (countCache && Date.now() - countCache.at < 30_000) return countCache.total;
  try {
    const c = await store.registrationCounts();
    countCache = { at: Date.now(), total: c.total };
    return c.total;
  } catch {
    return countCache?.total ?? null;
  }
}

let instBoardCache: { at: number; rows: any[] } | null = null;

// ---------------------------------------------------------------------------
// Public
// ---------------------------------------------------------------------------

aiqRouter.get('/', h(async (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=30');
  res.json(svc.publicInfo(settings(), await registrationsTotal()));
}));

aiqRouter.get('/institution/:code', h(async (req, res) => {
  const inst = await store.getInstitution(cleanCode(req.params.code));
  if (!inst) return res.status(404).json({ error: 'Unknown institution link.' });
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json({ code: inst.code, name: inst.name, city: inst.city, state: inst.state, kind: inst.kind });
}));

// Used by the share-image route: an adult inviter's first name, never a minor's.
aiqRouter.get('/invite/:code', rateLimit(120), h(async (req, res) => {
  const reg = await store.getRegistrationByRef(cleanCode(req.params.code));
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json({ first_name: reg ? inviterFirstName(reg.name, reg.track, reg.show_name) : null });
}));

aiqRouter.get('/board/institutions', h(async (_req, res) => {
  if (!instBoardCache || Date.now() - instBoardCache.at > 60_000) instBoardCache = { at: Date.now(), rows: await store.institutionBoard(20, 5) };
  res.setHeader('Cache-Control', 'public, max-age=60');
  res.json({ rows: instBoardCache.rows });
}));

let stateCache: { at: number; rows: { state: string; registrations: number }[] } | null = null;
aiqRouter.get('/board/states', h(async (_req, res) => {
  if (!stateCache || Date.now() - stateCache.at > 5 * 60_000) stateCache = { at: Date.now(), rows: await store.stateCounts() };
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json({ rows: stateCache.rows });
}));

aiqRouter.get('/board', h(async (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=60');
  res.json(await svc.board(settings(), req.query));
}));

// ---------------------------------------------------------------------------
// Partner kit (AIQ_NEXT_LEVEL_PLAN.md §1.6): teachers and TPOs see counts for
// their own institution link, never student names. Access: the institution's
// contact email, on an account whose email is verified; or a platform admin.
// ---------------------------------------------------------------------------

const instLink = (code: string) => `${SITE_URL}/aiq?inst=${encodeURIComponent(code)}`;

function mayManage(req: Request, inst: store.Institution): boolean {
  const u: any = req.user;
  if (!u) return false;
  if (u.role === 'admin') return true;
  const email = String(u.email || '').trim().toLowerCase();
  return !!u.email_verified && !!email && email === String(inst.contact_email || '').trim().toLowerCase();
}

async function partnerInstitution(req: Request): Promise<store.Institution | null> {
  const inst = await store.getInstitution(cleanCode(req.params.code));
  return inst && mayManage(req, inst) ? inst : null;
}

aiqRouter.get('/partner', requireAuth, h(async (req, res) => {
  noStore(res);
  const u: any = req.user;
  let list: store.Institution[] = [];
  const asked = cleanCode(req.query.code);
  if (u?.role === 'admin' && asked) {
    const one = await store.getInstitution(asked);
    list = one ? [one] : [];
  } else if (u?.email_verified) {
    list = await store.institutionsByContact(u.email);
  }
  const institutions = await Promise.all(list.map(async (i) => ({
    code: i.code, name: i.name, kind: i.kind, city: i.city, state: i.state,
    link: instLink(i.code),
    stats: await store.institutionStats(i.code),
  })));
  res.json({ institutions, email_verified: !!u?.email_verified, is_admin: u?.role === 'admin' });
}));

aiqRouter.get('/partner/:code/poster.pdf', requireAuth, h(async (req, res) => {
  const inst = await partnerInstitution(req);
  if (!inst) return res.status(404).json({ error: 'Institution not found.' });
  const pdf = await buildPartnerPosterPdf({ code: inst.code, name: inst.name, link: instLink(inst.code) });
  noStore(res);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="AIQ-India-2026-poster-${inst.code}.pdf"`);
  res.send(pdf);
}));

aiqRouter.get('/partner/:code/qr.png', requireAuth, h(async (req, res) => {
  const inst = await partnerInstitution(req);
  if (!inst) return res.status(404).json({ error: 'Institution not found.' });
  const png = await QRCode.toBuffer(instLink(inst.code), { type: 'png', margin: 2, width: 800, errorCorrectionLevel: 'M' });
  noStore(res);
  res.setHeader('Content-Type', 'image/png');
  res.send(png);
}));

// ---------------------------------------------------------------------------
// Phase 2 public: shared daily question, warm-up and ambassador boards, opt-out
// ---------------------------------------------------------------------------

aiqRouter.get('/daily/public/:day', h(async (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=120');
  res.json(await svc.publicDaily(req.params.day, req.query.t));
}));

aiqRouter.post('/daily/public/:day/check', rateLimit(60), h(async (req, res) => {
  noStore(res);
  res.json(await svc.checkPublicDaily(req.params.day, req.body?.t, req.body?.choice));
}));

const warmBoardCache = new Map<string, { at: number; body: any }>();
aiqRouter.get('/warmup/:round/board', h(async (req, res) => {
  const key = `${req.params.round}:${req.query.track}`;
  const hit = warmBoardCache.get(key);
  if (!hit || Date.now() - hit.at > 60_000) warmBoardCache.set(key, { at: Date.now(), body: await warmup.board(req.params.round, req.query.track) });
  res.setHeader('Cache-Control', 'public, max-age=60');
  res.json(warmBoardCache.get(key)!.body);
}));

let ambBoardCache: { at: number; body: any } | null = null;
aiqRouter.get('/board/ambassadors', h(async (_req, res) => {
  if (!ambBoardCache || Date.now() - ambBoardCache.at > 5 * 60_000) ambBoardCache = { at: Date.now(), body: await svc.ambassadorBoard() };
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json(ambBoardCache.body);
}));

aiqRouter.post('/unsubscribe', rateLimit(30), h(async (req, res) => {
  noStore(res);
  const u = String(req.body?.u || '').slice(0, 80);
  if (!u || !aiqEmails.checkOptOutToken(u, String(req.body?.t || ''))) return res.status(400).json({ error: 'This link is not valid.' });
  const optOut = req.body?.resubscribe !== true;
  await store.setEmailOptOut(u, optOut);
  res.json({ ok: true, opted_out: optOut });
}));

// ---------------------------------------------------------------------------
// Student
// ---------------------------------------------------------------------------

// --- Warm-ups (student) -------------------------------------------------------

aiqRouter.get('/warmup', requireAuth, h(async (req, res) => {
  noStore(res);
  res.json(await warmup.overview(settings(), req.userId!));
}));

aiqRouter.post('/warmup/start', requireAuth, h(async (req, res) => {
  noStore(res);
  res.json(await warmup.start(settings(), req.userId!));
}));

aiqRouter.put('/warmup/answer', requireAuth, h(async (req, res) => {
  res.json(await warmup.answer(req.userId!, req.body));
}));

aiqRouter.post('/warmup/submit', requireAuth, h(async (req, res) => {
  noStore(res);
  res.json(await warmup.submit(req.userId!, req.body?.round, Date.now(), req.body?.answers));
}));

aiqRouter.get('/warmup/:round', requireAuth, h(async (req, res) => {
  noStore(res);
  res.json(await warmup.get(req.userId!, req.params.round));
}));

// --- Campus Ambassadors (student) -------------------------------------------

aiqRouter.get('/ambassador', requireAuth, h(async (req, res) => {
  noStore(res);
  res.json(await svc.ambassadorStatus(req.userId!));
}));

aiqRouter.post('/ambassador/apply', requireAuth, rateLimit(10), h(async (req, res) => {
  noStore(res);
  res.json(await svc.applyAmbassador(req.userId!, req.body));
}));

aiqRouter.get('/me', requireAuth, h(async (req, res) => {
  noStore(res);
  res.json(await svc.me(settings(), req.userId!, SITE_URL));
}));

aiqRouter.patch('/me', requireAuth, h(async (req, res) => {
  const patch: { show_name?: boolean; consent_contact?: boolean; result_public?: boolean } = {};
  if (typeof req.body?.show_name === 'boolean') patch.show_name = req.body.show_name;
  if (typeof req.body?.result_public === 'boolean') patch.result_public = req.body.result_public;
  if (typeof req.body?.consent_contact === 'boolean') patch.consent_contact = req.body.consent_contact;
  const reg = await store.updateRegistration(req.userId!, patch);
  if (!reg) return res.status(404).json({ error: 'Not registered.' });
  res.json({ registration: reg });
}));

aiqRouter.post('/register', requireAuth, rateLimit(60), h(async (req, res) => {
  const reg = await svc.register(loadDb(), settings(), req.userId!, req.body);
  countCache = null;
  res.status(201).json({ registration: reg });
}));

aiqRouter.get('/daily', requireAuth, h(async (req, res) => {
  noStore(res);
  res.json(await svc.daily(req.userId!));
}));

aiqRouter.post('/daily', requireAuth, h(async (req, res) => {
  res.json(await svc.answerDaily(req.userId!, req.body?.choice));
}));

aiqRouter.get('/practice', requireAuth, h(async (req, res) => {
  noStore(res);
  res.json(await svc.practicePaper(req.userId!));
}));

aiqRouter.post('/practice', requireAuth, h(async (req, res) => {
  res.json(await svc.scorePractice(req.userId!, req.body));
}));

aiqRouter.post('/attempt/start', requireAuth, h(async (req, res) => {
  noStore(res);
  res.json(await svc.startAttempt(settings(), req.userId!));
}));

aiqRouter.get('/attempt', requireAuth, h(async (req, res) => {
  noStore(res);
  const view = await svc.getAttemptView(req.userId!);
  if (!view) return res.status(404).json({ error: 'No test started.' });
  res.json(view);
}));

aiqRouter.put('/attempt/answer', requireAuth, h(async (req, res) => {
  try {
    const out = await svc.answer(req.userId!, req.body);
    live.recordSave(true);
    res.json(out);
  } catch (e: any) {
    // A 4xx (time up, bad option) is the student's case, not a failed save.
    if (!(e instanceof svc.AiqError) || e.status >= 500) live.recordSave(false);
    throw e;
  }
}));

// Test-day lobby (§3.2): "N students are here". Kept in memory, counted per process.
aiqRouter.post('/presence', requireAuth, (req, res) => {
  noStore(res);
  res.json({ here: live.ping(req.userId!) });
});

// Test-day help (§3.5).
aiqRouter.post('/help', requireAuth, rateLimit(20), h(async (req, res) => {
  noStore(res);
  res.json(await svc.askHelp(req.userId!, req.body));
}));

aiqRouter.post('/attempt/tab', requireAuth, h(async (req, res) => {
  res.json(await svc.tabSwitch(req.userId!));
}));

aiqRouter.post('/attempt/submit', requireAuth, h(async (req, res) => {
  res.json(await svc.submit(req.userId!, Date.now(), req.body?.answers));
}));

aiqRouter.get('/result', requireAuth, h(async (req, res) => {
  noStore(res);
  res.json(await svc.result(settings(), req.userId!));
}));

aiqRouter.post('/certificate', requireAuth, h(async (req, res) => {
  noStore(res);
  res.json(svc.certificateSummary(await svc.issueCertificate(settings(), req.userId!)));
}));

aiqRouter.get('/certificate.pdf', requireAuth, h(async (req, res) => {
  const c = await svc.issueCertificate(settings(), req.userId!);
  const pdf = await buildAiqCertificatePdf(c);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="AIQ-India-2026-${c.serial}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(pdf);
}));

// Signed-out visitors may ask /me too; answer "not registered" instead of a 401 storm.
aiqRouter.get('/status', optionalAuth, h(async (req, res) => {
  noStore(res);
  if (!req.userId) return res.json({ signed_in: false });
  res.json({ signed_in: true, registered: !!(await store.getRegistration(req.userId)) });
}));

// ---------------------------------------------------------------------------
// Admin (mounted behind requireAdmin)
// ---------------------------------------------------------------------------

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  // Leading = + - @ would run as a formula in Excel.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

aiqAdminRouter.get('/', h(async (_req, res) => {
  const s = settings();
  const [counts, attempts, questions] = await Promise.all([store.registrationCounts(), store.attemptCounts(), store.listQuestions()]);
  const bankSummary: Record<string, Record<string, number>> = {};
  for (const q of questions.filter((x) => x.active)) {
    bankSummary[q.kind] = bankSummary[q.kind] || {};
    bankSummary[q.kind][q.track] = (bankSummary[q.kind][q.track] || 0) + 1;
  }
  res.json({ settings: s, info: svc.publicInfo(s, counts.total), registrations: counts, attempts, bank: bankSummary });
}));

aiqAdminRouter.put('/settings', h(async (req, res) => {
  const db = loadDb();
  const cur = readSettings(db);
  const sw = (v: any, d: Switch): Switch => (v === 'auto' || v === 'on' || v === 'off' ? v : d);
  const next = {
    registration: sw(req.body?.registration, cur.registration),
    test: sw(req.body?.test, cur.test),
    results_published: typeof req.body?.results_published === 'boolean' ? req.body.results_published : cur.results_published,
    dry_run_emails: Array.isArray(req.body?.dry_run_emails)
      ? req.body.dry_run_emails.map((e: unknown) => String(e).trim().toLowerCase()).filter((e: string) => e.includes('@')).slice(0, 200)
      : cur.dry_run_emails,
    emails: req.body?.emails === 'on' || req.body?.emails === 'off' ? req.body.emails : cur.emails,
    extend_minutes: req.body?.extend_minutes !== undefined ? clampMinutes(req.body.extend_minutes, 60) : cur.extend_minutes,
    starts_paused: typeof req.body?.starts_paused === 'boolean' ? req.body.starts_paused : cur.starts_paused,
    banner: req.body?.banner !== undefined ? readBanner(req.body.banner) : cur.banner,
  };
  db.settings = { ...(db.settings || {}), aiq: next };
  await appendAudit(db, { actor: req.userId || 'admin', action: 'aiq.settings', detail: JSON.stringify({ ...next, dry_run_emails: next.dry_run_emails.length }) });
  saveDb(db);
  res.json({ settings: readSettings(db) });
}));

aiqAdminRouter.get('/registrations', h(async (req, res) => {
  const page = Math.max(0, Number(req.query.page) || 0);
  const limit = 50;
  const out = await store.listRegistrations({
    track: isTrack(req.query.track) ? String(req.query.track) : undefined,
    q: String(req.query.q || '').trim().slice(0, 80) || undefined,
    inst: cleanCode(req.query.inst) || undefined,
    limit,
    offset: page * limit,
  });
  res.json({ ...out, page, limit });
}));

aiqAdminRouter.get('/registrations.csv', h(async (req, res) => {
  const { rows } = await store.listRegistrations({ limit: 100000, offset: 0 });
  const head = ['registered_at', 'name', 'email', 'phone', 'track', 'grade', 'institution', 'institution_code', 'city', 'state', 'source',
    'ref_code', 'referred_by', 'consent_contact', 'parent_name', 'parent_email', 'parent_consent', 'attempt', 'score', 'rank'];
  const lines = [head.join(',')].concat(rows.map((r) => [r.created_at, r.name, r.email, r.phone, r.track, r.grade, r.institution_name,
    r.institution_code, r.city, r.state, r.source, r.ref_code, r.referred_by, r.consent_contact, r.parent_name, r.parent_email,
    r.parent_consent, r.attempt_status, r.score, r.rank_national].map(csvCell).join(',')));
  await audit(req, 'aiq.export', `${rows.length} registrations`);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="aiq-registrations.csv"');
  res.send('﻿' + lines.join('\r\n'));
}));

aiqAdminRouter.get('/institutions', h(async (_req, res) => {
  res.json({ rows: await store.listInstitutions(), link_base: `${SITE_URL}/aiq?inst=` });
}));

aiqAdminRouter.post('/institutions', h(async (req, res) => {
  const code = cleanCode(req.body?.code);
  const name = String(req.body?.name || '').trim().slice(0, 160);
  if (code.length < 3) return res.status(400).json({ error: 'Code must be at least 3 letters or digits.' });
  if (name.length < 3) return res.status(400).json({ error: 'Name is required.' });
  const kind = ['school', 'college', 'university', 'coaching', 'club'].includes(req.body?.kind) ? req.body.kind : 'college';
  const t = (v: any, n = 80) => String(v || '').trim().slice(0, n);
  const row = await store.upsertInstitution({ code, name, kind, city: t(req.body?.city), state: t(req.body?.state), contact_name: t(req.body?.contact_name), contact_email: t(req.body?.contact_email, 120).toLowerCase() }, new Date().toISOString());
  instBoardCache = null;
  res.json(row);
}));

aiqAdminRouter.delete('/institutions/:code', h(async (req, res) => {
  await store.deleteInstitution(cleanCode(req.params.code));
  res.json({ ok: true });
}));

aiqAdminRouter.get('/questions', h(async (req, res) => {
  const kind = ['test', 'practice', 'daily'].includes(String(req.query.kind)) ? String(req.query.kind) : undefined;
  res.json({ rows: await store.listQuestions(kind) });
}));

/** Bulk import: { questions: [...] }. All-or-nothing: one bad row rejects the batch. */
aiqAdminRouter.post('/questions', h(async (req, res) => {
  const list: any[] = Array.isArray(req.body?.questions) ? req.body.questions : [];
  if (!list.length) return res.status(400).json({ error: 'Send { "questions": [ ... ] }.' });
  if (list.length > 2000) return res.status(400).json({ error: 'At most 2,000 questions per import.' });
  const valid: any[] = [];
  const errors: { index: number; error: string }[] = [];
  list.forEach((q, i) => {
    const v = validateQuestion(q);
    if (v.ok) valid.push(v.value);
    else errors.push({ index: i, error: v.error });
  });
  if (errors.length) return res.status(400).json({ error: `${errors.length} question(s) have problems. Nothing was imported.`, errors: errors.slice(0, 50) });
  const n = await store.insertQuestions(valid, new Date().toISOString());
  await audit(req, 'aiq.questions.import', `${n} questions`);
  res.status(201).json({ imported: n });
}));

aiqAdminRouter.patch('/questions/:id', h(async (req, res) => {
  await store.setQuestionActive(req.params.id, req.body?.active !== false);
  res.json({ ok: true });
}));

aiqAdminRouter.delete('/questions/:id', h(async (req, res) => {
  await store.deleteQuestion(req.params.id);
  res.json({ ok: true });
}));

aiqAdminRouter.post('/results/compute', h(async (req, res) => {
  const out = await svc.computeResults();
  await audit(req, 'aiq.results.compute', JSON.stringify(out));
  res.json(out);
}));

aiqAdminRouter.get('/finalists', h(async (req, res) => {
  const n = Math.min(100, Math.max(1, Number(req.query.n) || 10));
  const out: Record<string, any[]> = {};
  for (const t of TRACKS) out[t] = await store.topOfTrack(t, n);
  res.json(out);
}));

aiqAdminRouter.put('/awards/:userId', h(async (req, res) => {
  const award = ['champion', 'runner_up_1', 'runner_up_2', 'finalist'].includes(req.body?.award) ? req.body.award : null;
  const ok = await store.setAward(req.params.userId, award);
  if (!ok) return res.status(404).json({ error: 'No attempt for that student.' });
  await audit(req, 'aiq.award', `${req.params.userId} ${award}`);
  res.json({ ok: true });
}));

aiqAdminRouter.post('/dry-run/reset', h(async (req, res) => {
  const removed = await store.deleteDryRuns();
  const warmups = await store.deleteDryRunWarmups();
  await audit(req, 'aiq.dryrun.reset', `${removed} attempts, ${warmups} warm-ups`);
  res.json({ removed, warmups });
}));

/** A watermarked sample of each certificate kind, for checking the design. Nothing is stored or signed. */
aiqAdminRouter.get('/certificate-sample.pdf', h(async (req, res) => {
  const kind = (Object.keys(CERT_TITLE).includes(String(req.query.kind)) ? String(req.query.kind) : 'merit_10') as CertKind;
  const sample: AiqCertificate = {
    serial: 'AIQ26-SAMPLE00', user_id: 'sample', kind, title: CERT_TITLE[kind], recipient_name: 'Ananya Sharma',
    recipient_email: 'sample@example.com', institution: 'GLA University, Mathura', track: 'college', score: 184, correct: 23, total: 25,
    rank_national: 42, percentile: 99.4, tested_at: '2026-12-20T06:10:00.000Z', issued_at: '2026-12-20T10:00:00.000Z',
    signature: '', signing_key_id: '', status: 'active', revoked_reason: '', revoked_at: null,
  };
  const pdf = await buildAiqCertificatePdf(sample, { sample: true });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="aiq-sample-${kind}.pdf"`);
  res.send(pdf);
}));

// ---------------------------------------------------------------------------
// Admin: Phase 2 (reminder emails, ambassadors, coins)
// ---------------------------------------------------------------------------

aiqAdminRouter.get('/emails', h(async (_req, res) => {
  const s = settings();
  res.json({
    switch: s.emails,
    kinds: aiqEmails.EMAIL_KINDS,
    windows: aiqEmails.emailWindows(),
    counts: await store.emailCounts(),
    last_run: aiqEmails.lastEmailRun(),
  });
}));

aiqAdminRouter.post('/emails/sample', h(async (req, res) => {
  const kind = String(req.body?.kind) as EmailKind;
  if (!aiqEmails.EMAIL_KINDS.includes(kind)) return res.status(400).json({ error: 'Unknown email kind.' });
  try {
    await aiqEmails.sendSample(kind, String(req.body?.to || '').trim().toLowerCase());
  } catch (e: any) {
    return res.status(400).json({ error: String(e?.message || e) });
  }
  await audit(req, 'aiq.email.sample', kind);
  res.json({ ok: true });
}));

/** Send what is due right now instead of waiting for the next minute. */
aiqAdminRouter.post('/emails/run', h(async (req, res) => {
  const s = settings();
  if (s.emails !== 'on') return res.status(409).json({ error: 'Reminder emails are switched off.' });
  const sent = await aiqEmails.sendDueEmails(s);
  await audit(req, 'aiq.email.run', JSON.stringify(sent));
  res.json({ sent, last_run: aiqEmails.lastEmailRun() });
}));

aiqAdminRouter.get('/ambassadors', h(async (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(String(req.query.status)) ? String(req.query.status) : undefined;
  res.json({ rows: await store.listAmbassadors(status) });
}));

aiqAdminRouter.post('/ambassadors/:id/decide', h(async (req, res) => {
  const status = req.body?.status === 'approved' ? 'approved' : req.body?.status === 'rejected' ? 'rejected' : null;
  if (!status) return res.status(400).json({ error: 'status must be approved or rejected' });
  const ok = await store.decideAmbassador(String(req.params.id), status, new Date().toISOString());
  if (!ok) return res.status(404).json({ error: 'No such application.' });
  ambBoardCache = null;
  await audit(req, 'aiq.ambassador.' + status, String(req.params.id));
  res.json({ ok: true });
}));

aiqAdminRouter.post('/coins/sweep', h(async (req, res) => {
  const paid = await sweepAiqCoins();
  await audit(req, 'aiq.coins.sweep', `${paid} grants`);
  res.json({ paid });
}));

// ---------------------------------------------------------------------------
// Admin: Phase 3 war room (AIQ_NEXT_LEVEL_PLAN.md §3.3–§3.6)
// ---------------------------------------------------------------------------

aiqAdminRouter.get('/live', h(async (_req, res) => {
  const now = Date.now();
  const t0 = Date.now();
  let dbMs: number | null = null;
  try { await aq('SELECT 1'); dbMs = Date.now() - t0; } catch { dbMs = null; }
  const s = settings();
  res.json({
    at: new Date(now).toISOString(),
    db_ms: dbMs,
    counts: await store.liveCounts(new Date(now).toISOString()),
    lobby_now: live.presentCount(now),
    saves_5min: live.saveStats(now, 5),
    top_error: live.topError(),
    errors: live.recentErrors(),
    controls: { extend_minutes: s.extend_minutes, starts_paused: s.starts_paused, banner: s.banner, test: s.test },
    help_open: await store.listHelp('open', 25),
  });
}));

aiqAdminRouter.post('/help/:id/done', h(async (req, res) => {
  if (!(await store.closeHelp(String(req.params.id)))) return res.status(404).json({ error: 'Not found.' });
  res.json({ ok: true });
}));

aiqAdminRouter.get('/help', h(async (_req, res) => {
  res.json({ rows: await store.listHelp('all', 200) });
}));

aiqAdminRouter.post('/integrity/run', h(async (req, res) => {
  const out = await svc.runIntegrity();
  await audit(req, 'aiq.integrity.run', JSON.stringify(out));
  res.json(out);
}));

aiqAdminRouter.get('/integrity', h(async (_req, res) => {
  res.json({ rows: await store.flaggedList() });
}));

aiqAdminRouter.post('/integrity/:id/clear', h(async (req, res) => {
  if (!(await store.clearFlag(String(req.params.id)))) return res.status(404).json({ error: 'No attempt for that student.' });
  await audit(req, 'aiq.integrity.clear', String(req.params.id));
  res.json({ ok: true });
}));

aiqAdminRouter.get('/extra-time', h(async (_req, res) => {
  res.json({ rows: await store.extraTimeList() });
}));

/** Grant extra test minutes to one student, by email or user id (accessibility, §3.6). */
aiqAdminRouter.post('/extra-time', h(async (req, res) => {
  const reg = req.body?.email ? await store.registrationByEmail(String(req.body.email)) : await store.getRegistration(String(req.body?.user_id || ''));
  if (!reg) return res.status(404).json({ error: 'No AIQ registration with that email.' });
  const out = await svc.setExtraTime(reg.user_id, req.body?.minutes);
  await audit(req, 'aiq.extra_time', `${reg.user_id} ${out.extra_minutes} min`);
  res.json({ ...out, name: reg.name, email: reg.email });
}));

// ---------------------------------------------------------------------------
// Phase 4 (AIQ_NEXT_LEVEL_PLAN.md): public result page and Hall of Fame
// ---------------------------------------------------------------------------

aiqRouter.get('/r/:code', h(async (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=60');
  res.json(await svc.publicResult(settings(), req.params.code));
}));

let hofCache: { at: number; body: any } | null = null;
aiqRouter.get('/hall-of-fame', h(async (_req, res) => {
  const s = settings();
  if (!s.results_published) { hofCache = null; return res.status(403).json({ error: 'Results are not out yet.', code: 'not_published' }); }
  if (!hofCache || Date.now() - hofCache.at > 5 * 60_000) hofCache = { at: Date.now(), body: await svc.hallOfFame(s) };
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json(hofCache.body);
}));

/** Top 1% of each track, as CSV, for unlocking their free AI.FIRST access. */
aiqAdminRouter.get('/elite.csv', h(async (req, res) => {
  const rows = await store.eliteList();
  const head = ['user_id', 'name', 'email', 'track', 'institution', 'score', 'rank_national'];
  const lines = [head.join(',')].concat(rows.map((r: any) => [r.user_id, r.name, r.email, r.track, r.institution_name, r.score, r.rank_national].map(csvCell).join(',')));
  await audit(req, 'aiq.elite.export', `${rows.length} students`);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="aiq-top-1-percent.csv"');
  res.send('\ufeff' + lines.join('\r\n'));
}));

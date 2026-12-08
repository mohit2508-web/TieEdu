import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import type { Db } from '../db/db';
import type { ExamConfig } from '../config';
import { STAFF_ROLE_LABELS, STAFF_ROLES, ORG_MEMBER_ROLES, ACCESS_SCOPES, assignableRoles } from '../auth/permissions';
import { HttpError, requirePerm, type StaffCtx } from '../services/context';
import { readSession, revokeSession, type SessionRow } from '../services/sessions';
import * as staff from '../services/staff';
import * as orgs from '../services/orgs';
import * as access from '../services/access';
import * as ops from '../services/ops';
import * as candidates from '../services/candidates';
import * as content from '../services/content';
import * as assessments from '../services/assessments';
import * as sittings from '../services/sittings';
import * as attempts from '../services/attempts';
import * as orgAuth from '../services/orgAuth';
import * as orgWs from '../services/orgWorkspace';
import * as drives from '../services/drives';
import * as driveCand from '../services/driveCandidate';
import * as results from '../services/results';
import * as bridge from '../services/bridge';
import * as proctoring from '../services/proctoring';
import * as control from '../services/control';
import * as integrity from '../services/integrity';
import * as seb from '../services/seb';
import * as centre from '../services/centre';
import * as marking from '../services/marking';
import * as trace from '../services/trace';
import * as contests from '../services/contests';
import type { SebProof } from '../seb/config';
import { verifyLocal, type MediaStore } from '../media/storage';
import fs from 'node:fs';
import path from 'node:path';
import type { OrgCtx } from '../services/orgAuth';
import { orgConsoleRoute, orgStaffCtx } from '../services/orgStaff';
import { RateLimiter, rateLimitMiddleware } from '../lib/rateLimit';
import { deepHealth } from '../services/opsHealth';
import * as privacy from '../services/privacy';
import crypto from 'node:crypto';
import { createRunnerEngine, type RunnerEngine } from '../runner/engine';
import { pistonExecutor } from '../runner/judge';
import { CODE_LANGS, DIFFICULTIES, KIND_LABELS, SOURCE_TYPES } from '../content/rules';

/**
 * TiEEdu Exam HTTP API (TIEEDU_EXAM_PORTAL_PLAN.md §8.4).
 *
 * Sessions live in httpOnly, SameSite=Strict cookies. Every request that
 * changes something must also send `X-Exam-Client: web`; a cross-site form
 * cannot set that header, so this blocks CSRF on top of SameSite.
 */

export const STAFF_COOKIE = 'ex_staff';
export const CANDIDATE_COOKIE = 'ex_cand';
export const ORG_COOKIE = 'ex_org';

type Deps = Pick<ExamConfig, 'dataKey' | 'superAdminIps' | 'cookieSecure' | 'trustProxy' | 'webUrl'> & { healthToken?: string | null; bridge?: ExamConfig['bridge']; media?: MediaStore | null; localMedia?: { dir: string; secret: Buffer } } & { db: Db; now?: () => Date; engine?: RunnerEngine; /** E9a: request limits; on unless null (load tests). */ rateLimiter?: RateLimiter | null };

declare module 'express-serve-static-core' {
  interface Request {
    staff?: StaffCtx;
    staffSession?: SessionRow;
    candidateSession?: SessionRow;
    org?: OrgCtx;
    orgSession?: SessionRow;
  }
}

const ah = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) =>
  fn(req, res).then((out) => {
    if (!res.headersSent) res.json(out ?? { ok: true });
  }, next);

export function createApp(deps: Deps) {
  const { db } = deps;
  const now = deps.now ?? (() => new Date());
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', deps.trustProxy);
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } } }));
  // Question imports can be large; everything else stays small.
  app.use('/v1/ops/banks/:id/import', express.json({ limit: '5mb' }));
  app.use('/v1/media/local', express.raw({ type: ['image/jpeg', 'image/webp', 'image/png', 'application/pdf', 'audio/webm', 'audio/ogg', 'audio/mp4'], limit: '11mb' }));
  app.use(express.json({ limit: '300kb' }));
  app.use(cookieParser());
  // E9a: request limits (lib/rateLimit.ts): per session for the exam itself, per IP only for sign-in and public pages.
  if (deps.rateLimiter !== null) app.use(rateLimitMiddleware(deps.rateLimiter ?? new RateLimiter()));
  // E9a: Content-Security-Policy reports (report-only for now): logged, nothing stored.
  app.post('/v1/csp-report', express.json({ type: ['application/csp-report', 'application/reports+json', 'application/json'], limit: '16kb' }), (req, res) => {
    const r = (req.body && (req.body['csp-report'] || (Array.isArray(req.body) ? req.body[0]?.body : req.body))) || {};
    const s = (v: unknown) => String(v ?? '').slice(0, 200).replace(/\s+/g, ' ');
    console.log(`[csp] ${s(r['violated-directive'] ?? r.effectiveDirective)} blocked=${s(r['blocked-uri'] ?? r.blockedURL)} page=${s(r['document-uri'] ?? r.documentURL)}`);
    res.status(204).end();
  });

  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use((req, _res, next) => {
    // Local picture uploads are authorised by their own signed URL (like S3), not by cookies.
    if (req.path.startsWith('/v1/media/local/')) return next();
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.get('x-exam-client') !== 'web') {
      return next(new HttpError(403, 'Missing client header.', 'csrf'));
    }
    next();
  });

  const ip = (req: Request) => req.ip || req.socket.remoteAddress || 'unknown';
  const ua = (req: Request) => req.get('user-agent') || null;
  const setCookie = (res: Response, name: string, token: string, maxAgeMs: number) =>
    res.cookie(name, token, { httpOnly: true, sameSite: 'strict', secure: deps.cookieSecure, path: '/', maxAge: maxAgeMs });

  // ---- staff session guards ------------------------------------------------
  const staffSession = (stages: SessionRow['stage'][]) => async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const s = await readSession(db, req.cookies?.[STAFF_COOKIE], 'staff', now());
      if (!s || !stages.includes(s.stage)) throw new HttpError(401, 'Sign in again.', 'signin');
      req.staffSession = s;
      next();
    } catch (e) {
      next(e);
    }
  };
  const requireStaff = async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const s = await readSession(db, req.cookies?.[STAFF_COOKIE], 'staff', now());
      if ((!s || s.stage !== 'full') && orgConsoleRoute(req.method, req.path)) {
        // E8a: an organisation's own people, on their own question bank, assessments and exams only.
        const os = await readSession(db, req.cookies?.[ORG_COOKIE], 'org', now());
        if (os && os.stage === 'full') {
          const octx = await orgAuth.orgContext(db, os, ip(req), now());
          if (!octx) throw new HttpError(401, 'Your account is no longer active.', 'signin');
          req.orgSession = os;
          req.org = octx;
          req.staff = orgStaffCtx(octx);
          return next();
        }
      }
      if (!s || s.stage !== 'full') throw new HttpError(401, 'Sign in again.', 'signin');
      const ctx = await staff.staffContext(db, s, ip(req), now());
      if (!ctx) throw new HttpError(401, 'Your account is no longer active.', 'signin');
      // Super admin sessions only work from the allowed network, on every request.
      if (ctx.roles.includes('super_admin') && deps.superAdminIps.length > 0 && !deps.superAdminIps.includes(ip(req))) {
        throw new HttpError(403, 'Super admin access is only allowed from the approved office network.');
      }
      req.staffSession = s;
      req.staff = ctx;
      next();
    } catch (e) {
      next(e);
    }
  };
  const requireCandidate = async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const s = await readSession(db, req.cookies?.[CANDIDATE_COOKIE], 'candidate', now());
      if (!s) throw new HttpError(401, 'Sign in again.', 'signin');
      req.candidateSession = s;
      next();
    } catch (e) {
      next(e);
    }
  };

  const r = express.Router();

  // E9b: the monitor's and deploy script's view (token in x-health-token; absent token config = no route).
  r.get('/health/deep', async (req, res, next) => {
    try {
      const t = deps.healthToken;
      const given = req.get('x-health-token') || '';
      if (!t || given.length !== t.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(t))) return res.status(404).json({ error: 'Not found.' });
      const h = await deepHealth(db, engine.lastTickAt(), now());
      res.status(h.ok ? 200 : 503).json(h);
    } catch (e) {
      next(e);
    }
  });
  r.get('/health', ah(async () => {
    await db.query('SELECT 1');
    return { ok: true, service: 'tieedu-exam-api' };
  }));

  // ---- staff auth ----------------------------------------------------------
  r.post('/staff/auth/login', ah(async (req, res) => {
    const out = await staff.login(db, { email: req.body?.email, password: req.body?.password, ip: ip(req), userAgent: ua(req), superAdminIps: deps.superAdminIps }, now());
    setCookie(res, STAFF_COOKIE, out.token, 10 * 60_000);
    return { stage: out.stage };
  }));
  r.get('/staff/auth/enroll', staffSession(['2fa_enroll']), ah(async (req) => staff.startEnrollment(db, req.staffSession!, deps.dataKey)));
  r.post('/staff/auth/enroll', staffSession(['2fa_enroll']), ah(async (req, res) => {
    const out = await staff.confirmEnrollment(db, req.staffSession!, req.cookies[STAFF_COOKIE], req.body?.code, deps.dataKey, ip(req), ua(req), now());
    setCookie(res, STAFF_COOKIE, out.token, 12 * 3600_000);
    return { recoveryCodes: out.recoveryCodes };
  }));
  r.post('/staff/auth/verify', staffSession(['2fa_verify']), ah(async (req, res) => {
    const out = await staff.verifySecondFactor(db, req.staffSession!, req.cookies[STAFF_COOKIE], { code: req.body?.code, recoveryCode: req.body?.recoveryCode }, deps.dataKey, ip(req), ua(req), now());
    setCookie(res, STAFF_COOKIE, out.token, 12 * 3600_000);
    return { ok: true };
  }));
  r.post('/staff/auth/logout', ah(async (req, res) => {
    await revokeSession(db, req.cookies?.[STAFF_COOKIE], now());
    res.clearCookie(STAFF_COOKIE, { path: '/' });
    return { ok: true };
  }));
  r.get('/staff/invite/:token', ah(async (req) => staff.describeInvite(db, req.params.token, now())));
  r.post('/staff/invite/:token', ah(async (req) => staff.acceptInvite(db, req.params.token, req.body?.password, ip(req), now())));
  r.get('/staff/me', requireStaff, ah(async (req) => {
    const s = await staff.getStaff(db, req.staff!.staffId);
    return {
      staff: staff.publicStaff(s!, req.staff!.roles.map((role) => ({ role, status: 'active' }))),
      permissions: [...req.staff!.perms],
      assignableRoles: assignableRoles(req.staff!.roles),
    };
  }));
  r.get('/console/me', requireStaff, ah(async (req) => {
    // E8a: the console's "who am I": TiEEdu staff, or an organisation member.
    if (req.staff!.orgScope) {
      const o = req.org!;
      return {
        staff: { staffId: o.memberId, email: o.email, name: o.name, status: 'active', twoFactor: true, roles: [] },
        permissions: [...req.staff!.perms],
        assignableRoles: [],
        org: { orgId: o.orgId, name: o.orgName, type: o.orgType, status: o.orgStatus, role: o.role },
      };
    }
    const s = await staff.getStaff(db, req.staff!.staffId);
    return {
      staff: staff.publicStaff(s!, req.staff!.roles.map((role) => ({ role, status: 'active' }))),
      permissions: [...req.staff!.perms],
      assignableRoles: assignableRoles(req.staff!.roles),
    };
  }));

  // ---- ops console ---------------------------------------------------------
  r.get('/ops/catalogue', requireStaff, ah(async () => ({
    staffRoles: STAFF_ROLES.map((role) => ({ role, label: STAFF_ROLE_LABELS[role] })),
    orgMemberRoles: ORG_MEMBER_ROLES,
    accessScopes: ACCESS_SCOPES,
  })));
  r.get('/ops/summary', requireStaff, ah(async (req) => ops.summary(db, req.staff!)));

  r.get('/ops/staff', requireStaff, ah(async (req) => ({ staff: await staff.listStaff(db, req.staff!) })));
  r.post('/ops/staff', requireStaff, ah(async (req) => staff.createStaff(db, req.staff!, req.body || {}, deps.webUrl)));
  r.post('/ops/staff/:id/reinvite', requireStaff, ah(async (req) => staff.reinvite(db, req.staff!, req.params.id, deps.webUrl)));
  r.post('/ops/staff/:id/roles', requireStaff, ah(async (req) => staff.grantRole(db, req.staff!, req.params.id, req.body?.role)));
  r.post('/ops/staff/:id/roles/:role/approve', requireStaff, ah(async (req) => staff.decideRole(db, req.staff!, req.params.id, req.params.role, true)));
  r.post('/ops/staff/:id/roles/:role/reject', requireStaff, ah(async (req) => staff.decideRole(db, req.staff!, req.params.id, req.params.role, false)));
  r.post('/ops/staff/:id/roles/:role/revoke', requireStaff, ah(async (req) => staff.revokeRole(db, req.staff!, req.params.id, req.params.role)));
  r.post('/ops/staff/:id/disable', requireStaff, ah(async (req) => staff.setDisabled(db, req.staff!, req.params.id, true)));
  r.post('/ops/staff/:id/enable', requireStaff, ah(async (req) => staff.setDisabled(db, req.staff!, req.params.id, false)));
  r.post('/ops/staff/:id/reset-2fa', requireStaff, ah(async (req) => staff.resetTwoFactor(db, req.staff!, req.params.id)));

  r.get('/ops/orgs', requireStaff, ah(async (req) => ({ orgs: await orgs.listOrgs(db, req.staff!, req.query) })));
  r.post('/ops/orgs', requireStaff, ah(async (req) => orgs.createOrg(db, req.staff!, req.body || {})));
  r.get('/ops/orgs/:id', requireStaff, ah(async (req) => orgs.getOrg(db, req.staff!, req.params.id)));
  r.patch('/ops/orgs/:id', requireStaff, ah(async (req) => orgs.updateOrg(db, req.staff!, req.params.id, req.body || {})));
  r.post('/ops/orgs/:id/submit', requireStaff, ah(async (req) => orgs.submitOrg(db, req.staff!, req.params.id, req.body || {})));
  r.post('/ops/orgs/:id/verify', requireStaff, ah(async (req) => orgs.decideOrg(db, req.staff!, req.params.id, true, req.body || {})));
  r.post('/ops/orgs/:id/reject', requireStaff, ah(async (req) => orgs.decideOrg(db, req.staff!, req.params.id, false, req.body || {})));
  r.post('/ops/orgs/:id/suspend', requireStaff, ah(async (req) => orgs.suspendOrg(db, req.staff!, req.params.id, req.body || {})));
  r.post('/ops/orgs/:id/members', requireStaff, ah(async (req) => orgs.addMember(db, req.staff!, req.params.id, req.body || {})));
  r.delete('/ops/orgs/:id/members/:memberId', requireStaff, ah(async (req) => orgs.removeMember(db, req.staff!, req.params.id, req.params.memberId)));

  r.get('/ops/access', requireStaff, ah(async (req) => ({ grants: await access.listGrants(db, req.staff!, req.query) })));
  r.post('/ops/access', requireStaff, ah(async (req) => access.requestGrant(db, req.staff!, req.body || {})));
  r.post('/ops/access/:id/approve', requireStaff, ah(async (req) => access.decideGrant(db, req.staff!, req.params.id, true, req.body || {})));
  r.post('/ops/access/:id/reject', requireStaff, ah(async (req) => access.decideGrant(db, req.staff!, req.params.id, false, req.body || {})));
  r.post('/ops/access/:id/revoke', requireStaff, ah(async (req) => access.revokeGrant(db, req.staff!, req.params.id, req.body || {})));

  r.get('/ops/tasks', requireStaff, ah(async (req) => ({ tasks: await ops.listTasks(db, req.staff!, req.query) })));
  r.post('/ops/tasks/:id/close', requireStaff, ah(async (req) => ops.closeTask(db, req.staff!, req.params.id, req.body || {})));

  r.get('/ops/audit', requireStaff, ah(async (req) => ops.listAudit(db, req.staff!, req.query)));
  r.get('/ops/audit/verify', requireStaff, ah(async (req) => ops.verifyAudit(db, req.staff!)));

  // ---- E1 content: banks, passages, questions, review --------------------------
  const K = deps.dataKey;
  r.get('/ops/content/catalogue', requireStaff, ah(async () => ({ kinds: KIND_LABELS, difficulties: DIFFICULTIES, languages: CODE_LANGS, sources: SOURCE_TYPES })));
  r.get('/ops/banks', requireStaff, ah(async (req) => ({ banks: await content.listBanks(db, req.staff!) })));
  r.post('/ops/banks', requireStaff, ah(async (req) => content.createBank(db, req.staff!, req.body || {})));
  r.patch('/ops/banks/:id', requireStaff, ah(async (req) => content.updateBank(db, req.staff!, req.params.id, req.body || {})));
  r.get('/ops/banks/:id/items', requireStaff, ah(async (req) => ({ items: await content.listItems(db, req.staff!, req.params.id, req.query, K) })));
  r.post('/ops/banks/:id/items', requireStaff, ah(async (req) => content.createItem(db, req.staff!, req.params.id, req.body || {}, K)));
  r.post('/ops/banks/:id/import', requireStaff, ah(async (req) => content.importItems(db, req.staff!, req.params.id, req.body?.rows, K)));
  r.get('/ops/banks/:id/passages', requireStaff, ah(async (req) => ({ passages: await content.listPassages(db, req.staff!, req.params.id, K) })));
  r.post('/ops/banks/:id/passages', requireStaff, ah(async (req) => content.savePassage(db, req.staff!, req.params.id, null, req.body || {}, K)));
  r.patch('/ops/banks/:id/passages/:pid', requireStaff, ah(async (req) => content.savePassage(db, req.staff!, req.params.id, req.params.pid, req.body || {}, K)));
  r.get('/ops/items/review-queue', requireStaff, ah(async (req) => ({ items: await content.reviewQueue(db, req.staff!) })));
  r.get('/ops/items/:id', requireStaff, ah(async (req) => content.getItem(db, req.staff!, req.params.id, K)));
  r.patch('/ops/items/:id', requireStaff, ah(async (req) => content.updateItem(db, req.staff!, req.params.id, req.body || {}, K)));
  r.post('/ops/items/:id/submit', requireStaff, ah(async (req) => content.submitItem(db, req.staff!, req.params.id, req.body || {}, K)));
  r.get('/ops/items/:id/review', requireStaff, ah(async (req) => content.reviewView(db, req.staff!, req.params.id, K)));
  r.post('/ops/items/:id/review', requireStaff, ah(async (req) => content.reviewItem(db, req.staff!, req.params.id, req.body || {}, K)));
  r.post('/ops/items/:id/retire', requireStaff, ah(async (req) => content.retireItem(db, req.staff!, req.params.id, req.body || {})));

  // ---- E1 assessments ----------------------------------------------------------
  r.get('/ops/assessments', requireStaff, ah(async (req) => ({ assessments: await assessments.listAssessments(db, req.staff!) })));
  r.post('/ops/assessments', requireStaff, ah(async (req) => assessments.createAssessment(db, req.staff!, req.body || {})));
  r.get('/ops/assessments/:id', requireStaff, ah(async (req) => assessments.getAssessment(db, req.staff!, req.params.id)));
  r.patch('/ops/assessments/:id', requireStaff, ah(async (req) => assessments.updateAssessment(db, req.staff!, req.params.id, req.body || {})));
  r.post('/ops/assessments/:id/request-publish', requireStaff, ah(async (req) => assessments.requestPublish(db, req.staff!, req.params.id, req.body || {})));
  r.post('/ops/assessments/:id/withdraw', requireStaff, ah(async (req) => assessments.withdrawPublish(db, req.staff!, req.params.id)));
  r.post('/ops/assessments/:id/publish', requireStaff, ah(async (req) => assessments.decidePublish(db, req.staff!, req.params.id, true, req.body || {})));
  r.post('/ops/assessments/:id/reject', requireStaff, ah(async (req) => assessments.decidePublish(db, req.staff!, req.params.id, false, req.body || {})));

  // ---- E2 sittings (staff) -------------------------------------------------------
  const engine = deps.engine ?? createRunnerEngine(db, deps.dataKey, pistonExecutor(undefined), 2, deps.bridge ?? null);
  r.get('/ops/sittings', requireStaff, ah(async (req) => ({ sittings: await sittings.listSittings(db, req.staff!) })));
  r.post('/ops/sittings', requireStaff, ah(async (req) => sittings.createSitting(db, req.staff!, req.body || {})));
  r.get('/ops/sittings/:id', requireStaff, ah(async (req) => sittings.getSitting(db, req.staff!, req.params.id)));
  r.post('/ops/sittings/:id/candidates', requireStaff, ah(async (req) => sittings.addCandidates(db, req.staff!, req.params.id, req.body || {})));
  r.delete('/ops/sittings/:id/candidates/:cid', requireStaff, ah(async (req) => sittings.removeCandidate(db, req.staff!, req.params.id, req.params.cid)));
  r.post('/ops/sittings/:id/regrade', requireStaff, ah(async (req) => sittings.regrade(db, req.staff!, req.params.id)));
  r.post('/ops/sittings/:id/cancel', requireStaff, ah(async (req) => sittings.cancelSitting(db, req.staff!, req.params.id, req.body || {})));
  r.get('/ops/sittings/:id/results.csv', requireStaff, async (req, res, next) => {
    try {
      const out = await sittings.resultsCsv(db, req.staff!, req.params.id);
      res.setHeader('content-type', 'text/csv; charset=utf-8');
      res.setHeader('content-disposition', `attachment; filename="${out.filename}"`);
      res.send(`﻿${out.csv}`);
    } catch (e) {
      next(e);
    }
  });
  r.post('/ops/sittings/:id/extend-all', requireStaff, ah(async (req) => sittings.extendAll(db, req.staff!, req.params.id, req.body || {})));
  r.post('/ops/attempts/:id/extend', requireStaff, ah(async (req) => sittings.extendTime(db, req.staff!, req.params.id, req.body || {})));
  r.post('/ops/attempts/:id/submit', requireStaff, ah(async (req) => sittings.forceSubmit(db, req.staff!, req.params.id, req.body || {}, engine.onSubmitted)));

  // ---- E2 exams (candidate) --------------------------------------------------------
  const cid = (req: Request) => req.candidateSession!.subject_id;
  // E9c (DPDP): the candidate's own data, and deleting the account.
  r.get('/candidate/my-data', requireCandidate, async (req, res, next) => {
    try {
      const data = await privacy.exportMyData(db, cid(req), now());
      res.setHeader('content-disposition', `attachment; filename="tieedu-exam-my-data-${now().toISOString().slice(0, 10)}.json"`);
      res.json(data);
    } catch (e) {
      next(e);
    }
  });
  r.get('/candidate/account/delete', requireCandidate, ah(async (req) => ({ blockers: await privacy.eraseBlockers(db, cid(req)) })));
  r.post('/candidate/account/delete', requireCandidate, ah(async (req, res) => {
    const out = await privacy.eraseCandidate(db, cid(req), req.body || {}, now());
    res.clearCookie(CANDIDATE_COOKIE, { path: '/' });
    return out;
  }));
  r.get('/candidate/sittings', requireCandidate, ah(async (req) => ({ sittings: await attempts.mySittings(db, cid(req), now()), serverNow: now() })));
  r.post('/candidate/sittings/join', requireCandidate, ah(async (req) => attempts.joinByCode(db, cid(req), req.body?.code, now(), ip(req))));
  r.post('/candidate/sittings/:id/open', requireCandidate, ah(async (req) => attempts.openAttempt(db, cid(req), req.params.id, deps.dataKey, now(), ip(req), ua(req))));
  r.get('/candidate/attempts/:id/paper', requireCandidate, ah(async (req) => attempts.preload(db, cid(req), req.params.id, now())));
  /** What SEB sent with this request (headers), plus the JS-API values the page may add. */
  const sebProof = (req: express.Request): SebProof => ({
    requestUrl: `${new URL(deps.webUrl).origin}${req.originalUrl}`,
    configKeyHash: req.get('x-safeexambrowser-configkeyhash') || null,
    requestHash: req.get('x-safeexambrowser-requesthash') || null,
    js: (req.body?.seb as SebProof['js']) || null,
    userAgent: req.get('user-agent') || null,
  });
  // L3: answers, events, runs and submit only from the SEB session that started the exam.
  r.use('/candidate/attempts/:id/:action', (req, res, next) => {
    if (!['answers', 'events', 'runs', 'submit', 'answer-file', 'next-section'].includes(req.params.action) || req.method !== 'POST') return next();
    seb.sebGuard(db, req.params.id, req.get('x-exam-seb') || undefined)
      .then(() => centre.centreGuard(db, req.params.id, ip(req)))
      .then(() => next(), next);
  });
  r.post('/candidate/attempts/:id/start', requireCandidate, ah(async (req) => attempts.start(db, cid(req), req.params.id, (req.body?.client as Record<string, unknown>) || {}, deps.dataKey, now(), ip(req), { proof: sebProof(req), webUrl: deps.webUrl })));
  r.get('/candidate/attempts/:id/state', requireCandidate, ah(async (req) => attempts.state(db, cid(req), req.params.id, now())));
  r.post('/candidate/attempts/:id/next-section', requireCandidate, ah(async (req) => attempts.nextSection(db, cid(req), req.params.id, now(), ip(req))));
  r.post('/candidate/attempts/:id/answers', requireCandidate, ah(async (req) => attempts.saveAnswers(db, cid(req), req.params.id, req.body?.answers, now())));
  r.post('/candidate/attempts/:id/events', requireCandidate, ah(async (req) => attempts.reportEvents(db, cid(req), req.params.id, req.body?.events, deps.dataKey, now(), engine.onSubmitted)));
  r.post('/candidate/attempts/:id/runs', requireCandidate, ah(async (req) => attempts.requestRun(db, cid(req), req.params.id, req.body || {}, now())));
  r.get('/candidate/attempts/:id/runs/:runId', requireCandidate, ah(async (req) => attempts.getRun(db, cid(req), req.params.id, req.params.runId)));
  r.post('/candidate/attempts/:id/submit', requireCandidate, ah(async (req) => attempts.submit(db, cid(req), req.params.id, now(), ip(req), engine.onSubmitted)));
  r.get('/candidate/attempts/:id/receipt', requireCandidate, ah(async (req) => attempts.receipt(db, cid(req), req.params.id, now())));
  r.get('/server-time', ah(async () => ({ serverNow: now() })));

  // ---- E3a organisation sign-in and workspace ---------------------------------------
  const orgSession = (stages: SessionRow['stage'][]) => async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const s = await readSession(db, req.cookies?.[ORG_COOKIE], 'org', now());
      if (!s || !stages.includes(s.stage)) throw new HttpError(401, 'Sign in again.', 'signin');
      req.orgSession = s;
      next();
    } catch (e) {
      next(e);
    }
  };
  const requireOrg = async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const s = await readSession(db, req.cookies?.[ORG_COOKIE], 'org', now());
      if (!s || s.stage !== 'full') throw new HttpError(401, 'Sign in again.', 'signin');
      const ctx = await orgAuth.orgContext(db, s, ip(req), now());
      if (!ctx) throw new HttpError(401, 'Your account is no longer active.', 'signin');
      req.orgSession = s;
      req.org = ctx;
      next();
    } catch (e) {
      next(e);
    }
  };
  r.post('/org/auth/login', ah(async (req, res) => {
    const out = await orgAuth.login(db, { email: req.body?.email, password: req.body?.password, ip: ip(req), userAgent: ua(req) }, now());
    setCookie(res, ORG_COOKIE, out.token, 10 * 60_000);
    return { stage: out.stage };
  }));
  r.get('/org/auth/enroll', orgSession(['2fa_enroll']), ah(async (req) => orgAuth.startEnrollment(db, req.orgSession!, deps.dataKey)));
  r.post('/org/auth/enroll', orgSession(['2fa_enroll']), ah(async (req, res) => {
    const out = await orgAuth.confirmEnrollment(db, req.orgSession!, req.cookies[ORG_COOKIE], req.body?.code, deps.dataKey, ip(req), ua(req), now());
    setCookie(res, ORG_COOKIE, out.token, 12 * 3600_000);
    return { recoveryCodes: out.recoveryCodes };
  }));
  r.post('/org/auth/verify', orgSession(['2fa_verify']), ah(async (req, res) => {
    const out = await orgAuth.verifySecondFactor(db, req.orgSession!, req.cookies[ORG_COOKIE], { code: req.body?.code, recoveryCode: req.body?.recoveryCode }, deps.dataKey, ip(req), ua(req), now());
    setCookie(res, ORG_COOKIE, out.token, 12 * 3600_000);
    return { ok: true };
  }));
  r.post('/org/auth/logout', ah(async (req, res) => {
    await revokeSession(db, req.cookies?.[ORG_COOKIE], now());
    res.clearCookie(ORG_COOKIE, { path: '/' });
    return { ok: true };
  }));
  r.get('/org/invite/:token', ah(async (req) => orgAuth.describeInvite(db, req.params.token, now())));
  r.post('/org/invite/:token', ah(async (req) => orgAuth.acceptInvite(db, req.params.token, req.body?.password, ip(req), now())));
  r.get('/org/home', requireOrg, ah(async (req) => orgWs.home(db, req.org!)));
  r.get('/org/agreement', requireOrg, ah(async (req) => orgWs.getAgreement(db, req.org!)));
  r.post('/org/agreement', requireOrg, ah(async (req) => orgWs.acceptAgreement(db, req.org!, req.body || {})));
  r.get('/org/page', requireOrg, ah(async (req) => orgWs.getPage(db, req.org!)));
  r.put('/org/page', requireOrg, ah(async (req) => orgWs.savePage(db, req.org!, req.body || {})));
  r.post('/org/page/publish', requireOrg, ah(async (req) => orgWs.setPagePublished(db, req.org!, true)));
  r.post('/org/page/unpublish', requireOrg, ah(async (req) => orgWs.setPagePublished(db, req.org!, false)));
  r.get('/org/members', requireOrg, ah(async (req) => ({ members: await orgWs.listMembers(db, req.org!) })));
  r.post('/org/members', requireOrg, ah(async (req) => orgWs.inviteMember(db, req.org!, req.body || {}, deps.webUrl)));
  r.post('/org/members/:id/reinvite', requireOrg, ah(async (req) => orgWs.reinviteMember(db, req.org!, req.params.id, deps.webUrl)));
  r.delete('/org/members/:id', requireOrg, ah(async (req) => orgWs.removeMember(db, req.org!, req.params.id)));

  // ---- E3b drives: organisation ---------------------------------------------------------
  r.get('/org/assessments', requireOrg, ah(async (req) => ({ assessments: await drives.usableAssessments(db, req.org!) })));
  r.get('/org/drives', requireOrg, ah(async (req) => ({ drives: await drives.listDrives(db, req.org!) })));
  r.post('/org/drives', requireOrg, ah(async (req) => drives.createDrive(db, req.org!, req.body || {})));
  r.get('/org/drives/:id', requireOrg, ah(async (req) => drives.getDrive(db, req.org!, req.params.id)));
  r.patch('/org/drives/:id', requireOrg, ah(async (req) => drives.updateDrive(db, req.org!, req.params.id, req.body || {})));
  r.post('/org/drives/:id/rounds', requireOrg, ah(async (req) => drives.addRound(db, req.org!, req.params.id, req.body || {})));
  r.delete('/org/drives/:id/rounds/:rid', requireOrg, ah(async (req) => drives.removeRound(db, req.org!, req.params.id, req.params.rid)));
  r.post('/org/drives/:id/rounds/:rid/slots', requireOrg, ah(async (req) => drives.addSlot(db, req.org!, req.params.id, req.params.rid, req.body || {})));
  r.delete('/org/drives/:id/slots/:sid', requireOrg, ah(async (req) => drives.removeSlot(db, req.org!, req.params.id, req.params.sid)));
  r.post('/org/drives/:id/launch', requireOrg, ah(async (req) => drives.launchDrive(db, req.org!, req.params.id)));
  r.post('/org/drives/:id/withdraw', requireOrg, ah(async (req) => drives.withdrawLaunch(db, req.org!, req.params.id)));
  r.post('/org/drives/:id/close', requireOrg, ah(async (req) => drives.closeDrive(db, req.org!, req.params.id, false, req.body?.reason)));
  r.post('/org/drives/:id/cancel', requireOrg, ah(async (req) => drives.closeDrive(db, req.org!, req.params.id, true, req.body?.reason)));
  r.get('/org/drives/:id/registrations', requireOrg, ah(async (req) => ({ registrations: await drives.listRegistrations(db, req.org!, req.params.id) })));
  r.post('/org/drives/:id/invites', requireOrg, ah(async (req) => drives.createInvites(db, req.org!, req.params.id, req.body || {}, deps.webUrl)));

  // ---- E3b drives: exam team approval ------------------------------------------------------
  r.get('/ops/drives', requireStaff, ah(async (req) => ({ drives: await drives.opsListDrives(db, req.staff!, req.query) })));
  r.post('/ops/drives/:id/approve', requireStaff, ah(async (req) => drives.opsDecideDrive(db, req.staff!, req.params.id, true, req.body || {})));
  r.post('/ops/drives/:id/send-back', requireStaff, ah(async (req) => drives.opsDecideDrive(db, req.staff!, req.params.id, false, req.body || {})));

  // ---- E3b drives: public and candidate -----------------------------------------------------
  const inviteQ = (req: Request) => (typeof req.query.invite === 'string' ? req.query.invite.slice(0, 100) : null);
  r.get('/public/drives', ah(async (req) => ({ drives: await driveCand.publicDrives(db, now(), req.query) })));
  r.get('/public/drives/:slug', ah(async (req) => driveCand.publicDrive(db, req.params.slug, inviteQ(req))));
  r.get('/public/admit/:code', ah(async (req) => driveCand.verifyAdmit(db, req.params.code)));
  r.get('/candidate/drives', requireCandidate, ah(async (req) => ({ drives: await driveCand.myDrives(db, req.candidateSession!.subject_id) })));
  r.get('/candidate/drives/:slug', requireCandidate, ah(async (req) => driveCand.myDrive(db, req.candidateSession!.subject_id, req.params.slug, inviteQ(req), now())));
  r.post('/candidate/drives/:slug/register', requireCandidate, ah(async (req) => driveCand.register(db, req.candidateSession!.subject_id, req.params.slug, req.body || {}, now(), ip(req))));
  r.post('/candidate/drives/:slug/withdraw', requireCandidate, ah(async (req) => driveCand.withdraw(db, req.candidateSession!.subject_id, req.params.slug, now(), ip(req))));
  r.post('/candidate/rounds/:rid/book', requireCandidate, ah(async (req) => driveCand.bookSlot(db, req.candidateSession!.subject_id, req.params.rid, String(req.body?.slotId ?? ''), now(), ip(req))));
  r.get('/candidate/rounds/:rid/admit', requireCandidate, ah(async (req) => driveCand.admitCard(db, req.candidateSession!.subject_id, req.params.rid)));

  // ---- E3c results ------------------------------------------------------------------------
  r.get('/org/drives/:id/report', requireOrg, ah(async (req) => results.driveReport(db, req.org!, req.params.id)));
  r.get('/org/rounds/:rid/results', requireOrg, ah(async (req) => results.roundResults(db, req.org!, req.params.rid)));
  r.post('/org/rounds/:rid/results/compute', requireOrg, ah(async (req) => results.computeResults(db, req.org!, req.params.rid, deps.dataKey)));
  r.put('/org/rounds/:rid/results/rule', requireOrg, ah(async (req) => results.setRule(db, req.org!, req.params.rid, req.body || {})));
  r.post('/org/rounds/:rid/results/:cid/override', requireOrg, ah(async (req) => results.setOverride(db, req.org!, req.params.rid, req.params.cid, req.body || {})));
  r.post('/org/rounds/:rid/results/:cid/interview', requireOrg, ah(async (req) => results.setInterview(db, req.org!, req.params.rid, req.params.cid, req.body || {})));
  r.post('/org/rounds/:rid/results/propose', requireOrg, ah(async (req) => results.proposeRelease(db, req.org!, req.params.rid)));
  r.post('/org/rounds/:rid/results/withdraw', requireOrg, ah(async (req) => results.withdrawProposal(db, req.org!, req.params.rid)));
  r.post('/org/rounds/:rid/results/release', requireOrg, ah(async (req) => results.approveRelease(db, { kind: 'org', ctx: req.org! }, req.params.rid)));
  r.get('/org/rounds/:rid/results.csv', requireOrg, async (req, res, next) => {
    try {
      const out = await results.roundCsv(db, req.org!, req.params.rid);
      res.setHeader('content-type', 'text/csv; charset=utf-8');
      res.setHeader('content-disposition', `attachment; filename="${out.filename}"`);
      res.send(`﻿${out.csv}`);
    } catch (e) {
      next(e);
    }
  });
  r.get('/ops/results/pending', requireStaff, ah(async (req) => ({ rounds: await results.pendingReleases(db, req.staff!) })));
  r.post('/ops/rounds/:rid/results/release', requireStaff, ah(async (req) => results.approveRelease(db, { kind: 'staff', ctx: req.staff! }, req.params.rid)));
  r.get('/public/scorecard/:code', ah(async (req) => results.verifyScorecard(db, req.params.code)));

  // ---- E3d tieedu.in bridge --------------------------------------------------------------
  r.post('/sso/tieedu', ah(async (req, res) => {
    const out = await bridge.ssoLogin(db, deps.bridge ?? null, req.body?.token, ip(req), ua(req), now());
    setCookie(res, CANDIDATE_COOKIE, out.session, 7 * 24 * 3600_000);
    return { redirect: out.redirect };
  }));
  r.get('/ops/bridge', requireStaff, ah(async (req) => bridge.bridgeStatus(db, req.staff!, deps.bridge ?? null)));
  r.post('/ops/bridge/retry', requireStaff, ah(async (req) => bridge.retryFailed(db, req.staff!, now())));

  // ---- E4a proctoring capture ----------------------------------------------------------------
  const media = deps.media ?? null;
  r.get('/candidate/proctoring/consent', requireCandidate, ah(async () => proctoring.consentInfo()));
  r.post('/candidate/attempts/:id/consent', requireCandidate, ah(async (req) => proctoring.acceptConsent(db, cid(req), req.params.id, req.body || {}, now(), ip(req))));
  r.post('/candidate/attempts/:id/media', requireCandidate, ah(async (req) => proctoring.requestUpload(db, media, cid(req), req.params.id, req.body || {}, now())));
  r.post('/candidate/attempts/:id/media/:mid/done', requireCandidate, ah(async (req) => proctoring.markUploaded(db, cid(req), req.params.id, req.params.mid, now())));
  r.post('/candidate/attempts/:id/side-cam', requireCandidate, ah(async (req) => proctoring.createSideCam(db, cid(req), req.params.id, deps.webUrl, now())));
  r.post('/side-cam/:token/hello', ah(async (req) => proctoring.sideCamHello(db, req.params.token, ua(req), now())));
  r.post('/side-cam/:token/media', ah(async (req) => proctoring.sideCamUpload(db, media, req.params.token, req.body || {}, now())));
  r.post('/side-cam/:token/media/:mid/done', ah(async (req) => proctoring.sideCamDone(db, req.params.token, req.params.mid, now())));
  r.get('/ops/attempts/:id/media', requireStaff, ah(async (req) => proctoring.attemptMedia(db, req.staff!, media, req.params.id, req.query)));
  if (deps.localMedia) {
    const lm = deps.localMedia;
    r.put('/media/local/:key', (req, res) => {
      const key = decodeURIComponent(req.params.key);
      const v = verifyLocal(lm.dir, lm.secret, 'PUT', key, req.query, now().getTime());
      if (typeof v === 'string') return res.status(403).json({ error: v });
      const body = req.body as Buffer;
      if (!Buffer.isBuffer(body) || body.length !== v.bytes || req.get('content-type') !== v.contentType) return res.status(400).json({ error: 'The picture does not match what was asked for.' });
      fs.mkdirSync(path.dirname(v.file), { recursive: true });
      fs.writeFileSync(v.file, body);
      res.status(200).end();
    });
    r.get('/media/local/:key', (req, res) => {
      const key = decodeURIComponent(req.params.key);
      const v = verifyLocal(lm.dir, lm.secret, 'GET', key, req.query, now().getTime());
      if (typeof v === 'string' || !fs.existsSync(v.file)) return res.status(404).end();
      const ext = key.split('.').pop() || '';
      res.setHeader('content-type', ({ webp: 'image/webp', png: 'image/png', pdf: 'application/pdf', webm: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4' } as Record<string, string>)[ext] || 'image/jpeg');
      res.setHeader('cache-control', 'private, no-store');
      // Markers view answer PDFs inside our own page; nothing else may frame them.
      res.setHeader('content-security-policy', "default-src 'none'; frame-ancestors 'self'");
      res.setHeader('x-frame-options', 'SAMEORIGIN');
      res.send(fs.readFileSync(v.file));
    });
  }

  // ---- E4b live control room -------------------------------------------------------------
  r.get('/candidate/attempts/:id/live', requireCandidate, ah(async (req) => control.candidateLive(db, cid(req), req.params.id, req.query.after, now())));
  r.post('/candidate/attempts/:id/help', requireCandidate, ah(async (req) => control.askForHelp(db, cid(req), req.params.id, req.body || {}, now())));
  r.get('/ops/sittings/:id/live', requireStaff, ah(async (req) => control.controlRoom(db, req.staff!, media, req.params.id)));
  r.get('/ops/attempts/:id/timeline', requireStaff, ah(async (req) => control.attemptTimeline(db, req.staff!, req.params.id)));
  r.post('/ops/attempts/:id/proctor', requireStaff, ah(async (req) => control.proctorAct(db, req.staff!, req.params.id, req.body || {})));
  r.post('/ops/proctor-actions/:id/decide', requireStaff, ah(async (req) => control.decideTermination(db, req.staff!, req.params.id, req.body || {}, engine.onSubmitted)));
  r.post('/ops/events/:id/dismiss', requireStaff, ah(async (req) => control.dismissFlag(db, req.staff!, req.params.id, req.body || {})));
  r.post('/ops/sittings/:id/broadcast', requireStaff, ah(async (req) => control.broadcast(db, req.staff!, req.params.id, req.body || {})));

  // ---- E4c integrity review and appeals ----------------------------------------------------
  r.get('/ops/integrity', requireStaff, ah(async (req) => integrity.reviewQueue(db, req.staff!, req.query)));
  r.get('/ops/integrity/:id', requireStaff, ah(async (req) => integrity.reviewDetail(db, req.staff!, req.params.id)));
  r.post('/ops/integrity/:id/vote', requireStaff, ah(async (req) => integrity.vote(db, req.staff!, req.params.id, req.body || {})));
  r.post('/ops/appeals/:id/decide', requireStaff, ah(async (req) => integrity.decideAppeal(db, req.staff!, req.params.id, req.body || {})));
  r.post('/ops/sittings/:id/integrity', requireStaff, ah(async (req) => integrity.recompute(db, req.staff!, deps.dataKey, req.params.id)));
  r.post('/candidate/attempts/:id/appeal', requireCandidate, ah(async (req) => integrity.fileAppeal(db, cid(req), req.params.id, req.body || {}, now())));

  // ---- E5a Safe Exam Browser (L3) ---------------------------------------------------------
  r.get('/seb/:sittingId/config.seb', async (req, res, next) => {
    try {
      const xml = await seb.configFile(db, deps.webUrl, req.params.sittingId);
      res.setHeader('content-type', 'application/seb');
      res.setHeader('content-disposition', `attachment; filename="tieedu-exam-${req.params.sittingId.slice(0, 8)}.seb"`);
      res.setHeader('cache-control', 'no-store');
      res.send(xml);
    } catch (e) {
      next(e);
    }
  });
  r.post('/seb/:sittingId/check', ah(async (req) => seb.check(db, deps.webUrl, req.params.sittingId, sebProof(req))));
  r.get('/ops/sittings/:id/seb', requireStaff, ah(async (req) => seb.staffInfo(db, req.staff!, deps.webUrl, req.params.id)));
  r.put('/ops/sittings/:id/seb', requireStaff, ah(async (req) => seb.setExtraKeys(db, req.staff!, req.params.id, req.body || {})));

  // ---- E5b test centres (L4) ---------------------------------------------------------------
  r.get('/ops/centre-sittings', requireStaff, ah(async (req) => centre.centreSittings(db, req.staff!)));
  r.get('/ops/centres', requireStaff, ah(async (req) => centre.listCentres(db, req.staff!)));
  r.post('/ops/centres', requireStaff, ah(async (req) => centre.createCentre(db, req.staff!, req.body || {})));
  r.put('/ops/centres/:id', requireStaff, ah(async (req) => centre.updateCentre(db, req.staff!, req.params.id, req.body || {})));
  r.post('/ops/sittings/:id/seats/allocate', requireStaff, ah(async (req) => centre.allocateSeats(db, req.staff!, req.params.id)));
  r.get('/ops/sittings/:id/centre', requireStaff, ah(async (req) => centre.centreView(db, req.staff!, req.params.id)));
  r.post('/ops/sittings/:id/checkin/lookup', requireStaff, ah(async (req) => centre.lookupCode(db, req.staff!, req.params.id, req.body || {})));
  r.post('/ops/sittings/:id/seats/:cid/checkin', requireStaff, ah(async (req) => centre.checkIn(db, req.staff!, req.params.id, req.params.cid, req.body || {})));
  r.post('/ops/sittings/:id/seats/:cid/refuse', requireStaff, ah(async (req) => centre.refuseEntry(db, req.staff!, req.params.id, req.params.cid, req.body || {})));
  r.post('/ops/sittings/:id/seats/:cid/absent', requireStaff, ah(async (req) => centre.markAbsent(db, req.staff!, req.params.id, req.params.cid)));
  r.post('/ops/sittings/:id/seats/:cid/move', requireStaff, ah(async (req) => centre.moveSeat(db, req.staff!, req.params.id, req.params.cid, req.body || {})));
  r.post('/ops/sittings/:id/seats/:cid/incident', requireStaff, ah(async (req) => centre.incident(db, req.staff!, req.params.id, req.params.cid, req.body || {})));
  r.get('/ops/sittings/:id/seats.csv', requireStaff, async (req, res, next) => {
    try {
      const csv = await centre.seatsCsv(db, req.staff!, req.params.id);
      res.setHeader('content-type', 'text/csv; charset=utf-8');
      res.setHeader('content-disposition', `attachment; filename="seats-${req.params.id.slice(0, 8)}.csv"`);
      res.send(csv);
    } catch (e) {
      next(e);
    }
  });
  r.get('/candidate/sittings/:id/centre', requireCandidate, ah(async (req) => centre.candidateCentre(db, cid(req), req.params.id)));

  // ---- E6a written, file and audio answers; marking --------------------------------------
  r.post('/candidate/attempts/:id/answer-file', requireCandidate, ah(async (req) => marking.requestAnswerUpload(db, media, deps.dataKey, cid(req), req.params.id, req.body || {}, now())));
  r.post('/candidate/attempts/:id/answer-file/:mid/done', requireCandidate, ah(async (req) => proctoring.markUploaded(db, cid(req), req.params.id, req.params.mid, now())));
  r.get('/ops/marking', requireStaff, ah(async (req) => marking.markingSummary(db, req.staff!)));
  r.get('/ops/marking/next', requireStaff, ah(async (req) => marking.nextToMark(db, req.staff!, media, deps.dataKey, req.query)));
  r.post('/ops/marking', requireStaff, ah(async (req) => marking.submitMark(db, req.staff!, req.body || {}, engine.onSubmitted)));

  // ---- E6b writing history and leak tracing -------------------------------------------
  r.get('/ops/attempts/:id/history', requireStaff, ah(async (req) => trace.writingHistory(db, req.staff!, req.params.id)));
  r.post('/ops/leaks/trace', requireStaff, ah(async (req) => trace.traceLeak(db, req.staff!, deps.dataKey, req.body || {})));

  // ---- E7a contests ------------------------------------------------------------------------
  r.get('/ops/contests', requireStaff, ah(async (req) => contests.listContests(db, req.staff!)));
  r.post('/ops/contests', requireStaff, ah(async (req) => contests.createContest(db, req.staff!, req.body || {})));
  r.get('/ops/contests/:id', requireStaff, ah(async (req) => contests.staffContest(db, req.staff!, req.params.id)));
  r.post('/ops/contests/:id/publish', requireStaff, ah(async (req) => contests.publishContest(db, req.staff!, req.params.id)));
  r.post('/ops/contests/:id/results', requireStaff, ah(async (req) => contests.publishResults(db, req.staff!, deps.dataKey, req.params.id)));
  r.get('/public/contests', ah(async () => contests.publicContests(db, now())));
  r.get('/public/contests/:slug', ah(async (req) => contests.publicContest(db, req.params.slug, now(), null)));
  r.get('/public/contests/:slug/board', ah(async (req) => contests.publicBoard(db, req.params.slug, now())));
  r.get('/public/certificates/:code', ah(async (req) => contests.verifyCertificate(db, req.params.code)));
  r.get('/public/share/:code', ah(async (req) => contests.shareCard(db, req.params.code)));
  r.get('/public/contests/:slug/integrity', ah(async (req) => contests.integrityReport(db, req.params.slug)));
  r.get('/public/sitemap', ah(async () => contests.sitemapData(db, now())));
  r.get('/candidate/contests/:slug', requireCandidate, ah(async (req) => contests.publicContest(db, req.params.slug, now(), cid(req))));
  r.post('/candidate/contests/:slug/register', requireCandidate, ah(async (req) => contests.register(db, cid(req), req.params.slug, req.body || {}, now())));
  r.get('/candidate/certificates', requireCandidate, ah(async (req) => contests.myCertificates(db, cid(req))));

  // ---- E3a public directory (no sign-in) -----------------------------------------------
  r.get('/public/orgs', ah(async (req) => ({ orgs: await orgWs.publicDirectory(db, req.query) })));
  r.get('/public/orgs/:slug', ah(async (req) => orgWs.publicPage(db, req.params.slug)));

  // ---- E3a exam team: org logins and page moderation ----------------------------------
  r.post('/ops/orgs/:id/members/:mid/invite', requireStaff, ah(async (req) => {
    requirePerm(req.staff!, 'ex.org.manage');
    return db.tx((q) => orgWs.staffInviteMember(q, req.staff!.staffId, req.params.id, req.params.mid, deps.webUrl, now(), ip(req)));
  }));
  r.post('/ops/orgs/:id/page/hide', requireStaff, ah(async (req) => {
    requirePerm(req.staff!, 'ex.org.verify');
    return db.tx((q) => orgWs.staffHidePage(q, req.staff!.staffId, req.params.id, true, String(req.body?.reason ?? '').trim().slice(0, 500), now(), ip(req)));
  }));
  r.post('/ops/orgs/:id/page/unhide', requireStaff, ah(async (req) => {
    requirePerm(req.staff!, 'ex.org.verify');
    return db.tx((q) => orgWs.staffHidePage(q, req.staff!.staffId, req.params.id, false, '', now(), ip(req)));
  }));

  // ---- candidates ------------------------------------------------------------
  r.post('/candidate/auth/signup', ah(async (req, res) => {
    const out = await candidates.signup(db, req.body || {}, ip(req), ua(req), now());
    setCookie(res, CANDIDATE_COOKIE, out.token, 7 * 24 * 3600_000);
    return { examId: out.examId };
  }));
  r.post('/candidate/auth/login', ah(async (req, res) => {
    const out = await candidates.login(db, req.body || {}, ip(req), ua(req), now());
    setCookie(res, CANDIDATE_COOKIE, out.token, 7 * 24 * 3600_000);
    return { examId: out.examId };
  }));
  r.post('/candidate/auth/logout', ah(async (req, res) => {
    await revokeSession(db, req.cookies?.[CANDIDATE_COOKIE], now());
    res.clearCookie(CANDIDATE_COOKIE, { path: '/' });
    return { ok: true };
  }));
  r.get('/candidate/profile', requireCandidate, ah(async (req) => candidates.getProfile(db, req.candidateSession!)));
  r.put('/candidate/profile', requireCandidate, ah(async (req) => candidates.saveProfile(db, req.candidateSession!, req.body || {}, ip(req), now())));
  r.get('/candidate/me', requireCandidate, ah(async (req) => {
    const c = await candidates.me(db, req.candidateSession!);
    if (!c) throw new HttpError(401, 'Sign in again.', 'signin');
    return { candidate: c };
  }));

  app.use('/v1', r);
  app.use((_req, _res, next) => next(new HttpError(404, 'Not found.')));
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, code: err.code });
    if ((err as { type?: string })?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
    if ((err as { type?: string })?.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large.' });
    console.error('[exam-api]', err);
    return res.status(500).json({ error: 'Something went wrong. Try again.' });
  });
  return app;
}

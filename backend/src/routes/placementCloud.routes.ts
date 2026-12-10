import { Router, Request, Response, NextFunction } from 'express';
import { rateLimit, requireAuth } from '../middleware/auth';
import { loadDb } from '../data/db';
import { requirePlacementAuth, requirePlacementScope } from '../middleware/placementAuth';
import { cleanListQuery, getStudent360, listStudents, revealContact, securityOverview, StudentsError } from '../placement/students';
import { commitAcademics, previewAcademics } from '../placement/academics';
import { placementOverview } from '../placement/overview';
import { companyAsked, decideNetwork, moderateDebrief, myDebriefs, networkQueue, studentDrivesWithAsked, submitDebrief, vaultForCollege } from '../placement/vault';
import { accreditationCsv, accreditationReport, forecast, placementRegister, riskList } from '../placement/analytics';
import { brochureData, listOffers, publicBadge, publicStats, publishStats, saveProfile, statsOverview, verifyOffers } from '../placement/proof';
import { createProgramme, createVendor, listTraining, trainingRoi, updateMembers } from '../placement/vendors';
import { driveRecruiters, recruiterDrive, recruiterDrives, recruiterFeedback, recruiterOffers, recruiterRound, recruiterSlots, setDriveRecruiter, studentBookSlot, studentConsent } from '../placement/recruiterPortal';
import { createPool, listPools, poolInvites, respondPool, setPoolRecruiter } from '../placement/pools';
import { companyProgress } from '../placement/progress';
import { anonymiseBatch, decideCorrection, listCorrections, myPlacementData, requestCorrection, retentionView, setRetention } from '../placement/dataRights';
import { createNotice, decideExport, downloadExport, exportTemplate, listNotices, pendingExports, requestExport, studentNotice, studentRespond } from '../placement/driveExtras';
import { createDrive, driveDetail, getPolicy, listDrives, recordOffers, recordRound, setDriveStatus, setPolicy, updateCandidates } from '../placement/drives';
import { cleanWhatIf, companyDetail, listCompanies, setCampusRules, studentCompanyMatches } from '../placement/companies';
import { skillSummary } from '../placement/skillSummary';
import { syncCollegeSkills } from '../placement/skillSync';
import { studentPassport, taxonomy } from '../placement/skills';
import { placementRlsStatus } from '../db/placementCloudMigrate';
import { piiEncryptionOn } from '../placement/pii';
import {
  clearStepUpCookie,
  enable as enable2fa,
  rolesNeed2fa,
  setStepUpCookie,
  startSetup,
  stepUpOf,
  twofaEnforced,
  twofaStatus,
  TwofaError,
  verify as verify2fa,
} from '../placement/twofa';

/**
 * Placement Cloud API (TPO_PLACEMENT_CLOUD_PLAN.md, phase P1). Mounted at
 * /api/placement next to the P0 placement router. Every route: a session,
 * an active placement grant, a resolved college and one exact permission;
 * row scope (branch / mentees) is applied inside placement/students.ts.
 */
export const placementCloudRouter = Router();

/**
 * Readiness mode (the launch scope; PLACEMENT_MODULES unset or not "all"):
 * TiEEdu sets which companies a college tracks and loads the student list and
 * results; the college's own staff only view. A TiEEdu platform admin ('*')
 * passes; everyone else gets a plain explanation.
 */
const readinessMode = () => (process.env.PLACEMENT_MODULES || '').trim().toLowerCase() !== 'all';
const tieeduOnlyInReadiness = (req: Request, res: Response, next: NextFunction) => {
  if (!readinessMode() || req.placement?.permissions.has('*')) return next();
  return res.status(403).json({ error: 'Your TiEEdu team manages this for your college. Contact them to change it.', code: 'tieedu_managed' });
};

const fail = (res: Response, err: any) => {
  if (err instanceof StudentsError) return res.status(err.status).json({ error: err.message });
  if (err instanceof TwofaError) return res.status(err.status).json({ error: err.message, code: err.code });
  const code = err?.code || '';
  if (['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', '57P03'].includes(code)) {
    return res.status(503).json({ error: 'Placement data store unavailable. Try again in a minute.' });
  }
  console.error('❌ [PlacementCloud]', err?.stack || err?.message || err);
  return res.status(500).json({ error: 'Something went wrong on our side' });
};

const handle = (fn: (req: Request, res: Response) => Promise<unknown>) => async (req: Request, res: Response) => {
  try {
    const out = await fn(req, res);
    if (!res.headersSent) res.json(out);
  } catch (err) {
    fail(res, err);
  }
};

placementCloudRouter.get(
  '/students',
  requirePlacementAuth,
  requirePlacementScope('placement.students.read'),
  rateLimit(120),
  handle((req) => listStudents(req.placement!, cleanListQuery(req.query as Record<string, unknown>)))
);

placementCloudRouter.get(
  '/students/:roll',
  requirePlacementAuth,
  requirePlacementScope('placement.students.read'),
  rateLimit(120),
  handle(async (req) => {
    const s = await getStudent360(req.placement!, req.params.roll);
    return { ...s, companies: await studentCompanyMatches(req.placement!, req.params.roll) };
  })
);

placementCloudRouter.post(
  '/students/:roll/reveal',
  requirePlacementAuth,
  requirePlacementScope('placement.students.pii'),
  rateLimit(30),
  handle((req) => revealContact(req.placement!, req.params.roll, req.body?.field))
);

placementCloudRouter.post(
  '/academics/preview',
  requirePlacementAuth,
  tieeduOnlyInReadiness,
  requirePlacementScope('placement.imports.write'),
  rateLimit(20),
  handle((req) => previewAcademics(req.placement!, req.body))
);

placementCloudRouter.post(
  '/academics/commit',
  requirePlacementAuth,
  tieeduOnlyInReadiness,
  requirePlacementScope('placement.imports.write'),
  rateLimit(10),
  handle((req) => commitAcademics(req.placement!, req.body))
);

placementCloudRouter.get(
  '/security/overview',
  requirePlacementAuth,
  requirePlacementScope('placement.audit.read'),
  handle(async (req) => {
    const rls = await placementRlsStatus().catch(() => ({ role: '', effective: false, reason: 'Could not read the database role' }));
    return {
      ...(await securityOverview(req.placement!)),
      walls: {
        tenant_from_login: true,
        row_level_security: rls.effective,
        row_level_security_note: rls.reason,
        contact_encryption: piiEncryptionOn(),
      },
    };
  })
);

// ---------------------------------------------------------------------------
// Two-step sign-in (placement/twofa.ts). Gated only by requirePlacementAuth,
// never by requirePlacementScope: these routes are how a person gets past it.
// ---------------------------------------------------------------------------

placementCloudRouter.get(
  '/2fa/status',
  requirePlacementAuth,
  handle(async (req) => {
    const auth = req.placement!;
    const required = twofaEnforced() && rolesNeed2fa(auth.grants.map((g) => g.role));
    return { required, verified: stepUpOf(req, auth.userId) !== null, ...(await twofaStatus(auth.userId)) };
  })
);

placementCloudRouter.post(
  '/2fa/setup',
  requirePlacementAuth,
  rateLimit(5),
  handle((req) => startSetup(req.placement!.userId, String((req.user as any)?.email || '')))
);

placementCloudRouter.post(
  '/2fa/enable',
  requirePlacementAuth,
  rateLimit(10),
  handle(async (req, res) => {
    const out = await enable2fa(req.placement!.userId, req.body?.code);
    setStepUpCookie(res, req.placement!.userId);
    return out;
  })
);

placementCloudRouter.post(
  '/2fa/verify',
  requirePlacementAuth,
  rateLimit(10),
  handle(async (req, res) => {
    const out = await verify2fa(req.placement!.userId, req.body?.code);
    setStepUpCookie(res, req.placement!.userId);
    return { ok: true, ...out };
  })
);

placementCloudRouter.post(
  '/2fa/signout',
  requirePlacementAuth,
  handle(async (_req, res) => {
    clearStepUpCookie(res);
    return { ok: true };
  })
);

// ---------------------------------------------------------------------------
// Command Center (aggregates; names only for roles with student access)
// ---------------------------------------------------------------------------

placementCloudRouter.get(
  '/overview',
  requirePlacementAuth,
  requirePlacementScope('placement.dashboard.read'),
  rateLimit(60),
  handle((req) => placementOverview(req.placement!))
);

// ---------------------------------------------------------------------------
// Skill Passport (P2)
// ---------------------------------------------------------------------------

placementCloudRouter.get(
  '/skills/taxonomy',
  requirePlacementAuth,
  requirePlacementScope('placement.dashboard.read'),
  handle(async () => taxonomy())
);

placementCloudRouter.get(
  '/skills/summary',
  requirePlacementAuth,
  requirePlacementScope('placement.dashboard.read'),
  rateLimit(60),
  handle((req) => skillSummary(req.placement!))
);

/** Rebuild the college's Skill Passport now (the background job also runs every 30 min). */
placementCloudRouter.post(
  '/skills/sync',
  requirePlacementAuth,
  requirePlacementScope('placement.imports.write'),
  rateLimit(4),
  handle((req) => syncCollegeSkills(req.placement!.collegeId!))
);

// ---------------------------------------------------------------------------
// Student's own verified levels (tieedu.in Skill Passport page). Any signed-in
// account; only ever their own attempts.
// ---------------------------------------------------------------------------
placementCloudRouter.get(
  '/student/skills',
  requireAuth,
  rateLimit(30),
  handle(async (req) => {
    const db = loadDb();
    const skillById = new Map<string, { slug: string; name: string }>();
    const active = new Set<string>();
    for (const s of (db as any).skills || []) {
      if (!s?.id) continue;
      skillById.set(s.id, { slug: String(s.slug || ''), name: String(s.name || '') });
      if (s.status === 'active' && !s.company_slug) active.add(String(s.slug));
    }
    const mine = ((db as any).attempts || []).filter((a: any) => a?.userId === req.user!.id);
    return studentPassport(mine, skillById, active);
  })
);

// ---------------------------------------------------------------------------
// Company DNA + match engine (P3)
// ---------------------------------------------------------------------------

placementCloudRouter.get(
  '/companies',
  requirePlacementAuth,
  requirePlacementScope('placement.dashboard.read'),
  rateLimit(60),
  handle((req) => listCompanies(req.placement!))
);

/** ?min_cgpa=&max_backlogs= turn on the what-if (nothing is saved). */
placementCloudRouter.get(
  '/companies/:id',
  requirePlacementAuth,
  requirePlacementScope('placement.dashboard.read'),
  rateLimit(120),
  handle((req) => companyDetail(req.placement!, req.params.id, cleanWhatIf(req.query as Record<string, unknown>)))
);

placementCloudRouter.put(
  '/companies/:id/campus',
  requirePlacementAuth,
  tieeduOnlyInReadiness,
  requirePlacementScope('placement.companies.write'),
  rateLimit(30),
  handle((req) => setCampusRules(req.placement!, req.params.id, req.body))
);

// ---------------------------------------------------------------------------
// Drive Room (P4a). /drive-room because /drives is the older Mock drives feature.
// ---------------------------------------------------------------------------

placementCloudRouter.get('/drive-room', requirePlacementAuth, requirePlacementScope('placement.drives.read'), rateLimit(60), handle((req) => listDrives(req.placement!)));
placementCloudRouter.post('/drive-room', requirePlacementAuth, requirePlacementScope('placement.drives.write'), rateLimit(10), handle((req) => createDrive(req.placement!, req.body)));
placementCloudRouter.get('/drive-room/policy', requirePlacementAuth, requirePlacementScope('placement.drives.read'), handle((req) => getPolicy(req.placement!)));
placementCloudRouter.put('/drive-room/policy', requirePlacementAuth, requirePlacementScope('placement.settings.write'), rateLimit(10), handle((req) => setPolicy(req.placement!, req.body)));
placementCloudRouter.get('/drive-room/:id', requirePlacementAuth, requirePlacementScope('placement.drives.read'), rateLimit(120), handle((req) => driveDetail(req.placement!, req.params.id)));
placementCloudRouter.post('/drive-room/:id/candidates', requirePlacementAuth, requirePlacementScope('placement.drives.write'), rateLimit(60), handle((req) => updateCandidates(req.placement!, req.params.id, req.body)));
placementCloudRouter.post('/drive-room/:id/rounds', requirePlacementAuth, requirePlacementScope('placement.drives.write'), rateLimit(30), handle((req) => recordRound(req.placement!, req.params.id, req.body)));
placementCloudRouter.post('/drive-room/:id/offers', requirePlacementAuth, requirePlacementScope('placement.offers.write'), rateLimit(30), handle((req) => recordOffers(req.placement!, req.params.id, req.body)));
placementCloudRouter.post('/drive-room/:id/status', requirePlacementAuth, requirePlacementScope('placement.drives.write'), rateLimit(30), handle((req) => setDriveStatus(req.placement!, req.params.id, req.body?.status)));

// ---------------------------------------------------------------------------
// Drive Room part two (P4b): notices, exports (TPO) and the student side.
// ---------------------------------------------------------------------------

placementCloudRouter.get('/drive-room/:id/notices', requirePlacementAuth, requirePlacementScope('placement.drives.read'), handle((req) => listNotices(req.placement!, req.params.id)));
placementCloudRouter.post('/drive-room/:id/notices', requirePlacementAuth, requirePlacementScope('placement.drives.write'), rateLimit(20), handle((req) => createNotice(req.placement!, req.params.id, req.body)));
placementCloudRouter.get('/drive-room/:id/exports', requirePlacementAuth, requirePlacementScope('placement.drives.write'), handle((req) => exportTemplate(req.placement!, req.params.id)));
placementCloudRouter.post('/drive-room/:id/exports', requirePlacementAuth, requirePlacementScope('placement.drives.write'), rateLimit(10), handle((req) => requestExport(req.placement!, req.params.id, req.body)));
placementCloudRouter.get('/exports/pending', requirePlacementAuth, requirePlacementScope('placement.drives.read'), handle((req) => pendingExports(req.placement!)));
placementCloudRouter.post('/exports/:id/decision', requirePlacementAuth, requirePlacementScope('placement.nudges.approve'), rateLimit(30), handle((req) => decideExport(req.placement!, req.params.id, req.body?.approve === true)));
placementCloudRouter.post('/exports/:id/download', requirePlacementAuth, requirePlacementScope('placement.drives.write'), rateLimit(10), handle((req) => downloadExport(req.placement!, req.params.id)));

placementCloudRouter.get('/student/drives', requireAuth, rateLimit(30), handle((req) => studentDrivesWithAsked(req.user!.id)));
placementCloudRouter.post('/student/drives/:id/respond', requireAuth, rateLimit(20), handle((req) => studentRespond(req.user!.id, req.params.id, req.body?.interested)));
placementCloudRouter.post('/student/notices/:id/read', requireAuth, rateLimit(60), handle((req) => studentNotice(req.user!.id, req.params.id, req.body?.ack === true)));

// ---------------------------------------------------------------------------
// Analytics (P5a): accreditation tables, register, forecast + trust, early warning.
// ---------------------------------------------------------------------------

placementCloudRouter.get('/analytics/accreditation', requirePlacementAuth, requirePlacementScope('placement.reports.read'), rateLimit(30), handle((req) => accreditationReport(req.placement!, typeof req.query.season === 'string' ? req.query.season : undefined)));
placementCloudRouter.get('/analytics/accreditation/csv', requirePlacementAuth, requirePlacementScope('placement.reports.read'), rateLimit(30), handle((req) => accreditationCsv(req.placement!, typeof req.query.season === 'string' ? req.query.season : undefined, String(req.query.table || ''))));
placementCloudRouter.get('/analytics/register', requirePlacementAuth, requirePlacementScope('placement.audit.read'), rateLimit(30), handle((req) => placementRegister(req.placement!, typeof req.query.season === 'string' ? req.query.season : undefined, false)));
placementCloudRouter.post('/analytics/register/download', requirePlacementAuth, requirePlacementScope('placement.audit.read'), rateLimit(10), handle((req) => placementRegister(req.placement!, typeof req.body?.season === 'string' ? req.body.season : undefined, true)));
placementCloudRouter.get('/analytics/forecast', requirePlacementAuth, requirePlacementScope('placement.dashboard.read'), rateLimit(30), handle((req) => forecast(req.placement!)));
placementCloudRouter.get('/analytics/risk', requirePlacementAuth, requirePlacementScope('placement.dashboard.read'), rateLimit(30), handle((req) => riskList(req.placement!)));

// ---------------------------------------------------------------------------
// Interview Vault (P5b)
// ---------------------------------------------------------------------------

placementCloudRouter.post('/student/debriefs', requireAuth, rateLimit(10), handle((req) => submitDebrief(req.user!.id, req.body)));
placementCloudRouter.get('/student/debriefs', requireAuth, rateLimit(30), handle((req) => myDebriefs(req.user!.id)));
placementCloudRouter.get('/vault', requirePlacementAuth, requirePlacementScope('placement.interviews.read'), rateLimit(60), handle((req) => vaultForCollege(req.placement!)));
placementCloudRouter.post('/vault/:id/moderate', requirePlacementAuth, requirePlacementScope('placement.interviews.write'), rateLimit(60), handle((req) => moderateDebrief(req.placement!, req.params.id, req.body)));
placementCloudRouter.get('/vault-network', requirePlacementAuth, requirePlacementScope('placement.dashboard.read'), handle((req) => networkQueue(req.placement!)));
placementCloudRouter.post('/vault-network/:id', requirePlacementAuth, requirePlacementScope('placement.dashboard.read'), rateLimit(60), handle((req) => decideNetwork(req.placement!, req.params.id, req.body?.approve === true)));
placementCloudRouter.get('/companies/:id/asked', requirePlacementAuth, requirePlacementScope('placement.dashboard.read'), rateLimit(60), handle((req) => companyAsked(req.placement!, req.params.id)));

// ---------------------------------------------------------------------------
// P6b: offer proof, published stats, recruiter brochure, training vendors.
// ---------------------------------------------------------------------------
placementCloudRouter.get('/offers', requirePlacementAuth, requirePlacementScope('placement.offers.write'), rateLimit(60), handle((req) => listOffers(req.placement!, req.query)));
placementCloudRouter.post('/offers/verify', requirePlacementAuth, requirePlacementScope('placement.offers.write'), rateLimit(30), handle((req) => verifyOffers(req.placement!, req.body)));
placementCloudRouter.get('/stats', requirePlacementAuth, requirePlacementScope('placement.reports.read'), rateLimit(30), handle((req) => statsOverview(req.placement!, req.query.season)));
placementCloudRouter.post('/stats/publish', requirePlacementAuth, requirePlacementScope('placement.nudges.approve'), rateLimit(10), handle((req) => publishStats(req.placement!, req.body)));
placementCloudRouter.get('/brochure', requirePlacementAuth, requirePlacementScope('placement.reports.read'), rateLimit(30), handle((req) => brochureData(req.placement!, req.query.season)));
placementCloudRouter.put('/brochure/profile', requirePlacementAuth, requirePlacementScope('placement.settings.write'), rateLimit(20), handle((req) => saveProfile(req.placement!, req.body)));
placementCloudRouter.get('/training', requirePlacementAuth, requirePlacementScope('placement.training.read'), rateLimit(60), handle((req) => listTraining(req.placement!)));
placementCloudRouter.post('/training/vendors', requirePlacementAuth, requirePlacementScope('placement.settings.write'), rateLimit(20), handle((req) => createVendor(req.placement!, req.body)));
placementCloudRouter.post('/training/programmes', requirePlacementAuth, requirePlacementScope('placement.training.write'), rateLimit(20), handle((req) => createProgramme(req.placement!, req.body)));
placementCloudRouter.post('/training/programmes/:id/members', requirePlacementAuth, requirePlacementScope('placement.training.write'), rateLimit(30), handle((req) => updateMembers(req.placement!, req.params.id, req.body)));
placementCloudRouter.get('/training/roi', requirePlacementAuth, requirePlacementScope('placement.impact.read'), rateLimit(20), handle((req) => trainingRoi(req.placement!)));
// Public, no sign-in: a college's published (frozen, Head-approved) placement stats.
placementCloudRouter.get('/public/stats/:slug/badge.svg', rateLimit(300), async (req: Request, res: Response) => {
  try {
    const svg = await publicBadge(req.params.slug);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=900');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(svg);
  } catch (err) {
    fail(res, err);
  }
});
placementCloudRouter.get('/public/stats/:slug', rateLimit(120), (req, res, next) => {
  res.setHeader('Cache-Control', 'public, max-age=300');
  next();
}, handle((req) => publicStats(req.params.slug)));

// ---------------------------------------------------------------------------
// P6c: recruiter self-service (verified recruiters, consenting students) and
// TiEEdu pool drives.
// ---------------------------------------------------------------------------
placementCloudRouter.get('/drive-room/:id/recruiters', requirePlacementAuth, requirePlacementScope('placement.drives.read'), rateLimit(60), handle((req) => driveRecruiters(req.placement!, req.params.id)));
placementCloudRouter.post('/drive-room/:id/recruiters', requirePlacementAuth, requirePlacementScope('placement.drives.write'), rateLimit(20), handle((req) => setDriveRecruiter(req.placement!, req.params.id, req.body)));
placementCloudRouter.post('/student/drives/:id/consent', requireAuth, rateLimit(20), handle((req) => studentConsent(req.user!.id, req.params.id, req.body?.allow)));
placementCloudRouter.post('/student/drives/:id/slot', requireAuth, rateLimit(20), handle((req) => studentBookSlot(req.user!.id, req.params.id, req.body?.slot_id ?? null)));
placementCloudRouter.get('/recruiter/drives', requireAuth, rateLimit(60), handle((req) => recruiterDrives(req.user!.id)));
placementCloudRouter.get('/recruiter/drives/:id', requireAuth, rateLimit(60), handle((req) => recruiterDrive(req.user!.id, req.params.id)));
placementCloudRouter.post('/recruiter/drives/:id/rounds', requireAuth, rateLimit(30), handle((req) => recruiterRound(req.user!.id, req.params.id, req.body)));
placementCloudRouter.post('/recruiter/drives/:id/offers', requireAuth, rateLimit(20), handle((req) => recruiterOffers(req.user!.id, req.params.id, req.body)));
placementCloudRouter.post('/recruiter/drives/:id/slots', requireAuth, rateLimit(30), handle((req) => recruiterSlots(req.user!.id, req.params.id, req.body)));
placementCloudRouter.post('/recruiter/drives/:id/feedback', requireAuth, rateLimit(20), handle((req) => recruiterFeedback(req.user!.id, req.params.id, req.body)));
placementCloudRouter.get('/pools', requirePlacementAuth, requirePlacementScope('placement.dashboard.read'), rateLimit(30), handle((req) => listPools(req.placement!)));
placementCloudRouter.post('/pools', requirePlacementAuth, requirePlacementScope('placement.dashboard.read'), rateLimit(10), handle((req) => createPool(req.placement!, req.body)));
placementCloudRouter.post('/pools/:id/recruiter', requirePlacementAuth, requirePlacementScope('placement.dashboard.read'), rateLimit(20), handle((req) => setPoolRecruiter(req.placement!, req.params.id, req.body)));
placementCloudRouter.get('/pool-invites', requirePlacementAuth, requirePlacementScope('placement.drives.read'), rateLimit(30), handle((req) => poolInvites(req.placement!)));
placementCloudRouter.post('/pool-invites/:id', requirePlacementAuth, requirePlacementScope('placement.drives.write'), rateLimit(10), handle((req) => respondPool(req.placement!, req.params.id, req.body)));

// ---------------------------------------------------------------------------
// Data rights: a student's own data and corrections; retention.
// ---------------------------------------------------------------------------
placementCloudRouter.get('/student/my-data', requireAuth, rateLimit(10), handle((req) => myPlacementData(req.user!.id)));
placementCloudRouter.post('/student/corrections', requireAuth, rateLimit(10), handle((req) => requestCorrection(req.user!.id, req.body)));
placementCloudRouter.get('/corrections', requirePlacementAuth, requirePlacementScope('placement.students.read'), rateLimit(60), handle((req) => listCorrections(req.placement!, req.query.status)));
placementCloudRouter.post('/corrections/:id', requirePlacementAuth, requirePlacementScope('placement.imports.write'), rateLimit(60), handle((req) => decideCorrection(req.placement!, req.params.id, req.body)));
placementCloudRouter.get('/retention', requirePlacementAuth, requirePlacementScope('placement.audit.read'), rateLimit(30), handle((req) => retentionView(req.placement!)));
placementCloudRouter.put('/retention', requirePlacementAuth, requirePlacementScope('placement.settings.write'), rateLimit(10), handle((req) => setRetention(req.placement!, req.body)));
placementCloudRouter.post('/retention/anonymise', requirePlacementAuth, requirePlacementScope('placement.nudges.approve'), rateLimit(5), handle((req) => anonymiseBatch(req.placement!, req.body)));

// Training progress for one company (readiness mode home): readiness week by week, tests taken, skill movement.
placementCloudRouter.get('/companies/:id/progress', requirePlacementAuth, requirePlacementScope('placement.dashboard.read'), rateLimit(30), handle((req) => companyProgress(req.placement!, req.params.id, req.query.weeks)));

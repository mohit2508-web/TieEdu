import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { companiesRouter } from './routes/companies.routes';
import { checkoutRouter } from './routes/checkout.routes';
import { pricingRouter } from './routes/pricing.routes';
import { webhooksRouter } from './routes/webhooks.routes';
import { reportsRouter } from './routes/reports.routes';
import { adminRouter } from './routes/admin.routes';
import { gamificationRouter } from './routes/gamification.routes';
import { pdfLibraryRouter } from './routes/pdfLibrary.routes';
import { campusRouter } from './routes/campus.routes';
import { analyticsRouter } from './routes/analytics.routes';
import { investorRouter, investorAdminRouter } from './routes/investor.routes';
import { startReachFlusher } from './investor/reach';
import { interviewCourseRouter } from './routes/interviewCourse.routes';
import { dailyChallengeRouter } from './routes/dailyChallenge.routes';
import { offersRouter, offersAdminRouter } from './routes/offers.routes';
import { publicStatsRouter } from './routes/publicStats.routes';
import { coversRouter } from './routes/covers.routes';
import { prepRouter } from './routes/prep.routes';
import { ppRouter } from './routes/pp.routes';
import { codeRouter } from './routes/code.routes';
import { practiceRouter } from './routes/practice.routes';
import { adminPracticeRouter } from './routes/adminPractice.routes';
import { clientErrorsRouter, clientErrorsAdminRouter } from './routes/clientErrors.routes';
import { coinsRouter } from './routes/coins.routes';
import { storeRouter, storeAdminRouter } from './routes/store.routes';
import { eventsRouter, eventsAdminRouter } from './routes/events.routes';
import { adminCoinsRouter } from './routes/adminCoins.routes';
import { guaranteeRouter, guaranteeAdminRouter } from './routes/guarantee.routes';
import { supportRouter, supportAdminRouter } from './routes/support.routes';
import { messagingAdminRouter } from './routes/messagingAdmin.routes';
import { mockInterviewRouter } from './routes/mockInterview.routes';
import { englishCoachRouter } from './routes/englishCoach.routes';
import { studyGroupsRouter } from './routes/studyGroups.routes';
import { peerMockRouter } from './routes/peerMock.routes';
import { talentRouter, talentAdminRouter } from './routes/talent.routes';
import { experimentsRouter, experimentsAdminRouter } from './routes/experiments.routes';
import { coursesRouter } from './routes/courses.routes';
import { libraryRouter, authorsRouter } from './routes/library.routes';
import { libraryAdminRouter } from './routes/libraryAdmin.routes';
import { courseCommunityRouter } from './routes/courseCommunity.routes';
import { credentialsRouter } from './routes/credentials.routes';
import { courseAdminRouter } from './routes/courseAdmin.routes';
import { tracksRouter } from './routes/tracks.routes';
import { progressRouter } from './routes/progress.routes';
import { commentsRouter } from './routes/comments.routes';
import { sandboxRouter } from './routes/sandbox.routes';
import { unlockRouter } from './routes/unlock.routes';
import { notificationsRouter } from './routes/notifications.routes';
import { authRouter } from './routes/auth.routes';
import { requireAdmin, requireAuth, optionalAuth, assertAuthConfigured } from './middleware/auth';
import { performance } from 'perf_hooks';
import { loadDb, saveDb, safeSaveDb, setMirrorHook, dbTimings, dbStats, invalidateDbCache } from './data/db';
import { devicesRouter, adminDevicesRouter } from './routes/devices.routes';
import { storage } from './store';
import { skillTestRouter } from './routes/skill-test.routes';
import { adminSkillTestRouter } from './routes/admin-skill-test.routes';
import { dropsRouter } from './routes/drops.routes';
import { placementRouter } from './routes/placement.routes';
import { placementCloudRouter } from './routes/placementCloud.routes';
import { placementAdminRouter } from './routes/placementAdmin.routes';
import driveBridgeRouter from './routes/bridge.routes';
import { drivesRouter, studentProfileRouter } from './routes/drives.routes';
import { meRouter, parentRouter, parentEmailRouter, passportRouter } from './routes/me.routes';
import { startWeeklyRecapScheduler } from './lib/recapPush';
import { startParentWhatsappScheduler } from './lib/parentWhatsappScheduler';
import { startCountdownPushScheduler } from './lib/countdownPushScheduler';
import { seedMissing3T } from './lib/seed3T';
import { festivalRouter, festivalAdminRouter } from './routes/festival.routes';
import { aiqRouter, aiqAdminRouter } from './routes/aiq.routes';
import { runAiqMigrations, useLocalPgliteIfAsked } from './aiq/db';
import { startAiqEmailScheduler } from './aiq/emails';
import { startAiqCoinSweep } from './aiq/coins';
import { readSettings as readAiqSettings } from './aiq/engine';
import { seedTieEduInternshipDrafts } from './lib/internships';
import { startStudyReminderScheduler } from './lib/studyReminderScheduler';
import { startStreakNudgeScheduler } from './lib/streakNudges';
import { collegesRouter, collegesAdminRouter } from './routes/colleges.routes';
import { campusPagesRouter } from './routes/campusPages.routes';
import driveAdminRouter from './routes/driveAdmin.routes';
import { runDriveBridgeMigrations } from './db/driveBridgeMigrate';
import { writeFreezeMiddleware, PG_WRITE_FROZEN } from './db/writeFreeze';
import { emailLeadsRouter } from './routes/emailLeads.routes';
import { emailCampaignsRouter } from './routes/emailCampaigns.routes';
import { emailPublicRouter } from './routes/emailPublic.routes';
import { companyPagesRouter, companyPagesAdminRouter } from './routes/companyPages.routes';
import { seedSkillTest } from './data/seedSkillTest';

import { runMigrations } from './db/migrate';
import { runPlacementBoot } from './placement/seed';
import { hqRouter } from './routes/hq.routes';
import { fellowshipRouter } from './routes/fellowship.routes';
import { runHqBoot } from './fellowship/boot';
import { studioRouter } from './routes/studio.routes';
import { studioAuthoringRouter } from './routes/studioAuthoring.routes';
import { classroomRouter } from './routes/classroom.routes';
import { runClassBoot } from './agentkit/classStore';
import { playgroundAgentsRouter } from './routes/playgroundAgents.routes';
import { runKidAgentBoot } from './agentkit/kidAgentStore';
import { galleryRouter } from './routes/gallery.routes';
import { runGalleryBoot } from './agentkit/galleryStore';
import { agentLabRouter, startAgentLabSchedulers } from './routes/agentLab.routes';
import { runLabBoot } from './agentkit/labStore';
import { arcadeRouter } from './routes/arcade.routes';
import { runArcadeBoot } from './agentkit/arcadeStore';
import { arenaRouter } from './routes/arena.routes';
import { runArenaBoot } from './agentkit/arenaStore';
import { squadsRouter } from './routes/squads.routes';
import { runSquadBoot } from './agentkit/squadStore';
import { madeRouter } from './routes/made.routes';
import { runMadeBoot } from './agentkit/madeStore';
import { contestsRouter } from './routes/contests.routes';
import { runContestBoot } from './agentkit/contestStore';
import { townRouter } from './routes/town.routes';
import { runTownBoot } from './agentkit/townStore';
import { labCertRouter } from './routes/labcert.routes';
import { runLabCertBoot } from './agentkit/labCertStore';
import { agentStoreRouter } from './routes/agentStore.routes';
import { runStoreBoot } from './agentkit/storeListings';
import { schoolLeadsRouter } from './routes/schoolLeads.routes';
import { runSchoolLeadBoot } from './schools/leads';
import { runAuthoringBoot } from './agentkit/authoringStore';
import { runPlaygroundBoot } from './agentkit/studioStore';
import { initSql } from './agentkit/sqljs';
import { runProjectBoot } from './agentkit/projectStore';
import { runGradeBoot } from './agentkit/gradeStore';
import { schoolRouter } from './routes/school.routes';
import { pulseRouter } from './routes/pulse.routes';
import { trackRouter } from './routes/track.routes';
import { syncTrackAccounts, trackScopeLock } from './middleware/trackAuth';
import { runTrackMigrations } from './track/db';
import { runPpMigrations } from './pp/db';
import { seedPpProgrammes } from './pp/seed';
import { startPulseScheduler } from './lib/pulse/sync';
import { runSchoolBoot } from './school/seed';
import { backfillDevicesFromJson } from './store/devices';
import { backfillSubscriptionsFromJson } from './store/push';
import { backfillAuditFromJson } from './store/audit';
import { warmStaffCache } from './store/staff';

dotenv.config();
assertAuthConfigured();
assertAdminSeedConfigured();

const app = express();
const PORT = process.env.PORT || 5000;

// Security + parsing
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
// CORS_ORIGIN may list several origins, comma-separated
// (e.g. "https://tieedu.in,https://www.tieedu.in"); unset allows any origin.
const corsOrigins = (process.env.CORS_ORIGIN || '').split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean);
app.use(cors({
  origin: corsOrigins.length === 0 ? true : corsOrigins.length === 1 ? corsOrigins[0] : corsOrigins,
  credentials: true,
  exposedHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Length']
}));
// Store timings (STORE_3D_SHOWCASE_AND_SPEED_PLAN.md Part A): a Server-Timing header on
// every response, so the in-memory store's effect shows in DevTools on the live site; and
// a failed request's unsaved partial edits are dropped from the in-memory store.
app.use((req, res, next) => {
  const t = { load: 0, save: 0, disk: 0 };
  const start = performance.now();
  const writeHead = res.writeHead;
  (res as any).writeHead = function (...args: any[]) {
    try {
      if (!res.headersSent) res.setHeader('Server-Timing', `db;desc="store read";dur=${t.load.toFixed(1)}, dbsave;desc="store write";dur=${t.save.toFixed(1)}, dbdisk;desc="disk loads";dur=${t.disk}, app;dur=${(performance.now() - start).toFixed(1)}`);
    } catch { /* headers already sent */ }
    return (writeHead as any).apply(this, args);
  };
  res.on('finish', () => { if (res.statusCode === 400 || res.statusCode === 409 || res.statusCode === 422 || res.statusCode >= 500) invalidateDbCache(); });
  dbTimings.run(t, next);
});
// Signed MoU uploads (Fellowship HQ phase 7) carry a scanned PDF of up to 5 MB as base64;
// only that path gets the larger limit. body-parser skips a body that is already parsed.
app.use('/api/hq/sales/mou', express.json({ limit: '8mb' }));
app.use(express.json({
  limit: '1mb',
  verify: (req: any, res, buf) => { req.rawBody = buf.toString('utf8'); } // byte-exact body for webhook HMAC
}));
app.use(cookieParser());

// Request logging — every request gets a short id, x-request-id echo, latency + status.
app.use((req: any, res: any, next: any) => {
  const id = (req.header && req.header('x-request-id')) || crypto.randomBytes(6).toString('hex');
  (req as any).requestId = id;
  res.setHeader('x-request-id', id);
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    const line = `[HTTP] #${id} ${req.method} ${req.originalUrl} -> ${res.statusCode} ${ms.toFixed(0)}ms`;
    if (res.statusCode >= 500) console.error('❌ ' + line);
    else if (ms > 1500) console.warn('🐢 ' + line + ' (slow)');
    else console.log(line);
  });
  next();
});

// Cutover write freeze: PG-only write routes answer 503 "try again in a minute"
// while backend/data/.pg-write-freeze exists. A no-op otherwise.
app.use(writeFreezeMiddleware);

// Campus Track accounts may use only /api/track and sign-in (CAMPUS_TRACK_PLAN.md §4).
app.use(trackScopeLock);

// Malformed JSON bodies ko crash hone se rokta hai (400 dekar, kaam jari rakhta hai).
// The general error handler lives at the BOTTOM of this file, after every route —
// see the note there for why it cannot be mounted here.

// Unhandled promise rejections / exceptions must never kill the ledger silently.
process.on('unhandledRejection', (reason) => console.error('❌ [UNHANDLED REJECTION]', reason));
process.on('uncaughtException', (err) => console.error('❌ [UNCAUGHT EXCEPTION]', err));

//////////////////////////////
// Phase A: Protect admin surfaces
//////////////////////////////
pdfLibraryRouter.use('/admin', requireAdmin); // upload/delete protected; GET /file stays locked-guarded

// API Route Bindings
app.use('/api/track', trackRouter);
app.use('/api/companies', companiesRouter);
app.use('/api/pricing', pricingRouter);
app.use('/api/public', publicStatsRouter);
app.use('/api/covers', coversRouter);
app.use('/api/prep', prepRouter);
app.use('/api/pp', ppRouter);
app.use('/api/code', codeRouter);
app.use('/api/practice', practiceRouter);
app.use('/api/client-errors', clientErrorsRouter);
app.use('/api/coins', coinsRouter);
app.use('/api/store', storeRouter);
app.use('/api/events', eventsRouter);
app.use('/api/pdf', pdfLibraryRouter);
app.use('/api/checkout', checkoutRouter);
app.use('/api/webhooks', webhooksRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/auth', authRouter);
// Before the general admin router, so its catch-all cannot swallow /offers.
app.use('/api/festival', festivalRouter);
app.use('/api/admin/festival', requireAdmin, festivalAdminRouter);
app.use('/api/aiq', aiqRouter);
app.use('/api/admin/aiq', requireAdmin, aiqAdminRouter);
app.use('/api/admin/practice', requireAdmin, adminPracticeRouter);
app.use('/api/admin/client-errors', requireAdmin, clientErrorsAdminRouter);
app.use('/api/admin/store', requireAdmin, storeAdminRouter);
app.use('/api/admin/events', requireAdmin, eventsAdminRouter);
app.use('/api/admin/coins', requireAdmin, adminCoinsRouter);
app.use('/api/admin/offers', requireAdmin, offersAdminRouter);
app.use('/api/admin/guarantee', requireAdmin, guaranteeAdminRouter);
app.use('/api/admin/support', requireAdmin, supportAdminRouter);
app.use('/api/admin/messages', requireAdmin, messagingAdminRouter);
app.use('/api/admin/recruiters', requireAdmin, talentAdminRouter);
app.use('/api/admin/experiments', requireAdmin, experimentsAdminRouter);
// Investor Dashboard owner screen (INVESTOR_DASHBOARD_PLAN.md §7) — before the catch-all /api/admin.
app.use('/api/admin/investors', requireAdmin, investorAdminRouter);
app.use('/api/admin', requireAdmin, adminRouter);
// Mounted after the catch-all above so its own requirePermission guards apply.
// It also inherits requireAdmin from that mount, which is intentional and
// harmless: the coarse gate runs twice rather than depending on mount order.
app.use('/api/admin/devices', adminDevicesRouter);
// Campus TPO Portal (additive module). The admin subtree repeats the coarse
// gate at the mount for the same reason devices does: a route file that can
// be mounted without its guard is a route file that eventually is. The
// TPO-facing router applies requirePlacementAuth itself — session + an active
// placement grant, which is neither requireAuth nor requireAdmin.
app.use('/api/admin/placement', requireAdmin, placementAdminRouter);
app.use('/api/placement', placementRouter);
app.use('/api/placement', placementCloudRouter);
// Fellowship HQ: its own gate (session + fellow_access grant), see middleware/hqAuth.ts.
app.use('/api/hq', hqRouter);
// Student side of a Fellowship programme (registration, slot booking).
app.use('/api/fellowship', fellowshipRouter);
// Agent Playground / Pro Studio (AGENTIC_PLAYGROUND_PLAN.md phase 2).
app.use('/api/studio', studioRouter);
app.use('/api/studio-authoring', studioAuthoringRouter);
// Classrooms for schools: class codes, picture passwords, teacher dashboard (phase 4).
app.use('/api/classroom', classroomRouter);
// My Agents: learners' own playground agents, kept on the account (plan §17 phase B).
app.use('/api/playground/agents', playgroundAgentsRouter);
// Agent Gallery: published learner agents, reviewed by a person first (plan §17 phase D).
app.use('/api/gallery', galleryRouter);
// Agent Lab account: progress, XP, badges, quests and guardian consent (AGENT_LAB_MASTER_PLAN.md W1).
app.use('/api/agentlab', agentLabRouter);
// Agent Arcade: "Trick the agent" on published agents (W2).
app.use('/api/arcade', arcadeRouter);
// Weekly Arena: one scenario a week, scored on secret days (W3).
app.use('/api/arena', arenaRouter);
// Squads: invite code only, children with children, preset messages (W4).
app.use('/api/squads', squadsRouter);
// Mission Maker: learner-made missions, fair-checked and reviewed (W4).
app.use('/api/missions', madeRouter);
// Team Arena and Agent Jam: squads enter teams of agents (W5).
app.use('/api/contests', contestsRouter);
// Agent Town: a squad's town with four jobs for its agents (W5).
app.use('/api/town', townRouter);
// Agent Lab band certificates (Maker first), signed like course certificates.
app.use('/api/labcert', labCertRouter);
// TiEEdu Agent Store: listings, "Request this agent" quotes, deals pipeline (plan §17 phase E).
// Not /api/store: that is the TiE Coins swag store.
app.use('/api/agent-store', agentStoreRouter);
// School leads from the /schools page: demo requests, worked in the admin tab.
app.use('/api/school-leads', schoolLeadsRouter);
// Mock Drive & Assessment Bridge. The provider-facing endpoints are HMAC-authed
// server-to-server calls; everything student/admin-facing uses the normal session
// auth. Mounted before the SPA catch-all.
app.use('/api/bridge', driveBridgeRouter);
app.use('/api/drives', requireAuth, drivesRouter);
app.use('/api/me', requireAuth, meRouter);
app.use('/api/passport', passportRouter);
app.use('/api/parent', parentRouter);
app.use('/api/parent-email', parentEmailRouter);
app.use('/api/colleges', collegesRouter);
app.use('/api/campus-pages', campusPagesRouter);
app.use('/api/admin/college-requests', requireAdmin, collegesAdminRouter);
app.use('/api/me', requireAuth, studentProfileRouter);
app.use('/api/admin/drives', requireAdmin, driveAdminRouter);
// TiEEdu Schools router applies requireSchoolAuth itself — session + a school
// membership, which is neither requireAuth nor requireAdmin.
app.use('/api/school', schoolRouter);
// Project Pulse (PROJECT_PULSE_PLAN.md): its own auth inside; autograder endpoints are public.
app.use('/api/pulse', pulseRouter);
// Public beacon + self-service endpoints. Not behind requireAdmin: the install
// beacon must work before anyone has an account.
app.use('/api/devices', devicesRouter);
app.use('/api/gamification', gamificationRouter);
// optionalAuth so guests can preview a plan; enrolment/progress routes add requireAuth themselves.
app.use('/api/campus', campusRouter);
app.use('/api/analytics', analyticsRouter);
// Read-only investor dashboard + anonymous reach beacon.
app.use('/api/investor', investorRouter);
startReachFlusher();
app.use('/api/interview-course', interviewCourseRouter);
app.use('/api/daily-challenge', dailyChallengeRouter);
app.use('/api/offers', optionalAuth, offersRouter);
app.use('/api/guarantee', optionalAuth, guaranteeRouter);
app.use('/api/support', optionalAuth, supportRouter);
app.use('/api/mock-interview', optionalAuth, mockInterviewRouter);
app.use('/api/english-coach', optionalAuth, englishCoachRouter);
app.use('/api/study-groups', optionalAuth, studyGroupsRouter);
app.use('/api/peer-mock', optionalAuth, peerMockRouter);
app.use('/api/talent', optionalAuth, talentRouter);
app.use('/api/experiments', experimentsRouter);
app.use('/api/courses', coursesRouter);
app.use('/api/library', libraryRouter);
app.use('/api/authors', authorsRouter);
app.use('/api/course-community', courseCommunityRouter);
app.use('/api/credentials', credentialsRouter);
app.use('/api/course-admin/library', libraryAdminRouter);
app.use('/api/course-admin', courseAdminRouter);
// Learning tracks: public list/detail (optionalAuth inside), certificate claim
// carries its own requireAuth. Mounted after /api/courses so the certificate
// download route the track cert reuses stays on the courses subtree.
app.use('/api/tracks', tracksRouter);
app.use('/api/progress', progressRouter);
app.use('/api/comments', commentsRouter);
// requireAuth: the handler compiles and executes nothing (it returns a fixed
// honest-preview string), but it is still an unauthenticated POST that reflects
// request bodies, so it requires a session like any other student action.
app.use('/api/sandbox', requireAuth, sandboxRouter);
app.use('/api/unlocks', unlockRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/skill-test', optionalAuth, skillTestRouter);
app.use('/api/admin/skill-test', requireAdmin, adminSkillTestRouter);
// Feed is public (optionalAuth per-route inside), admin subtree carries its own
// requireAdmin + drops.write/read guards — nothing extra to layer at the mount.
app.use('/api/drops', dropsRouter);
// Email marketing. Admin subtrees repeat the coarse requireAdmin gate at the
// mount for the same reason admin/devices does; per-route requirePermission
// then splits read/write/send inside. The public subtree (click redirects,
// unsubscribe) must stay reachable without a session — that is the whole point
// of it, and a cold lead's first visit is unauthenticated by definition.
app.use('/api/email/admin', emailLeadsRouter);
app.use('/api/email/admin', emailCampaignsRouter);
app.use('/api/email', emailPublicRouter);
// Company Page Studio. Public subtree serves published pages only; the admin
// subtree repeats the coarse requireAdmin gate at the mount, then splits
// read/write per route with requirePermission.
app.use('/api/company-pages', companyPagesRouter);
app.use('/api/admin/company-pages', requireAdmin, companyPagesAdminRouter);

// Health Check — honest
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'TiEEdu Express Backend API',
    port: PORT,
    storage: storage.status(),
    store_memory: { ...dbStats, cache: process.env.DB_CACHE !== '0' },
    auth: 'enabled',
    timestamp: new Date(),
  });
});

// ---------------------------------------------------------------------------
// Terminal error handler — MUST stay below every route.
//
// Express dispatches a thrown error *forward* to the next error-handling layer
// and skips all ordinary middleware on the way. An error handler mounted above
// the routers therefore can never see a crash inside a route: it was mounted
// before them, so it was already behind the throw point. Those errors escaped to
// Express's built-in handler, which replies with an HTML page — and since the API
// client parses JSON, it silently discarded the real cause and showed a generic
// "Could not …" string instead. Mounted here, it also catches the
// `express.json()` parse failure, because that also skips forward past the
// routers.
// ---------------------------------------------------------------------------
app.use((err: any, req: any, res: any, next: any) => {
  // Once bytes are on the wire the only honest thing left is to abort; writing
  // now would corrupt the response the client is already reading.
  if (res.headersSent) return next(err);

  // Keyed on body-parser's own `type` tag, NOT on `instanceof SyntaxError`: any
  // JSON.parse failure is a SyntaxError, including a corrupt `db.json` read
  // inside a route, and reporting that as a 400 "Invalid JSON body" would blame
  // the caller for our own broken state. `entity.too.large` is the 1 MB cap.
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body too large' });
  }
  // A write refused by the cutover freeze (db/writeFreeze.ts) is a pause, not a fault.
  if (err?.code === PG_WRITE_FROZEN) {
    res.setHeader('Retry-After', '60');
    return res.status(503).json({ error: err.message, code: PG_WRITE_FROZEN });
  }

  // Honour an explicit status when a handler set one, but never let a thrown
  // value talk us into a 2xx.
  const raw = Number(err?.status || err?.statusCode);
  const status = Number.isInteger(raw) && raw >= 400 && raw <= 599 ? raw : 500;

  // The full stack is always logged — this line is the only place the real cause
  // is ever recorded.
  console.error(
    `❌ [ERROR] #${req.requestId || '-'} ${req.method} ${req.originalUrl} -> ${status}`,
    err?.stack || err?.message || err
  );

  // `expose: true` is the http-errors convention for "this message is safe to
  // show the caller", independent of the status code. Operational
  // misconfiguration sets it, because the fix is written in the message and the
  // message names no secret. Everything else stays opaque and is correlated to
  // the log line above by `request_id` — a 5xx with no `expose` is an internal
  // fault whose text has no business crossing the wire.
  const safe = err?.expose === true;
  res.status(status).json({
    error: safe ? err.message : status === 500 ? 'Internal server error' : err?.message || 'Request failed',
    ...(req.requestId ? { request_id: req.requestId } : {}),
  });
});

/**
 * Seeds the bootstrap admin on first boot.
 *
 * Same fail-closed rule as `resolveJwtSecret()` in `middleware/auth.ts`: a
 * password literal in source is not a password. This function used to carry one,
 * and only *warn* about it under `NODE_ENV=production` — but the warning fires
 * after the account already exists, and on any deployment where NODE_ENV was
 * unset the warning never fired at all. A credential predictable from a public
 * repo is not a degraded mode, it is no access control, so the fallback is gone
 * rather than escalated.
 *
 * The literal is deliberately not even named in a comment here: a known-password
 * string sitting in source is greppable, quotable, and one careless copy-paste
 * away from being reused. `scripts/security-unblock.test.ts` asserts against the
 * behaviour instead, so no copy of it needs to live in this repository.
 *
 * In development the password is generated per boot and printed once. That costs
 * a re-login on restart, which is the correct trade: a throwaway local admin is
 * worth less than an admin password nobody can read off GitHub.
 */
function resolveBootstrapAdminPassword(): string {
  const configured = (process.env.ADMIN_PASSWORD || '').trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') return '';
  return crypto.randomBytes(12).toString('base64url');
}

export function assertAdminSeedConfigured(): void {
  if (resolveBootstrapAdminPassword()) return;
  throw new Error(
    'ADMIN_PASSWORD is not set. The bootstrap admin account cannot be created with a ' +
      'predictable password. Generate one with: node -e "console.log(require(\'crypto\')' +
      '.randomBytes(12).toString(\'base64url\'))" and put it in the environment. ' +
      'Refusing to start.'
  );
}

function ensureSeedData() {
  const db = loadDb();
  let changed = false;

  const email = (process.env.ADMIN_EMAIL || 'admin@tieedu.in').toLowerCase().trim();
  let bootstrapAdmin = (db.users || []).find((u: any) => u.role === 'admin' && u.email === email);
  if (!bootstrapAdmin) {
    const password = resolveBootstrapAdminPassword();
    const fromEnv = Boolean((process.env.ADMIN_PASSWORD || '').trim());
    db.users = db.users || [];
    bootstrapAdmin = {
      id: `user-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      name: 'TiEEdu Admin',
      email,
      password_hash: bcrypt.hashSync(password, 12),
      role: 'admin',
      xp: 0,
      streak: 0,
      created_at: new Date().toISOString(),
    };
    db.users.push(bootstrapAdmin);
    // Printed only when generated, and only in development — `assertAdminSeedConfigured`
    // has already guaranteed this branch is unreachable under NODE_ENV=production.
    console.log(
      fromEnv
        ? `👑 [Auth] Admin account seeded from ADMIN_PASSWORD: ${email}`
        : `👑 [Auth] Admin account seeded with a generated dev password for ${email}: ${password}`
    );
    changed = true;
  }

  // The bootstrap admin keeps full access across this milestone by holding an
  // explicit grant, not by holding the role bit.
  //
  // `resolveAuthority` deliberately gives an admin with no staff row *no*
  // permissions, so without this line an existing deployment would lock its own
  // admin out on upgrade. It runs on every boot rather than only when the user is
  // first created, which is what makes that safe: the user-already-exists case is
  // the common one on a live database, and it is exactly the case that would
  // otherwise have nothing to run.
  db.staff = db.staff || [];
  if (!db.staff.some((s: any) => s.user_id === bootstrapAdmin.id)) {
    db.staff.push({
      id: `staff-${crypto.randomBytes(6).toString('hex')}`,
      user_id: bootstrapAdmin.id,
      role: 'super_admin',
      permissions: [],
      status: 'active',
      created_by: null,
      created_at: new Date().toISOString(),
    });
    console.log(`👑 [RBAC] super_admin grant seeded for bootstrap admin: ${email}`);
    changed = true;
  }

  if (changed) saveDb(db);
}

/**
 * The listening server, exported so an in-process harness can close it.
 *
 * The smoke suite imports this module to get an API to talk to, then finishes and
 * calls `process.exit`. That left the listener alive for the lifetime of the node
 * process holding SMOKE_PORT, so the *next* run could not bind: it raced the stale
 * server for the port, its own `listen` threw EADDRINUSE, and every request went
 * to the previous run's server - which was attached to the previous run's scratch
 * store. The symptom was intermittent `fetch failed` and missing rows that had
 * been written, which is a maddening thing to chase and has nothing to do with
 * whatever the run was actually testing. Exporting the handle lets the harness
 * shut it down before it exits.
 */
export const httpServer = app.listen(PORT, async () => {
  ensureSeedData();
  try { seedSkillTest(); } catch (e: any) { console.error('[SkillTest] Seed failed:', e?.message); }
  console.log(`⚡ [TiEEdu Backend API] Server running on http://localhost:${PORT}`);
  // Off unless WEEKLY_RECAP_PUSH=1 (lib/recapPush): dev shares real push subscriptions.
  startWeeklyRecapScheduler();
  // Off unless AGENTLAB_WEEKLY_SUMMARY=1: the guardians' weekly Agent Lab summary.
  startAgentLabSchedulers();
  startParentWhatsappScheduler();
  startCountdownPushScheduler();
  // 3T content (company profiles, mock tests, interview prep) ships with the
  // code: add whatever this database is missing. Existing records are never
  // touched, so admin edits survive every deploy.
  try {
    const db = loadDb();
    if (seedMissing3T(db)) { safeSaveDb(db); console.log('[3T] added missing company content'); }
  } catch (e: any) {
    console.warn('[3T] seeding skipped:', e?.message);
  }
  try {
    const db = loadDb();
    if (seedTieEduInternshipDrafts(db)) { safeSaveDb(db); console.log('[Diwali] seeded TiEEdu internship drafts'); }
  } catch (e: any) {
    console.warn('[Diwali] internship seeding skipped:', e?.message);
  }
  startStudyReminderScheduler();
  startStreakNudgeScheduler();
  startPulseScheduler();
  if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
    console.warn('🔐 [Auth] JWT_SECRET env missing in production — auth is FAIL-CLOSED. Set JWT_SECRET (32+ chars) now.');
  }

  // Phase O: CockroachDB replica — gated on ENABLE_PG_REPLICA=1 (+ DATABASE_URL).
  const pgReplicaEnabled = process.env.ENABLE_PG_REPLICA === '1';
  if (pgReplicaEnabled) console.log('🔁 [Storage] ENABLE_PG_REPLICA=1 — CockroachDB mirror active.');
  else console.log('🔁 [Storage] CockroachDB mirror OFF (set ENABLE_PG_REPLICA=1 to mirror to CockroachDB).');

  const pgReached = await runMigrations();
  await storage.init({ enabled: pgReplicaEnabled, seedDoc: loadDb() });
  setMirrorHook((data: any) => storage.mirror(data));

  // M2: installs are read from PostgreSQL first. Anything recorded while the
  // cluster was unreachable — or before this feature existed — exists only in the
  // JSON ledger, so without this copy the install count would read as having
  // silently dropped to zero the moment the relational path went live.
  if (pgReached) {
    try {
      await backfillDevicesFromJson();
    } catch (e: any) {
      console.log('💡 [Storage] Device backfill skipped: ' + (e?.message || e));
    }

    // Same reasoning for push subscriptions, and it matters more here. Delivery
    // reads PostgreSQL first, so an endpoint registered during an outage would
    // sit in the ledger where nothing reads it and the user's notifications would
    // simply stop, with no error anywhere to explain why.
    try {
      const subs = await backfillSubscriptionsFromJson();
      if (subs.copied || subs.skipped) {
        console.log(
          `📨 [Push] subscription backfill: ${subs.copied} copied to PostgreSQL` +
            (subs.skipped ? `, ${subs.skipped} skipped` : '')
        );
      }
    } catch (e: any) {
      console.log('💡 [Push] Subscription backfill skipped: ' + (e?.message || e));
    }

    // Audit is the one ledger where a lost event is unrecoverable rather than
    // merely inconvenient, so anything recorded while the cluster was down is
    // copied in before the first admin asks what happened.
    try {
      const audit = await backfillAuditFromJson();
      if (audit.copied) {
        console.log(`🧾 [Audit] ${audit.copied} JSON-only entries copied to PostgreSQL`);
      }
    } catch (e: any) {
      console.log('💡 [Audit] Backfill skipped: ' + (e?.message || e));
    }
  }

  // Campus TPO Portal — schema, platform-admin grant, optional demo seed.
  // Runs after the main migrations so a shared-cluster schema error cannot be
  // blamed on placement, and reports its own failures: placement has no JSON
  // fallback, so a server that starts while its tables are missing would only
  // surface as 503s on the first TPO request.
  try {
    await runPlacementBoot();
  } catch (e: any) {
    console.log('💡 [Placement] Boot skipped: ' + (e?.message || e));
  }

  // Fellowship HQ — PostgreSQL-only; reports its own failures and never blocks boot.
  try {
    await runHqBoot();
  } catch (e: any) {
    console.log('💡 [HQ] Boot skipped: ' + (e?.message || e));
  }

  // Agent Playground / Pro Studio: brain-usage ledger (Postgres when present,
  // memory otherwise) and the SQL engine for data labs. Never blocks boot.
  try {
    await runPlaygroundBoot();
    await runProjectBoot();
    await runGradeBoot();
    await runAuthoringBoot();
    await runClassBoot();
    await runKidAgentBoot();
    await runGalleryBoot();
    await runLabBoot();
    await runArcadeBoot();
    await runArenaBoot();
    await runSquadBoot();
    await runMadeBoot();
    await runContestBoot();
    await runTownBoot();
    await runLabCertBoot();
    await runStoreBoot();
    await runSchoolLeadBoot();
    await initSql();
  } catch (e: any) {
    console.log('💡 [Playground] Boot skipped: ' + (e?.message || e));
  }

  // Company Readiness Programme (prep.tieedu.in) — PostgreSQL-only pp_* tables.
  try {
    await runPpMigrations();
    const seeded = await seedPpProgrammes();
    console.log(`✅ [Prep] Programme tables ready${seeded ? ` (seeded ${seeded})` : ''}.`);
  } catch (e: any) {
    console.log('💡 [Prep] Boot skipped: ' + (e?.message || e));
  }

  // Campus Track — PostgreSQL-only, own trk_* tables; reports its own failures.
  try {
    await runTrackMigrations();
    console.log('✅ [Track] Campus Track tables ready.');
    const acc = await syncTrackAccounts();
    if (acc.unlocked || acc.marked) console.log(`✅ [Track] Accounts synced: ${acc.unlocked} student login(s) opened to the main app, ${acc.marked} marked.`);
  } catch (e: any) {
    console.log('💡 [Track] Boot skipped: ' + (e?.message || e));
  }

  // AIQ India 2026 — PostgreSQL-only aiq_* tables (AIQ_INDIA_2026_PLAN.md).
  try {
    await useLocalPgliteIfAsked();
    await runAiqMigrations();
    console.log('✅ [AIQ] tables ready.');
    // Reminder emails (off until settings.aiq.emails = 'on') and the coin sweep (rules off by default).
    startAiqEmailScheduler(() => readAiqSettings(loadDb()));
    startAiqCoinSweep();
  } catch (e: any) {
    console.log('💡 [AIQ] Boot skipped: ' + (e?.message || e));
  }

  // Mock Drive & Assessment Bridge — PostgreSQL-only, no JSON fallback. Reports
  // its own failures so a schema problem here never takes down placement/school.
  try {
    await runDriveBridgeMigrations();
  } catch (e: any) {
    console.log('💡 [DriveBridge] Boot skipped: ' + (e?.message || e));
  }

  // TiEEdu Schools — same isolation contract as placement: PostgreSQL-only,
  // its own schema, optional demo seed (SCHOOL_SEED=1). A failure here must
  // never take down the college portal or be blamed on it, so it reports its
  // own failures and the server continues.
  try {
    await runSchoolBoot();
  } catch (e: any) {
    console.log('💡 [School] Boot skipped: ' + (e?.message || e));
  }

  // M2: warm the authority cache so the first request after a restart does not
  // pay a 3MB parse to read two rows. Merges PostgreSQL with JSON, so a grant
  // that exists in only one store is still honoured — see warmStaffCache for
  // why taking PostgreSQL alone would lock an existing deployment out.
  try {
    const warm = await warmStaffCache();
    console.log(
      `🔑 [RBAC] authority cache warm: ${warm.count} grant(s) from ${warm.source}` +
        (warm.backfilled ? `, ${warm.backfilled} copied to PostgreSQL` : '')
    );
  } catch (e: any) {
    console.log('💡 [RBAC] authority cache warm skipped (will hydrate on first request): ' + (e?.message || e));
  }

  console.log(`📦 [Storage] ${storage.status().storage_label}`);
});

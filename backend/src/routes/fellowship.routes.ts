import { Router, Request, Response } from 'express';
import { NextFunction } from 'express';
import { requireAuth } from '../middleware/auth';
import { isPgConnectionFailure, HQ_UNAVAILABLE } from '../middleware/hqAuth';
import { HqError } from '../fellowship/store';
import { CONSENT_TEXT, CONSENT_VERSION, TEST_MINUTES, BOOKING_CUTOFF_HOURS } from '../fellowship/programme';
import { book, cancelBooking, myStatus, openSlotsFor, publicProgramme, register } from '../fellowship/programmeStore';

import { launchExam } from '../fellowship/examPortal';
import { attemptView, myResult, nextSection, recordStrike, runSamples, saveAnswer, startAttempt, submitAttempt, testStatus } from '../fellowship/testStore';
import { clientIp, myLab, requestAbsence, scanCheckin, writeLog } from '../fellowship/deliveryStore';
import { fileAppeal, myMilestones, respondToCase, submitMilestone } from '../fellowship/gradingStore';
import { apiBaseFor, gatewayMessage, myAgents, registerAgent, requestRun, rotateGatewayKey, runDetail, sandboxCall } from '../fellowship/agentStore';
import { myCertification, setDemandOptIn } from '../fellowship/certifyStore';
import { websiteLead } from '../fellowship/salesStore';
import { studentCreateTicket, studentReply, studentTickets } from '../fellowship/supportStore';
import { fellowshipPublic, isTrackSlug, trackPublic } from '../fellowship/publicContent';
import { bookDemoSlot, cancelDemoSlot, myDemand, publicOutcomes, studentConfirmOutcome, studentInterviewDecide, studentReportOutcome } from '../fellowship/demandStore';
/**
 * Student side of a college programme (FELLOWSHIP_PORTAL_PLAN.md §4.3, §5):
 *
 *   GET  /api/fellowship/c/:slug              public programme page data
 *   GET  /api/fellowship/c/:slug/me           my registration, request, booking
 *   POST /api/fellowship/c/:slug/register     roll number + consent
 *   GET  /api/fellowship/c/:slug/slots        open slots (registered students)
 *   POST /api/fellowship/c/:slug/book         book or change a slot
 *   POST /api/fellowship/c/:slug/cancel       cancel my booking
 *
 * A student registers only against the college's roll list. When the roll
 * number or email does not match, the registration waits for the College
 * Advisor instead of being refused or silently accepted.
 */


/**
 * Per-account rate limit. The shared rateLimit() keys on IP + path, and a whole
 * college lab sits behind one IP: 60 students submitting the same milestone
 * would share one bucket. Students here are always signed in, so key on them.
 */
const buckets = new Map<string, { n: number; reset: number }>();
const rateLimit = (perMinute: number, keyOf?: (req: Request) => string) => (req: Request, res: Response, next: NextFunction) => {
  const key = `${keyOf ? keyOf(req) : req.user?.id || req.ip}|${req.route?.path || req.path}`;
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { n: 1, reset: now + 60_000 });
    if (buckets.size > 50_000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
    return next();
  }
  if (++b.n > perMinute) return res.status(429).json({ error: 'Too many attempts. Wait a minute and try again.' });
  next();
};

export const fellowshipRouter = Router();

const fail = (res: Response, err: any) => {
  if (err instanceof HqError) return res.status(err.status).json({ error: err.message });
  if (isPgConnectionFailure(err)) return res.status(503).json(HQ_UNAVAILABLE);
  console.error('❌ [Fellowship]', err?.stack || err?.message || err);
  return res.status(500).json({ error: 'Something went wrong. Nothing was changed; please try again.' });
};

fellowshipRouter.get('/c/:slug', async (req: Request, res: Response) => {
  try {
    const p = await publicProgramme(req.params.slug);
    if (!p) return res.status(404).json({ error: 'No Fellowship programme at this address.' });
    const { programme_id: _id, ...pub } = p;
    res.json({
      programme: pub,
      consent: { version: CONSENT_VERSION, points: CONSENT_TEXT },
      test: { minutes: TEST_MINUTES, booking_cutoff_hours: BOOKING_CUTOFF_HOURS },
    });
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.get('/c/:slug/me', requireAuth, async (req: Request, res: Response) => {
  try {
    res.json(await myStatus(req.user!, req.params.slug));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/c/:slug/register', requireAuth, rateLimit(10), async (req: Request, res: Response) => {
  try {
    const out = await register(req.user!, req.params.slug, {
      roll_no: String(req.body?.roll_no ?? ''),
      consent: req.body?.consent === true,
      name: req.body?.name ? String(req.body.name) : undefined,
      branch: req.body?.branch ? String(req.body.branch) : undefined,
    });
    res.status(out.status === 'registered' ? 201 : 202).json(out);
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.get('/c/:slug/slots', requireAuth, async (req: Request, res: Response) => {
  try {
    res.json({ slots: await openSlotsFor(req.user!, req.params.slug) });
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/c/:slug/book', requireAuth, rateLimit(20), async (req: Request, res: Response) => {
  try {
    res.json(await book(req.user!, req.params.slug, String(req.body?.slot_id ?? '')));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/c/:slug/cancel', requireAuth, rateLimit(10), async (req: Request, res: Response) => {
  try {
    res.json(await cancelBooking(req.user!, req.params.slug));
  } catch (err) {
    fail(res, err);
  }
});

// ---------------------------------------------------------------------------
// Phase 2b: the entry test (server-authoritative clock, sections, strikes)
// ---------------------------------------------------------------------------


fellowshipRouter.get('/c/:slug/test', requireAuth, async (req: Request, res: Response) => {
  try {
    res.json(await testStatus(req.user!, req.params.slug));
  } catch (err) {
    fail(res, err);
  }
});

// E8d-2: the entry test on TiEEdu Exam: a one-time link (the slot's exam there).
fellowshipRouter.post('/c/:slug/test/launch', requireAuth, rateLimit(10), async (req: Request, res: Response) => {
  try {
    const origin = String(req.headers.origin || process.env.SITE_URL || 'https://tieedu.in');
    res.json(await launchExam(req.user!, req.params.slug, origin));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/c/:slug/test/start', requireAuth, rateLimit(10), async (req: Request, res: Response) => {
  try {
    res.status(201).json(await startAttempt(req.user!, req.params.slug));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.get('/c/:slug/test/attempt', requireAuth, async (req: Request, res: Response) => {
  try {
    res.json(await attemptView(req.user!, req.params.slug));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.put('/c/:slug/test/answer/:itemId', requireAuth, async (req: Request, res: Response) => {
  try {
    res.json(await saveAnswer(req.user!, req.params.slug, req.params.itemId, { answer: req.body?.answer, code: req.body?.code }));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/c/:slug/test/run/:itemId', requireAuth, async (req: Request, res: Response) => {
  try {
    res.json(await runSamples(req.user!, req.params.slug, req.params.itemId, String(req.body?.lang ?? ''), String(req.body?.code ?? '')));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/c/:slug/test/strike', requireAuth, async (req: Request, res: Response) => {
  try {
    res.json(await recordStrike(req.user!, req.params.slug, String(req.body?.reason ?? '')));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/c/:slug/test/next-section', requireAuth, async (req: Request, res: Response) => {
  try {
    res.json(await nextSection(req.user!, req.params.slug));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/c/:slug/test/submit', requireAuth, async (req: Request, res: Response) => {
  try {
    res.json(await submitAttempt(req.user!, req.params.slug));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.get('/c/:slug/result', requireAuth, async (req: Request, res: Response) => {
  try {
    res.json(await myResult(req.user!, req.params.slug));
  } catch (err) {
    fail(res, err);
  }
});

// ---------------------------------------------------------------------------
// Phase 3: the daily lab
// ---------------------------------------------------------------------------

fellowshipRouter.get('/c/:slug/lab', requireAuth, async (req: Request, res: Response) => {
  try {
    res.json(await myLab(req.user!, req.params.slug));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/c/:slug/checkin', requireAuth, rateLimit(20), async (req: Request, res: Response) => {
  try {
    res.json(await scanCheckin(req.user!, req.params.slug, String(req.body?.token ?? ''), clientIp(req as any)));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/c/:slug/log', requireAuth, rateLimit(20), async (req: Request, res: Response) => {
  try {
    res.json(await writeLog(req.user!, req.params.slug, String(req.body?.text ?? '')));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/c/:slug/absences', requireAuth, rateLimit(10), async (req: Request, res: Response) => {
  try {
    const b = req.body || {};
    res.status(201).json(await requestAbsence(req.user!, req.params.slug, { from: String(b.from ?? ''), to: String(b.to ?? ''), kind: String(b.kind ?? ''), detail: String(b.detail ?? ''), evidence: b.evidence ? String(b.evidence) : undefined }));
  } catch (err) {
    fail(res, err);
  }
});


// ---------------------------------------------------------------------------
// Phase 4: milestones (submit a GitHub repo, see grades, appeal, answer a case)
// ---------------------------------------------------------------------------

fellowshipRouter.get('/c/:slug/milestones', requireAuth, async (req: Request, res: Response) => {
  try {
    res.json(await myMilestones(req.user!, req.params.slug));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/c/:slug/milestones/:n/submit', requireAuth, rateLimit(6), async (req: Request, res: Response) => {
  try {
    res.json(await submitMilestone(req.user!, req.params.slug, Number(req.params.n), String(req.body?.repo ?? '')));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/c/:slug/milestones/:n/appeal', requireAuth, rateLimit(6), async (req: Request, res: Response) => {
  try {
    res.status(201).json(await fileAppeal(req.user!, req.params.slug, Number(req.params.n), String(req.body?.reason ?? '')));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/c/:slug/integrity/:caseId/respond', requireAuth, rateLimit(6), async (req: Request, res: Response) => {
  try {
    res.json(await respondToCase(req.user!, req.params.slug, req.params.caseId, String(req.body?.text ?? '')));
  } catch (err) {
    fail(res, err);
  }
});

// ---------------------------------------------------------------------------
// Phase 5: agent lab (student side; sandbox tools and the AI gateway are called by students' agents)
// ---------------------------------------------------------------------------

fellowshipRouter.get('/c/:slug/agents', requireAuth, async (req: Request, res: Response) => {
  try {
    res.json(await myAgents(req.user!, req.params.slug));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.put('/c/:slug/agents/:brief', requireAuth, rateLimit(10), async (req: Request, res: Response) => {
  try {
    res.json(await registerAgent(req.user!, req.params.slug, req.params.brief, String(req.body?.endpoint ?? ''), String(req.body?.secret ?? '')));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/c/:slug/agents/:brief/run', requireAuth, rateLimit(10), async (req: Request, res: Response) => {
  try {
    res.status(202).json(await requestRun(req.user!, req.params.slug, req.params.brief, req.body?.mode === 'graded' ? 'graded' : 'practice', apiBaseFor(req as any)));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.get('/c/:slug/agent-runs/:runId', requireAuth, async (req: Request, res: Response) => {
  try {
    res.json(await runDetail(req.user!, req.params.slug, req.params.runId));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/c/:slug/gateway-key', requireAuth, rateLimit(5), async (req: Request, res: Response) => {
  try {
    res.status(201).json(await rotateGatewayKey(req.user!, req.params.slug));
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/sandbox/:tool', rateLimit(600, (req) => `sbx:${req.header('x-sandbox-token') || req.ip}`), async (req: Request, res: Response) => {
  try {
    res.json({ result: sandboxCall(String(req.header('x-sandbox-token') || ''), req.params.tool, req.body?.args ?? req.body) });
  } catch (err) {
    fail(res, err);
  }
});

fellowshipRouter.post('/gateway/v1/messages', rateLimit(600, (req) => `gw:${String(req.header('x-tieedu-key') || req.ip).slice(0, 80)}`), async (req: Request, res: Response) => {
  try {
    res.json(await gatewayMessage(String(req.header('x-tieedu-key') || ''), req.header('x-tieedu-run') || null, req.body || {}));
  } catch (err) {
    fail(res, err);
  }
});

// ---------------------------------------------------------------------------
// Phase 6: certification and demand (student side), public outcomes
// ---------------------------------------------------------------------------

const handle = (fn: (req: Request) => Promise<unknown>, status = 200) => async (req: Request, res: Response) => {
  try {
    res.status(status).json(await fn(req));
  } catch (err) {
    fail(res, err);
  }
};

fellowshipRouter.get('/c/:slug/certification', requireAuth, handle((req) => myCertification(req.user!, req.params.slug)));
fellowshipRouter.post('/c/:slug/certification/opt-in', requireAuth, rateLimit(10), handle((req) => setDemandOptIn(req.user!, req.params.slug, req.body?.on === true)));
fellowshipRouter.get('/c/:slug/demand', requireAuth, handle((req) => myDemand(req.user!, req.params.slug)));
fellowshipRouter.post('/c/:slug/demo-slots/:slotId/book', requireAuth, rateLimit(10), handle((req) => bookDemoSlot(req.user!, req.params.slug, req.params.slotId, String(req.body?.project_title ?? ''), String(req.body?.project_url ?? ''))));
fellowshipRouter.post('/c/:slug/demo-slots/:slotId/cancel', requireAuth, rateLimit(10), handle((req) => cancelDemoSlot(req.user!, req.params.slug, req.params.slotId)));
fellowshipRouter.post('/c/:slug/interviews/:id', requireAuth, rateLimit(20), handle((req) => studentInterviewDecide(req.user!, req.params.slug, req.params.id, req.body?.accept === true)));
fellowshipRouter.post('/c/:slug/outcomes', requireAuth, rateLimit(10), handle((req) => studentReportOutcome(req.user!, req.params.slug, req.body || {}), 201));
fellowshipRouter.post('/c/:slug/outcomes/:id', requireAuth, rateLimit(20), handle((req) => studentConfirmOutcome(req.user!, req.params.slug, req.params.id, req.body?.confirm === true)));

/** Public: confirmed outcome totals for cohorts the programme head published. */
fellowshipRouter.get('/outcomes', rateLimit(60, (req) => `out:${req.ip}`), handle(() => publicOutcomes()));

// ---------------------------------------------------------------------------
// Phase 7: the public "Book a call" form on /fellowship/colleges
// ---------------------------------------------------------------------------

fellowshipRouter.post('/colleges/lead', rateLimit(5, (req) => `lead:${req.ip}`), handle((req) => websiteLead(req.body || {}), 201));

// ---------------------------------------------------------------------------
// Phase 8: the student's support requests
// ---------------------------------------------------------------------------

fellowshipRouter.get('/c/:slug/tickets', requireAuth, handle((req) => studentTickets(req.user!, req.params.slug)));
fellowshipRouter.post('/c/:slug/tickets', requireAuth, rateLimit(5), handle((req) => studentCreateTicket(req.user!, req.params.slug, req.body || {}), 201));
fellowshipRouter.post('/c/:slug/tickets/:id/reply', requireAuth, rateLimit(20), handle((req) => studentReply(req.user!, req.params.slug, req.params.id, String(req.body?.body ?? ''))));

// ---------------------------------------------------------------------------
// Phase 9: the public description, read from the same rules the system enforces
// ---------------------------------------------------------------------------

fellowshipRouter.get('/public', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json(fellowshipPublic());
});
fellowshipRouter.get('/public/tracks/:track', (req: Request, res: Response) => {
  if (!isTrackSlug(req.params.track)) return res.status(404).json({ error: 'No such track.' });
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json(trackPublic(req.params.track));
});

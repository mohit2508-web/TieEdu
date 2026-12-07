import { Router, Request, Response } from 'express';
import { getPool } from '../db/client';
import { requireHq, isPgConnectionFailure, HQ_UNAVAILABLE } from '../middleware/hqAuth';
import { HqError } from '../fellowship/store';
import { isProgrammeStage } from '../fellowship/programme';
import {
  applyRoll,
  changeStage,
  completeStep,
  createProgramme,
  createSlot,
  decideRequest,
  listEnrolments,
  listProgrammes,
  listRequests,
  previewRoll,
  programmeDetail,
  reopenStep,
  setSlotStatus,
  submitLabAudit,
  updateProgramme,
} from '../fellowship/programmeStore';

import { setProgrammeExamPortal, setSlotSitting } from '../fellowship/examPortal';
import { ROOM_CHECKLIST, controlRoom, grantExtraTime, logIncident, requestRelease, resultsSummary, runCodingQueue, setProgrammeBlueprint, startSlot, voidAttempt } from '../fellowship/testStore';
import { assignPodStaff, correctCheckin, createPods, decideAbsence, decideRemap, deliveryOverview, movePodMember, proposeRemap, qrScreen, setLabSettings } from '../fellowship/deliveryStore';
import { agreementFor, closeMilestone, createSchedule, decideAppeal, decideCase, gradingQueue, listCasesAndAppeals, listMilestones, recordViva, releaseMilestone, signGrade, updateMilestone } from '../fellowship/gradingStore';
import { cancelCampaign, createCampaign, listCampaigns, sendCampaign } from '../fellowship/campaignStore';
import { certOverview, openExtension, proposeBatch, recordEvidence, renewLayer, requestRevoke } from '../fellowship/certifyStore';
import { createDemoDay, demandOverview, inviteEmployer, publishOutcomes, requestInterview, staffInterviewMove, staffLogOutcome } from '../fellowship/demandStore';
import { addJudgeLabels, agentOverview, apiBaseFor, calibrateJudge, generateTestset, getTestset, publishTestset, resolveAudit, runForCohort, setBudget, setReadiness, updateTestsetCases } from '../fellowship/agentStore';
/**
 * Fellowship HQ phase 1 — college programmes (FELLOWSHIP_PORTAL_PLAN.md §4.4).
 * Mounted at /api/hq/programmes behind requireHqAuth. Every route checks the
 * programme's college against the caller's scope (in programmeStore).
 */

export const hqProgrammeRouter = Router();

const fail = (res: Response, err: any) => {
  if (err instanceof HqError) return res.status(err.status).json({ error: err.message });
  if (isPgConnectionFailure(err)) return res.status(503).json(HQ_UNAVAILABLE);
  if (err?.code === '23505') return res.status(409).json({ error: 'That would create a duplicate. Refresh and check what already exists.' });
  console.error('❌ [HQ programmes]', err?.stack || err?.message || err);
  return res.status(500).json({ error: 'Something went wrong in Fellowship HQ. Nothing was changed.' });
};
const s = (v: unknown, max = 2000) => String(v ?? '').trim().slice(0, max);

hqProgrammeRouter.get('/', requireHq('hq.colleges.read'), async (req: Request, res: Response) => {
  try {
    res.json({ programmes: await listProgrammes(req.hq!) });
  } catch (err) {
    fail(res, err);
  }
});

/** Colleges the caller may start a programme for (the create form's list). */
hqProgrammeRouter.get('/colleges', requireHq('hq.colleges.write'), async (req: Request, res: Response) => {
  try {
    const scope = req.hq!.collegeScope;
    const r = scope === null
      ? await getPool().query(`SELECT college_id, name, slug FROM placement_college WHERE status='active' ORDER BY name`)
      : await getPool().query(`SELECT college_id, name, slug FROM placement_college WHERE status='active' AND college_id = ANY($1::text[]) ORDER BY name`, [scope]);
    res.json({ colleges: r.rows || [] });
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/', requireHq('hq.colleges.write'), async (req: Request, res: Response) => {
  try {
    const b = req.body || {};
    const p = await createProgramme(req.hq!, {
      college_id: b.college_id ? s(b.college_id, 64) : undefined,
      new_college: b.new_college ? { name: s(b.new_college.name, 160), slug: s(b.new_college.slug, 60), short_name: s(b.new_college.short_name, 24) } : undefined,
      cohort_label: s(b.cohort_label, 80),
      advisor_email: s(b.advisor_email, 200),
      test_date: b.test_date ? s(b.test_date, 10) : null,
      lab_start: b.lab_start ? s(b.lab_start, 10) : null,
      lab_end: b.lab_end ? s(b.lab_end, 10) : null,
      branches: Array.isArray(b.branches) ? b.branches : [],
    });
    res.status(201).json({ programme: p });
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.get('/:id', requireHq('hq.colleges.read'), async (req: Request, res: Response) => {
  try {
    res.json(await programmeDetail(req.hq!, req.params.id));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.patch('/:id', requireHq('hq.programme.manage'), async (req: Request, res: Response) => {
  try {
    const b = req.body || {};
    const patch: any = { reason: s(b.reason, 500) };
    for (const k of ['test_date', 'lab_start', 'lab_end']) if (b[k] !== undefined) patch[k] = b[k] ? s(b[k], 10) : null;
    if (b.branches !== undefined) patch.branches = Array.isArray(b.branches) ? b.branches : [];
    if (b.intro !== undefined) patch.intro = String(b.intro ?? '');
    if (b.advisor_email) patch.advisor_email = s(b.advisor_email, 200);
    if (b.claims_approval_id) patch.claims_approval_id = s(b.claims_approval_id, 64);
    res.json({ programme: await updateProgramme(req.hq!, req.params.id, patch) });
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/stage', requireHq('hq.programme.manage'), async (req: Request, res: Response) => {
  try {
    if (!isProgrammeStage(req.body?.to)) return res.status(400).json({ error: 'Unknown stage.' });
    res.json({ programme: await changeStage(req.hq!, req.params.id, req.body.to, s(req.body?.reason, 500)) });
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/steps/:key/complete', requireHq('hq.programme.manage'), async (req: Request, res: Response) => {
  try {
    res.json({ steps: await completeStep(req.hq!, req.params.id, req.params.key, { note: s(req.body?.note, 1000), link: s(req.body?.link, 500) || null }) });
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/steps/:key/reopen', requireHq('hq.programme.manage'), async (req: Request, res: Response) => {
  try {
    res.json({ steps: await reopenStep(req.hq!, req.params.id, req.params.key, s(req.body?.reason, 500)) });
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/lab-audit', requireHq('hq.programme.manage'), async (req: Request, res: Response) => {
  try {
    const b = req.body || {};
    res.status(201).json(await submitLabAudit(req.hq!, req.params.id, { rooms: b.rooms, bandwidth_mbps: Number(b.bandwidth_mbps), power_backup: b.power_backup === true, invigilators: Number(b.invigilators), notes: s(b.notes, 2000) }));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/roll/preview', requireHq('hq.programme.manage'), async (req: Request, res: Response) => {
  try {
    res.status(201).json(await previewRoll(req.hq!, req.params.id, String(req.body?.text ?? ''), s(req.body?.filename, 200)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/roll/:importId/apply', requireHq('hq.programme.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await applyRoll(req.hq!, req.params.id, req.params.importId));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.get('/:id/enrolments', requireHq('hq.enrol.read'), async (req: Request, res: Response) => {
  try {
    res.json(await listEnrolments(req.hq!, req.params.id, { status: s(req.query.status, 20) || undefined, search: s(req.query.q, 100) || undefined, offset: Number(req.query.offset) || 0 }));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.get('/:id/requests', requireHq('hq.enrol.read'), async (req: Request, res: Response) => {
  try {
    res.json({ requests: await listRequests(req.hq!, req.params.id) });
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/requests/:requestId/decide', requireHq('hq.enrol.verify'), async (req: Request, res: Response) => {
  try {
    const d = req.body?.decision;
    if (d !== 'approve' && d !== 'reject') return res.status(400).json({ error: 'Decision must be approve or reject.' });
    res.json(await decideRequest(req.hq!, req.params.id, req.params.requestId, d, s(req.body?.note, 500)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/slots', requireHq('hq.programme.manage'), async (req: Request, res: Response) => {
  try {
    res.status(201).json({ slots: await createSlot(req.hq!, req.params.id, { starts_at: s(req.body?.starts_at, 40), room: s(req.body?.room, 60), capacity: Number(req.body?.capacity) }) });
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.patch('/:id/slots/:slotId', requireHq('hq.programme.manage'), async (req: Request, res: Response) => {
  try {
    const st = req.body?.status;
    if (!['open', 'closed', 'cancelled'].includes(st)) return res.status(400).json({ error: 'Status must be open, closed or cancelled.' });
    res.json(await setSlotStatus(req.hq!, req.params.id, req.params.slotId, st, s(req.body?.reason, 500)));
  } catch (err) {
    fail(res, err);
  }
});

// ---------------------------------------------------------------------------
// Phase 2b: test day and results
// ---------------------------------------------------------------------------


hqProgrammeRouter.put('/:id/blueprint', requireHq('hq.results.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await setProgrammeBlueprint(req.hq!, req.params.id, s(req.body?.blueprint_id, 64)));
  } catch (err) {
    fail(res, err);
  }
});

// E8d-2: run the entry test on TiEEdu Exam (off by default; the assessment lead decides).
hqProgrammeRouter.put('/:id/exam-portal', requireHq('hq.results.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await setProgrammeExamPortal(req.hq!, req.params.id, { enabled: req.body?.enabled, weights: req.body?.weights }));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.put('/:id/test-day/slots/:slotId/exam-sitting', requireHq('hq.programme.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await setSlotSitting(req.hq!, req.params.id, req.params.slotId, s(req.body?.sitting_id, 64)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.get('/:id/test-day', requireHq('hq.programme.manage'), async (req: Request, res: Response) => {
  try {
    res.json({ ...(await controlRoom(req.hq!, req.params.id, s(req.query.slot, 64) || null)), room_checklist: ROOM_CHECKLIST });
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/test-day/slots/:slotId/start', requireHq('hq.programme.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await startSlot(req.hq!, req.params.id, req.params.slotId, Array.isArray(req.body?.confirmed) ? req.body.confirmed.map(String) : []));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/test-day/attempts/:attemptId/extra-time', requireHq('hq.programme.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await grantExtraTime(req.hq!, req.params.id, req.params.attemptId, Number(req.body?.minutes), s(req.body?.reason, 500)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/test-day/attempts/:attemptId/void', requireHq('hq.programme.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await voidAttempt(req.hq!, req.params.id, req.params.attemptId, s(req.body?.reason, 500)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/test-day/incidents', requireHq('hq.programme.manage'), async (req: Request, res: Response) => {
  try {
    res.status(201).json(await logIncident(req.hq!, req.params.id, { slot_id: s(req.body?.slot_id, 64) || undefined, kind: s(req.body?.kind, 20), note: s(req.body?.note, 1000) }));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.get('/:id/results', requireHq('hq.colleges.read'), async (req: Request, res: Response) => {
  try {
    res.json(await resultsSummary(req.hq!, req.params.id));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/results/score-coding', requireHq('hq.results.manage'), async (_req: Request, res: Response) => {
  try {
    res.json(await runCodingQueue(25));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/results/request-release', requireHq('hq.results.manage'), async (req: Request, res: Response) => {
  try {
    res.status(201).json(await requestRelease(req.hq!, req.params.id, s(req.body?.note, 1000)));
  } catch (err) {
    fail(res, err);
  }
});

// ---------------------------------------------------------------------------
// Phase 3: delivery (pods, check-in screen, lab settings, absences, track moves)
// ---------------------------------------------------------------------------

hqProgrammeRouter.get('/:id/delivery', requireHq('hq.delivery.read'), async (req: Request, res: Response) => {
  try {
    res.json(await deliveryOverview(req.hq!, req.params.id));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/delivery/pods', requireHq('hq.delivery.manage'), async (req: Request, res: Response) => {
  try {
    res.status(201).json(await createPods(req.hq!, req.params.id));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.patch('/:id/delivery/pods/:podId', requireHq('hq.delivery.manage'), async (req: Request, res: Response) => {
  try {
    const m = req.body?.mentor_email === undefined ? null : s(req.body.mentor_email, 200);
    const t = req.body?.ta_email === undefined ? null : s(req.body.ta_email, 200);
    res.json(await assignPodStaff(req.hq!, req.params.id, req.params.podId, m, t));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/delivery/move', requireHq('hq.delivery.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await movePodMember(req.hq!, req.params.id, s(req.body?.enrol_id, 64), s(req.body?.pod_id, 64), s(req.body?.reason, 500)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.put('/:id/delivery/settings', requireHq('hq.delivery.manage'), async (req: Request, res: Response) => {
  try {
    res.json(
      await setLabSettings(
        req.hq!,
        req.params.id,
        Array.isArray(req.body?.holidays) ? req.body.holidays : undefined,
        Array.isArray(req.body?.ip_prefixes) ? req.body.ip_prefixes : undefined,
        s(req.body?.reason, 500)
      )
    );
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.get('/:id/delivery/qr', requireHq('hq.delivery.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await qrScreen(req.hq!, req.params.id, req.query.kind === 'out' ? 'out' : 'in', s(req.query.origin, 200)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/delivery/checkins/correct', requireHq('hq.delivery.read'), async (req: Request, res: Response) => {
  try {
    res.json(await correctCheckin(req.hq!, req.params.id, s(req.body?.enrol_id, 64), s(req.body?.day, 10), req.body?.in_at || null, req.body?.out_at || null, s(req.body?.reason, 500)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/delivery/absences/:absenceId/decide', requireHq('hq.absence.approve'), async (req: Request, res: Response) => {
  try {
    const d = req.body?.decision;
    if (d !== 'approve' && d !== 'reject') return res.status(400).json({ error: 'Decision must be approve or reject.' });
    res.json(await decideAbsence(req.hq!, req.params.id, req.params.absenceId, d, s(req.body?.note, 500)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/delivery/remaps', requireHq('hq.remap.propose'), async (req: Request, res: Response) => {
  try {
    res.status(201).json(await proposeRemap(req.hq!, req.params.id, s(req.body?.enrol_id, 64), s(req.body?.to, 20), s(req.body?.trigger, 30), s(req.body?.reason, 1000), req.body?.upgrade_test === undefined || req.body?.upgrade_test === null || req.body?.upgrade_test === '' ? null : Number(req.body.upgrade_test)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/delivery/remaps/:remapId/decide', requireHq('hq.remap.approve'), async (req: Request, res: Response) => {
  try {
    const d = req.body?.decision;
    if (d !== 'approve' && d !== 'reject') return res.status(400).json({ error: 'Decision must be approve or reject.' });
    res.json(await decideRemap(req.hq!, req.params.id, req.params.remapId, d, s(req.body?.note, 500)));
  } catch (err) {
    fail(res, err);
  }
});


// ---------------------------------------------------------------------------
// Phase 4: milestones and grading
// ---------------------------------------------------------------------------

const scoresOf = (b: any) => ({ works: Number(b?.works), brief: Number(b?.brief), quality: Number(b?.quality) });

hqProgrammeRouter.get('/:id/milestones', requireHq('hq.colleges.read'), async (req: Request, res: Response) => {
  try {
    res.json({ milestones: await listMilestones(req.hq!, req.params.id), agreement: await agreementFor(req.hq!, req.params.id) });
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/milestones/schedule', requireHq('hq.milestones.manage'), async (req: Request, res: Response) => {
  try {
    res.status(201).json(await createSchedule(req.hq!, req.params.id));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.patch('/:id/milestones/:msId', requireHq('hq.milestones.manage'), async (req: Request, res: Response) => {
  try {
    const b = req.body || {};
    res.json(await updateMilestone(req.hq!, req.params.id, req.params.msId, { title: b.title, brief: b.brief, opens_at: b.opens_at || undefined, due_at: b.due_at || undefined, reason: s(b.reason, 500) }));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.get('/:id/milestones/:msId/queue', requireHq('hq.grading.grade'), async (req: Request, res: Response) => {
  try {
    res.json(await gradingQueue(req.hq!, req.params.id, req.params.msId));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/submissions/:subId/grade', requireHq('hq.grading.grade'), async (req: Request, res: Response) => {
  try {
    const kind = req.body?.kind === 'second' ? 'second' : req.body?.kind === 'moderated' ? 'moderated' : 'primary';
    res.json(await signGrade(req.hq!, req.params.id, req.params.subId, kind, scoresOf(req.body), s(req.body?.notes, 4000)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/submissions/:subId/viva', requireHq('hq.grading.grade'), async (req: Request, res: Response) => {
  try {
    res.json(await recordViva(req.hq!, req.params.id, req.params.subId, Number(req.body?.score), s(req.body?.notes, 4000)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/milestones/:msId/close', requireHq('hq.grading.moderate'), async (req: Request, res: Response) => {
  try {
    res.json(await closeMilestone(req.hq!, req.params.id, req.params.msId));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/milestones/:msId/release', requireHq('hq.grading.moderate'), async (req: Request, res: Response) => {
  try {
    res.json(await releaseMilestone(req.hq!, req.params.id, req.params.msId));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.get('/:id/integrity', requireHq('hq.grading.grade'), async (req: Request, res: Response) => {
  try {
    res.json(await listCasesAndAppeals(req.hq!, req.params.id));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/integrity/:caseId/decide', requireHq('hq.grading.moderate'), async (req: Request, res: Response) => {
  try {
    const d = req.body?.decision;
    if (d !== 'cleared' && d !== 'confirmed') return res.status(400).json({ error: 'Decision must be cleared or confirmed.' });
    res.json(await decideCase(req.hq!, req.params.id, req.params.caseId, d, Array.isArray(req.body?.confirmed_ids) ? req.body.confirmed_ids.map(String) : [], s(req.body?.faculty_email, 200), s(req.body?.note, 2000)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/appeals/:appealId/decide', requireHq('hq.grading.moderate'), async (req: Request, res: Response) => {
  try {
    const o = req.body?.outcome;
    if (o !== 'kept' && o !== 'changed') return res.status(400).json({ error: 'Outcome must be kept or changed.' });
    res.json(await decideAppeal(req.hq!, req.params.id, req.params.appealId, o, o === 'changed' ? scoresOf(req.body) : null, s(req.body?.note, 2000)));
  } catch (err) {
    fail(res, err);
  }
});

// ---------------------------------------------------------------------------
// Phase 5: agent lab
// ---------------------------------------------------------------------------

hqProgrammeRouter.get('/:id/agents', requireHq('hq.colleges.read'), async (req: Request, res: Response) => {
  try {
    res.json(await agentOverview(req.hq!, req.params.id));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/agents/testsets', requireHq('hq.agents.manage'), async (req: Request, res: Response) => {
  try {
    res.status(201).json(await generateTestset(req.hq!, req.params.id, s(req.body?.brief, 4)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.get('/:id/agents/testsets/:tsId', requireHq('hq.agents.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await getTestset(req.hq!, req.params.id, req.params.tsId));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.put('/:id/agents/testsets/:tsId', requireHq('hq.agents.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await updateTestsetCases(req.hq!, req.params.id, req.params.tsId, Array.isArray(req.body?.cases) ? req.body.cases : []));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/agents/testsets/:tsId/publish', requireHq('hq.agents.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await publishTestset(req.hq!, req.params.id, req.params.tsId));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/agents/testsets/:tsId/labels', requireHq('hq.agents.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await addJudgeLabels(req.hq!, req.params.id, req.params.tsId, Array.isArray(req.body?.labels) ? req.body.labels : []));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/agents/testsets/:tsId/calibrate', requireHq('hq.agents.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await calibrateJudge(req.hq!, req.params.id, req.params.tsId));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/agents/cohort-run', requireHq('hq.agents.manage'), async (req: Request, res: Response) => {
  try {
    res.status(202).json(await runForCohort(req.hq!, req.params.id, s(req.body?.brief, 4), req.body?.mode === 'regression' ? 'regression' : 'graded', apiBaseFor(req as any)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/agents/runs/:runId/readiness', requireHq('hq.agents.review'), async (req: Request, res: Response) => {
  try {
    res.json(await setReadiness(req.hq!, req.params.id, req.params.runId, Number(req.body?.score), s(req.body?.note, 2000)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.post('/:id/agents/audits/resolve', requireHq('hq.agents.review'), async (req: Request, res: Response) => {
  try {
    if (typeof req.body?.pass !== 'boolean') return res.status(400).json({ error: 'Say whether the answer passes.' });
    res.json(await resolveAudit(req.hq!, req.params.id, s(req.body?.run_id, 64), s(req.body?.case_id, 64), Number(req.body?.repeat) || 0, req.body.pass, s(req.body?.note, 1000)));
  } catch (err) {
    fail(res, err);
  }
});

hqProgrammeRouter.put('/:id/agents/budget', requireHq('hq.agents.manage'), async (req: Request, res: Response) => {
  try {
    res.json(await setBudget(req.hq!, req.params.id, Number(req.body?.usd), s(req.body?.reason, 500)));
  } catch (err) {
    fail(res, err);
  }
});

// ---------------------------------------------------------------------------
// Phase 6: certification (bar, evidence, batches, revoke, renew, extensions)
// ---------------------------------------------------------------------------

const run = (fn: (req: Request) => Promise<unknown>, status = 200) => async (req: Request, res: Response) => {
  try {
    res.status(status).json(await fn(req));
  } catch (err) {
    fail(res, err);
  }
};

hqProgrammeRouter.get('/:id/certification', requireHq('hq.certs.read'), run((req) => certOverview(req.hq!, req.params.id)));
hqProgrammeRouter.put('/:id/certification/evidence', requireHq('hq.grading.moderate'), run((req) => recordEvidence(req.hq!, req.params.id, req.body || {})));
hqProgrammeRouter.post('/:id/certification/batch', requireHq('hq.certs.propose'), run((req) => proposeBatch(req.hq!, req.params.id, s(req.body?.note, 1000)), 201));
hqProgrammeRouter.post('/:id/certification/extension', requireHq('hq.certs.propose'), run((req) => openExtension(req.hq!, req.params.id, s(req.body?.enrol_id, 64), s(req.body?.reason, 1000)), 201));
hqProgrammeRouter.post('/:id/certification/revoke', requireHq('hq.certs.revoke'), run((req) => requestRevoke(req.hq!, req.params.id, s(req.body?.serial, 40), s(req.body?.reason, 1000)), 201));
hqProgrammeRouter.post('/:id/certification/renew', requireHq('hq.agents.manage'), run((req) => renewLayer(req.hq!, req.params.id, s(req.body?.serial, 40))));

// ---------------------------------------------------------------------------
// Phase 6: demand (Demo Day, interviews, outcomes) for one programme
// ---------------------------------------------------------------------------

hqProgrammeRouter.get('/:id/demand', requireHq('hq.demand.read'), run((req) => demandOverview(req.hq!, req.params.id)));
hqProgrammeRouter.post('/:id/demand/demo-days', requireHq('hq.demand.manage'), run((req) => createDemoDay(req.hq!, req.params.id, req.body || {}), 201));
hqProgrammeRouter.post('/:id/demand/demo-days/:demoId/invite', requireHq('hq.demand.manage'), run((req) => inviteEmployer(req.hq!, req.params.id, req.params.demoId, s(req.body?.employer_id, 64), s(req.body?.status, 20) || 'invited')));
hqProgrammeRouter.post('/:id/demand/interviews', requireHq('hq.demand.manage'), run((req) => requestInterview(req.hq!, req.params.id, req.body || {}), 201));
hqProgrammeRouter.post('/:id/demand/interviews/:iid', requireHq('hq.demand.manage'), run((req) => staffInterviewMove(req.hq!, req.params.id, req.params.iid, s(req.body?.status, 20))));
hqProgrammeRouter.post('/:id/demand/outcomes', requireHq('hq.demand.manage'), run((req) => staffLogOutcome(req.hq!, req.params.id, req.body || {}), 201));
hqProgrammeRouter.post('/:id/demand/outcomes/publish', requireHq('hq.certs.sign'), run((req) => publishOutcomes(req.hq!, req.params.id, req.body?.on !== false)));

// ---------------------------------------------------------------------------
// Phase 7: student campaigns inside the college
// ---------------------------------------------------------------------------

hqProgrammeRouter.get('/:id/campaigns', requireHq('hq.campaign.send'), run((req) => listCampaigns(req.hq!, req.params.id)));
hqProgrammeRouter.post('/:id/campaigns', requireHq('hq.campaign.send'), run((req) => createCampaign(req.hq!, req.params.id, req.body || {}), 201));
hqProgrammeRouter.post('/:id/campaigns/:cid/send', requireHq('hq.campaign.send'), run((req) => sendCampaign(req.hq!, req.params.id, req.params.cid, s(req.body?.note, 1000))));
hqProgrammeRouter.post('/:id/campaigns/:cid/cancel', requireHq('hq.campaign.send'), run((req) => cancelCampaign(req.hq!, req.params.id, req.params.cid)));

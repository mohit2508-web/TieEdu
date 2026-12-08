import crypto from 'node:crypto';
import type { Db, Queryable } from '../db/db';
import { newId } from '../lib/crypto';
import { blueprintTotals } from '../content/rules';
import { computeEndsAt, type PaperRef } from '../runner/rules';
import { getPublishedVersion } from './assessments';
import { staffSeesOrg } from './access';
import { AGREEMENT_VERSION } from '../content/agreement';
import { ON_DEMAND_LEVELS } from './onDemand';
import { TIEEDU_ORG } from './content';
import { isEmail, normaliseEmail } from '../auth/rules';
import { parsePaper, submitTx, times, type AttemptRow, type SittingRow } from './attempts';
import { audit, bad, conflict, forbidden, notFound, requirePerm, str, type StaffCtx } from './context';

/**
 * Sittings: one scheduled exam of a published assessment version, with its
 * roster (TIEEDU_EXAM_PORTAL_PLAN.md §4.3, §6.2). E3 drives will create
 * these per round; E4 adds the full control room.
 */

async function canSeeOrg(q: Queryable, ctx: StaffCtx, orgId: string) {
  return staffSeesOrg(q, ctx, orgId);
}

async function loadSitting(q: Queryable, ctx: StaffCtx, id: string, lock = false): Promise<SittingRow> {
  const s = (await q.query<SittingRow>(`SELECT * FROM ex_sitting WHERE sitting_id = $1${lock ? ' FOR UPDATE' : ''}`, [id])).rows[0];
  if (!s) throw notFound('Sitting not found.');
  if (!(await canSeeOrg(q, ctx, s.org_id))) throw forbidden('Ask for access to this organisation first.');
  return s;
}

export async function listSittings(db: Db, ctx: StaffCtx) {
  requirePerm(ctx, 'ex.sitting.view');
  const rows = (
    await db.query<SittingRow & { org_name: string; candidates: string; started: string; submitted: string }>(
      `SELECT s.*, o.name AS org_name,
         (SELECT COUNT(*)::INT FROM ex_sitting_candidate c JOIN ex_sitting x ON x.sitting_id = c.sitting_id WHERE x.sitting_id = s.sitting_id OR x.template_id = s.sitting_id) AS candidates,
         (SELECT COUNT(*)::INT FROM ex_attempt a JOIN ex_sitting x ON x.sitting_id = a.sitting_id WHERE (x.sitting_id = s.sitting_id OR x.template_id = s.sitting_id) AND a.status <> 'lobby') AS started,
         (SELECT COUNT(*)::INT FROM ex_attempt a JOIN ex_sitting x ON x.sitting_id = a.sitting_id WHERE (x.sitting_id = s.sitting_id OR x.template_id = s.sitting_id) AND a.status = 'submitted') AS submitted
       FROM ex_sitting s JOIN ex_org o ON o.org_id = s.org_id WHERE s.template_id IS NULL ORDER BY s.opens_at DESC LIMIT 300`
    )
  ).rows;
  const out = [];
  for (const s of rows) if (await canSeeOrg(db, ctx, s.org_id)) out.push({ ...s, seed: undefined, join_code: s.join_code, candidates: Number(s.candidates), started: Number(s.started), submitted: Number(s.submitted) });
  return out;
}

export async function createSitting(db: Db, ctx: StaffCtx, input: Record<string, unknown>) {
  requirePerm(ctx, 'ex.sitting.manage');
  const assessmentId = str(input.assessmentId);
  const title = str(input.title, 160);
  const mode = input.mode === 'window' ? 'window' : 'scheduled';
  const level = input.level === 'L0' ? 'L0' : input.level === 'L2' ? 'L2' : input.level === 'L3' ? 'L3' : input.level === 'L4' ? 'L4' : 'L1';
  const centreId = level === 'L4' ? str(input.centreId) : '';
  const centreSeb = level === 'L4' && input.centreSeb === true;
  const seatSpacing = level === 'L4' && input.seatSpacing === true;
  // E8b: on demand = a template for tieedu.in skill tests and mocks; each launch gets a personal sitting.
  const onDemand = input.onDemand === true;
  if (onDemand && ctx.orgScope) throw bad('On-demand tests are for TiEEdu tests started from tieedu.in.');
  if (onDemand && !(ON_DEMAND_LEVELS as readonly string[]).includes(level)) throw bad('On-demand tests run at L0, L1 or L2 (Safe Exam Browser and test centres need a fixed exam time).');
  if (level === 'L4' && ctx.orgScope) throw bad('Exams at a TiEEdu test centre are booked through the TiEEdu team. Choose L0 to L3.');
  if (level === 'L4' && !centreId) throw bad('Choose the test centre for this exam.');
  const snapshotSeconds = Math.round(Number(input.snapshotSeconds ?? 20));
  const requireSideCam = level === 'L2' && input.requireSideCam === true;
  if (!Number.isInteger(snapshotSeconds) || snapshotSeconds < 10 || snapshotSeconds > 60) throw bad('Camera pictures are taken every 10 to 60 seconds.');
  const opensAt = new Date(String(input.opensAt ?? ''));
  const closesAt = new Date(String(input.closesAt ?? ''));
  const lobby = Math.round(Number(input.lobbyMinutes ?? 30));
  const strikeLimit = Math.round(Number(input.strikeLimit ?? 3));
  const lateEntry = input.lateEntryMinutes === undefined || input.lateEntryMinutes === null || input.lateEntryMinutes === '' ? null : Math.round(Number(input.lateEntryMinutes));
  if (lateEntry !== null && (mode !== 'scheduled' || onDemand)) throw bad('A late-entry cut-off is for scheduled exams.');
  if (lateEntry !== null && (!Number.isInteger(lateEntry) || lateEntry < 0 || lateEntry > 240)) throw bad('Late entry closes 0 to 240 minutes after the start.');
  const joinCode = onDemand ? null : str(input.joinCode, 12).toUpperCase() || null;
  if (title.length < 3) throw bad('Give the exam a title candidates will recognise.');
  if (Number.isNaN(opensAt.getTime()) || Number.isNaN(closesAt.getTime())) throw bad('Set the start and close times.');
  if (closesAt <= opensAt) throw bad('The close time must be after the start.');
  if (opensAt.getTime() < ctx.now.getTime() - 5 * 60_000) throw bad('The start time is in the past.');
  if (!Number.isInteger(lobby) || lobby < 5 || lobby > 120) throw bad('The lobby opens 5 to 120 minutes before the start.');
  if (!Number.isInteger(strikeLimit) || strikeLimit < 1 || strikeLimit > 10) throw bad('The strike limit must be 1 to 10.');
  if (joinCode && !/^[A-Z0-9]{4,12}$/.test(joinCode)) throw bad('An exam code is 4 to 12 letters or numbers.');
  return db.tx(async (q) => {
    const a = (await q.query<{ org_id: string; latest_version: number | null; title: string }>('SELECT org_id, latest_version, title FROM ex_assessment WHERE assessment_id = $1', [assessmentId])).rows[0];
    if (!a) throw notFound('Assessment not found.');
    if (!(await canSeeOrg(q, ctx, a.org_id))) throw forbidden('Ask for access to this organisation first.');
    if (onDemand && a.org_id !== TIEEDU_ORG) throw bad("On-demand tests use TiEEdu's own assessments.");
    if (ctx.orgScope) {
      // Same gate as drives: a verified organisation whose owner accepted the current agreement.
      const org = (await q.query<{ status: string }>('SELECT status FROM ex_org WHERE org_id = $1', [ctx.orgScope])).rows[0];
      if (org?.status !== 'verified') throw conflict('Your organisation must be verified by TiEEdu before it can run exams.');
      if (!(await q.query('SELECT 1 FROM ex_org_agreement WHERE org_id = $1 AND version = $2', [ctx.orgScope, AGREEMENT_VERSION])).rows.length) throw conflict('An owner must accept the platform agreement before exams can run.');
    }
    const version = input.version === undefined || input.version === null || input.version === '' ? a.latest_version : Math.round(Number(input.version));
    if (!version) throw bad('This assessment has not been published yet.');
    const v = await getPublishedVersion(q, assessmentId, version);
    if (!v) throw bad(`Version ${version} does not exist.`);
    const minutes = blueprintTotals(v.spec).minutes;
    const span = (closesAt.getTime() - opensAt.getTime()) / 60_000;
    if (span < minutes) throw bad(`The exam takes ${minutes} minutes, so it must stay open at least that long.`);
    if (joinCode && (await q.query('SELECT 1 FROM ex_sitting WHERE join_code = $1', [joinCode])).rows.length) throw conflict('That exam code is already used.');
    if (centreId && !(await q.query(`SELECT 1 FROM ex_centre WHERE centre_id = $1 AND status = 'active'`, [centreId])).rows.length) throw bad('That test centre does not exist or is archived.');
    const id = newId();
    const seed = crypto.randomBytes(4).readUInt32BE(0);
    await q.query(
      `INSERT INTO ex_sitting (sitting_id, org_id, assessment_id, version, title, mode, opens_at, closes_at, lobby_minutes, duration_minutes, level, strike_limit, join_code, seed, created_by, created_at, updated_at, snapshot_seconds, require_side_cam, centre_id, centre_seb, seat_spacing, on_demand, late_entry_minutes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$16,$17,$18,$19,$20,$21,$22,$23)`,
      [id, a.org_id, assessmentId, version, title, onDemand ? 'window' : mode, opensAt, closesAt, lobby, minutes, level, strikeLimit, joinCode, seed, ctx.staffId, ctx.now, snapshotSeconds, requireSideCam, centreId || null, centreSeb, seatSpacing, onDemand, lateEntry]
    );
    await audit(q, ctx, { action: 'sitting.created', target_type: 'sitting', target_id: id, detail: { assessment_id: assessmentId, version, mode: onDemand ? 'on_demand' : mode, level, require_side_cam: requireSideCam, centre_id: centreId || null, centre_seb: centreSeb, opens_at: opensAt.toISOString(), closes_at: closesAt.toISOString(), join_code: joinCode } });
    return { sittingId: id };
  });
}

/**
 * Adds candidates by Exam ID or email. Unknown ones are reported, not created.
 * With `inviteUnknown`, unknown EMAILS are kept as invites: the seat is given
 * when someone signs up with that email (E8a: a college pastes its class list).
 */
export async function addCandidates(db: Db, ctx: StaffCtx, sittingId: string, input: { identifiers?: unknown; inviteUnknown?: unknown }) {
  requirePerm(ctx, 'ex.sitting.manage');
  const ids = (Array.isArray(input.identifiers) ? input.identifiers : String(input.identifiers ?? '').split(/[\s,;]+/))
    .map((x) => String(x).trim())
    .filter(Boolean)
    .slice(0, 5000);
  if (!ids.length) throw bad('Paste Exam IDs or emails.');
  return db.tx(async (q) => {
    const s = await loadSitting(q, ctx, sittingId, true);
    if (s.status !== 'scheduled') throw conflict('This sitting is cancelled.');
    if ((s as SittingRow & { on_demand?: boolean }).on_demand) throw conflict('Students start an on-demand test from tieedu.in; there is no roster to add to.');
    const rows = (
      await q.query<{ candidate_id: string; exam_id: string; email: string }>(`SELECT candidate_id, exam_id, email FROM ex_candidate WHERE status = 'active' AND (exam_id = ANY($1) OR email = ANY($2))`, [
        ids.map((x) => x.toUpperCase()),
        ids.map((x) => x.toLowerCase()),
      ])
    ).rows;
    const found = new Set(rows.flatMap((r) => [r.exam_id, r.email]));
    const notFoundIds = ids.filter((x) => !found.has(x.toUpperCase()) && !found.has(x.toLowerCase()));
    let added = 0;
    for (const r of rows) {
      const res = await q.query(`INSERT INTO ex_sitting_candidate (sitting_id, candidate_id, added_by, created_at) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING candidate_id`, [sittingId, r.candidate_id, ctx.staffId, ctx.now]);
      added += res.rows.length;
    }
    let invited: string[] = [];
    let unknown = notFoundIds;
    if (input.inviteUnknown === true) {
      const emails = [...new Set(notFoundIds.map((x) => normaliseEmail(x)).filter((x) => isEmail(x)))];
      for (const e of emails) {
        await q.query('INSERT INTO ex_sitting_invite (sitting_id, email, added_by, created_at) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [sittingId, e, ctx.staffId, ctx.now]);
      }
      invited = emails;
      unknown = notFoundIds.filter((x) => !emails.includes(normaliseEmail(x)));
    }
    await audit(q, ctx, { action: 'sitting.candidates_added', target_type: 'sitting', target_id: sittingId, detail: { added, not_found: unknown.length, invited: invited.length } });
    return { added, notFound: unknown, invited };
  });
}

export async function removeCandidate(db: Db, ctx: StaffCtx, sittingId: string, candidateId: string) {
  requirePerm(ctx, 'ex.sitting.manage');
  return db.tx(async (q) => {
    await loadSitting(q, ctx, sittingId);
    if ((await q.query('SELECT 1 FROM ex_attempt WHERE sitting_id = $1 AND candidate_id = $2', [sittingId, candidateId])).rows.length) throw conflict('This candidate has already opened the exam and cannot be removed.');
    await q.query('DELETE FROM ex_sitting_candidate WHERE sitting_id = $1 AND candidate_id = $2', [sittingId, candidateId]);
    await audit(q, ctx, { action: 'sitting.candidate_removed', target_type: 'sitting', target_id: sittingId, detail: { candidate_id: candidateId } });
    return { ok: true };
  });
}

export async function getSitting(db: Db, ctx: StaffCtx, sittingId: string) {
  requirePerm(ctx, 'ex.sitting.view');
  const s = await loadSitting(db, ctx, sittingId);
  const roster = (
    await db.query<{
      candidate_id: string; exam_id: string; name: string; email: string; attempt_id: string | null; status: string | null; started_at: Date | null; ends_at: Date | null;
      submitted_at: Date | null; submit_reason: string | null; strikes: number | null; score: string | null; max_score: string | null; score_status: string | null; answered: string; paper: PaperRef | string | null; extra_minutes: number | null; flags: string;
    }>(
      `SELECT c.candidate_id, c.exam_id, c.name, c.email, a.attempt_id, a.status, a.started_at, a.ends_at, a.submitted_at, a.submit_reason, a.strikes, a.score, a.max_score, a.score_status, a.paper, a.extra_minutes,
         (SELECT COUNT(*)::INT FROM ex_answer x WHERE x.attempt_id = a.attempt_id AND x.response IS NOT NULL AND x.response::TEXT NOT IN ('null','""','[]')) AS answered,
         (SELECT COUNT(*)::INT FROM ex_attempt_event e WHERE e.attempt_id = a.attempt_id AND e.type NOT IN ('online','resume')) AS flags
       FROM ex_sitting_candidate sc JOIN ex_candidate c ON c.candidate_id = sc.candidate_id
       LEFT JOIN ex_attempt a ON a.sitting_id = sc.sitting_id AND a.candidate_id = sc.candidate_id
       WHERE sc.sitting_id = $1 ORDER BY c.name`,
      [sittingId]
    )
  ).rows;
  const t = times(s);
  const personal = (s as SittingRow & { on_demand?: boolean }).on_demand
    ? (await db.query<{ sitting_id: string; created_at: Date; name: string; exam_id: string; status: string | null; score: string | null; max_score: string | null; submitted_at: Date | null }>(
        `SELECT x.sitting_id, x.created_at, c.name, c.exam_id, a.status, a.score, a.max_score, a.submitted_at
         FROM ex_sitting x JOIN ex_sitting_candidate sc ON sc.sitting_id = x.sitting_id JOIN ex_candidate c ON c.candidate_id = sc.candidate_id
         LEFT JOIN ex_attempt a ON a.sitting_id = x.sitting_id AND a.candidate_id = sc.candidate_id
         WHERE x.template_id = $1 ORDER BY x.created_at DESC LIMIT 100`, [sittingId]
      )).rows.map((r) => ({ sittingId: r.sitting_id, createdAt: r.created_at, name: r.name, examId: r.exam_id, status: r.status ?? 'not_started', score: r.score === null ? null : Number(r.score), maxScore: r.max_score === null ? null : Number(r.max_score), submittedAt: r.submitted_at }))
    : null;
  const invites = (await db.query<{ email: string; created_at: Date }>('SELECT email, created_at FROM ex_sitting_invite WHERE sitting_id = $1 AND claimed_at IS NULL ORDER BY email', [sittingId])).rows;
  return {
    sitting: { ...s, seed: undefined, opens_at: t.opens_at, closes_at: t.closes_at },
    serverNow: ctx.now,
    invites: invites.map((i) => ({ email: i.email, invitedAt: i.created_at })),
    personal,
    roster: roster.map((r) => ({
      candidateId: r.candidate_id,
      examId: r.exam_id,
      name: r.name,
      email: r.email,
      attemptId: r.attempt_id,
      status: r.status || 'not_started',
      startedAt: r.started_at,
      endsAt: r.ends_at,
      submittedAt: r.submitted_at,
      submitReason: r.submit_reason,
      strikes: Number(r.strikes ?? 0),
      flags: Number(r.flags ?? 0),
      answered: Number(r.answered ?? 0),
      total: r.paper ? parsePaper(r.paper).sections.reduce((n, x) => n + x.items.length, 0) : null,
      score: r.score === null ? null : Number(r.score),
      maxScore: r.max_score === null ? null : Number(r.max_score),
      scoreStatus: r.score_status,
      extraMinutes: Number(r.extra_minutes ?? 0),
    })),
  };
}

async function loadAttemptForStaff(q: Queryable, ctx: StaffCtx, attemptId: string) {
  const a = (await q.query<AttemptRow>('SELECT * FROM ex_attempt WHERE attempt_id = $1 FOR UPDATE', [attemptId])).rows[0];
  if (!a) throw notFound('Attempt not found.');
  const s = await loadSitting(q, ctx, a.sitting_id);
  return { a, s };
}

/** Extra time for a verified problem (power cut, crash). Always with a reason, always audited. */
/**
 * E9b: a problem on our side (an outage, a slow server, a lab network cut):
 * every candidate still writing gets the same extra minutes, with a message
 * in their exam. Recorded once for the sitting (plan §9.4).
 */
export async function extendAll(db: Db, ctx: StaffCtx, sittingId: string, input: { minutes?: unknown; reason?: unknown }) {
  requirePerm(ctx, 'ex.sitting.manage');
  const minutes = Math.round(Number(input.minutes));
  const reason = str(input.reason, 500);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 60) throw bad('Give 1 to 60 extra minutes.');
  if (reason.length < 10) throw bad('Write what went wrong (it is recorded and shown in the incident log).');
  return db.tx(async (q) => {
    const s = await loadSitting(q, ctx, sittingId, true);
    const rows = (
      await q.query<{ attempt_id: string }>(
        `UPDATE ex_attempt SET extra_minutes = extra_minutes + $2, ends_at = ends_at + ($2::INT * INTERVAL '1 minute'), updated_at = $3,
           section_started_at = CASE WHEN section_started_at IS NULL THEN NULL ELSE section_started_at + ($2::INT * INTERVAL '1 minute') END
         WHERE sitting_id = $1 AND status = 'in_progress' RETURNING attempt_id`,
        [s.sitting_id, minutes, ctx.now]
      )
    ).rows;
    for (const r of rows) {
      await q.query(`INSERT INTO ex_proctor_message (message_id, sitting_id, attempt_id, direction, kind, body, staff_id, created_at) VALUES ($1,$2,$3,'to_candidate','message',$4,$5,$6)`, [
        newId(), s.sitting_id, r.attempt_id, `We had a problem on our side. You have been given ${minutes} extra minute(s). Your answers are safe.`, ctx.staffId, ctx.now,
      ]);
    }
    await audit(q, ctx, { action: 'sitting.extended_all', target_type: 'sitting', target_id: s.sitting_id, detail: { minutes, reason, attempts: rows.length } });
    return { extended: rows.length, minutes };
  });
}

export async function extendTime(db: Db, ctx: StaffCtx, attemptId: string, input: { minutes?: unknown; reason?: unknown }) {
  requirePerm(ctx, 'ex.sitting.manage');
  const minutes = Math.round(Number(input.minutes));
  const reason = str(input.reason, 500);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 60) throw bad('Give 1 to 60 extra minutes.');
  if (reason.length < 10) throw bad('Write why the extra time is given (it is recorded).');
  return db.tx(async (q) => {
    const { a, s } = await loadAttemptForStaff(q, ctx, attemptId);
    if (a.status !== 'in_progress' && a.status !== 'lobby') throw conflict('Only an exam that has not been submitted can get extra time.');
    const extra = Number(a.extra_minutes) + minutes;
    // Running: the end moves by exactly the extra minutes (it may already include paused time, or a timed section moved on early).
    const endsAt = a.started_at && a.ends_at ? new Date(new Date(a.ends_at).getTime() + minutes * 60_000) : a.started_at ? computeEndsAt(times(s), new Date(a.started_at), extra) : null;
    // E8d: with timed sections the extra time goes to the current section (its start moves later).
    await q.query(
      `UPDATE ex_attempt SET extra_minutes = $1, ends_at = COALESCE($2, ends_at), updated_at = $3,
         section_started_at = CASE WHEN section_started_at IS NULL THEN NULL ELSE section_started_at + ($5::INT * INTERVAL '1 minute') END
       WHERE attempt_id = $4`,
      [extra, endsAt, ctx.now, attemptId, minutes]
    );
    await audit(q, ctx, { action: 'attempt.time_extended', target_type: 'attempt', target_id: attemptId, detail: { minutes, total_extra: extra, reason, ends_at: endsAt?.toISOString() } });
    return { extraMinutes: extra, endsAt };
  });
}

export async function forceSubmit(db: Db, ctx: StaffCtx, attemptId: string, input: { reason?: unknown }, onSubmitted: (id: string) => Promise<void>) {
  requirePerm(ctx, 'ex.sitting.manage');
  const reason = str(input.reason, 500);
  if (reason.length < 10) throw bad('Write why this exam is being submitted for the candidate.');
  await db.tx(async (q) => {
    const { a } = await loadAttemptForStaff(q, ctx, attemptId);
    if (a.status !== 'in_progress') throw conflict('Only an exam in progress can be submitted.');
    await submitTx(q, a, 'staff', ctx.now, ctx.ip);
    await audit(q, ctx, { action: 'attempt.force_submitted', target_type: 'attempt', target_id: attemptId, detail: { reason } });
  });
  await onSubmitted(attemptId);
  return { ok: true };
}

/** Re-queues grading runs that failed (e.g. the code runner was down). */
export async function regrade(db: Db, ctx: StaffCtx, sittingId: string) {
  requirePerm(ctx, 'ex.sitting.manage');
  await loadSitting(db, ctx, sittingId);
  const r = await db.query(
    `UPDATE ex_code_run SET status = 'queued', result = NULL, started_at = NULL, finished_at = NULL
     WHERE purpose = 'grade' AND status = 'error' AND attempt_id IN (SELECT attempt_id FROM ex_attempt WHERE sitting_id = $1) RETURNING run_id`,
    [sittingId]
  );
  await db.tx((q) => audit(q, ctx, { action: 'sitting.regrade', target_type: 'sitting', target_id: sittingId, detail: { runs: r.rows.length } }));
  return { requeued: r.rows.length };
}

export async function cancelSitting(db: Db, ctx: StaffCtx, sittingId: string, input: { reason?: unknown }) {
  requirePerm(ctx, 'ex.sitting.manage');
  const reason = str(input.reason, 500);
  if (reason.length < 10) throw bad('Write why the exam is cancelled.');
  return db.tx(async (q) => {
    const s = await loadSitting(q, ctx, sittingId, true);
    if ((await q.query(`SELECT 1 FROM ex_attempt WHERE sitting_id = $1 AND status <> 'lobby' LIMIT 1`, [sittingId])).rows.length) throw conflict('Candidates have already started. Submit their attempts instead of cancelling.');
    if (s.status === 'cancelled') throw conflict('Already cancelled.');
    await q.query(`UPDATE ex_sitting SET status = 'cancelled', updated_at = $1 WHERE sitting_id = $2`, [ctx.now, sittingId]);
    await audit(q, ctx, { action: 'sitting.cancelled', target_type: 'sitting', target_id: sittingId, detail: { reason } });
    return { status: 'cancelled' };
  });
}

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  // Formula-injection guard for Excel: a leading = + - @ becomes text.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function resultsCsv(db: Db, ctx: StaffCtx, sittingId: string) {
  const { sitting, roster } = await getSitting(db, ctx, sittingId);
  const head = ['exam_id', 'name', 'email', 'status', 'submitted_at', 'submit_reason', 'answered', 'questions', 'score', 'max_score', 'score_status', 'strikes', 'flags', 'extra_minutes'];
  const lines = [head.join(',')];
  for (const r of roster) {
    lines.push([r.examId, r.name, r.email, r.status, r.submittedAt ? new Date(r.submittedAt).toISOString() : '', r.submitReason, r.answered, r.total, r.score, r.maxScore, r.scoreStatus, r.strikes, r.flags, r.extraMinutes].map(csvCell).join(','));
  }
  await db.tx((q) => audit(q, ctx, { action: 'sitting.results_exported', target_type: 'sitting', target_id: sittingId, detail: { rows: roster.length } }));
  return { filename: `${sitting.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-results.csv`, csv: lines.join('\n') };
}

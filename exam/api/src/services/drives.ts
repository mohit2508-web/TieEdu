import crypto from 'node:crypto';
import type { Db, Queryable } from '../db/db';
import { appendAudit } from '../audit/ledger';
import { newId, randomToken, sha256 } from '../lib/crypto';
import { isEmail, normaliseEmail, slugify, checkerProblem } from '../auth/rules';
import { blueprintTotals } from '../content/rules';
import { AGREEMENT_VERSION } from '../content/agreement';
import { getPublishedVersion } from './assessments';
import { requireOrgPerm } from './orgWorkspace';
import type { OrgCtx } from './orgAuth';
import { HOUR, audit as staffAudit, bad, closeTasksFor, conflict, forbidden, notFound, openTask, requirePerm, str, type StaffCtx } from './context';
import { SLOT_BUFFER_MINUTES, csvList, launchProblems, needsApproval, slotProblem } from '../drives/rules';

/**
 * Hiring drives, organisation side (TIEEDU_EXAM_PORTAL_PLAN.md §4.3):
 * the drive, its rounds, the slots of each assessment round (each slot is
 * an E2 sitting), launching (with Ops approval above 500 candidates),
 * registrations and invite links. Plus the exam team's approval.
 */

export interface DriveRow {
  drive_id: string; org_id: string; slug: string; title: string; role_title: string; description: string; location: string; ctc_text: string;
  batch_years: number[] | string; degrees: string[] | string; branches: string[] | string; colleges: string[] | string;
  min_cgpa: string | null; max_backlogs: number | null; registration_opens_at: Date; registration_closes_at: Date;
  visibility: 'public' | 'invite_only'; capacity: number | null; status: string; status_reason: string | null; submitted_by: string | null; created_at: Date; updated_at: Date;
}

const j = <T>(v: T | string): T => (typeof v === 'string' ? JSON.parse(v) : v);
export const driveView = (d: DriveRow) => ({
  ...d,
  batch_years: j<number[]>(d.batch_years),
  degrees: j<string[]>(d.degrees),
  branches: j<string[]>(d.branches),
  colleges: j<string[]>(d.colleges),
  min_cgpa: d.min_cgpa === null ? null : Number(d.min_cgpa),
  registration_opens_at: new Date(d.registration_opens_at),
  registration_closes_at: new Date(d.registration_closes_at),
});

const orgAudit = (q: Queryable, ctx: OrgCtx, action: string, driveId: string, detail: Record<string, unknown> = {}) =>
  appendAudit(q, { actor_type: 'org_member', actor_id: ctx.memberId, action, target_type: 'drive', target_id: driveId, detail, ip: ctx.ip }, ctx.now);

async function loadOwnDrive(q: Queryable, ctx: OrgCtx, driveId: string, lock = false) {
  const d = (await q.query<DriveRow>(`SELECT * FROM ex_drive WHERE drive_id = $1${lock ? ' FOR UPDATE' : ''}`, [driveId])).rows[0];
  if (!d || d.org_id !== ctx.orgId) throw notFound('Drive not found.');
  return driveView(d);
}

function cleanDrive(raw: Record<string, unknown>) {
  const opens = new Date(String(raw.registration_opens_at ?? ''));
  const closes = new Date(String(raw.registration_closes_at ?? ''));
  if (Number.isNaN(opens.getTime()) || Number.isNaN(closes.getTime())) throw bad('Set when registration opens and closes.');
  const num = (v: unknown) => (v === '' || v === null || v === undefined ? null : Number(v));
  const minCgpa = num(raw.min_cgpa);
  const maxBack = num(raw.max_backlogs);
  const capacity = num(raw.capacity);
  if (minCgpa !== null && (!Number.isFinite(minCgpa) || minCgpa < 0 || minCgpa > 10)) throw bad('Minimum CGPA must be between 0 and 10.');
  if (maxBack !== null && (!Number.isInteger(maxBack) || maxBack < 0 || maxBack > 20)) throw bad('Maximum backlogs must be a whole number.');
  if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 200_000)) throw bad('The candidate limit must be a whole number.');
  const batches = csvList(raw.batch_years, 6, 4).map(Number).filter((n) => Number.isInteger(n) && n >= 2000 && n <= 2040);
  const description = typeof raw.description === 'string' ? raw.description.trim().slice(0, 8000) : '';
  if (/registration fee|pay (a|the)?\s*fee|guaranteed (job|placement|offer)|100% (placement|job)/i.test(description)) {
    throw bad('Hiring on TiEEdu Exam is free for candidates and no outcome can be guaranteed; remove fee or guarantee wording.');
  }
  return {
    title: str(raw.title, 160),
    role_title: str(raw.role_title, 120),
    description,
    location: str(raw.location, 160),
    ctc_text: str(raw.ctc_text, 80),
    batch_years: batches,
    degrees: csvList(raw.degrees, 15, 40),
    branches: csvList(raw.branches, 30, 60),
    colleges: csvList(raw.colleges, 200, 160),
    min_cgpa: minCgpa,
    max_backlogs: maxBack,
    registration_opens_at: opens,
    registration_closes_at: closes,
    visibility: raw.visibility === 'invite_only' ? 'invite_only' : 'public',
    capacity,
  };
}

async function requireReadyOrg(q: Queryable, ctx: OrgCtx) {
  if (ctx.orgStatus !== 'verified') throw conflict('Your organisation must be verified before it can run drives.');
  if (!(await q.query('SELECT 1 FROM ex_org_agreement WHERE org_id = $1 AND version = $2', [ctx.orgId, AGREEMENT_VERSION])).rows.length) throw conflict('An owner must accept the platform agreement before drives can run.');
}

// ---------------------------------------------------------------------------
// Drives
// ---------------------------------------------------------------------------

export async function listDrives(db: Db, ctx: OrgCtx) {
  requireOrgPerm(ctx, 'org.drive.view');
  const rows = (await db.query<DriveRow & { registered: string }>(
    `SELECT d.*, (SELECT COUNT(*)::INT FROM ex_drive_registration r WHERE r.drive_id = d.drive_id AND r.status = 'registered') AS registered FROM ex_drive d WHERE d.org_id = $1 ORDER BY d.created_at DESC`,
    [ctx.orgId]
  )).rows;
  return rows.map((d) => ({ ...driveView(d), registered: Number(d.registered) }));
}

export async function createDrive(db: Db, ctx: OrgCtx, raw: Record<string, unknown>) {
  requireOrgPerm(ctx, 'org.drive.manage');
  const d = cleanDrive(raw);
  if (d.title.length < 5) throw bad('Give the drive a title, e.g. "Graduate engineer hiring 2027".');
  return db.tx(async (q) => {
    await requireReadyOrg(q, ctx);
    const base = slugify(`${ctx.orgName} ${d.title}`).slice(0, 70) || 'drive';
    let slug = base;
    for (let i = 2; (await q.query('SELECT 1 FROM ex_drive WHERE slug = $1', [slug])).rows.length; i++) slug = `${base}-${i}`;
    const id = newId();
    await q.query(
      `INSERT INTO ex_drive (drive_id, org_id, slug, title, role_title, description, location, ctc_text, batch_years, degrees, branches, colleges, min_cgpa, max_backlogs, registration_opens_at, registration_closes_at, visibility, capacity, created_by, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$20)`,
      [id, ctx.orgId, slug, d.title, d.role_title, d.description, d.location, d.ctc_text, JSON.stringify(d.batch_years), JSON.stringify(d.degrees), JSON.stringify(d.branches), JSON.stringify(d.colleges), d.min_cgpa, d.max_backlogs, d.registration_opens_at, d.registration_closes_at, d.visibility, d.capacity, ctx.memberId, ctx.now]
    );
    await orgAudit(q, ctx, 'drive.created', id, { title: d.title, slug });
    return { driveId: id, slug };
  });
}

/** While a draft, everything can change; once open, only the text (description, location, pay) and the close date. */
export async function updateDrive(db: Db, ctx: OrgCtx, driveId: string, raw: Record<string, unknown>) {
  requireOrgPerm(ctx, 'org.drive.manage');
  return db.tx(async (q) => {
    const cur = await loadOwnDrive(q, ctx, driveId, true);
    if (cur.status === 'cancelled' || cur.status === 'closed') throw conflict('This drive is finished.');
    if (cur.status === 'pending_approval') throw conflict('The drive is waiting for approval. Withdraw it to make changes.');
    const d = cleanDrive({ ...cur, ...raw });
    if (cur.status === 'open') {
      const locked: (keyof typeof d)[] = ['batch_years', 'degrees', 'branches', 'colleges', 'min_cgpa', 'max_backlogs', 'visibility', 'registration_opens_at'];
      for (const k of locked) {
        if (JSON.stringify(d[k]) !== JSON.stringify(cur[k as keyof typeof cur])) throw conflict('Eligibility, visibility and the opening date cannot change after the drive opens; that would be unfair to people who already registered.');
      }
      if (d.capacity !== null && (cur.capacity === null || d.capacity > cur.capacity) && needsApproval(d.capacity)) throw conflict('Raising the limit above 500 needs a new approval. Ask the TiEEdu Exam team.');
    }
    await q.query(
      `UPDATE ex_drive SET title=$1, role_title=$2, description=$3, location=$4, ctc_text=$5, batch_years=$6, degrees=$7, branches=$8, colleges=$9, min_cgpa=$10, max_backlogs=$11, registration_opens_at=$12, registration_closes_at=$13, visibility=$14, capacity=$15, updated_at=$16 WHERE drive_id=$17`,
      [d.title, d.role_title, d.description, d.location, d.ctc_text, JSON.stringify(d.batch_years), JSON.stringify(d.degrees), JSON.stringify(d.branches), JSON.stringify(d.colleges), d.min_cgpa, d.max_backlogs, d.registration_opens_at, d.registration_closes_at, d.visibility, d.capacity, ctx.now, driveId]
    );
    await orgAudit(q, ctx, 'drive.updated', driveId, { status: cur.status });
    return { ok: true };
  });
}

async function roundsWithSlots(q: Queryable, driveId: string) {
  const rounds = (await q.query<{ round_id: string; seq: number; title: string; kind: string; assessment_id: string | null; version: number | null; level: string | null; assessment_title: string | null }>(
    `SELECT r.*, a.title AS assessment_title FROM ex_drive_round r LEFT JOIN ex_assessment a ON a.assessment_id = r.assessment_id WHERE r.drive_id = $1 ORDER BY r.seq`, [driveId]
  )).rows;
  const slots = (await q.query<{ slot_id: string; round_id: string; sitting_id: string; starts_at: Date; capacity: number; booked: string; closes_at: Date; duration_minutes: number }>(
    `SELECT s.*, t.closes_at, t.duration_minutes, (SELECT COUNT(*)::INT FROM ex_round_candidate rc WHERE rc.slot_id = s.slot_id AND rc.status IN ('booked','shortlisted','rejected')) AS booked
     FROM ex_drive_slot s JOIN ex_sitting t ON t.sitting_id = s.sitting_id WHERE s.round_id IN (SELECT round_id FROM ex_drive_round WHERE drive_id = $1) ORDER BY s.starts_at`, [driveId]
  )).rows;
  return rounds.map((r) => ({ ...r, slots: slots.filter((s) => s.round_id === r.round_id).map((s) => ({ ...s, booked: Number(s.booked) })) }));
}

export async function getDrive(db: Db, ctx: OrgCtx, driveId: string) {
  requireOrgPerm(ctx, 'org.drive.view');
  const d = await loadOwnDrive(db, ctx, driveId);
  const counts = (await db.query<{ registered: string; invites: string; invites_used: string }>(
    `SELECT (SELECT COUNT(*)::INT FROM ex_drive_registration WHERE drive_id = $1 AND status = 'registered') AS registered,
            (SELECT COUNT(*)::INT FROM ex_drive_invite WHERE drive_id = $1) AS invites,
            (SELECT COUNT(*)::INT FROM ex_drive_invite WHERE drive_id = $1 AND used_at IS NOT NULL) AS invites_used`, [driveId]
  )).rows[0];
  const rounds = await roundsWithSlots(db, driveId);
  return {
    drive: d,
    rounds,
    counts: { registered: Number(counts.registered), invites: Number(counts.invites), invitesUsed: Number(counts.invites_used) },
    launchProblems: d.status === 'draft' ? launchProblems(d, rounds.map((r) => ({ kind: r.kind, assessment_id: r.assessment_id, slots: r.slots.length })), ctx.now) : [],
    needsApproval: needsApproval(d.capacity),
  };
}

/** Published assessments this organisation may use in rounds (titles only, never questions). */
export async function usableAssessments(db: Db, ctx: OrgCtx) {
  requireOrgPerm(ctx, 'org.drive.view');
  const rows = (await db.query<{ assessment_id: string; title: string; latest_version: number }>(`SELECT assessment_id, title, latest_version FROM ex_assessment WHERE org_id = $1 AND latest_version IS NOT NULL AND status <> 'archived' ORDER BY title`, [ctx.orgId])).rows;
  const out = [];
  for (const a of rows) {
    const v = await getPublishedVersion(db, a.assessment_id, a.latest_version);
    if (v) out.push({ assessmentId: a.assessment_id, title: a.title, version: a.latest_version, minutes: blueprintTotals(v.spec).minutes, questions: blueprintTotals(v.spec).items, sections: v.spec.sections.map((s) => s.title) });
  }
  return out;
}

export async function addRound(db: Db, ctx: OrgCtx, driveId: string, raw: { title?: unknown; kind?: unknown; assessmentId?: unknown; level?: unknown; requireSideCam?: unknown }) {
  requireOrgPerm(ctx, 'org.drive.manage');
  const kind = raw.kind === 'interview' ? 'interview' : 'assessment';
  const title = str(raw.title, 100) || (kind === 'interview' ? 'Interview' : 'Online assessment');
  return db.tx(async (q) => {
    const d = await loadOwnDrive(q, ctx, driveId, true);
    if (d.status !== 'draft') throw conflict('Rounds can only be changed while the drive is a draft.');
    let assessmentId: string | null = null;
    let version: number | null = null;
    if (kind === 'assessment') {
      const a = (await q.query<{ org_id: string; latest_version: number | null }>('SELECT org_id, latest_version FROM ex_assessment WHERE assessment_id = $1', [str(raw.assessmentId)])).rows[0];
      if (!a || a.org_id !== ctx.orgId) throw bad('Choose one of your published assessments.');
      if (!a.latest_version) throw bad('That assessment has not been published yet.');
      assessmentId = str(raw.assessmentId);
      version = a.latest_version;
    }
    const seq = Number((await q.query<{ n: string }>('SELECT COALESCE(MAX(seq), 0)::INT + 1 AS n FROM ex_drive_round WHERE drive_id = $1', [driveId])).rows[0].n);
    if (seq > 8) throw bad('A drive can have at most 8 rounds.');
    const id = newId();
    const level = kind === 'assessment' ? (raw.level === 'L0' ? 'L0' : raw.level === 'L2' ? 'L2' : raw.level === 'L3' ? 'L3' : 'L1') : null;
    await q.query('INSERT INTO ex_drive_round (round_id, drive_id, seq, title, kind, assessment_id, version, level, require_side_cam, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [id, driveId, seq, title, kind, assessmentId, version, level, level === 'L2' && raw.requireSideCam === true, ctx.now]);
    await orgAudit(q, ctx, 'drive.round_added', driveId, { round_id: id, seq, kind, assessment_id: assessmentId, version });
    return { roundId: id };
  });
}

export async function removeRound(db: Db, ctx: OrgCtx, driveId: string, roundId: string) {
  requireOrgPerm(ctx, 'org.drive.manage');
  return db.tx(async (q) => {
    const d = await loadOwnDrive(q, ctx, driveId, true);
    if (d.status !== 'draft') throw conflict('Rounds can only be changed while the drive is a draft.');
    const last = (await q.query<{ round_id: string }>('SELECT round_id FROM ex_drive_round WHERE drive_id = $1 ORDER BY seq DESC LIMIT 1', [driveId])).rows[0];
    if (!last || last.round_id !== roundId) throw bad('Remove rounds from the last one backwards.');
    for (const s of (await q.query<{ sitting_id: string }>('SELECT sitting_id FROM ex_drive_slot WHERE round_id = $1', [roundId])).rows) {
      await q.query(`UPDATE ex_sitting SET status = 'cancelled', updated_at = $1 WHERE sitting_id = $2`, [ctx.now, s.sitting_id]);
    }
    await q.query('DELETE FROM ex_drive_slot WHERE round_id = $1', [roundId]);
    await q.query('DELETE FROM ex_drive_round WHERE round_id = $1', [roundId]);
    await orgAudit(q, ctx, 'drive.round_removed', driveId, { round_id: roundId });
    return { ok: true };
  });
}

/** A slot = a sitting of the round's assessment version, with a seat limit. */
export async function addSlot(db: Db, ctx: OrgCtx, driveId: string, roundId: string, raw: { startsAt?: unknown; capacity?: unknown }) {
  requireOrgPerm(ctx, 'org.drive.manage');
  const startsAt = new Date(String(raw.startsAt ?? ''));
  const capacity = Math.round(Number(raw.capacity));
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 5000) throw bad('Seats per slot must be 1 to 5,000.');
  return db.tx(async (q) => {
    const d = await loadOwnDrive(q, ctx, driveId, true);
    if (d.status === 'closed' || d.status === 'cancelled') throw conflict('This drive is finished.');
    const r = (await q.query<{ drive_id: string; kind: string; assessment_id: string; version: number; level: 'L0' | 'L1' | 'L2' | 'L3'; require_side_cam: boolean; title: string; seq: number }>('SELECT * FROM ex_drive_round WHERE round_id = $1', [roundId])).rows[0];
    if (!r || r.drive_id !== driveId) throw notFound('Round not found.');
    if (r.kind !== 'assessment') throw bad('Interview rounds have no exam slots.');
    const why = slotProblem(startsAt, ctx.now, d.registration_closes_at);
    if (why) throw bad(why);
    const v = await getPublishedVersion(q, r.assessment_id, r.version);
    if (!v) throw bad('The round’s assessment version is missing.');
    const minutes = blueprintTotals(v.spec).minutes;
    const sittingId = newId();
    await q.query(
      `INSERT INTO ex_sitting (sitting_id, org_id, assessment_id, version, title, mode, opens_at, closes_at, lobby_minutes, duration_minutes, level, strike_limit, seed, created_by, created_at, updated_at, require_side_cam)
       VALUES ($1,$2,$3,$4,$5,'scheduled',$6,$7,30,$8,$9,3,$10,$11,$12,$12,$13)`,
      [sittingId, ctx.orgId, r.assessment_id, r.version, `${d.title} · ${r.title}`, startsAt, new Date(startsAt.getTime() + (minutes + SLOT_BUFFER_MINUTES) * 60_000), minutes, r.level, crypto.randomBytes(4).readUInt32BE(0), `org:${ctx.memberId}`, ctx.now, !!r.require_side_cam]
    );
    const slotId = newId();
    await q.query('INSERT INTO ex_drive_slot (slot_id, round_id, sitting_id, starts_at, capacity, created_at) VALUES ($1,$2,$3,$4,$5,$6)', [slotId, roundId, sittingId, startsAt, capacity, ctx.now]);
    await orgAudit(q, ctx, 'drive.slot_added', driveId, { round_id: roundId, slot_id: slotId, starts_at: startsAt.toISOString(), capacity });
    return { slotId, sittingId };
  });
}

export async function removeSlot(db: Db, ctx: OrgCtx, driveId: string, slotId: string) {
  requireOrgPerm(ctx, 'org.drive.manage');
  return db.tx(async (q) => {
    await loadOwnDrive(q, ctx, driveId, true);
    const s = (await q.query<{ sitting_id: string; round_id: string }>('SELECT s.sitting_id, s.round_id FROM ex_drive_slot s JOIN ex_drive_round r ON r.round_id = s.round_id WHERE s.slot_id = $1 AND r.drive_id = $2', [slotId, driveId])).rows[0];
    if (!s) throw notFound('Slot not found.');
    if ((await q.query(`SELECT 1 FROM ex_round_candidate WHERE slot_id = $1`, [slotId])).rows.length) throw conflict('Candidates have booked this slot. Add another slot and ask them to move, or contact the TiEEdu Exam team.');
    await q.query(`UPDATE ex_sitting SET status = 'cancelled', updated_at = $1 WHERE sitting_id = $2`, [ctx.now, s.sitting_id]);
    await q.query('DELETE FROM ex_drive_slot WHERE slot_id = $1', [slotId]);
    await orgAudit(q, ctx, 'drive.slot_removed', driveId, { slot_id: slotId });
    return { ok: true };
  });
}

/** Draft → open (or → waiting for the Ops Manager above 500 candidates). */
export async function launchDrive(db: Db, ctx: OrgCtx, driveId: string) {
  requireOrgPerm(ctx, 'org.drive.manage');
  return db.tx(async (q) => {
    await requireReadyOrg(q, ctx);
    const d = await loadOwnDrive(q, ctx, driveId, true);
    if (d.status !== 'draft') throw conflict('Only a draft can be launched.');
    const rounds = await roundsWithSlots(q, driveId);
    const problems = launchProblems(d, rounds.map((r) => ({ kind: r.kind, assessment_id: r.assessment_id, slots: r.slots.length })), ctx.now);
    if (problems.length) throw bad(`Fix these first: ${problems.join(' ')}`);
    if (needsApproval(d.capacity)) {
      await q.query(`UPDATE ex_drive SET status = 'pending_approval', submitted_by = $1, updated_at = $2 WHERE drive_id = $3`, [ctx.memberId, ctx.now, driveId]);
      await openTask(q, { kind: 'approve_drive', title: `Approve drive "${d.title}" (${d.capacity ?? 'no'} limit)`, ref_type: 'drive', ref_id: driveId, assignee_role: 'ops_manager', dueInMs: 48 * HOUR }, ctx.now);
      await orgAudit(q, ctx, 'drive.submitted_for_approval', driveId, { capacity: d.capacity });
      return { status: 'pending_approval' };
    }
    await q.query(`UPDATE ex_drive SET status = 'open', submitted_by = $1, updated_at = $2 WHERE drive_id = $3`, [ctx.memberId, ctx.now, driveId]);
    await orgAudit(q, ctx, 'drive.opened', driveId, { capacity: d.capacity });
    return { status: 'open' };
  });
}

export async function withdrawLaunch(db: Db, ctx: OrgCtx, driveId: string) {
  requireOrgPerm(ctx, 'org.drive.manage');
  return db.tx(async (q) => {
    const d = await loadOwnDrive(q, ctx, driveId, true);
    if (d.status !== 'pending_approval') throw conflict('There is nothing waiting for approval.');
    await q.query(`UPDATE ex_drive SET status = 'draft', updated_at = $1 WHERE drive_id = $2`, [ctx.now, driveId]);
    await closeTasksFor(q, 'drive', driveId, 'approve_drive', `org:${ctx.memberId}`, ctx.now);
    await orgAudit(q, ctx, 'drive.approval_withdrawn', driveId);
    return { status: 'draft' };
  });
}

export async function closeDrive(db: Db, ctx: OrgCtx, driveId: string, cancel: boolean, reason: unknown) {
  requireOrgPerm(ctx, 'org.drive.manage');
  if (ctx.role !== 'org_owner') throw forbidden('Only an owner can close or cancel a drive.');
  const why = str(reason, 500);
  if (why.length < 5) throw bad('Write the reason (candidates who registered will see it).');
  return db.tx(async (q) => {
    const d = await loadOwnDrive(q, ctx, driveId, true);
    if (d.status === 'closed' || d.status === 'cancelled') throw conflict('Already finished.');
    if (cancel) {
      const started = (await q.query(`SELECT 1 FROM ex_attempt a JOIN ex_drive_slot s ON s.sitting_id = a.sitting_id JOIN ex_drive_round r ON r.round_id = s.round_id WHERE r.drive_id = $1 AND a.status <> 'lobby' LIMIT 1`, [driveId])).rows.length;
      if (started) throw conflict('Candidates have already taken an exam in this drive. Close it instead of cancelling.');
      await q.query(`UPDATE ex_sitting SET status = 'cancelled', updated_at = $1 WHERE sitting_id IN (SELECT s.sitting_id FROM ex_drive_slot s JOIN ex_drive_round r ON r.round_id = s.round_id WHERE r.drive_id = $2)`, [ctx.now, driveId]);
    }
    await q.query('UPDATE ex_drive SET status = $1, status_reason = $2, updated_at = $3 WHERE drive_id = $4', [cancel ? 'cancelled' : 'closed', why, ctx.now, driveId]);
    await closeTasksFor(q, 'drive', driveId, 'approve_drive', `org:${ctx.memberId}`, ctx.now);
    await orgAudit(q, ctx, cancel ? 'drive.cancelled' : 'drive.closed', driveId, { reason: why });
    return { status: cancel ? 'cancelled' : 'closed' };
  });
}

// ---------------------------------------------------------------------------
// Registrations and invites
// ---------------------------------------------------------------------------

export async function listRegistrations(db: Db, ctx: OrgCtx, driveId: string) {
  requireOrgPerm(ctx, 'org.drive.view');
  await loadOwnDrive(db, ctx, driveId);
  const regs = (await db.query<{ candidate_id: string; exam_id: string; name: string; email: string; phone: string | null; status: string; source: string; profile: unknown; created_at: Date }>(
    `SELECT r.candidate_id, c.exam_id, c.name, c.email, c.phone, r.status, r.source, r.profile, r.created_at FROM ex_drive_registration r JOIN ex_candidate c ON c.candidate_id = r.candidate_id WHERE r.drive_id = $1 ORDER BY r.created_at`, [driveId]
  )).rows;
  const rounds = (await db.query<{ round_id: string; candidate_id: string; status: string; slot_id: string | null; starts_at: Date | null; seq: number }>(
    `SELECT rc.round_id, rc.candidate_id, rc.status, rc.slot_id, s.starts_at, r.seq FROM ex_round_candidate rc JOIN ex_drive_round r ON r.round_id = rc.round_id LEFT JOIN ex_drive_slot s ON s.slot_id = rc.slot_id WHERE r.drive_id = $1`, [driveId]
  )).rows;
  return regs.map((r) => ({ ...r, rounds: rounds.filter((x) => x.candidate_id === r.candidate_id).sort((a, b) => a.seq - b.seq) }));
}

/** One link per email. The link works only for a candidate signed in with that email. */
export async function createInvites(db: Db, ctx: OrgCtx, driveId: string, raw: { emails?: unknown }, webUrl: string) {
  requireOrgPerm(ctx, 'org.drive.manage');
  const emails = [...new Set(csvList(String(raw.emails ?? '').replace(/[;\s]+/g, ','), 5000, 254).map(normaliseEmail))];
  const bad_ = emails.filter((e) => !isEmail(e));
  const good = emails.filter(isEmail);
  if (!good.length) throw bad('Paste at least one email.');
  return db.tx(async (q) => {
    const d = await loadOwnDrive(q, ctx, driveId);
    if (d.status === 'closed' || d.status === 'cancelled') throw conflict('This drive is finished.');
    const out: { email: string; url: string }[] = [];
    let skipped = 0;
    for (const email of good) {
      if ((await q.query('SELECT 1 FROM ex_drive_invite WHERE drive_id = $1 AND email = $2', [driveId, email])).rows.length) {
        skipped++;
        continue;
      }
      const token = randomToken(18);
      await q.query('INSERT INTO ex_drive_invite (invite_id, drive_id, email, token_hash, created_by, created_at) VALUES ($1,$2,$3,$4,$5,$6)', [newId(), driveId, email, sha256(token), ctx.memberId, ctx.now]);
      out.push({ email, url: `${webUrl}/drives/${d.slug}?invite=${token}` });
    }
    await orgAudit(q, ctx, 'drive.invites_created', driveId, { created: out.length, skipped, invalid: bad_.length });
    return { invites: out, skipped, invalid: bad_ };
  });
}

// ---------------------------------------------------------------------------
// The exam team: approving big drives
// ---------------------------------------------------------------------------

export async function opsListDrives(db: Db, ctx: StaffCtx, f: { status?: unknown }) {
  requirePerm(ctx, 'ex.drive.view');
  const params: unknown[] = [];
  let where = '';
  if (typeof f.status === 'string' && f.status) {
    params.push(f.status);
    where = `WHERE d.status = $1`;
  }
  const rows = (await db.query<DriveRow & { org_name: string; registered: string }>(
    `SELECT d.*, o.name AS org_name, (SELECT COUNT(*)::INT FROM ex_drive_registration r WHERE r.drive_id = d.drive_id AND r.status = 'registered') AS registered FROM ex_drive d JOIN ex_org o ON o.org_id = d.org_id ${where} ORDER BY d.updated_at DESC LIMIT 300`,
    params
  )).rows;
  return rows.map((d) => ({ ...driveView(d), org_name: d.org_name, registered: Number(d.registered) }));
}

export async function opsDecideDrive(db: Db, ctx: StaffCtx, driveId: string, approve: boolean, raw: { reason?: unknown }) {
  requirePerm(ctx, 'ex.drive.approve');
  const reason = str(raw.reason, 500);
  if (!approve && reason.length < 5) throw bad('Write what the organisation must change.');
  return db.tx(async (q) => {
    const d = (await q.query<DriveRow>('SELECT * FROM ex_drive WHERE drive_id = $1 FOR UPDATE', [driveId])).rows[0];
    if (!d) throw notFound('Drive not found.');
    if (d.status !== 'pending_approval') throw conflict('This drive is not waiting for approval.');
    const problem = checkerProblem(d.submitted_by, ctx.staffId);
    if (problem) throw forbidden(problem);
    await q.query(`UPDATE ex_drive SET status = $1, status_reason = $2, approved_by = $3, approved_at = $4, updated_at = $4 WHERE drive_id = $5`, [approve ? 'open' : 'draft', approve ? null : reason, approve ? ctx.staffId : null, ctx.now, driveId]);
    await closeTasksFor(q, 'drive', driveId, 'approve_drive', ctx.staffId, ctx.now);
    await staffAudit(q, ctx, { action: approve ? 'drive.approved' : 'drive.sent_back', target_type: 'drive', target_id: driveId, detail: { reason: reason || undefined, capacity: d.capacity } });
    return { status: approve ? 'open' : 'draft' };
  });
}

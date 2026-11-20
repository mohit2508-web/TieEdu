import { getPool } from '../db/client';
import { User } from '../data/db';
import { HqAuthority, findUserByEmail, writeHqAudit } from './access';
import { HqError } from './store';
import { inCollegeScope } from './rules';
import { hqCan } from './permissions';
import { checkClaims } from './claims';
import {
  CHECKLIST,
  CONSENT_VERSION,
  ExistingEnrolment,
  LabAuditInput,
  ProgrammeStage,
  RollRow,
  StepKey,
  StepState,
  bookingBlocker,
  canCreateSlots,
  diffRoll,
  evaluateLabAudit,
  normRoll,
  parseRollList,
  registrationOpen,
  stageGate,
  stepDueAt,
  stepTemplate,
} from './programme';

/**
 * Fellowship HQ phase 1 — rows for college programmes, the onboarding
 * checklist, lab audits, roll imports, enrolment, registration requests,
 * slots and bookings. Decisions live in programme.ts (unit-tested); every
 * change here writes an audit row in the same transaction.
 */

type Q = { query: (text: string, params?: any[]) => Promise<any> };

async function tx<T>(fn: (c: Q) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}

const iso = (v: any) => (v ? new Date(v).toISOString() : null);
const day = (v: any): string | null => {
  if (!v) return null;
  if (typeof v === 'string') return v.slice(0, 10);
  const d = new Date(v);
  // DATE columns come back as local-midnight Date objects from node-postgres.
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const json = <T>(v: any, fb: T): T => (v === null || v === undefined ? fb : typeof v === 'string' ? (JSON.parse(v) as T) : (v as T));
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface ProgrammeRow {
  programme_id: string;
  college_id: string;
  college_name: string;
  slug: string;
  cohort_label: string;
  stage: ProgrammeStage;
  advisor_id: string;
  advisor_email: string;
  escalate_to: string | null;
  test_date: string | null;
  lab_start: string | null;
  lab_end: string | null;
  branches: string[];
  intro: string;
  fee_inr: number;
  created_at: string;
  updated_at: string;
}

const toProgramme = (r: any): ProgrammeRow => ({
  programme_id: r.programme_id,
  college_id: r.college_id,
  college_name: r.college_name || '',
  slug: r.slug,
  cohort_label: r.cohort_label,
  stage: r.stage,
  advisor_id: r.advisor_id,
  advisor_email: r.advisor_email,
  escalate_to: r.escalate_to ?? null,
  test_date: day(r.test_date),
  lab_start: day(r.lab_start),
  lab_end: day(r.lab_end),
  branches: json<string[]>(r.branches, []),
  intro: r.intro || '',
  fee_inr: Number(r.fee_inr || 0),
  created_at: iso(r.created_at)!,
  updated_at: iso(r.updated_at)!,
});

const PROGRAMME_SELECT = `SELECT p.*, c.name AS college_name FROM fellow_programme p LEFT JOIN placement_college c ON c.college_id = p.college_id`;

async function loadProgramme(c: Q, id: string, lock = false): Promise<ProgrammeRow> {
  const r = await c.query(`${PROGRAMME_SELECT} WHERE p.programme_id = $1`, [id]);
  if (!r.rows?.length) throw new HqError(404, 'Programme not found');
  if (lock) await c.query(`SELECT programme_id FROM fellow_programme WHERE programme_id = $1 FOR UPDATE`, [id]);
  return toProgramme(r.rows[0]);
}

function assertScope(actor: HqAuthority, p: { college_id: string }) {
  if (!inCollegeScope(actor, p.college_id)) throw new HqError(404, 'Programme not found');
}

export async function getProgrammeFor(actor: HqAuthority, id: string): Promise<ProgrammeRow> {
  const p = await loadProgramme(getPool(), id);
  assertScope(actor, p);
  return p;
}

// ---------------------------------------------------------------------------
// Checklist
// ---------------------------------------------------------------------------

export interface StepRow {
  task_id: string;
  key: StepKey;
  title: string;
  help: string;
  system: boolean;
  status: string;
  due_at: string | null;
  done_at: string | null;
  blocked_reason: string | null;
  evidence: { note?: string; link?: string; system?: boolean } | null;
  owner_email: string;
}

async function steps(c: Q, programmeId: string): Promise<StepRow[]> {
  const r = await c.query(`SELECT * FROM fellow_task WHERE object_type = 'programme' AND object_id = $1 AND step_key IS NOT NULL`, [programmeId]);
  const byKey = new Map((r.rows || []).map((x: any) => [x.step_key, x]));
  return CHECKLIST.filter((t) => byKey.has(t.key)).map((t) => {
    const x: any = byKey.get(t.key);
    return {
      task_id: x.task_id,
      key: t.key,
      title: t.title,
      help: t.help,
      system: t.system,
      status: x.status,
      due_at: iso(x.due_at),
      done_at: iso(x.done_at),
      blocked_reason: x.blocked_reason ?? null,
      evidence: json(x.evidence, null),
      owner_email: x.owner_email,
    };
  });
}

export async function stepState(c: Q, programmeId: string): Promise<StepState> {
  const out: StepState = {};
  for (const s of await steps(c, programmeId)) out[s.key] = s.status === 'done';
  return out;
}

/** Sets a system step from real data. Reopens it when the data stops holding. */
async function setSystemStep(c: Q, p: ProgrammeRow, key: StepKey, done: boolean, note: string) {
  const r = await c.query(`SELECT task_id, status FROM fellow_task WHERE object_id = $1 AND step_key = $2`, [p.programme_id, key]);
  const cur = r.rows?.[0];
  if (!cur) return;
  if (done && cur.status !== 'done') {
    await c.query(
      `UPDATE fellow_task SET status='done', done_at=NOW(), blocked_reason=NULL, blocked_since=NULL, evidence=$2, updated_at=NOW() WHERE task_id=$1`,
      [cur.task_id, JSON.stringify({ system: true, note })]
    );
    await writeHqAudit({ actor_id: 'system', actor_email: 'system', action: 'step.done', object_type: 'programme', object_id: p.programme_id, college_id: p.college_id, after: { step: key, note } }, c);
  } else if (!done && cur.status === 'done') {
    await c.query(`UPDATE fellow_task SET status='not_started', done_at=NULL, escalated_at=NULL, evidence=$2, updated_at=NOW() WHERE task_id=$1`, [
      cur.task_id,
      JSON.stringify({ system: true, note }),
    ]);
    await writeHqAudit({ actor_id: 'system', actor_email: 'system', action: 'step.reopened', object_type: 'programme', object_id: p.programme_id, college_id: p.college_id, after: { step: key, note } }, c);
  }
}

async function recomputeSlotsStep(c: Q, p: ProgrammeRow) {
  const cap = await c.query(
    `SELECT COALESCE(SUM(capacity),0) AS cap FROM fellow_slot WHERE programme_id=$1 AND status='open' AND starts_at > NOW()`,
    [p.programme_id]
  );
  const students = await c.query(`SELECT COUNT(*) AS n FROM fellow_enrolment WHERE programme_id=$1 AND status <> 'withdrawn'`, [p.programme_id]);
  const capacity = Number(cap.rows[0].cap || 0);
  const n = Number(students.rows[0].n || 0);
  await setSystemStep(c, p, 'slots_published', n > 0 && capacity >= n, `${capacity} seats in open slots for ${n} students`);
}

export async function completeStep(actor: HqAuthority, programmeId: string, key: string, evidence: { note: string; link?: string | null }) {
  const t = stepTemplate(key);
  if (!t) throw new HqError(404, 'Unknown checklist step');
  if (t.system) throw new HqError(409, 'This step completes itself from real data and cannot be ticked by hand.');
  const note = (evidence.note || '').trim();
  if (note.length < 5) throw new HqError(400, 'Add evidence: what was done, and where the proof is.');
  const link = (evidence.link || '').trim();
  if (link && !/^https?:\/\//i.test(link)) throw new HqError(400, 'The evidence link must start with http:// or https://');
  return tx(async (c) => {
    const p = await loadProgramme(c, programmeId, true);
    assertScope(actor, p);
    const r = await c.query(`SELECT task_id, status FROM fellow_task WHERE object_id=$1 AND step_key=$2 FOR UPDATE`, [programmeId, key]);
    if (!r.rows?.length) throw new HqError(404, 'Step not found for this programme');
    await c.query(
      `UPDATE fellow_task SET status='done', done_at=NOW(), blocked_reason=NULL, blocked_since=NULL, evidence=$2, updated_at=NOW() WHERE task_id=$1`,
      [r.rows[0].task_id, JSON.stringify({ note, link: link || null, by: actor.email })]
    );
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'step.done', object_type: 'programme', object_id: programmeId, college_id: p.college_id, after: { step: key, note, link: link || null } }, c);
    return steps(c, programmeId);
  });
}

export async function reopenStep(actor: HqAuthority, programmeId: string, key: string, reason: string) {
  const t = stepTemplate(key);
  if (!t) throw new HqError(404, 'Unknown checklist step');
  if (t.system) throw new HqError(409, 'System steps reopen themselves when their data changes.');
  if (!reason.trim()) throw new HqError(400, 'Say why the step is being reopened.');
  return tx(async (c) => {
    const p = await loadProgramme(c, programmeId, true);
    assertScope(actor, p);
    const upd = await c.query(
      `UPDATE fellow_task SET status='in_progress', done_at=NULL, escalated_at=NULL, updated_at=NOW() WHERE object_id=$1 AND step_key=$2 AND status='done'`,
      [programmeId, key]
    );
    if (!upd.rowCount) throw new HqError(409, 'This step is not done.');
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'step.reopened', object_type: 'programme', object_id: programmeId, college_id: p.college_id, after: { step: key }, reason }, c);
    return steps(c, programmeId);
  });
}

// ---------------------------------------------------------------------------
// Programmes
// ---------------------------------------------------------------------------

async function isEligibleAdvisor(userId: string, collegeId: string): Promise<boolean> {
  const r = await getPool().query(
    `SELECT hq_role, college_ids FROM fellow_access WHERE user_id=$1 AND status='active' AND (expires_at IS NULL OR expires_at > NOW())`,
    [userId]
  );
  return (r.rows || []).some((g: any) => {
    const ids = g.college_ids === null ? null : json<string[]>(g.college_ids, []);
    if (g.hq_role === 'hq_owner' || g.hq_role === 'fellowship_advisor') return true;
    return g.hq_role === 'college_advisor' && (ids === null || ids.includes(collegeId));
  });
}

export const slugify = (s: string) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

export interface CreateProgrammeInput {
  college_id?: string;
  new_college?: { name: string; slug?: string; short_name?: string };
  cohort_label: string;
  advisor_email: string;
  test_date?: string | null;
  lab_start?: string | null;
  lab_end?: string | null;
  branches?: string[];
}

function checkDates(test: string | null, labStart: string | null, labEnd: string | null) {
  for (const [k, v] of Object.entries({ 'test date': test, 'lab start': labStart, 'lab end': labEnd })) {
    if (v && (!DATE_RE.test(v) || Number.isNaN(new Date(v).getTime()))) throw new HqError(400, `The ${k} must be a date (YYYY-MM-DD).`);
  }
  if (test && labStart && labStart <= test) throw new HqError(400, 'The lab must start after the entry test.');
  if (labStart && labEnd && labEnd <= labStart) throw new HqError(400, 'The lab must end after it starts.');
}

const normBranches = (xs: unknown): string[] =>
  Array.isArray(xs) ? [...new Set(xs.map((b) => String(b || '').trim().toUpperCase().replace(/\s+/g, ' ')).filter(Boolean))].slice(0, 60) : [];

export async function createProgramme(actor: HqAuthority, input: CreateProgrammeInput): Promise<ProgrammeRow> {
  const cohort = String(input.cohort_label || '').trim().slice(0, 80);
  if (cohort.length < 3) throw new HqError(400, 'Name the cohort, for example "Final year 2026-27".');
  const test = input.test_date || null;
  const labStart = input.lab_start || null;
  const labEnd = input.lab_end || null;
  checkDates(test, labStart, labEnd);
  const advisor = findUserByEmail(input.advisor_email);
  if (!advisor) throw new HqError(404, 'No TiEEdu account uses the advisor email.');

  return tx(async (c) => {
    let collegeId = String(input.college_id || '').trim();
    let collegeSlug = '';
    if (!collegeId) {
      const name = String(input.new_college?.name || '').trim().slice(0, 160);
      if (name.length < 3) throw new HqError(400, 'Choose a college or enter the new college name.');
      collegeSlug = slugify(input.new_college?.slug || name);
      if (!collegeSlug) throw new HqError(400, 'The college needs a web address (slug).');
      const dupe = await c.query(`SELECT college_id FROM placement_college WHERE slug=$1`, [collegeSlug]);
      if (dupe.rows?.length) throw new HqError(409, `A college with the address "${collegeSlug}" already exists. Choose it from the list.`);
      const ins = await c.query(`INSERT INTO placement_college (slug, name, short_name, created_by) VALUES ($1,$2,$3,$4) RETURNING college_id`, [
        collegeSlug,
        name,
        String(input.new_college?.short_name || '').trim().slice(0, 24),
        actor.userId,
      ]);
      collegeId = ins.rows[0].college_id;
      await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'college.create', object_type: 'college', object_id: collegeId, college_id: collegeId, after: { name, slug: collegeSlug } }, c);
    } else {
      const col = await c.query(`SELECT slug FROM placement_college WHERE college_id=$1`, [collegeId]);
      if (!col.rows?.length) throw new HqError(400, 'Unknown college.');
      collegeSlug = col.rows[0].slug;
    }
    if (!inCollegeScope(actor, collegeId)) throw new HqError(403, 'This college is outside your scope.');
    if (!(await isEligibleAdvisor(advisor.id, collegeId))) {
      throw new HqError(400, 'The advisor needs a College Advisor grant for this college (People and access) before a programme can be assigned.');
    }
    const dup = await c.query(`SELECT 1 FROM fellow_programme WHERE college_id=$1 AND cohort_label=$2`, [collegeId, cohort]);
    if (dup.rows?.length) throw new HqError(409, 'This college already has a programme with that cohort name.');

    let slug = collegeSlug || slugify(cohort);
    for (let i = 2; ; i++) {
      const taken = await c.query(`SELECT 1 FROM fellow_programme WHERE slug=$1`, [slug]);
      if (!taken.rows?.length) break;
      slug = `${collegeSlug}-${i}`;
    }

    const escalateTo = advisor.id === actor.userId ? null : actor.userId;
    const ins = await c.query(
      `INSERT INTO fellow_programme (college_id, slug, cohort_label, advisor_id, advisor_email, escalate_to, test_date, lab_start, lab_end, branches, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING programme_id`,
      [collegeId, slug, cohort, advisor.id, advisor.email, escalateTo, test, labStart, labEnd, JSON.stringify(normBranches(input.branches)), actor.userId]
    );
    const programmeId = ins.rows[0].programme_id;
    for (const t of CHECKLIST) {
      await c.query(
        `INSERT INTO fellow_task (title, detail, owner_id, owner_email, created_by, college_id, object_type, object_id, step_key, due_at, escalate_to)
         VALUES ($1,$2,$3,$4,$5,$6,'programme',$7,$8,$9,$10)`,
        [t.title, t.help, advisor.id, advisor.email, actor.userId, collegeId, programmeId, t.key, stepDueAt(t, test, labStart), escalateTo]
      );
    }
    if (advisor.id !== actor.userId) {
      await c.query(
        `INSERT INTO fellow_alert (user_id, kind, title, object_type, object_id, college_id, severity) VALUES ($1,'programme_assigned',$2,'programme',$3,$4,'info')`,
        [advisor.id, `You are the College Advisor for ${cohort}`.slice(0, 300), programmeId, collegeId]
      );
    }
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'programme.create', object_type: 'programme', object_id: programmeId, college_id: collegeId, after: { cohort, advisor: advisor.email, test_date: test, lab_start: labStart } }, c);
    return loadProgramme(c, programmeId);
  });
}

export interface ProgrammeSummary extends ProgrammeRow {
  counts: { listed: number; registered: number; booked: number; requests: number };
  steps_done: number;
  steps_total: number;
  steps_overdue: number;
}

export async function listProgrammes(actor: HqAuthority): Promise<ProgrammeSummary[]> {
  const params: any[] = [];
  let where = '';
  if (actor.collegeScope !== null) {
    params.push(actor.collegeScope);
    where = `WHERE p.college_id = ANY($1::text[])`;
  }
  const r = await getPool().query(`${PROGRAMME_SELECT} ${where} ORDER BY p.created_at DESC`, params);
  const out: ProgrammeSummary[] = [];
  for (const row of r.rows || []) {
    const p = toProgramme(row);
    const [e, b, q, s] = await Promise.all([
      getPool().query(`SELECT status, COUNT(*) AS n FROM fellow_enrolment WHERE programme_id=$1 GROUP BY status`, [p.programme_id]),
      getPool().query(`SELECT COUNT(*) AS n FROM fellow_booking WHERE programme_id=$1 AND status='booked'`, [p.programme_id]),
      getPool().query(`SELECT COUNT(*) AS n FROM fellow_enrol_request WHERE programme_id=$1 AND status='pending'`, [p.programme_id]),
      getPool().query(
        `SELECT COUNT(*) FILTER (WHERE status='done') AS done, COUNT(*) AS total,
                COUNT(*) FILTER (WHERE status<>'done' AND due_at < NOW()) AS overdue
           FROM fellow_task WHERE object_type='programme' AND object_id=$1 AND step_key IS NOT NULL`,
        [p.programme_id]
      ),
    ]);
    const by = Object.fromEntries((e.rows || []).map((x: any) => [x.status, Number(x.n)]));
    out.push({
      ...p,
      counts: { listed: (by.listed || 0) + (by.registered || 0), registered: by.registered || 0, booked: Number(b.rows[0].n), requests: Number(q.rows[0].n) },
      steps_done: Number(s.rows[0].done),
      steps_total: Number(s.rows[0].total),
      steps_overdue: Number(s.rows[0].overdue),
    });
  }
  return out;
}

export async function programmeDetail(actor: HqAuthority, id: string) {
  const c = getPool();
  const p = await getProgrammeFor(actor, id);
  const [st, audit, funnel, requests, slots] = await Promise.all([
    steps(c, id),
    c.query(`SELECT * FROM fellow_lab_audit WHERE programme_id=$1 ORDER BY submitted_at DESC LIMIT 1`, [id]),
    funnelOf(c, id),
    c.query(`SELECT COUNT(*) AS n FROM fellow_enrol_request WHERE programme_id=$1 AND status='pending'`, [id]),
    listSlotsRaw(c, id),
  ]);
  const done: StepState = {};
  st.forEach((s) => (done[s.key] = s.status === 'done'));
  const next: Record<string, ProgrammeStage> = { setup: 'enrolment', enrolment: 'testing', testing: 'lab', lab: 'completed' };
  const nextStage = next[p.stage] || null;
  const a = audit.rows?.[0];
  return {
    programme: p,
    steps: st,
    gates: {
      create_slots: canCreateSlots(done),
      next_stage: nextStage ? { to: nextStage, ...stageGate(p.stage, nextStage, done) } : null,
    },
    lab_audit: a
      ? {
          audit_id: a.audit_id,
          rooms: json(a.rooms, []),
          bandwidth_mbps: Number(a.bandwidth_mbps),
          power_backup: a.power_backup,
          invigilators: a.invigilators,
          notes: a.notes,
          pass: a.pass,
          usable_seats: a.usable_seats,
          reasons: json(a.reasons, []),
          submitted_at: iso(a.submitted_at),
        }
      : null,
    funnel,
    pending_requests: Number(requests.rows[0].n),
    slots,
    registration_open: registrationOpen(p.stage),
  };
}

export async function updateProgramme(
  actor: HqAuthority,
  id: string,
  patch: { test_date?: string | null; lab_start?: string | null; lab_end?: string | null; branches?: string[]; intro?: string; advisor_email?: string; reason?: string; claims_approval_id?: string }
) {
  return tx(async (c) => {
    const p = await loadProgramme(c, id, true);
    assertScope(actor, p);
    const test = patch.test_date !== undefined ? patch.test_date || null : p.test_date;
    const labStart = patch.lab_start !== undefined ? patch.lab_start || null : p.lab_start;
    const labEnd = patch.lab_end !== undefined ? patch.lab_end || null : p.lab_end;
    checkDates(test, labStart, labEnd);
    const datesMoved = (p.test_date && test !== p.test_date) || (p.lab_start && labStart !== p.lab_start);
    const reason = (patch.reason || '').trim();
    if (datesMoved && !reason) throw new HqError(400, 'Moving the test or lab date needs a reason; every checklist due date moves with it.');

    let intro = p.intro;
    if (patch.intro !== undefined) {
      intro = String(patch.intro).slice(0, 4000);
      const check = checkClaims(intro);
      if (check.status === 'blocked') throw new HqError(422, `The intro promises something we cannot keep: "${check.blocked[0].match}". Remove it.`);
      if (check.status === 'needs_approval') {
        const ok = patch.claims_approval_id
          ? await c.query(`SELECT payload FROM fellow_approval WHERE approval_id=$1 AND kind='claims_override' AND state='approved'`, [patch.claims_approval_id])
          : { rows: [] };
        const approvedText = ok.rows?.[0] ? json<any>(ok.rows[0].payload, {}).text : null;
        if (approvedText !== intro) {
          throw new HqError(422, 'The intro has phrases that need a second person. Send it from the Claims checker, then paste the approval id here once it is approved.');
        }
      }
    }

    let advisorId = p.advisor_id;
    let advisorEmail = p.advisor_email;
    if (patch.advisor_email && patch.advisor_email.toLowerCase() !== p.advisor_email.toLowerCase()) {
      if (!hqCan(actor.permissions, 'hq.colleges.write')) throw new HqError(403, 'Only the programme head can change the advisor.');
      const u = findUserByEmail(patch.advisor_email);
      if (!u) throw new HqError(404, 'No TiEEdu account uses the advisor email.');
      if (!(await isEligibleAdvisor(u.id, p.college_id))) throw new HqError(400, 'The new advisor needs a College Advisor grant for this college first.');
      advisorId = u.id;
      advisorEmail = u.email;
      await c.query(`UPDATE fellow_task SET owner_id=$2, owner_email=$3, updated_at=NOW() WHERE object_id=$1 AND step_key IS NOT NULL AND status <> 'done'`, [id, u.id, u.email]);
    }

    await c.query(
      `UPDATE fellow_programme SET test_date=$2, lab_start=$3, lab_end=$4, branches=$5, intro=$6, advisor_id=$7, advisor_email=$8, updated_at=NOW() WHERE programme_id=$1`,
      [id, test, labStart, labEnd, JSON.stringify(patch.branches !== undefined ? normBranches(patch.branches) : p.branches), intro, advisorId, advisorEmail]
    );
    if (test !== p.test_date || labStart !== p.lab_start) {
      for (const t of CHECKLIST) {
        await c.query(
          `UPDATE fellow_task SET due_at=$3, escalated_at=NULL, updated_at=NOW() WHERE object_id=$1 AND step_key=$2 AND status <> 'done'`,
          [id, t.key, stepDueAt(t, test, labStart)]
        );
      }
    }
    const after = await loadProgramme(c, id);
    await writeHqAudit(
      {
        actor_id: actor.userId,
        actor_email: actor.email,
        action: 'programme.update',
        object_type: 'programme',
        object_id: id,
        college_id: p.college_id,
        before: { test_date: p.test_date, lab_start: p.lab_start, lab_end: p.lab_end, branches: p.branches, advisor: p.advisor_email, intro_len: p.intro.length },
        after: { test_date: after.test_date, lab_start: after.lab_start, lab_end: after.lab_end, branches: after.branches, advisor: after.advisor_email, intro_len: after.intro.length },
        reason: reason || null,
      },
      c
    );
    return after;
  });
}

export async function changeStage(actor: HqAuthority, id: string, to: ProgrammeStage, reason: string) {
  return tx(async (c) => {
    const p = await loadProgramme(c, id, true);
    assertScope(actor, p);
    if (to === 'cancelled' && !reason.trim()) throw new HqError(400, 'Say why the programme is being cancelled.');
    if (to === 'cancelled' && !hqCan(actor.permissions, 'hq.colleges.write')) throw new HqError(403, 'Only the programme head can cancel a programme.');
    const gate = stageGate(p.stage, to, await stepState(c, id));
    if (!gate.ok) throw new HqError(409, `Not ready to move to ${to}. Still needed: ${gate.missing.join('; ')}.`);
    await c.query(`UPDATE fellow_programme SET stage=$2, updated_at=NOW() WHERE programme_id=$1`, [id, to]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'programme.stage', object_type: 'programme', object_id: id, college_id: p.college_id, before: { stage: p.stage }, after: { stage: to }, reason: reason || null }, c);
    return loadProgramme(c, id);
  });
}

// ---------------------------------------------------------------------------
// Lab audit
// ---------------------------------------------------------------------------

export async function submitLabAudit(actor: HqAuthority, id: string, input: LabAuditInput & { notes?: string }) {
  const rooms = (Array.isArray(input.rooms) ? input.rooms : []).slice(0, 40).map((r: any) => ({
    name: String(r?.name || '').trim().slice(0, 60),
    seats: Number(r?.seats),
    working_machines: Number(r?.working_machines),
  }));
  const a: LabAuditInput = { rooms, bandwidth_mbps: Number(input.bandwidth_mbps), power_backup: !!input.power_backup, invigilators: Number(input.invigilators) };
  const verdict = evaluateLabAudit(a);
  return tx(async (c) => {
    const p = await loadProgramme(c, id, true);
    assertScope(actor, p);
    const ins = await c.query(
      `INSERT INTO fellow_lab_audit (programme_id, rooms, bandwidth_mbps, power_backup, invigilators, notes, pass, usable_seats, reasons, submitted_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING audit_id`,
      [id, JSON.stringify(rooms), a.bandwidth_mbps || 0, a.power_backup, Number.isFinite(a.invigilators) ? a.invigilators : 0, String(input.notes || '').slice(0, 2000), verdict.pass, verdict.usable_seats, JSON.stringify(verdict.reasons), actor.userId]
    );
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'lab_audit.submit', object_type: 'programme', object_id: id, college_id: p.college_id, after: { pass: verdict.pass, usable_seats: verdict.usable_seats, reasons: verdict.reasons } }, c);
    await setSystemStep(c, p, 'lab_audit', verdict.pass, verdict.pass ? `${verdict.usable_seats} usable seats` : `Latest audit failed: ${verdict.reasons[0]}`);
    return { audit_id: ins.rows[0].audit_id, ...verdict };
  });
}

// ---------------------------------------------------------------------------
// Roll list import: preview, then apply exactly what was previewed
// ---------------------------------------------------------------------------

async function existingEnrolments(c: Q, id: string): Promise<ExistingEnrolment[]> {
  const r = await c.query(`SELECT roll_no, name, email, branch, batch, placed, status FROM fellow_enrolment WHERE programme_id=$1`, [id]);
  return (r.rows || []).map((x: any) => ({
    roll_no: x.roll_no,
    name: x.name,
    email: x.email ?? null,
    branch: x.branch ?? null,
    batch: x.batch ?? null,
    placed: x.placed ?? null,
    registered: x.status === 'registered',
  }));
}

export async function previewRoll(actor: HqAuthority, id: string, text: string, filename: string) {
  if (!text || !text.trim()) throw new HqError(400, 'Choose a CSV file or paste the roll list.');
  if (text.length > 6_000_000) throw new HqError(413, 'The file is too large (6 MB at most). Split it by branch.');
  const p = await getProgrammeFor(actor, id);
  const parsed = parseRollList(text, p.branches.length ? p.branches : null);
  const diff = diffRoll(await existingEnrolments(getPool(), id), parsed.rows);
  const report = {
    columns: parsed.columns,
    rows_ok: parsed.rows.length,
    issues: parsed.issues.slice(0, 500),
    issue_count: parsed.issues.length,
    create: diff.create.length,
    update: diff.update.length,
    unchanged: diff.unchanged,
    missing: diff.missing.length,
    missing_sample: diff.missing.slice(0, 50),
    conflicts: diff.conflicts.slice(0, 100),
    update_sample: diff.update.slice(0, 50),
    create_sample: diff.create.slice(0, 20),
  };
  return tx(async (c) => {
    await c.query(`UPDATE fellow_import SET status='discarded' WHERE programme_id=$1 AND status='preview' AND created_by=$2`, [id, actor.userId]);
    const ins = await c.query(
      `INSERT INTO fellow_import (programme_id, filename, rows, report, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING import_id, created_at`,
      [id, String(filename || '').slice(0, 200), JSON.stringify(parsed.rows), JSON.stringify(report), actor.userId]
    );
    return { import_id: ins.rows[0].import_id, report };
  });
}

export async function applyRoll(actor: HqAuthority, id: string, importId: string) {
  return tx(async (c) => {
    const p = await loadProgramme(c, id, true);
    assertScope(actor, p);
    const r = await c.query(`SELECT * FROM fellow_import WHERE import_id=$1 AND programme_id=$2 FOR UPDATE`, [importId, id]);
    const imp = r.rows?.[0];
    if (!imp) throw new HqError(404, 'Import not found');
    if (imp.created_by !== actor.userId) throw new HqError(403, 'Apply your own preview. Ask the person who previewed it, or preview the file yourself.');
    if (imp.status !== 'preview') throw new HqError(409, `This import is already ${imp.status}.`);
    const newer = await c.query(`SELECT 1 FROM fellow_import WHERE programme_id=$1 AND status='applied' AND applied_at > $2 LIMIT 1`, [id, imp.created_at]);
    if (newer.rows?.length) {
      await c.query(`UPDATE fellow_import SET status='stale' WHERE import_id=$1`, [importId]);
      throw new HqError(409, 'Another roll list was applied after this preview. Preview the file again so you see the current changes.');
    }
    const rows = json<RollRow[]>(imp.rows, []);
    // Recompute against the live table: apply exactly the diff, never more.
    const diff = diffRoll(await existingEnrolments(c, id), rows);
    for (const row of diff.create) {
      await c.query(
        `INSERT INTO fellow_enrolment (programme_id, roll_no, name, email, branch, batch, placed, source) VALUES ($1,$2,$3,$4,$5,$6,$7,'import')`,
        [id, row.roll_no, row.name, row.email, row.branch, row.batch, row.placed]
      );
    }
    for (const u of diff.update) {
      const sets: string[] = [];
      const vals: any[] = [id, u.roll_no];
      for (const [f, ch] of Object.entries(u.changes)) {
        vals.push(ch.to);
        sets.push(`${f} = $${vals.length}`);
      }
      await c.query(`UPDATE fellow_enrolment SET ${sets.join(', ')}, updated_at=NOW() WHERE programme_id=$1 AND roll_no=$2`, vals);
    }
    await c.query(`UPDATE fellow_import SET status='applied', applied_at=NOW() WHERE import_id=$1`, [importId]);
    const total = await c.query(`SELECT COUNT(*) AS n FROM fellow_enrolment WHERE programme_id=$1 AND status <> 'withdrawn'`, [id]);
    await writeHqAudit(
      { actor_id: actor.userId, actor_email: actor.email, action: 'roll.apply', object_type: 'programme', object_id: id, college_id: p.college_id, after: { import_id: importId, created: diff.create.length, updated: diff.update.length, unchanged: diff.unchanged, missing: diff.missing.length, file: imp.filename } },
      c
    );
    await setSystemStep(c, p, 'roll_list', Number(total.rows[0].n) > 0, `${total.rows[0].n} students listed`);
    await recomputeSlotsStep(c, p);
    return { created: diff.create.length, updated: diff.update.length, unchanged: diff.unchanged, missing: diff.missing.length, conflicts: diff.conflicts.length };
  });
}

// ---------------------------------------------------------------------------
// Enrolments, funnel, registration requests
// ---------------------------------------------------------------------------

async function funnelOf(c: Q, id: string) {
  const e = await c.query(
    `SELECT COALESCE(branch,'(none)') AS branch, status, COUNT(*) AS n FROM fellow_enrolment WHERE programme_id=$1 GROUP BY 1,2`,
    [id]
  );
  const b = await c.query(
    `SELECT COALESCE(e.branch,'(none)') AS branch, COUNT(*) AS n FROM fellow_booking k JOIN fellow_enrolment e ON e.enrol_id=k.enrol_id
      WHERE k.programme_id=$1 AND k.status='booked' GROUP BY 1`,
    [id]
  );
  const branches = new Map<string, { branch: string; listed: number; registered: number; booked: number; withdrawn: number }>();
  const row = (br: string) => {
    if (!branches.has(br)) branches.set(br, { branch: br, listed: 0, registered: 0, booked: 0, withdrawn: 0 });
    return branches.get(br)!;
  };
  for (const x of e.rows || []) {
    const r = row(x.branch);
    const n = Number(x.n);
    if (x.status === 'withdrawn') r.withdrawn += n;
    else {
      r.listed += n;
      if (x.status === 'registered') r.registered += n;
    }
  }
  for (const x of b.rows || []) row(x.branch).booked += Number(x.n);
  const list = [...branches.values()].sort((a, z) => a.branch.localeCompare(z.branch));
  const total = list.reduce((acc, r) => ({ listed: acc.listed + r.listed, registered: acc.registered + r.registered, booked: acc.booked + r.booked, withdrawn: acc.withdrawn + r.withdrawn }), {
    listed: 0,
    registered: 0,
    booked: 0,
    withdrawn: 0,
  });
  return { total, by_branch: list };
}

export async function listEnrolments(actor: HqAuthority, id: string, q: { status?: string; search?: string; offset?: number }) {
  await getProgrammeFor(actor, id);
  const params: any[] = [id];
  const where = ['e.programme_id = $1'];
  if (q.status && ['listed', 'registered', 'withdrawn'].includes(q.status)) {
    params.push(q.status);
    where.push(`e.status = $${params.length}`);
  }
  if (q.search) {
    params.push(`%${q.search.trim()}%`);
    where.push(`(e.roll_no ILIKE $${params.length} OR e.name ILIKE $${params.length} OR e.email ILIKE $${params.length})`);
  }
  const offset = Math.max(0, Math.min(Number(q.offset) || 0, 100_000));
  const r = await getPool().query(
    `SELECT e.*, s.starts_at AS slot_starts_at, s.room AS slot_room
       FROM fellow_enrolment e
       LEFT JOIN fellow_booking k ON k.enrol_id = e.enrol_id AND k.status = 'booked'
       LEFT JOIN fellow_slot s ON s.slot_id = k.slot_id
      WHERE ${where.join(' AND ')} ORDER BY e.roll_no LIMIT 200 OFFSET ${offset}`,
    params
  );
  const n = await getPool().query(`SELECT COUNT(*) AS n FROM fellow_enrolment e WHERE ${where.join(' AND ')}`, params);
  return {
    total: Number(n.rows[0].n),
    rows: (r.rows || []).map((x: any) => ({
      enrol_id: x.enrol_id,
      roll_no: x.roll_no,
      name: x.name,
      email: x.email,
      branch: x.branch,
      batch: x.batch,
      placed: x.placed,
      status: x.status,
      registered_at: iso(x.registered_at),
      slot: x.slot_starts_at ? { starts_at: iso(x.slot_starts_at), room: x.slot_room } : null,
    })),
  };
}

export async function listRequests(actor: HqAuthority, id: string) {
  await getProgrammeFor(actor, id);
  const r = await getPool().query(`SELECT * FROM fellow_enrol_request WHERE programme_id=$1 ORDER BY (status='pending') DESC, created_at DESC LIMIT 300`, [id]);
  return (r.rows || []).map((x: any) => ({
    request_id: x.request_id,
    email: x.email,
    roll_no: x.roll_no,
    name: x.name,
    branch: x.branch,
    reason: x.reason,
    status: x.status,
    decided_note: x.decided_note,
    created_at: iso(x.created_at),
    decided_at: iso(x.decided_at),
  }));
}

export async function decideRequest(actor: HqAuthority, id: string, requestId: string, decision: 'approve' | 'reject', note: string) {
  if (decision === 'reject' && !note.trim()) throw new HqError(400, 'Say why, so the student knows what to fix.');
  return tx(async (c) => {
    const p = await loadProgramme(c, id, true);
    assertScope(actor, p);
    const r = await c.query(`SELECT * FROM fellow_enrol_request WHERE request_id=$1 AND programme_id=$2 FOR UPDATE`, [requestId, id]);
    const req = r.rows?.[0];
    if (!req) throw new HqError(404, 'Request not found');
    if (req.status !== 'pending') throw new HqError(409, `This request is already ${req.status}.`);
    if (decision === 'approve') {
      const taken = await c.query(`SELECT 1 FROM fellow_enrolment WHERE programme_id=$1 AND user_id=$2`, [id, req.user_id]);
      if (taken.rows?.length) throw new HqError(409, 'This account is already registered in the programme.');
      const ex = await c.query(`SELECT enrol_id, user_id, status FROM fellow_enrolment WHERE programme_id=$1 AND roll_no=$2 FOR UPDATE`, [id, req.roll_no]);
      if (ex.rows?.length) {
        if (ex.rows[0].user_id) throw new HqError(409, 'Another account already registered with this roll number. Investigate before approving.');
        await c.query(
          `UPDATE fellow_enrolment SET status='registered', user_id=$3, email=COALESCE(email,$4), consent_version=$5, consented_at=$6, registered_at=NOW(), updated_at=NOW()
            WHERE programme_id=$1 AND roll_no=$2`,
          [id, req.roll_no, req.user_id, req.email, req.consent_version, req.created_at]
        );
      } else {
        await c.query(
          `INSERT INTO fellow_enrolment (programme_id, roll_no, name, email, branch, status, user_id, consent_version, consented_at, registered_at, source)
           VALUES ($1,$2,$3,$4,$5,'registered',$6,$7,$8,NOW(),'request')`,
          [id, req.roll_no, req.name, req.email, req.branch, req.user_id, req.consent_version, req.created_at]
        );
      }
    }
    await c.query(`UPDATE fellow_enrol_request SET status=$2, decided_by=$3, decided_note=$4, decided_at=NOW() WHERE request_id=$1`, [
      requestId,
      decision === 'approve' ? 'approved' : 'rejected',
      actor.userId,
      note || null,
    ]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: `enrol_request.${decision}`, object_type: 'programme', object_id: id, college_id: p.college_id, after: { request_id: requestId, roll_no: req.roll_no, email: req.email }, reason: note || null }, c);
    await recomputeSlotsStep(c, p);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Slots
// ---------------------------------------------------------------------------

export interface SlotRow {
  slot_id: string;
  starts_at: string;
  room: string;
  capacity: number;
  booked: number;
  status: string;
}

async function listSlotsRaw(c: Q, id: string): Promise<SlotRow[]> {
  const r = await c.query(
    `SELECT s.*, (SELECT COUNT(*) FROM fellow_booking b WHERE b.slot_id = s.slot_id AND b.status='booked') AS booked
       FROM fellow_slot s WHERE s.programme_id=$1 ORDER BY s.starts_at`,
    [id]
  );
  return (r.rows || []).map((x: any) => ({
    slot_id: x.slot_id,
    starts_at: iso(x.starts_at)!,
    room: x.room,
    capacity: Number(x.capacity),
    booked: Number(x.booked),
    status: x.status,
  }));
}

export async function createSlot(actor: HqAuthority, id: string, input: { starts_at: string; room: string; capacity: number }) {
  const starts = new Date(String(input.starts_at || ''));
  if (Number.isNaN(starts.getTime())) throw new HqError(400, 'Choose the slot start date and time.');
  if (starts.getTime() < Date.now() + 24 * 3_600_000) throw new HqError(400, 'Slots must start at least 24 hours from now, so students can book.');
  const capacity = Number(input.capacity);
  if (!Number.isInteger(capacity) || capacity <= 0) throw new HqError(400, 'Capacity must be a whole number above 0.');
  return tx(async (c) => {
    const p = await loadProgramme(c, id, true);
    assertScope(actor, p);
    if (p.stage === 'cancelled' || p.stage === 'completed' || p.stage === 'lab') throw new HqError(409, `Slots cannot be added once the programme is ${p.stage}.`);
    const gate = canCreateSlots(await stepState(c, id));
    if (!gate.ok) throw new HqError(409, `Slots open after: ${gate.missing.join('; ')}.`);
    const a = await c.query(`SELECT rooms FROM fellow_lab_audit WHERE programme_id=$1 AND pass ORDER BY submitted_at DESC LIMIT 1`, [id]);
    const rooms = json<Array<{ name: string; seats: number; working_machines: number }>>(a.rows?.[0]?.rooms, []);
    const room = rooms.find((r) => r.name.toLowerCase() === String(input.room || '').trim().toLowerCase());
    if (!room) throw new HqError(400, `Choose a room from the passed lab audit: ${rooms.map((r) => r.name).join(', ') || 'none'}.`);
    const usable = Math.min(room.seats, room.working_machines);
    if (capacity > usable) throw new HqError(400, `${room.name} has ${usable} working seats; capacity cannot be higher.`);
    const clash = await c.query(
      `SELECT 1 FROM fellow_slot WHERE programme_id=$1 AND lower(room)=lower($2) AND status <> 'cancelled'
         AND starts_at < $3::timestamptz + INTERVAL '180 minutes' AND starts_at > $3::timestamptz - INTERVAL '180 minutes' LIMIT 1`,
      [id, room.name, starts]
    );
    if (clash.rows?.length) throw new HqError(409, `${room.name} already has a slot within 3 hours of this time (150-minute test plus changeover).`);
    const ins = await c.query(`INSERT INTO fellow_slot (programme_id, starts_at, room, capacity, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING slot_id`, [
      id,
      starts,
      room.name,
      capacity,
      actor.userId,
    ]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'slot.create', object_type: 'programme', object_id: id, college_id: p.college_id, after: { slot_id: ins.rows[0].slot_id, starts_at: starts.toISOString(), room: room.name, capacity } }, c);
    await recomputeSlotsStep(c, p);
    return listSlotsRaw(c, id);
  });
}

export async function setSlotStatus(actor: HqAuthority, id: string, slotId: string, status: 'open' | 'closed' | 'cancelled', reason: string) {
  if (status !== 'open' && !reason.trim()) throw new HqError(400, 'Say why the slot is closing or being cancelled.');
  return tx(async (c) => {
    const p = await loadProgramme(c, id, true);
    assertScope(actor, p);
    const r = await c.query(`SELECT * FROM fellow_slot WHERE slot_id=$1 AND programme_id=$2 FOR UPDATE`, [slotId, id]);
    if (!r.rows?.length) throw new HqError(404, 'Slot not found');
    if (r.rows[0].status === 'cancelled') throw new HqError(409, 'A cancelled slot cannot be reopened. Create a new slot.');
    await c.query(`UPDATE fellow_slot SET status=$2 WHERE slot_id=$1`, [slotId, status]);
    let released = 0;
    if (status === 'cancelled') {
      const b = await c.query(`UPDATE fellow_booking SET status='cancelled', cancelled_at=NOW(), cancel_reason=$2 WHERE slot_id=$1 AND status='booked'`, [slotId, `Slot cancelled: ${reason}`]);
      released = b.rowCount || 0;
    }
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: `slot.${status}`, object_type: 'programme', object_id: id, college_id: p.college_id, after: { slot_id: slotId, released_bookings: released }, reason: reason || null }, c);
    await recomputeSlotsStep(c, p);
    return { slots: await listSlotsRaw(c, id), released };
  });
}

// ---------------------------------------------------------------------------
// Student side (public page, registration, booking)
// ---------------------------------------------------------------------------

export async function publicProgramme(slug: string) {
  const r = await getPool().query(`${PROGRAMME_SELECT} WHERE p.slug = $1`, [String(slug || '').toLowerCase()]);
  if (!r.rows?.length) return null;
  const p = toProgramme(r.rows[0]);
  if (p.stage === 'cancelled') return null;
  return {
    slug: p.slug,
    college_name: p.college_name,
    cohort_label: p.cohort_label,
    stage: p.stage,
    registration_open: registrationOpen(p.stage),
    test_date: p.test_date,
    lab_start: p.lab_start,
    lab_end: p.lab_end,
    intro: p.intro,
    fee_inr: p.fee_inr,
    branches: p.branches,
    programme_id: p.programme_id,
  };
}

async function programmeBySlug(c: Q, slug: string): Promise<ProgrammeRow> {
  const r = await c.query(`${PROGRAMME_SELECT} WHERE p.slug = $1`, [String(slug || '').toLowerCase()]);
  if (!r.rows?.length) throw new HqError(404, 'Programme not found');
  return toProgramme(r.rows[0]);
}

export async function myStatus(user: User, slug: string) {
  const c = getPool();
  const p = await programmeBySlug(c, slug);
  const e = await c.query(`SELECT * FROM fellow_enrolment WHERE programme_id=$1 AND user_id=$2`, [p.programme_id, user.id]);
  const req = await c.query(`SELECT status, decided_note, roll_no, created_at FROM fellow_enrol_request WHERE programme_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 1`, [
    p.programme_id,
    user.id,
  ]);
  const enrol = e.rows?.[0];
  let booking = null;
  if (enrol) {
    const b = await c.query(
      `SELECT k.booking_id, s.slot_id, s.starts_at, s.room FROM fellow_booking k JOIN fellow_slot s ON s.slot_id=k.slot_id WHERE k.enrol_id=$1 AND k.status='booked'`,
      [enrol.enrol_id]
    );
    if (b.rows?.length) booking = { booking_id: b.rows[0].booking_id, slot_id: b.rows[0].slot_id, starts_at: iso(b.rows[0].starts_at), room: b.rows[0].room };
  }
  return {
    enrolment: enrol ? { roll_no: enrol.roll_no, name: enrol.name, branch: enrol.branch, status: enrol.status, registered_at: iso(enrol.registered_at) } : null,
    request: !enrol && req.rows?.[0] ? { status: req.rows[0].status, note: req.rows[0].decided_note, roll_no: req.rows[0].roll_no } : null,
    booking,
  };
}

export async function register(user: User, slug: string, input: { roll_no: string; consent: boolean; name?: string; branch?: string }) {
  const roll = normRoll(input.roll_no);
  if (!roll || roll.length > 40) throw new HqError(400, 'Enter your university roll number.');
  if (input.consent !== true) throw new HqError(400, 'Read and accept the consent to register.');
  return tx(async (c) => {
    const p = await programmeBySlug(c, slug);
    if (!registrationOpen(p.stage)) throw new HqError(409, 'Registration is not open for this programme.');
    const mine = await c.query(`SELECT roll_no, status FROM fellow_enrolment WHERE programme_id=$1 AND user_id=$2`, [p.programme_id, user.id]);
    if (mine.rows?.length) throw new HqError(409, `You are already registered with roll number ${mine.rows[0].roll_no}.`);
    const r = await c.query(`SELECT * FROM fellow_enrolment WHERE programme_id=$1 AND roll_no=$2 FOR UPDATE`, [p.programme_id, roll]);
    const row = r.rows?.[0];
    const userEmail = String(user.email || '').toLowerCase();

    const queue = async (reason: string) => {
      const open = await c.query(`SELECT 1 FROM fellow_enrol_request WHERE programme_id=$1 AND user_id=$2 AND status='pending'`, [p.programme_id, user.id]);
      if (open.rows?.length) throw new HqError(409, 'Your registration is already waiting for your College Advisor.');
      const name = String(input.name || (user as any).name || '').trim().slice(0, 120);
      if (!name) throw new HqError(400, 'Enter your full name as in college records.');
      await c.query(
        `INSERT INTO fellow_enrol_request (programme_id, user_id, email, roll_no, name, branch, reason, consent_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [p.programme_id, user.id, userEmail, roll, name, String(input.branch || '').trim().toUpperCase().slice(0, 60) || null, reason, CONSENT_VERSION]
      );
      await c.query(
        `INSERT INTO fellow_alert (user_id, kind, title, object_type, object_id, college_id, severity) VALUES ($1,'enrol_request',$2,'programme',$3,$4,'info')`,
        [p.advisor_id, `Registration to check: ${roll} (${userEmail})`.slice(0, 300), p.programme_id, p.college_id]
      );
      return { status: 'pending' as const, message: `${reason} Your College Advisor will check it; you will see the result on this page.` };
    };

    if (!row || row.status === 'withdrawn') return queue('This roll number is not on the college list.');
    if (row.user_id) return queue('This roll number is already registered by another account.');
    if (row.email && row.email.toLowerCase() !== userEmail) {
      throw new HqError(409, `This roll number is listed with a different email. Sign in with your college email (${row.email.replace(/^(.).*(@.*)$/, '$1***$2')}) or ask your College Advisor.`);
    }
    if (!row.email) return queue('The college list has no email for this roll number, so it needs a check.');
    await c.query(
      `UPDATE fellow_enrolment SET status='registered', user_id=$2, consent_version=$3, consented_at=NOW(), registered_at=NOW(), updated_at=NOW() WHERE enrol_id=$1`,
      [row.enrol_id, user.id, CONSENT_VERSION]
    );
    await writeHqAudit({ actor_id: user.id, actor_email: userEmail, action: 'student.register', object_type: 'programme', object_id: p.programme_id, college_id: p.college_id, after: { roll_no: roll, consent: CONSENT_VERSION } }, c);
    return { status: 'registered' as const, message: 'You are registered. Book your entry test slot below.' };
  });
}

async function myEnrolment(c: Q, p: ProgrammeRow, user: User) {
  const e = await c.query(`SELECT enrol_id, status FROM fellow_enrolment WHERE programme_id=$1 AND user_id=$2 FOR UPDATE`, [p.programme_id, user.id]);
  const row = e.rows?.[0];
  if (!row || row.status !== 'registered') throw new HqError(403, 'Register first to book a test slot.');
  return row.enrol_id as string;
}

export async function openSlotsFor(user: User, slug: string) {
  const c = getPool();
  const p = await programmeBySlug(c, slug);
  const e = await c.query(`SELECT status FROM fellow_enrolment WHERE programme_id=$1 AND user_id=$2`, [p.programme_id, user.id]);
  if (e.rows?.[0]?.status !== 'registered') throw new HqError(403, 'Register first to see test slots.');
  const now = new Date();
  return (await listSlotsRaw(c, p.programme_id))
    .filter((s) => s.status === 'open' && new Date(s.starts_at).getTime() > now.getTime())
    .map((s) => ({ slot_id: s.slot_id, starts_at: s.starts_at, room: s.room, seats_left: Math.max(0, s.capacity - s.booked), bookable: bookingBlocker(s, now) === null }));
}

export async function book(user: User, slug: string, slotId: string) {
  return tx(async (c) => {
    const p = await programmeBySlug(c, slug);
    if (!registrationOpen(p.stage)) throw new HqError(409, 'Booking is not open for this programme.');
    const enrolId = await myEnrolment(c, p, user);
    const s = await c.query(`SELECT * FROM fellow_slot WHERE slot_id=$1 AND programme_id=$2 FOR UPDATE`, [slotId, p.programme_id]);
    if (!s.rows?.length) throw new HqError(404, 'Slot not found');
    const booked = await c.query(`SELECT COUNT(*) AS n FROM fellow_booking WHERE slot_id=$1 AND status='booked'`, [slotId]);
    const cur = await c.query(`SELECT booking_id, slot_id FROM fellow_booking WHERE enrol_id=$1 AND status='booked' FOR UPDATE`, [enrolId]);
    if (cur.rows?.[0]?.slot_id === slotId) throw new HqError(409, 'You already have this slot.');
    const blocker = bookingBlocker({ starts_at: s.rows[0].starts_at, status: s.rows[0].status, capacity: Number(s.rows[0].capacity), booked: Number(booked.rows[0].n) });
    if (blocker) throw new HqError(409, blocker);
    if (cur.rows?.length) {
      const old = await c.query(`SELECT starts_at FROM fellow_slot WHERE slot_id=$1`, [cur.rows[0].slot_id]);
      if (new Date(old.rows[0].starts_at).getTime() - Date.now() < 24 * 3_600_000) throw new HqError(409, 'Your current slot is less than 24 hours away and cannot be changed.');
      await c.query(`UPDATE fellow_booking SET status='cancelled', cancelled_at=NOW(), cancel_reason='Changed to another slot' WHERE booking_id=$1`, [cur.rows[0].booking_id]);
    }
    await c.query(`INSERT INTO fellow_booking (programme_id, slot_id, enrol_id) VALUES ($1,$2,$3)`, [p.programme_id, slotId, enrolId]);
    // Re-count inside the transaction: two students racing for the last seat cannot both win.
    const after = await c.query(`SELECT COUNT(*) AS n FROM fellow_booking WHERE slot_id=$1 AND status='booked'`, [slotId]);
    if (Number(after.rows[0].n) > Number(s.rows[0].capacity)) throw new HqError(409, 'This slot just filled up. Choose another slot.');
    await writeHqAudit({ actor_id: user.id, actor_email: user.email, action: 'student.book', object_type: 'programme', object_id: p.programme_id, college_id: p.college_id, after: { slot_id: slotId } }, c);
    return myStatus(user, slug);
  });
}

export async function cancelBooking(user: User, slug: string) {
  return tx(async (c) => {
    const p = await programmeBySlug(c, slug);
    const enrolId = await myEnrolment(c, p, user);
    const cur = await c.query(
      `SELECT k.booking_id, s.starts_at FROM fellow_booking k JOIN fellow_slot s ON s.slot_id=k.slot_id WHERE k.enrol_id=$1 AND k.status='booked' FOR UPDATE`,
      [enrolId]
    );
    if (!cur.rows?.length) throw new HqError(409, 'You have no booking to cancel.');
    if (new Date(cur.rows[0].starts_at).getTime() - Date.now() < 24 * 3_600_000) throw new HqError(409, 'Bookings cannot be cancelled within 24 hours of the slot. Contact your College Advisor.');
    await c.query(`UPDATE fellow_booking SET status='cancelled', cancelled_at=NOW(), cancel_reason='Cancelled by student' WHERE booking_id=$1`, [cur.rows[0].booking_id]);
    await writeHqAudit({ actor_id: user.id, actor_email: user.email, action: 'student.cancel_booking', object_type: 'programme', object_id: p.programme_id, college_id: p.college_id }, c);
    return myStatus(user, slug);
  });
}

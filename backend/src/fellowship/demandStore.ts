import crypto from 'crypto';
import { getPool } from '../db/client';
import { User, loadDb } from '../data/db';
import { JWT_SECRET } from '../middleware/auth';
import { HqAuthority, writeHqAudit } from './access';
import { HqError } from './store';
import { inCollegeScope } from './rules';
import { GRADE_LABEL, TRACK_LABEL } from './certify';
import {
  CTC_LABEL,
  EmployerStage,
  InterviewStatus,
  STAGE_LABEL,
  contactShared,
  demoSlots,
  interviewMoveError,
  isEmployerStage,
  isStale,
  outcomeTotals,
  stageMoveError,
  validateOutcome,
} from './demand';

/**
 * Fellowship HQ phase 6 — partners and demand (FELLOWSHIP_PORTAL_PLAN.md §4.11).
 *
 * Privacy rules (owner's E4 rules, consent text in programme.ts):
 *  - employers see only Fellows who opted in after certification, and only an
 *    anonymous card (a Fellow reference, track, grade, agent scores, capstone);
 *  - a name and email are shared only after the student accepts an interview;
 *  - outcomes count only once the student confirms them; public totals hide
 *    small numbers; pay is recorded in bands, never exact salaries.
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
const day = (v: any): string | null => (!v ? null : typeof v === 'string' ? v.slice(0, 10) : new Date(new Date(v).getTime() - new Date(v).getTimezoneOffset() * 60_000).toISOString().slice(0, 10));
const s = (v: unknown, max = 500) => String(v ?? '').trim().slice(0, max);

/** Anonymous, stable reference for a Fellow, shown to employers instead of a name. */
export const fellowRef = (enrolId: string) => `F-${crypto.createHmac('sha256', `fellow-ref|${JWT_SECRET || 'dev'}`).update(enrolId).digest('hex').slice(0, 8).toUpperCase()}`;

async function programmeFor(c: Q, actor: HqAuthority, id: string) {
  const r = await c.query(`SELECT * FROM fellow_programme WHERE programme_id=$1`, [id]);
  if (!r.rows?.length || !inCollegeScope(actor, r.rows[0].college_id)) throw new HqError(404, 'Programme not found');
  return r.rows[0];
}

/** Approved recruiters from the existing verification (lib/talentSearch). */
function recruiterById(id: string | null) {
  if (!id) return null;
  const r = (loadDb().recruiters || []).find((x: any) => x.id === id);
  return r || null;
}
const isVerified = (recruiterId: string | null) => recruiterById(recruiterId)?.status === 'approved';

// ---------------------------------------------------------------------------
// Employer CRM
// ---------------------------------------------------------------------------

function employerView(r: any) {
  return {
    employer_id: r.employer_id,
    name: r.name,
    website: r.website,
    stage: r.stage as EmployerStage,
    stage_label: STAGE_LABEL[r.stage as EmployerStage],
    owner_email: r.owner_email,
    contact_name: r.contact_name,
    contact_email: r.contact_email,
    roles: r.roles,
    tracks: typeof r.tracks === 'string' ? JSON.parse(r.tracks) : r.tracks || [],
    verified: isVerified(r.recruiter_id),
    recruiter_company: recruiterById(r.recruiter_id)?.company || null,
    last_activity: iso(r.last_activity),
    stale: isStale(new Date(r.last_activity), r.stage),
  };
}

export async function listEmployers() {
  const r = await getPool().query(`SELECT * FROM fellow_employer ORDER BY CASE stage WHEN 'lost' THEN 1 ELSE 0 END, last_activity DESC LIMIT 500`);
  const rows = (r.rows || []).map(employerView);
  const counts: Record<string, number> = {};
  for (const x of rows) counts[x.stage] = (counts[x.stage] || 0) + 1;
  return { employers: rows, counts, stages: Object.entries(STAGE_LABEL).map(([key, label]) => ({ key, label })) };
}

export async function createEmployer(actor: HqAuthority, input: any) {
  const name = s(input?.name, 160);
  if (name.length < 2) throw new HqError(400, 'Give the company name.');
  const website = s(input?.website, 300);
  if (website && !/^https?:\/\/\S+\.\S+/.test(website)) throw new HqError(400, 'The website must be a full address (https://…).');
  return tx(async (c) => {
    const r = await c.query(
      `INSERT INTO fellow_employer (name, website, owner_id, owner_email, contact_name, contact_email, roles) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [name, website, actor.userId, actor.email, s(input?.contact_name, 120), s(input?.contact_email, 200).toLowerCase(), s(input?.roles, 500)]
    );
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'employer.create', object_type: 'employer', object_id: r.rows[0].employer_id, after: { name } }, c);
    return employerView(r.rows[0]);
  });
}

async function employerFor(c: Q, id: string, lock = false) {
  const r = await c.query(`SELECT * FROM fellow_employer WHERE employer_id=$1 ${lock ? 'FOR UPDATE' : ''}`, [id]);
  if (!r.rows?.length) throw new HqError(404, 'Employer not found');
  return r.rows[0];
}

export async function employerDetail(id: string) {
  const c = getPool();
  const e = await employerFor(c, id);
  const acts = (await c.query(`SELECT * FROM fellow_employer_activity WHERE employer_id=$1 ORDER BY created_at DESC LIMIT 100`, [id])).rows || [];
  const iv = (await c.query(`SELECT i.*, m.name AS employer_name, e.name, e.email FROM fellow_interview i JOIN fellow_employer m ON m.employer_id=i.employer_id JOIN fellow_enrolment e ON e.enrol_id=i.enrol_id WHERE i.employer_id=$1 ORDER BY i.created_at DESC`, [id])).rows || [];
  return {
    employer: employerView(e),
    activities: acts.map((a: any) => ({ kind: a.kind, text: a.text, actor_email: a.actor_email, created_at: iso(a.created_at) })),
    interviews: iv.map(interviewView),
  };
}

/** Linking a verified recruiter account: by the recruiter's work email. */
export async function updateEmployer(actor: HqAuthority, id: string, input: any) {
  return tx(async (c) => {
    const e = await employerFor(c, id, true);
    let recruiterId = e.recruiter_id;
    if (input?.recruiter_email !== undefined) {
      const email = s(input.recruiter_email, 200).toLowerCase();
      if (!email) recruiterId = null;
      else {
        const db = loadDb();
        const users = new Map((db.users || []).map((u: any) => [u.id, String(u.email || '').toLowerCase()]));
        const r = (db.recruiters || []).find((x: any) => String(x.work_email || '').toLowerCase() === email || users.get(x.user_id) === email);
        if (!r) throw new HqError(404, 'No recruiter account uses that email. Ask them to apply as a recruiter first.');
        if (r.status !== 'approved') throw new HqError(409, `That recruiter account is ${r.status}, not verified yet.`);
        recruiterId = r.id;
      }
    }
    const tracks = Array.isArray(input?.tracks) ? input.tracks.filter((t: any) => ['standard', 'development', 'fde'].includes(t)) : typeof e.tracks === 'string' ? JSON.parse(e.tracks) : e.tracks;
    await c.query(
      `UPDATE fellow_employer SET website=$2, contact_name=$3, contact_email=$4, roles=$5, tracks=$6, recruiter_id=$7 WHERE employer_id=$1`,
      [id, input?.website !== undefined ? s(input.website, 300) : e.website, input?.contact_name !== undefined ? s(input.contact_name, 120) : e.contact_name, input?.contact_email !== undefined ? s(input.contact_email, 200).toLowerCase() : e.contact_email, input?.roles !== undefined ? s(input.roles, 500) : e.roles, JSON.stringify(tracks), recruiterId]
    );
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'employer.update', object_type: 'employer', object_id: id, before: { recruiter_id: e.recruiter_id }, after: { recruiter_id: recruiterId } }, c);
    return employerView((await c.query(`SELECT * FROM fellow_employer WHERE employer_id=$1`, [id])).rows[0]);
  });
}

export async function moveEmployerStage(actor: HqAuthority, id: string, to: string, reason: string) {
  if (!isEmployerStage(to)) throw new HqError(400, 'Unknown stage.');
  return tx(async (c) => {
    const e = await employerFor(c, id, true);
    const why = stageMoveError(e.stage, to, isVerified(e.recruiter_id), reason);
    if (why) throw new HqError(409, why);
    await c.query(`UPDATE fellow_employer SET stage=$2, last_activity=NOW(), stale_alerted=NULL WHERE employer_id=$1`, [id, to]);
    await c.query(`INSERT INTO fellow_employer_activity (employer_id, kind, text, actor_id, actor_email) VALUES ($1,'stage',$2,$3,$4)`, [id, `${STAGE_LABEL[e.stage as EmployerStage]} → ${STAGE_LABEL[to]}${reason.trim() ? `: ${reason.trim()}` : ''}`, actor.userId, actor.email]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'employer.stage', object_type: 'employer', object_id: id, before: { stage: e.stage }, after: { stage: to }, reason: reason || null }, c);
    return { stage: to };
  });
}

export async function addEmployerActivity(actor: HqAuthority, id: string, kind: string, text: string) {
  if (!['note', 'call', 'email', 'meeting', 'brief'].includes(kind)) throw new HqError(400, 'Choose note, call, email, meeting or brief.');
  if (text.trim().length < 3) throw new HqError(400, 'Write what happened.');
  return tx(async (c) => {
    await employerFor(c, id, true);
    await c.query(`INSERT INTO fellow_employer_activity (employer_id, kind, text, actor_id, actor_email) VALUES ($1,$2,$3,$4,$5)`, [id, kind, text.trim().slice(0, 3000), actor.userId, actor.email]);
    await c.query(`UPDATE fellow_employer SET last_activity=NOW(), stale_alerted=NULL WHERE employer_id=$1`, [id]);
    return { ok: true };
  });
}

/** Stale employers alert their owner once per stale spell. */
export async function alertStaleEmployers(now = new Date()): Promise<number> {
  const c = getPool();
  const r = (await c.query(`SELECT * FROM fellow_employer WHERE stage <> 'lost' AND stale_alerted IS NULL`)).rows || [];
  let n = 0;
  for (const e of r) {
    if (!isStale(new Date(e.last_activity), e.stage, now)) continue;
    await c.query(`INSERT INTO fellow_alert (user_id, kind, title, object_type, object_id, severity) VALUES ($1,'employer_stale',$2,'employer',$3,'warning')`, [e.owner_id, `No activity with ${e.name} for two weeks`, e.employer_id]);
    await c.query(`UPDATE fellow_employer SET stale_alerted=$2 WHERE employer_id=$1`, [e.employer_id, now]);
    n++;
  }
  return n;
}

// ---------------------------------------------------------------------------
// The anonymous pool of Fellows who opted in
// ---------------------------------------------------------------------------

async function pool(c: Q, pid: string) {
  const certs = (await c.query(`SELECT f.*, e.name, e.email FROM fellow_certificate f JOIN fellow_enrolment e ON e.enrol_id=f.enrol_id WHERE f.programme_id=$1 AND f.status='active' AND f.demand_opt_in`, [pid])).rows || [];
  const db = loadDb();
  return certs.map((f: any) => {
    const cert = (db.certificates || []).find((k: any) => k.serial === f.serial);
    return {
      ref: fellowRef(f.enrol_id),
      enrol_id: f.enrol_id,
      track: f.track,
      track_label: TRACK_LABEL[f.track] || f.track,
      grade: GRADE_LABEL[f.grade as keyof typeof GRADE_LABEL] || f.grade,
      evidence: (cert?.skills || []).filter((x: string) => !/^Grade:/.test(x)),
      capstone: cert?.project_title || null,
    };
  });
}

// ---------------------------------------------------------------------------
// Demo Day, interviews, outcomes (per programme)
// ---------------------------------------------------------------------------

function interviewView(i: any) {
  const shared = contactShared(i.status as InterviewStatus);
  return {
    interview_id: i.interview_id,
    employer_id: i.employer_id,
    employer_name: i.employer_name,
    fellow: fellowRef(i.enrol_id),
    role: i.role,
    proposed_at: iso(i.proposed_at),
    status: i.status,
    note: i.note,
    // Contact details only after the student says yes.
    contact: shared ? { name: i.name, email: i.email } : null,
    created_at: iso(i.created_at),
  };
}

export async function demandOverview(actor: HqAuthority, pid: string) {
  const c = getPool();
  const p = await programmeFor(c, actor, pid);
  const fellows = await pool(c, pid);
  const demos = (await c.query(`SELECT * FROM fellow_demo_day WHERE programme_id=$1 ORDER BY starts_at DESC`, [pid])).rows || [];
  const out = [];
  for (const d of demos) {
    const slots = (await c.query(`SELECT * FROM fellow_demo_slot WHERE demo_id=$1 ORDER BY slot_at`, [d.demo_id])).rows || [];
    const inv = (await c.query(`SELECT v.*, e.name FROM fellow_demo_invite v JOIN fellow_employer e ON e.employer_id=v.employer_id WHERE v.demo_id=$1 ORDER BY e.name`, [d.demo_id])).rows || [];
    out.push({
      demo_id: d.demo_id,
      title: d.title,
      starts_at: iso(d.starts_at),
      venue: d.venue,
      status: d.status,
      slots: slots.map((x: any) => ({ slot_id: x.slot_id, slot_at: iso(x.slot_at), fellow: x.enrol_id ? fellowRef(x.enrol_id) : null, project_title: x.project_title, project_url: x.enrol_id ? x.project_url : '' })),
      invites: inv.map((v: any) => ({ employer_id: v.employer_id, name: v.name, status: v.status })),
    });
  }
  const iv = (await c.query(`SELECT i.*, m.name AS employer_name, e.name, e.email FROM fellow_interview i JOIN fellow_employer m ON m.employer_id=i.employer_id JOIN fellow_enrolment e ON e.enrol_id=i.enrol_id WHERE i.programme_id=$1 ORDER BY i.created_at DESC LIMIT 300`, [pid])).rows || [];
  const oc = (await c.query(`SELECT * FROM fellow_outcome WHERE programme_id=$1 ORDER BY created_at DESC`, [pid])).rows || [];
  const certified = Number((await c.query(`SELECT COUNT(*) AS n FROM fellow_certificate WHERE programme_id=$1 AND status='active'`, [pid])).rows[0].n);
  return {
    fellows: fellows.map(({ enrol_id, ...rest }: any) => rest),
    demo_days: out,
    interviews: iv.map(interviewView),
    outcomes: oc.map((o: any) => ({ outcome_id: o.outcome_id, fellow: fellowRef(o.enrol_id), kind: o.kind, employer_name: o.employer_name, ctc_band: o.ctc_band, ctc_label: o.ctc_band ? CTC_LABEL[o.ctc_band as keyof typeof CTC_LABEL] : null, gig_value_inr: o.gig_value_inr === null ? null : Number(o.gig_value_inr), occurred_on: day(o.occurred_on), status: o.status, reporter_kind: o.reporter_kind })),
    totals: outcomeTotals(oc.map(toOutcomeRow), certified, false),
    public_totals: outcomeTotals(oc.map(toOutcomeRow), certified, true),
    outcomes_published_at: iso(p.outcomes_published_at),
    lab_over: !!p.lab_end && new Date().toISOString().slice(0, 10) > day(p.lab_end)!,
    ctc_bands: Object.entries(CTC_LABEL).map(([key, label]) => ({ key, label })),
  };
}
const toOutcomeRow = (o: any) => ({ enrol_id: o.enrol_id, kind: o.kind, ctc_band: o.ctc_band, gig_value_inr: o.gig_value_inr === null ? null : Number(o.gig_value_inr), confirmed: o.status === 'confirmed' });

export async function createDemoDay(actor: HqAuthority, pid: string, input: any) {
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const title = s(input?.title, 160) || `Demo Day · ${p.cohort_label}`;
    const starts = new Date(String(input?.starts_at || ''));
    if (Number.isNaN(starts.getTime()) || starts.getTime() < Date.now()) throw new HqError(400, 'Choose a start time in the future.');
    const minutes = Math.max(10, Math.min(60, Number(input?.slot_minutes) || 15));
    const count = Math.max(1, Math.min(200, Number(input?.slots) || 0));
    if (!Number(input?.slots)) throw new HqError(400, 'How many student slots?');
    const d = await c.query(`INSERT INTO fellow_demo_day (programme_id, title, starts_at, venue, slot_minutes, created_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING demo_id`, [pid, title, starts, s(input?.venue, 300), minutes, actor.userId]);
    for (const at of demoSlots(starts, count, minutes)) await c.query(`INSERT INTO fellow_demo_slot (demo_id, slot_at) VALUES ($1,$2)`, [d.rows[0].demo_id, at]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'demo_day.create', object_type: 'programme', object_id: pid, college_id: p.college_id, after: { demo_id: d.rows[0].demo_id, slots: count } }, c);
    return { demo_id: d.rows[0].demo_id };
  });
}

async function demoFor(c: Q, pid: string, demoId: string) {
  const d = (await c.query(`SELECT * FROM fellow_demo_day WHERE demo_id=$1 AND programme_id=$2`, [demoId, pid])).rows?.[0];
  if (!d) throw new HqError(404, 'Demo Day not found');
  return d;
}

export async function inviteEmployer(actor: HqAuthority, pid: string, demoId: string, employerId: string, status = 'invited') {
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const d = await demoFor(c, pid, demoId);
    if (d.status !== 'scheduled') throw new HqError(409, 'This Demo Day is not open.');
    const e = await employerFor(c, employerId);
    if (!isVerified(e.recruiter_id)) throw new HqError(409, 'Only employers with a verified recruiter account can be invited.');
    if (e.stage === 'lost') throw new HqError(409, 'This employer is marked lost.');
    if (!['invited', 'attending', 'declined'].includes(status)) throw new HqError(400, 'Unknown invite status.');
    await c.query(`INSERT INTO fellow_demo_invite (demo_id, employer_id, status) VALUES ($1,$2,$3) ON CONFLICT (demo_id, employer_id) DO UPDATE SET status=$3`, [demoId, employerId, status]);
    await c.query(`UPDATE fellow_employer SET last_activity=NOW(), stale_alerted=NULL WHERE employer_id=$1`, [employerId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'demo_day.invite', object_type: 'programme', object_id: pid, college_id: p.college_id, after: { demo_id: demoId, employer_id: employerId, status } }, c);
    return { ok: true };
  });
}

export async function requestInterview(actor: HqAuthority, pid: string, input: any) {
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const e = await employerFor(c, s(input?.employer_id, 64));
    if (!isVerified(e.recruiter_id)) throw new HqError(409, 'Only employers with a verified recruiter account can ask for interviews.');
    if (e.stage === 'lost') throw new HqError(409, 'This employer is marked lost.');
    const fellows = await pool(c, pid);
    const f = fellows.find((x: any) => x.ref === s(input?.fellow, 20).toUpperCase());
    if (!f) throw new HqError(404, 'That Fellow is not in the pool (only certified Fellows who opted in can be asked).');
    const role = s(input?.role, 160);
    if (role.length < 3) throw new HqError(400, 'Name the role.');
    const at = new Date(String(input?.proposed_at || ''));
    if (Number.isNaN(at.getTime()) || at.getTime() < Date.now()) throw new HqError(400, 'Propose a time in the future.');
    const r = await c.query(
      `INSERT INTO fellow_interview (employer_id, enrol_id, programme_id, demo_id, role, proposed_at, note, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING interview_id`,
      [e.employer_id, f.enrol_id, pid, s(input?.demo_id, 64) || null, role, at, s(input?.note, 1000), actor.userId]
    );
    await c.query(`UPDATE fellow_employer SET last_activity=NOW(), stale_alerted=NULL WHERE employer_id=$1`, [e.employer_id]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'interview.request', object_type: 'programme', object_id: pid, college_id: p.college_id, after: { interview_id: r.rows[0].interview_id, employer: e.name, fellow: f.ref } }, c);
    return { interview_id: r.rows[0].interview_id };
  });
}

export async function staffInterviewMove(actor: HqAuthority, pid: string, interviewId: string, to: string) {
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const i = (await c.query(`SELECT * FROM fellow_interview WHERE interview_id=$1 AND programme_id=$2 FOR UPDATE`, [interviewId, pid])).rows?.[0];
    if (!i) throw new HqError(404, 'Interview not found');
    const why = interviewMoveError(i.status, to as InterviewStatus, 'staff');
    if (why) throw new HqError(409, why);
    await c.query(`UPDATE fellow_interview SET status=$2, decided_at=NOW() WHERE interview_id=$1`, [interviewId, to]);
    // A held interview is an outcome; the student still confirms it.
    if (to === 'done') {
      const e = await employerFor(c, i.employer_id);
      await c.query(`INSERT INTO fellow_outcome (enrol_id, programme_id, kind, employer_id, employer_name, occurred_on, reported_by, reporter_kind) VALUES ($1,$2,'interview',$3,$4,$5,$6,'staff')`, [i.enrol_id, pid, e.employer_id, e.name, new Date(i.proposed_at).toISOString().slice(0, 10), actor.userId]);
    }
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'interview.update', object_type: 'programme', object_id: pid, college_id: p.college_id, before: { status: i.status }, after: { interview_id: interviewId, status: to } }, c);
    return { status: to };
  });
}

/** Staff log an offer, gig or joining they heard about; the student confirms it. */
export async function staffLogOutcome(actor: HqAuthority, pid: string, input: any) {
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const why = validateOutcome(input);
    if (why) throw new HqError(400, why);
    const certs = (await c.query(`SELECT enrol_id FROM fellow_certificate WHERE programme_id=$1 AND status='active'`, [pid])).rows || [];
    const target = certs.find((x: any) => fellowRef(x.enrol_id) === s(input?.fellow, 20).toUpperCase());
    if (!target) throw new HqError(404, 'No certified Fellow with that reference in this programme.');
    const r = await c.query(
      `INSERT INTO fellow_outcome (enrol_id, programme_id, kind, employer_name, ctc_band, gig_value_inr, occurred_on, reported_by, reporter_kind) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'staff') RETURNING outcome_id`,
      [target.enrol_id, pid, input.kind, s(input.employer_name, 160), input.ctc_band || null, input.gig_value_inr ? Number(input.gig_value_inr) : null, String(input.occurred_on).slice(0, 10), actor.userId]
    );
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'outcome.log', object_type: 'programme', object_id: pid, college_id: p.college_id, after: { outcome_id: r.rows[0].outcome_id, kind: input.kind } }, c);
    return { outcome_id: r.rows[0].outcome_id };
  });
}

/** Publishing totals is the programme head's call, after the lab ends. */
export async function publishOutcomes(actor: HqAuthority, pid: string, on: boolean) {
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    if (on && !(p.lab_end && new Date().toISOString().slice(0, 10) > day(p.lab_end)!)) throw new HqError(409, 'Outcomes are published only after the cohort ends.');
    await c.query(`UPDATE fellow_programme SET outcomes_published_at=$2 WHERE programme_id=$1`, [pid, on ? new Date() : null]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: on ? 'outcomes.publish' : 'outcomes.unpublish', object_type: 'programme', object_id: pid, college_id: p.college_id }, c);
    return { published: on };
  });
}

/** Public: totals for cohorts whose outcomes are published. Small numbers hidden. */
export async function publicOutcomes() {
  const c = getPool();
  const ps = (await c.query(`SELECT p.programme_id, p.cohort_label, p.lab_end, p.outcomes_published_at, pc.name AS college FROM fellow_programme p LEFT JOIN placement_college pc ON pc.college_id=p.college_id WHERE p.outcomes_published_at IS NOT NULL ORDER BY p.lab_end DESC`)).rows || [];
  const out = [];
  for (const p of ps) {
    const oc = (await c.query(`SELECT * FROM fellow_outcome WHERE programme_id=$1`, [p.programme_id])).rows || [];
    const certified = Number((await c.query(`SELECT COUNT(*) AS n FROM fellow_certificate WHERE programme_id=$1 AND status='active'`, [p.programme_id])).rows[0].n);
    out.push({ college: p.college || null, cohort: p.cohort_label, ended: day(p.lab_end), published_at: iso(p.outcomes_published_at), totals: outcomeTotals(oc.map(toOutcomeRow), certified, true) });
  }
  return { cohorts: out, note: 'Counts are students who confirmed the outcome themselves. Numbers under 5 are hidden.' };
}

// ---------------------------------------------------------------------------
// Student side
// ---------------------------------------------------------------------------

async function studentContext(c: Q, user: User, slug: string) {
  const p = (await c.query(`SELECT * FROM fellow_programme WHERE slug=$1`, [String(slug || '').toLowerCase()])).rows?.[0];
  if (!p) throw new HqError(404, 'Programme not found');
  const e = (await c.query(`SELECT * FROM fellow_enrolment WHERE programme_id=$1 AND user_id=$2 AND status='registered'`, [p.programme_id, user.id])).rows?.[0];
  if (!e) throw new HqError(403, 'You are not registered in this programme.');
  const f = (await c.query(`SELECT * FROM fellow_certificate WHERE enrol_id=$1 AND status='active'`, [e.enrol_id])).rows?.[0] || null;
  return { p, e, f };
}

export async function myDemand(user: User, slug: string) {
  const c = getPool();
  const { p, e, f } = await studentContext(c, user, slug);
  const demos = f?.demand_opt_in ? (await c.query(`SELECT * FROM fellow_demo_day WHERE programme_id=$1 AND status='scheduled' AND starts_at > NOW() - INTERVAL '1 day' ORDER BY starts_at`, [p.programme_id])).rows || [] : [];
  const demoOut = [];
  for (const d of demos) {
    const slots = (await c.query(`SELECT * FROM fellow_demo_slot WHERE demo_id=$1 ORDER BY slot_at`, [d.demo_id])).rows || [];
    const mine = slots.find((x: any) => x.enrol_id === e.enrol_id);
    demoOut.push({ demo_id: d.demo_id, title: d.title, starts_at: iso(d.starts_at), venue: d.venue, my_slot: mine ? { slot_id: mine.slot_id, slot_at: iso(mine.slot_at), project_title: mine.project_title } : null, free: slots.filter((x: any) => !x.enrol_id).map((x: any) => ({ slot_id: x.slot_id, slot_at: iso(x.slot_at) })) });
  }
  const iv = (await c.query(`SELECT i.*, m.name AS employer_name FROM fellow_interview i JOIN fellow_employer m ON m.employer_id=i.employer_id WHERE i.enrol_id=$1 ORDER BY i.created_at DESC`, [e.enrol_id])).rows || [];
  const oc = (await c.query(`SELECT * FROM fellow_outcome WHERE enrol_id=$1 ORDER BY created_at DESC`, [e.enrol_id])).rows || [];
  return {
    certified: !!f,
    opted_in: !!f?.demand_opt_in,
    fellow_ref: f ? fellowRef(e.enrol_id) : null,
    demo_days: demoOut,
    interviews: iv.map((i: any) => ({ interview_id: i.interview_id, employer_name: i.employer_name, role: i.role, proposed_at: iso(i.proposed_at), status: i.status, note: i.note })),
    outcomes: oc.map((o: any) => ({ outcome_id: o.outcome_id, kind: o.kind, employer_name: o.employer_name, ctc_label: o.ctc_band ? CTC_LABEL[o.ctc_band as keyof typeof CTC_LABEL] : null, gig_value_inr: o.gig_value_inr === null ? null : Number(o.gig_value_inr), occurred_on: day(o.occurred_on), status: o.status, reporter_kind: o.reporter_kind })),
    ctc_bands: Object.entries(CTC_LABEL).map(([key, label]) => ({ key, label })),
  };
}

export async function bookDemoSlot(user: User, slug: string, slotId: string, projectTitle: string, projectUrl: string) {
  return tx(async (c) => {
    const { p, e, f } = await studentContext(c, user, slug);
    if (!f) throw new HqError(403, 'Demo Day slots are for certified Fellows.');
    if (!f.demand_opt_in) throw new HqError(409, 'Turn on “Show my Fellow card to verified employers” first.');
    const slot = (await c.query(`SELECT s.*, d.programme_id, d.status FROM fellow_demo_slot s JOIN fellow_demo_day d ON d.demo_id=s.demo_id WHERE s.slot_id=$1 FOR UPDATE`, [slotId])).rows?.[0];
    if (!slot || slot.programme_id !== p.programme_id || slot.status !== 'scheduled') throw new HqError(404, 'Slot not found.');
    if (slot.enrol_id) throw new HqError(409, 'Someone just took that slot. Pick another.');
    if (projectTitle.trim().length < 3) throw new HqError(400, 'Name the project you will demo.');
    if (projectUrl && !/^https:\/\/\S+$/.test(projectUrl)) throw new HqError(400, 'The project link must start with https://');
    if ((await c.query(`SELECT 1 FROM fellow_demo_slot WHERE demo_id=$1 AND enrol_id=$2`, [slot.demo_id, e.enrol_id])).rows?.length) throw new HqError(409, 'You already have a slot on this Demo Day. Cancel it first to move.');
    await c.query(`UPDATE fellow_demo_slot SET enrol_id=$2, project_title=$3, project_url=$4, booked_at=NOW() WHERE slot_id=$1`, [slotId, e.enrol_id, projectTitle.trim().slice(0, 160), projectUrl.trim().slice(0, 500)]);
    return { ok: true };
  });
}

export async function cancelDemoSlot(user: User, slug: string, slotId: string) {
  return tx(async (c) => {
    const { e } = await studentContext(c, user, slug);
    const r = await c.query(`UPDATE fellow_demo_slot SET enrol_id=NULL, project_title='', project_url='', booked_at=NULL WHERE slot_id=$1 AND enrol_id=$2`, [slotId, e.enrol_id]);
    if (!r.rowCount) throw new HqError(404, 'You do not hold that slot.');
    return { ok: true };
  });
}

export async function studentInterviewDecide(user: User, slug: string, interviewId: string, accept: boolean) {
  return tx(async (c) => {
    const { e } = await studentContext(c, user, slug);
    const i = (await c.query(`SELECT * FROM fellow_interview WHERE interview_id=$1 AND enrol_id=$2 FOR UPDATE`, [interviewId, e.enrol_id])).rows?.[0];
    if (!i) throw new HqError(404, 'Interview request not found.');
    const to: InterviewStatus = accept ? 'accepted' : 'declined';
    const why = interviewMoveError(i.status, to, 'student');
    if (why) throw new HqError(409, why);
    await c.query(`UPDATE fellow_interview SET status=$2, decided_at=NOW() WHERE interview_id=$1`, [interviewId, to]);
    return { status: to };
  });
}

export async function studentReportOutcome(user: User, slug: string, input: any) {
  return tx(async (c) => {
    const { p, e, f } = await studentContext(c, user, slug);
    if (!f) throw new HqError(403, 'Outcomes are logged for certified Fellows.');
    const why = validateOutcome(input);
    if (why) throw new HqError(400, why);
    // A student's own report is their confirmation.
    const r = await c.query(
      `INSERT INTO fellow_outcome (enrol_id, programme_id, kind, employer_name, ctc_band, gig_value_inr, occurred_on, reported_by, reporter_kind, status, confirmed_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'student','confirmed',NOW()) RETURNING outcome_id`,
      [e.enrol_id, p.programme_id, input.kind, s(input.employer_name, 160), input.ctc_band || null, input.gig_value_inr ? Number(input.gig_value_inr) : null, String(input.occurred_on).slice(0, 10), user.id]
    );
    return { outcome_id: r.rows[0].outcome_id };
  });
}

export async function studentConfirmOutcome(user: User, slug: string, outcomeId: string, confirm: boolean) {
  return tx(async (c) => {
    const { e } = await studentContext(c, user, slug);
    const o = (await c.query(`SELECT * FROM fellow_outcome WHERE outcome_id=$1 AND enrol_id=$2 FOR UPDATE`, [outcomeId, e.enrol_id])).rows?.[0];
    if (!o) throw new HqError(404, 'Outcome not found.');
    if (o.status !== 'pending') throw new HqError(409, `This outcome is already ${o.status}.`);
    await c.query(`UPDATE fellow_outcome SET status=$2, confirmed_at=NOW() WHERE outcome_id=$1`, [outcomeId, confirm ? 'confirmed' : 'disputed']);
    return { status: confirm ? 'confirmed' : 'disputed' };
  });
}

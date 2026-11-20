import { getPool } from '../db/client';
import { HqAuthority, findUserByEmail, writeHqAudit } from './access';
import { HqError } from './store';
import { inCollegeScope } from './rules';
import { HIRING_STAGES, HiringStage, MENTOR_CAPACITY, OVERLOAD_PCT, TRAINING_KINDS, TRIAL_PASS, hiringMoveError, loadPct } from './ops';

/**
 * Fellowship HQ phase 8 — people (FELLOWSHIP_PORTAL_PLAN.md §4.13): mentor and
 * TA load across colleges (110% flagged), the hiring pipeline (applied →
 * screened → trial lesson → hired) and training records (onboarding,
 * facilitator credential, calibration attendance).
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
const str = (v: unknown, max = 500) => String(v ?? '').trim().slice(0, max);

// ---------------------------------------------------------------------------
// Load
// ---------------------------------------------------------------------------

export async function teamLoad(actor: HqAuthority) {
  const c = getPool();
  const pods = (await c.query(
    `SELECT pd.pod_id, pd.name, pd.track, pd.mentor_id, pd.mentor_email, pd.ta_id, pd.ta_email, p.programme_id, p.cohort_label, p.college_id, pc.name AS college,
            (SELECT COUNT(*) FROM fellow_pod_member m WHERE m.pod_id=pd.pod_id) AS students
       FROM fellow_pod pd JOIN fellow_programme p ON p.programme_id=pd.programme_id LEFT JOIN placement_college pc ON pc.college_id=p.college_id
      WHERE p.stage NOT IN ('completed','cancelled')`
  )).rows || [];
  const scoped = pods.filter((x: any) => inCollegeScope(actor, x.college_id));
  const people = new Map<string, any>();
  const get = (id: string, email: string, role: string) => {
    if (!people.has(id)) people.set(id, { user_id: id, email, roles: new Set<string>(), pods: [], students: 0, open_reviews: 0, second_marks: 0, vivas: 0 });
    const x = people.get(id);
    x.roles.add(role);
    return x;
  };
  for (const pd of scoped) {
    for (const [id, email, role] of [[pd.mentor_id, pd.mentor_email, 'mentor'], [pd.ta_id, pd.ta_email, 'ta']] as const) {
      if (!id) continue;
      const x = get(id, email || '', role);
      x.pods.push({ pod: pd.name, track: pd.track, college: pd.college, cohort: pd.cohort_label, students: Number(pd.students) });
      if (role === 'mentor') x.students += Number(pd.students);
    }
  }
  // Open reviews for mentors: submissions in their pods with no signed grade, plus vivas to hold.
  const mentorIds = [...people.values()].filter((x) => x.roles.has('mentor')).map((x) => x.user_id);
  if (mentorIds.length) {
    const ungraded = (await c.query(
      `SELECT pd.mentor_id, COUNT(*) AS n FROM fellow_submission s JOIN fellow_pod_member m ON m.enrol_id=s.enrol_id JOIN fellow_pod pd ON pd.pod_id=m.pod_id JOIN fellow_milestone ms ON ms.milestone_id=s.milestone_id
        WHERE pd.mentor_id = ANY($1::text[]) AND ms.released_at IS NULL AND NOT EXISTS (SELECT 1 FROM fellow_grade g WHERE g.submission_id=s.submission_id AND g.kind='primary') GROUP BY pd.mentor_id`,
      [mentorIds]
    )).rows || [];
    const vivas = (await c.query(
      `SELECT pd.mentor_id, COUNT(*) AS n FROM fellow_viva v JOIN fellow_submission s ON s.submission_id=v.submission_id JOIN fellow_pod_member m ON m.enrol_id=s.enrol_id JOIN fellow_pod pd ON pd.pod_id=m.pod_id
        WHERE pd.mentor_id = ANY($1::text[]) AND v.score IS NULL GROUP BY pd.mentor_id`,
      [mentorIds]
    )).rows || [];
    const seconds = (await c.query(
      `SELECT d.second_grader_id AS mentor_id, COUNT(*) AS n FROM fellow_double_mark d WHERE d.second_grader_id = ANY($1::text[]) AND NOT EXISTS (SELECT 1 FROM fellow_grade g WHERE g.submission_id=d.submission_id AND g.kind='second') GROUP BY d.second_grader_id`,
      [mentorIds]
    )).rows || [];
    for (const r of ungraded) people.get(r.mentor_id).open_reviews += Number(r.n);
    for (const r of vivas) people.get(r.mentor_id).vivas += Number(r.n);
    for (const r of seconds) if (people.get(r.mentor_id)) people.get(r.mentor_id).second_marks += Number(r.n);
  }
  const ids = [...people.keys()];
  const training = ids.length ? (await c.query(`SELECT user_id, kind, MAX(held_on) AS last FROM fellow_training WHERE user_id = ANY($1::text[]) GROUP BY user_id, kind`, [ids])).rows || [] : [];
  const rows = [...people.values()].map((x) => {
    const reviews = x.open_reviews + x.vivas + x.second_marks;
    const pct = x.roles.has('mentor') ? loadPct(x.students, reviews) : Math.round((x.pods.reduce((a: number, p: any) => a + p.students, 0) / (MENTOR_CAPACITY.students * 1.5)) * 100);
    const t = (k: string) => day(training.find((r: any) => r.user_id === x.user_id && r.kind === k)?.last);
    return { user_id: x.user_id, email: x.email, roles: [...x.roles], pods: x.pods, students: x.students, open_reviews: x.open_reviews, vivas: x.vivas, second_marks: x.second_marks, load_pct: pct, overloaded: pct > OVERLOAD_PCT, onboarding_on: t('onboarding'), credential_on: t('facilitator_credential'), last_calibration_on: t('calibration') };
  });
  rows.sort((a, b) => b.load_pct - a.load_pct);
  return { people: rows, capacity: MENTOR_CAPACITY, overload_pct: OVERLOAD_PCT };
}

// ---------------------------------------------------------------------------
// Hiring
// ---------------------------------------------------------------------------

export async function listCandidates() {
  const r = (await getPool().query(`SELECT * FROM fellow_candidate ORDER BY CASE WHEN stage IN ('hired','rejected','withdrawn') THEN 1 ELSE 0 END, updated_at DESC LIMIT 500`)).rows || [];
  return {
    candidates: r.map((x: any) => ({ candidate_id: x.candidate_id, name: x.name, email: x.email, phone: x.phone, role: x.role, track: x.track, city: x.city, source: x.source, stage: x.stage, trial_score: x.trial_score === null ? null : Number(x.trial_score), notes: x.notes, decided_reason: x.decided_reason, owner_email: x.owner_email, updated_at: iso(x.updated_at) })),
    stages: HIRING_STAGES,
    trial_pass: TRIAL_PASS,
  };
}

export async function addCandidate(actor: HqAuthority, input: any) {
  const name = str(input?.name, 120);
  const email = str(input?.email, 200).toLowerCase();
  const role = String(input?.role || '');
  if (name.length < 2) throw new HqError(400, 'Give the candidate’s name.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HqError(400, 'Give a valid email.');
  if (!['mentor', 'ta'].includes(role)) throw new HqError(400, 'Mentor or teaching assistant?');
  const track = input?.track && ['standard', 'development', 'fde'].includes(input.track) ? input.track : null;
  return tx(async (c) => {
    const r = await c.query(`INSERT INTO fellow_candidate (name, email, phone, role, track, city, source, notes, owner_id, owner_email) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING candidate_id`, [name, email, str(input?.phone, 30), role, track, str(input?.city, 80), str(input?.source, 80), str(input?.notes, 2000), actor.userId, actor.email]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'candidate.add', object_type: 'candidate', object_id: r.rows[0].candidate_id, after: { name, role } }, c);
    return { candidate_id: r.rows[0].candidate_id };
  });
}

export async function moveCandidate(actor: HqAuthority, id: string, input: any) {
  return tx(async (c) => {
    const x = (await c.query(`SELECT * FROM fellow_candidate WHERE candidate_id=$1 FOR UPDATE`, [id])).rows?.[0];
    if (!x) throw new HqError(404, 'Candidate not found');
    const to = String(input?.stage || '') as HiringStage;
    if (!(HIRING_STAGES as readonly string[]).includes(to)) throw new HqError(400, 'Unknown stage.');
    let score = x.trial_score === null ? null : Number(x.trial_score);
    if (input?.trial_score !== undefined && input.trial_score !== null && input.trial_score !== '') {
      const s = Number(input.trial_score);
      if (!(s >= 0 && s <= 100)) throw new HqError(400, 'The trial lesson score is out of 100.');
      if (x.stage !== 'trial') throw new HqError(409, 'Score the trial lesson at the trial stage.');
      score = s;
    }
    const reason = str(input?.reason, 1000);
    const why = hiringMoveError(x.stage, to, score, reason);
    if (why) throw new HqError(409, why);
    await c.query(`UPDATE fellow_candidate SET stage=$2, trial_score=$3, decided_reason=$4, notes=CASE WHEN $5 = '' THEN notes ELSE notes || E'\\n' || $5 END, updated_at=NOW() WHERE candidate_id=$1`, [id, to, score, ['rejected', 'withdrawn'].includes(to) ? reason : x.decided_reason, str(input?.note, 1000)]);
    // A hire needs an HQ grant and onboarding: the programme head gets the task.
    if (to === 'hired') {
      const head = (await c.query(`SELECT user_id, email FROM fellow_access WHERE status='active' AND hq_role='fellowship_advisor' ORDER BY created_at LIMIT 1`)).rows?.[0];
      const owner = head ? { id: head.user_id, email: head.email } : { id: actor.userId, email: actor.email };
      await c.query(`INSERT INTO fellow_task (title, detail, owner_id, owner_email, created_by, due_at) VALUES ($1,$2,$3,$4,$5,$6)`, [`Grant ${x.name} HQ access as ${x.role === 'ta' ? 'a teaching assistant' : 'a mentor'} and record onboarding`, `${x.email} · trial lesson ${score}`, owner.id, owner.email, actor.userId, new Date(Date.now() + 3 * 86_400_000)]);
    }
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'candidate.stage', object_type: 'candidate', object_id: id, before: { stage: x.stage }, after: { stage: to, trial_score: score }, reason: reason || null }, c);
    return { stage: to };
  });
}

// ---------------------------------------------------------------------------
// Training records
// ---------------------------------------------------------------------------

export async function listTraining() {
  const r = (await getPool().query(`SELECT * FROM fellow_training ORDER BY held_on DESC, created_at DESC LIMIT 500`)).rows || [];
  return { records: r.map((x: any) => ({ training_id: x.training_id, email: x.email, kind: x.kind, title: x.title, held_on: day(x.held_on), evidence: x.evidence })), kinds: TRAINING_KINDS };
}

export async function recordTraining(actor: HqAuthority, input: any) {
  const kind = String(input?.kind || '');
  if (!(TRAINING_KINDS as readonly string[]).includes(kind)) throw new HqError(400, 'Choose onboarding, facilitator credential, calibration or other.');
  const title = str(input?.title, 160);
  if (title.length < 3) throw new HqError(400, 'Name the course or session.');
  const on = String(input?.held_on || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) throw new HqError(400, 'Give the date.');
  const emails = (Array.isArray(input?.emails) ? input.emails : String(input?.emails || '').split(/[\s,;]+/)).map((e: any) => String(e).trim().toLowerCase()).filter(Boolean);
  if (!emails.length) throw new HqError(400, 'Who attended? Give one or more emails.');
  const users = emails.map((e: string) => ({ e, u: findUserByEmail(e) }));
  const missing = users.filter((x: any) => !x.u).map((x: any) => x.e);
  if (missing.length) throw new HqError(404, `No TiEEdu account for: ${missing.join(', ')}.`);
  return tx(async (c) => {
    for (const { e, u } of users) await c.query(`INSERT INTO fellow_training (user_id, email, kind, title, held_on, evidence, recorded_by) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [u!.id, e, kind, title, on, str(input?.evidence, 500), actor.userId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'training.record', object_type: 'training', object_id: kind, after: { title, held_on: on, people: emails.length } }, c);
    return { recorded: users.length };
  });
}

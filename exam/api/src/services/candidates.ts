import { hashPassword, verifyPassword } from '../lib/password';
import type { Db } from '../db/db';
import { isEmail, normaliseEmail, passwordProblem } from '../auth/rules';
import { appendAudit } from '../audit/ledger';
import { newExamId, newId } from '../lib/crypto';
import { createSession, lockedOut, recordAttempt, type SessionRow } from './sessions';
import { HttpError, bad, conflict, str } from './context';

/**
 * Candidates: one Exam ID per person (TIEEDU_EXAM_PORTAL_PLAN.md §3.4).
 * E0 covers sign-up and sign-in with email + password. Phone OTP, the profile,
 * ID verification and the TiEEdu SSO link arrive in E2/E3.
 */


interface CandidateRow {
  candidate_id: string;
  exam_id: string;
  email: string;
  phone: string | null;
  name: string;
  password_hash: string;
  status: string;
  created_at: Date;
}

const publicCandidate = (c: CandidateRow) => ({ candidateId: c.candidate_id, examId: c.exam_id, email: c.email, phone: c.phone, name: c.name, createdAt: c.created_at });

export async function signup(db: Db, input: { name?: unknown; email?: unknown; password?: unknown; phone?: unknown }, ip: string, userAgent: string | null, now = new Date()) {
  const email = normaliseEmail(input.email);
  const name = str(input.name, 120);
  const phone = str(input.phone, 20).replace(/[^\d+]/g, '') || null;
  if (name.length < 2) throw bad('Enter your full name.');
  if (!isEmail(email)) throw bad('Enter a valid email.');
  if (phone && !/^\+?\d{10,14}$/.test(phone)) throw bad('Enter a valid phone number.');
  const problem = passwordProblem(input.password, 'candidate', email);
  if (problem) throw bad(problem);
  const hash = await hashPassword(input.password as string);
  return db.tx(async (q) => {
    if ((await q.query('SELECT 1 FROM ex_candidate WHERE email = $1', [email])).rows.length) throw conflict('An account with this email already exists. Sign in instead.');
    const candidateId = newId();
    let examId = newExamId();
    for (let i = 0; i < 5 && (await q.query('SELECT 1 FROM ex_candidate WHERE exam_id = $1', [examId])).rows.length; i++) examId = newExamId();
    await q.query(`INSERT INTO ex_candidate (candidate_id, exam_id, email, phone, name, password_hash, created_at, updated_at, last_login_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$7,$7)`, [
      candidateId, examId, email, phone, name, hash, now,
    ]);
    await appendAudit(q, { actor_type: 'candidate', actor_id: candidateId, action: 'candidate.signed_up', target_type: 'candidate', target_id: candidateId, ip, detail: { exam_id: examId } }, now);
    // E8a: seats kept for this email on exams that are still open.
    const seats = (await q.query<{ sitting_id: string; added_by: string }>(
      `UPDATE ex_sitting_invite i SET claimed_by = $1, claimed_at = $2 FROM ex_sitting s
       WHERE s.sitting_id = i.sitting_id AND i.email = $3 AND i.claimed_at IS NULL AND s.status = 'scheduled' AND s.closes_at > $2
       RETURNING i.sitting_id, i.added_by`, [candidateId, now, email]
    )).rows;
    for (const seat of seats) {
      await q.query('INSERT INTO ex_sitting_candidate (sitting_id, candidate_id, added_by, created_at) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [seat.sitting_id, candidateId, seat.added_by, now]);
      await appendAudit(q, { actor_type: 'candidate', actor_id: candidateId, action: 'sitting.invite_claimed', target_type: 'sitting', target_id: seat.sitting_id, ip, detail: {} }, now);
    }
    const token = await createSession(q, { realm: 'candidate', subject_id: candidateId, stage: 'full', ip, user_agent: userAgent }, now);
    return { token, examId };
  });
}

export async function login(db: Db, input: { email?: unknown; password?: unknown }, ip: string, userAgent: string | null, now = new Date()) {
  const email = normaliseEmail(input.email);
  if (await lockedOut(db, 'candidate', email, ip, now)) throw new HttpError(429, 'Too many failed sign-ins. Wait 15 minutes and try again.', 'locked');
  const c = (await db.query<CandidateRow>('SELECT * FROM ex_candidate WHERE email = $1', [email])).rows[0];
  const ok = await verifyPassword(typeof input.password === 'string' ? input.password : '', c?.password_hash);
  if (!c || !ok || c.status !== 'active') {
    await recordAttempt(db, 'candidate', email, ip, false, now);
    throw new HttpError(401, 'Email or password is wrong.');
  }
  return db.tx(async (q) => {
    await recordAttempt(q, 'candidate', email, ip, true, now);
    await q.query('UPDATE ex_candidate SET last_login_at = $1 WHERE candidate_id = $2', [now, c.candidate_id]);
    const token = await createSession(q, { realm: 'candidate', subject_id: c.candidate_id, stage: 'full', ip, user_agent: userAgent }, now);
    return { token, examId: c.exam_id };
  });
}

export async function me(db: Db, session: SessionRow) {
  const c = (await db.query<CandidateRow>('SELECT * FROM ex_candidate WHERE candidate_id = $1', [session.subject_id])).rows[0];
  if (!c || c.status !== 'active') return null;
  return publicCandidate(c);
}

// ---------------------------------------------------------------------------
// Profile: what drive eligibility reads (§3.4). Self-declared for now.
// ---------------------------------------------------------------------------

export async function getProfile(db: Db, session: SessionRow) {
  const p = (await db.query('SELECT college, degree, branch, batch_year, cgpa, backlogs, city, verified, updated_at FROM ex_candidate_profile WHERE candidate_id = $1', [session.subject_id])).rows[0];
  return { profile: p ? { ...p, cgpa: p.cgpa === null ? null : Number(p.cgpa) } : null };
}

export async function saveProfile(db: Db, session: SessionRow, raw: Record<string, unknown>, ip: string | null, now = new Date()) {
  const num = (v: unknown) => (v === '' || v === null || v === undefined ? null : Number(v));
  const batch = num(raw.batch_year);
  const cgpa = num(raw.cgpa);
  const backlogs = num(raw.backlogs);
  const college = str(raw.college, 160);
  if (college.length < 3) throw bad('Enter your college name.');
  if (batch !== null && (!Number.isInteger(batch) || batch < 2000 || batch > 2040)) throw bad('Enter your passing-out year, e.g. 2027.');
  if (cgpa !== null && (!Number.isFinite(cgpa) || cgpa < 0 || cgpa > 10)) throw bad('CGPA must be between 0 and 10.');
  if (backlogs !== null && (!Number.isInteger(backlogs) || backlogs < 0 || backlogs > 60)) throw bad('Backlogs must be a whole number.');
  return db.tx(async (q) => {
    const cur = (await q.query<{ verified: boolean }>('SELECT verified FROM ex_candidate_profile WHERE candidate_id = $1 FOR UPDATE', [session.subject_id])).rows[0];
    const vals = [college, str(raw.degree, 60), str(raw.branch, 80), batch, cgpa, backlogs, str(raw.city, 80), now, session.subject_id];
    if (cur) {
      // Changing academic facts clears any college verification.
      await q.query('UPDATE ex_candidate_profile SET college=$1, degree=$2, branch=$3, batch_year=$4, cgpa=$5, backlogs=$6, city=$7, verified=FALSE, updated_at=$8 WHERE candidate_id=$9', vals);
    } else {
      await q.query('INSERT INTO ex_candidate_profile (college, degree, branch, batch_year, cgpa, backlogs, city, updated_at, candidate_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', vals);
    }
    await appendAudit(q, { actor_type: 'candidate', actor_id: session.subject_id, action: 'candidate.profile_saved', target_type: 'candidate', target_id: session.subject_id, ip, detail: { batch_year: batch, cgpa, backlogs } }, now);
    return { ok: true };
  });
}

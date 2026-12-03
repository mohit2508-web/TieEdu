import bcrypt from 'bcryptjs';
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

const DUMMY_HASH = bcrypt.hashSync('tieedu-exam-dummy-password', 10);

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
  const hash = await bcrypt.hash(input.password as string, 11);
  return db.tx(async (q) => {
    if ((await q.query('SELECT 1 FROM ex_candidate WHERE email = $1', [email])).rows.length) throw conflict('An account with this email already exists. Sign in instead.');
    const candidateId = newId();
    let examId = newExamId();
    for (let i = 0; i < 5 && (await q.query('SELECT 1 FROM ex_candidate WHERE exam_id = $1', [examId])).rows.length; i++) examId = newExamId();
    await q.query(`INSERT INTO ex_candidate (candidate_id, exam_id, email, phone, name, password_hash, created_at, updated_at, last_login_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$7,$7)`, [
      candidateId, examId, email, phone, name, hash, now,
    ]);
    await appendAudit(q, { actor_type: 'candidate', actor_id: candidateId, action: 'candidate.signed_up', target_type: 'candidate', target_id: candidateId, ip, detail: { exam_id: examId } }, now);
    const token = await createSession(q, { realm: 'candidate', subject_id: candidateId, stage: 'full', ip, user_agent: userAgent }, now);
    return { token, examId };
  });
}

export async function login(db: Db, input: { email?: unknown; password?: unknown }, ip: string, userAgent: string | null, now = new Date()) {
  const email = normaliseEmail(input.email);
  if (await lockedOut(db, 'candidate', email, ip, now)) throw new HttpError(429, 'Too many failed sign-ins. Wait 15 minutes and try again.', 'locked');
  const c = (await db.query<CandidateRow>('SELECT * FROM ex_candidate WHERE email = $1', [email])).rows[0];
  const ok = await bcrypt.compare(typeof input.password === 'string' ? input.password : '', c?.password_hash || DUMMY_HASH);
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

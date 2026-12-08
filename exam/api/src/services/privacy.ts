import type { Db, Queryable } from '../db/db';
import { appendAudit } from '../audit/ledger';
import { verifyPassword } from '../lib/password';
import type { MediaStore } from '../media/storage';
import { HttpError, bad, conflict, notFound } from './context';
import { SSO_ONLY_HASH } from './bridge';

/**
 * TiEEdu Exam E9c: the Digital Personal Data Protection Act, 2023 (plan §7.6).
 *
 * - exportMyData: everything we hold about a candidate, in one file (the right
 *   to a summary of personal data). Their own answers are included; question
 *   text and answer keys never are (they are not the candidate's data and
 *   would leak the bank).
 * - eraseCandidate: deleting an account removes the person at once (name,
 *   email, phone, profile, sign-ins, pictures, public names). Exam scores stay
 *   for the retention period WITHOUT a person attached, because organisations
 *   rely on them for decisions already made. Refused while an exam is running
 *   or an integrity review or appeal is open: that evidence must exist until
 *   it is decided (a legal-claims exemption), and the candidate is told so.
 * - retentionSweep: the schedule below, applied daily.
 *
 * The audit log is append-only and hash-chained, so it keeps ids and IP
 * addresses of past actions (security logging). The privacy notice says so.
 */
export const RETENTION = {
  /** Proctoring pictures: 90 days after the exam closes (services/integrity.ts purgeMedia). */
  picturesDays: 90,
  /** Answers, events, the encrypted paper, device details: 3 years after submission; the score stays. */
  attemptDetailYears: 3,
  /** Accounts with no sign-in and no exam for this long are anonymised like a deletion. */
  inactiveAccountYears: 3,
  /** Expired sign-in sessions. */
  sessionsDays: 30,
  /** Failed and successful sign-in records (email, IP). */
  loginAttemptsDays: 90,
  /** Results sent to tieedu.in. */
  sentEventsDays: 90,
} as const;

const DAY = 24 * 3600_000;
const YEAR = 365 * DAY;
const j = (v: unknown) => (typeof v === 'string' ? JSON.parse(v) : v);

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

export async function exportMyData(db: Db, candidateId: string, now: Date) {
  const c = (await db.query<{ candidate_id: string; exam_id: string; email: string; phone: string | null; name: string; tieedu_user_id: string | null; status: string; created_at: Date; last_login_at: Date | null; password_hash: string }>(
    'SELECT * FROM ex_candidate WHERE candidate_id = $1', [candidateId]
  )).rows[0];
  if (!c || c.status === 'deleted') throw notFound('Account not found.');
  const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = [candidateId]) => db.query<T>(sql, p).then((r) => r.rows as T[]);
  const attempts = await q<{ attempt_id: string; sitting_id: string; title: string; status: string; started_at: Date | null; submitted_at: Date | null; submit_reason: string | null; strikes: number; client: unknown; stripped_at: Date | null }>(
    `SELECT a.attempt_id, a.sitting_id, s.title, a.status, a.started_at, a.submitted_at, a.submit_reason, a.strikes, a.client, a.stripped_at
     FROM ex_attempt a JOIN ex_sitting s ON s.sitting_id = a.sitting_id WHERE a.candidate_id = $1 ORDER BY a.created_at`
  );
  const ids = attempts.map((a) => a.attempt_id);
  const by = <T extends { attempt_id: string }>(rows: T[]) => (id: string) => rows.filter((r) => r.attempt_id === id).map(({ attempt_id: _a, ...rest }) => rest);
  const answers = by(ids.length ? await q<{ attempt_id: string; item_id: string; response: unknown; updated_at: Date }>('SELECT attempt_id, item_id, response, updated_at FROM ex_answer WHERE attempt_id = ANY($1) ORDER BY updated_at', [ids]) : []);
  const events = by(ids.length ? await q<{ attempt_id: string; type: string; strike: boolean; at: Date }>('SELECT attempt_id, type, strike, at FROM ex_attempt_event WHERE attempt_id = ANY($1) ORDER BY at', [ids]) : []);
  const pictures = by(ids.length ? await q<{ attempt_id: string; kind: string; created_at: Date; status: string; deleted_at: Date | null }>('SELECT attempt_id, kind, created_at, status, deleted_at FROM ex_media WHERE attempt_id = ANY($1) ORDER BY created_at', [ids]) : []);
  const consent = by(ids.length ? await q<{ attempt_id: string; version: string; accepted_at: Date; ip: string | null }>('SELECT attempt_id, version, accepted_at, ip FROM ex_proctor_consent WHERE attempt_id = ANY($1)', [ids]) : []);
  const integrity = by(ids.length ? await q<{ attempt_id: string; status: string; candidate_reason: string | null; decided_at: Date | null }>(`SELECT attempt_id, status, candidate_reason, decided_at FROM ex_integrity WHERE attempt_id = ANY($1) AND status IN ('cleared','invalid')`, [ids]) : []);
  const messages = by(ids.length ? await q<{ attempt_id: string; direction: string; kind: string; body: string; created_at: Date }>('SELECT attempt_id, direction, kind, body, created_at FROM ex_proctor_message WHERE attempt_id = ANY($1) ORDER BY created_at', [ids]) : []);

  await db.tx((tq) => appendAudit(tq, { actor_type: 'candidate', actor_id: candidateId, action: 'candidate.data_exported', target_type: 'candidate', target_id: candidateId, detail: { attempts: ids.length }, ip: null }, now));
  return {
    format: 'tieedu-exam-personal-data/1',
    exportedAt: now,
    retention: RETENTION,
    account: {
      examId: c.exam_id, name: c.name, email: c.email, phone: c.phone, createdAt: c.created_at, lastLoginAt: c.last_login_at,
      signIn: c.password_hash === SSO_ONLY_HASH ? 'through tieedu.in' : 'password', linkedToTieeduIn: !!c.tieedu_user_id,
    },
    profile: (await q('SELECT college, degree, branch, batch_year, cgpa, backlogs, city, verified, updated_at FROM ex_candidate_profile WHERE candidate_id = $1'))[0] ?? null,
    exams: attempts.map((a) => ({
      exam: a.title, status: a.status, startedAt: a.started_at, submittedAt: a.submitted_at, submitReason: a.submit_reason, warnings: Number(a.strikes),
      device: j(a.client), detailsRemovedAt: a.stripped_at,
      answers: answers(a.attempt_id), events: events(a.attempt_id), pictures: pictures(a.attempt_id), proctoringConsent: consent(a.attempt_id),
      integrityDecision: integrity(a.attempt_id)[0] ?? null, messages: messages(a.attempt_id),
    })),
    appeals: await q('SELECT body, status, candidate_message, decided_at, created_at FROM ex_appeal WHERE candidate_id = $1 ORDER BY created_at'),
    drives: await q(`SELECT d.title, r.status, r.source, r.profile, r.created_at FROM ex_drive_registration r JOIN ex_drive d ON d.drive_id = r.drive_id WHERE r.candidate_id = $1 ORDER BY r.created_at`),
    contests: await q(`SELECT c.title, e.board_name, e.consent_at, e.registered_at FROM ex_contest_entry e JOIN ex_contest c ON c.contest_id = e.contest_id WHERE e.candidate_id = $1`),
    certificates: await q('SELECT code, kind, rank, score, of_total, issued_at, withdrawn_at FROM ex_certificate WHERE candidate_id = $1'),
    testCentreSeats: await q('SELECT s.title, t.seat, t.checked_in_at, t.absent_at FROM ex_seat t JOIN ex_sitting s ON s.sitting_id = t.sitting_id WHERE t.candidate_id = $1'),
    signIns: await q(`SELECT created_at, last_seen_at, expires_at, revoked_at, ip, user_agent FROM ex_session WHERE realm = 'candidate' AND subject_id = $1 ORDER BY created_at DESC LIMIT 200`),
    signInAttempts: await q(`SELECT ok, ip, at FROM ex_login_attempt WHERE realm = 'candidate' AND email = $1 ORDER BY at DESC LIMIT 200`, [c.email]),
    yourActionsInTheAuditLog: await q(`SELECT action, at, ip FROM ex_audit WHERE actor_type = 'candidate' AND actor_id = $1 ORDER BY seq DESC LIMIT 1000`),
  };
}

// ---------------------------------------------------------------------------
// Erase
// ---------------------------------------------------------------------------

/** Why the account cannot be deleted right now (empty = it can). */
export async function eraseBlockers(q: Queryable, candidateId: string): Promise<string[]> {
  const out: string[] = [];
  const live = (await q.query<{ n: string }>(`SELECT COUNT(*)::INT AS n FROM ex_attempt WHERE candidate_id = $1 AND status = 'in_progress'`, [candidateId])).rows[0];
  if (Number(live.n)) out.push('You are in the middle of an exam. Finish or submit it first.');
  const review = (await q.query<{ n: string }>(`SELECT COUNT(*)::INT AS n FROM ex_integrity i JOIN ex_attempt a ON a.attempt_id = i.attempt_id WHERE a.candidate_id = $1 AND i.status = 'review'`, [candidateId])).rows[0];
  if (Number(review.n)) out.push('An integrity review of one of your exams is still open. You can delete your account once it is decided.');
  const appeal = (await q.query<{ n: string }>(`SELECT COUNT(*)::INT AS n FROM ex_appeal WHERE candidate_id = $1 AND status = 'open'`, [candidateId])).rows[0];
  if (Number(appeal.n)) out.push('Your appeal is still open. You can delete your account once it is decided.');
  return out;
}

/** Removes the person; keeps anonymous scores. Used by the candidate (eraseCandidate) and by the retention sweep. */
async function anonymise(q: Queryable, candidateId: string, now: Date, why: 'candidate' | 'inactive') {
  const c = (await q.query<{ email: string; status: string }>('SELECT email, status FROM ex_candidate WHERE candidate_id = $1 FOR UPDATE', [candidateId])).rows[0];
  if (!c || c.status === 'deleted') return null;
  await q.query(
    `UPDATE ex_candidate SET name = 'Deleted candidate', email = $2, phone = NULL, password_hash = '!deleted', tieedu_user_id = NULL, status = 'deleted', deleted_at = $3, updated_at = $3 WHERE candidate_id = $1`,
    [candidateId, `deleted-${candidateId}@deleted.invalid`, now]
  );
  await q.query('DELETE FROM ex_candidate_profile WHERE candidate_id = $1', [candidateId]);
  await q.query(`UPDATE ex_session SET revoked_at = COALESCE(revoked_at, $2), ip = NULL, user_agent = NULL WHERE realm = 'candidate' AND subject_id = $1`, [candidateId, now]);
  await q.query(`DELETE FROM ex_login_attempt WHERE realm = 'candidate' AND email = $1`, [c.email]);
  await q.query('DELETE FROM ex_sitting_invite WHERE email = $1', [c.email]);
  await q.query('DELETE FROM ex_drive_invite WHERE email = $1 AND used_at IS NULL', [c.email]);
  // Future exams: off the rosters (nothing was written for them).
  const future = await q.query(
    `DELETE FROM ex_sitting_candidate sc USING ex_sitting s WHERE sc.sitting_id = s.sitting_id AND sc.candidate_id = $1 AND s.closes_at > $2
       AND NOT EXISTS (SELECT 1 FROM ex_attempt a WHERE a.sitting_id = sc.sitting_id AND a.candidate_id = sc.candidate_id) RETURNING sc.sitting_id`,
    [candidateId, now]
  );
  await q.query(`UPDATE ex_drive_registration SET profile = '{}', status = 'withdrawn', updated_at = $2 WHERE candidate_id = $1`, [candidateId, now]);
  await q.query(`UPDATE ex_contest_entry SET board_name = 'deleted-' || substr(md5(contest_id || candidate_id), 1, 8) WHERE candidate_id = $1`, [candidateId]);
  await q.query('UPDATE ex_certificate SET withdrawn_at = COALESCE(withdrawn_at, $2) WHERE candidate_id = $1', [candidateId, now]);
  // The person in the exam record: pictures and files go, the writing replay goes, device details go.
  await q.query(`UPDATE ex_media SET erase_requested = TRUE WHERE status <> 'deleted' AND attempt_id IN (SELECT attempt_id FROM ex_attempt WHERE candidate_id = $1)`, [candidateId]);
  await q.query('DELETE FROM ex_answer_history WHERE attempt_id IN (SELECT attempt_id FROM ex_attempt WHERE candidate_id = $1)', [candidateId]);
  await q.query(`UPDATE ex_attempt SET client = '{}' WHERE candidate_id = $1`, [candidateId]);
  await q.query('UPDATE ex_proctor_consent SET ip = NULL WHERE attempt_id IN (SELECT attempt_id FROM ex_attempt WHERE candidate_id = $1)', [candidateId]);
  await q.query(`UPDATE ex_bridge_launch SET claims = '{}' WHERE candidate_id = $1`, [candidateId]);
  await appendAudit(q, { actor_type: why === 'candidate' ? 'candidate' : 'system', actor_id: why === 'candidate' ? candidateId : 'retention', action: 'candidate.erased', target_type: 'candidate', target_id: candidateId, detail: { why, rosters_left: future.rows.length }, ip: null }, now);
  return { rostersLeft: future.rows.length };
}

export async function eraseCandidate(db: Db, candidateId: string, input: { password?: unknown; confirm?: unknown }, now: Date) {
  if (String(input.confirm ?? '').trim().toUpperCase() !== 'DELETE') throw bad('Type DELETE to confirm.');
  return db.tx(async (q) => {
    const c = (await q.query<{ password_hash: string; status: string }>('SELECT password_hash, status FROM ex_candidate WHERE candidate_id = $1 FOR UPDATE', [candidateId])).rows[0];
    if (!c || c.status === 'deleted') throw notFound('Account not found.');
    // Accounts made through tieedu.in have no password here: the signed-in session and the typed confirmation are the check.
    if (c.password_hash !== SSO_ONLY_HASH && !(await verifyPassword(String(input.password ?? ''), c.password_hash))) {
      throw new HttpError(403, 'The password is not right.', 'wrong_password');
    }
    const why = await eraseBlockers(q, candidateId);
    if (why.length) throw conflict(why.join(' '));
    const out = await anonymise(q, candidateId, now, 'candidate');
    return { deleted: true, rostersLeft: out?.rostersLeft ?? 0 };
  });
}

// ---------------------------------------------------------------------------
// Retention
// ---------------------------------------------------------------------------

/** Removes pictures and files whose holder deleted their account (storage first, then the row). */
export async function purgeErasedMedia(db: Db, store: MediaStore | null, now: Date): Promise<number> {
  const rows = (await db.query<{ media_id: string; object_key: string }>(`SELECT media_id, object_key FROM ex_media WHERE erase_requested = TRUE AND status <> 'deleted' LIMIT 500`)).rows;
  const done: string[] = [];
  for (const r of rows) {
    try {
      if (store) await store.remove(r.object_key);
      done.push(r.media_id);
    } catch (e) {
      console.error('[exam-api] erase: picture delete failed:', (e as Error).message);
    }
  }
  if (done.length) await db.query(`UPDATE ex_media SET status = 'deleted', deleted_at = $1 WHERE media_id = ANY($2)`, [now, done]);
  return done.length;
}

export interface SweepResult { attemptsStripped: number; accountsAnonymised: number; sessions: number; loginAttempts: number; sentEvents: number; erasedMedia: number }

/** The retention schedule (RETENTION), in batches. Safe to run often; it is meant for once a day. */
export async function retentionSweep(db: Db, store: MediaStore | null, now: Date, batch = 500): Promise<SweepResult> {
  const detailCut = new Date(now.getTime() - RETENTION.attemptDetailYears * YEAR);
  const stale = (await db.query<{ attempt_id: string }>(
    `SELECT attempt_id FROM ex_attempt WHERE status = 'submitted' AND stripped_at IS NULL AND submitted_at < $1 ORDER BY submitted_at LIMIT $2`, [detailCut, batch]
  )).rows.map((r) => r.attempt_id);
  if (stale.length) {
    await db.tx(async (q) => {
      for (const t of ['ex_answer', 'ex_answer_history', 'ex_attempt_event', 'ex_code_run', 'ex_proctor_message']) await q.query(`DELETE FROM ${t} WHERE attempt_id = ANY($1)`, [stale]);
      await q.query(`UPDATE ex_media SET erase_requested = TRUE WHERE attempt_id = ANY($1) AND status <> 'deleted'`, [stale]);
      await q.query(`UPDATE ex_attempt SET paper_blob = '', paper_key_enc = '', client = '{}', stripped_at = $2 WHERE attempt_id = ANY($1)`, [stale, now]);
      await appendAudit(q, { actor_type: 'system', actor_id: 'retention', action: 'retention.attempts_stripped', target_type: 'attempt', target_id: null, detail: { count: stale.length, older_than: detailCut.toISOString() }, ip: null }, now);
    });
  }
  const inactiveCut = new Date(now.getTime() - RETENTION.inactiveAccountYears * YEAR);
  const inactive = (await db.query<{ candidate_id: string }>(
    `SELECT c.candidate_id FROM ex_candidate c WHERE c.status <> 'deleted' AND COALESCE(c.last_login_at, c.created_at) < $1
       AND NOT EXISTS (SELECT 1 FROM ex_attempt a WHERE a.candidate_id = c.candidate_id AND (a.created_at >= $1 OR a.status = 'in_progress'))
     LIMIT $2`, [inactiveCut, batch]
  )).rows.map((r) => r.candidate_id);
  let anonymised = 0;
  for (const id of inactive) {
    const ok = await db.tx(async (q) => ((await eraseBlockers(q, id)).length ? null : anonymise(q, id, now, 'inactive')));
    if (ok) anonymised++;
  }
  const sessions = (await db.query(`DELETE FROM ex_session WHERE expires_at < $1 OR revoked_at < $1 RETURNING session_hash`, [new Date(now.getTime() - RETENTION.sessionsDays * DAY)])).rows.length;
  const loginAttempts = (await db.query(`DELETE FROM ex_login_attempt WHERE at < $1 RETURNING attempt_id`, [new Date(now.getTime() - RETENTION.loginAttemptsDays * DAY)])).rows.length;
  const sentEvents = (await db.query(`DELETE FROM ex_bridge_outbox WHERE status = 'sent' AND sent_at < $1 RETURNING event_id`, [new Date(now.getTime() - RETENTION.sentEventsDays * DAY)])).rows.length;
  const erasedMedia = await purgeErasedMedia(db, store, now);
  return { attemptsStripped: stale.length, accountsAnonymised: anonymised, sessions, loginAttempts, sentEvents, erasedMedia };
}

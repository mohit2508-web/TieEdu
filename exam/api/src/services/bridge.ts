import type { Db, Queryable } from '../db/db';
import type { BridgeConfig } from '../config';
import { appendAudit } from '../audit/ledger';
import { newExamId, newId, sha256 } from '../lib/crypto';
import { BridgeError, introspect, safeReturnUrl, sendEvent, type FetchLike } from '../bridge/tieedu';
import { createSession } from './sessions';
import { TIEEDU_ORG } from './content';
import { HttpError, bad, conflict, requirePerm, type StaffCtx } from './context';
import { personalSitting } from './onDemand';

/**
 * TiEEdu Exam as the bridge provider for tieedu.in (E3d):
 *  - SSO: a student who clicks "Start" on tieedu.in lands here already signed
 *    in, on the right exam's lobby, without creating a password.
 *  - Results: attempt.started / attempt.completed go back to tieedu.in through
 *    a durable outbox (written in the same transaction, retried until sent).
 */

/** Marks an account created through tieedu.in; it has no password here. */
export const SSO_ONLY_HASH = 'sso:tieedu';

export async function ssoLogin(db: Db, cfg: BridgeConfig | null, token: unknown, ip: string, userAgent: string | null, now: Date, f?: FetchLike) {
  if (!cfg) throw new HttpError(503, 'Signing in from tieedu.in is not switched on yet.', 'bridge_off');
  const t = typeof token === 'string' ? token.trim() : '';
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(t)) throw bad('This launch link is broken. Go back to tieedu.in and press Start again.');
  // A token seen here before is refused without asking tieedu.in (it would refuse too).
  if ((await db.query('SELECT 1 FROM ex_bridge_launch WHERE token_hash = $1', [sha256(t)])).rows.length) {
    throw new HttpError(401, 'This launch link was already used. Go back to tieedu.in and press Start again.', 'used');
  }
  let claims;
  try {
    claims = await introspect(cfg, t, now.getTime(), f);
  } catch (e) {
    if (e instanceof BridgeError && e.kind === 'invalid_token') throw new HttpError(401, `${e.message} Go back to tieedu.in and press Start again.`, 'invalid');
    throw new HttpError(503, 'tieedu.in could not confirm this launch right now. Try again in a minute.', 'bridge_down');
  }
  return db.tx(async (q) => {
    const examRef = String(claims.provider_exam_id || '');
    const s = (await q.query<{ sitting_id: string; org_id: string; status: string; on_demand: boolean; template_id: string | null }>('SELECT sitting_id, org_id, status, on_demand, template_id FROM ex_sitting WHERE sitting_id = $1', [examRef])).rows[0];
    // Only TiEEdu's own exams are reachable this way; company drives use their own registration.
    // A personal on-demand sitting is never a launch target itself (only its template is).
    if (!s || s.org_id !== TIEEDU_ORG || s.status !== 'scheduled' || s.template_id) {
      throw new HttpError(409, 'This exam is not set up on TiEEdu Exam. Tell the TiEEdu team (the test id on tieedu.in does not match an exam here).', 'unknown_exam');
    }
    let cand = (await q.query<{ candidate_id: string; status: string }>('SELECT candidate_id, status FROM ex_candidate WHERE tieedu_user_id = $1', [claims.sub])).rows[0];
    if (!cand) {
      const email = (claims.email || '').trim().toLowerCase();
      if (!email) throw bad('tieedu.in did not send your email. Add it to your tieedu.in profile and try again.');
      const clash = (await q.query('SELECT 1 FROM ex_candidate WHERE email = $1', [email])).rows.length;
      // Not linked automatically: an email on tieedu.in is not proof of owning this Exam account.
      if (clash) throw conflict('A TiEEdu Exam account already uses your email. Sign in to it at exam.tieedu.in and ask the TiEEdu team to link your tieedu.in account.');
      const id = newId();
      let examId = newExamId();
      for (let i = 0; i < 5 && (await q.query('SELECT 1 FROM ex_candidate WHERE exam_id = $1', [examId])).rows.length; i++) examId = newExamId();
      await q.query(`INSERT INTO ex_candidate (candidate_id, exam_id, email, name, password_hash, tieedu_user_id, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$7)`, [
        id, examId, email, (claims.name || email.split('@')[0]).slice(0, 120), SSO_ONLY_HASH, claims.sub, now,
      ]);
      await appendAudit(q, { actor_type: 'candidate', actor_id: id, action: 'candidate.created_from_tieedu', target_type: 'candidate', target_id: id, detail: { exam_id: examId, tieedu_user_id: claims.sub }, ip }, now);
      cand = { candidate_id: id, status: 'active' };
    }
    if (cand.status !== 'active') throw new HttpError(403, 'This TiEEdu Exam account is disabled. Contact the TiEEdu team.');
    // E8b: an on-demand test (skill test, company mock) gets the student's own sitting.
    const sittingId = s.on_demand ? await personalSitting(q, s.sitting_id, cand.candidate_id, now, ip) : s.sitting_id;
    await q.query(`INSERT INTO ex_sitting_candidate (sitting_id, candidate_id, added_by, created_at) VALUES ($1,$2,'tieedu_bridge',$3) ON CONFLICT DO NOTHING`, [sittingId, cand.candidate_id, now]);
    await q.query(
      `INSERT INTO ex_bridge_launch (launch_id, token_hash, tieedu_user_id, drive_ref, test_ref, sitting_id, candidate_id, return_url, claims, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [newId(), sha256(t), claims.sub, claims.drive_id, claims.test_id, sittingId, cand.candidate_id, safeReturnUrl(claims.return_url), JSON.stringify({ ...claims, email: undefined }), now]
    );
    await appendAudit(q, { actor_type: 'candidate', actor_id: cand.candidate_id, action: 'candidate.sso_login', target_type: 'sitting', target_id: sittingId, detail: { tieedu_user_id: claims.sub, drive: claims.drive_id, test: claims.test_id }, ip }, now);
    const session = await createSession(q, { realm: 'candidate', subject_id: cand.candidate_id, stage: 'full', ip, user_agent: userAgent }, now);
    return { session, redirect: `/exams/${sittingId}` };
  });
}

/** The latest tieedu.in launch behind this candidate's place in this sitting, if any. */
async function launchFor(q: Queryable, attemptId: string) {
  return (await q.query<{ tieedu_user_id: string; drive_ref: string | null; test_ref: string | null; return_url: string | null }>(
    `SELECT l.tieedu_user_id, l.drive_ref, l.test_ref, l.return_url FROM ex_attempt a JOIN ex_bridge_launch l ON l.sitting_id = a.sitting_id AND l.candidate_id = a.candidate_id
     WHERE a.attempt_id = $1 ORDER BY l.created_at DESC LIMIT 1`, [attemptId]
  )).rows[0] || null;
}

export async function returnUrlFor(q: Queryable, attemptId: string): Promise<string | null> {
  return (await launchFor(q, attemptId))?.return_url || null;
}

/**
 * Queues an event for tieedu.in if this attempt came through the bridge.
 * Idempotent per (attempt, event type); safe inside the caller's transaction.
 */
/**
 * E8d: `attempt.reviewed` is sent once when the integrity outcome is settled
 * (clear by rule, or a decision by people); `attempt.review_changed` if an
 * appeal later overturns an "invalid". tieedu.in can hold results while
 * reviews are open and treat "invalid" as a re-sit.
 */
export type BridgeEventType = 'attempt.started' | 'attempt.completed' | 'attempt.reviewed' | 'attempt.review_changed';

export async function enqueueAttemptEvent(q: Queryable, attemptId: string, type: BridgeEventType, now: Date, extra: { verdict?: 'clear' | 'invalid' } = {}) {
  const l = await launchFor(q, attemptId);
  if (!l) return false;
  const a = (await q.query<{ started_at: Date | null; submitted_at: Date | null; score: string | null; max_score: string | null; section_scores: unknown; topic_scores: unknown; strikes: number; submit_reason: string | null }>(
    'SELECT started_at, submitted_at, score, max_score, section_scores, topic_scores, strikes, submit_reason FROM ex_attempt WHERE attempt_id = $1', [attemptId]
  )).rows[0];
  const eventId = newId();
  const base = { event_id: eventId, event_type: type, tieedu_user_id: l.tieedu_user_id, drive_id: l.drive_ref, test_id: l.test_ref, provider_attempt_id: attemptId };
  const parse = (v: unknown) => (typeof v === 'string' ? JSON.parse(v) : v);
  const payload =
    type === 'attempt.reviewed' || type === 'attempt.review_changed'
      ? { ...base, verdict: extra.verdict, reviewed_at: now.toISOString() }
      : type === 'attempt.started'
      ? { ...base, started_at: a.started_at ? new Date(a.started_at).toISOString() : now.toISOString() }
      : {
          ...base,
          started_at: a.started_at ? new Date(a.started_at).toISOString() : null,
          submitted_at: a.submitted_at ? new Date(a.submitted_at).toISOString() : now.toISOString(),
          score: a.score === null ? null : Number(a.score),
          max_score: a.max_score === null ? null : Number(a.max_score),
          percentage: a.score !== null && Number(a.max_score) > 0 ? Math.round((Number(a.score) / Number(a.max_score)) * 1000) / 10 : null,
          sections: parse(a.section_scores),
          // E8d: per (section, topic), for domain cut-offs.
          topics: parse(a.topic_scores) ?? [],
          // Never "disqualified" automatically: a warning-limit submit is flagged for a person to review (plan §7.4).
          disqualified: false,
          violations: { warnings: Number(a.strikes), flagged: a.submit_reason === 'strike_limit' || a.submit_reason === 'terminated', submit_reason: a.submit_reason },
        };
  const r = await q.query(`INSERT INTO ex_bridge_outbox (event_id, attempt_id, event_type, payload, created_at, next_attempt_at) VALUES ($1,$2,$3,$4,$5,$5) ON CONFLICT (attempt_id, event_type) DO NOTHING RETURNING event_id`, [eventId, attemptId, type, JSON.stringify(payload), now]);
  return r.rows.length > 0;
}

export const MAX_SEND_ATTEMPTS = 12;
/** 1, 2, 4 … minutes, at most an hour between tries. */
export const backoffMs = (attempts: number) => Math.min(60, 2 ** Math.max(0, attempts - 1)) * 60_000;

/** Sends due events. Called every few seconds by the runner engine. */
export async function flushOutbox(db: Db, cfg: BridgeConfig | null, now: Date, f?: FetchLike, limit = 50) {
  if (!cfg) return { sent: 0, failed: 0 };
  const due = (await db.query<{ event_id: string; payload: Record<string, unknown> | string; attempts: number }>(
    `SELECT event_id, payload, attempts FROM ex_bridge_outbox WHERE status = 'pending' AND next_attempt_at <= $1 ORDER BY created_at LIMIT $2`, [now, limit]
  )).rows;
  let sent = 0;
  let failed = 0;
  for (const e of due) {
    const payload = typeof e.payload === 'string' ? JSON.parse(e.payload) : e.payload;
    const err = await sendEvent(cfg, payload, now.getTime(), f);
    if (!err) {
      await db.query(`UPDATE ex_bridge_outbox SET status = 'sent', sent_at = $1, attempts = attempts + 1, last_error = NULL WHERE event_id = $2`, [now, e.event_id]);
      sent++;
    } else {
      const attempts = Number(e.attempts) + 1;
      const give = attempts >= MAX_SEND_ATTEMPTS;
      await db.query(`UPDATE ex_bridge_outbox SET status = $1, attempts = $2, last_error = $3, next_attempt_at = $4 WHERE event_id = $5`, [give ? 'failed' : 'pending', attempts, err.slice(0, 500), new Date(now.getTime() + backoffMs(attempts)), e.event_id]);
      failed++;
    }
  }
  return { sent, failed };
}

// ---------------------------------------------------------------------------
// The exam team's view
// ---------------------------------------------------------------------------

export async function bridgeStatus(db: Db, ctx: StaffCtx, cfg: BridgeConfig | null) {
  requirePerm(ctx, 'ex.sitting.view');
  const counts = (await db.query<{ status: string; n: string }>('SELECT status, COUNT(*)::INT AS n FROM ex_bridge_outbox GROUP BY status')).rows;
  const failed = (await db.query('SELECT event_id, event_type, attempt_id, attempts, last_error, created_at FROM ex_bridge_outbox WHERE status = $1 ORDER BY created_at DESC LIMIT 50', ['failed'])).rows;
  const stuck = (await db.query('SELECT event_id, event_type, attempt_id, attempts, last_error, next_attempt_at FROM ex_bridge_outbox WHERE status = $1 AND attempts > 0 ORDER BY created_at LIMIT 50', ['pending'])).rows;
  const launches = (await db.query(
    `SELECT l.created_at, l.tieedu_user_id, l.drive_ref, l.test_ref, s.title AS sitting_title, c.exam_id FROM ex_bridge_launch l JOIN ex_sitting s ON s.sitting_id = l.sitting_id JOIN ex_candidate c ON c.candidate_id = l.candidate_id ORDER BY l.created_at DESC LIMIT 30`
  )).rows;
  return { configured: !!cfg, provider: cfg?.provider ?? null, baseUrl: cfg?.baseUrl ?? null, outbox: Object.fromEntries(counts.map((c) => [c.status, Number(c.n)])), failed, retrying: stuck, launches };
}

export async function retryFailed(db: Db, ctx: StaffCtx, now: Date) {
  requirePerm(ctx, 'ex.sitting.manage');
  const r = await db.query(`UPDATE ex_bridge_outbox SET status = 'pending', attempts = 0, next_attempt_at = $1 WHERE status = 'failed' RETURNING event_id`, [now]);
  await db.tx((q) => appendAudit(q, { actor_type: 'staff', actor_id: ctx.staffId, action: 'bridge.retry_failed', target_type: 'bridge', target_id: 'outbox', detail: { events: r.rows.length }, ip: ctx.ip }, now));
  return { requeued: r.rows.length };
}

import type { Db, Queryable } from '../db/db';
import { randomToken, sha256 } from '../lib/crypto';
import { SESSION, sessionExpired, isLockedOut, type AttemptLike, LOCKOUT } from '../auth/rules';
import { newId } from '../lib/crypto';

/**
 * Opaque, revocable sessions. The cookie holds a random token; the database
 * holds only its SHA-256, so a database leak does not leak live sessions.
 * Sessions can be revoked one by one or all at once (disable, 2FA reset).
 */

export type Realm = 'staff' | 'candidate' | 'org';
export type Stage = '2fa_enroll' | '2fa_verify' | 'full';

export interface SessionRow {
  session_hash: string;
  realm: Realm;
  subject_id: string;
  stage: Stage;
  created_at: Date;
  last_seen_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
}

const limits = (realm: Realm, stage: Stage) =>
  realm === 'candidate' ? SESSION.candidate : stage === 'full' ? SESSION.staff : SESSION.challenge;

export async function createSession(
  q: Queryable,
  s: { realm: Realm; subject_id: string; stage: Stage; ip: string | null; user_agent: string | null },
  now: Date
): Promise<string> {
  const token = randomToken();
  const lim = limits(s.realm, s.stage);
  await q.query(
    `INSERT INTO ex_session (session_hash, realm, subject_id, stage, ip, user_agent, created_at, last_seen_at, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$7,$8)`,
    [sha256(token), s.realm, s.subject_id, s.stage, s.ip, (s.user_agent || '').slice(0, 300), now, new Date(now.getTime() + lim.absoluteMs)]
  );
  return token;
}

/** Returns the live session for a token, touching last_seen at most once a minute. */
export async function readSession(db: Db, token: string | undefined, realm: Realm, now: Date): Promise<SessionRow | null> {
  if (!token || token.length < 20 || token.length > 200) return null;
  const hash = sha256(token);
  const row = (await db.query<SessionRow>('SELECT * FROM ex_session WHERE session_hash = $1 AND realm = $2', [hash, realm])).rows[0];
  if (!row) return null;
  const s = { ...row, created_at: new Date(row.created_at), last_seen_at: new Date(row.last_seen_at), expires_at: new Date(row.expires_at), revoked_at: row.revoked_at ? new Date(row.revoked_at) : null };
  if (sessionExpired(s, limits(realm, s.stage).idleMs, now)) return null;
  if (now.getTime() - s.last_seen_at.getTime() > 60_000) {
    await db.query('UPDATE ex_session SET last_seen_at = $1 WHERE session_hash = $2', [now, hash]);
  }
  return s;
}

export async function revokeSession(q: Queryable, token: string | undefined, now: Date) {
  if (!token) return;
  await q.query('UPDATE ex_session SET revoked_at = $1 WHERE session_hash = $2 AND revoked_at IS NULL', [now, sha256(token)]);
}

export async function revokeAllFor(q: Queryable, realm: Realm, subject_id: string, now: Date) {
  await q.query('UPDATE ex_session SET revoked_at = $1 WHERE realm = $2 AND subject_id = $3 AND revoked_at IS NULL', [now, realm, subject_id]);
}

// ---------------------------------------------------------------------------
// Sign-in attempts and lockout
// ---------------------------------------------------------------------------

export async function lockedOut(q: Queryable, realm: string, email: string, ip: string, now: Date): Promise<boolean> {
  const since = new Date(now.getTime() - LOCKOUT.windowMs);
  const rows = (
    await q.query<{ email: string; ip: string; ok: boolean; at: Date }>(
      `SELECT email, ip, ok, at FROM ex_login_attempt
       WHERE realm = $1 AND at >= $2 AND ok = FALSE AND (email = $3 OR ip = $4)`,
      [realm, since, email, ip]
    )
  ).rows;
  const attempts: AttemptLike[] = rows.map((r) => ({ ...r, at: new Date(r.at) }));
  return isLockedOut(attempts, email, ip, now);
}

export async function recordAttempt(q: Queryable, realm: string, email: string, ip: string, ok: boolean, now: Date) {
  await q.query('INSERT INTO ex_login_attempt (attempt_id, realm, email, ip, ok, at) VALUES ($1,$2,$3,$4,$5,$6)', [newId(), realm, email, ip, ok, now]);
}

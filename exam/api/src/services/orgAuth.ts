import type { Db, Queryable } from '../db/db';
import { appendAudit } from '../audit/ledger';
import { decrypt, encrypt, randomToken, sha256 } from '../lib/crypto';
import { hashPassword, verifyPassword } from '../lib/password';
import { newTotpSecret, otpauthUri, verifyTotp } from '../lib/totp';
import { normaliseEmail, passwordProblem } from '../auth/rules';
import { ORG_MEMBER_ROLES, type OrgMemberRole } from '../auth/permissions';
import { ORG_ROLE_PERMISSIONS, type OrgPermission } from '../auth/orgPermissions';
import { createSession, lockedOut, recordAttempt, type SessionRow } from './sessions';
import { HOUR, HttpError, bad, forbidden, notFound } from './context';

/**
 * Sign-in for an organisation's own people (realm 'org'). Same rules as the
 * exam team: invite link, 12+ character password, mandatory authenticator
 * app with replay refusal and recovery codes, lockout after 5 failures.
 */

export interface MemberRow {
  member_id: string;
  org_id: string;
  email: string;
  name: string;
  role: OrgMemberRole;
  status: 'invited' | 'active' | 'removed';
  password_hash: string | null;
  totp_secret_enc: string | null;
  totp_enabled: boolean;
  totp_last_counter: string | null;
  recovery_codes: string[] | string;
}

export interface OrgCtx {
  memberId: string;
  orgId: string;
  orgName: string;
  orgType: string;
  orgStatus: string;
  email: string;
  name: string;
  role: OrgMemberRole;
  perms: Set<OrgPermission>;
  ip: string | null;
  now: Date;
}

const INVITE_MS = 72 * HOUR;

export const getMember = async (q: Queryable, memberId: string) =>
  (await q.query<MemberRow>('SELECT * FROM ex_org_member WHERE member_id = $1', [memberId])).rows[0] || null;

const audit = (q: Queryable, m: { member_id: string; org_id: string }, action: string, now: Date, ip: string | null, detail: Record<string, unknown> = {}) =>
  appendAudit(q, { actor_type: 'org_member', actor_id: m.member_id, action, target_type: 'org', target_id: m.org_id, detail, ip }, now);

/** Makes a one-time invite link for a member (staff or the org's owner calls this). */
export async function newMemberInvite(q: Queryable, memberId: string, by: string, now: Date): Promise<string> {
  const token = randomToken();
  await q.query('UPDATE ex_org_invite SET used_at = $1 WHERE member_id = $2 AND used_at IS NULL', [now, memberId]);
  await q.query('INSERT INTO ex_org_invite (token_hash, member_id, expires_at, created_by, created_at) VALUES ($1,$2,$3,$4,$5)', [sha256(token), memberId, new Date(now.getTime() + INVITE_MS), by, now]);
  return token;
}

async function liveInvite(q: Queryable, token: string, now: Date) {
  if (!token || token.length > 200) return null;
  const inv = (await q.query<{ member_id: string; expires_at: Date; used_at: Date | null }>('SELECT * FROM ex_org_invite WHERE token_hash = $1', [sha256(token)])).rows[0];
  if (!inv || inv.used_at || new Date(inv.expires_at) <= now) return null;
  return inv;
}

export async function describeInvite(db: Db, token: string, now: Date) {
  const inv = await liveInvite(db, token, now);
  if (!inv) return { valid: false as const };
  const m = (await db.query<MemberRow & { org_name: string }>('SELECT m.*, o.name AS org_name FROM ex_org_member m JOIN ex_org o ON o.org_id = m.org_id WHERE m.member_id = $1', [inv.member_id])).rows[0];
  if (!m || m.status !== 'invited') return { valid: false as const };
  return { valid: true as const, email: m.email, name: m.name, orgName: m.org_name };
}

export async function acceptInvite(db: Db, token: string, password: unknown, ip: string | null, now: Date) {
  return db.tx(async (q) => {
    const inv = await liveInvite(q, token, now);
    if (!inv) throw bad('This invite link is invalid or has expired. Ask your organisation owner or the TiEEdu team for a new one.');
    const m = await getMember(q, inv.member_id);
    if (!m || m.status !== 'invited') throw bad('This invite has already been used.');
    const problem = passwordProblem(password, 'staff', m.email);
    if (problem) throw bad(problem);
    await q.query(`UPDATE ex_org_member SET password_hash = $1, status = 'active' WHERE member_id = $2`, [await hashPassword(password as string), m.member_id]);
    await q.query('UPDATE ex_org_invite SET used_at = $1 WHERE token_hash = $2', [now, sha256(token)]);
    await audit(q, m, 'org_member.invite_accepted', now, ip, { email: m.email });
    return { email: m.email };
  });
}

export async function login(db: Db, input: { email: unknown; password: unknown; ip: string; userAgent: string | null }, now: Date) {
  const email = normaliseEmail(input.email);
  if (await lockedOut(db, 'org', email, input.ip, now)) throw new HttpError(429, 'Too many failed sign-ins. Wait 15 minutes and try again.', 'locked');
  const m = (await db.query<MemberRow & { org_status: string }>(`SELECT m.*, o.status AS org_status FROM ex_org_member m JOIN ex_org o ON o.org_id = m.org_id WHERE m.email = $1 AND m.status <> 'removed'`, [email])).rows[0];
  const ok = await verifyPassword(typeof input.password === 'string' ? input.password : '', m?.password_hash);
  if (!m || !ok || m.status !== 'active') {
    await recordAttempt(db, 'org', email, input.ip, false, now);
    throw new HttpError(401, 'Email or password is wrong.');
  }
  if (m.org_status === 'suspended') throw forbidden('Your organisation is suspended. Contact the TiEEdu Exam team.');
  return db.tx(async (q) => {
    await recordAttempt(q, 'org', email, input.ip, true, now);
    const stage = m.totp_enabled ? '2fa_verify' : '2fa_enroll';
    return { token: await createSession(q, { realm: 'org', subject_id: m.member_id, stage, ip: input.ip, user_agent: input.userAgent }, now), stage };
  });
}

export async function startEnrollment(db: Db, session: SessionRow, key: Buffer) {
  if (session.stage !== '2fa_enroll') throw bad('Two-factor is already set up.');
  const m = await getMember(db, session.subject_id);
  if (!m) throw notFound();
  let secret: string;
  if (m.totp_secret_enc && !m.totp_enabled) secret = decrypt(m.totp_secret_enc, key);
  else {
    secret = newTotpSecret();
    await db.query('UPDATE ex_org_member SET totp_secret_enc = $1 WHERE member_id = $2', [encrypt(secret, key), m.member_id]);
  }
  return { secret, otpauth: otpauthUri(secret, m.email, 'TiEEdu Exam (organisation)') };
}

const recoveryCodes = () => Array.from({ length: 8 }, () => randomToken(8).replace(/[-_]/g, 'x').slice(0, 10).toUpperCase());

export async function confirmEnrollment(db: Db, session: SessionRow, oldToken: string, code: unknown, key: Buffer, ip: string | null, ua: string | null, now: Date) {
  if (session.stage !== '2fa_enroll') throw bad('Two-factor is already set up.');
  return db.tx(async (q) => {
    const m = await getMember(q, session.subject_id);
    if (!m?.totp_secret_enc) throw bad('Start the set-up again.');
    const counter = verifyTotp(decrypt(m.totp_secret_enc, key), String(code ?? '').trim(), now.getTime(), null);
    if (counter === null) throw bad('That code is not right. Check the time on your phone and try the newest code.');
    const codes = recoveryCodes();
    await q.query('UPDATE ex_org_member SET totp_enabled = TRUE, totp_last_counter = $1, recovery_codes = $2, last_login_at = $3 WHERE member_id = $4', [counter, JSON.stringify(codes.map(sha256)), now, m.member_id]);
    await q.query('UPDATE ex_session SET revoked_at = $1 WHERE session_hash = $2', [now, sha256(oldToken)]);
    const token = await createSession(q, { realm: 'org', subject_id: m.member_id, stage: 'full', ip, user_agent: ua }, now);
    await audit(q, m, 'org_member.2fa_enrolled', now, ip);
    return { token, recoveryCodes: codes };
  });
}

export async function verifySecondFactor(db: Db, session: SessionRow, oldToken: string, input: { code?: unknown; recoveryCode?: unknown }, key: Buffer, ip: string, ua: string | null, now: Date) {
  if (session.stage !== '2fa_verify') throw bad('This sign-in does not need a code.');
  const m = await getMember(db, session.subject_id);
  if (!m || m.status !== 'active' || !m.totp_enabled || !m.totp_secret_enc) throw new HttpError(401, 'Sign in again.');
  if (await lockedOut(db, 'org_2fa', m.email, ip, now)) throw new HttpError(429, 'Too many wrong codes. Wait 15 minutes and try again.', 'locked');
  const codes: string[] = Array.isArray(m.recovery_codes) ? m.recovery_codes : JSON.parse(m.recovery_codes || '[]');
  let counter: number | null = null;
  let used: string | null = null;
  if (typeof input.recoveryCode === 'string' && input.recoveryCode.trim()) {
    const h = sha256(input.recoveryCode.trim().toUpperCase());
    if (codes.includes(h)) used = h;
  } else {
    counter = verifyTotp(decrypt(m.totp_secret_enc, key), String(input.code ?? '').trim(), now.getTime(), m.totp_last_counter === null ? null : Number(m.totp_last_counter));
  }
  if (counter === null && !used) {
    await recordAttempt(db, 'org_2fa', m.email, ip, false, now);
    throw new HttpError(401, 'That code is not right, or it was already used. Wait for the next code.');
  }
  return db.tx(async (q) => {
    if (used) await q.query('UPDATE ex_org_member SET recovery_codes = $1 WHERE member_id = $2', [JSON.stringify(codes.filter((c) => c !== used)), m.member_id]);
    else await q.query('UPDATE ex_org_member SET totp_last_counter = $1 WHERE member_id = $2', [counter, m.member_id]);
    await q.query('UPDATE ex_org_member SET last_login_at = $1 WHERE member_id = $2', [now, m.member_id]);
    await q.query('UPDATE ex_session SET revoked_at = $1 WHERE session_hash = $2', [now, sha256(oldToken)]);
    const token = await createSession(q, { realm: 'org', subject_id: m.member_id, stage: 'full', ip, user_agent: ua }, now);
    await audit(q, m, used ? 'org_member.login_recovery_code' : 'org_member.login', now, ip);
    return { token };
  });
}

/** Acting context for a full org session; null if the member or org can no longer be used. */
export async function orgContext(db: Db, session: SessionRow, ip: string | null, now: Date): Promise<OrgCtx | null> {
  const m = (await db.query<MemberRow & { org_name: string; org_type: string; org_status: string }>(
    `SELECT m.*, o.name AS org_name, o.type AS org_type, o.status AS org_status FROM ex_org_member m JOIN ex_org o ON o.org_id = m.org_id WHERE m.member_id = $1`,
    [session.subject_id]
  )).rows[0];
  if (!m || m.status !== 'active' || !m.totp_enabled || m.org_status === 'suspended') return null;
  if (!(ORG_MEMBER_ROLES as readonly string[]).includes(m.role)) return null;
  return {
    memberId: m.member_id, orgId: m.org_id, orgName: m.org_name, orgType: m.org_type, orgStatus: m.org_status,
    email: m.email, name: m.name, role: m.role, perms: new Set(ORG_ROLE_PERMISSIONS[m.role]), ip, now,
  };
}

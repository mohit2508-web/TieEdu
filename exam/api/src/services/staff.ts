import bcrypt from 'bcryptjs';
import type { Db, Queryable } from '../db/db';
import {
  MAX_SUPER_ADMINS,
  ROLES_NEEDING_APPROVAL,
  STAFF_ROLE_LABELS,
  assignableRoles,
  isStaffRole,
  permissionsFor,
  type StaffRole,
} from '../auth/permissions';
import { checkerProblem, isEmail, normaliseEmail, passwordProblem } from '../auth/rules';
import { appendAudit } from '../audit/ledger';
import { decrypt, encrypt, newId, randomToken, sha256 } from '../lib/crypto';
import { newTotpSecret, otpauthUri, verifyTotp } from '../lib/totp';
import { createSession, lockedOut, recordAttempt, revokeAllFor, type SessionRow } from './sessions';
import { HOUR, HttpError, audit, bad, closeTasksFor, conflict, forbidden, notFound, openTask, requirePerm, str, type StaffCtx } from './context';

/**
 * Exam staff: sign-in with mandatory 2FA, invites, roles with two-person
 * approval (TIEEDU_EXAM_PORTAL_PLAN.md §3.3, §5).
 */

export interface StaffRow {
  staff_id: string;
  email: string;
  name: string;
  password_hash: string | null;
  totp_secret_enc: string | null;
  totp_enabled: boolean;
  totp_last_counter: string | null;
  recovery_codes: string[] | string;
  status: 'invited' | 'active' | 'disabled';
  created_at: Date;
  last_login_at: Date | null;
}

const INVITE_MS = 72 * HOUR;
const BCRYPT_ROUNDS = 12;
// Compared against when the email is unknown, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('tieedu-exam-dummy-password', 10);

export const publicStaff = (s: StaffRow, roles: { role: string; status: string }[] = []) => ({
  staffId: s.staff_id,
  email: s.email,
  name: s.name,
  status: s.status,
  twoFactor: s.totp_enabled,
  createdAt: s.created_at,
  lastLoginAt: s.last_login_at,
  roles: roles.map((r) => ({ role: r.role, label: STAFF_ROLE_LABELS[r.role as StaffRole] || r.role, status: r.status })),
});

export async function getStaff(q: Queryable, staffId: string): Promise<StaffRow | null> {
  return (await q.query<StaffRow>('SELECT * FROM ex_staff WHERE staff_id = $1', [staffId])).rows[0] || null;
}

export async function activeRoles(q: Queryable, staffId: string): Promise<StaffRole[]> {
  const rows = (await q.query<{ role: string }>(`SELECT role FROM ex_staff_role WHERE staff_id = $1 AND status = 'active'`, [staffId])).rows;
  return rows.map((r) => r.role).filter(isStaffRole);
}

async function countSuperAdmins(q: Queryable, statuses: string[]): Promise<number> {
  const r = (
    await q.query<{ n: string }>(
      `SELECT COUNT(*)::INT AS n FROM ex_staff_role sr JOIN ex_staff s ON s.staff_id = sr.staff_id
       WHERE sr.role = 'super_admin' AND sr.status = ANY($1) AND s.status <> 'disabled'`,
      [statuses]
    )
  ).rows[0];
  return Number(r?.n ?? 0);
}

async function newInvite(q: Queryable, staffId: string, by: string | null, now: Date): Promise<string> {
  const token = randomToken();
  await q.query(`UPDATE ex_staff_invite SET used_at = $1 WHERE staff_id = $2 AND used_at IS NULL`, [now, staffId]);
  await q.query('INSERT INTO ex_staff_invite (token_hash, staff_id, expires_at, created_by, created_at) VALUES ($1,$2,$3,$4,$5)', [
    sha256(token),
    staffId,
    new Date(now.getTime() + INVITE_MS),
    by,
    now,
  ]);
  return token;
}

// ---------------------------------------------------------------------------
// Bootstrap: the very first super admin (CLI only)
// ---------------------------------------------------------------------------

export async function bootstrapSuperAdmin(db: Db, input: { email: string; name: string }, now = new Date()): Promise<{ staffId: string; inviteToken: string }> {
  const email = normaliseEmail(input.email);
  if (!isEmail(email)) throw bad('Enter a valid email.');
  if (!str(input.name)) throw bad('Enter a name.');
  return db.tx(async (q) => {
    // Break-glass guard: this path only works on an empty console.
    const existing = (await q.query<{ n: string }>(`SELECT COUNT(*)::INT AS n FROM ex_staff_role WHERE role = 'super_admin' AND status IN ('active','pending')`)).rows[0];
    if (Number(existing?.n) > 0) throw conflict('A super admin already exists. Add more people from the console, not from the command line.');
    const staffId = newId();
    await q.query(`INSERT INTO ex_staff (staff_id, email, name, status, created_by, created_at, updated_at) VALUES ($1,$2,$3,'invited','bootstrap',$4,$4)`, [staffId, email, str(input.name), now]);
    await q.query(`INSERT INTO ex_staff_role (staff_id, role, status, granted_by, approved_by, approved_at, created_at) VALUES ($1,'super_admin','active','bootstrap','bootstrap',$2,$2)`, [staffId, now]);
    const inviteToken = await newInvite(q, staffId, 'bootstrap', now);
    await appendAudit(q, { actor_type: 'system', actor_id: 'bootstrap', action: 'staff.bootstrap_super_admin', target_type: 'staff', target_id: staffId, detail: { email } }, now);
    return { staffId, inviteToken };
  });
}

// ---------------------------------------------------------------------------
// Invites
// ---------------------------------------------------------------------------

async function liveInvite(q: Queryable, token: string, now: Date) {
  if (!token || token.length > 200) return null;
  const inv = (await q.query<{ staff_id: string; expires_at: Date; used_at: Date | null }>('SELECT staff_id, expires_at, used_at FROM ex_staff_invite WHERE token_hash = $1', [sha256(token)])).rows[0];
  if (!inv || inv.used_at || new Date(inv.expires_at).getTime() <= now.getTime()) return null;
  return inv;
}

export async function describeInvite(db: Db, token: string, now = new Date()) {
  const inv = await liveInvite(db, token, now);
  if (!inv) return { valid: false as const };
  const s = await getStaff(db, inv.staff_id);
  if (!s || s.status !== 'invited') return { valid: false as const };
  return { valid: true as const, email: s.email, name: s.name };
}

export async function acceptInvite(db: Db, token: string, password: unknown, ip: string | null, now = new Date()) {
  return db.tx(async (q) => {
    const inv = await liveInvite(q, token, now);
    if (!inv) throw bad('This invite link is invalid or has expired. Ask your admin for a new one.');
    const s = await getStaff(q, inv.staff_id);
    if (!s || s.status !== 'invited') throw bad('This invite has already been used.');
    const problem = passwordProblem(password, 'staff', s.email);
    if (problem) throw bad(problem);
    const hash = await bcrypt.hash(password as string, BCRYPT_ROUNDS);
    await q.query(`UPDATE ex_staff SET password_hash = $1, status = 'active', updated_at = $2 WHERE staff_id = $3`, [hash, now, s.staff_id]);
    await q.query('UPDATE ex_staff_invite SET used_at = $1 WHERE token_hash = $2', [now, sha256(token)]);
    await appendAudit(q, { actor_type: 'staff', actor_id: s.staff_id, action: 'staff.invite_accepted', target_type: 'staff', target_id: s.staff_id, ip }, now);
    return { email: s.email };
  });
}

// ---------------------------------------------------------------------------
// Sign-in: password, then 2FA (enrol on first sign-in, verify after that)
// ---------------------------------------------------------------------------

export async function login(db: Db, input: { email: unknown; password: unknown; ip: string; userAgent: string | null; superAdminIps: string[] }, now = new Date()) {
  const email = normaliseEmail(input.email);
  const password = typeof input.password === 'string' ? input.password : '';
  if (await lockedOut(db, 'staff', email, input.ip, now)) {
    throw new HttpError(429, 'Too many failed sign-ins. Wait 15 minutes and try again.', 'locked');
  }
  const s = (await db.query<StaffRow>('SELECT * FROM ex_staff WHERE email = $1', [email])).rows[0];
  const ok = await bcrypt.compare(password, s?.password_hash || DUMMY_HASH);
  if (!s || !ok || !s.password_hash || s.status !== 'active') {
    await recordAttempt(db, 'staff', email, input.ip, false, now);
    throw new HttpError(401, 'Email or password is wrong.');
  }
  const roles = await activeRoles(db, s.staff_id);
  if (roles.length === 0) {
    await recordAttempt(db, 'staff', email, input.ip, false, now);
    throw new HttpError(403, 'Your account has no active role yet. Ask your admin.');
  }
  return db.tx(async (q) => {
    if (roles.includes('super_admin') && input.superAdminIps.length > 0 && !input.superAdminIps.includes(input.ip)) {
      await appendAudit(q, { actor_type: 'staff', actor_id: s.staff_id, action: 'staff.login_blocked_ip', target_type: 'staff', target_id: s.staff_id, ip: input.ip }, now);
      throw forbidden('Super admin sign-in is only allowed from the approved office network.');
    }
    await recordAttempt(q, 'staff', email, input.ip, true, now);
    const stage = s.totp_enabled ? '2fa_verify' : '2fa_enroll';
    const token = await createSession(q, { realm: 'staff', subject_id: s.staff_id, stage, ip: input.ip, user_agent: input.userAgent }, now);
    return { token, stage };
  });
}

export async function startEnrollment(db: Db, session: SessionRow, dataKey: Buffer) {
  if (session.stage !== '2fa_enroll') throw bad('Two-factor is already set up for this account.');
  const s = await getStaff(db, session.subject_id);
  if (!s) throw notFound();
  let secret: string;
  if (s.totp_secret_enc && !s.totp_enabled) {
    secret = decrypt(s.totp_secret_enc, dataKey);
  } else {
    secret = newTotpSecret();
    await db.query('UPDATE ex_staff SET totp_secret_enc = $1, updated_at = NOW() WHERE staff_id = $2', [encrypt(secret, dataKey), s.staff_id]);
  }
  return { secret, otpauth: otpauthUri(secret, s.email) };
}

const newRecoveryCodes = () => Array.from({ length: 8 }, () => randomToken(8).replace(/[-_]/g, 'x').slice(0, 10).toUpperCase());

/** Confirms the first code, turns 2FA on, rotates the session to a full one. */
export async function confirmEnrollment(db: Db, session: SessionRow, oldToken: string, code: unknown, dataKey: Buffer, ip: string | null, userAgent: string | null, now = new Date()) {
  if (session.stage !== '2fa_enroll') throw bad('Two-factor is already set up for this account.');
  return db.tx(async (q) => {
    const s = await getStaff(q, session.subject_id);
    if (!s?.totp_secret_enc) throw bad('Start the set-up again.');
    const counter = verifyTotp(decrypt(s.totp_secret_enc, dataKey), String(code ?? '').trim(), now.getTime(), null);
    if (counter === null) throw bad('That code is not right. Check the time on your phone and try the newest code.');
    const codes = newRecoveryCodes();
    await q.query(`UPDATE ex_staff SET totp_enabled = TRUE, totp_last_counter = $1, recovery_codes = $2, last_login_at = $3, updated_at = $3 WHERE staff_id = $4`, [
      counter,
      JSON.stringify(codes.map(sha256)),
      now,
      s.staff_id,
    ]);
    await q.query('UPDATE ex_session SET revoked_at = $1 WHERE session_hash = $2', [now, sha256(oldToken)]);
    const token = await createSession(q, { realm: 'staff', subject_id: s.staff_id, stage: 'full', ip, user_agent: userAgent }, now);
    await appendAudit(q, { actor_type: 'staff', actor_id: s.staff_id, action: 'staff.2fa_enrolled', target_type: 'staff', target_id: s.staff_id, ip }, now);
    return { token, recoveryCodes: codes };
  });
}

/** Second step of every later sign-in: an authenticator code or one recovery code. */
export async function verifySecondFactor(db: Db, session: SessionRow, oldToken: string, input: { code?: unknown; recoveryCode?: unknown }, dataKey: Buffer, ip: string, userAgent: string | null, now = new Date()) {
  if (session.stage !== '2fa_verify') throw bad('This sign-in does not need a code.');
  const s = await getStaff(db, session.subject_id);
  if (!s || s.status !== 'active' || !s.totp_enabled || !s.totp_secret_enc) throw new HttpError(401, 'Sign in again.');
  if (await lockedOut(db, 'staff_2fa', s.email, ip, now)) throw new HttpError(429, 'Too many wrong codes. Wait 15 minutes and try again.', 'locked');

  const codes: string[] = Array.isArray(s.recovery_codes) ? s.recovery_codes : JSON.parse(s.recovery_codes || '[]');
  let counter: number | null = null;
  let usedRecovery: string | null = null;
  if (typeof input.recoveryCode === 'string' && input.recoveryCode.trim()) {
    const h = sha256(input.recoveryCode.trim().toUpperCase());
    if (codes.includes(h)) usedRecovery = h;
  } else {
    const last = s.totp_last_counter === null ? null : Number(s.totp_last_counter);
    counter = verifyTotp(decrypt(s.totp_secret_enc, dataKey), String(input.code ?? '').trim(), now.getTime(), last);
  }
  if (counter === null && !usedRecovery) {
    await recordAttempt(db, 'staff_2fa', s.email, ip, false, now);
    throw new HttpError(401, 'That code is not right, or it was already used. Wait for the next code.');
  }
  return db.tx(async (q) => {
    if (usedRecovery) {
      await q.query('UPDATE ex_staff SET recovery_codes = $1 WHERE staff_id = $2', [JSON.stringify(codes.filter((c) => c !== usedRecovery)), s.staff_id]);
    } else {
      await q.query('UPDATE ex_staff SET totp_last_counter = $1 WHERE staff_id = $2', [counter, s.staff_id]);
    }
    await q.query('UPDATE ex_staff SET last_login_at = $1 WHERE staff_id = $2', [now, s.staff_id]);
    await q.query('UPDATE ex_session SET revoked_at = $1 WHERE session_hash = $2', [now, sha256(oldToken)]);
    const token = await createSession(q, { realm: 'staff', subject_id: s.staff_id, stage: 'full', ip, user_agent: userAgent }, now);
    await appendAudit(q, { actor_type: 'staff', actor_id: s.staff_id, action: usedRecovery ? 'staff.login_recovery_code' : 'staff.login', target_type: 'staff', target_id: s.staff_id, ip, detail: usedRecovery ? { recovery_codes_left: codes.length - 1 } : {} }, now);
    return { token };
  });
}

// ---------------------------------------------------------------------------
// Managing staff
// ---------------------------------------------------------------------------

export async function listStaff(db: Db, ctx: StaffCtx) {
  requirePerm(ctx, 'ex.staff.view');
  const staff = (await db.query<StaffRow>('SELECT * FROM ex_staff ORDER BY created_at')).rows;
  const roles = (await db.query<{ staff_id: string; role: string; status: string; granted_by: string | null }>(`SELECT staff_id, role, status, granted_by FROM ex_staff_role WHERE status IN ('active','pending')`)).rows;
  return staff.map((s) => publicStaff(s, roles.filter((r) => r.staff_id === s.staff_id)));
}

/** Grants one role inside a transaction. Approval-gated roles start as pending. */
async function grantRoleTx(q: Queryable, ctx: StaffCtx, staffId: string, role: StaffRole) {
  if (!assignableRoles(ctx.roles).includes(role)) throw forbidden(`You cannot give the ${STAFF_ROLE_LABELS[role]} role.`);
  const existing = (await q.query<{ status: string }>('SELECT status FROM ex_staff_role WHERE staff_id = $1 AND role = $2', [staffId, role])).rows[0];
  if (existing && (existing.status === 'active' || existing.status === 'pending')) throw conflict('This person already has (or is waiting for) that role.');

  let status: 'active' | 'pending' = ROLES_NEEDING_APPROVAL.includes(role) ? 'pending' : 'active';
  let bootstrapPair = false;
  if (role === 'super_admin' && (await countSuperAdmins(q, ['active', 'pending'])) >= MAX_SUPER_ADMINS) {
    throw conflict(`There can be at most ${MAX_SUPER_ADMINS} super admins.`);
  }
  // While there is only ONE super admin, nobody else can be the checker, so
  // their grants take effect at once and are marked in the audit log. The ops
  // home page warns until a second super admin exists (§3.3).
  if (status === 'pending' && ctx.roles.includes('super_admin') && (await countSuperAdmins(q, ['active'])) === 1) {
    status = 'active';
    bootstrapPair = true;
  }
  if (existing) {
    await q.query(`UPDATE ex_staff_role SET status = $1, granted_by = $2, approved_by = $3, approved_at = $4, revoked_by = NULL, revoked_at = NULL, created_at = $5 WHERE staff_id = $6 AND role = $7`, [
      status, ctx.staffId, status === 'active' ? ctx.staffId : null, status === 'active' ? ctx.now : null, ctx.now, staffId, role,
    ]);
  } else {
    await q.query(`INSERT INTO ex_staff_role (staff_id, role, status, granted_by, approved_by, approved_at, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [
      staffId, role, status, ctx.staffId, status === 'active' ? ctx.staffId : null, status === 'active' ? ctx.now : null, ctx.now,
    ]);
  }
  await audit(q, ctx, { action: status === 'pending' ? 'staff.role_requested' : 'staff.role_granted', target_type: 'staff', target_id: staffId, detail: { role, bootstrap_pair: bootstrapPair || undefined } });
  if (status === 'pending') {
    await openTask(q, { kind: 'approve_role', title: `Approve ${STAFF_ROLE_LABELS[role]} role`, ref_type: 'staff_role', ref_id: `${staffId}:${role}`, assignee_role: 'super_admin', dueInMs: 48 * HOUR }, ctx.now);
  }
  return status;
}

export async function createStaff(db: Db, ctx: StaffCtx, input: { email: unknown; name: unknown; roles: unknown }, webUrl: string) {
  requirePerm(ctx, 'ex.staff.manage');
  const email = normaliseEmail(input.email);
  const name = str(input.name, 120);
  const roles = Array.isArray(input.roles) ? [...new Set(input.roles)] : [];
  if (!isEmail(email)) throw bad('Enter a valid email.');
  if (!name) throw bad('Enter a name.');
  if (roles.length === 0 || !roles.every(isStaffRole)) throw bad('Pick at least one valid role.');
  return db.tx(async (q) => {
    if ((await q.query('SELECT 1 FROM ex_staff WHERE email = $1', [email])).rows.length) throw conflict('A staff account with this email already exists.');
    const staffId = newId();
    await q.query(`INSERT INTO ex_staff (staff_id, email, name, status, created_by, created_at, updated_at) VALUES ($1,$2,$3,'invited',$4,$5,$5)`, [staffId, email, name, ctx.staffId, ctx.now]);
    await audit(q, ctx, { action: 'staff.created', target_type: 'staff', target_id: staffId, detail: { email, name } });
    const statuses: Record<string, string> = {};
    for (const r of roles as StaffRole[]) statuses[r] = await grantRoleTx(q, ctx, staffId, r);
    const token = await newInvite(q, staffId, ctx.staffId, ctx.now);
    return { staffId, roles: statuses, inviteUrl: `${webUrl}/ops/invite/${token}` };
  });
}

export async function reinvite(db: Db, ctx: StaffCtx, staffId: string, webUrl: string) {
  requirePerm(ctx, 'ex.staff.manage');
  return db.tx(async (q) => {
    const s = await getStaff(q, staffId);
    if (!s) throw notFound();
    if (s.status !== 'invited') throw bad('This person has already set a password.');
    const token = await newInvite(q, staffId, ctx.staffId, ctx.now);
    await audit(q, ctx, { action: 'staff.reinvited', target_type: 'staff', target_id: staffId });
    return { inviteUrl: `${webUrl}/ops/invite/${token}` };
  });
}

export async function grantRole(db: Db, ctx: StaffCtx, staffId: string, role: unknown) {
  requirePerm(ctx, 'ex.staff.manage');
  if (!isStaffRole(role)) throw bad('Unknown role.');
  return db.tx(async (q) => {
    const s = await getStaff(q, staffId);
    if (!s || s.status === 'disabled') throw notFound('No active staff account.');
    return { status: await grantRoleTx(q, ctx, staffId, role) };
  });
}

/** The second person's decision on a pending role. Only super admins decide. */
export async function decideRole(db: Db, ctx: StaffCtx, staffId: string, role: unknown, approve: boolean) {
  if (!ctx.roles.includes('super_admin')) throw forbidden('Only a super admin can approve this role.');
  if (!isStaffRole(role)) throw bad('Unknown role.');
  return db.tx(async (q) => {
    const r = (await q.query<{ status: string; granted_by: string | null }>('SELECT status, granted_by FROM ex_staff_role WHERE staff_id = $1 AND role = $2 FOR UPDATE', [staffId, role])).rows[0];
    if (!r || r.status !== 'pending') throw bad('There is no pending request for this role.');
    const problem = checkerProblem(r.granted_by, ctx.staffId, [staffId]);
    if (problem) throw forbidden(problem);
    if (approve && role === 'super_admin' && (await countSuperAdmins(q, ['active'])) >= MAX_SUPER_ADMINS) throw conflict(`There can be at most ${MAX_SUPER_ADMINS} super admins.`);
    await q.query(`UPDATE ex_staff_role SET status = $1, approved_by = $2, approved_at = $3 WHERE staff_id = $4 AND role = $5`, [approve ? 'active' : 'rejected', ctx.staffId, ctx.now, staffId, role]);
    await closeTasksFor(q, 'staff_role', `${staffId}:${role}`, 'approve_role', ctx.staffId, ctx.now);
    await audit(q, ctx, { action: approve ? 'staff.role_approved' : 'staff.role_rejected', target_type: 'staff', target_id: staffId, detail: { role, maker: r.granted_by } });
    return { status: approve ? 'active' : 'rejected' };
  });
}

export async function revokeRole(db: Db, ctx: StaffCtx, staffId: string, role: unknown) {
  requirePerm(ctx, 'ex.staff.manage');
  if (!isStaffRole(role)) throw bad('Unknown role.');
  if (!assignableRoles(ctx.roles).includes(role)) throw forbidden('You cannot remove this role.');
  return db.tx(async (q) => {
    const r = (await q.query<{ status: string }>('SELECT status FROM ex_staff_role WHERE staff_id = $1 AND role = $2 FOR UPDATE', [staffId, role])).rows[0];
    if (!r || (r.status !== 'active' && r.status !== 'pending')) throw bad('This person does not have that role.');
    if (role === 'super_admin' && r.status === 'active' && (await countSuperAdmins(q, ['active'])) <= 1) throw conflict('You cannot remove the last super admin.');
    await q.query(`UPDATE ex_staff_role SET status = 'revoked', revoked_by = $1, revoked_at = $2 WHERE staff_id = $3 AND role = $4`, [ctx.staffId, ctx.now, staffId, role]);
    await closeTasksFor(q, 'staff_role', `${staffId}:${role}`, 'approve_role', ctx.staffId, ctx.now);
    await revokeAllFor(q, 'staff', staffId, ctx.now);
    await audit(q, ctx, { action: 'staff.role_revoked', target_type: 'staff', target_id: staffId, detail: { role } });
    return { status: 'revoked' };
  });
}

export async function setDisabled(db: Db, ctx: StaffCtx, staffId: string, disabled: boolean) {
  requirePerm(ctx, 'ex.staff.manage');
  if (staffId === ctx.staffId) throw bad('You cannot disable your own account.');
  return db.tx(async (q) => {
    const s = await getStaff(q, staffId);
    if (!s) throw notFound();
    const theirRoles = await activeRoles(q, staffId);
    if (theirRoles.some((r) => !assignableRoles(ctx.roles).includes(r))) throw forbidden('You cannot change an account that has a higher role than yours.');
    if (disabled && theirRoles.includes('super_admin') && (await countSuperAdmins(q, ['active'])) <= 1) throw conflict('You cannot disable the last super admin.');
    const next = disabled ? 'disabled' : s.password_hash ? 'active' : 'invited';
    await q.query('UPDATE ex_staff SET status = $1, updated_at = $2 WHERE staff_id = $3', [next, ctx.now, staffId]);
    if (disabled) await revokeAllFor(q, 'staff', staffId, ctx.now);
    await audit(q, ctx, { action: disabled ? 'staff.disabled' : 'staff.enabled', target_type: 'staff', target_id: staffId });
    return { status: next };
  });
}

/** Lost phone: a super admin clears 2FA; the person sets it up again at next sign-in. */
export async function resetTwoFactor(db: Db, ctx: StaffCtx, staffId: string) {
  if (!ctx.roles.includes('super_admin')) throw forbidden('Only a super admin can reset two-factor.');
  if (staffId === ctx.staffId) throw bad('Ask the other super admin to reset your two-factor.');
  return db.tx(async (q) => {
    const s = await getStaff(q, staffId);
    if (!s) throw notFound();
    await q.query(`UPDATE ex_staff SET totp_enabled = FALSE, totp_secret_enc = NULL, totp_last_counter = NULL, recovery_codes = '[]', updated_at = $1 WHERE staff_id = $2`, [ctx.now, staffId]);
    await revokeAllFor(q, 'staff', staffId, ctx.now);
    await audit(q, ctx, { action: 'staff.2fa_reset', target_type: 'staff', target_id: staffId });
    return { ok: true };
  });
}

/** Builds the acting context for a full staff session (null if the account is no longer usable). */
export async function staffContext(db: Db, session: SessionRow, ip: string | null, now: Date): Promise<StaffCtx | null> {
  const s = await getStaff(db, session.subject_id);
  if (!s || s.status !== 'active' || !s.totp_enabled) return null;
  const roles = await activeRoles(db, s.staff_id);
  if (roles.length === 0) return null;
  return { staffId: s.staff_id, email: s.email, roles, perms: permissionsFor(roles), ip, now };
}

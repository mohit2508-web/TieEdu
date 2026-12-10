import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import QRCode from 'qrcode';
import type { Request, Response } from 'express';
import { getPool } from '../db/client';
import { JWT_SECRET } from '../middleware/auth';
import { decryptPii, encryptPii } from './pii';
import { newTotpSecret, otpauthUri, verifyTotp } from './totp';
import type { PlacementRole } from './permissions';

/**
 * Staff two-step sign-in for Placement Cloud (TPO_PLACEMENT_CLOUD_PLAN.md §9.3).
 *
 * The roles that can see or export the whole college (and the platform super
 * admin) must pass an authenticator code before any data route answers.
 * Passing it sets a signed, httpOnly step-up cookie scoped to /api/placement:
 *  - sliding 30-minute idle timeout (re-issued on every data request),
 *  - 12-hour absolute limit, after which the code is asked again.
 * /api/placement/me is not gated, so the portal can show the 2FA screen.
 *
 * PLACEMENT_2FA=off turns enforcement off (local demos only).
 */

export const TWOFA_ROLES: PlacementRole[] = ['super_admin', 'tpo_head', 'tpo_officer', 'data_officer'];
export const P2FA_COOKIE = 'tieedu_p2fa';
export const IDLE_MS = 30 * 60 * 1000;
export const ABSOLUTE_MS = 12 * 60 * 60 * 1000;
export const MAX_FAILURES = 5;
export const LOCK_MS = 15 * 60 * 1000;
export const RECOVERY_CODES = 8;

export class TwofaError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
    this.name = 'TwofaError';
  }
}

export const twofaEnforced = (): boolean => (process.env.PLACEMENT_2FA || 'on').toLowerCase() !== 'off';
export const rolesNeed2fa = (roles: PlacementRole[]): boolean => roles.some((r) => TWOFA_ROLES.includes(r));

const stepUpKey = () => `${JWT_SECRET}:placement-2fa`;

export function signStepUp(userId: string, since: number = Date.now()): string {
  return jwt.sign({ sub: userId, k: 'p2fa', since }, stepUpKey(), { expiresIn: Math.floor(IDLE_MS / 1000) });
}

/** Returns the original verification time when the token is valid for this user, else null. */
export function readStepUp(token: unknown, userId: string, now: number = Date.now()): number | null {
  if (typeof token !== 'string' || !token) return null;
  try {
    const p = jwt.verify(token, stepUpKey()) as { sub?: string; k?: string; since?: number };
    if (p.k !== 'p2fa' || p.sub !== userId || typeof p.since !== 'number') return null;
    if (now - p.since > ABSOLUTE_MS) return null;
    return p.since;
  } catch {
    return null;
  }
}

export function setStepUpCookie(res: Response, userId: string, since: number = Date.now()): void {
  res.cookie(P2FA_COOKIE, signStepUp(userId, since), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    // '/api', not '/api/placement': the college view of prep programmes
    // (/api/pp/tpo) sits behind the same placement 2FA gate and must see it.
    path: '/api',
    maxAge: IDLE_MS,
  });
}

export function clearStepUpCookie(res: Response): void {
  res.clearCookie(P2FA_COOKIE, { path: '/api' });
  // Cookies set before the path widened.
  res.clearCookie(P2FA_COOKIE, { path: '/api/placement' });
}

export const stepUpOf = (req: Request, userId: string): number | null => readStepUp((req as any).cookies?.[P2FA_COOKIE], userId);

const hash = (s: string) => crypto.createHash('sha256').update(s.replace(/[^a-z0-9]/gi, '').toLowerCase()).digest('hex');

function newRecoveryCodes(): string[] {
  return Array.from({ length: RECOVERY_CODES }, () => {
    const raw = crypto.randomBytes(8).toString('base64url').replace(/[^a-zA-Z0-9]/g, '').toLowerCase().padEnd(10, 'x').slice(0, 10);
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
}

async function rowOf(userId: string) {
  const r = await getPool().query(`SELECT * FROM placement_staff_2fa WHERE user_id = $1`, [userId]);
  return r.rows?.[0] || null;
}

export async function twofaStatus(userId: string) {
  const row = await rowOf(userId);
  return {
    enrolled: Boolean(row?.enabled_at),
    recovery_left: Array.isArray(row?.recovery) ? row.recovery.length : 0,
    locked_until: row?.locked_until && new Date(row.locked_until).getTime() > Date.now() ? row.locked_until : null,
  };
}

/** Starts enrolment: a fresh secret, kept as pending until a correct code proves the phone has it. */
export async function startSetup(userId: string, account: string) {
  const row = await rowOf(userId);
  if (row?.enabled_at) throw new TwofaError(409, 'Two-step sign-in is already on for this account', 'already_enrolled');
  const secret = newTotpSecret();
  await getPool().query(
    `INSERT INTO placement_staff_2fa (user_id, pending_secret) VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET pending_secret = EXCLUDED.pending_secret, updated_at = NOW()`,
    [userId, encryptPii(secret)]
  );
  const uri = otpauthUri(secret, account || userId);
  const qr = await QRCode.toDataURL(uri, { margin: 1, width: 220 });
  return { secret, otpauth: uri, qr };
}

async function guardLock(row: any) {
  if (row?.locked_until && new Date(row.locked_until).getTime() > Date.now()) {
    throw new TwofaError(429, 'Too many wrong codes. Try again in 15 minutes.', 'locked');
  }
}

async function recordFailure(userId: string, failures: number) {
  const n = failures + 1;
  await getPool().query(
    `UPDATE placement_staff_2fa SET failures = $2, locked_until = $3, updated_at = NOW() WHERE user_id = $1`,
    [userId, n >= MAX_FAILURES ? 0 : n, n >= MAX_FAILURES ? new Date(Date.now() + LOCK_MS).toISOString() : null]
  );
}

/** Finishes enrolment. Returns the one-time recovery codes (shown once, stored hashed). */
export async function enable(userId: string, code: unknown, now: number = Date.now()) {
  const row = await rowOf(userId);
  if (!row?.pending_secret) throw new TwofaError(400, 'Start setup first', 'no_setup');
  await guardLock(row);
  const secret = decryptPii(row.pending_secret);
  if (!secret) throw new TwofaError(503, 'Setup secret unreadable. Start setup again.', 'secret_unreadable');
  const counter = verifyTotp(secret, String(code || '').trim(), now, null);
  if (counter === null) {
    await recordFailure(userId, Number(row.failures || 0));
    throw new TwofaError(422, 'That code is not right. Check the time on your phone and try the newest code.', 'bad_code');
  }
  const codes = newRecoveryCodes();
  await getPool().query(
    `UPDATE placement_staff_2fa SET secret = pending_secret, pending_secret = NULL, enabled_at = NOW(),
            last_counter = $2, recovery = $3::jsonb, failures = 0, locked_until = NULL, updated_at = NOW()
      WHERE user_id = $1`,
    [userId, counter, JSON.stringify(codes.map(hash))]
  );
  return { recovery_codes: codes };
}

/** A 6-digit code from the app, or one unused recovery code. */
export async function verify(userId: string, code: unknown, now: number = Date.now()): Promise<{ used_recovery: boolean }> {
  const row = await rowOf(userId);
  if (!row?.enabled_at) throw new TwofaError(400, 'Two-step sign-in is not set up yet', 'not_enrolled');
  await guardLock(row);
  const text = String(code || '').trim();
  if (/^\d{6}$/.test(text)) {
    const secret = decryptPii(row.secret);
    if (!secret) throw new TwofaError(503, 'Your authenticator secret cannot be read on this server. Ask TiEEdu support to reset it.', 'secret_unreadable');
    const last = row.last_counter === null || row.last_counter === undefined ? null : Number(row.last_counter);
    const counter = verifyTotp(secret, text, now, last);
    if (counter !== null) {
      await getPool().query(`UPDATE placement_staff_2fa SET last_counter = $2, failures = 0, updated_at = NOW() WHERE user_id = $1`, [userId, counter]);
      return { used_recovery: false };
    }
  } else if (text.length >= 10) {
    const list: string[] = Array.isArray(row.recovery) ? row.recovery : [];
    const h = hash(text);
    if (list.includes(h)) {
      await getPool().query(`UPDATE placement_staff_2fa SET recovery = $2::jsonb, failures = 0, updated_at = NOW() WHERE user_id = $1`, [
        userId,
        JSON.stringify(list.filter((x) => x !== h)),
      ]);
      return { used_recovery: true };
    }
  }
  await recordFailure(userId, Number(row.failures || 0));
  throw new TwofaError(422, 'That code is not right', 'bad_code');
}

/** Platform admin reset when a person loses their phone and recovery codes. */
export async function resetTwofa(userId: string): Promise<void> {
  await getPool().query(`DELETE FROM placement_staff_2fa WHERE user_id = $1`, [userId]);
}

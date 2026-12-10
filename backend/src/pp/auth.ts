import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { JWT_SECRET } from '../middleware/auth';
import { hashIp } from '../lib/devices';
import { q, isPpConnectionFailure, PP_DB_ERROR } from './db';
import { MAX_DEVICES, newId } from './engine';

/**
 * prep.tieedu.in accounts are SEPARATE from tieedu.in accounts (§17.1):
 *  - their own table (pp_account), password hash and sessions;
 *  - tokens are signed with a key derived from JWT_SECRET for this portal only,
 *    so a tieedu.in token never verifies here and a prep token never verifies
 *    on tieedu.in;
 *  - the token rides in an httpOnly cookie scoped to /api/pp;
 *  - at most MAX_DEVICES live sessions; a third sign-in is refused with the list.
 */

export const PP_COOKIE = 'pp_session';
const TTL_DAYS = 30;

function ppKey(): string {
  if (!JWT_SECRET) throw new Error('JWT_SECRET is not set');
  return crypto.createHmac('sha256', JWT_SECRET).update('tieedu-prep-portal-v1').digest('hex');
}

/** Secret for watermark codes and text marks; never sent to the browser. */
export function ppMarkSecret(): string {
  return crypto.createHmac('sha256', ppKey()).update('watermark').digest('hex');
}

export interface PpAccount {
  id: string;
  email: string;
  name: string;
  roll_no: string;
  branch: string;
  college_id: string;
  status: string;
  token_version: number;
  terms_accepted_at: string;
}

export interface PpRequest extends Request {
  pp?: { account: PpAccount; sid: string };
}

export function signPpToken(accountId: string, sid: string, tv: number): string {
  return jwt.sign({ sub: accountId, sid, tv, aud: 'pp' }, ppKey(), { expiresIn: `${TTL_DAYS}d` });
}

export function setPpCookie(res: Response, token: string): void {
  res.cookie(PP_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/pp',
    maxAge: TTL_DAYS * 86_400_000,
  });
}

export function clearPpCookie(res: Response): void {
  res.clearCookie(PP_COOKIE, { path: '/api/pp' });
}

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);

export function passwordProblem(pw: unknown): string | null {
  if (typeof pw !== 'string' || pw.length < 8) return 'Use at least 8 characters.';
  if (pw.length > 128) return 'That password is too long.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Use letters and at least one number.';
  return null;
}

export const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/** A one-time set-password link token (invite or reset). Only its hash is stored. */
export function newInviteToken(): { token: string; hash: string } {
  const token = crypto.randomBytes(24).toString('base64url');
  return { token, hash: sha(token) };
}

const deviceOf = (ua: string) => {
  const s = ua.toLowerCase();
  const os = /android/.test(s) ? 'Android' : /iphone|ipad/.test(s) ? 'iPhone' : /windows/.test(s) ? 'Windows' : /mac os/.test(s) ? 'Mac' : /linux/.test(s) ? 'Linux' : 'Device';
  const br = /edg\//.test(s) ? 'Edge' : /chrome\//.test(s) ? 'Chrome' : /firefox\//.test(s) ? 'Firefox' : /safari\//.test(s) ? 'Safari' : 'Browser';
  return `${br} on ${os}`;
};

export type LoginOutcome =
  | { ok: true; token: string; account: PpAccount }
  | { ok: false; status: number; error: string; code?: string; sessions?: { id: string; device: string; last_seen: string }[] };

export async function login(email: string, password: string, ua: string, ip: string | null, replaceSession?: string): Promise<LoginOutcome> {
  const e = String(email || '').trim().toLowerCase();
  const r = await q(`SELECT * FROM pp_account WHERE email=$1`, [e]);
  const a = r.rows[0];
  // Same message for unknown email and wrong password.
  const bad = { ok: false as const, status: 401, error: 'Email or password is wrong.' };
  if (!a || !a.password_hash) {
    await burnCompare(String(password || ''));
    return a && !a.password_hash ? { ok: false, status: 401, error: 'Set your password first with the link in your invite email.', code: 'no_password' } : bad;
  }
  if (!(await bcrypt.compare(String(password || ''), a.password_hash))) return bad;
  if (a.status !== 'active') return { ok: false, status: 403, error: 'This account is switched off. Contact your TPO or the TiEEdu team.' };
  const now = new Date().toISOString();
  const live = (await q(`SELECT id, device, last_seen FROM pp_session WHERE account_id=$1 AND revoked_at='' ORDER BY last_seen DESC`, [a.id])).rows;
  if (live.length >= MAX_DEVICES) {
    if (replaceSession && live.some((s) => s.id === replaceSession)) {
      await q(`UPDATE pp_session SET revoked_at=$2 WHERE id=$1`, [replaceSession, now]);
      await q(`INSERT INTO pp_flag (id, account_id, kind, detail, at) VALUES ($1,$2,'device_swap',$3,$4)`, [newId('fl'), a.id, JSON.stringify({ replaced: replaceSession }), now]);
    } else {
      return { ok: false, status: 409, error: `You are already signed in on ${MAX_DEVICES} devices. Sign out of one to continue.`, code: 'device_limit', sessions: live };
    }
  }
  const sid = newId('ss');
  await q(`INSERT INTO pp_session (id, account_id, device, ip_hash, created_at, last_seen) VALUES ($1,$2,$3,$4,$5,$5)`, [sid, a.id, deviceOf(ua), hashIp(ip) || '', now]);
  await q(`UPDATE pp_account SET last_login_at=$2 WHERE id=$1`, [a.id, now]);
  return { ok: true, token: signPpToken(a.id, sid, a.token_version), account: publicAccount(a) };
}

export function publicAccount(a: any): PpAccount {
  return {
    id: a.id, email: a.email, name: a.name, roll_no: a.roll_no, branch: a.branch, college_id: a.college_id,
    status: a.status, token_version: Number(a.token_version || 0), terms_accepted_at: a.terms_accepted_at || '',
  };
}

/** The session id in a still-valid cookie, if any (logout). */
export function sessionIdFromCookie(req: Request): string | null {
  const token = (req as any).cookies?.[PP_COOKIE];
  if (!token) return null;
  try {
    const p: any = jwt.verify(token, ppKey());
    return p?.aud === 'pp' && p.sid ? String(p.sid) : null;
  } catch {
    return null;
  }
}

let dummyHash: string | null = null;
/** Spends the same bcrypt time for unknown emails, so timing doesn't reveal which emails exist. */
async function burnCompare(pw: string) {
  if (!dummyHash) dummyHash = await bcrypt.hash('not-a-real-password-1', 10);
  await bcrypt.compare(pw, dummyHash);
}

/** Every /api/pp/me/* route. A tieedu.in token or a revoked session gets 401. */
export async function requirePp(req: PpRequest, res: Response, next: NextFunction) {
  const token = (req as any).cookies?.[PP_COOKIE];
  if (!token) return res.status(401).json({ error: 'Please sign in.', code: 'signin' });
  let p: any;
  try {
    p = jwt.verify(token, ppKey());
  } catch {
    clearPpCookie(res);
    return res.status(401).json({ error: 'Your session ended. Please sign in again.', code: 'signin' });
  }
  if (p?.aud !== 'pp' || !p.sub || !p.sid) return res.status(401).json({ error: 'Please sign in.', code: 'signin' });
  try {
    const r = await q(
      `SELECT a.*, s.revoked_at AS s_revoked, s.last_seen AS s_seen FROM pp_account a JOIN pp_session s ON s.account_id=a.id AND s.id=$2 WHERE a.id=$1`,
      [p.sub, p.sid]
    );
    const row = r.rows[0];
    if (!row || row.s_revoked || row.status !== 'active' || Number(row.token_version) !== Number(p.tv)) {
      clearPpCookie(res);
      return res.status(401).json({ error: 'Your session ended. Please sign in again.', code: 'signin' });
    }
    // Touch at most once a minute.
    const now = Date.now();
    if (!row.s_seen || now - Date.parse(row.s_seen) > 60_000) {
      await q(`UPDATE pp_session SET last_seen=$2 WHERE id=$1`, [p.sid, new Date(now).toISOString()]);
    }
    req.pp = { account: publicAccount(row), sid: p.sid };
    next();
  } catch (err) {
    if (isPpConnectionFailure(err)) return res.status(503).json({ error: PP_DB_ERROR });
    next(err);
  }
}

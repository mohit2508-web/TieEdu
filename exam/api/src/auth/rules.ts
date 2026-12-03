import type { OrgType } from './permissions';

/**
 * Pure rules of the exam console (TIEEDU_EXAM_PORTAL_PLAN.md §4.2, §5, §6.3).
 * No database and no clock of their own: callers pass `now`, so the tests can
 * pin every boundary.
 */

// ---------------------------------------------------------------------------
// Sign-in lockout
// ---------------------------------------------------------------------------

export const LOCKOUT = { windowMs: 15 * 60_000, perEmail: 5, perIp: 30 };

export interface AttemptLike { email: string; ip: string; ok: boolean; at: Date }

/** Locked when the recent FAILED attempts for this email or IP reach the limit. */
export function isLockedOut(attempts: AttemptLike[], email: string, ip: string, now: Date): boolean {
  const since = now.getTime() - LOCKOUT.windowMs;
  const recentFails = attempts.filter((a) => !a.ok && a.at.getTime() >= since);
  const byEmail = recentFails.filter((a) => a.email === email).length;
  const byIp = recentFails.filter((a) => a.ip === ip).length;
  return byEmail >= LOCKOUT.perEmail || byIp >= LOCKOUT.perIp;
}

// ---------------------------------------------------------------------------
// Passwords
// ---------------------------------------------------------------------------

/** Returns a reason the password is refused, or null when it is acceptable. */
export function passwordProblem(password: unknown, kind: 'staff' | 'candidate', email = ''): string | null {
  if (typeof password !== 'string') return 'Enter a password.';
  const min = kind === 'staff' ? 12 : 8;
  if (password.length < min) return `Use at least ${min} characters.`;
  if (password.length > 200) return 'Use at most 200 characters.';
  const local = email.split('@')[0]?.toLowerCase();
  if (local && local.length >= 4 && password.toLowerCase().includes(local)) return 'Do not use your email name in the password.';
  if (/^(.)\1+$/.test(password)) return 'Do not repeat one character.';
  if (['password', '12345678', 'qwerty', 'tieedu'].some((w) => password.toLowerCase().includes(w)) && password.length < 16) {
    return 'This password is too easy to guess.';
  }
  return null;
}

export const normaliseEmail = (e: unknown) => (typeof e === 'string' ? e.trim().toLowerCase() : '');
export const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;

// ---------------------------------------------------------------------------
// Organisation verification (§4.2)
// ---------------------------------------------------------------------------

/** Free-mail domains: a company owner must use a work email on the company's domain. */
export const FREE_MAIL_DOMAINS = [
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.in', 'yahoo.co.in', 'outlook.com', 'hotmail.com',
  'live.com', 'msn.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com', 'rediffmail.com',
  'zoho.com', 'zohomail.in', 'yandex.com', 'mail.com', 'gmx.com',
];

export const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const CIN_RE = /^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/;
export const AISHE_RE = /^[CSU]-\d{3,6}$/;

export const normaliseDomain = (d: unknown) =>
  typeof d === 'string' ? d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '') : '';

export const isDomain = (d: string) => /^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(d);

/** True when `email` is on `domain` or one of its subdomains. */
export function emailOnDomain(email: string, domain: string): boolean {
  const host = email.split('@')[1] || '';
  return host === domain || host.endsWith(`.${domain}`);
}

export interface OrgKyc {
  gstin?: string;
  cin?: string;
  aishe_code?: string;
  affiliation?: string;
  owner_name?: string;
  owner_email?: string;
  owner_phone?: string;
  contact_note?: string;
}

/**
 * Everything that must be true before an org can be SUBMITTED for verification.
 * An empty list means it may be submitted; the checker still decides.
 */
export function verificationProblems(org: { type: OrgType; name: string; domain: string | null; kyc: OrgKyc }): string[] {
  const p: string[] = [];
  const k = org.kyc || {};
  if (!org.name || org.name.trim().length < 2) p.push('Organisation name is missing.');
  if (org.type === 'tieedu') return p;
  const ownerEmail = normaliseEmail(k.owner_email);
  if (!k.owner_name?.trim()) p.push('Owner name is missing.');
  if (!isEmail(ownerEmail)) p.push('Owner email is missing or invalid.');
  if (org.type === 'company' || org.type === 'college') {
    const domain = normaliseDomain(org.domain);
    if (!isDomain(domain)) p.push('Official website domain is missing or invalid.');
    else if (FREE_MAIL_DOMAINS.includes(domain)) p.push('The domain cannot be a free-mail domain.');
    else if (isEmail(ownerEmail) && !emailOnDomain(ownerEmail, domain)) p.push(`Owner email must be on ${domain}.`);
  }
  if (isEmail(ownerEmail) && org.type === 'company' && FREE_MAIL_DOMAINS.includes(ownerEmail.split('@')[1])) {
    p.push('A company owner must use a work email, not free mail.');
  }
  if (org.type === 'company') {
    const gstin = (k.gstin || '').trim().toUpperCase();
    const cin = (k.cin || '').trim().toUpperCase();
    if (!gstin && !cin) p.push('GSTIN or CIN is required for a company.');
    if (gstin && !GSTIN_RE.test(gstin)) p.push('GSTIN format is invalid.');
    if (cin && !CIN_RE.test(cin)) p.push('CIN format is invalid.');
  }
  if (org.type === 'college') {
    const aishe = (k.aishe_code || '').trim().toUpperCase();
    if (!aishe && !k.affiliation?.trim()) p.push('AISHE code or university affiliation is required for a college.');
    if (aishe && !AISHE_RE.test(aishe)) p.push('AISHE code format is invalid (e.g. C-12345).');
  }
  return p;
}

export const ORG_STATUSES = ['draft', 'pending_verification', 'verified', 'rejected', 'suspended'] as const;
export type OrgStatus = (typeof ORG_STATUSES)[number];

/** Allowed org status moves. Anything else is refused. */
export const ORG_TRANSITIONS: Record<OrgStatus, OrgStatus[]> = {
  draft: ['pending_verification'],
  pending_verification: ['verified', 'rejected'],
  rejected: ['pending_verification'],
  verified: ['suspended'],
  suspended: ['pending_verification'],
};

export const canMoveOrg = (from: OrgStatus, to: OrgStatus) => ORG_TRANSITIONS[from]?.includes(to) ?? false;

export const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60);

// ---------------------------------------------------------------------------
// Maker and checker (§5 two-person rules)
// ---------------------------------------------------------------------------

/** Reason the checker may not decide, or null when they may. */
export function checkerProblem(makerId: string | null, checkerId: string, alsoNot: (string | null)[] = []): string | null {
  if (makerId && makerId === checkerId) return 'The person who made this request cannot approve it. A second person must.';
  if (alsoNot.some((id) => id && id === checkerId)) return 'You cannot approve a request about yourself.';
  return null;
}

// ---------------------------------------------------------------------------
// Access grants (§5 access register)
// ---------------------------------------------------------------------------

export const GRANT_DAYS = { default: 30, max: 90 };

export function grantDays(days: unknown): number {
  const n = Math.floor(Number(days));
  if (!Number.isFinite(n) || n <= 0) return GRANT_DAYS.default;
  return Math.min(n, GRANT_DAYS.max);
}

// ---------------------------------------------------------------------------
// Tasks and escalation (§6.3 nothing gets stuck)
// ---------------------------------------------------------------------------

export const ESCALATION_STEP_MS = 24 * 3600_000;

export interface TaskLike { task_id: string; status: string; due_at: Date; escalation_level: number }

/**
 * Level 0 = with the assigned role. Past due → level 1 (Ops Manager).
 * A further 24 h → level 2 (Super Admin). Returns the tasks whose level must rise.
 */
export function escalationsDue(tasks: TaskLike[], now: Date): { task_id: string; to_level: number }[] {
  const out: { task_id: string; to_level: number }[] = [];
  for (const t of tasks) {
    if (t.status !== 'open') continue;
    const late = now.getTime() - t.due_at.getTime();
    if (late < 0) continue;
    const level = late >= ESCALATION_STEP_MS ? 2 : 1;
    if (level > t.escalation_level) out.push({ task_id: t.task_id, to_level: level });
  }
  return out;
}

export const ESCALATION_ROLE = ['(assigned role)', 'ops_manager', 'super_admin'] as const;

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export const SESSION = {
  staff: { absoluteMs: 12 * 3600_000, idleMs: 30 * 60_000 },
  challenge: { absoluteMs: 10 * 60_000, idleMs: 10 * 60_000 },
  candidate: { absoluteMs: 7 * 24 * 3600_000, idleMs: 24 * 3600_000 },
};

export function sessionExpired(s: { created_at: Date; last_seen_at: Date; expires_at: Date; revoked_at: Date | null }, idleMs: number, now: Date): boolean {
  if (s.revoked_at) return true;
  if (now.getTime() >= s.expires_at.getTime()) return true;
  return now.getTime() - s.last_seen_at.getTime() >= idleMs;
}

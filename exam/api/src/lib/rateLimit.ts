import type { NextFunction, Request, Response } from 'express';
import { sha256 } from './crypto';

/**
 * TiEEdu Exam E9a: request rate limits (plan §10). In memory, sliding window
 * (two fixed windows weighted), per process: with N PM2 processes the
 * effective limit is up to N × the number here, which is fine for flood
 * protection; account lockouts (5 failed sign-ins) stay in the database.
 *
 * The rule that matters on exam day: a college lab puts 60+ students behind
 * ONE public IP. So the exam itself (answers, events, runs, state) is limited
 * per signed-in session, never per IP; per-IP limits are only for sign-in and
 * public pages, and generous enough for a whole lab signing in at once.
 */
export interface LimitRule { name: string; limit: number; windowMs: number }

export const RULES = {
  /** Sign-in, sign-up, invite accept, 2FA, SSO: per IP (a lab of 60 signing in, with retries, fits). */
  auth: { name: 'auth', limit: 300, windowMs: 10 * 60_000 },
  /** Looking up a code (certificate, scorecard, admit card, share card): per IP, against guessing. */
  lookup: { name: 'lookup', limit: 60, windowMs: 60_000 },
  /** Other public pages, SEB config, server time: per IP. */
  public: { name: 'public', limit: 600, windowMs: 60_000 },
  /** Signed-in APIs (candidate, organisation, staff): per session. Autosave + heartbeat use ~30/min. */
  session: { name: 'session', limit: 900, windowMs: 60_000 },
  /** The phone side camera: per pairing token. */
  sidecam: { name: 'sidecam', limit: 120, windowMs: 60_000 },
} satisfies Record<string, LimitRule>;

interface Slot { start: number; count: number; prev: number; windowMs: number }

export class RateLimiter {
  private slots = new Map<string, Slot>();
  constructor(private maxKeys = 200_000) {}

  /** Records a hit; returns 0 when allowed, else the seconds to wait. */
  hit(rule: LimitRule, key: string, now: number): number {
    const k = `${rule.name}:${key}`;
    const windowStart = now - (now % rule.windowMs);
    let s = this.slots.get(k);
    if (!s || s.start !== windowStart) {
      const prev = s && s.start === windowStart - rule.windowMs ? s.count : 0;
      s = { start: windowStart, count: 0, prev, windowMs: rule.windowMs };
      if (this.slots.size >= this.maxKeys) this.sweep(now);
      this.slots.set(k, s);
    }
    // Sliding estimate: this window's count plus the part of the previous window still inside the last `windowMs`.
    const weight = 1 - (now - windowStart) / rule.windowMs;
    const estimate = s.count + s.prev * weight;
    if (estimate >= rule.limit) return Math.max(1, Math.ceil((windowStart + rule.windowMs - now) / 1000));
    s.count++;
    return 0;
  }

  /** Drops windows that can no longer matter (older than two windows). */
  sweep(now: number) {
    for (const [k, s] of this.slots) if (now - s.start >= 2 * s.windowMs) this.slots.delete(k);
    // Still too many (an attack with many keys): drop the oldest half.
    if (this.slots.size >= this.maxKeys) {
      const keys = [...this.slots.keys()];
      for (const k of keys.slice(0, Math.floor(keys.length / 2))) this.slots.delete(k);
    }
  }
  get size() {
    return this.slots.size;
  }
}

/** Which rule and key apply to a request (null = not limited). Paths are relative to /v1. */
export function classify(method: string, path: string, ip: string, cookies: Record<string, string | undefined>): { rule: LimitRule; key: string } | null {
  if (path === '/health') return null;
  if (method === 'POST' && (/^\/(candidate|staff|org)\/auth\/(login|signup|verify|enroll)$/.test(path) || /^\/(staff|org)\/invite\/[^/]+$/.test(path) || path === '/sso/tieedu')) {
    return { rule: RULES.auth, key: ip };
  }
  if (method === 'GET' && /^\/(staff|org)\/(invite\/[^/]+|auth\/enroll)$/.test(path)) return { rule: RULES.auth, key: ip };
  if (method === 'GET' && /^\/public\/(certificates|scorecard|admit|share)\/[^/]+$/.test(path)) return { rule: RULES.lookup, key: ip };
  const side = /^\/side-cam\/([^/]+)\//.exec(path);
  if (side) return { rule: RULES.sidecam, key: sha256(side[1]).slice(0, 32) };
  // Signed in: by session (cookie), so a lab sharing one IP never blocks itself.
  const session = /^\/candidate\//.test(path) ? cookies.ex_cand : /^\/org\//.test(path) ? cookies.ex_org : /^\/(ops|staff|console)\//.test(path) ? cookies.ex_staff ?? cookies.ex_org : undefined;
  if (session) return { rule: RULES.session, key: sha256(session).slice(0, 32) };
  return { rule: RULES.public, key: ip };
}

export function rateLimitMiddleware(limiter: RateLimiter, now: () => number = Date.now) {
  return (req: Request, res: Response, next: NextFunction) => {
    const path = req.path.replace(/^\/v1(?=\/)/, '');
    const c = classify(req.method, path, req.ip || req.socket.remoteAddress || 'unknown', (req.cookies || {}) as Record<string, string | undefined>);
    if (!c) return next();
    const wait = limiter.hit(c.rule, c.key, now());
    if (!wait) return next();
    res.setHeader('Retry-After', String(wait));
    res.status(429).json({ error: `Too many requests. Try again in ${wait} second${wait === 1 ? '' : 's'}.`, code: 'rate_limited' });
  };
}

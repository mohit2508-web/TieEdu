import crypto from 'node:crypto';
import type { BridgeConfig } from '../config';

/**
 * The tieedu.in side of the bridge already exists
 * (backend/src/routes/bridge.routes.ts, DRIVE_ASSESSMENT_BRIDGE_PLAN.md §9–§11).
 * TiEEdu Exam is the "provider" in that contract:
 *
 *   X-Bridge-Provider   provider code
 *   X-Bridge-Timestamp  unix seconds
 *   X-Bridge-Signature  hex HMAC-SHA256(secret, `${timestamp}.${rawBody}`)
 *
 * The introspect secret signs launch exchanges; the webhook secret signs
 * result events. They rotate independently.
 */

export const signTimestamped = (secret: string, timestamp: string, rawBody: string) => crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');

export function signedHeaders(provider: string, secret: string, rawBody: string, nowMs: number) {
  const ts = String(Math.floor(nowMs / 1000));
  return {
    'content-type': 'application/json',
    'x-bridge-provider': provider,
    'x-bridge-timestamp': ts,
    'x-bridge-signature': signTimestamped(secret, ts, rawBody),
  };
}

export interface LaunchClaims {
  ok: boolean;
  sub: string;
  drive_id: string | null;
  test_id: string | null;
  provider_exam_id: string | null;
  name: string | null;
  email: string | null;
  return_url: string;
  window?: { closes_at: string | null };
}

export class BridgeError extends Error {
  constructor(public kind: 'invalid_token' | 'unavailable' | 'bad_response', message: string) {
    super(message);
  }
}

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ status: number; json(): Promise<unknown> }>;

/** Exchanges a one-time launch token for claims. tieedu.in consumes the token atomically. */
export async function introspect(cfg: BridgeConfig, token: string, nowMs: number, f: FetchLike = fetch as unknown as FetchLike): Promise<LaunchClaims> {
  const body = JSON.stringify({ token });
  let res;
  try {
    res = await f(`${cfg.baseUrl}/introspect`, { method: 'POST', headers: signedHeaders(cfg.provider, cfg.introspectSecret, body, nowMs), body, signal: AbortSignal.timeout(10_000) });
  } catch (e) {
    throw new BridgeError('unavailable', `tieedu.in did not answer: ${(e as Error).message}`);
  }
  const json = (await res.json().catch(() => ({}))) as Partial<LaunchClaims> & { error?: string; message?: string };
  if (res.status === 401 || res.status === 409) throw new BridgeError('invalid_token', json.message || 'The launch link is invalid, expired or already used.');
  if (res.status >= 500 || res.status === 403) throw new BridgeError('unavailable', json.message || `tieedu.in answered ${res.status}.`);
  if (res.status !== 200 || !json.ok || typeof json.sub !== 'string' || !json.sub) throw new BridgeError('bad_response', 'tieedu.in sent an unexpected answer.');
  return {
    ok: true, sub: json.sub, drive_id: json.drive_id ?? null, test_id: json.test_id ?? null, provider_exam_id: json.provider_exam_id ?? null,
    name: json.name ?? null, email: json.email ?? null, return_url: typeof json.return_url === 'string' ? json.return_url : '', window: json.window,
  };
}

/** Sends one result event. Returns null on success, or the error text (the outbox retries). */
export async function sendEvent(cfg: BridgeConfig, payload: Record<string, unknown>, nowMs: number, f: FetchLike = fetch as unknown as FetchLike): Promise<string | null> {
  const body = JSON.stringify(payload);
  try {
    const res = await f(`${cfg.baseUrl}/events`, { method: 'POST', headers: signedHeaders(cfg.provider, cfg.webhookSecret, body, nowMs), body, signal: AbortSignal.timeout(10_000) });
    if (res.status >= 200 && res.status < 300) return null;
    const j = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
    return `HTTP ${res.status}: ${j.message || j.error || 'no detail'}`;
  } catch (e) {
    return `Network: ${(e as Error).message}`;
  }
}

/** Only http(s) return links, so a crafted claim cannot become a javascript: link on our pages. */
export const safeReturnUrl = (u: string) => (/^https:\/\/[^\s]+$/i.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(u) ? u.slice(0, 500) : '');

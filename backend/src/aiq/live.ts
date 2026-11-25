/**
 * AIQ test-day live numbers (AIQ_NEXT_LEVEL_PLAN.md §3.2, §3.4), kept in
 * memory: who is on the lobby right now, how answer saves are going, and the
 * last few errors. Nothing here is stored; a restart starts from zero, which
 * is fine for a live view. With more than one API process each process counts
 * its own share.
 */

const PRESENCE_WINDOW_MS = 75_000;
const presence = new Map<string, number>();
let pings = 0;

export function ping(userId: string, now = Date.now()): number {
  presence.set(userId, now);
  if (++pings % 500 === 0) prune(now);
  return presentCount(now);
}

function prune(now: number) {
  for (const [u, t] of presence) if (now - t > PRESENCE_WINDOW_MS) presence.delete(u);
}

export function presentCount(now = Date.now()): number {
  let n = 0;
  for (const t of presence.values()) if (now - t <= PRESENCE_WINDOW_MS) n++;
  return n;
}

// --- answer saves, per minute ---------------------------------------------------

const saves = new Map<number, { ok: number; fail: number }>();
const minuteOf = (ms: number) => Math.floor(ms / 60_000);

export function recordSave(ok: boolean, now = Date.now()): void {
  const m = minuteOf(now);
  const b = saves.get(m) || { ok: 0, fail: 0 };
  if (ok) b.ok++; else b.fail++;
  saves.set(m, b);
  if (saves.size > 120) for (const k of saves.keys()) if (k < m - 60) saves.delete(k);
}

export function saveStats(now = Date.now(), minutes = 5): { ok: number; fail: number; fail_rate: number } {
  const from = minuteOf(now) - minutes + 1;
  let ok = 0;
  let fail = 0;
  for (const [m, b] of saves) if (m >= from) { ok += b.ok; fail += b.fail; }
  return { ok, fail, fail_rate: ok + fail ? Math.round((fail / (ok + fail)) * 1000) / 10 : 0 };
}

// --- recent errors ----------------------------------------------------------------

const errors: { at: string; path: string; message: string }[] = [];

export function recordError(path: string, message: string, now = Date.now()): void {
  errors.unshift({ at: new Date(now).toISOString(), path: path.slice(0, 120), message: String(message || '').slice(0, 300) });
  if (errors.length > 30) errors.length = 30;
}

export const recentErrors = () => errors.slice(0, 15);

/** The most common error message in the list, for the war room headline. */
export function topError(): { message: string; count: number } | null {
  const counts = new Map<string, number>();
  for (const e of errors) counts.set(e.message, (counts.get(e.message) || 0) + 1);
  let best: { message: string; count: number } | null = null;
  for (const [message, count] of counts) if (!best || count > best.count) best = { message, count };
  return best;
}

/** Tests only. */
export function __resetLive(): void {
  presence.clear();
  saves.clear();
  errors.length = 0;
  pings = 0;
}

/**
 * Website reach — anonymous, count-only (INVESTOR_DASHBOARD_PLAN.md §4).
 *
 * The browser sends one beacon per page view, and only with Analytics consent.
 * What is kept: per-day totals of views, visits (first view of a tab session),
 * visitors, page groups, visit sources and investor ref codes. What is NOT kept:
 * any cookie, IP address, user id or full URL. Unique visitors are counted with
 * a salted hash whose salt is random, lives only in memory and changes every
 * day, so a visitor cannot be followed across days or out of this process.
 *
 * Counts sit in memory and are folded into the store every five minutes; a
 * crash loses at most those five minutes, which is the right trade against a
 * full store write per page view.
 */

import crypto from 'crypto';
import { loadDb, saveDb } from '../data/db';
import { drainViews, resolveRefCode } from './store';

export interface ReachDay {
  views: number;
  visits: number;
  uniques: number;
  groups: Record<string, number>;
  sources: Record<string, number>;
  refs: Record<string, number>;
}

export interface ReachStore {
  since: string | null;
  days: Record<string, ReachDay>;
}

const KEEP_DAYS = 800;
const FLUSH_MS = 5 * 60_000;
const PER_IP_PER_MINUTE = 90;

/** Never counted: staff consoles, sign-in, private areas, assets. */
const NEVER_COUNT = ['/admin', '/console', '/investor', '/hq', '/tpo', '/track', '/login', '/signup', '/forgot-password', '/reset-password', '/verify-email', '/api', '/_next', '/account', '/parent', '/parent-email', '/school'];

const GROUPS: [RegExp, string][] = [
  [/^\/$/, 'Home'],
  [/^\/(courses|learn|my-courses|tracks)(\/|$)/, 'Courses'],
  [/^\/(company|companies|compare|prep|offers|offer-check)(\/|$)/, 'Company prep'],
  [/^\/(practice|skill-test|mock-drive|mock-interview|peer-mock|daily|drive-day|drives)(\/|$)/, 'Practice & tests'],
  [/^\/(playground|agent-lab|agent-store|studio)(\/|$)/, 'Agent Lab'],
  [/^\/(schools|campus|colleges|college-leaderboard|recruiters|talent)(\/|$)/, 'Schools & colleges'],
  [/^\/(books|everything|p)(\/|$)/, 'Books & guides'],
  [/^\/aiq(\/|$)/, 'AIQ quiz'],
  [/^\/fellowship(\/|$)/, 'Fellowship'],
  [/^\/drops(\/|$)/, 'Drops'],
  [/^\/(rewards|gifts|gift|diwali|guarantee)(\/|$)/, 'Offers & store'],
];

export function pageGroup(path: string): string | null {
  const p = (path || '/').split(/[?#]/)[0].toLowerCase() || '/';
  if (NEVER_COUNT.some((x) => p === x || p.startsWith(`${x}/`))) return null;
  for (const [re, name] of GROUPS) if (re.test(p)) return name;
  return 'Other pages';
}

/** Where a visit came from: UTM source first, then the referring site. */
export function classifySource(referrer: string, utm: string, ref: string): string {
  if (ref) return 'Investor link';
  const u = (utm || '').toLowerCase();
  const host = (() => {
    try {
      return referrer ? new URL(referrer).hostname.toLowerCase() : '';
    } catch {
      return '';
    }
  })();
  const s = `${u} ${host}`;
  if (/google|bing|duckduckgo|yahoo|yandex|ecosia/.test(s)) return /cpc|ads/.test(u) ? 'Ads' : 'Search';
  if (/instagram/.test(s)) return 'Instagram';
  if (/whatsapp|wa\.me/.test(s)) return 'WhatsApp';
  if (/youtube|youtu\.be/.test(s)) return 'YouTube';
  if (/linkedin|lnkd/.test(s)) return 'LinkedIn';
  if (/facebook|fb\.|meta/.test(s)) return 'Facebook';
  if (/(^|\s)(t\.co|twitter|x\.com)/.test(s)) return 'X (Twitter)';
  if (/email|newsletter|mail/.test(s)) return 'Email';
  if (/tieedu/.test(host)) return 'Direct';
  if (host || u) return 'Other sites';
  return 'Direct';
}

const dayKey = (d = new Date()) => {
  // India time, so "today" on the dashboard matches the owner's day.
  const ist = new Date(d.getTime() + 330 * 60_000);
  return ist.toISOString().slice(0, 10);
};

const emptyDay = (): ReachDay => ({ views: 0, visits: 0, uniques: 0, groups: {}, sources: {}, refs: {} });

let pending: Record<string, ReachDay> = {};
/** day -> salt; only today's is kept. */
let salt: { day: string; value: string } = { day: '', value: '' };
/** day -> hashes seen in this process. */
let seen: { day: string; set: Set<string> } = { day: '', set: new Set() };
const buckets = new Map<string, { n: number; reset: number }>();

function allow(ip: string): boolean {
  const now = Date.now();
  const b = buckets.get(ip);
  if (!b || b.reset < now) {
    buckets.set(ip, { n: 1, reset: now + 60_000 });
    if (buckets.size > 20_000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
    return true;
  }
  b.n += 1;
  return b.n <= PER_IP_PER_MINUTE;
}

const bump = (m: Record<string, number>, k: string) => {
  m[k] = (m[k] || 0) + 1;
};

/**
 * Records one page view. Returns nothing the caller should echo: the beacon
 * always answers 204 so it cannot be used to probe anything.
 */
export function recordBeacon(body: any, ip: string, ua: string): void {
  if (!allow(ip || 'unknown')) return;
  if (/bot|crawler|spider|preview|headless|lighthouse/i.test(ua || '')) return;
  if (typeof body?.path !== 'string' || !body.path.startsWith('/')) return;
  const group = pageGroup(body.path.slice(0, 300));
  if (!group) return;

  const day = dayKey();
  if (salt.day !== day) salt = { day, value: crypto.randomBytes(16).toString('hex') };
  if (seen.day !== day) seen = { day, set: new Set() };
  const d = (pending[day] ||= emptyDay());

  d.views += 1;
  bump(d.groups, group);

  const visitor = crypto.createHash('sha256').update(`${salt.value}|${ip}|${ua}`).digest('hex').slice(0, 24);
  if (!seen.set.has(visitor)) {
    seen.set.add(visitor);
    d.uniques += 1;
  }

  if (body?.entry === true) {
    d.visits += 1;
    const inv = resolveRefCode(body?.ref);
    const refCode = inv ? inv.ref_code : '';
    if (refCode) bump(d.refs, refCode);
    bump(d.sources, classifySource(typeof body?.referrer === 'string' ? body.referrer.slice(0, 300) : '', typeof body?.utm === 'string' ? body.utm.slice(0, 60) : '', refCode));
  }
}

const mergeMap = (into: Record<string, number>, from: Record<string, number>) => {
  for (const [k, v] of Object.entries(from)) into[k] = (into[k] || 0) + v;
};

/** Folds pending counts (and buffered investor view lines) into the store. */
export function flushReach(): void {
  const hasReach = Object.keys(pending).length > 0;
  const d = loadDb();
  const viewsMoved = drainViews(d);
  if (!hasReach && !viewsMoved) return;
  if (hasReach) {
    const r: ReachStore = (d.investor_reach ||= { since: null, days: {} });
    for (const [day, add] of Object.entries(pending)) {
      const cur = (r.days[day] ||= emptyDay());
      cur.views += add.views;
      cur.visits += add.visits;
      cur.uniques += add.uniques;
      mergeMap(cur.groups, add.groups);
      mergeMap(cur.sources, add.sources);
      mergeMap(cur.refs, add.refs);
    }
    if (!r.since) r.since = Object.keys(r.days).sort()[0] || dayKey();
    const days = Object.keys(r.days).sort();
    for (const old of days.slice(0, Math.max(0, days.length - KEEP_DAYS))) delete r.days[old];
    pending = {};
  }
  saveDb(d);
}

/** Stored days plus what has not been flushed yet — what the dashboard reads. */
export function readReach(): ReachStore {
  const stored: ReachStore = loadDb().investor_reach || { since: null, days: {} };
  const days: Record<string, ReachDay> = {};
  for (const [k, v] of Object.entries(stored.days || {})) days[k] = { ...v, groups: { ...v.groups }, sources: { ...v.sources }, refs: { ...v.refs } };
  for (const [k, add] of Object.entries(pending)) {
    const cur = (days[k] ||= emptyDay());
    cur.views += add.views;
    cur.visits += add.visits;
    cur.uniques += add.uniques;
    mergeMap(cur.groups, add.groups);
    mergeMap(cur.sources, add.sources);
    mergeMap(cur.refs, add.refs);
  }
  const since = stored.since || Object.keys(days).sort()[0] || null;
  return { since, days };
}

let timer: NodeJS.Timeout | null = null;
export function startReachFlusher(): void {
  if (timer) return;
  timer = setInterval(() => {
    try {
      flushReach();
    } catch (err: any) {
      console.error('[investor] reach flush failed:', err?.message || err);
    }
  }, FLUSH_MS);
  timer.unref?.();
  // Keep the last few minutes on a normal stop. Only when nothing else owns
  // shutdown, so this never changes another handler's exit behaviour.
  for (const sig of ['SIGTERM', 'SIGINT'] as const) {
    if (process.listenerCount(sig) > 0) continue;
    process.once(sig, () => {
      try {
        flushReach();
      } catch {
        /* exiting anyway */
      }
      process.exit(0);
    });
  }
}

/** Tests only. */
export function _resetReachForTests(): void {
  pending = {};
  seen = { day: '', set: new Set() };
  buckets.clear();
}

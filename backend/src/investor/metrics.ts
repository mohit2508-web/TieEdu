/**
 * Investor Dashboard — the numbers (INVESTOR_DASHBOARD_PLAN.md §1, §5).
 *
 * One snapshot per (period, viewer), computed live from the ledgers:
 *   - learner payments: paid orders in the JSON store (test gateway excluded)
 *   - institution payments: HQ finance (fellow_payment) + amounts the owner
 *     recorded on deals that have no HQ record
 *   - deals: the owner's deal ledger, HQ sales leads and school tenants, merged
 *     so a linked record is counted once and its live values win
 *   - reach: the anonymous beacon counts (reach.ts)
 *   - product: users, sessions, course progress, certificates, test attempts
 *
 * A Postgres source that is not configured reports 'off', one that failed
 * reports 'down' — the screen says so instead of showing a zero as a fact.
 *
 * Student personal data never enters a snapshot: learners are counted, never
 * named. Every money field ends in `_inr`, so masking for an investor who sees
 * ranges only is one mechanical pass (maskAmounts) rather than a per-screen
 * promise.
 */

import { loadDb } from '../data/db';
import { getPool, isConfigured, toCount } from '../db/client';
import { DEAL_STAGES, DEAL_STAGE_LABEL, DealKind, DealStage, Investor, InvestorDeal, WON_STAGES, listDeals, listInvestors, listUpdates } from './store';
import { readReach } from './reach';

export type RangeKey = '7d' | '30d' | '90d' | '12m' | 'all';
export const RANGE_KEYS: RangeKey[] = ['7d', '30d', '90d', '12m', 'all'];
type Bucket = 'day' | 'week' | 'month';
type SourceState = 'ok' | 'off' | 'down';

export interface Viewer {
  kind: 'investor' | 'admin';
  /** The investor whose view this is (an admin previewing one, or the investor). */
  investor: Investor | null;
}

interface Win {
  key: string;
  label: string;
  start: number;
  end: number;
  prevStart: number | null;
  /** End of the comparison period; defaults to `start`. Shorter for a month still in progress. */
  prevEnd?: number;
  bucket: Bucket;
}

const DAY = 86_400_000;
const IST = 330 * 60_000;
const istDay = (ms: number) => new Date(ms + IST).toISOString().slice(0, 10);
const istMonth = (ms: number) => new Date(ms + IST).toISOString().slice(0, 7);
/** Start of the IST day containing `ms`, as a UTC instant. */
const istDayStart = (ms: number) => Date.parse(`${istDay(ms)}T00:00:00.000Z`) - IST;
const ts = (v: unknown): number => {
  if (!v) return NaN;
  if (v instanceof Date) return v.getTime();
  const n = Date.parse(String(v));
  return n;
};
const inWin = (t: number, a: number, b: number) => Number.isFinite(t) && t >= a && t < b;
const round2 = (n: number) => Math.round(n * 100) / 100;
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null);
const change = (cur: number, prev: number | null) => (prev === null || prev <= 0 ? null : Math.round(((cur - prev) / prev) * 1000) / 10);

export function includeTestData(): boolean {
  return process.env.INVESTOR_INCLUDE_TEST === '1';
}

// ---------------------------------------------------------------------------
// Windows and buckets
// ---------------------------------------------------------------------------

export function windowFor(range: RangeKey, now = Date.now(), earliest?: number): Win {
  const end = istDayStart(now) + DAY;
  const days = { '7d': 7, '30d': 30, '90d': 90, '12m': 365 } as Record<string, number>;
  if (range === 'all') {
    const first = Number.isFinite(earliest) ? istDayStart(earliest as number) : end - 365 * DAY;
    const start = Math.min(first, end - 30 * DAY);
    return { key: 'all', label: 'All time', start, end, prevStart: null, bucket: 'month' };
  }
  const n = days[range];
  const start = end - n * DAY;
  const bucket: Bucket = n <= 31 ? 'day' : n <= 92 ? 'week' : 'month';
  const label = { '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days', '12m': 'Last 12 months' }[range] as string;
  return { key: range, label, start, end, prevStart: start - n * DAY, bucket };
}

export function monthWindow(month: string, now = Date.now()): Win | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  const [y, m] = month.split('-').map(Number);
  const start = Date.UTC(y, m - 1, 1) - IST;
  const end = Date.UTC(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 1) - IST;
  const name = new Date(Date.UTC(y, m - 1, 15)).toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const prevStart = Date.UTC(m === 1 ? y - 1 : y, m === 1 ? 11 : m - 2, 1) - IST;
  // A month still in progress is compared with the same number of days of the
  // month before — a few days against a whole month would read as a collapse.
  const todayEnd = istDayStart(now) + DAY;
  if (todayEnd < end && todayEnd > start) {
    return { key: month, label: `${name} (to date)`, start, end, prevStart, prevEnd: Math.min(start, prevStart + (todayEnd - start)), bucket: 'day' };
  }
  return { key: month, label: name, start, end, prevStart, prevEnd: start, bucket: 'day' };
}

function bucketKey(ms: number, b: Bucket): string {
  if (b === 'day') return istDay(ms);
  if (b === 'month') return istMonth(ms);
  // Week starting Monday (IST).
  const d = new Date(istDayStart(ms) + IST);
  const dow = (d.getUTCDay() + 6) % 7;
  return istDay(istDayStart(ms) - dow * DAY);
}

function bucketList(w: Win): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  for (let t = w.start; t < w.end; t += DAY) {
    const k = bucketKey(t, w.bucket);
    if (!seen.has(k)) {
      seen.add(k);
      keys.push(k);
    }
  }
  return keys;
}

function bucketLabel(k: string, b: Bucket): string {
  if (b === 'month') {
    const [y, m] = k.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, 15)).toLocaleString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' });
  }
  const [y, m, d] = k.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

// ---------------------------------------------------------------------------
// Sources
// ---------------------------------------------------------------------------

async function pg<T>(sql: string): Promise<{ state: SourceState; rows: T[] }> {
  if (!isConfigured()) return { state: 'off', rows: [] };
  try {
    const r = await Promise.race([
      getPool().query(sql),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 6000)),
    ]);
    return { state: 'ok', rows: (r as any).rows as T[] };
  } catch (err: any) {
    console.error('[investor] source query failed:', err?.message || err);
    return { state: 'down', rows: [] };
  }
}

const HQ_STAGE: Record<string, DealStage> = {
  lead: 'lead',
  contacted: 'contacted',
  qualified: 'contacted',
  demo: 'demo',
  proposal: 'proposal',
  negotiation: 'negotiation',
  mou_signed: 'signed',
  onboarding: 'signed',
  live: 'live',
  renewal: 'renewal',
  lost: 'lost',
};

interface HqLead {
  lead_id: string;
  name: string;
  city: string;
  state: string;
  stage: string;
  value_inr: string | number;
  final_year_size: number | null;
  lost_reason: string | null;
  created_at: Date | string;
  signed_at: Date | string | null;
}
interface HqPayment {
  amount_inr: string | number;
  day: string;
  lead_id: string | null;
  lead_name: string | null;
}
interface SchoolRow {
  school_id: string;
  name: string;
  city: string;
  state: string;
  status: string;
  created_at: Date | string;
  students: string | number;
}

async function loadSources() {
  const [leads, payments, schools] = await Promise.all([
    pg<HqLead>(`
      SELECT l.lead_id, l.name, l.city, l.state, l.stage, l.value_inr, l.final_year_size, l.lost_reason, l.created_at,
             (SELECT MIN(m.signed_at) FROM fellow_mou m WHERE m.lead_id = l.lead_id AND m.status = 'signed') AS signed_at
        FROM fellow_lead l`),
    pg<HqPayment>(`
      SELECT p.amount_inr, to_char(p.received_on, 'YYYY-MM-DD') AS day, x.lead_id, x.name AS lead_name
        FROM fellow_payment p
        JOIN fellow_invoice i ON i.invoice_id = p.invoice_id
        LEFT JOIN fellow_programme g ON g.programme_id = i.programme_id
        LEFT JOIN LATERAL (
          SELECT l.lead_id, l.name FROM fellow_lead l
           WHERE l.programme_id = i.programme_id OR (g.college_id IS NOT NULL AND l.college_id = g.college_id)
           ORDER BY l.created_at LIMIT 1
        ) x ON TRUE`),
    pg<SchoolRow>(`
      SELECT s.school_id, s.name, s.city, s.state, s.status, s.created_at,
             (SELECT COUNT(*) FROM school_member m WHERE m.school_id = s.school_id AND m.role = 'student' AND m.status = 'active') AS students
        FROM school s`),
  ]);
  return { leads, payments, schools };
}

// ---------------------------------------------------------------------------
// Deals: ledger + HQ leads + schools, one row per real-world deal
// ---------------------------------------------------------------------------

export interface DealRow {
  id: string;
  name: string;
  kind: DealKind;
  city: string;
  state: string;
  students: number;
  value_inr: number;
  received_inr: number;
  stage: DealStage;
  lost_reason: string;
  investor_id: string | null;
  source: 'ledger' | 'hq' | 'school';
  created_at: string;
  signed_at: string | null;
  note: string;
  hq_lead_id: string | null;
}

function mergeDeals(ledger: InvestorDeal[], leads: HqLead[], schools: SchoolRow[], payByLead: Map<string, number>): DealRow[] {
  const leadById = new Map(leads.map((l) => [l.lead_id, l]));
  const schoolById = new Map(schools.map((s) => [s.school_id, s]));
  const linkedLeads = new Set<string>();
  const linkedSchools = new Set<string>();
  const rows: DealRow[] = [];

  for (const d of ledger) {
    const row: DealRow = {
      id: d.id,
      name: d.name,
      kind: d.kind,
      city: d.city,
      state: d.state,
      students: d.students,
      value_inr: d.value_inr,
      received_inr: d.received_inr,
      stage: d.stage,
      lost_reason: d.lost_reason,
      investor_id: d.investor_id,
      source: 'ledger',
      created_at: d.created_at,
      signed_at: d.signed_on ? `${d.signed_on}T00:00:00.000Z` : null,
      note: d.note,
      hq_lead_id: null,
    };
    if (d.link?.kind === 'hq_lead' && leadById.has(d.link.id)) {
      const l = leadById.get(d.link.id)!;
      linkedLeads.add(l.lead_id);
      row.source = 'hq';
      row.hq_lead_id = l.lead_id;
      row.stage = HQ_STAGE[l.stage] || row.stage;
      row.value_inr = toCount(l.value_inr) || row.value_inr;
      row.students = toCount(l.final_year_size) || row.students;
      row.city = row.city || l.city;
      row.state = row.state || l.state;
      row.lost_reason = l.lost_reason || row.lost_reason;
      row.signed_at = l.signed_at ? new Date(l.signed_at).toISOString() : row.signed_at;
      // HQ finance is the record of money for a linked lead.
      row.received_inr = payByLead.get(l.lead_id) || 0;
    } else if (d.link?.kind === 'school' && schoolById.has(d.link.id)) {
      const s = schoolById.get(d.link.id)!;
      linkedSchools.add(s.school_id);
      row.source = 'school';
      row.students = toCount(s.students) || row.students;
      row.city = row.city || s.city;
      row.state = row.state || s.state;
      if (s.status === 'active' && !WON_STAGES.includes(row.stage)) row.stage = 'live';
    }
    rows.push(row);
  }

  for (const l of leads) {
    if (linkedLeads.has(l.lead_id)) continue;
    rows.push({
      id: `hq:${l.lead_id}`,
      name: l.name,
      kind: 'college',
      city: l.city || '',
      state: l.state || '',
      students: toCount(l.final_year_size),
      value_inr: toCount(l.value_inr),
      received_inr: payByLead.get(l.lead_id) || 0,
      stage: HQ_STAGE[l.stage] || 'lead',
      lost_reason: l.lost_reason || '',
      investor_id: null,
      source: 'hq',
      created_at: new Date(l.created_at).toISOString(),
      signed_at: l.signed_at ? new Date(l.signed_at).toISOString() : null,
      note: '',
      hq_lead_id: l.lead_id,
    });
  }

  for (const s of schools) {
    if (linkedSchools.has(s.school_id) || s.status !== 'active') continue;
    rows.push({
      id: `school:${s.school_id}`,
      name: s.name,
      kind: 'school',
      city: s.city || '',
      state: s.state || '',
      students: toCount(s.students),
      value_inr: 0,
      received_inr: 0,
      stage: 'live',
      lost_reason: '',
      investor_id: null,
      source: 'school',
      created_at: new Date(s.created_at).toISOString(),
      signed_at: new Date(s.created_at).toISOString(),
      note: '',
      hq_lead_id: null,
    });
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Revenue events
// ---------------------------------------------------------------------------

interface MoneyEvent {
  t: number;
  amount: number;
  channel: 'b2c' | 'b2b';
  product: string;
  label: string;
  investor_id: string | null;
  coupon: boolean;
}

const PRODUCT_LABEL: Record<string, string> = {
  company: 'Company prep packs',
  course: 'Courses',
  plan: 'Study plans',
  gift: 'Gifts',
};

function orderEvents(orders: any[], investors: Investor[]): MoneyEvent[] {
  const testOk = includeTestData();
  const byRef = new Map(investors.map((i) => [i.ref_code, i.id]));
  const out: MoneyEvent[] = [];
  for (const o of orders) {
    if (o?.status !== 'paid') continue;
    if (o.gateway === 'mock' && !testOk) continue;
    const t = ts(o.paid_at || o.created_at);
    const amount = (Number(o.amount_paisa) || 0) / 100;
    if (!Number.isFinite(t) || amount <= 0) continue;
    const investor_id = (o.inv_id && investors.some((i) => i.id === o.inv_id) ? o.inv_id : byRef.get(o.inv_ref)) || null;
    // Split the amount actually paid across lines in proportion to list price,
    // so a discount is shared and the parts add up to the order total.
    const lines: any[] = Array.isArray(o.items) ? o.items : [];
    const priced = lines.map((l) => ({ kind: String(l?.kind || 'other'), price: Math.max(0, Number(l?.price) || 0) }));
    const listSum = priced.reduce((s, l) => s + l.price, 0);
    const byProduct = new Map<string, number>();
    if (!priced.length || listSum <= 0) byProduct.set(PRODUCT_LABEL[priced[0]?.kind] || 'Other', amount);
    else for (const l of priced) {
      const name = PRODUCT_LABEL[l.kind] || l.kind.charAt(0).toUpperCase() + l.kind.slice(1);
      byProduct.set(name, (byProduct.get(name) || 0) + (amount * l.price) / listSum);
    }
    for (const [product, part] of byProduct) {
      out.push({ t, amount: part, channel: 'b2c', product, label: product, investor_id, coupon: !!o.coupon_code });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Snapshot
// ---------------------------------------------------------------------------

export interface Snapshot {
  [k: string]: any;
}

const cache = new Map<string, { at: number; data: Snapshot }>();
const CACHE_MS = 30_000;

export async function buildSnapshot(win: Win, viewer: Viewer): Promise<Snapshot> {
  const cacheKey = `${win.key}|${win.start}|${viewer.kind}|${viewer.investor?.id || '-'}|${viewer.investor?.updated_at || ''}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;

  const db = loadDb();
  const investors = listInvestors();
  const me = viewer.investor;
  const src = await loadSources();

  // Money ------------------------------------------------------------------
  const payByLead = new Map<string, number>();
  for (const p of src.payments.rows) if (p.lead_id) payByLead.set(p.lead_id, (payByLead.get(p.lead_id) || 0) + toCount(p.amount_inr));

  const deals = mergeDeals(listDeals(), src.leads.rows, src.schools.rows, payByLead);
  const dealByLead = new Map(deals.filter((d) => d.hq_lead_id).map((d) => [d.hq_lead_id as string, d]));

  const events: MoneyEvent[] = orderEvents(db.orders || [], investors);
  for (const p of src.payments.rows) {
    const deal = p.lead_id ? dealByLead.get(p.lead_id) : undefined;
    events.push({
      t: Date.parse(`${p.day}T06:30:00.000Z`),
      amount: toCount(p.amount_inr),
      channel: 'b2b',
      product: 'Institutions',
      label: deal?.name || p.lead_name || 'Institution',
      investor_id: deal?.investor_id || null,
      coupon: false,
    });
  }
  // Money the owner recorded on deals with no HQ finance record.
  for (const d of deals) {
    if (d.source === 'hq' || d.received_inr <= 0) continue;
    events.push({
      t: ts(d.signed_at || d.created_at),
      amount: d.received_inr,
      channel: 'b2b',
      product: 'Institutions',
      label: d.name,
      investor_id: d.investor_id,
      coupon: false,
    });
  }

  // Window for "all" starts at the first real record.
  const users: any[] = (db.users || []).filter((u: any) => u.role === 'user');
  let w = win;
  if (win.key === 'all') {
    const firsts = [...events.map((e) => e.t), ...users.map((u) => ts(u.created_at))].filter(Number.isFinite);
    w = windowFor('all', Date.now(), firsts.length ? Math.min(...firsts) : undefined);
  }
  const buckets = bucketList(w);
  const bIndex = new Map(buckets.map((k, i) => [k, i]));
  const zero = () => buckets.map(() => 0);
  const prevStart = w.prevStart;
  const inCur = (t: number) => inWin(t, w.start, w.end);
  const prevEnd = w.prevEnd ?? w.start;
  const inPrev = (t: number) => prevStart !== null && inWin(t, prevStart, prevEnd);
  const place = (arr: number[], t: number, v = 1) => {
    const i = bIndex.get(bucketKey(t, w.bucket));
    if (i !== undefined) arr[i] += v;
  };

  const b2cS = zero();
  const b2bS = zero();
  const mineS = zero();
  let revCur = 0;
  let revPrev = 0;
  let b2c = 0;
  let b2b = 0;
  let mineCur = 0;
  let minePrev = 0;
  let mineAll = 0;
  const byProduct = new Map<string, number>();
  for (const e of events) {
    const mine = !!me && e.investor_id === me.id;
    if (mine) mineAll += e.amount;
    if (inCur(e.t)) {
      revCur += e.amount;
      if (e.channel === 'b2c') b2c += e.amount;
      else b2b += e.amount;
      place(e.channel === 'b2c' ? b2cS : b2bS, e.t, e.amount);
      byProduct.set(e.product, (byProduct.get(e.product) || 0) + e.amount);
      if (mine) {
        mineCur += e.amount;
        place(mineS, e.t, e.amount);
      }
    } else if (inPrev(e.t)) {
      revPrev += e.amount;
      if (mine) minePrev += e.amount;
    }
  }

  // Paid learner orders (counted per order, not per line).
  const testOk = includeTestData();
  const paidOrders = (db.orders || []).filter((o: any) => o?.status === 'paid' && (o.gateway !== 'mock' || testOk) && Number(o.amount_paisa) > 0);
  const ordCur = paidOrders.filter((o: any) => inCur(ts(o.paid_at || o.created_at)));
  const ordPrev = paidOrders.filter((o: any) => inPrev(ts(o.paid_at || o.created_at)));
  const ordS = zero();
  for (const o of ordCur) place(ordS, ts(o.paid_at || o.created_at));
  const b2cOrderSum = ordCur.reduce((s: number, o: any) => s + Number(o.amount_paisa) / 100, 0);

  const recent = events
    .filter((e) => inCur(e.t))
    .sort((a, b) => b.t - a.t)
    .slice(0, 25)
    .map((e) => ({
      date: new Date(e.t).toISOString(),
      label: e.label,
      channel: e.channel,
      amount_inr: round2(e.amount),
      via: !e.investor_id ? null : me && e.investor_id === me.id ? 'you' : viewer.kind === 'admin' ? investors.find((i) => i.id === e.investor_id)?.name || 'Investor' : 'another',
    }));

  // Deals ------------------------------------------------------------------
  const won = deals.filter((d) => WON_STAGES.includes(d.stage));
  const lost = deals.filter((d) => d.stage === 'lost');
  const open = deals.filter((d) => !WON_STAGES.includes(d.stage) && d.stage !== 'lost');
  const funnelOrder: DealStage[] = DEAL_STAGES.filter((s) => s !== 'lost');
  const rank = (s: DealStage) => funnelOrder.indexOf(s);
  // A funnel counts every deal that reached a stage, so it narrows honestly.
  const funnel = funnelOrder.map((s) => {
    const reached = deals.filter((d) => d.stage !== 'lost' && rank(d.stage) >= rank(s));
    return { stage: s, label: DEAL_STAGE_LABEL[s], count: reached.length, value_inr: round2(reached.reduce((a, d) => a + d.value_inr, 0)) };
  });
  const closeDays = won
    .map((d) => (ts(d.signed_at) - ts(d.created_at)) / DAY)
    .filter((n) => Number.isFinite(n) && n >= 0);
  const tally = (vals: string[]) => {
    const m = new Map<string, number>();
    for (const v of vals) if (v) m.set(v, (m.get(v) || 0) + 1);
    return [...m.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  };
  const wonAsOf = (t: number) => won.filter((d) => Number.isFinite(ts(d.signed_at)) ? ts(d.signed_at) < t : ts(d.created_at) < t).length;
  const instS = buckets.map((_, i) => wonAsOf(i + 1 < buckets.length ? bucketStart(buckets[i + 1], w.bucket) : w.end));

  const visibleDeals = deals.filter((d) => viewer.kind === 'admin' || !me || me.deal_scope === 'all' || d.investor_id === me.id);
  const dealRows = visibleDeals
    .sort((a, b) => rank(b.stage) - rank(a.stage) || b.value_inr - a.value_inr)
    .map((d) => ({
      id: d.id,
      name: d.name,
      kind: d.kind,
      city: d.city,
      state: d.state,
      students: d.students,
      value_inr: d.value_inr,
      received_inr: d.received_inr,
      stage: d.stage,
      stage_label: DEAL_STAGE_LABEL[d.stage],
      lost_reason: d.stage === 'lost' ? d.lost_reason : '',
      source: d.source,
      created_at: d.created_at,
      signed_at: d.signed_at,
      via: !d.investor_id ? null : me && d.investor_id === me.id ? 'you' : viewer.kind === 'admin' ? investors.find((i) => i.id === d.investor_id)?.name || 'Investor' : 'another',
      ...(viewer.kind === 'admin' ? { note: d.note } : {}),
    }));

  // Reach ------------------------------------------------------------------
  const reach = readReach();
  const visitsS = zero();
  const viewsS = zero();
  const visitorsS = zero();
  let views = 0, visits = 0, visitors = 0, visitsPrev = 0, visitorsPrev = 0, viaMe = 0, viaMePrev = 0;
  const sources = new Map<string, number>();
  const groups = new Map<string, number>();
  for (const [day, r] of Object.entries(reach.days)) {
    const t = Date.parse(`${day}T06:30:00.000Z`);
    const mine = me ? r.refs?.[me.ref_code] || 0 : 0;
    if (inCur(t)) {
      views += r.views;
      visits += r.visits;
      visitors += r.uniques;
      viaMe += mine;
      place(viewsS, t, r.views);
      place(visitsS, t, r.visits);
      place(visitorsS, t, r.uniques);
      for (const [k, v] of Object.entries(r.sources || {})) sources.set(k, (sources.get(k) || 0) + v);
      for (const [k, v] of Object.entries(r.groups || {})) groups.set(k, (groups.get(k) || 0) + v);
    } else if (inPrev(t)) {
      visitsPrev += r.visits;
      visitorsPrev += r.uniques;
      viaMePrev += mine;
    }
  }
  const toList = (m: Map<string, number>) => [...m.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);

  const campaigns: any[] = db.email_campaigns || [];
  const email = campaigns.reduce(
    (a, c) => ({ sent: a.sent + (c?.stats?.sent || 0), opened: a.opened + (c?.stats?.opened || 0), clicked: a.clicked + (c?.stats?.clicked || 0) }),
    { sent: 0, opened: 0, clicked: 0 }
  );

  // Product ----------------------------------------------------------------
  const signCur = users.filter((u) => inCur(ts(u.created_at)));
  const signPrev = users.filter((u) => inPrev(ts(u.created_at)));
  const signS = zero();
  for (const u of signCur) place(signS, ts(u.created_at));
  const learnersBefore = (t: number) => users.filter((u) => ts(u.created_at) < t).length;
  const learnS = buckets.map((_, i) => learnersBefore(i + 1 < buckets.length ? bucketStart(buckets[i + 1], w.bucket) : w.end));

  const learnerIds = new Set(users.map((u) => u.id));
  const activeIn = (a: number, b: number) => {
    const s = new Set<string>();
    for (const x of db.sessions || []) if (learnerIds.has(x.user_id) && inWin(ts(x.created_at), a, b)) s.add(x.user_id);
    for (const [uid, byCourse] of Object.entries(db.course_progress || {})) {
      if (!learnerIds.has(uid)) continue;
      for (const p of Object.values(byCourse as Record<string, any>)) if (inWin(ts(p?.updated_at), a, b)) s.add(uid);
    }
    for (const at of db.attempts || []) if (learnerIds.has(at.userId) && inWin(ts(at.created_at), a, b)) s.add(at.userId);
    return s;
  };
  const active = activeIn(w.start, w.end);
  const now = Date.now();
  const active30 = activeIn(now - 30 * DAY, now + 1);

  let enrol = 0, completed = 0;
  for (const [uid, byCourse] of Object.entries(db.course_progress || {})) {
    if (!learnerIds.has(uid)) continue;
    for (const p of Object.values(byCourse as Record<string, any>)) {
      if (inCur(ts(p?.enrolled_at))) enrol += 1;
      if (inCur(ts(p?.completed_at))) completed += 1;
    }
  }
  const certs =
    (db.certificates || []).filter((c: any) => inCur(ts(c.issued_at || c.created_at))).length +
    (db.skillCertificates || []).filter((c: any) => inCur(ts(c.issued_at || c.issuedAt || c.created_at || c.createdAt))).length;
  const tests = (db.attempts || []).filter((a: any) => inCur(ts(a.created_at || a.startedAt))).length;

  const cohorts: { month: string; label: string; signups: number; active_pct: number | null }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now + IST);
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 15));
    const key = m.toISOString().slice(0, 7);
    const members = users.filter((u) => Number.isFinite(ts(u.created_at)) && istMonth(ts(u.created_at)) === key);
    cohorts.push({
      month: key,
      label: m.toLocaleString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }),
      signups: members.length,
      active_pct: pct(members.filter((u) => active30.has(u.id)).length, members.length),
    });
  }

  // Today (IST) ------------------------------------------------------------
  const todayStart = istDayStart(now);
  const today = {
    signups: users.filter((u) => ts(u.created_at) >= todayStart).length,
    payments: paidOrders.filter((o: any) => ts(o.paid_at || o.created_at) >= todayStart).length,
    revenue_inr: round2(events.filter((e) => e.t >= todayStart).reduce((s, e) => s + e.amount, 0)),
    visits: reach.days[istDay(now)]?.visits || 0,
  };

  // Impact -----------------------------------------------------------------
  const myDeals = me ? deals.filter((d) => d.investor_id === me.id) : [];
  const impact = me
    ? {
        investor: { id: me.id, name: me.name, firm: me.firm, ref_code: me.ref_code },
        deals_total: myDeals.length,
        deals_won: myDeals.filter((d) => WON_STAGES.includes(d.stage)).length,
        deals_open: myDeals.filter((d) => !WON_STAGES.includes(d.stage) && d.stage !== 'lost').length,
        won_value_inr: round2(myDeals.filter((d) => WON_STAGES.includes(d.stage)).reduce((s, d) => s + d.value_inr, 0)),
        pipeline_inr: round2(myDeals.filter((d) => !WON_STAGES.includes(d.stage) && d.stage !== 'lost').reduce((s, d) => s + d.value_inr, 0)),
        students: myDeals.filter((d) => WON_STAGES.includes(d.stage)).reduce((s, d) => s + d.students, 0),
        revenue_inr: round2(mineCur),
        revenue_prev_inr: round2(minePrev),
        revenue_change_pct: change(mineCur, prevStart === null ? null : minePrev),
        revenue_all_time_inr: round2(mineAll),
        share_pct: pct(mineCur, revCur),
        visits_via_link: viaMe,
        visits_via_link_change_pct: change(viaMe, prevStart === null ? null : viaMePrev),
      }
    : null;

  const byInvestor =
    viewer.kind === 'admin'
      ? investors.map((i) => {
          const ds = deals.filter((d) => d.investor_id === i.id);
          return {
            id: i.id,
            name: i.name,
            firm: i.firm,
            active: i.active,
            deals_won: ds.filter((d) => WON_STAGES.includes(d.stage)).length,
            deals_open: ds.filter((d) => !WON_STAGES.includes(d.stage) && d.stage !== 'lost').length,
            revenue_inr: round2(events.filter((e) => e.investor_id === i.id && inCur(e.t)).reduce((s, e) => s + e.amount, 0)),
            visits: Object.entries(reach.days).reduce((s, [day, r]) => s + (inCur(Date.parse(`${day}T06:30:00.000Z`)) ? r.refs?.[i.ref_code] || 0 : 0), 0),
          };
        })
      : null;

  const prevOrNull = (n: number) => (prevStart === null ? null : n);
  const kpi = (key: string, label: string, unit: 'inr' | 'count', value: number, prev: number | null, series: number[], hint: string) => ({
    key,
    label,
    unit,
    [unit === 'inr' ? 'value_inr' : 'value']: round2(value),
    [unit === 'inr' ? 'prev_inr' : 'prev']: prev === null ? null : round2(prev),
    change_pct: change(value, prev),
    series: series.map(round2),
    hint,
  });

  const institutionsLive = won.length;
  const snapshot: Snapshot = {
    generated_at: new Date().toISOString(),
    range: { key: w.key, label: w.label, bucket: w.bucket, start: new Date(w.start).toISOString(), end: new Date(w.end).toISOString(), compare: prevStart !== null },
    test_data: includeTestData(),
    tracking_since: reach.since,
    sources: { payments: 'ok', hq: src.leads.state === 'ok' && src.payments.state === 'ok' ? 'ok' : src.leads.state === 'off' ? 'off' : 'down', schools: src.schools.state, reach: 'ok' },
    viewer: {
      kind: viewer.kind,
      investor: me ? { id: me.id, name: me.name, firm: me.firm, ref_code: me.ref_code } : null,
      show_amounts: viewer.kind === 'admin' || !me ? true : me.show_amounts,
      can_print: viewer.kind === 'admin' || !me ? true : me.can_print,
      deal_scope: viewer.kind === 'admin' || !me ? 'all' : me.deal_scope,
    },
    kpis: [
      kpi('revenue', 'Revenue', 'inr', revCur, prevOrNull(revPrev), b2cS.map((v, i) => v + b2bS[i]), 'Learner payments plus institution payments received'),
      kpi('orders', 'Paid learner orders', 'count', ordCur.length, prevOrNull(ordPrev.length), ordS, 'Real gateway payments; test payments excluded'),
      kpi('institutions', 'Schools & colleges won', 'count', institutionsLive, prevOrNull(wonAsOf(w.start)), instS, 'Deals at Signed, Live or Renewal'),
      kpi('learners', 'Learners on TiEEdu', 'count', users.length, prevOrNull(learnersBefore(w.start)), learnS, 'Student accounts, all time'),
      kpi('signups', 'New sign-ups', 'count', signCur.length, prevOrNull(signPrev.length), signS, 'Accounts created in this period'),
      kpi('visitors', 'Website visitors', 'count', visitors, prevOrNull(visitorsPrev), visitorsS, 'Anonymous, consented visitors per day, summed'),
    ],
    impact,
    by_investor: byInvestor,
    revenue: {
      unit: 'inr',
      series: buckets.map((k, i) => ({ key: k, label: bucketLabel(k, w.bucket), b2c: round2(b2cS[i]), b2b: round2(b2bS[i]), mine: round2(mineS[i]) })),
      total_inr: round2(revCur),
      prev_total_inr: prevStart === null ? null : round2(revPrev),
      change_pct: change(revCur, prevOrNull(revPrev)),
      b2c_inr: round2(b2c),
      b2b_inr: round2(b2b),
      by_product: [...byProduct.entries()].map(([name, v]) => ({ name, amount_inr: round2(v) })).sort((a, b) => (b.amount_inr || 0) - (a.amount_inr || 0)),
      orders: ordCur.length,
      aov_inr: ordCur.length ? round2(b2cOrderSum / ordCur.length) : 0,
      coupon_share_pct: pct(ordCur.filter((o: any) => !!o.coupon_code).length, ordCur.length),
      recent,
    },
    deals: {
      total: deals.length,
      won: won.length,
      open: open.length,
      lost: lost.length,
      win_rate_pct: pct(won.length, won.length + lost.length),
      avg_days_to_close: closeDays.length ? Math.round(closeDays.reduce((a, b) => a + b, 0) / closeDays.length) : null,
      pipeline_inr: round2(open.reduce((s, d) => s + d.value_inr, 0)),
      won_value_inr: round2(won.reduce((s, d) => s + d.value_inr, 0)),
      received_inr: round2(deals.reduce((s, d) => s + d.received_inr, 0)),
      students_won: won.reduce((s, d) => s + d.students, 0),
      new_in_range: deals.filter((d) => inCur(ts(d.created_at))).length,
      won_in_range: won.filter((d) => inCur(ts(d.signed_at))).length,
      funnel,
      by_kind: tally(deals.map((d) => d.kind)),
      cities: tally(deals.filter((d) => d.stage !== 'lost').map((d) => d.city)).slice(0, 8),
      lost_reasons: tally(lost.map((d) => d.lost_reason || 'Not given')),
      rows: dealRows,
      hidden_by_scope: deals.length - visibleDeals.length,
    },
    reach: {
      series: buckets.map((k, i) => ({ key: k, label: bucketLabel(k, w.bucket), views: viewsS[i], visits: visitsS[i], visitors: visitorsS[i] })),
      views,
      visits,
      visitors,
      visits_change_pct: change(visits, prevOrNull(visitsPrev)),
      visitors_change_pct: change(visitors, prevOrNull(visitorsPrev)),
      pages_per_visit: visits ? Math.round((views / visits) * 10) / 10 : null,
      sources: toList(sources),
      groups: toList(groups),
      signup_rate_pct: pct(signCur.length, visits),
      email: { ...email, open_rate_pct: pct(email.opened, email.sent), click_rate_pct: pct(email.clicked, email.sent) },
    },
    product: {
      learners_total: users.length,
      signups: signCur.length,
      signups_change_pct: change(signCur.length, prevOrNull(signPrev.length)),
      signup_series: buckets.map((k, i) => ({ key: k, label: bucketLabel(k, w.bucket), value: signS[i] })),
      active: active.size,
      active_30d: active30.size,
      enrolments: enrol,
      completions: completed,
      completion_rate_pct: pct(completed, enrol),
      certificates: certs,
      tests,
      cohorts,
    },
    today,
    updates: listUpdates().slice(0, 4),
  };

  const out = maskAmounts(snapshot);
  cache.set(cacheKey, { at: Date.now(), data: out });
  if (cache.size > 100) cache.delete(cache.keys().next().value as string);
  return out;
}

function bucketStart(key: string, b: Bucket): number {
  if (b === 'month') return Date.parse(`${key}-01T00:00:00.000Z`) - IST;
  return Date.parse(`${key}T00:00:00.000Z`) - IST;
}

/**
 * For an investor who sees ranges only: every `_inr` field becomes null and
 * the revenue chart becomes an index (largest bucket = 100), so the shape of
 * growth is visible and no rupee figure leaves the server.
 */
export function maskAmounts(s: Snapshot): Snapshot {
  if (s.viewer?.show_amounts) return s;
  const walk = (v: any): any => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const o: any = {};
      for (const [k, x] of Object.entries(v)) o[k] = k.endsWith('_inr') ? null : walk(x);
      return o;
    }
    return v;
  };
  const out = walk(s);
  const max = Math.max(1, ...out.revenue.series.map((r: any) => r.b2c + r.b2b));
  out.revenue.unit = 'index';
  out.revenue.series = out.revenue.series.map((r: any) => ({ ...r, b2c: Math.round((r.b2c / max) * 1000) / 10, b2b: Math.round((r.b2b / max) * 1000) / 10, mine: Math.round((r.mine / max) * 1000) / 10 }));
  for (const k of out.kpis) {
    if (k.unit === 'inr') {
      const m = Math.max(1, ...k.series);
      k.series = k.series.map((x: number) => Math.round((x / m) * 1000) / 10);
    }
  }
  return out;
}

/** Tests only. */
export function _clearSnapshotCache(): void {
  cache.clear();
}

export { DEAL_STAGES };

import { API_BASE_URL, apiFetch } from '@/lib/api';

/**
 * Investor Dashboard — API client (INVESTOR_DASHBOARD_PLAN.md §7).
 * Mirrors backend/src/routes/investor.routes.ts and investor/metrics.ts.
 * The investor side is GET only; the owner side lives under /admin/investors.
 */

export type InvError = Error & { status?: number; code?: string };

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await apiFetch(url, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  if (!res.ok) {
    const err = new Error(json?.error || `Request failed (${res.status})`) as InvError;
    err.status = res.status;
    err.code = json?.code;
    throw err;
  }
  return json as T;
}

export type RangeKey = '7d' | '30d' | '90d' | '12m' | 'all';
export const RANGES: { key: RangeKey; label: string }[] = [
  { key: '7d', label: '7D' },
  { key: '30d', label: '30D' },
  { key: '90d', label: '90D' },
  { key: '12m', label: '12M' },
  { key: 'all', label: 'All' },
];

export interface InvestorPublic {
  id: string;
  name: string;
  firm: string;
  ref_code: string;
}

export interface InvestorMe {
  kind: 'investor' | 'admin';
  investor: InvestorPublic | null;
  show_amounts: boolean;
  can_print: boolean;
  deal_scope: 'all' | 'own';
  investors?: InvestorPublic[];
}

export interface Kpi {
  key: string;
  label: string;
  unit: 'inr' | 'count';
  value?: number;
  value_inr?: number | null;
  prev?: number | null;
  prev_inr?: number | null;
  change_pct: number | null;
  series: number[];
  hint: string;
}

export type Via = 'you' | 'another' | string | null;

export interface DealRow {
  id: string;
  name: string;
  kind: 'school' | 'college' | 'corporate' | 'other';
  city: string;
  state: string;
  students: number;
  value_inr: number | null;
  received_inr: number | null;
  stage: string;
  stage_label: string;
  lost_reason: string;
  source: 'ledger' | 'hq' | 'school';
  created_at: string;
  signed_at: string | null;
  via: Via;
  note?: string;
}

export interface Named {
  name: string;
  count: number;
}

export interface Update {
  id: string;
  title: string;
  body: string;
  tag: string;
  date: string;
  created_at: string;
}

export interface Snapshot {
  generated_at: string;
  range: { key: string; label: string; bucket: 'day' | 'week' | 'month'; start: string; end: string; compare: boolean };
  test_data: boolean;
  tracking_since: string | null;
  sources: { payments: string; hq: 'ok' | 'off' | 'down'; schools: 'ok' | 'off' | 'down'; reach: string };
  viewer: { kind: 'investor' | 'admin'; investor: InvestorPublic | null; show_amounts: boolean; can_print: boolean; deal_scope: 'all' | 'own' };
  kpis: Kpi[];
  impact: null | {
    investor: InvestorPublic;
    deals_total: number;
    deals_won: number;
    deals_open: number;
    won_value_inr: number | null;
    pipeline_inr: number | null;
    students: number;
    revenue_inr: number | null;
    revenue_prev_inr: number | null;
    revenue_change_pct: number | null;
    revenue_all_time_inr: number | null;
    share_pct: number | null;
    visits_via_link: number;
    visits_via_link_change_pct: number | null;
  };
  by_investor: null | { id: string; name: string; firm: string; active: boolean; deals_won: number; deals_open: number; revenue_inr: number; visits: number }[];
  revenue: {
    unit: 'inr' | 'index';
    series: { key: string; label: string; b2c: number; b2b: number; mine: number }[];
    total_inr: number | null;
    prev_total_inr: number | null;
    change_pct: number | null;
    b2c_inr: number | null;
    b2b_inr: number | null;
    by_product: { name: string; amount_inr: number | null }[];
    orders: number;
    aov_inr: number | null;
    coupon_share_pct: number | null;
    recent: { date: string; label: string; channel: 'b2c' | 'b2b'; amount_inr: number | null; via: Via }[];
  };
  deals: {
    total: number;
    won: number;
    open: number;
    lost: number;
    win_rate_pct: number | null;
    avg_days_to_close: number | null;
    pipeline_inr: number | null;
    won_value_inr: number | null;
    received_inr: number | null;
    students_won: number;
    new_in_range: number;
    won_in_range: number;
    funnel: { stage: string; label: string; count: number; value_inr: number | null }[];
    by_kind: Named[];
    cities: Named[];
    lost_reasons: Named[];
    rows: DealRow[];
    hidden_by_scope: number;
  };
  reach: {
    series: { key: string; label: string; views: number; visits: number; visitors: number }[];
    views: number;
    visits: number;
    visitors: number;
    visits_change_pct: number | null;
    visitors_change_pct: number | null;
    pages_per_visit: number | null;
    sources: Named[];
    groups: Named[];
    signup_rate_pct: number | null;
    email: { sent: number; opened: number; clicked: number; open_rate_pct: number | null; click_rate_pct: number | null };
  };
  product: {
    learners_total: number;
    signups: number;
    signups_change_pct: number | null;
    signup_series: { key: string; label: string; value: number }[];
    active: number;
    active_30d: number;
    enrolments: number;
    completions: number;
    completion_rate_pct: number | null;
    certificates: number;
    tests: number;
    cohorts: { month: string; label: string; signups: number; active_pct: number | null }[];
  };
  today: { signups: number; payments: number; revenue_inr: number | null; visits: number };
  updates: Update[];
  month?: string;
  month_updates?: Update[];
}

const base = `${API_BASE_URL}/investor`;
const withAs = (path: string, as?: string | null) => (as ? `${path}${path.includes('?') ? '&' : '?'}as=${encodeURIComponent(as)}` : path);

export const investorMe = (as?: string | null) => request<InvestorMe>('GET', withAs(`${base}/me`, as));
export const investorSnapshot = (range: RangeKey, as?: string | null) => request<Snapshot>('GET', withAs(`${base}/snapshot?range=${range}`, as));
export const investorReport = (month: string, as?: string | null) => request<Snapshot>('GET', withAs(`${base}/report?month=${month}`, as));
export const investorUpdates = () => request<{ updates: Update[] }>('GET', `${base}/updates`);

// ---------------------------------------------------------------------------
// Owner side
// ---------------------------------------------------------------------------

export interface InvestorFull extends InvestorPublic {
  email: string;
  active: boolean;
  deal_scope: 'all' | 'own';
  show_amounts: boolean;
  can_print: boolean;
  created_at: string;
  updated_at: string;
}

export interface LedgerDeal {
  id: string;
  name: string;
  kind: DealRow['kind'];
  city: string;
  state: string;
  students: number;
  value_inr: number;
  received_inr: number;
  stage: string;
  lost_reason: string;
  investor_id: string | null;
  link: { kind: 'hq_lead' | 'school'; id: string } | null;
  signed_on: string | null;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface ManageData {
  investors: InvestorFull[];
  deals: LedgerDeal[];
  updates: Update[];
  views: { investor_id: string; path: string; at: string }[];
  stages: { key: string; label: string }[];
  kinds: string[];
}

const admin = `${API_BASE_URL}/admin/investors`;
export const manageGet = () => request<ManageData>('GET', admin);
export const manageLinkOptions = () =>
  request<{ connected: boolean; leads: { id: string; name: string; city: string; stage: string }[]; schools: { id: string; name: string; city: string; status: string }[] }>('GET', `${admin}/link-options`);
export const manageCreateInvestor = (body: Partial<InvestorFull>) => request<InvestorFull>('POST', admin, body);
export const manageUpdateInvestor = (id: string, body: Partial<InvestorFull> & { new_ref_code?: boolean }) => request<InvestorFull>('PATCH', `${admin}/${id}`, body);
export const manageCreateDeal = (body: Partial<LedgerDeal>) => request<LedgerDeal>('POST', `${admin}/deals`, body);
export const manageUpdateDeal = (id: string, body: Partial<LedgerDeal>) => request<LedgerDeal>('PATCH', `${admin}/deals/${id}`, body);
export const manageDeleteDeal = (id: string) => request<{ ok: true }>('DELETE', `${admin}/deals/${id}`);
export const manageCreateUpdate = (body: Partial<Update>) => request<Update>('POST', `${admin}/updates`, body);
export const manageDeleteUpdate = (id: string) => request<{ ok: true }>('DELETE', `${admin}/updates/${id}`);

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

/** ₹ in Indian units: ₹4.2 Cr, ₹12.5 L, ₹8,400. null (hidden) → "—". */
export function inr(n: number | null | undefined, compact = true): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  const a = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  if (compact && a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(a >= 1e8 ? 0 : 2).replace(/\.?0+$/, '')} Cr`;
  if (compact && a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(a >= 1e6 ? 1 : 2).replace(/\.?0+$/, '')} L`;
  return `${sign}₹${Math.round(a).toLocaleString('en-IN')}`;
}

export const num = (n: number | null | undefined) => (n === null || n === undefined ? '—' : Math.round(n).toLocaleString('en-IN'));
export const pctText = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n % 1 === 0 ? n : n.toFixed(1)}%`);
export const dateText = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

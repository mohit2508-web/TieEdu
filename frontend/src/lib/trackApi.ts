import { API_BASE_URL } from '@/lib/api';
import { trackFetch as apiFetch } from '@/lib/trackSession';

/**
 * Campus Track API client (CAMPUS_TRACK_PLAN.md §8). Uses the portal's own
 * sign-in (lib/trackSession), never the main app's, with 401 → renew → retry.
 *
 * A TiEEdu admin with no membership works "as" an organisation picked on
 * /track/admin; that choice rides along as `?org=` and is ignored by the
 * server for everyone else.
 */

const ORG_KEY = 'trk_admin_org';

export const getAdminOrg = (): string | null => {
  try { return sessionStorage.getItem(ORG_KEY); } catch { return null; }
};
export const setAdminOrg = (slug: string | null) => {
  try {
    if (slug) sessionStorage.setItem(ORG_KEY, slug);
    else sessionStorage.removeItem(ORG_KEY);
  } catch { /* private mode */ }
};

const withOrg = (path: string) => {
  const org = getAdminOrg();
  if (!org) return path;
  return `${path}${path.includes('?') ? '&' : '?'}org=${encodeURIComponent(org)}`;
};

export class TrackError extends Error {
  status: number;
  data: any;
  constructor(status: number, message: string, data: any) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function handle<T>(res: Response): Promise<T> {
  let data: any = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) throw new TrackError(res.status, data?.error || `Request failed (${res.status})`, data);
  return data as T;
}

export const tget = <T = any>(path: string) => apiFetch(`${API_BASE_URL}/track${withOrg(path)}`).then((r) => handle<T>(r));

export const tsend = <T = any>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) =>
  apiFetch(`${API_BASE_URL}/track${withOrg(path)}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).then((r) => handle<T>(r));

/** Downloads a report with the signed-in session and saves it under the server's file name. */
export async function tdownload(path: string): Promise<void> {
  const res = await apiFetch(`${API_BASE_URL}/track${withOrg(path)}`);
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try { msg = (await res.json()).error || msg; } catch { /* not json */ }
    throw new TrackError(res.status, msg, null);
  }
  const blob = await res.blob();
  const cd = res.headers.get('content-disposition') || '';
  const name = /filename="([^"]+)"/.exec(cd)?.[1] || 'report';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ---------------------------------------------------------------------------
// Types (mirror backend/src/track/engine.ts)
// ---------------------------------------------------------------------------

export type Role = 'head' | 'viewer' | 'trainer' | 'student' | 'super';
export type Band = 'ready' | 'on_track' | 'at_risk' | 'not_started';
export type PartKey = 'weekly' | 'daily' | 'attendance' | 'attentiveness' | 'consistency';

export interface TrackMe {
  role: Role;
  home: string;
  member: { id: string | null; name: string; email: string };
  org?: { id: string; slug: string; name: string; short_name: string; logo_url: string; theme_color: string; labels: Record<string, string>; type: string };
  programme?: { id: string; name: string; starts_on: string; ends_on: string; weights: Record<PartKey, number>; thresholds: Record<string, number> } | null;
  batches?: { id: string; name: string }[];
  read_only?: boolean;
  orgs?: { id: string; slug: string; name: string; members: number; status: string; type?: string }[];
}

export interface Reason { code: string; label: string }

export interface StudentRow {
  id: string;
  name: string;
  roll_no: string;
  branch: string;
  section: string;
  email: string;
  phone?: string;
  has_parent_phone?: boolean;
  batch_id: string | null;
  batch_name: string;
  trainer_name: string;
  sessions: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  attendance_pct: number | null;
  attendance_14d: number | null;
  daily_avg: number | null;
  weekly_avg: number | null;
  tests_taken: number;
  last_test: { title: string; pct: number; date: string; attempted: boolean } | null;
  readiness: number | null;
  band: Band;
  change_7d: number | null;
  parts: Record<PartKey, { value: number | null; weight: number }>;
  last_call_at: string | null;
  calls: number;
  follow_up_on: string | null;
  behind: Reason[];
}

export interface TrainerCard {
  id: string;
  name: string;
  email: string;
  phone: string;
  batches: { id: string; name: string }[];
  students: number;
  avg_readiness: number | null;
  change_7d: number | null;
  attendance_7d: number | null;
  sessions_7d: number;
  last_session: string | null;
  unmarked_sessions: number;
  tests_overdue: number;
  at_risk: number;
  at_risk_not_called: number;
  calls_7d: number;
  follow_ups_overdue: number;
  pending_call_notes: number;
  behind: string[];
}

export interface Series { id: string; name: string; values: (number | null)[] }

export interface Overview {
  today: string;
  kpis: { students: number; avg_readiness: number | null; change_7d: number | null; attendance_7d: number | null; tests_7d: number; behind: number; calls_7d: number; trainers_behind: number; ready: number; at_risk: number };
  batches: { id: string; name: string; trainer_id: string | null; trainer_name: string; students: number; avg_readiness: number | null; change_7d: number | null; attendance_7d: number | null; bands: Record<Band, number>; behind: number }[];
  readiness_trend: { dates: string[]; series: Series[]; overall: (number | null)[] };
  attendance_trend: { dates: string[]; series: Series[]; overall: (number | null)[] };
  tests: { id: string; title: string; kind: string; date: string; max_marks: number; avg_pct: number | null; by_batch: Record<string, number | null>; taken: number; pass_rate: number | null }[];
  distribution: { label: string; count: number }[];
  heatmap: { dates: string[]; rows: { id: string; name: string; cells: (number | null)[] }[] };
  behind: StudentRow[];
  trainers: TrainerCard[];
  students: StudentRow[];
}

export const BAND_LABEL: Record<Band, string> = { ready: 'Ready', on_track: 'On track', at_risk: 'At risk', not_started: 'Not started' };
export const PART_LABEL: Record<PartKey, string> = {
  weekly: 'Weekly, mock and company tests',
  daily: 'Daily tests',
  attendance: 'Attendance',
  attentiveness: 'Attentiveness',
  consistency: 'Consistency (last 14 days)',
};
export const PART_KEYS: PartKey[] = ['weekly', 'daily', 'attendance', 'attentiveness', 'consistency'];

export const fmtDate = (d: string | null | undefined, withYear = false) =>
  d ? new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' }) : '—';
export const fmtDateTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '—';
export const istToday = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
export const ago = (iso: string | null | undefined) => {
  if (!iso) return 'Never';
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
};

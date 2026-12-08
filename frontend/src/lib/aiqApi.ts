import { API_BASE_URL, apiFetch } from './api';

/** AIQ India 2027 — client for backend/src/routes/aiq.routes.ts (AIQ_INDIA_2026_PLAN.md). */

export type Track = 'junior' | 'senior' | 'college';
export type Phase = 'before' | 'registration' | 'test_live' | 'scoring' | 'results';

export const AIQ_DATES = {
  registration_opens: '2026-11-26T00:00:00+05:30',
  test_opens: '2027-01-01T11:00:00+05:30',
  last_start: '2027-01-01T13:35:00+05:30',
  test_closes: '2027-01-01T14:00:00+05:30',
} as const;

export interface AiqInfo {
  id: string;
  name: string;
  phase: Phase;
  server_now: string;
  registration_open: boolean;
  test_start_open: boolean;
  results_published: boolean;
  registrations: number | null;
  dates: Record<string, string>;
  test: { questions: number; minutes: number; max_score: number };
  tracks: { id: Track; label: string; grades: string[] }[];
  states: string[];
  /** Test-day message from the war room, if any. */
  banner?: { text: string; level: 'info' | 'warn' } | null;
  starts_paused?: boolean;
}

export interface Registration {
  user_id: string;
  name: string;
  email: string;
  phone: string;
  track: Track;
  grade: string;
  institution_code: string | null;
  institution_name: string;
  state: string;
  city: string;
  ref_code: string;
  consent_contact: boolean;
  show_name: boolean;
  created_at: string;
}

export interface AiqMe {
  registered: boolean;
  phase: Phase;
  registration?: Registration;
  referral?: { code: string; link: string; joined: number; tested: number };
  daily?: {
    streak: number;
    strict_streak?: number;
    frozen?: string[];
    answered: number;
    correct: number;
    calendar?: { day: string; state: 'right' | 'wrong' | 'missed' | 'frozen' | 'today' | 'upcoming' }[];
  };
  attempt?: {
    status: 'open' | 'submitted';
    dry_run: boolean;
    deadline_at: string;
    submitted_at: string | null;
    answered: number;
    result: { score: number; max_score: number; rank_national: number | null; percentile: number | null; badge: string | null; award: string | null } | null;
  } | null;
  badges?: string[];
  can_start?: boolean;
}

export interface ShownQuestion {
  id: string;
  topic: string;
  text: string;
  image_url: string | null;
  options: string[];
}

export interface AttemptView {
  status: 'open' | 'submitted';
  dry_run: boolean;
  started_at: string;
  deadline_at: string;
  server_now: string;
  tab_switches: number;
  /** Seconds per question: 60, or more with extra time. */
  per_question_seconds?: number;
  answers: (number | null)[];
  questions: ShownQuestion[];
}

export interface DailyView {
  available: boolean;
  day: string;
  question?: { id: string; text: string; image_url: string | null; options: string[] };
  answered?: { choice: number; correct: boolean; correct_index: number; explanation: string } | null;
  track?: Track;
  /** Shown once 20+ students answered. */
  stats?: { answered: number; percent_right: number } | null;
  /** Public link to this question, e.g. /aiq/q/2026-12-01?t=college */
  share_path?: string;
}

export interface ResultView {
  name: string;
  track: Track;
  institution: string;
  state: string;
  score: number;
  max_score: number;
  /** AIQ Scale band id (lib/aiqScale.ts). Older servers may leave it out. */
  band?: string;
  correct: number;
  total: number;
  time_ms: number;
  rank_national: number | null;
  rank_state: number | null;
  rank_institution: number | null;
  percentile: number | null;
  badge: string | null;
  award: string | null;
  topics: Record<string, { correct: number; total: number }>;
  review: (ShownQuestion & { choice: number | null; correct: boolean; correct_index: number; explanation: string })[];
  /** Phase 4: your track across India (null until results are computed with stats). */
  national?: { students: number; avg_score: number; topics: Record<string, number>; state_students: number } | null;
  /** "You did better than X% of students in your state". */
  state_beat?: number | null;
  result_public?: boolean;
  public_path?: string;
}

export class AiqApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(`${API_BASE_URL}/aiq${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new AiqApiError(res.status, body?.error || `Something went wrong (${res.status}).`, body?.code);
  return body as T;
}

const send = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export const aiqInfo = () => call<AiqInfo>('');
export const aiqInstitution = (code: string) => call<{ code: string; name: string; city: string; state: string; kind: string }>(`/institution/${encodeURIComponent(code)}`);
export const aiqInstitutionBoard = () => call<{ rows: { name: string; city: string; registrations: number }[] }>('/board/institutions');
export const aiqStateBoard = () => call<{ rows: { state: string; registrations: number }[] }>('/board/states');
export const aiqBoard = (track: Track, scope = 'national', filter = '') =>
  call<{ rows: { rank: number; name: string; institution: string; state: string; score: number; award: string | null }[] }>(
    `/board?track=${track}&scope=${scope}&filter=${encodeURIComponent(filter)}`
  );
export const aiqMe = () => call<AiqMe>('/me');
export const aiqUpdateMe = (patch: { show_name?: boolean; consent_contact?: boolean; result_public?: boolean }) => call<{ registration: Registration }>('/me', send('PATCH', patch));
export const aiqRegister = (body: Record<string, unknown>) => call<{ registration: Registration }>('/register', send('POST', body));
export const aiqDaily = () => call<DailyView>('/daily');
export const aiqAnswerDaily = (choice: number) => call<DailyView>('/daily', send('POST', { choice }));
export const aiqPractice = () => call<{ items: (ShownQuestion & { order: number[] })[] }>('/practice');
export const aiqScorePractice = (items: { id: string; order: number[]; choice: number | null }[]) =>
  call<{ correct: number; total: number; results: { id: string; choice: number | null; correct: boolean; correct_index: number; explanation: string }[] }>(
    '/practice',
    send('POST', { items })
  );
export const aiqStart = () => call<AttemptView>('/attempt/start', send('POST', {}));
export const aiqAttempt = () => call<AttemptView>('/attempt');
export const aiqAnswer = (index: number, choice: number | null) => call<{ saved: boolean }>('/attempt/answer', send('PUT', { index, choice }));
export const aiqTab = () => call<{ tab_switches: number; warning: boolean }>('/attempt/tab', send('POST', {}));
/** Sends the full answer list too, so an answer whose save is still in flight is not lost. */
export const aiqSubmit = (answers?: (number | null)[]) => call<{ status: string; answered: number }>('/attempt/submit', send('POST', answers ? { answers } : {}));
export const aiqResult = () => call<ResultView>('/result');

// --- small shared helpers --------------------------------------------------

export const BADGE_LABEL: Record<string, string> = {
  champion: 'AIQ Champion',
  finalist: 'AIQ Finalist',
  elite: 'AIQ Elite · Top 1%',
  star: 'AIQ Star · Top 10%',
  certified: 'AIQ Certified',
  early_bird: 'Early Bird',
  practice_streak: '7-Day Streak',
  squad_leader: 'Squad Leader',
  warmup_topper: 'Warm-up Topper',
  ambassador: 'Campus Ambassador',
};

/** Topic ids to their AIQ challenge names (see AIQ_CHALLENGES in components/aiq/aiqContent.ts). */
export const TOPIC_LABEL: Record<string, string> = {
  basics: 'AI Genius',
  daily_life: 'AI Around You',
  prompting: 'Prompt Master',
  ethics: 'AI Ethics Guardian',
  news: 'AI News Navigator',
};

/** Remaining time split for a countdown. */
export function timeLeft(targetIso: string, now: number) {
  const ms = Math.max(0, new Date(targetIso).getTime() - now);
  const s = Math.floor(ms / 1000);
  return { ms, days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}

// --- certificate (phase D) --------------------------------------------------

export interface AiqCertificateSummary { serial: string; kind: string; title: string; issued_at: string; verify_url: string }

export const aiqCertificate = () => call<AiqCertificateSummary>('/certificate', send('POST', {}));

/** Downloads the signed PDF (needs the auth header, so it goes through fetch, not a plain link). */
export async function aiqDownloadCertificate(serial: string): Promise<void> {
  const res = await apiFetch(`${API_BASE_URL}/aiq/certificate.pdf`);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new AiqApiError(res.status, body?.error || `Could not download the certificate (${res.status}).`, body?.code);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = `AIQ-India-2027-${serial}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// --- Partner kit (teachers and TPOs, AIQ_NEXT_LEVEL_PLAN.md §1.6) -------------

export interface PartnerInstitution {
  code: string;
  name: string;
  kind: string;
  city: string;
  state: string;
  link: string;
  stats: {
    total: number;
    by_track: Record<Track, number>;
    by_grade: { track: Track; grade: string; registrations: number }[];
    tested: number;
    rank: number | null;
    institutions: number;
  };
}

export const aiqPartner = (code = '') =>
  call<{ institutions: PartnerInstitution[]; email_verified: boolean; is_admin: boolean }>(`/partner${code ? `?code=${encodeURIComponent(code)}` : ''}`);

/** A partner file (poster PDF or QR PNG) as a blob, sent with the sign-in token. */
export async function aiqPartnerFile(code: string, file: 'poster.pdf' | 'qr.png'): Promise<Blob> {
  const res = await apiFetch(`${API_BASE_URL}/aiq/partner/${encodeURIComponent(code)}/${file}`);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new AiqApiError(res.status, body?.error || `Could not download (${res.status}).`, body?.code);
  }
  return res.blob();
}

export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// --- Phase 2 (AIQ_NEXT_LEVEL_PLAN.md) ------------------------------------------

export interface PublicDaily {
  day: string;
  track: Track;
  question: { text: string; image_url: string | null; options: string[] };
  stats: { answered: number; percent_right: number } | null;
}
export const aiqPublicDaily = (day: string, track: string) => call<PublicDaily>(`/daily/public/${encodeURIComponent(day)}?t=${encodeURIComponent(track)}`);
export const aiqCheckPublicDaily = (day: string, track: string, choice: number) =>
  call<{ correct: boolean; correct_index: number; explanation: string }>(`/daily/public/${encodeURIComponent(day)}/check`, send('POST', { t: track, choice }));

export interface WarmupRoundView {
  id: string;
  label: string;
  opens: string;
  closes: string;
  status: 'upcoming' | 'live' | 'closed';
  mine: { status: 'open' | 'submitted'; dry_run: boolean; correct: number | null; total: number; rank: { rank: number; of: number } | null } | null;
}
export interface WarmupOverview { track: Track; questions: number; minutes: number; rounds: WarmupRoundView[]; can_dry_run: boolean }
export interface WarmupView {
  round: string;
  label: string;
  status: 'open' | 'submitted';
  dry_run: boolean;
  started_at: string;
  deadline_at: string;
  server_now: string;
  answers: (number | null)[];
  total: number;
  questions: ShownQuestion[];
  result: { correct: number | null; score: number | null; max_score: number; time_ms: number | null; rank: { rank: number; of: number } | null } | null;
  review: (ShownQuestion & { choice: number | null; correct_index: number; explanation: string })[] | null;
}
export interface WarmupBoard { round: string; label: string; status: string; track: Track; rows: { rank: number; name: string; institution: string; correct: number; time_ms: number }[] }

export const aiqWarmups = () => call<WarmupOverview>('/warmup');
export const aiqWarmupStart = () => call<WarmupView>('/warmup/start', send('POST', {}));
export const aiqWarmup = (round: string) => call<WarmupView>(`/warmup/${encodeURIComponent(round)}`);
export const aiqWarmupAnswer = (round: string, index: number, choice: number | null) => call<{ saved: boolean }>('/warmup/answer', send('PUT', { round, index, choice }));
export const aiqWarmupSubmit = (round: string, answers?: (number | null)[]) => call<WarmupView>('/warmup/submit', send('POST', { round, answers }));
export const aiqWarmupBoard = (round: string, track: string) => call<WarmupBoard>(`/warmup/${encodeURIComponent(round)}/board?track=${encodeURIComponent(track)}`);

export interface AmbassadorStatus {
  friends: number;
  needed: number;
  can_apply: boolean;
  application: { status: 'pending' | 'approved' | 'rejected'; applied_at: string; decided_at: string | null } | null;
}
export const aiqAmbassador = () => call<AmbassadorStatus>('/ambassador');
export const aiqAmbassadorApply = (note: string) => call<AmbassadorStatus>('/ambassador/apply', send('POST', { note }));
export const aiqAmbassadorBoard = () => call<{ rows: { rank: number; name: string; institution: string; city: string; friends: number }[] }>('/board/ambassadors');

export const aiqUnsubscribe = (u: string, t: string, resubscribe = false) =>
  call<{ ok: boolean; opted_out: boolean }>('/unsubscribe', send('POST', { u, t, resubscribe }));

// --- Phase 3 (AIQ_NEXT_LEVEL_PLAN.md) ------------------------------------------

/** Lobby ping: returns how many students are on the lobby right now. */
export const aiqPresence = () => call<{ here: number }>('/presence', send('POST', {}));
export const AIQ_HELP_CATEGORIES: [string, string][] = [
  ['disconnected', 'My internet dropped during the test'],
  ['closed_early', 'My test closed early'],
  ['cant_start', 'I cannot start the test'],
  ['wrong_details', 'My name or details are wrong'],
  ['other', 'Something else'],
];
export const aiqHelp = (category: string, message: string) => call<{ ok: boolean }>('/help', send('POST', { category, message }));

// --- Phase 4 (AIQ_NEXT_LEVEL_PLAN.md) ------------------------------------------

export interface PublicResult {
  name: string;
  track: Track;
  institution: string;
  state: string;
  score: number;
  max_score: number;
  band: string;
  rank_national: number | null;
  rank_state: number | null;
  top_percent: number | null;
  badge: string | null;
  award: string | null;
  verify_url: string | null;
}
export const aiqPublicResult = (code: string) => call<PublicResult>(`/r/${encodeURIComponent(code)}`);

export interface HallOfFame {
  tracks: {
    track: Track;
    label: string;
    awards: { award: string; name: string; institution: string; state: string; score: number }[];
    top10: { rank: number; name: string; institution: string; state: string; score: number }[];
    state_toppers: { state: string; name: string; institution: string; score: number }[];
  }[];
  campuses: { name: string; city: string; tested: number; avg_aiq: number }[];
  campus_min_tested: number;
}
export const aiqHallOfFame = () => call<HallOfFame>('/hall-of-fame');

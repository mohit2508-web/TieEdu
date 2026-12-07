import { API_BASE_URL, apiFetch } from '@/lib/api';

/** Student side of a Fellowship programme (backend routes/fellowship.routes.ts). */

export type FellowError = Error & { status?: number };

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await apiFetch(`${API_BASE_URL}/fellowship${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  if (!res.ok) {
    const err = new Error(json?.error || `Request failed (${res.status})`) as FellowError;
    err.status = res.status;
    throw err;
  }
  return json as T;
}

export interface PublicProgramme {
  programme: {
    slug: string;
    college_name: string;
    cohort_label: string;
    stage: string;
    registration_open: boolean;
    test_date: string | null;
    lab_start: string | null;
    lab_end: string | null;
    intro: string;
    fee_inr: number;
    branches: string[];
  };
  consent: { version: string; points: string[] };
  test: { minutes: number; booking_cutoff_hours: number };
}

export interface MyStatus {
  enrolment: { roll_no: string; name: string; branch: string | null; status: string; registered_at: string | null } | null;
  request: { status: 'pending' | 'approved' | 'rejected'; note: string | null; roll_no: string } | null;
  booking: { booking_id: string; slot_id: string; starts_at: string; room: string } | null;
}

export interface OpenSlot {
  slot_id: string;
  starts_at: string;
  room: string;
  seats_left: number;
  bookable: boolean;
}

export const fellowProgramme = (slug: string) => req<PublicProgramme>('GET', `/c/${encodeURIComponent(slug)}`);
export const fellowMe = (slug: string) => req<MyStatus>('GET', `/c/${encodeURIComponent(slug)}/me`);
export const fellowRegister = (slug: string, body: { roll_no: string; consent: boolean; name: string; branch?: string }) =>
  req<{ status: 'registered' | 'pending'; message: string }>('POST', `/c/${encodeURIComponent(slug)}/register`, body);
export const fellowSlots = (slug: string) => req<{ slots: OpenSlot[] }>('GET', `/c/${encodeURIComponent(slug)}/slots`);
export const fellowBook = (slug: string, slotId: string) => req<MyStatus>('POST', `/c/${encodeURIComponent(slug)}/book`, { slot_id: slotId });
export const fellowCancel = (slug: string) => req<MyStatus>('POST', `/c/${encodeURIComponent(slug)}/cancel`);

// ---------------------------------------------------------------------------
// Entry test (phase 2b)
// ---------------------------------------------------------------------------

/** `exam_portal`: E8d-2, the test runs on TiEEdu Exam (start there with a one-time link). */
export type TestState = { exam_portal?: boolean } & (
  | { state: 'not_registered' | 'no_slot' | 'in_progress' }
  | { state: 'finished'; resit_required: boolean; released: boolean }
  | { state: 'ready' | 'waiting' | 'missed'; slot: { starts_at: string; room: string; started: boolean }; has_blueprint: boolean }
);

export interface TestItem {
  n: number;
  item_id: string;
  kind: 'mcq_single' | 'mcq_multi' | 'numeric' | 'coding';
  stem: string;
  options: Array<{ id: string; text: string }>;
  coding: { languages: string[]; starter: Record<string, string>; samples: Array<{ input: string; output: string }> } | null;
  saved: { answer: any; code: { lang: string; code: string } | null } | null;
}

export interface AttemptView {
  status: 'in_progress' | 'submitted' | 'auto_submitted';
  resit_required?: boolean;
  strikes?: number;
  section?: { index: number; count: number; code: string; minutes: number };
  sections?: Array<{ code: string; minutes: number; items: number }>;
  seconds_left?: number;
  passage?: { title: string; body: string } | null;
  items?: TestItem[];
}

export interface ScoreCard {
  released: boolean;
  released_at?: string;
  track?: 'standard' | 'development' | 'fde' | null;
  basis?: 'test' | 'absent' | 'resit_pending' | null;
  reasons?: string[];
  track_score?: number | null;
  sections?: Record<string, { score: number; max: number; pct: number; weight: number }> | null;
  domains?: Record<string, { pct: number }> | null;
  rule?: { version: string; fde: Record<string, number>; development: Record<string, number> };
}

const s = (slug: string) => `/c/${encodeURIComponent(slug)}`;
export const testState = (slug: string) => req<TestState>('GET', `${s(slug)}/test`);
export const testLaunchExam = (slug: string) => req<{ launch_url: string }>('POST', `${s(slug)}/test/launch`);
export const testStart = (slug: string) => req<{ attempt_id: string; resumed: boolean }>('POST', `${s(slug)}/test/start`);
export const testAttempt = (slug: string) => req<AttemptView>('GET', `${s(slug)}/test/attempt`);
export const testSave = (slug: string, itemId: string, body: { answer?: unknown; code?: { lang: string; code: string } }) =>
  req<{ saved_at: string; seconds_left: number }>('PUT', `${s(slug)}/test/answer/${encodeURIComponent(itemId)}`, body);
export const testRun = (slug: string, itemId: string, lang: string, code: string) =>
  req<{ verdict: string; passed: number; total: number; tests: Array<{ index: number; passed: boolean; status: string; input?: string; expected?: string; actual?: string; stderr?: string }>; compile_error: string | null }>(
    'POST',
    `${s(slug)}/test/run/${encodeURIComponent(itemId)}`,
    { lang, code }
  );
export const testStrike = (slug: string, reason: string) => req<{ strikes: number; status: string }>('POST', `${s(slug)}/test/strike`, { reason });
export const testNextSection = (slug: string) => req<{ finished: boolean }>('POST', `${s(slug)}/test/next-section`);
export const testSubmit = (slug: string) => req<{ status: string }>('POST', `${s(slug)}/test/submit`);
export const myScoreCard = (slug: string) => req<ScoreCard>('GET', `${s(slug)}/result`);

// ---------------------------------------------------------------------------
// Daily lab (phase 3)
// ---------------------------------------------------------------------------

export interface MyLab {
  stage: string;
  lab: { start: string | null; end: string | null };
  track: 'standard' | 'development' | 'fde' | null;
  pod: { name: string; mentor_email: string | null; ta_email: string | null; track: string } | null;
  today: { in_at: string | null; out_at: string | null; logged: boolean } | null;
  today_log: string;
  attendance_pct: number | null;
  hours: number;
  bar: { hours: number; hours_needed: number; hours_left: number; attendance_pct: number; attendance_needed: number; on_track: boolean; hours_reachable: boolean } | null;
  milestones?: { released: number; average: number | null; needed: number };
  absences: Array<{ absence_id: string; from: string; to: string; kind: string; status: string; note: string | null }>;
  moves: Array<{ from: string; to: string; reason: string; at: string }>;
}

export const myLab = (slug: string) => req<MyLab>('GET', `${s(slug)}/lab`);
export const scanCheckin = (slug: string, token: string) => req<{ kind: 'in' | 'out'; already: boolean; at: string; needs_log?: boolean }>('POST', `${s(slug)}/checkin`, { token });
export const writeLog = (slug: string, text: string) => req<{ ok: true }>('POST', `${s(slug)}/log`, { text });
export const requestAbsence = (slug: string, body: { from: string; to: string; kind: string; detail: string; evidence?: string }) => req<{ absence_id: string }>('POST', `${s(slug)}/absences`, body);

// ---------------------------------------------------------------------------
// Milestones (phase 4)
// ---------------------------------------------------------------------------

export interface MyMilestone {
  number: number;
  title: string;
  brief: string;
  opens_at: string;
  due_at: string;
  open: boolean;
  submission: { repo: string; head_sha: string; submitted_at: string; late: boolean; files: number; languages: string[] } | null;
  viva_required: boolean;
  result: { score: number | null; integrity: boolean; feedback: string; viva: number | null; appeal: { status: string; outcome: string | null; note: string | null } | null; appeal_open: boolean } | null;
  cases: Array<{ case_id: string; kind: string; evidence: any; my_response: string | null; status: string; note: string | null }>;
}

export const myMilestones = (slug: string) => req<{ track: string; milestones: MyMilestone[] }>('GET', `${s(slug)}/milestones`);
export const submitMilestone = (slug: string, n: number, repo: string) =>
  req<{ repo: string; head_sha: string; files: number; languages: string[]; late: boolean; commits: number }>('POST', `${s(slug)}/milestones/${n}/submit`, { repo });
export const appealMilestone = (slug: string, n: number, reason: string) => req<{ ok: true }>('POST', `${s(slug)}/milestones/${n}/appeal`, { reason });
export const respondCase = (slug: string, caseId: string, text: string) => req<{ ok: true }>('POST', `${s(slug)}/integrity/${encodeURIComponent(caseId)}/respond`, { text });

// ---------------------------------------------------------------------------
// Agent lab (phase 5)
// ---------------------------------------------------------------------------

export interface AgentRunView {
  run_id: string;
  mode: 'practice' | 'graded' | 'regression';
  status: 'queued' | 'running' | 'done' | 'error';
  created_at: string;
  finished_at: string | null;
  error: string | null;
  dims: Record<string, number | null> | null;
  total: number | null;
  provisional: number | null;
  pass: boolean | null;
  critical: string[];
  failed_categories: Record<string, number>;
  p95_ms: number | null;
  usd_per_100: number | null;
  readiness: number | null;
}

export interface MyAgentsView {
  track: string;
  briefs: Array<{
    key: string;
    title: string;
    summary: string;
    sandbox_ready: boolean;
    tools: Array<{ name: string; write: boolean }>;
    testset_ready: boolean;
    agent: { endpoint: string; has_secret: boolean; updated_at: string } | null;
    runs: AgentRunView[];
  }>;
  gateway: { key_prefix: string | null; spent_usd: number; budget_usd: number; models: string[] };
}

export interface AgentRunDetail {
  run: AgentRunView;
  cases: Array<{ case_id: string; category: string; message: string; as_user: string | null; passed: boolean; reasons: string[]; critical: string | null; answer: string; calls: Array<{ tool: string; args: any; write: boolean; denied: boolean }>; ms: number; error: string | null }>;
}

export const myAgentsView = (slug: string) => req<MyAgentsView>('GET', `${s(slug)}/agents`);
export const registerAgentEndpoint = (slug: string, brief: string, endpoint: string, secret: string) => req<{ ok: true }>('PUT', `${s(slug)}/agents/${brief}`, { endpoint, secret });
export const startAgentRun = (slug: string, brief: string, mode: 'practice' | 'graded') => req<{ run_id: string }>('POST', `${s(slug)}/agents/${brief}/run`, { mode });
export const agentRunDetail = (slug: string, runId: string) => req<AgentRunDetail>('GET', `${s(slug)}/agent-runs/${encodeURIComponent(runId)}`);
export const newGatewayKey = (slug: string) => req<{ key: string; note: string }>('POST', `${s(slug)}/gateway-key`);

// ---------------------------------------------------------------------------
// Certification and demand (phase 6)
// ---------------------------------------------------------------------------

export interface BarCondition { n: number; key: string; label: string; state: 'met' | 'not_met' | 'pending'; detail: string }
export interface MyCertification {
  lab_over: boolean;
  track: string | null;
  conditions: BarCondition[];
  eligible: boolean;
  grade: 'distinction' | 'merit' | 'pass' | null;
  agents: Array<{ key: string; title: string; score: number | null; passed: boolean; source: string | null }>;
  certificate: {
    serial: string;
    status: 'active' | 'revoked';
    grade: string;
    track: string;
    issued_at: string;
    layer_valid_until: string;
    layer_state: 'valid' | 'renewal_due' | 'expired' | null;
    deploy_check: 'not_due' | 'passed' | 'due' | 'missed' | null;
    revoke_reason: string | null;
    demand_opt_in: boolean;
    verification_url: string;
    download_path: string;
  } | null;
  extension: { status: string; due_at: string } | null;
}
export interface MyDemand {
  certified: boolean;
  opted_in: boolean;
  fellow_ref: string | null;
  demo_days: Array<{ demo_id: string; title: string; starts_at: string; venue: string; my_slot: { slot_id: string; slot_at: string; project_title: string } | null; free: Array<{ slot_id: string; slot_at: string }> }>;
  interviews: Array<{ interview_id: string; employer_name: string; role: string; proposed_at: string; status: string; note: string }>;
  outcomes: Array<{ outcome_id: string; kind: string; employer_name: string; ctc_label: string | null; gig_value_inr: number | null; occurred_on: string; status: string; reporter_kind: string }>;
  ctc_bands: Array<{ key: string; label: string }>;
}

export const myCertification = (slug: string) => req<MyCertification>('GET', `${s(slug)}/certification`);
export const setDemandOptIn = (slug: string, on: boolean) => req<{ demand_opt_in: boolean }>('POST', `${s(slug)}/certification/opt-in`, { on });
export const myDemand = (slug: string) => req<MyDemand>('GET', `${s(slug)}/demand`);
export const bookDemoSlot = (slug: string, slotId: string, project_title: string, project_url: string) => req<{ ok: true }>('POST', `${s(slug)}/demo-slots/${encodeURIComponent(slotId)}/book`, { project_title, project_url });
export const cancelDemoSlot = (slug: string, slotId: string) => req<{ ok: true }>('POST', `${s(slug)}/demo-slots/${encodeURIComponent(slotId)}/cancel`);
export const decideInterview = (slug: string, id: string, accept: boolean) => req<{ status: string }>('POST', `${s(slug)}/interviews/${encodeURIComponent(id)}`, { accept });
export const reportOutcome = (slug: string, body: { kind: string; employer_name: string; ctc_band?: string | null; gig_value_inr?: number | null; occurred_on: string }) => req<{ outcome_id: string }>('POST', `${s(slug)}/outcomes`, body);
export const confirmOutcome = (slug: string, id: string, confirm: boolean) => req<{ status: string }>('POST', `${s(slug)}/outcomes/${encodeURIComponent(id)}`, { confirm });

// ---------------------------------------------------------------------------
// Help requests (phase 8)
// ---------------------------------------------------------------------------

export interface MyTickets {
  tickets: Array<{ ticket_id: string; number: string; subject: string; category: string; status: string; created_at: string; events: Array<{ kind: string; body: string; from: string; at: string }> }>;
  categories: string[];
}
export const myTickets = (slug: string) => req<MyTickets>('GET', `${s(slug)}/tickets`);
export const createTicket = (slug: string, body: { category: string; subject: string; body: string }) => req<{ ticket_id: string; number: string }>('POST', `${s(slug)}/tickets`, body);
export const replyTicket = (slug: string, id: string, body: string) => req<{ ok: true }>('POST', `${s(slug)}/tickets/${encodeURIComponent(id)}/reply`, { body });

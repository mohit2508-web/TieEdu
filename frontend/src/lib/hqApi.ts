import { API_BASE_URL, apiFetch } from '@/lib/api';

/**
 * Fellowship HQ — API client (FELLOWSHIP_PORTAL_PLAN.md §3).
 *
 * `apiFetch` owns the 401 → refresh → retry loop; this file names endpoints
 * and turns error bodies into Errors that carry the HTTP status, so screens
 * can tell "no access" (403) from "database down" (503).
 */

export type HqError = Error & { status?: number; body?: any };

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await apiFetch(`${API_BASE_URL}/hq${path}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  if (!res.ok) {
    const err = new Error(json?.error || `Request failed (${res.status})`) as HqError;
    err.status = res.status;
    err.body = json;
    throw err;
  }
  return json as T;
}

export const hqGet = <T>(path: string) => request<T>('GET', path);
export const hqPost = <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {});
export const hqPatch = <T>(path: string, body: unknown) => request<T>('PATCH', path, body);
export const hqPut = <T>(path: string, body: unknown) => request<T>('PUT', path, body);

/** Download a file (PDF) from HQ with the signed-in session, then save it in the browser. */
export async function hqDownload(path: string, fallbackName = 'download.pdf'): Promise<void> {
  const res = await apiFetch(`${API_BASE_URL}/hq${path}`, { method: 'GET' });
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try {
      msg = (await res.json()).error || msg;
    } catch {
      /* not JSON */
    }
    throw new Error(msg);
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// ---------------------------------------------------------------------------
// Types (mirror backend/src/routes/hq.routes.ts)
// ---------------------------------------------------------------------------

export interface HqMe {
  user: { id: string; name: string; email: string };
  roles: Array<{ role: string; label: string }>;
  grants: Array<{ access_id: string; role: string; role_label: string; college_ids: string[] | null; track: string | null; expires_at: string | null }>;
  permissions: string[];
  college_scope: string[] | null;
  tracks: string[] | null;
}

export type TaskStatus = 'not_started' | 'in_progress' | 'blocked' | 'done';

export interface HqTask {
  task_id: string;
  title: string;
  detail: string;
  owner_id: string;
  owner_email: string;
  created_by: string;
  college_id: string | null;
  status: TaskStatus;
  blocked_reason: string | null;
  due_at: string | null;
  escalate_to: string | null;
  escalated_at: string | null;
  done_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface HqAlert {
  alert_id: string;
  kind: string;
  title: string;
  body: string;
  object_type: string | null;
  object_id: string | null;
  severity: 'info' | 'warning' | 'critical';
  read_at: string | null;
  created_at: string;
}

export type ApprovalState = 'pending' | 'approved' | 'rejected' | 'withdrawn' | 'expired';

export interface HqApproval {
  approval_id: string;
  kind: string;
  kind_label: string;
  object_type: string;
  object_id: string;
  college_id: string | null;
  summary: string;
  payload: any;
  maker_id: string;
  maker_email: string;
  maker_note: string | null;
  state: ApprovalState;
  checker_email: string | null;
  checker_note: string | null;
  created_at: string;
  decided_at: string | null;
  expires_at: string;
}

export interface HqHome {
  tasks: HqTask[];
  counts: { open: number; overdue: number; blocked: number; unread_alerts: number; approvals_waiting: number; my_pending_requests: number };
  alerts: HqAlert[];
  approvals_waiting: HqApproval[];
}

export interface HqGrantRow {
  access_id: string;
  user_id: string;
  email: string;
  name: string;
  role: string;
  role_label: string;
  college_ids: string[] | null;
  track: string | null;
  status: 'active' | 'disabled';
  expires_at: string | null;
}

export interface HqPeople {
  grants: HqGrantRow[];
  roles: Array<{ role: string; label: string }>;
  assignable: string[];
  colleges: Array<{ college_id: string; name: string }>;
}

export interface ClaimFinding {
  rule: string;
  severity: 'blocked' | 'warned';
  match: string;
  index: number;
  message: string;
}

export interface ClaimsResult {
  status: 'clear' | 'needs_approval' | 'blocked';
  blocked: ClaimFinding[];
  warnings: ClaimFinding[];
}

export interface HqAuditEntry {
  id: string;
  actor_email: string;
  action: string;
  object_type: string;
  object_id: string;
  college_id: string | null;
  before: any;
  after: any;
  reason: string | null;
  at: string;
}

export const hqMe = () => hqGet<HqMe>('/me');

// ---------------------------------------------------------------------------
// Phase 1: college programmes
// ---------------------------------------------------------------------------

export type ProgrammeStage = 'setup' | 'enrolment' | 'testing' | 'lab' | 'completed' | 'cancelled';

export interface Programme {
  programme_id: string;
  college_id: string;
  college_name: string;
  slug: string;
  cohort_label: string;
  stage: ProgrammeStage;
  advisor_email: string;
  test_date: string | null;
  lab_start: string | null;
  lab_end: string | null;
  branches: string[];
  intro: string;
  fee_inr: number;
  created_at: string;
}

export interface ProgrammeSummary extends Programme {
  counts: { listed: number; registered: number; booked: number; requests: number };
  steps_done: number;
  steps_total: number;
  steps_overdue: number;
}

export interface ProgrammeStep {
  task_id: string;
  key: string;
  title: string;
  help: string;
  system: boolean;
  status: TaskStatus;
  due_at: string | null;
  done_at: string | null;
  blocked_reason: string | null;
  evidence: { note?: string; link?: string | null; system?: boolean; by?: string } | null;
  owner_email: string;
}

export interface LabRoom {
  name: string;
  seats: number;
  working_machines: number;
}

export interface Slot {
  slot_id: string;
  starts_at: string;
  room: string;
  capacity: number;
  booked: number;
  status: 'open' | 'closed' | 'cancelled';
}

export interface Funnel {
  total: { listed: number; registered: number; booked: number; withdrawn: number };
  by_branch: Array<{ branch: string; listed: number; registered: number; booked: number; withdrawn: number }>;
}

export interface ProgrammeDetail {
  programme: Programme;
  steps: ProgrammeStep[];
  gates: {
    create_slots: { ok: boolean; missing: string[] };
    next_stage: { to: ProgrammeStage; ok: boolean; missing: string[] } | null;
  };
  lab_audit: {
    rooms: LabRoom[];
    bandwidth_mbps: number;
    power_backup: boolean;
    invigilators: number;
    notes: string;
    pass: boolean;
    usable_seats: number;
    reasons: string[];
    submitted_at: string;
  } | null;
  funnel: Funnel;
  pending_requests: number;
  slots: Slot[];
  registration_open: boolean;
}

export interface RollReport {
  columns: Record<string, boolean>;
  rows_ok: number;
  issues: Array<{ line: number; roll_no: string | null; problem: string }>;
  issue_count: number;
  create: number;
  update: number;
  unchanged: number;
  missing: number;
  missing_sample: string[];
  conflicts: Array<{ roll_no: string; problem: string }>;
  update_sample: Array<{ roll_no: string; changes: Record<string, { from: unknown; to: unknown }> }>;
  create_sample: Array<{ roll_no: string; name: string; email: string | null; branch: string | null }>;
}

export interface EnrolmentRow {
  enrol_id: string;
  roll_no: string;
  name: string;
  email: string | null;
  branch: string | null;
  batch: string | null;
  placed: boolean | null;
  status: 'listed' | 'registered' | 'withdrawn';
  registered_at: string | null;
  slot: { starts_at: string; room: string } | null;
}

export interface EnrolRequest {
  request_id: string;
  email: string;
  roll_no: string;
  name: string;
  branch: string | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  decided_note: string | null;
  created_at: string;
}

export const STAGE_LABEL: Record<ProgrammeStage, string> = {
  setup: 'Setting up',
  enrolment: 'Enrolment open',
  testing: 'Testing',
  lab: 'Lab running',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

// ---------------------------------------------------------------------------
// Phase 2a: question bank
// ---------------------------------------------------------------------------

export type SectionCode = 'A' | 'B1' | 'B2' | 'C';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type ItemKind = 'mcq_single' | 'mcq_multi' | 'numeric' | 'coding';
export type ItemStatus = 'draft' | 'in_review' | 'language_check' | 'returned' | 'approved' | 'live' | 'retired';

export interface CodingSpec {
  languages: string[];
  starter: Record<string, string>;
  reference: { lang: string; code: string };
  tests: Array<{ input: string; output: string; sample: boolean }>;
}

export interface BankItem {
  item_id: string;
  code: string;
  section: SectionCode;
  domain: string;
  difficulty: Difficulty;
  kind: ItemKind;
  stem: string;
  options: Array<{ id: string; text: string }>;
  answer: string[] | { value: number; tolerance: number } | null;
  coding: CodingSpec | null;
  explanation: string;
  passage_id: string | null;
  source_type: 'original' | 'faculty' | 'adapted' | 'industry';
  source_note: string;
  status: ItemStatus;
  version: number;
  author_email: string;
  checks: { errors?: string[]; warnings?: string[]; duplicates?: Array<{ code: string; score: number }>; code_run?: any; duplicates_acknowledged?: string | null };
  p_value: number | null;
  retired_reason: string | null;
  updated_at: string;
  key_visible: boolean;
}

export interface BankMeta {
  sections: Record<SectionCode, { title: string; kinds: ItemKind[]; domains: string[] }>;
  domains: Record<string, string>;
  default_blueprint: BlueprintSpec;
  default_totals: { items: number; minutes: number };
}

export interface BlueprintSpec {
  sections: Array<{ code: SectionCode; minutes: number; weight: number; slots: Array<{ domain: string; difficulty: Difficulty; count: number }> }>;
}

export interface Blueprint {
  blueprint_id: string;
  name: string;
  purpose: 'pilot' | 'live';
  spec: BlueprintSpec;
  status: 'draft' | 'pending' | 'published' | 'retired';
  approval_id: string | null;
  published_at: string | null;
  updated_at: string;
}

export interface Passage {
  passage_id: string;
  title: string;
  body: string;
  status: 'draft' | 'approved' | 'retired';
  author_email: string;
  items: number;
}

export const ITEM_STATUS_LABEL: Record<ItemStatus, string> = {
  draft: 'Draft',
  in_review: 'Blind solve',
  language_check: 'Language check',
  returned: 'Returned',
  approved: 'Approved (awaits pilot)',
  live: 'Live',
  retired: 'Retired',
};

import { API_BASE_URL, apiFetch } from '@/lib/api';
import { getStoredCollegeId } from '@/lib/placementApi';

/**
 * Placement Cloud API client (backend routes/placementCloud.routes.ts).
 * Every call carries x-college-id when the UI has one; the server still pins
 * single-college accounts to their own grant. Errors carry `status` and the
 * server's `code` (e.g. placement_2fa_required) so screens can react.
 */

export type PcError = Error & { status?: number; code?: string };

const headers = (json = false): Record<string, string> => {
  const h: Record<string, string> = {};
  const id = getStoredCollegeId();
  if (id) h['x-college-id'] = id;
  if (json) h['Content-Type'] = 'application/json';
  return h;
};

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await apiFetch(`${API_BASE_URL}/placement${path}`, {
    method: init.method || 'GET',
    headers: headers(init.body !== undefined),
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    credentials: 'include',
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`) as PcError;
    err.status = res.status;
    err.code = data?.code;
    if (err.code === 'placement_2fa_required' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pc:2fa-required'));
    }
    throw err;
  }
  return data as T;
}

// ---------- students ----------

export interface StudentRow {
  roll_no: string;
  name: string;
  branch: string | null;
  course: string | null;
  admission_year: string | null;
  gender: string | null;
  cgpa: number | null;
  backlogs: number;
  year_of_study: string | null;
  eligible: string | null;
  offers: number;
  best_ctc: number | null;
  opted_out: string | null;
  strong_skills: number;
  skill_level: number | null;
}

export interface StudentList {
  season_id: string | null;
  scope: 'all' | 'branches' | 'mentees' | 'none';
  total: number;
  limit: number;
  offset: number;
  students: StudentRow[];
  facets: { branches: { branch: string; n: number }[] };
}

export type StudentListParams = Partial<{
  q: string;
  branch: string;
  batch: string;
  cgpa_min: string;
  max_backlogs: string;
  placed: 'yes' | 'no';
  opted_out: 'yes' | 'no';
  skill: string;
  min_level: string;
  sort: 'name' | 'roll' | 'cgpa' | 'backlogs' | 'offers' | 'skill';
  dir: 'asc' | 'desc';
  limit: number;
  offset: number;
}>;

export const listStudents = (p: StudentListParams) => {
  const qs = new URLSearchParams();
  Object.entries(p).forEach(([k, v]) => v !== undefined && v !== '' && qs.set(k, String(v)));
  return call<StudentList>(`/students?${qs.toString()}`);
};

export interface Student360 {
  student: {
    roll_no: string;
    name: string;
    gender: string | null;
    course: string | null;
    branch: string | null;
    program: string | null;
    cluster: string | null;
    admission_year: string | null;
    state: string | null;
    district: string | null;
  };
  contact: Record<'email' | 'email_personal' | 'mobile' | 'father_mobile', string | null>;
  can_reveal: boolean;
  summary: {
    cgpa: number | null;
    backlogs: number;
    offers: number;
    best_ctc: number | null;
    eligible: string | null;
    opted_out: string | null;
    profile_views_30d: number;
  };
  academics: {
    class10_pct: number | null;
    class12_pct: number | null;
    terms: { term_no: number; sgpa: number | null; cgpa: number | null; backlogs_live: number; backlogs_cleared: number; credits: number | null }[];
  };
  seasons: any[];
  offers: { offer_id: string; season_id: string; company: string; ctc_lpa: number | null; offer_type: string; offer_date: string | null; accepted: string | null; source: string }[];
  programmes: { programme_id: string; name: string; joined_on: string | null; left_on: string | null }[];
  extra: { mentor_user_id: string | null; preferences: Record<string, unknown>; links: Record<string, string>; projects: any[]; opt_out_reason: string | null };
  skills: {
    levels: SkillLevelRow[];
    evidence: { skill_id: string; skill_name: string; test_name: string; part: string | null; score_pct: number; source: 'exam' | 'practice'; held: boolean; taken_at: string }[];
  };
  timeline: { at: string; kind: string; title: string }[];
  companies?: StudentCompanyMatch[];
}

export interface SkillLevelRow {
  skill_id: string;
  name: string;
  domain: string | null;
  level: number;
  score: number;
  confidence: 'low' | 'medium' | 'high';
  evidence: number;
  proctored: number;
  last_at: string | null;
  capped: boolean;
}

export const getStudent = (roll: string) => call<Student360>(`/students/${encodeURIComponent(roll)}`);
export const revealContact = (roll: string, field: string) =>
  call<{ field: string; value: string | null }>(`/students/${encodeURIComponent(roll)}/reveal`, { method: 'POST', body: { field } });

// ---------- academics import ----------

export interface AcademicPreview {
  total: number;
  ready: number;
  errors: { row: number; roll_no: string | null; message: string }[];
  unknown_rolls: string[];
  unknown_count: number;
  terms: number[];
  sample: { roll_no: string; term_no: number; sgpa: number | null; cgpa: number | null; backlogs_live: number }[];
}

export const previewAcademics = (text: string) => call<AcademicPreview>('/academics/preview', { method: 'POST', body: { text } });
export const commitAcademics = (text: string, skipInvalid: boolean, note?: string) =>
  call<{ inserted: number; updated: number; skipped: number }>('/academics/commit', {
    method: 'POST',
    body: { text, skip_invalid: skipInvalid, note },
  });

// ---------- security ----------

export interface SecurityOverview {
  viewers: { user_id: string; name: string; role: string; profiles: number; reveals: number; exports: number; last_at: string }[];
  alarms: { user_id: string; name: string; role: string; changed_at: string; reason: string }[];
  thresholds: { alarm_per_hour: number; pause_per_hour: number };
  walls: { tenant_from_login: boolean; row_level_security: boolean; row_level_security_note: string | null; contact_encryption: boolean };
}
export const securityOverview = () => call<SecurityOverview>('/security/overview');

// ---------- two-step sign-in ----------

export interface TwofaStatus {
  required: boolean;
  verified: boolean;
  enrolled: boolean;
  recovery_left: number;
  locked_until: string | null;
}
export const twofaStatus = () => call<TwofaStatus>('/2fa/status');
export const twofaSetup = () => call<{ secret: string; otpauth: string; qr: string }>('/2fa/setup', { method: 'POST', body: {} });
export const twofaEnable = (code: string) => call<{ recovery_codes: string[] }>('/2fa/enable', { method: 'POST', body: { code } });
export const twofaVerify = (code: string) => call<{ ok: true; used_recovery: boolean }>('/2fa/verify', { method: 'POST', body: { code } });
export const twofaSignout = () => call<{ ok: true }>('/2fa/signout', { method: 'POST', body: {} });

// ---------- command center ----------

export interface Overview {
  season_id: string | null;
  totals: {
    students: number;
    opted_out: number;
    in_pool: number;
    eligible: number;
    placed: number;
    offers: number;
    placement_rate: number | null;
    eligible_placement_rate: number | null;
    median_ctc: number | null;
    highest_ctc: number | null;
    companies: number;
    with_backlogs: number;
    no_results: number;
  };
  branches: { branch: string; students: number; eligible: number; placed: number }[];
  companies: { company: string; offers: number; median_ctc: number | null }[];
  offers_by_month: { month: string; offers: number }[];
  cgpa_bands: { label: string; students: number; placed: number }[];
  attention: { roll_no: string; name: string; branch: string; cgpa: number | null; reason: string }[] | null;
}
export const getOverview = () => call<Overview>('/overview');

// ---------- skill passport ----------

export interface Taxonomy {
  domains: { id: string; name: string; skills: { id: string; name: string; tests: string[] }[] }[];
  levels: { level: number; name: string }[];
  rules: {
    half_life_days: number;
    max_age_days: number;
    weight_proctored: number;
    weight_practice: number;
    practice_only_max_level: number;
    expert_needs_proctored: number;
    bands: { level: number; min_score: number }[];
  };
}

export interface SkillSummary {
  students: number;
  tested: number;
  coverage: number;
  last_sync: { at: string | null; linked: number | null };
  skills: { id: string; name: string; domain: string; tested: number; good_or_better: number; proctored: number; levels: number[]; avg: number | null }[];
  heatmap: { domains: { id: string; name: string }[]; rows: { branch: string; cells: ({ avg: number; students: number } | null)[] }[] };
  taxonomy: Taxonomy;
}

export const getTaxonomy = () => call<Taxonomy>('/skills/taxonomy');
export const getSkillSummary = () => call<SkillSummary>('/skills/summary');
export const syncSkills = () =>
  call<{ students: number; linked: number; attempts: number; evidence: number; levels: number; took_ms: number }>('/skills/sync', { method: 'POST', body: {} });

// ---------- companies + match engine ----------

export type Band = 'ready' | 'almost' | 'building' | 'not_started' | 'not_eligible';
export type BranchFamily = 'cs' | 'circuit' | 'mech' | 'civil' | 'other';

export interface Eligibility {
  min_cgpa: number | null;
  min_pct_10: number | null;
  min_pct_12: number | null;
  max_live_backlogs: number | null;
  max_gap_years: number | null;
  branches: BranchFamily[] | 'all';
}

export interface CompanyCard {
  id: string;
  company: string;
  programme: string;
  kind: 'mass' | 'premium' | 'contest';
  ctc: [number, number] | null;
  status: string;
  visits: boolean;
  campus_rules: boolean;
  eligibility: Eligibility;
  counts: Record<Band, number>;
  eligible: number;
}

export interface MatchGap {
  skill: string;
  name: string;
  have: number;
  need: number;
  must: boolean;
  via?: string;
}

export interface CompanyDetail {
  company: {
    id: string;
    company: string;
    programme: string;
    kind: CompanyCard['kind'];
    ctc: [number, number] | null;
    status: string;
    checked: string | null;
    source_text: { cutoff: string; backlogs: string; gap: string; degrees: string };
    published: Eligibility;
  };
  campus: { visits: boolean; min_cgpa: number | null; min_pct_10: number | null; min_pct_12: number | null; max_live_backlogs: number | null; max_gap_years: number | null; branches: BranchFamily[] | null; notes: string | null; updated_at: string | null } | null;
  eligibility: Eligibility;
  what_if: { eligibility: Eligibility; counts: Record<Band, number>; baseline: Record<Band, number>; delta_eligible: number; delta_ready: number } | null;
  counts: Record<Band, number>;
  tried_counts: Record<Band, number>;
  students_in_pool: number;
  requirements: { skill: string; name: string; need: number; weight: number; must: boolean; meeting: number; of: number }[];
  not_eligible_reasons: { reason: string; count: number }[];
  students: { roll_no: string; name: string; branch: string | null; cgpa: number | null; backlogs: number | null; band: Band; fit: number | null; met: number; total: number; ineligible: string[]; unknown: string[]; gaps: MatchGap[] }[] | null;
}

export interface StudentCompanyMatch {
  id: string;
  company: string;
  programme: string;
  kind: CompanyCard['kind'];
  visits: boolean;
  band: Band;
  fit: number | null;
  gaps: MatchGap[];
  ineligible: string[];
}

export const listCompanies = () => call<{ students: number; companies: CompanyCard[] }>('/companies');
export const getCompany = (id: string, whatIf?: { min_cgpa?: number; max_backlogs?: number }) => {
  const qs = new URLSearchParams();
  if (whatIf?.min_cgpa !== undefined) qs.set('min_cgpa', String(whatIf.min_cgpa));
  if (whatIf?.max_backlogs !== undefined) qs.set('max_backlogs', String(whatIf.max_backlogs));
  const s = qs.toString();
  return call<CompanyDetail>(`/companies/${encodeURIComponent(id)}${s ? `?${s}` : ''}`);
};
export const setCampusRules = (id: string, body: Record<string, unknown>) =>
  call<{ ok: true }>(`/companies/${encodeURIComponent(id)}/campus`, { method: 'PUT', body });

// ---------- drive room ----------

export interface Policy {
  one_offer: boolean;
  dream_upgrades: number;
  dream_min_ctc: number;
  dream_factor: number;
  no_show_block: number;
}

export interface Drive {
  id: string;
  season_id: string;
  dna_id: string | null;
  company: string;
  role: string;
  ctc_lpa: number | null;
  drive_date: string | null;
  register_by: string | null;
  rounds: string[];
  eligibility: Eligibility;
  sprint_days: number;
  status: 'open' | 'closed' | 'done' | 'cancelled';
  notes: string | null;
}

export interface DriveListItem extends Drive {
  counts: { eligible: number; blocked: number; ready: number; almost: number; registered: number; selected: number };
}

export interface DriveCandidate {
  roll_no: string;
  name: string;
  branch: string | null;
  cgpa: number | null;
  band_at_start: Band;
  band_now: Band;
  fit_now: number | null;
  gaps: MatchGap[];
  blocked_reason: string | null;
  registration: 'pending' | 'registered' | 'declined';
  round_reached: number;
  outcome: 'pending' | 'selected' | 'rejected' | 'absent' | 'withdrawn';
  offer_ctc: number | null;
}

export interface DriveDetail {
  drive: Drive;
  pipeline: {
    eligible: number;
    blocked: number;
    not_registered: number;
    declined: number;
    registered: number;
    rounds: { name: string; cleared: number }[];
    selected: number;
    rejected: number;
    absent: number;
  };
  sprint: {
    days: number;
    days_left: number | null;
    started: boolean;
    cohort: number;
    improved: number;
    start: Record<Band, number>;
    now: Record<Band, number>;
    top_gaps: { skill: string; name: string; students: number; must: number; test_slug: string | null }[];
  };
  students: DriveCandidate[] | null;
}

export const listDrives = () => call<{ policy: Policy; drives: DriveListItem[] }>('/drive-room');
export const createDrive = (body: Record<string, unknown>) => call<{ id: string; eligible: number; blocked: number; season_id: string }>('/drive-room', { method: 'POST', body });
export const getDrive = (id: string) => call<DriveDetail>(`/drive-room/${encodeURIComponent(id)}`);
export const driveCandidates = (id: string, action: string, rolls: string, override = false) =>
  call<{ updated: number; skipped: string[] }>(`/drive-room/${encodeURIComponent(id)}/candidates`, { method: 'POST', body: { action, rolls, override } });
export const driveRound = (id: string, round: number, cleared: string, rejectRest: boolean) =>
  call<{ cleared: number; rejected: number; skipped: string[] }>(`/drive-room/${encodeURIComponent(id)}/rounds`, { method: 'POST', body: { round, cleared, reject_rest: rejectRest } });
export const driveOffers = (id: string, rolls: string, ctc?: number | null) =>
  call<{ offers: number; skipped: string[] }>(`/drive-room/${encodeURIComponent(id)}/offers`, { method: 'POST', body: { rolls, ctc_lpa: ctc ?? undefined } });
export const driveStatus = (id: string, status: string) => call<{ ok: true }>(`/drive-room/${encodeURIComponent(id)}/status`, { method: 'POST', body: { status } });
export const savePolicy = (body: Partial<Policy>) => call<{ policy: Policy }>('/drive-room/policy', { method: 'PUT', body });

// ---------- drive notices + exports (TPO) ----------

export interface DriveNotice {
  id: string;
  title: string;
  body: string;
  audience: 'eligible' | 'registered' | 'shortlisted';
  needs_ack: boolean;
  created_at: string;
  recipients: number;
  read: number;
  acked: number;
  not_read: { roll_no: string; name: string }[] | null;
  not_acked: { roll_no: string; name: string }[] | null;
}
export const listDriveNotices = (id: string) => call<{ notices: DriveNotice[] }>(`/drive-room/${encodeURIComponent(id)}/notices`);
export const sendDriveNotice = (id: string, body: { audience: string; title: string; body: string; needs_ack: boolean }) =>
  call<{ id: string; recipients: number }>(`/drive-room/${encodeURIComponent(id)}/notices`, { method: 'POST', body });

export interface DriveExport {
  id: string;
  audience: string;
  columns: string[];
  purpose: string;
  status: 'pending' | 'approved' | 'rejected';
  expires_at: string | null;
  downloads: number;
  created_at: string;
  mine: boolean;
}
export interface ExportInfo {
  columns: { id: string; label: string; pii: boolean }[];
  template: string[];
  can_pii: boolean;
  can_approve: boolean;
  exports: DriveExport[];
}
export const driveExportInfo = (id: string) => call<ExportInfo>(`/drive-room/${encodeURIComponent(id)}/exports`);
export const requestDriveExport = (id: string, body: { audience: string; columns: string[]; purpose: string }) =>
  call<{ id: string; status: string; expires_at: string | null }>(`/drive-room/${encodeURIComponent(id)}/exports`, { method: 'POST', body });
export const pendingExports = () =>
  call<{ exports: { id: string; audience: string; columns: string[]; purpose: string; created_at: string; company: string; role: string; drive_id: string; requested_by_name: string }[] }>('/exports/pending');
export const decideExport = (id: string, approve: boolean) => call<{ status: string }>(`/exports/${encodeURIComponent(id)}/decision`, { method: 'POST', body: { approve } });
export const downloadExport = (id: string) => call<{ filename: string; csv: string; rows: number }>(`/exports/${encodeURIComponent(id)}/download`, { method: 'POST', body: {} });

// ---------- student side (tieedu.in) ----------

export interface StudentDrive {
  id: string;
  company: string;
  role: string;
  ctc_lpa: number | null;
  drive_date: string | null;
  register_by: string | null;
  rounds: string[];
  status: string;
  registration: 'pending' | 'registered' | 'declined';
  outcome: 'pending' | 'selected' | 'rejected' | 'absent' | 'withdrawn';
  round_reached: number;
  blocked_reason: string | null;
  offer_ctc: number | null;
  can_respond: boolean;
  band: Band | null;
  sprint: { skill: string; name: string; have: number; need: number; must: boolean; label: string; href: string }[];
  notices: { id: string; title: string; body: string; needs_ack: boolean; created_at: string; read: boolean; acked: boolean }[];
  asked?: Asked;
  my_debrief?: string | null;
  recruiter?: { companies: string[]; share_consent: 'yes' | 'no' | null; slots: Slot[]; my_slot: string | null } | null;
}
export const myDrives = () => call<{ linked: boolean; drives: StudentDrive[] }>('/student/drives');
export const respondToDrive = (id: string, interested: boolean) => call<{ registration: string }>(`/student/drives/${encodeURIComponent(id)}/respond`, { method: 'POST', body: { interested } });
export const readNotice = (id: string, ack: boolean) => call<{ ok: true }>(`/student/notices/${encodeURIComponent(id)}/read`, { method: 'POST', body: { ack } });

// ---------- analytics (P5a) ----------

export interface SeasonSummary {
  students: number;
  placed: number;
  offers: number;
  higher_studies: number;
  entrepreneurship: number;
  not_interested: number;
  median_ctc: number | null;
  average_ctc: number | null;
  highest_ctc: number | null;
  lowest_ctc: number | null;
  salary_known: number;
}
export interface Accreditation {
  season: string | null;
  seasons: string[];
  empty?: boolean;
  summary: SeasonSummary & { placement_rate: number | null };
  naac: { placed: number; higher_education: number; cohort: number; note: string };
  nba: { N: number; X: number; Y: number; Z: number; placement_index: number | null; note: string };
  nirf: { season: string; graduating: number | null; placed: number | null; higher_studies: number | null; median_ctc: number | null; not_recorded?: boolean }[];
  aishe: { placed_by_gender: { gender: string; students: number; placed: number }[]; offers: number };
  branches: ({ branch: string } & SeasonSummary)[];
  recruiters: { company: string; offers: number; best: number | null }[];
  sources: string;
}
export const getAccreditation = (season?: string) => call<Accreditation>(`/analytics/accreditation${season ? `?season=${encodeURIComponent(season)}` : ''}`);
export const accreditationCsv = (table: string, season?: string) =>
  call<{ filename: string; csv: string }>(`/analytics/accreditation/csv?table=${encodeURIComponent(table)}${season ? `&season=${encodeURIComponent(season)}` : ''}`);
export interface RegisterRow { offer_id: string; roll_no: string; name: string; branch: string | null; company: string; ctc: number | null; offer_type: string; offer_date: string | null; accepted: string | null; source: string }
export const getRegister = (season?: string) => call<{ season: string | null; rows: RegisterRow[] }>(`/analytics/register${season ? `?season=${encodeURIComponent(season)}` : ''}`);
export const downloadRegister = (season?: string) => call<{ filename: string; csv: string }>('/analytics/register/download', { method: 'POST', body: { season } });

export interface Forecast {
  season: string | null;
  pool: number;
  placed_now: number;
  placed_now_pct: number | null;
  expected: number;
  range: { low: number; high: number; low_pct: number | null; high_pct: number | null };
  unplaced_by_band: Record<Band, number>;
  basis: string;
  trust: { band: Band; decided: number; selected: number; rate: number | null; used: number; from_history: boolean }[];
  note: string;
}
export const getForecast = () => call<Forecast>('/analytics/forecast');

export interface RiskStudent { roll_no: string; name: string; branch: string | null; cgpa: number | null; score: number; level: 'high' | 'medium' | 'low'; reasons: string[]; best_band: Band | null }
export const getRisk = () =>
  call<{ counts: { high: number; medium: number; low: number }; top_reasons: { reason: string; n: number }[]; students: RiskStudent[] | null }>('/analytics/risk');

/** Saves a CSV the server built (blob download). */
export function saveCsv(filename: string, csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ---------- interview vault (P5b) ----------

export interface VaultRound { name: string; questions: string[]; difficulty: number | null }
export interface AskedQuestion { question: string; round: string; difficulty: number | null; where: 'campus' | 'network'; month: string }
export interface Asked { questions: AskedQuestion[]; total: number; from_campus: number; from_network: number; avg_difficulty: number | null }
export interface VaultView {
  can_moderate: boolean;
  companies: { company: string; debriefs: number }[];
  wall: { id: string; company: string; role: string; outcome: string; rounds: VaultRound[]; tips: string | null; by: string; network: string; created_at: string }[];
  pending: { id: string; company: string; role: string; outcome: string; rounds: VaultRound[]; tips: string | null; name: string; roll_no: string; share_name: boolean; network_ok: boolean; created_at: string }[];
}
export const getVault = () => call<VaultView>('/vault');
export const moderateDebrief = (id: string, action: 'approve' | 'reject', nominate: boolean) =>
  call<{ status: string; network: string }>(`/vault/${encodeURIComponent(id)}/moderate`, { method: 'POST', body: { action, nominate } });
export const getNetworkQueue = () => call<{ queue: { id: string; company: string; role: string; outcome: string; rounds: VaultRound[]; tips: string | null; created_at: string }[] }>('/vault-network');
export const decideNetwork = (id: string, approve: boolean) => call<{ network: string }>(`/vault-network/${encodeURIComponent(id)}`, { method: 'POST', body: { approve } });
export const companyAsked = (dnaId: string) => call<Asked>(`/companies/${encodeURIComponent(dnaId)}/asked`);
export const submitDebrief = (body: { drive_id?: string; company?: string; role?: string; outcome: string; rounds: { name: string; questions: string[]; difficulty: number | null }[]; tips: string; share_name: boolean; network_ok: boolean }) =>
  call<{ id: string; updated: boolean }>('/student/debriefs', { method: 'POST', body });

// ---------- offer proof, public stats, brochure, training (P6b) ----------

export interface OfferRow { offer_id: string; roll_no: string; name: string | null; branch: string | null; company: string; ctc_lpa: number | null; offer_date: string | null; source: string; verified_at: string | null; verified_by: string | null; proof: string | null }
export const listOffers = (season?: string, status: 'unverified' | 'verified' | 'all' = 'unverified') =>
  call<{ season: string | null; seasons: string[]; status: string; total: number; verified: number; offers: OfferRow[] }>(`/offers?status=${status}${season ? `&season=${encodeURIComponent(season)}` : ''}`);
export const verifyOffers = (offer_ids: string[], proof: string, undo = false) =>
  call<{ changed: number }>('/offers/verify', { method: 'POST', body: { offer_ids, proof, undo } });

export interface VerifiedStats {
  season: string; recorded: boolean; students: number; opted_out: number; seeking: number; placed: number; rate: number | null;
  offers_recorded: number; offers_verified: number; median_ctc: number | null; average_ctc: number | null; highest_ctc: number | null; salaries: number;
  recruiters: number; top_recruiters: { name: string; offers: number }[]; branches: { branch: string; seeking: number; placed: number; rate: number | null }[];
  as_of?: string;
}
export interface StatsOverview {
  slug: string | null;
  seasons: string[]; season: string | null; live: VerifiedStats | null;
  published: { season_id: string; snapshot: VerifiedStats; published_by: string; published_at: string }[];
  can_publish: boolean; reason: string | null; public_min: number;
}
export const getStats = (season?: string) => call<StatsOverview>(`/stats${season ? `?season=${encodeURIComponent(season)}` : ''}`);
export const publishStats = (season: string, unpublish = false) => call<{ published: boolean }>('/stats/publish', { method: 'POST', body: { season, unpublish } });

export interface CollegeProfile { intro?: string; contact_name?: string; contact_role?: string; contact_email?: string; contact_phone?: string; website?: string; address?: string; highlights?: string[] }
export interface Brochure {
  college: { name: string; short_name: string | null };
  profile: CollegeProfile; can_edit: boolean; seasons: string[];
  batch: { season: string; students: number; branches: { branch: string; students: number }[]; cgpa: { band: string; students: number }[]; no_backlog: number } | null;
  skills: { domain: string; good: number; pct: number | null }[];
  proctored_students: number | null;
  record: VerifiedStats | null;
  recruiters: string[];
  generated_on: string;
}
export const getBrochure = (season?: string) => call<Brochure>(`/brochure${season ? `?season=${encodeURIComponent(season)}` : ''}`);
export const saveBrochureProfile = (p: CollegeProfile) => call<{ profile: CollegeProfile }>('/brochure/profile', { method: 'PUT', body: p });

export interface Training {
  vendors: { vendor_id: string; name: string; contract_start: string | null; contract_end: string | null; fee: number | null }[];
  programmes: { programme_id: string; name: string; vendor_id: string | null; season_id: string | null; description: string | null; members: number }[];
  can_manage_vendors: boolean; can_edit: boolean; can_see_roi: boolean;
}
export interface Roi {
  programmes: {
    programme_id: string; name: string; vendor: string | null; vendor_id: string | null; members: number;
    skill: { students: number; before: number | null; after: number | null; change: number | null };
    placement: null | {
      season: string; members: number; members_placed: number; members_rate: number | null; others: number; others_rate: number | null;
      comparable: number; expected_rate: number | null; actual_rate: number | null; extra_placed: number | null;
      bands: { band: string; members: number; members_rate: number | null; others: number; others_rate: number | null }[];
    };
  }[];
  vendors: { vendor_id: string; name: string; fee: number | null; members: number; placed: number; per_member: number | null; per_placed: number | null; extra_placed: number; per_extra: number | null }[];
  min_group: number;
}
export const getTraining = () => call<Training>('/training');
export const createVendor = (body: { name: string; fee?: number | null; contract_start?: string; contract_end?: string }) => call<{ vendor_id: string }>('/training/vendors', { method: 'POST', body });
export const createProgramme = (body: { name: string; vendor_id?: string | null; season_id?: string | null; description?: string }) => call<{ programme_id: string }>('/training/programmes', { method: 'POST', body });
export const updateProgrammeMembers = (id: string, rolls: string, action: 'add' | 'remove', date?: string) =>
  call<{ changed: number; not_found: string[] }>(`/training/programmes/${encodeURIComponent(id)}/members`, { method: 'POST', body: { rolls, action, date } });
export const getRoi = () => call<Roi>('/training/roi');

// ---------- recruiter self-service + pool drives (P6c) ----------

export interface Slot { id: string; starts_at: string; minutes: number; capacity: number; place: string; booked: number }
export interface DriveRecruiters {
  assigned: { recruiter_id: string; company: string; status: 'active' | 'removed'; added_at: string }[];
  options: { id: string; company: string; website: string }[];
  consent: { yes: number; no: number; waiting: number };
  slots: Slot[];
  feedback: { recruiter_id: string; company: string; rating: number; gaps: { id: string; name: string }[]; note: string | null; updated_at: string }[];
}
export const getDriveRecruiters = (id: string) => call<DriveRecruiters>(`/drive-room/${encodeURIComponent(id)}/recruiters`);
export const setDriveRecruiter = (id: string, recruiter_id: string, remove = false) =>
  call<{ ok: true }>(`/drive-room/${encodeURIComponent(id)}/recruiters`, { method: 'POST', body: { recruiter_id, remove } });
export const shareWithRecruiter = (id: string, allow: boolean) => call<{ share_consent: string }>(`/student/drives/${encodeURIComponent(id)}/consent`, { method: 'POST', body: { allow } });
export const bookSlot = (id: string, slot_id: string | null) => call<{ slot_id: string | null }>(`/student/drives/${encodeURIComponent(id)}/slot`, { method: 'POST', body: { slot_id } });

export interface RecruiterDriveRow { id: string; company: string; role: string; drive_date: string | null; status: string; ctc_lpa: number | null; college: string; pool_id: string | null; candidates: number }
export interface RecruiterCandidate {
  roll_no: string; name: string; email: string | null; branch: string | null; cgpa: number | null; round_reached: number; outcome: string; offer_ctc: number | null; slot_id: string | null;
  skills: { id: string; name: string; level: number; proctored: boolean }[];
}
export interface RecruiterDriveView {
  drive: { id: string; company: string; role: string; drive_date: string | null; status: string; rounds: string[]; ctc_lpa: number | null; college: string };
  consent: { yes: number; no: number; waiting: number };
  candidates: RecruiterCandidate[];
  slots: Slot[];
  feedback: { rating: number; gaps: string[]; note: string | null } | null;
}
export const recruiterDrives = () => call<{ company: string; drives: RecruiterDriveRow[] }>('/recruiter/drives');
export const recruiterDrive = (id: string) => call<RecruiterDriveView>(`/recruiter/drives/${encodeURIComponent(id)}`);
export const recruiterRound = (id: string, round: number, cleared: string, reject_rest: boolean) =>
  call<{ cleared: number; rejected: number }>(`/recruiter/drives/${encodeURIComponent(id)}/rounds`, { method: 'POST', body: { round, cleared, reject_rest } });
export const recruiterOffers = (id: string, rolls: string, ctc_lpa?: number | null) =>
  call<{ offers: number; skipped: string[] }>(`/recruiter/drives/${encodeURIComponent(id)}/offers`, { method: 'POST', body: { rolls, ctc_lpa } });
export const recruiterSlots = (id: string, body: { starts_at?: string; count?: number; minutes?: number; capacity?: number; place?: string; delete?: string }) =>
  call<{ slots: Slot[] }>(`/recruiter/drives/${encodeURIComponent(id)}/slots`, { method: 'POST', body });
export const recruiterFeedback = (id: string, body: { rating: number; gaps: string[]; note: string }) =>
  call<{ rating: number }>(`/recruiter/drives/${encodeURIComponent(id)}/feedback`, { method: 'POST', body });

export interface PoolRow {
  id: string; title: string; dna_id: string; company: string | null; programme: string | null; drive_date: string | null; register_by: string | null; status: string;
  recruiter: { id: string; company: string } | null;
  colleges: { college_id: string; college: string; status: 'invited' | 'joined' | 'declined'; decided_at: string | null; eligible: number; registered: number; shared: number; selected: number }[];
}
export const listPools = () => call<{ pools: PoolRow[]; colleges: { college_id: string; name: string }[]; recruiters: { id: string; company: string }[] }>('/pools');
export const createPool = (body: { title: string; dna_id: string; drive_date: string; register_by?: string; notes?: string; college_ids: string[]; recruiter_id?: string }) =>
  call<{ id: string }>('/pools', { method: 'POST', body });
export const setPoolRecruiter = (id: string, recruiter_id: string) => call<{ drives: number }>(`/pools/${encodeURIComponent(id)}/recruiter`, { method: 'POST', body: { recruiter_id } });
export interface PoolInvite { id: string; title: string; dna_id: string; company: string | null; programme: string | null; drive_date: string | null; register_by: string | null; notes: string | null; pool_status: string; status: 'invited' | 'joined' | 'declined'; drive_id: string | null; joined_colleges: number }
export const poolInvites = () => call<{ can_respond: boolean; invites: PoolInvite[] }>('/pool-invites');
export const respondPool = (id: string, join: boolean) => call<{ status: string; drive_id: string | null }>(`/pool-invites/${encodeURIComponent(id)}`, { method: 'POST', body: { join } });

// ---------- data rights (P6) ----------

export const CORRECTION_FIELDS: [string, string][] = [
  ['name', 'Name'], ['gender', 'Gender'], ['branch', 'Branch'], ['course', 'Course'], ['email', 'College email'], ['email_personal', 'Personal email'],
  ['mobile', 'Mobile number'], ['state', 'State'], ['district', 'District'], ['cgpa', 'CGPA'], ['semester_result', 'A semester result'],
  ['backlogs', 'Backlogs'], ['class10', 'Class 10 marks'], ['class12', 'Class 12 marks'], ['offer', 'An offer'], ['other', 'Something else'],
];
export interface Correction { id: string; roll_no?: string; name?: string | null; branch?: string | null; field: string; requested: string; note: string | null; status: 'open' | 'done' | 'rejected'; reply: string | null; created_at: string; decided_at: string | null }
export const myPlacementData = () => call<{ generated_at: string; college: string; roll_no: string; data: Record<string, unknown[]>; viewed_by_staff: { kind: string; n: number; last_at: string }[]; corrections: Correction[] }>('/student/my-data');
export const requestCorrection = (field: string, requested: string, note: string) => call<{ id: string }>('/student/corrections', { method: 'POST', body: { field, requested, note } });
export const listCorrections = (status: 'open' | 'done' | 'rejected' = 'open') =>
  call<{ status: string; counts: Record<string, number>; can_decide: boolean; requests: Correction[] }>(`/corrections?status=${status}`);
export const decideCorrection = (id: string, status: 'done' | 'rejected', reply: string) => call<{ status: string }>(`/corrections/${encodeURIComponent(id)}`, { method: 'POST', body: { status, reply } });
export interface RetentionView { retention_years: number | null; can_set: boolean; can_anonymise: boolean; seasons: { season: string; students: number; anonymised: number; keep_until: number | null; due: boolean }[] }
export const getRetention = () => call<RetentionView>('/retention');
export const setRetention = (years: number | null) => call<{ retention_years: number | null }>('/retention', { method: 'PUT', body: { years } });
export const anonymiseBatch = (season: string, confirm: string) => call<{ students: number }>('/retention/anonymise', { method: 'POST', body: { season, confirm } });

// ---------- training progress (readiness mode) ----------

export interface ProgressWeek { week_end: string; counts: Record<Band, number>; eligible: number; tested: number; tests: number; active_students: number }
export interface CompanyProgress {
  company: { id: string; company: string; programme: string };
  started_at: string | null;
  weeks: ProgressWeek[];
  skills: { skill: string; name: string; need: number; must: boolean; start: number; start_of: number; now: number; now_of: number }[];
  note: string | null;
}
export const getCompanyProgress = (id: string, weeks = 12) => call<CompanyProgress>(`/companies/${encodeURIComponent(id)}/progress?weeks=${weeks}`);

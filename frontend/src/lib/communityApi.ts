// ============================================================================
// Course community: report a mistake, lesson Q&A, teach applications, and the
// admin moderation + pipeline endpoints (COURSE_LIBRARY_PLAN.md §10.3, §10.6, §10.7).
// ============================================================================

import { API_BASE_URL, apiFetch } from './api';

const COMMUNITY = `${API_BASE_URL}/course-community`;
const ADMIN = `${API_BASE_URL}/course-admin/library`;

async function call<T>(url: string, init: RequestInit | undefined, fallback: string): Promise<T> {
  const res = await apiFetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data?.error || fallback), { status: res.status, body: data });
  return data as T;
}
const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

export type ReportKind = 'mistake' | 'unclear' | 'broken' | 'other';

export const reportCourseMistake = (payload: { course_slug: string; lesson_id?: string | null; kind: ReportKind; message: string }) =>
  call<{ report_id: string }>(`${COMMUNITY}/reports`, json('POST', payload), 'Could not send the report');

export interface QaAnswer {
  id: string;
  user_name: string;
  body: string;
  is_author: boolean;
  is_staff: boolean;
  pinned: boolean;
  created_at: string;
  mine: boolean;
  reported_by_me: boolean;
}
export interface QaQuestion {
  id: string;
  user_name: string;
  body: string;
  created_at: string;
  mine: boolean;
  reported_by_me: boolean;
  answers: QaAnswer[];
}
export interface LessonQaResponse {
  can_post: boolean;
  is_author: boolean;
  pinned: { question: string; answer: string; by: string; is_author: boolean }[];
  questions: QaQuestion[];
}

export const fetchLessonQa = (lessonId: string) =>
  call<LessonQaResponse>(`${COMMUNITY}/lessons/${encodeURIComponent(lessonId)}/questions`, undefined, 'Could not load questions');
export const askLessonQuestion = (lessonId: string, body: string) =>
  call<{ question: QaQuestion }>(`${COMMUNITY}/lessons/${encodeURIComponent(lessonId)}/questions`, json('POST', { body }), 'Could not post');
export const answerLessonQuestion = (questionId: string, body: string) =>
  call<{ question: QaQuestion }>(`${COMMUNITY}/questions/${encodeURIComponent(questionId)}/answers`, json('POST', { body }), 'Could not post');
export const reportQuestion = (id: string) => call(`${COMMUNITY}/questions/${encodeURIComponent(id)}/report`, json('POST', {}), 'Could not report');
export const reportAnswer = (id: string) => call(`${COMMUNITY}/answers/${encodeURIComponent(id)}/report`, json('POST', {}), 'Could not report');
export const pinAnswer = (id: string) =>
  call<{ pinned: boolean; question: QaQuestion }>(`${COMMUNITY}/answers/${encodeURIComponent(id)}/pin`, json('POST', {}), 'Could not pin');

export interface TeachApplication {
  title: string;
  name: string;
  subject_area: string;
  category_id: string;
  credentials: string;
  proposal: string;
  sample_url: string;
  sample_text: string;
  languages: string;
  links: string;
}
export const applyToTeach = (payload: TeachApplication) =>
  call<{ application_id: string; stage: string }>(`${COMMUNITY}/teach/apply`, json('POST', payload), 'Could not send the application');
export const fetchMyTeachApplications = () =>
  call<{ applications: { id: string; title: string; stage: string; created_at: string; updated_at: string }[] }>(
    `${COMMUNITY}/teach/mine`,
    undefined,
    'Could not load your applications'
  );

// --- admin ----------------------------------------------------------------

export interface AdminReport {
  id: string;
  course_id: string;
  course_title: string;
  lesson_id: string | null;
  lesson_title: string | null;
  kind: ReportKind;
  message: string;
  status: 'open' | 'fixed' | 'dismissed';
  resolution_note: string | null;
  created_at: string;
}
export const fetchAdminReports = (status = 'open') =>
  call<{ reports: AdminReport[] }>(`${ADMIN}/reports?status=${encodeURIComponent(status)}`, undefined, 'Could not load reports');
export const resolveAdminReport = (id: string, body: { status: string; resolution_note?: string; changelog_note?: string }) =>
  call(`${ADMIN}/reports/${encodeURIComponent(id)}`, json('PUT', body), 'Could not save');

export interface AdminQaQuestion {
  id: string;
  course_title: string;
  lesson_title: string | null;
  user_name: string;
  body: string;
  hidden: boolean;
  report_count: number;
  created_at: string;
  answers: { id: string; user_name: string; body: string; hidden: boolean; pinned: boolean; is_author: boolean; report_count: number }[];
}
export const fetchAdminQuestions = (filter = 'reported') =>
  call<{ questions: AdminQaQuestion[] }>(`${ADMIN}/questions?filter=${encodeURIComponent(filter)}`, undefined, 'Could not load questions');
export const moderateQuestion = (id: string, body: { hidden?: boolean; clear_reports?: boolean }) =>
  call(`${ADMIN}/questions/${encodeURIComponent(id)}`, json('PUT', body), 'Could not save');
export const moderateAnswer = (id: string, body: { hidden?: boolean; pinned?: boolean; clear_reports?: boolean }) =>
  call(`${ADMIN}/answers/${encodeURIComponent(id)}`, json('PUT', body), 'Could not save');
export const deleteQuestion = (id: string) => call(`${ADMIN}/questions/${encodeURIComponent(id)}`, json('DELETE'), 'Could not delete');

export const PIPELINE_STAGE_LABELS: Record<string, string> = {
  applied: 'Applied',
  sample_review: 'Sample review',
  approved: 'Approved',
  contract: 'Contract',
  writing: 'Writing',
  in_review: 'In review',
  published: 'Published',
  rejected: 'Not now',
};

export interface PipelineItem {
  id: string;
  type: 'application' | 'planned_course';
  stage: string;
  title: string;
  applicant_name: string;
  applicant_email: string;
  category_id: string | null;
  subject_area: string;
  credentials: string;
  proposal: string;
  sample_url: string;
  sample_text: string;
  languages: string;
  links: string;
  author_id: string | null;
  course_id: string | null;
  due_date: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}
export const fetchPipeline = () => call<{ stages: string[]; items: PipelineItem[] }>(`${ADMIN}/pipeline`, undefined, 'Could not load the pipeline');
export const createPipelineItem = (body: Record<string, unknown>) => call<{ item: PipelineItem }>(`${ADMIN}/pipeline`, json('POST', body), 'Could not save');
export const updatePipelineItem = (id: string, body: Record<string, unknown>) =>
  call<{ item: PipelineItem }>(`${ADMIN}/pipeline/${encodeURIComponent(id)}`, json('PUT', body), 'Could not save');
export const deletePipelineItem = (id: string) => call(`${ADMIN}/pipeline/${encodeURIComponent(id)}`, json('DELETE'), 'Could not delete');

// --- settings, gifts --------------------------------------------------------

export interface LibraryPublicSettings {
  gifts_enabled: boolean;
  fx: { rates: Record<string, number>; updated_at: string | null } | null;
}
let settingsPromise: Promise<LibraryPublicSettings> | null = null;
/** Cached per page load: the switch and rates change rarely. */
export const fetchLibrarySettingsApi = () => {
  if (!settingsPromise) {
    settingsPromise = call<LibraryPublicSettings>(`${COMMUNITY}/settings`, undefined, 'Could not load settings').catch((e) => {
      settingsPromise = null;
      throw e;
    });
  }
  return settingsPromise;
};

export interface GiftView {
  code: string;
  from_name: string;
  recipient_name: string;
  recipient_email?: string;
  message: string;
  status: 'pending' | 'redeemed';
  created_at: string;
  redeemed_at: string | null;
  courses: { slug: string; title: string; subtitle: string }[];
}
export const fetchMyGifts = () => call<{ gifts: GiftView[] }>(`${COMMUNITY}/gifts/mine`, undefined, 'Could not load your gifts');
export const fetchGift = (code: string) => call<{ gift: GiftView }>(`${COMMUNITY}/gifts/${encodeURIComponent(code)}`, undefined, 'Gift not found');
export const redeemGift = (code: string) => call<{ gift: GiftView }>(`${COMMUNITY}/gifts/${encodeURIComponent(code)}/redeem`, json('POST', {}), 'Could not open the gift');

export const fetchAdminLibrarySettings = () =>
  call<{ gifts_enabled: boolean; fx: { rates: Record<string, number>; updated_at: string | null } }>(`${ADMIN}/settings`, undefined, 'Could not load');
export const saveAdminLibrarySettings = (body: { gifts_enabled?: boolean; fx_rates?: Record<string, number> }) =>
  call<{ gifts_enabled: boolean; fx: { rates: Record<string, number>; updated_at: string | null } }>(`${ADMIN}/settings`, json('PUT', body), 'Could not save');

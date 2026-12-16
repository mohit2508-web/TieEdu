// ============================================================================
// COURSE LIBRARY — public + admin endpoints (COURSE_LIBRARY_PLAN.md).
// ============================================================================

import { API_BASE_URL, apiFetch } from './api';
import { PENDING_COUPON_KEY } from '@/components/home/OffersStrip';
import type { CourseCard, CatalogFacets } from '@/types';
import type { AuthorChip, AuthorProfile, CategoryNode, LibraryHomeResponse, LibrarySearchResponse, SubjectNode, UniversityMapping } from '@/types/library';

const LIB = `${API_BASE_URL}/library`;
const AUTHORS = `${API_BASE_URL}/authors`;
const ADMIN = `${API_BASE_URL}/course-admin/library`;

async function getJson<T>(url: string, fallback: string): Promise<T> {
  const res = await apiFetch(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data?.error || fallback), { status: res.status });
  return data as T;
}

async function sendJson<T>(url: string, method: string, body: unknown, fallback: string): Promise<T> {
  const res = await apiFetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data?.error || fallback), { status: res.status, body: data });
  return data as T;
}

// --- public ---------------------------------------------------------------

export const fetchLibraryHome = () => getJson<LibraryHomeResponse>(LIB, 'Could not load the library');

export const searchLibrary = (q: string) =>
  getJson<LibrarySearchResponse>(`${LIB}/search?q=${encodeURIComponent(q)}`, 'Search failed');

export interface CategoryPageResponse {
  category: CategoryNode;
  courses: CourseCard[];
  facets: CatalogFacets;
  start_here: string | null;
  authors: AuthorProfile[];
}

export const fetchLibraryCategory = (slug: string) =>
  getJson<CategoryPageResponse>(`${LIB}/${encodeURIComponent(slug)}`, 'Category not found');

export interface SubjectPageResponse {
  category: { id: string; slug: string; name: string; accent: string; icon: string };
  subject: { id: string; slug: string; name: string; description: string; course_count: number };
  sibling_subjects: SubjectNode[];
  courses: CourseCard[];
  path: { id: string; slug: string; title: string; level: string; minutes: number }[];
  edges: { from: string; to: string }[];
  authors: AuthorProfile[];
}

export const fetchLibrarySubject = (cat: string, subject: string) =>
  getJson<SubjectPageResponse>(`${LIB}/${encodeURIComponent(cat)}/${encodeURIComponent(subject)}`, 'Subject not found');

export interface AuthorsResponse {
  authors: AuthorProfile[];
  categories: { id: string; slug: string; name: string }[];
}

export const fetchAuthors = (cat?: string) =>
  getJson<AuthorsResponse>(`${AUTHORS}${cat ? `?cat=${encodeURIComponent(cat)}` : ''}`, 'Could not load authors');

export interface AuthorPageResponse {
  author: AuthorProfile;
  groups: { category: { id: string; slug: string; name: string; accent: string }; courses: CourseCard[] }[];
  start_with: string | null;
  reviewed: { slug: string; title: string }[];
}

export const fetchAuthor = (slug: string) =>
  getJson<AuthorPageResponse>(`${AUTHORS}/${encodeURIComponent(slug)}`, 'Author not found');

// --- admin ----------------------------------------------------------------

export interface AdminTreeSubject extends SubjectNode {
  published: boolean;
  order: number;
  all_course_count: number;
}
export interface AdminTreeCategory extends Omit<CategoryNode, 'subjects'> {
  published: boolean;
  order: number;
  all_course_count: number;
  subjects: AdminTreeSubject[];
}
export interface AdminTreeResponse {
  categories: AdminTreeCategory[];
  course_types: string[];
  audiences: string[];
}

export const fetchAdminLibraryTree = () => getJson<AdminTreeResponse>(`${ADMIN}/tree`, 'Could not load the library');
export const createLibraryCategory = (body: Record<string, unknown>) => sendJson(`${ADMIN}/categories`, 'POST', body, 'Could not create the category');
export const updateLibraryCategory = (id: string, body: Record<string, unknown>) =>
  sendJson(`${ADMIN}/categories/${encodeURIComponent(id)}`, 'PUT', body, 'Could not save the category');
export const deleteLibraryCategory = (id: string) => sendJson(`${ADMIN}/categories/${encodeURIComponent(id)}`, 'DELETE', undefined, 'Could not delete');
export const createLibrarySubject = (body: Record<string, unknown>) => sendJson(`${ADMIN}/subjects`, 'POST', body, 'Could not create the subject');
export const updateLibrarySubject = (id: string, body: Record<string, unknown>) =>
  sendJson(`${ADMIN}/subjects/${encodeURIComponent(id)}`, 'PUT', body, 'Could not save the subject');
export const deleteLibrarySubject = (id: string) => sendJson(`${ADMIN}/subjects/${encodeURIComponent(id)}`, 'DELETE', undefined, 'Could not delete');

export interface AdminAuthor {
  id: string;
  name: string;
  title: string;
  bio: string;
  photo_url?: string;
  slug: string;
  public: boolean;
  short_bio?: string;
  credentials?: string[];
  languages?: string[];
  expertise_subject_ids?: string[];
  links?: AuthorProfile['links'];
  verified?: boolean;
  consent_at?: string | null;
  hidden?: boolean;
  intro_video_url?: string | null;
  photo_focus?: { x: number; y: number } | null;
  legacy_grandfathered?: boolean;
  /** The sign-in account linked to this author (Q&A "Author" mark). */
  user_email?: string;
  course_ids: string[];
  reviewed_course_ids: string[];
}

export const fetchAdminAuthors = () => getJson<{ authors: AdminAuthor[] }>(`${ADMIN}/authors`, 'Could not load authors');
export const updateAdminAuthorProfile = (id: string, body: Record<string, unknown>) =>
  sendJson<{ author: AdminAuthor }>(`${ADMIN}/authors/${encodeURIComponent(id)}`, 'PUT', body, 'Could not save the author');

export interface QualityItem {
  key: string;
  label: string;
  hint: string;
  ratio: number;
  weight: number;
  group?: string;
  points?: number;
}

export interface CourseLibrarySettings {
  id: string;
  slug: string;
  title: string;
  category_id: string | null;
  subject_id: string | null;
  secondary_subject_ids: string[];
  course_type: string | null;
  audiences: string[];
  university_map: UniversityMapping[];
  author_ids: string[];
  reviewer_ids: string[];
  last_reviewed_at: string | null;
  cover_focus: { x: number; y: number } | null;
  trailer_url: string | null;
  /** Place on the /courses bookshelf; null keeps the course off it. */
  showcase_rank: number | null;
  /** Leading modules free to take on a paid course (0 = none). */
  free_preview_modules: number;
  edition: string | null;
  changelog: { date: string; note: string }[];
  glossary: { term: string; meaning: string }[];
  publish_override_reason: string | null;
  quality: { score: number; publishable: boolean; items: QualityItem[]; missing: QualityItem[] };
  quality_min: number;
}

export const fetchCourseLibrarySettings = (courseId: string) =>
  getJson<{ settings: CourseLibrarySettings }>(`${ADMIN}/courses/${encodeURIComponent(courseId)}`, 'Could not load');
export const updateCourseLibrarySettings = (courseId: string, body: Record<string, unknown>) =>
  sendJson<{ settings: CourseLibrarySettings }>(`${ADMIN}/courses/${encodeURIComponent(courseId)}`, 'PUT', body, 'Could not save');
export const markCourseReviewed = (courseId: string) =>
  sendJson<{ settings: CourseLibrarySettings }>(`${ADMIN}/courses/${encodeURIComponent(courseId)}/reviewed`, 'POST', {}, 'Could not save');
export const addCourseChangelog = (courseId: string, note: string) =>
  sendJson<{ settings: CourseLibrarySettings }>(`${ADMIN}/courses/${encodeURIComponent(courseId)}/changelog`, 'POST', { note }, 'Could not save');
export const deleteCourseChangelog = (courseId: string, index: number) =>
  sendJson<{ settings: CourseLibrarySettings }>(`${ADMIN}/courses/${encodeURIComponent(courseId)}/changelog/${index}`, 'DELETE', undefined, 'Could not delete');
export const saveLessonSimpleSummary = (lessonId: string, simple_summary: string) =>
  sendJson(`${ADMIN}/lessons/${encodeURIComponent(lessonId)}/summary`, 'PUT', { simple_summary }, 'Could not save');

export interface QualityRow {
  id: string;
  slug: string;
  title: string;
  published: boolean;
  category: string | null;
  score: number;
  publishable: boolean;
  missing: QualityItem[];
  publish_override_reason: string | null;
}

export const fetchLibraryQuality = () => getJson<{ min: number; courses: QualityRow[] }>(`${ADMIN}/quality`, 'Could not load');

export interface LibraryRoll {
  courses: number;
  enrolled: number;
  completed: number;
  completion_percent: number | null;
  revenue_inr: number;
  rating_avg: number | null;
}

export interface LibraryAnalytics {
  totals: LibraryRoll;
  coverage: {
    category: { id: string; name: string; accent: string };
    levels: { level: string; count: number }[];
    subjects: { id: string; name: string; count: number }[];
  }[];
  by_category: (LibraryRoll & { id: string; name: string })[];
  by_subject: (LibraryRoll & { id: string; name: string; category_id: string })[];
  by_author: (LibraryRoll & { id: string; name: string; public: boolean })[];
  courses: {
    id: string;
    slug: string;
    title: string;
    category_id: string | null;
    level: string;
    enrolled: number;
    completed: number;
    completion_percent: number | null;
    avg_progress_percent: number | null;
    rating_avg: number | null;
    rating_count: number;
    revenue_inr: number;
    minutes: number;
    drop_off: { lesson_id: string; title: string; module: string; learners: number }[];
  }[];
  searches: {
    no_result: { q: string; count: number; zero: number; last_at: string }[];
    top: { q: string; count: number; zero: number; last_at: string }[];
  };
}

export const fetchLibraryAnalytics = () => getJson<LibraryAnalytics>(`${ADMIN}/analytics`, 'Could not load analytics');

export type { AuthorChip };

// --- credentials, bundles, badges (COURSE_LIBRARY_PLAN.md §10.2) ------------

const CREDENTIALS = `${API_BASE_URL}/credentials`;

export interface CredentialView {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: { id: string; slug: string; name: string; accent: string } | null;
  courses: { id: string; slug: string; title: string; level: string; is_free: boolean; price_inr: number; complete: boolean; percent: number }[];
  complete_count: number;
  total: number;
  available: boolean;
  bundle: { list_total_inr: number; coupon: { code: string; discount_percent: number; discount_flat: number } | null } | null;
  certificate: { serial: string; issued_at: string; verification_url: string; download_path: string } | null;
}

export const fetchCredentials = (cat?: string) =>
  getJson<{ credentials: CredentialView[] }>(`${CREDENTIALS}${cat ? `?cat=${encodeURIComponent(cat)}` : ''}`, 'Could not load credentials');
export const fetchCredential = (slug: string) => getJson<{ credential: CredentialView }>(`${CREDENTIALS}/${encodeURIComponent(slug)}`, 'Credential not found');
export const claimCredential = (slug: string) =>
  sendJson<{ already_issued: boolean; credential: CredentialView }>(`${CREDENTIALS}/${encodeURIComponent(slug)}/claim`, 'POST', {}, 'Could not claim');

export interface SubjectBadge {
  subject: { id: string; slug: string; name: string };
  category: { id: string; slug: string; name: string; accent: string; icon: string };
  courses: string[];
  earned_at: string;
}
export const fetchMyBadges = () => getJson<{ badges: SubjectBadge[] }>(`${CREDENTIALS}/badges/me`, 'Could not load badges');

export interface AdminCredential {
  id: string;
  slug: string;
  title: string;
  description: string;
  category_id: string | null;
  course_ids: string[];
  bundle_coupon_code: string | null;
  published: boolean;
}
export const fetchAdminCredentials = () => getJson<{ credentials: AdminCredential[] }>(`${ADMIN}/credentials`, 'Could not load');
export const createAdminCredential = (body: Record<string, unknown>) => sendJson(`${ADMIN}/credentials`, 'POST', body, 'Could not save');
export const updateAdminCredential = (id: string, body: Record<string, unknown>) =>
  sendJson(`${ADMIN}/credentials/${encodeURIComponent(id)}`, 'PUT', body, 'Could not save');
export const deleteAdminCredential = (id: string) => sendJson(`${ADMIN}/credentials/${encodeURIComponent(id)}`, 'DELETE', undefined, 'Could not delete');

/**
 * Stages a coupon for the cart drawer, which applies it the next time it opens
 * (the same hand-off the offers strip uses).
 */
export function setPendingCoupon(code: string) {
  try {
    window.localStorage.setItem(PENDING_COUPON_KEY, code);
  } catch {
    /* storage blocked: the buyer can type the code shown on the page */
  }
}

// --- author portraits ------------------------------------------------------

const PHOTO_ERRORS: Record<string, string> = {
  FILE_TOO_LARGE: 'That photo is larger than 4 MB. Please choose a smaller one.',
  ONLY_JPG_PNG_WEBP: 'Please choose a JPG, PNG or WebP image.',
};

export const uploadAuthorPhoto = async (authorId: string, file: File): Promise<{ photo_url: string }> => {
  const form = new FormData();
  form.append('file', file);
  const res = await apiFetch(`${ADMIN}/authors/${encodeURIComponent(authorId)}/photo`, { method: 'POST', body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = String(data?.error || '');
    throw new Error(PHOTO_ERRORS[code] || code.replace(/^PHOTO_TOO_SMALL: /, '') || 'Could not upload the photo');
  }
  return { photo_url: data.photo_url };
};

export const removeAuthorPhoto = (authorId: string) =>
  sendJson<{ photo_url: string }>(`${ADMIN}/authors/${encodeURIComponent(authorId)}/photo`, 'DELETE', undefined, 'Could not remove the photo');

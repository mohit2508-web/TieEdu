import { API_BASE_URL, apiFetch } from '@/lib/api';
import { getStoredCollegeId } from '@/lib/placementApi';

/**
 * Staff side of the prep portal: Network Control (/api/pp/admin, TiEEdu
 * admins) and the college TPO view (/api/pp/tpo). Both use the normal
 * tieedu.in / tpo.tieedu.in login, never a prep account.
 */
export async function ppStaff<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const h: Record<string, string> = {};
  const college = getStoredCollegeId();
  if (college) h['x-college-id'] = college;
  if (init.body !== undefined) h['Content-Type'] = 'application/json';
  const res = await apiFetch(`${API_BASE_URL}/pp${path}`, {
    method: init.method || (init.body !== undefined ? 'POST' : 'GET'),
    headers: h,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    credentials: 'include',
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(data?.error || `Request failed (${res.status})`), { status: res.status, code: data?.code });
  return data as T;
}

/** A private image (student photo) as an object URL; null when there is none. */
export async function ppStaffImage(path: string): Promise<string | null> {
  const h: Record<string, string> = {};
  const college = getStoredCollegeId();
  if (college) h['x-college-id'] = college;
  const res = await apiFetch(`${API_BASE_URL}/pp${path}`, { headers: h, credentials: 'include' });
  if (!res.ok) return null;
  return URL.createObjectURL(await res.blob());
}

export const PREP_PORTAL_URL = (process.env.NEXT_PUBLIC_PREP_PORTAL_URL || 'https://prep.tieedu.in').replace(/\/+$/, '');
export const inviteLink = (token: string) => `${PREP_PORTAL_URL}/set-password?token=${encodeURIComponent(token)}`;
export const rupees = (paise: number | null | undefined) => (paise == null ? '—' : `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`);

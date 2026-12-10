import { API_BASE_URL } from './assetUrl';

/**
 * prep.tieedu.in API client. The session is an httpOnly cookie scoped to
 * /api/pp (separate from the tieedu.in login), so every call sends cookies and
 * nothing is kept in localStorage.
 */
export class PpApiError extends Error {
  constructor(public status: number, message: string, public code?: string, public body?: any) {
    super(message);
  }
}

export async function pp<T = any>(path: string, init: { method?: string; body?: any } = {}): Promise<T> {
  const res = await fetch(`${API_BASE_URL}/pp${path}`, {
    method: init.method || (init.body ? 'POST' : 'GET'),
    credentials: 'include',
    headers: init.body ? { 'Content-Type': 'application/json' } : undefined,
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new PpApiError(res.status, data?.error || `Request failed (${res.status})`, data?.code, data);
  return data as T;
}

/** For admin (Network Control) calls that use the tieedu.in admin login. */
export { apiFetch } from './api';

export const rupees = (paise: number | null | undefined) =>
  paise == null ? '—' : `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

export interface PpProgrammeRef { slug: string; name: string; company: string; active: boolean; valid_until: string; source: string }

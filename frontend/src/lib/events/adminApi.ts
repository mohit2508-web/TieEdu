import { apiFetch, API_BASE_URL } from '@/lib/api';
import { shrinkPhoto } from '@/lib/storeApi';
import type { TieEvent } from './content';

/** Admin → Events (backend routes/events.routes.ts). */
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(`${API_BASE_URL}${path}`, init);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || `Request failed (${res.status})`);
  return body as T;
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const fetchEventsAdmin = () => call<{ events: TieEvent[] }>('/admin/events');
export const createEvent = (ev: Partial<TieEvent>) => call<{ event: TieEvent }>('/admin/events', json('POST', ev));
export const updateEvent = (slug: string, ev: Partial<TieEvent>) => call<{ event: TieEvent }>(`/admin/events/${encodeURIComponent(slug)}`, json('PUT', ev));
export const removeEvent = (slug: string) => call<{ ok: true }>(`/admin/events/${encodeURIComponent(slug)}`, { method: 'DELETE' });

/** Photos are shrunk in the browser (≤1600 px WebP) before upload. */
export async function uploadEventPhoto(file: File): Promise<string> {
  const fd = new FormData();
  fd.append('file', await shrinkPhoto(file));
  return (await call<{ url: string }>('/admin/events/media', { method: 'POST', body: fd })).url;
}

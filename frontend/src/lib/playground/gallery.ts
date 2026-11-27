/** Agent Gallery client (plan §17, phase D). */

import { apiFetch, API_BASE_URL } from '@/lib/api';
import type { KidAgent, PublicGalleryItem } from '@/lib/agentkit';

const BASE = `${API_BASE_URL}/gallery`;

async function json<T>(r: Response): Promise<T> {
  if (r.status === 204) return undefined as T;
  const b = await r.json().catch(() => null);
  if (!r.ok) throw new Error(b?.error || `Request failed (${r.status})`);
  return b as T;
}

export type GalleryItem = PublicGalleryItem;
export interface MyGalleryItem extends GalleryItem {
  status: 'pending' | 'published' | 'rejected';
  reject_reason: string | null;
  source_id: string;
}

export const listGallery = (o: { world?: string; sort?: 'new' | 'popular'; q?: string } = {}) => {
  const p = new URLSearchParams();
  if (o.world) p.set('world', o.world);
  if (o.sort) p.set('sort', o.sort);
  if (o.q) p.set('q', o.q);
  return fetch(`${BASE}?${p}`).then((r) => json<{ items: GalleryItem[] }>(r)).then((b) => b.items);
};
export const getGalleryItem = (id: string) => fetch(`${BASE}/${encodeURIComponent(id)}`).then((r) => json<{ item: GalleryItem }>(r)).then((b) => b.item);
export const myGallery = () => apiFetch(`${BASE}/mine`).then((r) => json<{ items: MyGalleryItem[] }>(r)).then((b) => b.items);

export const publishAgent = (a: KidAgent, extra: { title: string; tagline: string; creator_name: string }) =>
  apiFetch(BASE, { method: 'POST', body: JSON.stringify({ source_id: a.id, emoji: a.emoji, tint: a.tint, world: a.world, workspace: a.workspace, ...extra }) })
    .then((r) => json<{ item: MyGalleryItem }>(r))
    .then((b) => b.item);
export const unpublish = (id: string) => apiFetch(`${BASE}/${id}`, { method: 'DELETE' }).then((r) => json<void>(r));
export const likeItem = (id: string) => apiFetch(`${BASE}/${id}/like`, { method: 'POST', body: '{}' }).then((r) => json<{ liked: boolean; likes: number }>(r));
export const countRemix = (id: string) => fetch(`${BASE}/${id}/remix`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then((r) => json<{ item: GalleryItem }>(r));
export const reportItem = (id: string) => fetch(`${BASE}/${id}/report`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then((r) => json<{ reported: boolean }>(r));

// ---- admin ----
export interface QueueItem extends MyGalleryItem {
  flags: string[];
  reports: number;
}
export const reviewQueue = () => apiFetch(`${BASE}/admin/queue`).then((r) => json<{ items: QueueItem[] }>(r)).then((b) => b.items);
export const reviewGalleryItem = (id: string, approve: boolean, reason?: string) => apiFetch(`${BASE}/admin/${id}/review`, { method: 'POST', body: JSON.stringify({ approve, reason }) }).then((r) => json<{ item: MyGalleryItem }>(r));

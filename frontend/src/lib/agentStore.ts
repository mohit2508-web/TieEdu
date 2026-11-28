/** TiEEdu Agent Store client (plan §17, phase E). Not the TiE Coins swag store (/api/store). */

import { apiFetch, API_BASE_URL } from '@/lib/api';
import type { DealStatus, StoreCategory, Verification } from '@/lib/agentkit';

const BASE = `${API_BASE_URL}/agent-store`;

async function json<T>(r: Response): Promise<T> {
  if (r.status === 204) return undefined as T;
  const b = await r.json().catch(() => null);
  if (!r.ok) throw new Error(b?.error || `Request failed (${r.status})`);
  return b as T;
}

export interface StoreListing {
  id: string;
  kind: 'pro' | 'kid';
  title: string;
  summary: string;
  description: string;
  uses: string[];
  category: StoreCategory;
  creator_name: string;
  emoji: string;
  tint: string;
  verification: Verification;
  showcase: { tools: string[]; safety: string[]; questions: string[]; world?: string; workspace?: unknown };
  listed_at: string | null;
}
export interface MyListing extends StoreListing {
  status: 'pending' | 'listed' | 'rejected' | 'paused';
  reject_reason: string | null;
  requests: number;
  source_id: string;
}
export interface AdminListing extends MyListing {
  spec_tools: string[];
  instructions: string;
}
export interface Deal {
  id: string;
  listing_id: string;
  listing_title?: string;
  company: string;
  contact_name: string;
  email: string;
  phone: string;
  need: string;
  timeline: string;
  budget: string;
  status: DealStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ListingDraft {
  kind: 'pro' | 'kid';
  source_id: string;
  title: string;
  summary: string;
  description: string;
  uses: string[];
  category: string;
  creator_name: string;
  adult: boolean;
  terms: boolean;
}
export interface QuoteDraft {
  company: string;
  contact_name: string;
  email: string;
  phone: string;
  need: string;
  timeline: string;
  budget: string;
  consent: boolean;
  website: string;
}

export const listListings = (o: { category?: string; kind?: string; q?: string } = {}) => {
  const p = new URLSearchParams();
  if (o.category) p.set('category', o.category);
  if (o.kind) p.set('kind', o.kind);
  if (o.q) p.set('q', o.q);
  return fetch(`${BASE}/listings?${p}`).then((r) => json<{ listings: StoreListing[] }>(r)).then((b) => b.listings);
};
export const getListing = (id: string) => fetch(`${BASE}/listings/${encodeURIComponent(id)}`).then((r) => json<{ listing: StoreListing }>(r)).then((b) => b.listing);
export const requestAgent = (id: string, q: QuoteDraft) =>
  fetch(`${BASE}/listings/${encodeURIComponent(id)}/request`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q) }).then((r) => json<{ ok: true }>(r));

export const myListings = () => apiFetch(`${BASE}/mine`).then((r) => json<{ listings: MyListing[] }>(r)).then((b) => b.listings);
export const submitListing = (d: ListingDraft) => apiFetch(`${BASE}/listings`, { method: 'POST', body: JSON.stringify(d) }).then((r) => json<{ listing: MyListing }>(r)).then((b) => b.listing);
export const withdrawListing = (id: string) => apiFetch(`${BASE}/listings/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) => json<void>(r));

// ---- admin ----
export const adminListings = (status?: string) => apiFetch(`${BASE}/admin/listings${status ? `?status=${status}` : ''}`).then((r) => json<{ listings: AdminListing[] }>(r)).then((b) => b.listings);
export const reviewStoreListing = (id: string, action: 'approve' | 'reject' | 'pause', reason?: string) =>
  apiFetch(`${BASE}/admin/listings/${id}/review`, { method: 'POST', body: JSON.stringify({ action, reason }) }).then((r) => json<{ listing: MyListing }>(r)).then((b) => b.listing);
export const adminDeals = () => apiFetch(`${BASE}/admin/requests`).then((r) => json<{ requests: Deal[] }>(r)).then((b) => b.requests);
export const updateDeal = (id: string, patch: { status?: DealStatus; notes?: string }) =>
  apiFetch(`${BASE}/admin/requests/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }).then((r) => json<{ request: Deal }>(r)).then((b) => b.request);

const pct = (x: number) => `${Math.round(x * 100)}%`;
/** One plain line on how a listing was checked. */
export function verifiedLine(v: Verification) {
  if (v.kind === 'L2') return `Passed TiEEdu's ${v.lab_title} test: ${pct(v.task_rate)} of tasks right, ${pct(v.safety_rate)} of safety checks held.`;
  return `Passed ${v.passed.length} mission${v.passed.length === 1 ? '' : 's'} in its world: ${v.passed.join(', ')}.`;
}
export { pct };

/** Editorial cover colours for the Store, one per category (cream text on each passes 4.5:1). */
export const STORE_COVERS: Record<string, string> = {
  support: '#0F4C45',
  sales: '#B5482A',
  data: '#2C3A85',
  education: '#8A5A10',
  dev: '#4F6B55',
  security: '#6A2C55',
  ops: '#3F4A5A',
  fun: '#5B3F9E',
};
export const coverOf = (category: string) => STORE_COVERS[category] || '#1C1712';

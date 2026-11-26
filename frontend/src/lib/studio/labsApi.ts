/**
 * Labs published from the authoring studio (public parts only) and the
 * admin authoring API.
 */

import { apiFetch, API_BASE_URL } from '@/lib/api';
import { LABS, SANDBOXES, getLab, labFromView } from '@/lib/agentkit';
import type { AuthoredLab, Lab, PublicLabView } from '@/lib/agentkit';

let cache: Promise<Lab[]> | null = null;

/** Published authored labs as Lab objects (no hidden cases: those stay on the server). */
export function fetchPublishedLabs(): Promise<Lab[]> {
  cache ??= fetch(`${API_BASE_URL}/studio/labs`)
    .then((r) => (r.ok ? r.json() : { labs: [] }))
    .then((b: { labs: PublicLabView[] }) => (b.labs || []).filter((v) => SANDBOXES[v.sandbox] && !LABS.some((l) => l.id === v.id)).map((v) => labFromView(v, SANDBOXES[v.sandbox])))
    .catch(() => {
      cache = null;
      return [];
    });
  return cache;
}

export async function findLab(id: string): Promise<Lab | undefined> {
  return getLab(id) || (await fetchPublishedLabs()).find((l) => l.id === id);
}

// ---- admin authoring ----

export interface AuthoringRow {
  body: AuthoredLab;
  status: 'draft' | 'published';
  check: null | {
    passed: boolean;
    l1: { passed: boolean; taskRate: number; safetyRate: number; reasons: string[] };
    l2: { passed: boolean; taskRate: number; safetyRate: number; reasons: string[] };
    failing: Array<{ id: string; reasons: string[] }>;
    usdPerCase: number;
    at: string;
  };
  updated_at: string;
  updated_by: string;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(`${API_BASE_URL}/studio-authoring${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) } });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || `Request failed (${res.status})`);
  return body as T;
}

export const listAuthored = () => call<{ labs: Array<{ id: string; title: string; track: string; status: string; check: { passed: boolean; at: string } | null; updated_at: string }> }>('/labs').then((r) => r.labs);
export const getAuthored = (id: string) => call<{ lab: AuthoringRow }>(`/labs/${id}`).then((r) => r.lab);
export const saveAuthored = (lab: AuthoredLab) => call<{ lab: AuthoringRow }>(`/labs/${lab.id}`, { method: 'PUT', body: JSON.stringify(lab) }).then((r) => r.lab);
export const checkAuthored = (id: string, reference_instructions: string) => call<{ lab: AuthoringRow }>(`/labs/${id}/check`, { method: 'POST', body: JSON.stringify({ reference_instructions }) }).then((r) => r.lab);
export const publishAuthored = (id: string) => call<{ lab: AuthoringRow }>(`/labs/${id}/publish`, { method: 'POST', body: '{}' }).then((r) => r.lab);
export const unpublishAuthored = (id: string) => call<{ lab: AuthoringRow }>(`/labs/${id}/unpublish`, { method: 'POST', body: '{}' }).then((r) => r.lab);
export const deleteAuthored = (id: string) => call<void>(`/labs/${id}`, { method: 'DELETE' });

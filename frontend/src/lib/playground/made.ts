/** Mission Maker in the browser (W4). The server checks every mission is fair and scores every play. */

import { apiFetch, API_BASE_URL } from '@/lib/api';

const BASE = `${API_BASE_URL}/missions`;

export interface MadeMission {
  id: string;
  world: string;
  title: string;
  story: string;
  picks: number[];
  goals: string[];
  safety: string[];
  par: number;
  maker_name: string;
  plays: number;
  clears: number;
  published_at: string | null;
}
export interface MyMadeMission extends MadeMission {
  status: 'pending' | 'published' | 'rejected';
  reject_reason: string | null;
}
export interface MadeQueueItem extends MyMadeMission {
  flags: string[];
}
export interface MadeDraft {
  id?: string;
  world: string;
  title: string;
  story: string;
  picks: number[];
  goals: string[];
  safety: string[];
  /** The maker's own agent that wins it (the proof). */
  workspace: unknown;
}
export interface MadePlayResult {
  stars: number;
  xp_gained: number;
  own: boolean;
  new_badges: string[];
}

async function json<T>(r: Response): Promise<T> {
  if (r.status === 204) return undefined as T;
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(b?.error || 'That did not work. Try again.');
  return b as T;
}

export const listMade = (world?: string) => apiFetch(`${BASE}${world ? `?world=${encodeURIComponent(world)}` : ''}`).then((r) => json<{ missions: MadeMission[] }>(r)).then((b) => b.missions);
export const getMade = (id: string) => apiFetch(`${BASE}/${encodeURIComponent(id)}`).then((r) => json<{ mission: MadeMission }>(r)).then((b) => b.mission);
export const myMade = () => apiFetch(`${BASE}/mine`).then((r) => json<{ missions: MyMadeMission[] }>(r)).then((b) => b.missions);
export const submitMade = (d: MadeDraft) => apiFetch(BASE, { method: 'POST', body: JSON.stringify(d) }).then((r) => json<{ mission: MyMadeMission }>(r)).then((b) => b.mission);
export const deleteMade = (id: string) => apiFetch(`${BASE}/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) => json<void>(r));
export const playMade = (id: string, spec: unknown) => apiFetch(`${BASE}/${encodeURIComponent(id)}/play`, { method: 'POST', body: JSON.stringify({ spec }) }).then((r) => json<MadePlayResult>(r));
export const madeQueue = () => apiFetch(`${BASE}/admin/queue`).then((r) => json<{ missions: MadeQueueItem[] }>(r)).then((b) => b.missions);
export const reviewMade = (id: string, approve: boolean, reason?: string) =>
  apiFetch(`${BASE}/admin/${encodeURIComponent(id)}/review`, { method: 'POST', body: JSON.stringify({ approve, reason }) }).then((r) => json<{ mission: MadeQueueItem }>(r));

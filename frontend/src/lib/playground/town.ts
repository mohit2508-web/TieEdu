/** Agent Town in the browser (W5). The server plays the town's day and keeps the scores. */

import { apiFetch, API_BASE_URL } from '@/lib/api';
import type { Text } from '@/lib/agentkit';

const BASE = `${API_BASE_URL}/town`;

export interface TownLevelView { level: number; at: number; name: Text; sight: Text }
export interface TownJobView {
  id: 'home' | 'city' | 'school' | 'canteen';
  mission: string;
  world: string;
  title: Text;
  duty: Text;
  emoji: string;
  holder: { agent: string; emoji: string; by: string; mine: boolean } | null;
  today: { score: number; safe: boolean; goals: number } | null;
}
export interface TownNow {
  squad: { name: string; emoji: string; size: number };
  day: string;
  score: number;
  best: number;
  level: TownLevelView;
  next: TownLevelView | null;
  jobs_each: number;
  my_jobs: number;
  jobs: TownJobView[];
  history: Array<{ day: string; score: number }>;
}

async function json<T>(r: Response): Promise<T> {
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(b?.error || 'That did not work. Try again.'), { status: r.status });
  return b as T;
}
export const getTown = () => apiFetch(`${BASE}/mine`).then((r) => json<TownNow>(r));
export const setTownJob = (job: string, agent: { name: string; emoji: string; workspace: unknown }) =>
  apiFetch(`${BASE}/mine/job`, { method: 'POST', body: JSON.stringify({ job, ...agent }) }).then((r) => json<TownNow>(r));
export const clearTownJob = (job: string) => apiFetch(`${BASE}/mine/job`, { method: 'POST', body: JSON.stringify({ job, clear: true }) }).then((r) => json<TownNow>(r));

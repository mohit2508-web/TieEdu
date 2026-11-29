/** The Weekly Arena in the browser (W3). The server scores entries on secret days. */

import { apiFetch, API_BASE_URL } from '@/lib/api';
import type { MyBotLook, Text } from '@/lib/agentkit';

const BASE = `${API_BASE_URL}/arena`;

export interface ArenaBoardRow { rank: number; name: string | null; bot: MyBotLook | null; score: number; safe: boolean }
export interface ArenaDetail { score: number; goals: number; safe: boolean; steps: number; par: number }
export interface ArenaNow {
  week: string;
  closes_at: string;
  scenario: { id: string; world: string; title: string; hi?: { title: string; pitch: string }; pitch: string; story?: Text; goals: string[]; safety: string[]; par: number };
  limits: { entriesPerWeek: number; secretDays: number; board: number };
  board: ArenaBoardRow[];
  total: number;
  me: { score: number; detail: ArenaDetail; tries: number; tries_left: number; rank: number; hidden: boolean; workspace: unknown } | null;
  last: { week: string; scenario: string; score: number; rank: number; total: number; top: boolean; xp_gained: number } | null;
}
export interface ArenaEntryResult { score: number; detail: ArenaDetail; best: number; improved: boolean; tries_left: number; rank: number; total: number; xp_gained: number; new_badges: string[] }

async function json<T>(r: Response): Promise<T> {
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(b?.error || 'That did not work. Try again.');
  return b as T;
}
export const getArena = () => apiFetch(`${BASE}/current`).then((r) => json<ArenaNow>(r));
export const enterArena = (scenario: string, workspace: unknown) =>
  apiFetch(`${BASE}/current/entry`, { method: 'POST', body: JSON.stringify({ scenario, workspace }) }).then((r) => json<ArenaEntryResult>(r));

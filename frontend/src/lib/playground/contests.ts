/** Team Arena and Agent Jam in the browser (W5). Squads enter; the server scores on secret days. */

import { apiFetch, API_BASE_URL } from '@/lib/api';
import type { Text } from '@/lib/agentkit';

const BASE = `${API_BASE_URL}/contests`;

export interface ContestScenarioView {
  id: string;
  world: string;
  title: string;
  hi?: { title: string; pitch: string };
  pitch: string;
  story?: Text;
  goals: string[];
  safety: string[];
  par: number;
  team: Array<{ name: string; emoji: string; role: Text }>;
}
export interface ContestBoardRow { rank: number; name: string; emoji: string; score: number; safe: boolean; members: number }
export interface ContestDetail { score: number; goals: number; safe: boolean; steps: number; par: number }
export interface ContestMine { score: number; detail: ContestDetail; tries: number; tries_left: number; rank: number; total: number }
export interface ContestLimits { entries: number; secretDays: number; board: number; showcase: number; top: number }
export interface TeamArenaNow {
  week: string;
  closes_at: string;
  scenario: ContestScenarioView;
  limits: ContestLimits;
  board: ContestBoardRow[];
  total: number;
  squad: { name: string; emoji: string } | null;
  mine: ContestMine | null;
  last: { week: string; scenario: string; score: number; rank: number; total: number; top: boolean } | null;
}
export interface JamNow {
  month: string;
  state: 'soon' | 'open';
  opens_at: string;
  closes_at: string;
  scenario: ContestScenarioView | null;
  limits: ContestLimits;
  board: ContestBoardRow[];
  total: number;
  squad: { name: string; emoji: string } | null;
  mine: ContestMine | null;
  showcase: Array<{ month: string; scenario: string; winners: Array<{ rank: number; name: string; emoji: string; score: number; members: number }> }>;
}
export interface ContestEntryResult { score: number; detail: ContestDetail; best: number; improved: boolean; tries_left: number; rank: number; total: number; xp_gained: number; new_badges: string[] }
export interface ContestTeam {
  scenario: string;
  members: Array<{ name: string; workspace: unknown }>;
  routes: Array<{ on: string; to: string }>;
}

async function json<T>(r: Response): Promise<T> {
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(b?.error || 'That did not work. Try again.');
  return b as T;
}
export const getTeamArena = () => apiFetch(`${BASE}/team-arena`).then((r) => json<TeamArenaNow>(r));
export const getJam = () => apiFetch(`${BASE}/jam`).then((r) => json<JamNow>(r));
export const enterContest = (kind: 'tarena' | 'jam', team: ContestTeam) =>
  apiFetch(`${BASE}/${kind === 'tarena' ? 'team-arena' : 'jam'}/entry`, { method: 'POST', body: JSON.stringify(team) }).then((r) => json<ContestEntryResult>(r));

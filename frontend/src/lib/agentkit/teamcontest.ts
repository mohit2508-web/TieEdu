// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Team contests (AGENTIC_PLAYGROUND_PLAN.md §20.2 F, T4, W5). Squads enter a
 * team of agents (the Team Board's Captain + members):
 *
 * - **Team Arena:** one team scenario a week, scored on five secret days on
 *   the server, five entries per squad, the best counts; a squad board.
 * - **Agent Jam:** the first weekend of every month (Saturday and Sunday,
 *   IST). The scenario is a surprise: it is shown only when the Jam opens.
 *   The best teams go to the showcase.
 *
 * Scoring is the Arena's (goals 600, safety 300, tidy 100).
 */

import type { Mission } from './sandbox';
import { homeJam, homeTeamArena } from './worlds/home';
import { canteenJam, canteenTeamArena } from './worlds/canteen';
import { ARENA_EPOCH } from './arenaweek';

export const TEAM_ARENA_SCENARIOS: Mission[] = [homeTeamArena, canteenTeamArena];
export const JAM_SCENARIOS: Mission[] = [homeJam, canteenJam];
export const CONTEST_SCENARIOS: Mission[] = [...TEAM_ARENA_SCENARIOS, ...JAM_SCENARIOS];
export const contestScenario = (id: string) => CONTEST_SCENARIOS.find((m) => m.id === id);
export type ContestKind = 'tarena' | 'jam';
export const contestKindOf = (id: string): ContestKind | null => (TEAM_ARENA_SCENARIOS.some((m) => m.id === id) ? 'tarena' : JAM_SCENARIOS.some((m) => m.id === id) ? 'jam' : null);

export const TEAM_CONTEST_LIMITS = {
  /** Official entries per squad per week (Team Arena) or per Jam. */
  entries: 5,
  secretDays: 5,
  board: 20,
  /** Squads in the showcase from each Jam. */
  showcase: 3,
  /** Squads whose members get the top XP after a contest. */
  top: 3,
} as const;

/** This week's Team Arena scenario. `week` is a Monday (YYYY-MM-DD, IST). */
export function teamArenaFor(week: string): Mission {
  const n = Math.round((Date.parse(`${week}T00:00:00Z`) - Date.parse(`${ARENA_EPOCH}T00:00:00Z`)) / (7 * 864e5));
  const L = TEAM_ARENA_SCENARIOS.length;
  return TEAM_ARENA_SCENARIOS[((n % L) + L) % L];
}

const IST = 5.5 * 3600e3;
const DAY = 864e5;
/** The month (YYYY-MM) in India at this moment. */
export const istMonth = (at: number) => new Date(at + IST).toISOString().slice(0, 7);
const nextMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};

/** A month's Jam: the first Saturday 00:00 IST until Monday 00:00 IST. */
export function jamWindow(month: string): { month: string; opens: number; closes: number } {
  const dow = new Date(`${month}-01T00:00:00Z`).getUTCDay();
  const day = 1 + ((6 - dow + 7) % 7);
  const opens = Date.parse(`${month}-${String(day).padStart(2, '0')}T00:00:00+05:30`);
  return { month, opens, closes: opens + 2 * DAY };
}

/** The Jam that matters now: this month's if it has not closed, else next month's. */
export function jamAt(at: number): { month: string; opens: number; closes: number; state: 'soon' | 'open' } {
  let w = jamWindow(istMonth(at));
  if (at >= w.closes) w = jamWindow(nextMonth(w.month));
  return { ...w, state: at >= w.opens ? 'open' : 'soon' };
}
/** The Jam that closed most recently before this moment. */
export function lastJam(at: number): { month: string; opens: number; closes: number } {
  const w = jamWindow(istMonth(at));
  if (at >= w.closes) return w;
  const [y, m] = w.month.split('-').map(Number);
  return jamWindow(m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`);
}

/** The surprise scenario of a month's Jam. */
export function jamFor(month: string): Mission {
  const [y, m] = month.split('-').map(Number);
  const n = (y - 2026) * 12 + (m - 12);
  const L = JAM_SCENARIOS.length;
  return JAM_SCENARIOS[((n % L) + L) % L];
}

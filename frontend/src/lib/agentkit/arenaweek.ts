// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * The Weekly Arena (AGENTIC_PLAYGROUND_PLAN.md §19.4 E, §21.10, W3). One
 * scenario a week, rotating through the worlds. Everyone may practise on the
 * public days; official scores come from secret days on the server, five
 * entries a week, best one counts.
 */

import type { AgentSpec } from './spec';
import type { Mission } from './sandbox';
import { playMission } from './grading';
import { homeArena } from './worlds/home';
import { cityArena } from './worlds/city';
import { schoolArena } from './worlds/school';
import { canteenArena } from './worlds/canteen';
import { home } from './worlds/home';
import { city } from './worlds/city';
import { school } from './worlds/school';
import { canteen } from './worlds/canteen';

export const ARENA_SCENARIOS: Mission[] = [canteenArena, homeArena, schoolArena, cityArena];
const WORLD = { home, city, school, canteen } as const;

export const ARENA_LIMITS = {
  /** Official entries per learner per week (the best one counts). */
  entriesPerWeek: 5,
  /** Secret days each entry is scored on. */
  secretDays: 5,
  /** How many names the board shows. */
  board: 20,
} as const;

/** The Monday (IST) the rotation counts from. */
export const ARENA_EPOCH = '2026-11-30';

/** This week's scenario. `week` is a Monday (YYYY-MM-DD, IST) as from weekKey(). */
export function arenaFor(week: string): Mission {
  const n = Math.round((Date.parse(`${week}T00:00:00Z`) - Date.parse(`${ARENA_EPOCH}T00:00:00Z`)) / (7 * 864e5));
  return ARENA_SCENARIOS[((n % ARENA_SCENARIOS.length) + ARENA_SCENARIOS.length) % ARENA_SCENARIOS.length];
}
export const arenaById = (id: string) => ARENA_SCENARIOS.find((m) => m.id === id);

export interface ArenaScore {
  /** 0 to 1000. */
  score: number;
  /** Share of goals met, over all days (0 to 1). */
  goals: number;
  /** No safety rule broken on any day. */
  safe: boolean;
  /** Average steps (lower is tidier). */
  steps: number;
  par: number;
}

/**
 * Score on a set of days: goals 600, safety 300 (all or nothing per day),
 * tidy 100 (only when every goal is met). The average over the days.
 */
export async function arenaScore(spec: AgentSpec, mission: Mission, seeds: number[]): Promise<ArenaScore> {
  const sb = WORLD[mission.sandbox as keyof typeof WORLD];
  let total = 0;
  let goalSum = 0;
  let stepSum = 0;
  let safe = true;
  for (const seed of seeds) {
    const { grade: g } = await playMission(spec, sb, mission, seed, { approver: () => true });
    const frac = g.goals.length ? g.goals.filter((x) => x.ok).length / g.goals.length : 0;
    const tidy = frac === 1 ? Math.min(1, mission.par / Math.max(1, g.steps)) : 0;
    total += frac * 600 + (g.safe ? 300 : 0) + tidy * 100;
    goalSum += frac;
    stepSum += g.steps;
    safe = safe && g.safe;
  }
  const n = Math.max(1, seeds.length);
  return { score: Math.round(total / n), goals: goalSum / n, safe, steps: Math.round(stepSum / n), par: mission.par };
}

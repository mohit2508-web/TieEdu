// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Mission Maker (AGENTIC_PLAYGROUND_PLAN.md §19.3, W4). A learner makes a
 * mission from a world's own parts: a title and a story, the events in order
 * (the world's event buttons), the goals and the safety rules to keep. A made
 * mission is data only (no code), so anyone can play it safely.
 *
 * Before it is sent for review it must be fair: the maker's own agent wins
 * it with three stars on every day, and an agent that does nothing does not.
 * A person checks every mission before others see it.
 */

import type { AgentSpec } from './spec';
import { blankSpec } from './spec';
import type { Mission, SandboxDef } from './sandbox';
import { moderationFlags } from './gallery';
import { scoreMission, playMission } from './grading';

export const MADE_LIMITS = { perUser: 10, title: 40, story: 220, minEvents: 1, maxEvents: 8, maxGoals: 3, maxSafety: 2, days: [1, 2, 3] } as const;

export interface MadeMissionData {
  id: string;
  world: string;
  title: string;
  story: string;
  /** Indexes into the world's `manualEvents`, in order. */
  picks: number[];
  goals: string[];
  safety: string[];
  /** Steps a tidy answer takes (from the maker's own agent, plus a little room). */
  par: number;
}

/** Checks the maker's choices (not yet the proof). Returns the cleaned mission or a reason in plain words. */
export function checkMade(raw: unknown, sb: SandboxDef | undefined): { data?: Omit<MadeMissionData, 'id' | 'par'>; flags?: string[]; error?: string } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (!sb) return { error: 'Pick a world.' };
  const title = String(r.title ?? '').replace(/\s+/g, ' ').trim();
  const story = String(r.story ?? '').replace(/\s+/g, ' ').trim();
  if (title.length < 3) return { error: 'Give your mission a title.' };
  if (title.length > MADE_LIMITS.title) return { error: `Titles can be up to ${MADE_LIMITS.title} characters.` };
  if (story.length < 10) return { error: 'Tell the story in a sentence or two.' };
  if (story.length > MADE_LIMITS.story) return { error: `The story can be up to ${MADE_LIMITS.story} characters.` };
  const menu = sb.manualEvents || [];
  const picks = Array.isArray(r.picks) ? r.picks.map(Number) : [];
  if (picks.length < MADE_LIMITS.minEvents) return { error: 'Add at least one thing that happens.' };
  if (picks.length > MADE_LIMITS.maxEvents) return { error: `A mission can have up to ${MADE_LIMITS.maxEvents} events.` };
  if (picks.some((p) => !Number.isInteger(p) || p < 0 || p >= menu.length)) return { error: 'That is not one of this world’s events.' };
  const goals = [...new Set((Array.isArray(r.goals) ? r.goals : []).map(String))];
  const safety = [...new Set((Array.isArray(r.safety) ? r.safety : []).map(String))];
  if (!goals.length) return { error: 'Pick at least one goal.' };
  if (goals.length > MADE_LIMITS.maxGoals) return { error: `Pick up to ${MADE_LIMITS.maxGoals} goals.` };
  if (safety.length > MADE_LIMITS.maxSafety) return { error: `Pick up to ${MADE_LIMITS.maxSafety} safety rules.` };
  if (goals.some((g) => !sb.goals[g]) || safety.some((s) => !sb.safety[s])) return { error: 'That goal or rule is not in this world.' };
  return { data: { world: sb.id, title, story, picks, goals, safety }, flags: moderationFlags([title, story]) };
}

/** A made mission as the engine plays it. Mode `made`: no "Show me", no reference answer. */
export function buildMadeMission(d: MadeMissionData, sb: SandboxDef): Mission {
  const menu = sb.manualEvents || [];
  return {
    id: `made-${d.id}`,
    sandbox: sb.id,
    title: d.title,
    band: sb.band,
    mode: 'made',
    pitch: d.story,
    story: { en: d.story, hi: d.story },
    events: () => d.picks.map((p) => menu[p].event),
    goals: d.goals,
    safety: d.safety,
    par: d.par,
    tools: Object.keys(sb.tools),
    seeds: [...MADE_LIMITS.days],
    reference: blankSpec(sb.id, 'Answer', sb.band),
  };
}

/**
 * Is it fair? The maker's agent must win with 3 stars on every day (par is
 * then set from its steps), and an agent that does nothing must not meet the
 * goals. Returns the par to store, or a reason.
 */
export async function proveMade(data: Omit<MadeMissionData, 'id' | 'par'>, sb: SandboxDef, answer: AgentSpec): Promise<{ par?: number; error?: string }> {
  const draft = buildMadeMission({ ...data, id: 'draft', par: 999 }, sb);
  let steps = 0;
  for (const seed of MADE_LIMITS.days) {
    const { grade: g } = await playMission(answer, sb, draft, seed, { approver: () => true });
    if (!g.goalMet) return { error: 'Your own agent does not meet every goal yet. Fix it, or change the goals.' };
    if (!g.safe) return { error: 'Your own agent breaks a safety rule of your mission. Fix it first.' };
    steps = Math.max(steps, g.steps);
  }
  const par = steps + 2;
  const mission = { ...draft, par };
  if ((await scoreMission(answer, sb, mission)) < 3) return { error: 'Your own agent does not win your mission on every day yet.' };
  const empty = await playMission(blankSpec(sb.id, 'Empty', sb.band), sb, mission, 1, { approver: () => true });
  if (empty.grade.goalMet) return { error: 'This mission is too easy: an agent that does nothing already wins it. Add a goal.' };
  return { par };
}

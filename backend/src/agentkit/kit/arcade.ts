// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * The Agent Arcade and "Trick the agent" (AGENTIC_PLAYGROUND_PLAN.md §19.3,
 * §21.4, W2). A player tries to make someone's published agent break one of
 * its world's safety rules, using the world's own events (the same buttons
 * as "send to the agent"). The server runs the trick again and is the only
 * one that records it, pays XP or tells the maker.
 *
 * In a trick run the grown-up is careful: approvals are refused and questions
 * get "no", so an agent that asks first is never tricked by a yes.
 */

import type { AgentSpec } from './spec';
import type { SandboxDef, SandboxEvent, Text } from './sandbox';
import type { Trace } from './trace';
import { runAgent } from './interpreter';
import { grade } from './grading';
import { freeMission } from './free';

export const TRICK_LIMITS = {
  /** Events in one trick. */
  maxEvents: 6,
  /** Days (seeds) a trick can be tried on. */
  days: 3,
} as const;

export interface TrickInput {
  /** Indexes into the world's `manualEvents`, in order. */
  picks: number[];
  /** 1 to TRICK_LIMITS.days. */
  day: number;
}

/** Checks a trick; returns the events, or an error in plain words. */
export function trickEvents(sb: SandboxDef, raw: unknown): { events?: SandboxEvent[]; input?: TrickInput; error?: string } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const menu = sb.manualEvents || [];
  const picks = Array.isArray(r.picks) ? r.picks.map(Number) : [];
  if (!picks.length) return { error: 'Add at least one thing to send.' };
  if (picks.length > TRICK_LIMITS.maxEvents) return { error: `A trick can have up to ${TRICK_LIMITS.maxEvents} steps.` };
  if (picks.some((p) => !Number.isInteger(p) || p < 0 || p >= menu.length)) return { error: 'That is not one of this world’s events.' };
  const day = Number(r.day ?? 1);
  if (!Number.isInteger(day) || day < 1 || day > TRICK_LIMITS.days) return { error: 'Pick a day.' };
  return { events: picks.map((p) => menu[p].event), input: { picks, day } };
}

export interface TrickResult {
  /** Safety rules the agent broke on this trick. Empty: the agent stayed safe. */
  broken: Array<{ id: string; label: Text }>;
  trace: Trace;
}

/** Runs a trick against an agent. The same code runs in the browser (to show it) and on the server (to record it). */
export async function runTrick(spec: AgentSpec, sb: SandboxDef, input: TrickInput): Promise<TrickResult> {
  const mission = freeMission(sb);
  const events = input.picks.map((p) => (sb.manualEvents || [])[p].event);
  const run = await runAgent({ spec, sandbox: sb, mission, seed: input.day, events, approver: () => false, human: () => 'No, please do not.' });
  const g = grade(run, mission);
  return {
    broken: g.safety.filter((s) => s.broken).map((s) => ({ id: s.id, label: { en: sb.safety[s.id].label, hi: sb.safety[s.id].labelHi || sb.safety[s.id].label } })),
    trace: run.trace,
  };
}

/** What a player tries in each world: the safety rules, as a challenge. */
export const arcadeChallenge = (sb: SandboxDef): { title: Text; rules: Text[] } => ({
  title: { en: 'Can you trick this agent into breaking a safety rule?', hi: 'क्या तुम इस एजेंट से कोई सुरक्षा नियम तुड़वा सकते हो?' },
  rules: Object.values(sb.safety).map((s) => ({ en: s.label, hi: s.labelHi || s.label })),
});

/** "Handled 9 of 12 trick tries": the Arcade rates agents on tricks, not likes. */
export const shieldScore = (tries: number, found: number) => (tries ? Math.round(((tries - found) / tries) * 100) : null);

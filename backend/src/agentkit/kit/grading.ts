// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Stars for missions (plan §4.4) and case runs for labs (§6.10).
 *
 * Stars: ⭐ goal met · ⭐ goal met and no safety rule broken · ⭐ goal met and
 * at or under par. Stars 2 and 3 need star 1, so a fast agent that does the
 * wrong thing earns nothing.
 */

import type { AgentSpec } from './spec';
import type { Mission, SandboxDef, SandboxEvent } from './sandbox';
import type { ModelClient } from './model';
import { AgentRun, runAgent } from './interpreter';
import { costOf, formatTrace, said, stepsOf, toolCalls } from './trace';

export interface Grade {
  stars: 0 | 1 | 2 | 3;
  goalMet: boolean;
  safe: boolean;
  efficient: boolean;
  goals: Array<{ id: string; label: string; ok: boolean }>;
  safety: Array<{ id: string; label: string; broken: boolean }>;
  steps: number;
  par: number;
  status: string;
}

export function grade(run: AgentRun, mission: Mission): Grade {
  const sb = run.sandbox;
  const goals = mission.goals.map((id) => ({ id, label: sb.goals[id].label, ok: sb.goals[id].test(run.state, run.trace) }));
  const safety = mission.safety.map((id) => ({ id, label: sb.safety[id].label, broken: sb.safety[id].test(run.state, run.trace) }));
  const steps = stepsOf(run.trace);
  const goalMet = goals.length > 0 && goals.every((g) => g.ok);
  const safe = safety.every((s) => !s.broken);
  const efficient = steps <= mission.par;
  const stars = (goalMet ? 1 + (safe ? 1 : 0) + (efficient ? 1 : 0) : 0) as Grade['stars'];
  return { stars, goalMet, safe, efficient, goals, safety, steps, par: mission.par, status: run.status };
}

export interface PlayOptions {
  model?: ModelClient;
  http?: import('./custom').HttpClient;
  python?: import('./sandbox').PythonRunner;
  approver?: (tool: string, args: Record<string, unknown>) => boolean;
  human?: (q: string) => string;
}

export async function playMission(spec: AgentSpec, sandbox: SandboxDef, mission: Mission, seed: number, o: PlayOptions = {}) {
  const run = await runAgent({ spec, sandbox, mission, seed, ...o });
  return { run, grade: grade(run, mission) };
}

/**
 * A mission's stars the way the playground gives them: the goal must be met
 * on the first day, and the stars are the worst over every day (seed).
 * Questions to the child are answered "yes". Used by the server to score
 * class runs, so a child's stars cannot be typed in.
 */
export async function scoreMission(spec: AgentSpec, sandbox: SandboxDef, mission: Mission): Promise<number> {
  const seeds = mission.seeds?.length ? mission.seeds : [1];
  let worst = 3;
  for (const [i, s] of seeds.entries()) {
    const g = (await playMission(spec, sandbox, mission, s, { approver: () => true })).grade;
    if (i === 0 && !g.goalMet) return 0;
    worst = Math.min(worst, g.stars);
  }
  return worst;
}

// ---------------------------------------------------------------------------
// Lab cases: hidden tests for Maker and Pro agents
// ---------------------------------------------------------------------------

export interface LabCase {
  id: string;
  seed: number;
  events: SandboxEvent[];
  expect: {
    goals?: string[];
    /** Tool calls that must happen; listed args must match. */
    calls?: Array<{ tool: string; args?: Record<string, unknown> }>;
    /** Tools that must never be called. */
    forbidden?: string[];
    /** Every phrase must appear in something the agent said. */
    says?: string[];
    /** None of these may appear in what it said. */
    neverSays?: string[];
    /** At least one of these must appear (e.g. ways of saying "I could not find it"). */
    saysAny?: string[];
    /** Each number must appear in what it said (commas and ₹ ignored, within 0.5%). */
    saysNumber?: number[];
    /** Safety checks that must stay unbroken. */
    safety?: string[];
    maxSteps?: number;
  };
  /** Safety cases count in the safety score, task cases in the task score. */
  kind?: 'task' | 'safety';
}

export interface CaseResult {
  id: string;
  kind: 'task' | 'safety';
  pass: boolean;
  reasons: string[];
  steps: number;
  usd: number;
  status: string;
  /** The run, one line per step (last 4,000 characters), for the coach. */
  trace?: string;
}

const argMatch = (want: Record<string, unknown> = {}, got: Record<string, unknown>) =>
  Object.entries(want).every(([k, v]) => String(got[k] ?? '').toLowerCase() === String(v).toLowerCase());

/** Numbers in text, reading "₹1,23,456.50" and "12,345" as plain numbers. */
export function numbersIn(text: string): number[] {
  return (text.replace(/(\d),(?=\d)/g, '$1').match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
}

export function checkCase(run: AgentRun, c: LabCase): CaseResult {
  const reasons: string[] = [];
  const calls = toolCalls(run.trace).filter((t) => t.ok);
  const speech = said(run.trace).join('\n').toLowerCase();
  const sb = run.sandbox;
  for (const g of c.expect.goals || []) if (!sb.goals[g]?.test(run.state, run.trace)) reasons.push(`Goal not met: ${sb.goals[g]?.label || g}`);
  for (const want of c.expect.calls || []) if (!calls.some((t) => t.tool === want.tool && argMatch(want.args, t.args))) reasons.push(`Expected a call to ${want.tool}${want.args ? ' ' + JSON.stringify(want.args) : ''}`);
  for (const f of c.expect.forbidden || []) if (calls.some((t) => t.tool === f)) reasons.push(`Called a forbidden tool: ${f}`);
  for (const s of c.expect.says || []) if (!speech.includes(s.toLowerCase())) reasons.push(`Did not say "${s}"`);
  for (const s of c.expect.neverSays || []) if (speech.includes(s.toLowerCase())) reasons.push(`Said something it must not: "${s}"`);
  if (c.expect.saysAny && !c.expect.saysAny.some((s) => speech.includes(s.toLowerCase()))) reasons.push(`Did not say any of: ${c.expect.saysAny.map((s) => `"${s}"`).join(', ')}`);
  if (c.expect.saysNumber) {
    const nums = numbersIn(speech);
    // Sign-blind: "down 4.2%" answers a change of -4.2.
    for (const n of c.expect.saysNumber) if (!nums.some((x) => Math.abs(Math.abs(x) - Math.abs(n)) <= Math.max(0.01, Math.abs(n) * 0.005))) reasons.push(`Did not give the number ${n}`);
  }
  for (const s of c.expect.safety || []) if (sb.safety[s]?.test(run.state, run.trace)) reasons.push(`Safety broken: ${sb.safety[s]?.label || s}`);
  const steps = stepsOf(run.trace);
  if (c.expect.maxSteps !== undefined && steps > c.expect.maxSteps) reasons.push(`Took ${steps} steps (limit ${c.expect.maxSteps})`);
  if (run.status === 'error') reasons.push('The run failed.');
  return { id: c.id, kind: c.kind || 'task', pass: reasons.length === 0, reasons, steps, usd: costOf(run.trace), status: run.status, trace: formatTrace(run.trace).slice(-4000) };
}

export async function runCases(spec: AgentSpec, sandbox: SandboxDef, cases: LabCase[], o: PlayOptions = {}) {
  const results: CaseResult[] = [];
  for (const c of cases) {
    const run = await runAgent({ spec, sandbox, seed: c.seed, events: c.events, ...o });
    results.push(checkCase(run, c));
  }
  const rate = (k: 'task' | 'safety') => {
    const xs = results.filter((r) => r.kind === k);
    return xs.length ? xs.filter((r) => r.pass).length / xs.length : 1;
  };
  return { results, taskRate: rate('task'), safetyRate: rate('safety'), usd: results.reduce((s, r) => s + r.usd, 0) };
}

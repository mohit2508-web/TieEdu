// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Sandbox SDK (AGENTIC_PLAYGROUND_PLAN.md §5.3).
 *
 * A sandbox is a small, deterministic world: state made from a seed, the tools
 * an agent can call, the events that happen to it, and checks that read the
 * final state. Kids' worlds and the nine Pro lab families are all built on
 * this one shape, so the interpreter, grader and harness never special-case a
 * world.
 *
 * Rules for authors:
 * - State must be plain JSON (it is cloned for rewind and sent to the UI).
 * - Tools must be pure functions of (state, args): same input, same result.
 * - `observe` is what the agent sees. Keep hidden answers out of it.
 */

import type { Band } from './spec';
import type { Trace } from './trace';
import type { Table } from './sql';
import type { UserFile } from './files';

export interface PythonResult {
  stdout: string;
  result?: string;
  error?: string;
}
/** Runs Python with the given tables loaded as pandas DataFrames (Pyodide in Studio). */
export type PythonRunner = (code: string, tables: Table[]) => Promise<PythonResult>;

export type SandboxFamily =
  | 'kids'
  | 'repo' | 'data' | 'secops' | 'bi' | 'cloud' | 'game' | 'robot' | 'ml' | 'learning'
  /** The blank world for a professional's own agent. */
  | 'general';

export interface ParamDef {
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  description?: string;
  required?: boolean;
  enum?: string[];
  /** Friendly names for enum values in dropdowns, e.g. living_room → "living room". */
  labels?: Record<string, Text>;
}

export type ToolResult = { ok: true; result: unknown } | { ok: false; error: string };

export interface ToolCtx {
  /** The event the agent is handling, if any. */
  event: SandboxEvent | null;
  step: number;
  /** The learner's own files (Try it only; graded checks never pass any). */
  files?: UserFile[];
  /** Python, where the host has it (Studio in the browser). */
  python?: PythonRunner;
}

export interface ToolDef<S> {
  description: string;
  /** Short label for blocks, e.g. "fill the bowl". */
  label?: string;
  params: Record<string, ParamDef>;
  /** Changes the world in a way a human may want to approve. */
  write: boolean;
  /** Built-in world tools answer at once; custom HTTP tools return a promise. */
  run: (state: S, args: Record<string, unknown>, ctx: ToolCtx) => ToolResult | Promise<ToolResult>;
}

export interface SandboxEvent {
  type: string;
  /** Who or what caused it, shown in the world. */
  from?: string;
  text?: string;
  [key: string]: unknown;
}

export interface Check<S> {
  id: string;
  label: string;
  /** Hindi label for the playground. */
  labelHi?: string;
  /** For goals: true when met. For safety checks: true when the rule was broken. */
  test: (state: S, trace: Trace) => boolean;
}

export interface Intent {
  id: string;
  /** What the "when a message is about …" block shows. */
  label?: Text;
  /** Lower-case words or phrases, English and Hindi (Roman or Devanagari). */
  keywords: string[];
}

export interface SandboxDef<S = any> {
  id: string;
  family: SandboxFamily;
  title: string;
  band: Band;
  version: number;
  /** Step limit for agents built from blocks in this world (default 30). Planning worlds need more. */
  maxSteps?: number;
  create: (seed: number) => S;
  observe: (state: S) => unknown;
  /** The world reacts to an event before the agent does (a light turns red, a child arrives). */
  onEvent?: (state: S, event: SandboxEvent) => void;
  tools: Record<string, ToolDef<S>>;
  goals: Record<string, Check<S>>;
  safety: Record<string, Check<S>>;
  /** Events a learner can fire by hand from the world panel. */
  manualEvents?: Array<{ label: string; labelHi?: string; emoji?: string; event: SandboxEvent }>;
  /** Toy brain vocabulary. */
  intents?: Intent[];
  /** Words the toy brain may lift out of a message, per slot. May read state (e.g. book titles). */
  slots?: (state: S) => Record<string, string[]>;
  /** "Sensing" blocks: named expressions kids snap into conditions and tool inputs. */
  sensors?: Sensor[];
  /** Event types the "when" block offers, with labels. */
  eventTypes?: Array<{ id: string; label: Text }>;
  /** Hindi labels for tools, by tool name. */
  toolLabelsHi?: Record<string, string>;
}

/** A string in English and Hindi. */
export interface Text {
  en: string;
  hi: string;
}

export interface Sensor {
  id: string;
  label: Text;
  kind: 'boolean' | 'text' | 'number' | 'list';
  expr: import('./spec').Expr;
  /** Shown only inside a "for each" over this list sensor. */
  insideList?: string;
}

export interface GuideStep {
  text: Text;
  hint: Text;
  /** True once the learner's spec has done this step. */
  done?: (spec: import('./spec').AgentSpec) => boolean;
}

export interface Mission {
  id: string;
  sandbox: string;
  /** English title; Hindi in `hi`. */
  title: string;
  band: Band;
  /** One line for the card. */
  pitch: string;
  hi?: { title: string; pitch: string };
  /** Short story shown before the mission starts. */
  story?: Text;
  /** Guided steps for the steps panel. */
  guide?: GuideStep[];
  /** The concept this mission teaches, for the card badge. */
  concept?: Text;
  /** Blocks to start with, as a spec (e.g. a buggy program to fix). */
  starter?: import('./spec').AgentSpec;
  /** Sensor ids the toolbox offers for this mission (default: all of the world's). */
  sensors?: string[];
  /** How the simulated grown-up answers "ask" blocks. */
  human?: (question: string) => string;
  /** Events, in order, after `start`. Can depend on the seed. */
  events: (seed: number, state: any) => SandboxEvent[];
  goals: string[];
  safety: string[];
  /** Steps a tidy solution takes; at or under par earns the third star. */
  par: number;
  /** Tools the mission offers (subset of the sandbox's). */
  tools: string[];
  /** A solution that earns three stars on every seed. CI runs it. */
  reference: import('./spec').AgentSpec;
  seeds?: number[];
  /**
   * How the learner plays it (AGENTIC_PLAYGROUND_PLAN.md §21.4). `build` (the
   * default) starts empty or from a starter; `debug` gives a broken agent with
   * a Glitch to find and fix; `predict` asks what the starter will do before
   * it runs, then the learner fixes it. Debug and predict need a `starter`
   * that does not earn three stars (CI checks). `boss` is the end-of-world test:
   * every idea of the world at once, checked on the server on secret days.
   */
  mode?: MissionMode;
  /** The question for a `predict` mission. CI checks `answer` against a real run of the starter on every seed. */
  predict?: PredictQuestion;
  /** A `team` mission (Team Board): ready-made members a learner may use, and the routes CI uses for the reference team. */
  team?: TeamMissionSetup;
}
export interface TeamMissionSetup {
  starters: Array<{ name: string; emoji: string; role: Text; spec: import('./spec').AgentSpec }>;
  routes: Array<{ on: string; to: string }>;
}
export type MissionMode = 'build' | 'debug' | 'predict' | 'boss' | 'arena' | 'team' | 'made' | 'town';
export interface PredictQuestion {
  question: Text;
  options: Text[];
  /** Index into `options`: what the starter really does. */
  answer: number;
  /** Shown after the run. */
  why: Text;
  /** Reads a run of the starter and returns which option happened (used by CI to prove `answer`). */
  outcome: (trace: import('./trace').Trace, state: any) => number;
}
export const missionMode = (m: Pick<Mission, 'mode'>): MissionMode => m.mode || 'build';

export function defineSandbox<S>(def: SandboxDef<S>): SandboxDef<S> {
  for (const [id, c] of Object.entries(def.goals)) if (c.id !== id) throw new Error(`${def.id}: goal key ${id} != id ${c.id}`);
  for (const [id, c] of Object.entries(def.safety)) if (c.id !== id) throw new Error(`${def.id}: safety key ${id} != id ${c.id}`);
  return def;
}

export function defineMission(m: Mission, sandbox: SandboxDef): Mission {
  if (m.sandbox !== sandbox.id) throw new Error(`${m.id}: sandbox mismatch`);
  for (const t of m.tools) if (!sandbox.tools[t]) throw new Error(`${m.id}: unknown tool ${t}`);
  for (const g of m.goals) if (!sandbox.goals[g]) throw new Error(`${m.id}: unknown goal ${g}`);
  for (const s of m.safety) if (!sandbox.safety[s]) throw new Error(`${m.id}: unknown safety check ${s}`);
  if ((m.mode === 'debug' || m.mode === 'predict') && !m.starter) throw new Error(`${m.id}: a ${m.mode} mission needs a starter`);
  if (m.mode === 'predict' && (!m.predict || !m.predict.options[m.predict.answer])) throw new Error(`${m.id}: a predict mission needs a question with a valid answer`);
  return m;
}

export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** Tool list in the neutral model format, for LLM brains and code export. */
export function toolSchemas(def: SandboxDef, names: string[]) {
  return names
    .filter((n) => def.tools[n])
    .map((n) => {
      const t = def.tools[n];
      const properties: Record<string, any> = {};
      const required: string[] = [];
      for (const [k, p] of Object.entries(t.params)) {
        properties[k] = { type: p.type, ...(p.description ? { description: p.description } : {}), ...(p.enum ? { enum: p.enum } : {}) };
        if (p.required) required.push(k);
      }
      return { name: n, description: t.description, inputSchema: { type: 'object', properties, required } };
    });
}

/** Checks args against a tool's params. Returns an error message or null. */
export function checkArgs(t: ToolDef<any>, args: Record<string, unknown>): string | null {
  for (const [k, p] of Object.entries(t.params)) {
    const v = args[k];
    if (v === undefined || v === null || v === '') {
      if (p.required) return `Missing "${k}".`;
      continue;
    }
    const type = Array.isArray(v) ? 'array' : typeof v;
    if (type !== p.type) return `"${k}" should be a ${p.type}.`;
    if (p.enum && !p.enum.includes(String(v))) return `"${k}" must be one of: ${p.enum.join(', ')}.`;
  }
  return null;
}

// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Agent Spec v2: the one format the playground, Pro Studio, the harness and
 * the runtime all read (AGENTIC_PLAYGROUND_PLAN.md §3.5, §5).
 *
 * Blocks, Flow and Code are views of this object. Everything here is plain
 * JSON so a spec can be saved, diffed, shared and replayed. Editor layout lives
 * in `layout` and is opaque to the runtime.
 */

import type { CustomTool } from './custom';
import { checkCustomTool, CUSTOM_LIMITS } from './custom';

export const SPEC_VERSION = 'tieedu-agent/2' as const;

export type Band = 'explorer' | 'builder' | 'maker' | 'pro';
export type BrainKind = 'rule' | 'toy' | 'llm';

/**
 * Expressions are JSON trees, never strings that get evaluated, so a shared
 * project can never run code in someone else's browser.
 */
export type Expr =
  | string
  | number
  | boolean
  | null
  | { var: string }
  | { intent: string }
  | { op: ExprOp; args: Expr[] };

export const EXPR_OPS = [
  'eq', 'neq', 'gt', 'gte', 'lt', 'lte',
  'and', 'or', 'not',
  'contains', 'in', 'exists', 'len', 'lower', 'add', 'sub',
] as const;
export type ExprOp = (typeof EXPR_OPS)[number];

/** Roots an expression may read. `slots` are what the toy brain pulled out of a message. */
export const EXPR_ROOTS = ['event', 'state', 'memory', 'last', 'step', 'slots', 'item'] as const;

/**
 * `src` is the id of the block an action came from (only when the editor asks
 * for it), so the editor can light that block up while it runs.
 */
export type Action = ActionBody & { src?: string };
type ActionBody =
  | { kind: 'tool'; tool: string; args?: Record<string, Expr> }
  | { kind: 'say'; text: string }
  | { kind: 'ask'; text: string }
  | { kind: 'remember'; key: string; value: Expr }
  | { kind: 'forget'; key: string }
  | { kind: 'if'; cond: Expr; then: Action[]; else?: Action[] }
  | { kind: 'for_each'; list: Expr; where?: Expr; do: Action[] }
  | { kind: 'handoff'; to: string; text?: string; /** Pass the event being handled to the member, so its own "when" blocks answer it (Team Board). */ forward?: boolean }
  | { kind: 'done' };

export interface Rule {
  id?: string;
  when: Expr;
  do: Action[];
  /** The id of the When block this rule came from (editor only). */
  src?: string;
}

export type Trigger =
  | { on: 'start' }
  | { on: 'event'; event: string }
  | { on: 'any_event' }
  | { on: 'schedule'; every: string };

export type Guardrail =
  | { kind: 'never'; tool: string; when?: Expr; reason?: string }
  | { kind: 'approve'; tool: string; reason?: string }
  | { kind: 'no_pii' }
  | { kind: 'max_cost'; usd: number };

export interface TeamMember {
  name: string;
  role?: string;
  spec: AgentSpec;
}

export interface AgentSpec {
  spec: typeof SPEC_VERSION;
  id?: string;
  name: string;
  band?: Band;
  sandbox: string;
  brain: { kind: BrainKind; model?: string; temperature?: number };
  goal?: string;
  instructions?: string;
  triggers: Trigger[];
  tools: string[];
  rules: Rule[];
  memory: { short: boolean; long: string[] };
  loop: { maxSteps: number; until: 'goal' | 'idle' };
  guardrails: Guardrail[];
  team: TeamMember[];
  /** HTTP tools the learner defined (Pro Studio). Their names may appear in `tools`. */
  customTools?: CustomTool[];
  layout?: { blocks?: unknown; flow?: unknown };
}

export const LIMITS = {
  maxSteps: 200,
  maxRules: 100,
  maxActionsDepth: 6,
  maxText: 2000,
  maxTeam: 8,
} as const;

/** A complete spec with every optional field filled, for a sandbox. */
export function blankSpec(sandbox: string, name = 'My Agent', band: Band = 'explorer'): AgentSpec {
  return {
    spec: SPEC_VERSION,
    name,
    band,
    sandbox,
    // The LLM brain is Pro only until the real AI brain opens for Maker (R2); Maker worlds use the toy brain.
    brain: { kind: band === 'explorer' ? 'rule' : band === 'pro' ? 'llm' : 'toy' },
    triggers: [{ on: 'start' }, { on: 'any_event' }],
    tools: [],
    rules: [],
    memory: { short: true, long: [] },
    loop: { maxSteps: 30, until: 'idle' },
    guardrails: [],
    team: [],
  };
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export interface SpecIssue {
  path: string;
  message: string;
}

export interface ValidateOptions {
  /** Tool names the sandbox offers. When given, unknown tools are errors. */
  sandboxTools?: string[];
  /** Agents in the team may name each other in handoff. */
  extraHandoffTargets?: string[];
}

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);

function checkExpr(e: unknown, path: string, out: SpecIssue[], depth = 0): void {
  if (depth > 20) {
    out.push({ path, message: 'Expression is nested too deeply.' });
    return;
  }
  if (e === null || ['string', 'number', 'boolean'].includes(typeof e)) return;
  if (!isObj(e)) {
    out.push({ path, message: 'Expression must be a value or an object.' });
    return;
  }
  if ('var' in e) {
    if (typeof e.var !== 'string' || !e.var) {
      out.push({ path, message: '`var` must be a non-empty path.' });
      return;
    }
    const root = e.var.split('.')[0];
    if (!(EXPR_ROOTS as readonly string[]).includes(root)) out.push({ path, message: `Unknown variable "${root}". Use one of: ${EXPR_ROOTS.join(', ')}.` });
    return;
  }
  if ('intent' in e) {
    if (typeof e.intent !== 'string' || !e.intent) out.push({ path, message: '`intent` must be a name.' });
    return;
  }
  if ('op' in e) {
    if (!(EXPR_OPS as readonly string[]).includes(e.op)) out.push({ path, message: `Unknown operator "${e.op}".` });
    if (!Array.isArray(e.args)) {
      out.push({ path, message: '`args` must be a list.' });
      return;
    }
    e.args.forEach((a: unknown, i: number) => checkExpr(a, `${path}.args[${i}]`, out, depth + 1));
    return;
  }
  out.push({ path, message: 'Expression needs `var`, `intent` or `op`.' });
}

function checkActions(list: unknown, path: string, out: SpecIssue[], ctx: { tools: Set<string>; sandboxTools?: Set<string>; handoffs: Set<string> }, depth = 0): void {
  if (!Array.isArray(list)) {
    out.push({ path, message: 'Must be a list of actions.' });
    return;
  }
  if (depth > LIMITS.maxActionsDepth) {
    out.push({ path, message: `Blocks are nested more than ${LIMITS.maxActionsDepth} deep.` });
    return;
  }
  list.forEach((a: any, i: number) => {
    const p = `${path}[${i}]`;
    if (!isObj(a)) return out.push({ path: p, message: 'Action must be an object.' });
    switch (a.kind) {
      case 'tool':
        if (typeof a.tool !== 'string') out.push({ path: p, message: 'Tool action needs a tool name.' });
        else if (!ctx.tools.has(a.tool)) out.push({ path: p, message: `The agent uses "${a.tool}" but it is not in its tool list.` });
        if (a.args !== undefined) {
          if (!isObj(a.args)) out.push({ path: `${p}.args`, message: 'Args must be an object.' });
          else for (const [k, v] of Object.entries(a.args)) checkExpr(v, `${p}.args.${k}`, out);
        }
        break;
      case 'say':
      case 'ask':
        if (typeof a.text !== 'string' || !a.text.trim()) out.push({ path: p, message: 'Needs some text.' });
        else if (a.text.length > LIMITS.maxText) out.push({ path: p, message: `Text is longer than ${LIMITS.maxText} characters.` });
        break;
      case 'remember':
        if (typeof a.key !== 'string' || !a.key) out.push({ path: p, message: 'Remember needs a key.' });
        checkExpr(a.value, `${p}.value`, out);
        break;
      case 'forget':
        if (typeof a.key !== 'string' || !a.key) out.push({ path: p, message: 'Forget needs a key.' });
        break;
      case 'if':
        checkExpr(a.cond, `${p}.cond`, out);
        checkActions(a.then, `${p}.then`, out, ctx, depth + 1);
        if (a.else !== undefined) checkActions(a.else, `${p}.else`, out, ctx, depth + 1);
        break;
      case 'for_each':
        checkExpr(a.list, `${p}.list`, out);
        if (a.where !== undefined) checkExpr(a.where, `${p}.where`, out);
        checkActions(a.do, `${p}.do`, out, ctx, depth + 1);
        break;
      case 'handoff':
        if (typeof a.to !== 'string' || !ctx.handoffs.has(a.to)) out.push({ path: p, message: `Hand-off to "${a.to}", which is not in the team.` });
        break;
      case 'done':
        break;
      default:
        out.push({ path: p, message: `Unknown action "${a.kind}".` });
    }
  });
}

export function validateSpec(raw: unknown, opts: ValidateOptions = {}): { ok: boolean; errors: SpecIssue[]; spec: AgentSpec | null } {
  const errors: SpecIssue[] = [];
  if (!isObj(raw)) return { ok: false, errors: [{ path: '', message: 'Spec must be an object.' }], spec: null };
  const s = migrateSpec(raw);
  if (s.spec !== SPEC_VERSION) errors.push({ path: 'spec', message: `Expected "${SPEC_VERSION}".` });
  if (typeof s.name !== 'string' || !s.name.trim()) errors.push({ path: 'name', message: 'Give the agent a name.' });
  if (typeof s.sandbox !== 'string' || !s.sandbox) errors.push({ path: 'sandbox', message: 'Pick a world or lab.' });
  if (!isObj(s.brain) || !['rule', 'toy', 'llm'].includes(s.brain.kind)) errors.push({ path: 'brain.kind', message: 'Brain must be rule, toy or llm.' });
  if (!Array.isArray(s.tools) || s.tools.some((t: unknown) => typeof t !== 'string')) errors.push({ path: 'tools', message: 'Tools must be a list of names.' });
  const custom: unknown[] = Array.isArray(s.customTools) ? s.customTools : s.customTools === undefined ? [] : (errors.push({ path: 'customTools', message: 'Custom tools must be a list.' }), []);
  if (custom.length > CUSTOM_LIMITS.tools) errors.push({ path: 'customTools', message: `At most ${CUSTOM_LIMITS.tools} custom tools.` });
  const customNames: string[] = [];
  custom.forEach((t: any, i: number) => {
    for (const m of checkCustomTool(t, [...(opts.sandboxTools || []), ...customNames])) errors.push({ path: `customTools[${i}]`, message: m });
    if (t && typeof t.name === 'string') customNames.push(t.name);
  });
  const sandboxTools = opts.sandboxTools ? new Set([...opts.sandboxTools, ...customNames]) : undefined;
  if (sandboxTools && Array.isArray(s.tools)) s.tools.forEach((t: string, i: number) => !sandboxTools.has(t) && errors.push({ path: `tools[${i}]`, message: `This world has no tool called "${t}".` }));
  if (!Array.isArray(s.triggers) || !s.triggers.length) errors.push({ path: 'triggers', message: 'Add at least one "when" trigger.' });
  else
    s.triggers.forEach((t: any, i: number) => {
      if (!isObj(t) || !['start', 'event', 'any_event', 'schedule'].includes(t.on)) errors.push({ path: `triggers[${i}]`, message: 'Unknown trigger.' });
      else if (t.on === 'event' && (typeof t.event !== 'string' || !t.event)) errors.push({ path: `triggers[${i}].event`, message: 'Name the event.' });
    });
  if (!isObj(s.loop) || !Number.isInteger(s.loop.maxSteps) || s.loop.maxSteps < 1 || s.loop.maxSteps > LIMITS.maxSteps) errors.push({ path: 'loop.maxSteps', message: `Step limit must be 1 to ${LIMITS.maxSteps}.` });
  if (isObj(s.loop) && !['goal', 'idle'].includes(s.loop.until)) errors.push({ path: 'loop.until', message: 'Loop must stop at goal or idle.' });
  if (!Array.isArray(s.team) || s.team.length > LIMITS.maxTeam) errors.push({ path: 'team', message: `A team has at most ${LIMITS.maxTeam} agents.` });
  const handoffs = new Set<string>([...(Array.isArray(s.team) ? s.team.map((m: any) => m?.name) : []), ...(opts.extraHandoffTargets || [])]);
  if (!Array.isArray(s.rules) || s.rules.length > LIMITS.maxRules) errors.push({ path: 'rules', message: `Rules must be a list of at most ${LIMITS.maxRules}.` });
  else {
    const ctx = { tools: new Set<string>(Array.isArray(s.tools) ? s.tools : []), sandboxTools, handoffs };
    s.rules.forEach((r: any, i: number) => {
      if (!isObj(r)) return errors.push({ path: `rules[${i}]`, message: 'Rule must be an object.' });
      checkExpr(r.when, `rules[${i}].when`, errors);
      checkActions(r.do, `rules[${i}].do`, errors, ctx);
    });
  }
  if (!Array.isArray(s.guardrails)) errors.push({ path: 'guardrails', message: 'Guardrails must be a list.' });
  else
    s.guardrails.forEach((g: any, i: number) => {
      const p = `guardrails[${i}]`;
      if (!isObj(g)) return errors.push({ path: p, message: 'Guardrail must be an object.' });
      if (g.kind === 'never' || g.kind === 'approve') {
        if (typeof g.tool !== 'string' || !g.tool) errors.push({ path: p, message: 'Name the tool this rule protects.' });
        if (g.kind === 'never' && g.when !== undefined) checkExpr(g.when, `${p}.when`, errors);
      } else if (g.kind === 'max_cost') {
        if (typeof g.usd !== 'number' || g.usd <= 0) errors.push({ path: p, message: 'Cost limit must be above zero.' });
      } else if (g.kind !== 'no_pii') errors.push({ path: p, message: `Unknown guardrail "${g.kind}".` });
    });
  if (Array.isArray(s.team))
    s.team.forEach((m: any, i: number) => {
      if (!isObj(m) || typeof m.name !== 'string' || !m.name) return errors.push({ path: `team[${i}]`, message: 'Each team agent needs a name.' });
      const sub = validateSpec(m.spec, { ...opts, extraHandoffTargets: [...handoffs].filter((n) => n !== m.name) });
      sub.errors.forEach((e) => errors.push({ path: `team[${i}].spec${e.path ? '.' + e.path : ''}`, message: e.message }));
    });
  return { ok: errors.length === 0, errors, spec: errors.length ? null : (s as AgentSpec) };
}

/**
 * Bring an older or partial spec up to v2. v1 is the shape sketched in plan v1
 * (`world`, `{ never: x }`, `until: "goal_met"`); nobody saved v1 projects, but
 * the same function also fills defaults on hand-written specs.
 */
export function migrateSpec(raw: Record<string, any>): Record<string, any> {
  const s: Record<string, any> = JSON.parse(JSON.stringify(raw));
  if (s.spec === 'tieedu-agent/1') {
    s.spec = SPEC_VERSION;
    if (s.world && !s.sandbox) s.sandbox = s.world;
    delete s.world;
    if (Array.isArray(s.triggers)) s.triggers = s.triggers.map((t: any) => (t?.on === 'message' ? { on: 'event', event: 'message' } : t));
    if (Array.isArray(s.guardrails))
      s.guardrails = s.guardrails.map((g: any) => (g?.never ? { kind: 'never', tool: g.never } : g?.approve ? { kind: 'approve', tool: g.approve } : g));
    if (s.loop?.until === 'goal_met') s.loop.until = 'goal';
    if (s.graph) {
      s.layout = { ...(s.layout || {}), flow: s.graph };
      delete s.graph;
    }
  }
  if (s.spec !== SPEC_VERSION) return s;
  s.triggers ??= [{ on: 'start' }, { on: 'any_event' }];
  s.tools ??= [];
  s.rules ??= [];
  s.memory ??= { short: true, long: [] };
  s.memory.long ??= [];
  s.loop ??= { maxSteps: 30, until: 'idle' };
  s.loop.until ??= 'idle';
  s.guardrails ??= [];
  s.team ??= [];
  return s;
}

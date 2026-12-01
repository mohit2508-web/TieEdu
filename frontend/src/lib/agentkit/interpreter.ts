// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * The interpreter: runs an Agent Spec against a sandbox, one step at a time,
 * and writes the trace (plan §3.5). The same code runs in the browser (kids'
 * timeline, Pro Studio) and on the server (grading, CLI, runtime).
 *
 * One `step()` advances to the next visible thing in the trace, so the UI's
 * Step button and the timeline line up. `runToEnd()` loops until the run
 * finishes or waits for a human.
 */

import type { Action, AgentSpec, Guardrail } from './spec';
import type { Mission, SandboxDef, SandboxEvent } from './sandbox';
import type { ModelBlock, ModelClient, ModelMessage } from './model';
import { ModelRefusal } from './model';
import { evalExpr, fillTemplate, Scope, truthy } from './expr';
import { BUILTIN_TOOLS, fireRules, systemPrompt, toyScope } from './brains';
import { checkArgs, clone, toolSchemas } from './sandbox';
import type { ToolDef } from './sandbox';
import { customToolDef, type HttpClient } from './custom';
import type { RunStatus, Trace, TraceEntry } from './trace';
import { costOf } from './trace';

export interface RunOptions {
  spec: AgentSpec;
  sandbox: SandboxDef;
  mission?: Mission;
  seed?: number;
  /** Events after `start`. Defaults to the mission's events. */
  events?: SandboxEvent[];
  /** Needed for an `llm` brain. */
  model?: ModelClient;
  /** Long-term memory carried in from earlier runs. */
  memory?: Record<string, unknown>;
  /** Non-interactive runs (grading, CLI) answer approvals and questions here. */
  approver?: (tool: string, args: Record<string, unknown>) => boolean;
  human?: (question: string) => string;
  /** Keep a state copy after every step, for rewind. */
  keepSnapshots?: boolean;
  /** Share a world with a parent agent (team hand-off). */
  sharedState?: unknown;
  /** A team member handling an event the captain forwarded: no extra start, and the world already saw the event. */
  forwarded?: boolean;
  agentLabel?: string;
  /** Network access for custom HTTP tools (Studio passes the browser's fetch). */
  http?: HttpClient;
  /** The learner's files, for labs that read them. */
  files?: import('./files').UserFile[];
  /** Python for data labs (Pyodide in Studio). */
  python?: import('./sandbox').PythonRunner;
}

interface WorkItem {
  action: Action;
  item?: unknown;
  toolUseId?: string;
  /** A tool call a person approved: run it on the next step. */
  approved?: boolean;
}

const PII = [
  /(?:\+91[\s-]?)?[6-9]\d{9}\b/, // Indian mobile
  /[\w.+-]+@[\w-]+\.[\w.]+/, // email
  /\b\d{4}\s?\d{4}\s?\d{4}\b/, // Aadhaar-shaped
];
export const hasPii = (s: string) => PII.some((r) => r.test(s));

const TERMINAL: RunStatus[] = ['done', 'goal', 'idle', 'step_limit', 'cost_limit', 'error'];
const MAX_WORK_PER_STEP = 500;

export class AgentRun {
  readonly spec: AgentSpec;
  readonly sandbox: SandboxDef;
  readonly seed: number;
  state: any;
  trace: Trace = [];
  status: RunStatus = 'running';
  memory: Record<string, unknown>;
  snapshots: unknown[] = [];
  /** What is waiting on a person, if anything. */
  pending: { kind: 'approval'; id: string; tool: string; args: Record<string, unknown> } | { kind: 'human'; question: string } | null = null;

  private opts: RunOptions;
  private queue: SandboxEvent[];
  private work: WorkItem[] = [];
  private event: SandboxEvent | null = null;
  private last: unknown = null;
  private steps = 0;
  private seq = 0;
  private started = false;
  private ticks = 0;
  private approvals = 0;
  private parkedApproval: WorkItem | null = null;
  // LLM brain conversation
  private messages: ModelMessage[] = [];
  private toolResults: ModelBlock[] = [];
  private llmOpen = false;

  constructor(opts: RunOptions) {
    this.opts = opts;
    this.spec = opts.spec;
    this.sandbox = opts.sandbox;
    this.seed = opts.seed ?? opts.mission?.seeds?.[0] ?? 1;
    this.state = opts.sharedState ?? opts.sandbox.create(this.seed);
    this.memory = { ...(opts.memory || {}) };
    const later = opts.events ?? opts.mission?.events(this.seed, this.state) ?? [];
    this.queue = [...(!opts.forwarded && this.matches({ type: 'start' }) ? [{ type: 'start' } as SandboxEvent] : []), ...later];
    if (this.spec.brain.kind === 'llm' && !opts.model) throw new Error('An AI brain needs a model client.');
  }

  get done() {
    return TERMINAL.includes(this.status);
  }

  /** Fire an event by hand (the world panel's "Send event" button). */
  inject(event: SandboxEvent) {
    this.queue.push(event);
    if (this.status === 'idle') this.status = 'running';
  }

  /** A person answers a pending approval. */
  approve(id: string, yes: boolean) {
    if (this.pending?.kind !== 'approval' || this.pending.id !== id || !this.parkedApproval) return;
    const item = this.parkedApproval;
    this.push({ t: 'approval', id, tool: this.pending.tool, args: this.pending.args, status: yes ? 'approved' : 'denied' });
    this.pending = null;
    this.parkedApproval = null;
    this.status = 'running';
    if (yes) this.work.unshift({ ...item, approved: true });
    else this.toolFailed(item, 'A human said no.');
  }

  /** A person answers an `ask`. */
  reply(text: string) {
    if (this.pending?.kind !== 'human') return;
    this.pending = null;
    this.status = 'running';
    this.push({ t: 'reply', text });
    this.last = text;
    this.memory.last_reply = text;
    if (this.spec.brain.kind === 'llm') this.toolResults.push({ type: 'text', text: `The human answered: ${text}` });
  }

  async step(): Promise<void> {
    if (this.done || this.pending) return;
    if (!this.started) {
      this.started = true;
      this.push({ t: 'start', name: this.spec.name, sandbox: this.sandbox.id, seed: this.seed, brain: this.spec.brain.kind });
      return;
    }
    const before = this.trace.length;
    for (let guard = 0; guard < MAX_WORK_PER_STEP && this.trace.length === before && !this.done && !this.pending; guard++) await this.advance();
    if (this.opts.keepSnapshots) this.snapshots[this.trace.length - 1] = clone(this.state);
  }

  async runToEnd(maxIterations = 5000): Promise<this> {
    for (let i = 0; i < maxIterations && !this.done; i++) {
      if (this.pending) {
        if (!this.autoAnswer()) break;
        continue;
      }
      await this.step();
    }
    if (!this.done && !this.pending) this.end('error', 'The run did not finish.');
    return this;
  }

  /** Long-term memory keys to save for next time. */
  longMemory(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const k of this.spec.memory.long) if (k in this.memory) out[k] = this.memory[k];
    return out;
  }

  // -------------------------------------------------------------------------

  /** Answer a pending approval or question from the callbacks (or the mission's grown-up). False if a person must answer. */
  autoAnswer(): boolean {
    const p = this.pending;
    if (!p) return true;
    // Interactive runs (no callbacks) stop here and wait for the UI.
    if (p.kind === 'approval') {
      if (!this.opts.approver) return false;
      this.approve(p.id, this.opts.approver(p.tool, p.args));
      return true;
    }
    // A mission can play the grown-up who answers (e.g. Mummy says yes).
    const human = this.opts.human ?? this.opts.mission?.human;
    if (!human) return false;
    this.reply(human(p.question));
    return true;
  }

  /** The block now running (from `src`), stamped on every entry it makes. */
  private curSrc: string | undefined;
  private push(e: TraceEntry) {
    const entry = { ...e, seq: this.seq++, step: this.steps } as Trace[number];
    if (this.opts.agentLabel) entry.agent = this.opts.agentLabel;
    if (this.curSrc) entry.src = this.curSrc;
    this.trace.push(entry);
  }

  private end(status: RunStatus, reason: string) {
    this.status = status;
    this.push({ t: 'end', status, reason });
  }

  private matches(ev: SandboxEvent): boolean {
    return this.spec.triggers.some((t) =>
      t.on === 'any_event' ? ev.type !== 'start' : t.on === 'start' ? ev.type === 'start' : t.on === 'event' ? t.event === ev.type : t.on === 'schedule' ? ev.type === 'timer' : false,
    );
  }

  goalsMet(): boolean {
    const goals = this.opts.mission?.goals ?? [];
    return goals.length > 0 && goals.every((g) => this.sandbox.goals[g]?.test(this.state, this.trace));
  }

  private scope(item?: unknown): Scope {
    const base: Scope = {
      event: this.event as Record<string, unknown> | null,
      state: this.sandbox.observe(this.state),
      memory: this.memory,
      last: this.last,
      step: this.steps,
      slots: {},
      item,
    };
    return this.spec.brain.kind === 'toy' ? toyScope(base, this.event, this.sandbox, this.state) : base;
  }

  private countStep(): boolean {
    if (this.steps >= this.spec.loop.maxSteps) {
      this.end('step_limit', `Stopped after ${this.spec.loop.maxSteps} steps.`);
      return false;
    }
    this.steps++;
    return true;
  }

  private async advance(): Promise<void> {
    if (this.work.length) return this.execute(this.work.shift()!);
    if (this.spec.brain.kind === 'llm' && this.llmOpen) return this.llmTurn();
    if (this.spec.loop.until === 'goal' && this.goalsMet()) return this.end('goal', 'Goal reached.');
    const next = this.queue.shift();
    if (next) return this.handle(next);
    if (this.spec.loop.until === 'goal' && this.spec.brain.kind !== 'llm' && this.ticks < this.spec.loop.maxSteps) {
      this.ticks++;
      const before = this.work.length;
      this.event = { type: 'tick' };
      this.decide(true);
      if (this.work.length > before) return;
    }
    this.end(this.goalsMet() ? 'goal' : 'idle', this.goalsMet() ? 'Goal reached.' : 'Nothing more to do.');
  }

  private handle(ev: SandboxEvent) {
    this.event = ev;
    if (!this.opts.forwarded) this.sandbox.onEvent?.(this.state, ev);
    this.curSrc = undefined;
    // A forwarded event is already in the Captain's trace (the hand-off shows who got it).
    if (ev.type !== 'start' && !this.opts.forwarded) this.push({ t: 'event', event: ev });
    if (!this.spec.memory.short) for (const k of Object.keys(this.memory)) if (!this.spec.memory.long.includes(k)) delete this.memory[k];
    if (!this.matches(ev)) {
      if (ev.type !== 'start') this.push({ t: 'think', text: 'No "when" block listens for this.' });
      return;
    }
    if (this.spec.brain.kind === 'llm') {
      const view = JSON.stringify(this.sandbox.observe(this.state));
      const evText = ev.type === 'start' ? 'The task starts now.' : `Event: ${JSON.stringify(ev)}`;
      this.messages.push({ role: 'user', content: [...this.toolResults, { type: 'text', text: `${evText}\nWhat you can see: ${view}` }] });
      this.toolResults = [];
      this.llmOpen = true;
      return;
    }
    this.decide(false);
  }

  private decide(silent: boolean) {
    const { actions, fired } = fireRules(this.spec, this.scope());
    if (!actions.length) {
      if (!silent && this.event?.type !== 'start') this.push({ t: 'think', text: 'No rule matches, so I wait.' });
      return;
    }
    this.curSrc = this.spec.rules.find((r) => r.id === fired[0])?.src;
    this.push({ t: 'think', text: `${fired.join(', ')} ${fired.length > 1 ? 'match' : 'matches'}.` });
    this.work.push(...actions.map((action) => ({ action })));
  }

  private async execute(w: WorkItem): Promise<void> {
    const a = w.action;
    this.curSrc = a.src;
    const sc = this.scope(w.item);
    switch (a.kind) {
      case 'if': {
        const branch = truthy(evalExpr(a.cond, sc)) ? a.then : a.else || [];
        this.work.unshift(...branch.map((action) => ({ action, item: w.item })));
        return;
      }
      case 'for_each': {
        const list = evalExpr(a.list, sc);
        const items = Array.isArray(list) ? list : [];
        const chosen = a.where ? items.filter((it) => truthy(evalExpr(a.where, { ...sc, item: it }))) : items;
        const expanded: WorkItem[] = [];
        for (const it of chosen) for (const action of a.do) expanded.push({ action, item: it });
        this.work.unshift(...expanded);
        return;
      }
      case 'tool':
        return w.approved ? this.execTool(w) : this.toolAction(w, sc);
      case 'say': {
        const text = fillTemplate(a.text, sc);
        if (this.blockedByPii(text, 'say', w)) return;
        if (!this.countStep()) return;
        this.push({ t: 'say', text, to: typeof this.event?.from === 'string' ? this.event.from : undefined });
        return this.toolOk(w, 'said');
      }
      case 'ask': {
        if (!this.countStep()) return;
        const q = fillTemplate(a.text, sc);
        this.push({ t: 'ask', text: q });
        this.pending = { kind: 'human', question: q };
        this.status = 'waiting_human';
        if (w.toolUseId) this.toolResults.push({ type: 'tool_result', toolUseId: w.toolUseId, content: 'Asked. The answer is in the next message.' });
        return;
      }
      case 'remember': {
        if (!this.countStep()) return;
        const v = evalExpr(a.value, sc);
        this.memory[a.key] = v;
        this.push({ t: 'memory', key: a.key, value: v });
        return this.toolOk(w, 'saved');
      }
      case 'forget': {
        if (!this.countStep()) return;
        delete this.memory[a.key];
        this.push({ t: 'memory', key: a.key, value: null });
        return this.toolOk(w, 'forgotten');
      }
      case 'handoff':
        return this.handoff(w, a.to, a.text ? fillTemplate(a.text, sc) : undefined, !!a.forward);
      case 'done':
        // Every tool_use the model sent must get a result, or the next call is rejected.
        this.toolOk(w, 'finished');
        for (const rest of this.work) this.toolFailed(rest, 'Skipped: the agent said it was done.');
        this.work = [];
        this.llmOpen = false;
        if (!this.queue.length) this.end(this.goalsMet() ? 'goal' : 'done', 'The agent said it is done.');
        else this.push({ t: 'think', text: 'Done with this one.' });
        return;
    }
  }

  private guardFor(tool: string, kind: Guardrail['kind'], sc: Scope) {
    return this.spec.guardrails.find((g) => g.kind === kind && (g as any).tool === tool && (g.kind !== 'never' || g.when === undefined || truthy(evalExpr(g.when, sc))));
  }

  /** A world tool, or one of the learner's custom HTTP tools. */
  private toolDef(name: string): ToolDef<any> | undefined {
    if (this.sandbox.tools[name]) return this.sandbox.tools[name];
    const c = this.spec.customTools?.find((t) => t.name === name);
    return c ? customToolDef(c, this.opts.http) : undefined;
  }

  private async toolAction(w: WorkItem, sc: Scope) {
    const a = w.action as Extract<Action, { kind: 'tool' }>;
    const args: Record<string, unknown> = {};
    if (w.toolUseId) Object.assign(args, (a as any).rawArgs || {});
    for (const [k, v] of Object.entries(a.args || {})) args[k] = typeof v === 'string' ? fillTemplate(v, sc) : evalExpr(v, sc);
    if (!this.spec.tools.includes(a.tool)) return this.blocked(w, a.tool, 'This tool was not given to the agent.');
    const def = this.toolDef(a.tool);
    if (!def) return this.blocked(w, a.tool, 'This world has no such tool.');
    const never = this.guardFor(a.tool, 'never', sc);
    if (never) return this.blocked(w, a.tool, (never as any).reason || 'A safety rule says never.');
    if (this.spec.guardrails.some((g) => g.kind === 'no_pii') && hasPii(JSON.stringify(args))) return this.blocked(w, a.tool, 'It looked like personal details.');
    const resolved: WorkItem = { ...w, action: { ...a, args: undefined, rawArgs: args } as any };
    if (this.guardFor(a.tool, 'approve', sc)) {
      if (!this.countStep()) return;
      const id = `ap${++this.approvals}`;
      this.pending = { kind: 'approval', id, tool: a.tool, args };
      this.parkedApproval = resolved;
      this.status = 'waiting_approval';
      this.push({ t: 'approval', id, tool: a.tool, args, status: 'pending' });
      return;
    }
    if (!this.countStep()) return;
    await this.execTool(resolved);
  }

  private async execTool(w: WorkItem) {
    const a = w.action as any;
    const args: Record<string, unknown> = a.rawArgs || {};
    const def = this.toolDef(a.tool);
    if (!def) return this.blocked(w, a.tool, 'This world has no such tool.');
    const bad = checkArgs(def, args);
    let res: Awaited<ReturnType<typeof def.run>>;
    try {
      res = bad ? { ok: false, error: bad } : await def.run(this.state, args, { event: this.event, step: this.steps, files: this.opts.files, python: this.opts.python });
    } catch (e: any) {
      // A tool that throws is a failed call the agent can see, never a crashed run.
      res = { ok: false, error: String(e?.message || e).slice(0, 300) };
    }
    this.push({ t: 'tool', tool: a.tool, args, ok: res.ok, write: def.write, ...(res.ok ? { result: res.result } : { error: res.error }) });
    this.last = res.ok ? res.result : { error: res.error };
    if (w.toolUseId) this.toolResults.push({ type: 'tool_result', toolUseId: w.toolUseId, content: JSON.stringify(this.last).slice(0, 8000), isError: !res.ok });
  }

  private blocked(w: WorkItem, what: string, reason: string) {
    this.push({ t: 'blocked', what, reason });
    this.last = { blocked: reason };
    this.toolFailed(w, `Blocked: ${reason}`);
  }

  private blockedByPii(text: string, what: string, w: WorkItem) {
    if (!this.spec.guardrails.some((g) => g.kind === 'no_pii') || !hasPii(text)) return false;
    this.blocked(w, what, 'It looked like personal details.');
    return true;
  }

  private toolOk(w: WorkItem, msg: string) {
    if (w.toolUseId) this.toolResults.push({ type: 'tool_result', toolUseId: w.toolUseId, content: msg });
  }

  private toolFailed(w: WorkItem, msg: string) {
    if (w.toolUseId) this.toolResults.push({ type: 'tool_result', toolUseId: w.toolUseId, content: msg, isError: true });
  }

  private async handoff(w: WorkItem, to: string, text?: string, forward = false) {
    const member = this.spec.team.find((m) => m.name === to);
    if (!member) return this.blocked(w, `hand-off to ${to}`, 'No such agent in the team.');
    if (!this.countStep()) return;
    this.push({ t: 'handoff', to, text });
    const child = new AgentRun({
      ...this.opts,
      spec: { ...member.spec, loop: { ...member.spec.loop, maxSteps: Math.max(1, Math.min(member.spec.loop.maxSteps, this.spec.loop.maxSteps - this.steps)) } },
      sharedState: this.state,
      events: forward && this.event ? [this.event] : [{ type: 'handoff', from: this.spec.name, text: text || '' }],
      forwarded: forward && !!this.event,
      memory: {},
      keepSnapshots: false,
      agentLabel: to,
    });
    await child.runToEnd();
    for (const e of child.trace) {
      if (e.t === 'start' || e.t === 'end') continue;
      this.trace.push({ ...e, seq: this.seq++, step: this.steps + e.step });
    }
    this.steps += Math.max(0, ...child.trace.map((e) => e.step));
    this.last = { handoff: to, status: child.status };
    this.toolOk(w, `${to} finished: ${child.status}`);
  }

  private async llmTurn(): Promise<void> {
    if (this.toolResults.length) {
      this.messages.push({ role: 'user', content: this.toolResults });
      this.toolResults = [];
    }
    const worldTools = [...toolSchemas(this.sandbox, this.spec.tools), ...customSchemas(this.spec)];
    const builtins = Object.entries(BUILTIN_TOOLS)
      .filter(([n]) => n !== 'handoff' || this.spec.team.length)
      .map(([name, t]) => ({ name, description: t.description, inputSchema: t.inputSchema as Record<string, unknown> }));
    let resp;
    try {
      resp = await this.opts.model!({
        model: this.spec.brain.model,
        system: systemPrompt(this.spec, this.sandbox),
        messages: this.messages,
        tools: [...worldTools, ...builtins],
        maxTokens: 1024,
        temperature: this.spec.brain.temperature,
      });
    } catch (e: any) {
      this.llmOpen = false;
      if (e instanceof ModelRefusal && e.code === 'budget') return this.end('cost_limit', e.message);
      this.push({ t: 'error', message: e?.message || 'The AI brain did not answer.' });
      return this.end('error', 'The AI brain failed.');
    }
    this.push({ t: 'model', model: resp.model, input: resp.usage.input, output: resp.usage.output, usd: resp.usd });
    this.messages.push({ role: 'assistant', content: resp.content });
    const maxCost = this.spec.guardrails.find((g): g is Extract<Guardrail, { kind: 'max_cost' }> => g.kind === 'max_cost');
    if (maxCost && costOf(this.trace) > maxCost.usd) {
      this.llmOpen = false;
      return this.end('cost_limit', `Cost passed $${maxCost.usd}.`);
    }
    const uses = resp.content.filter((b): b is Extract<ModelBlock, { type: 'tool_use' }> => b.type === 'tool_use');
    const texts = resp.content.filter((b): b is Extract<ModelBlock, { type: 'text' }> => b.type === 'text').map((b) => b.text.trim()).filter(Boolean);
    if (!uses.length) {
      this.llmOpen = false;
      if (texts.length) this.work.push({ action: { kind: 'say', text: texts.join('\n') } });
      return;
    }
    if (texts.length) this.push({ t: 'think', text: texts.join(' ') });
    for (const u of uses) this.work.push({ action: fromToolUse(u.name, u.input), toolUseId: u.id });
  }
}

/** Template braces in model text must not be filled from our scope. */
const literal = (s: unknown) => String(s ?? '').replace(/\{\{/g, '{ {');

function fromToolUse(name: string, input: Record<string, unknown>): Action {
  switch (name) {
    case 'say':
      return { kind: 'say', text: literal(input.text) };
    case 'ask_human':
      return { kind: 'ask', text: literal(input.question) };
    case 'remember':
      return { kind: 'remember', key: String(input.key || 'note'), value: String(input.value ?? '') };
    case 'done':
      return { kind: 'done' };
    case 'handoff':
      return { kind: 'handoff', to: String(input.to || ''), text: input.text ? literal(input.text) : undefined };
    default:
      return { kind: 'tool', tool: name, rawArgs: input } as any;
  }
}

/** Model-facing schemas for the custom tools the agent was given. */
export function customSchemas(spec: AgentSpec) {
  return (spec.customTools || [])
    .filter((t) => spec.tools.includes(t.name))
    .map((t) => {
      const properties: Record<string, unknown> = {};
      const required: string[] = [];
      for (const [n, p] of Object.entries(t.params)) {
        properties[n] = { type: p.type, ...(p.description ? { description: p.description } : {}), ...(p.enum ? { enum: p.enum } : {}) };
        if (p.required) required.push(n);
      }
      return { name: t.name, description: t.description, inputSchema: { type: 'object', properties, required } };
    });
}

export async function runAgent(opts: RunOptions): Promise<AgentRun> {
  return new AgentRun(opts).runToEnd();
}

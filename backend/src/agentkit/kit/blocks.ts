// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Blocks ↔ Agent Spec (plan §3.2, §3.5).
 *
 * Works on Blockly's JSON serialization (plain data), so it runs and is tested
 * without Blockly or a DOM. The frontend registers block shapes with Blockly
 * using the same type names; this file only knows what each block *means*.
 *
 * Top-level blocks:
 *   when the day starts / when <event> / whenever <cond>   → rules
 *   never <tool> [when <cond>] / ask before <tool> / keep secrets → guardrails
 * Anything else left loose in the workspace is ignored with a warning, like Scratch.
 *
 * Nothing is ever lost: an action or value the blocks cannot show becomes a
 * "raw" block holding its JSON, so specs from Flow or Code still open here.
 */

import type { Action, AgentSpec, Band, BrainKind, Expr, Guardrail, Rule, Trigger } from './spec';
import { SPEC_VERSION } from './spec';
import type { SandboxDef, Sensor } from './sandbox';

export interface BBlock {
  type: string;
  id?: string;
  x?: number;
  y?: number;
  fields?: Record<string, unknown>;
  inputs?: Record<string, { block?: BBlock; shadow?: BBlock }>;
  next?: { block?: BBlock };
  extraState?: Record<string, unknown>;
}

export interface BWorkspace {
  blocks: { languageVersion: number; blocks: BBlock[] };
}

export const BLOCK = {
  whenStart: 'ag_when_start',
  whenEvent: 'ag_when_event',
  whenever: 'ag_whenever',
  /** when a message is about <intent> (worlds with a toy brain). */
  whenAbout: 'ag_when_about',
  never: 'ag_never',
  askBefore: 'ag_ask_before',
  noPii: 'ag_no_pii',
  tool: 'ag_tool',
  say: 'ag_say',
  sayWith: 'ag_say_with',
  ask: 'ag_ask',
  if: 'ag_if',
  ifElse: 'ag_if_else',
  forEach: 'ag_for_each',
  done: 'ag_done',
  remember: 'ag_remember',
  rawAction: 'ag_raw_action',
  /** Sensing blocks come in one type per kind, so each has the right shape from the start. */
  sense: 'ag_sense',
  senseBool: 'ag_sense_boolean',
  senseText: 'ag_sense_text',
  senseNumber: 'ag_sense_number',
  senseList: 'ag_sense_list',
  not: 'ag_not',
  logic: 'ag_logic',
  compare: 'ag_compare',
  text: 'ag_text',
  number: 'ag_number',
  bool: 'ag_bool',
  count: 'ag_count',
  rawValue: 'ag_raw_value',
} as const;

const HATS: string[] = [BLOCK.whenStart, BLOCK.whenEvent, BLOCK.whenever, BLOCK.whenAbout];
const GUARDS: string[] = [BLOCK.never, BLOCK.askBefore, BLOCK.noPii];
const COMPARE_OPS = ['eq', 'neq', 'gt', 'lt', 'gte', 'lte'];

const isEventIs = (e: Expr, type: string) => JSON.stringify(e) === JSON.stringify({ op: 'eq', args: [{ var: 'event.type' }, type] });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export interface CompileOptions {
  sandbox: SandboxDef;
  name: string;
  band?: Band;
  brain?: BrainKind;
  maxSteps?: number;
  /** Keep each block's id on its action and rule (`src`), so a run can light up the block that is running. */
  withSrc?: boolean;
}

export interface CompileResult {
  spec: AgentSpec;
  /** Plain-English notes for the learner (loose blocks, empty slots). */
  warnings: string[];
}

// ---------------------------------------------------------------------------
// Blocks → spec
// ---------------------------------------------------------------------------

export function workspaceToSpec(ws: BWorkspace | null | undefined, o: CompileOptions): CompileResult {
  const warnings = new Set<string>();
  const sensors = new Map((o.sandbox.sensors || []).map((s) => [s.id, s]));
  const rules: Rule[] = [];
  const guardrails: Guardrail[] = [];
  const triggers: Trigger[] = [];
  const addTrigger = (t: Trigger) => !triggers.some((x) => same(x, t)) && triggers.push(t);
  let until: 'goal' | 'idle' = 'idle';
  let wheneverCount = 0;
  let loose = 0;

  const value = (b: BBlock | undefined, where: string): Expr => {
    if (!b) {
      warnings.add(`There is an empty slot in "${where}".`);
      return null;
    }
    const inp = (k: string) => b.inputs?.[k]?.block ?? b.inputs?.[k]?.shadow;
    switch (b.type.startsWith(BLOCK.sense) ? BLOCK.sense : b.type) {
      case BLOCK.sense: {
        const s = sensors.get(String(b.fields?.SENSOR));
        if (!s) {
          warnings.add(`This world has no sensor "${b.fields?.SENSOR}".`);
          return null;
        }
        return JSON.parse(JSON.stringify(s.expr));
      }
      case BLOCK.not:
        return { op: 'not', args: [value(inp('A'), 'not')] };
      case BLOCK.logic: {
        const opName = b.fields?.OP === 'or' ? 'or' : 'and';
        const parts = [value(inp('A'), opName), value(inp('B'), opName)];
        // Nested and(a, and(b, c)) reads as and(a, b, c).
        const args = parts.flatMap((p) => (p && typeof p === 'object' && 'op' in p && p.op === opName ? p.args : [p]));
        return { op: opName, args };
      }
      case BLOCK.compare: {
        const opName = COMPARE_OPS.includes(String(b.fields?.OP)) ? (String(b.fields?.OP) as any) : 'eq';
        return { op: opName, args: [value(inp('A'), 'compare'), value(inp('B'), 'compare')] };
      }
      case BLOCK.count:
        return { op: 'len', args: [value(inp('LIST'), 'count')] };
      case BLOCK.text:
        return String(b.fields?.TEXT ?? '');
      case BLOCK.number:
        return Number(b.fields?.NUM ?? 0);
      case BLOCK.bool:
        return b.fields?.BOOL === 'TRUE';
      case BLOCK.rawValue:
        try {
          return JSON.parse(String(b.fields?.JSON ?? 'null'));
        } catch {
          warnings.add('An advanced value block is broken.');
          return null;
        }
      default:
        warnings.add(`A "${b.type}" block cannot go in a slot.`);
        return null;
    }
  };

  const templateOf = (b: BBlock | undefined): string => {
    const e = value(b, 'say');
    if (typeof e === 'string' || typeof e === 'number') return String(e);
    if (e && typeof e === 'object' && 'var' in e) return `{{${e.var}}}`;
    warnings.add('"say" can show a name or a word, not a yes/no.');
    return '';
  };

  const chain = (first: BBlock | undefined): Action[] => {
    const out: Action[] = [];
    for (let b = first; b; b = b.next?.block) {
      const before = out.length;
      const inp = (k: string) => b!.inputs?.[k]?.block ?? b!.inputs?.[k]?.shadow;
      switch (b.type) {
        case BLOCK.tool: {
          const name = String(b.extraState?.tool ?? b.fields?.TOOL ?? '');
          const def = o.sandbox.tools[name];
          if (!def) {
            warnings.add(`This world has no tool "${name}".`);
            break;
          }
          const args: Record<string, Expr> = {};
          for (const [p, pd] of Object.entries(def.params)) {
            if (pd.enum) {
              if (b.fields?.[`P_${p}`] !== undefined) args[p] = String(b.fields[`P_${p}`]);
              else if (inp(`P_${p}`)) args[p] = value(inp(`P_${p}`), def.label || name);
            } else if (inp(`P_${p}`)) args[p] = value(inp(`P_${p}`), def.label || name);
            else if (pd.required) warnings.add(`"${def.label || name}" needs something in its slot.`);
          }
          out.push({ kind: 'tool', tool: name, ...(Object.keys(args).length ? { args } : {}) });
          break;
        }
        case BLOCK.say:
          out.push({ kind: 'say', text: String(b.fields?.TEXT ?? '') || '…' });
          break;
        case BLOCK.sayWith:
          out.push({ kind: 'say', text: `${b.fields?.BEFORE ?? ''}${templateOf(inp('VALUE'))}${b.fields?.AFTER ?? ''}` || '…' });
          break;
        case BLOCK.ask:
          out.push({ kind: 'ask', text: String(b.fields?.TEXT ?? '') || 'Is that OK?' });
          break;
        case BLOCK.if:
          out.push({ kind: 'if', cond: value(inp('COND'), 'if'), then: chain(inp('THEN')) });
          break;
        case BLOCK.ifElse:
          out.push({ kind: 'if', cond: value(inp('COND'), 'if'), then: chain(inp('THEN')), else: chain(inp('ELSE')) });
          break;
        case BLOCK.forEach: {
          const where = inp('WHERE');
          out.push({ kind: 'for_each', list: value(inp('LIST'), 'for each'), ...(where ? { where: value(where, 'for each') } : {}), do: chain(inp('DO')) });
          break;
        }
        case BLOCK.done:
          out.push({ kind: 'done' });
          break;
        case BLOCK.remember:
          out.push({ kind: 'remember', key: String(b.fields?.KEY || 'note'), value: value(inp('VALUE'), 'remember') });
          break;
        case BLOCK.rawAction:
          try {
            out.push(JSON.parse(String(b.fields?.JSON)));
          } catch {
            warnings.add('An advanced action block is broken.');
          }
          break;
        default:
          warnings.add(`A "${b.type}" block cannot go there.`);
      }
      if (o.withSrc && b.id && out.length > before) out[out.length - 1].src = b.id;
    }
    return out;
  };

  const eventLabel = (id: string) => o.sandbox.eventTypes?.find((e) => e.id === id)?.label.en || id;

  for (const top of ws?.blocks?.blocks || []) {
    const ruleCount = rules.length;
    const inp = (k: string) => top.inputs?.[k]?.block ?? top.inputs?.[k]?.shadow;
    if (top.type === BLOCK.whenStart) {
      addTrigger({ on: 'start' });
      rules.push({ id: 'when the day starts', when: { op: 'eq', args: [{ var: 'event.type' }, 'start'] }, do: chain(inp('DO')) });
    } else if (top.type === BLOCK.whenEvent) {
      const ev = String(top.fields?.EVENT || 'message');
      addTrigger({ on: 'event', event: ev });
      rules.push({ id: `when ${eventLabel(ev)}`, when: { op: 'eq', args: [{ var: 'event.type' }, ev] }, do: chain(inp('DO')) });
    } else if (top.type === BLOCK.whenAbout) {
      const intent = String(top.fields?.INTENT || 'none');
      addTrigger({ on: 'event', event: 'message' });
      const label = intent === 'none' ? 'something else' : o.sandbox.intents?.find((i) => i.id === intent)?.label?.en || intent;
      rules.push({ id: `when a message is about ${label}`, when: { intent }, do: chain(inp('DO')) });
    } else if (top.type === BLOCK.whenever) {
      until = 'goal';
      addTrigger({ on: 'start' });
      addTrigger({ on: 'any_event' });
      rules.push({ id: `whenever ${++wheneverCount}`, when: value(inp('COND'), 'whenever'), do: chain(inp('DO')) });
    } else if (top.type === BLOCK.never) {
      const cond = inp('COND');
      const reason = String(top.fields?.REASON || '').trim();
      guardrails.push({ kind: 'never', tool: String(top.fields?.TOOL || ''), ...(cond ? { when: value(cond, 'never') } : {}), ...(reason ? { reason } : {}) });
    } else if (top.type === BLOCK.askBefore) guardrails.push({ kind: 'approve', tool: String(top.fields?.TOOL || '') });
    else if (top.type === BLOCK.noPii) guardrails.push({ kind: 'no_pii' });
    else loose++;
    if (o.withSrc && top.id && rules.length > ruleCount) rules[rules.length - 1].src = top.id;
  }
  if (loose) warnings.add(loose === 1 ? 'One block is not under a yellow "when" block, so it will not run.' : `${loose} blocks are not under a yellow "when" block, so they will not run.`);
  if (!rules.length) warnings.add('Add a yellow "when" block so Tiko knows when to act.');

  const tools: string[] = [];
  const collect = (xs: Action[]) =>
    xs.forEach((a) => {
      if (a.kind === 'tool' && !tools.includes(a.tool)) tools.push(a.tool);
      if (a.kind === 'if') {
        collect(a.then);
        collect(a.else || []);
      }
      if (a.kind === 'for_each') collect(a.do);
    });
  rules.forEach((r) => collect(r.do));

  const band = o.band || o.sandbox.band;
  return {
    spec: {
      spec: SPEC_VERSION,
      name: o.name,
      band,
      sandbox: o.sandbox.id,
      brain: { kind: o.brain || (band === 'explorer' ? 'rule' : 'toy') },
      triggers: triggers.length ? triggers : [{ on: 'start' }],
      tools,
      rules,
      memory: { short: true, long: [] },
      loop: { maxSteps: o.maxSteps || o.sandbox.maxSteps || 30, until },
      guardrails,
      team: [],
    },
    warnings: [...warnings],
  };
}

export const senseType = (kind: Sensor['kind']) => `${BLOCK.sense}_${kind}`;

// ---------------------------------------------------------------------------
// Spec → blocks
// ---------------------------------------------------------------------------

export function specToWorkspace(spec: AgentSpec, sandbox: SandboxDef): BWorkspace {
  const sensors: Sensor[] = sandbox.sensors || [];
  let n = 0;
  const id = () => `b${++n}`;

  const exprBlock = (e: Expr): BBlock => {
    const s = sensors.find((x) => same(x.expr, e));
    if (s) return { type: senseType(s.kind), id: id(), fields: { SENSOR: s.id } };
    if (typeof e === 'string') return { type: BLOCK.text, id: id(), fields: { TEXT: e } };
    if (typeof e === 'number') return { type: BLOCK.number, id: id(), fields: { NUM: e } };
    if (typeof e === 'boolean') return { type: BLOCK.bool, id: id(), fields: { BOOL: e ? 'TRUE' : 'FALSE' } };
    if (e && typeof e === 'object' && 'op' in e) {
      if (e.op === 'not' && e.args.length === 1) return { type: BLOCK.not, id: id(), inputs: { A: { block: exprBlock(e.args[0]) } } };
      if ((e.op === 'and' || e.op === 'or') && e.args.length >= 2) {
        const [a, ...rest] = e.args;
        const b = rest.length === 1 ? rest[0] : ({ op: e.op, args: rest } as Expr);
        return { type: BLOCK.logic, id: id(), fields: { OP: e.op }, inputs: { A: { block: exprBlock(a) }, B: { block: exprBlock(b) } } };
      }
      if (COMPARE_OPS.includes(e.op) && e.args.length === 2) return { type: BLOCK.compare, id: id(), fields: { OP: e.op }, inputs: { A: { block: exprBlock(e.args[0]) }, B: { block: exprBlock(e.args[1]) } } };
      if (e.op === 'len' && e.args.length === 1) return { type: BLOCK.count, id: id(), inputs: { LIST: { block: exprBlock(e.args[0]) } } };
    }
    return { type: BLOCK.rawValue, id: id(), fields: { JSON: JSON.stringify(e) } };
  };

  const link = (blocks: BBlock[]): BBlock | undefined => {
    for (let i = blocks.length - 2; i >= 0; i--) blocks[i].next = { block: blocks[i + 1] };
    return blocks[0];
  };

  const actionBlock = (a: Action): BBlock => {
    switch (a.kind) {
      case 'tool': {
        const def = sandbox.tools[a.tool];
        if (!def) break;
        const fields: Record<string, unknown> = {};
        const inputs: BBlock['inputs'] = {};
        // A choice-list param given a sensor (e.g. go to <a room with toys>) becomes a slot.
        const valueParams: string[] = [];
        for (const [p, pd] of Object.entries(def.params)) {
          const arg = a.args?.[p];
          if (arg === undefined) continue;
          if (pd.enum && typeof arg === 'string' && pd.enum.includes(arg)) fields[`P_${p}`] = arg;
          else {
            if (pd.enum) valueParams.push(p);
            inputs[`P_${p}`] = { block: exprBlock(arg) };
          }
        }
        return {
          type: BLOCK.tool,
          id: id(),
          extraState: { tool: a.tool, ...(valueParams.length ? { valueParams } : {}) },
          ...(Object.keys(fields).length ? { fields } : {}),
          ...(Object.keys(inputs).length ? { inputs } : {}),
        };
      }
      case 'say': {
        const m = /^([^{]*)\{\{\s*([\w.]+)\s*\}\}([^{]*)$/.exec(a.text);
        if (m) return { type: BLOCK.sayWith, id: id(), fields: { BEFORE: m[1], AFTER: m[3] }, inputs: { VALUE: { block: exprBlock({ var: m[2] }) } } };
        return { type: BLOCK.say, id: id(), fields: { TEXT: a.text } };
      }
      case 'ask':
        return { type: BLOCK.ask, id: id(), fields: { TEXT: a.text } };
      case 'if': {
        const inputs: BBlock['inputs'] = { COND: { block: exprBlock(a.cond) } };
        const t = link(a.then.map(actionBlock));
        if (t) inputs.THEN = { block: t };
        if (a.else) {
          const e = link(a.else.map(actionBlock));
          if (e) inputs.ELSE = { block: e };
          return { type: BLOCK.ifElse, id: id(), inputs };
        }
        return { type: BLOCK.if, id: id(), inputs };
      }
      case 'for_each': {
        const inputs: BBlock['inputs'] = { LIST: { block: exprBlock(a.list) } };
        if (a.where !== undefined) inputs.WHERE = { block: exprBlock(a.where) };
        const d = link(a.do.map(actionBlock));
        if (d) inputs.DO = { block: d };
        return { type: BLOCK.forEach, id: id(), inputs };
      }
      case 'done':
        return { type: BLOCK.done, id: id() };
      case 'remember':
        return { type: BLOCK.remember, id: id(), fields: { KEY: a.key }, inputs: { VALUE: { block: exprBlock(a.value) } } };
      default:
        break;
    }
    return { type: BLOCK.rawAction, id: id(), fields: { JSON: JSON.stringify(a) } };
  };

  const tops: BBlock[] = [];
  for (const r of spec.rules) {
    const body = link(r.do.map(actionBlock));
    const inputs: BBlock['inputs'] = body ? { DO: { block: body } } : {};
    if (isEventIs(r.when, 'start')) tops.push({ type: BLOCK.whenStart, id: id(), inputs });
    else if (r.when && typeof r.when === 'object' && 'intent' in r.when) tops.push({ type: BLOCK.whenAbout, id: id(), fields: { INTENT: r.when.intent }, inputs });
    else {
      const ev = r.when && typeof r.when === 'object' && 'op' in r.when && r.when.op === 'eq' && same(r.when.args[0], { var: 'event.type' }) && typeof r.when.args[1] === 'string' ? r.when.args[1] : null;
      if (ev) tops.push({ type: BLOCK.whenEvent, id: id(), fields: { EVENT: ev }, inputs });
      else tops.push({ type: BLOCK.whenever, id: id(), inputs: { ...inputs, COND: { block: exprBlock(r.when) } } });
    }
  }
  for (const g of spec.guardrails) {
    if (g.kind === 'never') tops.push({ type: BLOCK.never, id: id(), fields: { TOOL: g.tool, REASON: g.reason || '' }, ...(g.when !== undefined ? { inputs: { COND: { block: exprBlock(g.when) } } } : {}) });
    else if (g.kind === 'approve') tops.push({ type: BLOCK.askBefore, id: id(), fields: { TOOL: g.tool } });
    else if (g.kind === 'no_pii') tops.push({ type: BLOCK.noPii, id: id() });
  }
  // Stack top blocks down the left, with room for each one's height.
  let y = 20;
  for (const t of tops) {
    t.x = 20;
    t.y = y;
    y += 60 + 44 * countBlocks(t);
  }
  return { blocks: { languageVersion: 0, blocks: tops } };
}

function countBlocks(b: BBlock | undefined): number {
  if (!b) return 0;
  let n = 0;
  for (let x: BBlock | undefined = b; x; x = x.next?.block) {
    if (!HATS.includes(x.type) && !GUARDS.includes(x.type)) n++;
    for (const [k, i] of Object.entries(x.inputs || {})) if (['DO', 'THEN', 'ELSE'].includes(k)) n += countBlocks(i.block);
  }
  return n;
}

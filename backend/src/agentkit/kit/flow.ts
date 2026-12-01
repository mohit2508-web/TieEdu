// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * The Flow view for rule agents (Maker band, plan §18 "Blocks ⇄ flow
 * canvas"; R4). The same agent as a flowchart: a "When" box per rule,
 * the steps under it, yes/no branches for "if", a loop box for "for each",
 * and the safety rules beside it. Pure and laid out here, so the browser
 * only draws it and tests can check it. Boxes keep the block id (`src`) of
 * the step they show, so the running step lights up and a click finds its
 * block. Version 1 is read-only: you build in Blocks.
 */

import type { Action, AgentSpec, Guardrail } from './spec';
import type { SandboxDef } from './sandbox';
import { exprWords } from './lessons';

export type FlowKind = 'when' | 'tool' | 'say' | 'ask' | 'if' | 'loop' | 'memory' | 'handoff' | 'stop' | 'safety';
export interface FlowNode {
  id: string;
  kind: FlowKind;
  label: string;
  x: number;
  y: number;
  /** The block this box shows (editor ids), when known. */
  src?: string;
}
export interface FlowEdge {
  id: string;
  from: string;
  to: string;
  label?: 'yes' | 'no' | 'each' | 'done';
  /** An edge that goes back up (the loop's "next one"). */
  back?: boolean;
}
export interface Flow {
  nodes: FlowNode[];
  edges: FlowEdge[];
  width: number;
  height: number;
}

export const FLOW_LAYOUT = { w: 220, h: 64, gapY: 34, col: 250 } as const;
const { h: H, gapY: GY, col: COL } = FLOW_LAYOUT;

const plain = (x: string) => x.replace(/_/g, ' ');
/** "{{last.0.answer}}" → "[the best passage with its source]", using the world's own sensor names. */
const fill = (text: string, sb: SandboxDef<any>) =>
  text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_m, p: string) => {
    const sensor = sb.sensors?.find((x) => JSON.stringify(x.expr) === JSON.stringify({ var: p }));
    if (sensor) return `[${sensor.label.en}]`;
    return `[${p === 'event.from' ? 'their name' : plain(p.split('.').filter((x) => !/^\d+$/.test(x)).slice(1).join(' ') || p)}]`;
  });

function label(a: Action, sb: SandboxDef<any>): string {
  switch (a.kind) {
    case 'tool': {
      const name = sb.tools[a.tool]?.label || plain(a.tool);
      const args = Object.entries(a.args || {}).map(([, x]) => (typeof x === 'string' ? fill(x, sb) : exprWords(x, sb)));
      return args.length ? `${name}: ${args.join(', ')}` : name;
    }
    case 'say':
      return `say “${fill(a.text, sb)}”`;
    case 'ask':
      return `ask “${fill(a.text, sb)}”`;
    case 'remember':
      return `remember ${plain(a.key)}`;
    case 'forget':
      return `forget ${plain(a.key)}`;
    case 'if':
      return `${exprWords(a.cond, sb)}?`;
    case 'for_each':
      return `for each of ${exprWords(a.list, sb)}`;
    case 'handoff':
      return `hand over to ${a.to}`;
    case 'done':
      return 'stop';
  }
}
const kindOf = (a: Action): FlowKind => (a.kind === 'tool' ? 'tool' : a.kind === 'say' ? 'say' : a.kind === 'ask' ? 'ask' : a.kind === 'if' ? 'if' : a.kind === 'for_each' ? 'loop' : a.kind === 'handoff' ? 'handoff' : a.kind === 'done' ? 'stop' : 'memory');

/** How many columns a list of steps needs. */
function widthOf(as: Action[]): number {
  let w = 1;
  for (const a of as) {
    if (a.kind === 'if') w = Math.max(w, widthOf(a.then) + (a.else?.length ? widthOf(a.else) : 0));
    if (a.kind === 'for_each') w = Math.max(w, widthOf(a.do));
  }
  return w;
}

function guardText(g: Guardrail, sb: SandboxDef<any>) {
  const t = (n: string) => sb.tools[n]?.label || plain(n);
  if (g.kind === 'never') return `never ${t(g.tool)}`;
  if (g.kind === 'approve') return `ask before ${t(g.tool)}`;
  if (g.kind === 'no_pii') return 'never share personal details';
  return `spend at most $${g.usd}`;
}

export function specToFlow(spec: AgentSpec, sb: SandboxDef<any>): Flow {
  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  let n = 0;
  const add = (kind: FlowKind, text: string, x: number, y: number, src?: string) => {
    const id = src ? `b:${src}` : `n${n++}`;
    nodes.push({ id, kind, label: text, x, y, ...(src ? { src } : {}) });
    return id;
  };
  const link = (from: string, to: string, lbl?: FlowEdge['label'], back?: boolean) => edges.push({ id: `${from}>${to}${lbl ? `:${lbl}` : ''}`, from, to, ...(lbl ? { label: lbl } : {}), ...(back ? { back } : {}) });

  type Tail = { id: string; label?: FlowEdge['label'] };
  /** Lays out steps from (x, y); returns the loose ends and where it finished. */
  const seq = (as: Action[], x: number, y: number, tails: Tail[]): { tails: Tail[]; y: number } => {
    for (const a of as) {
      const id = add(kindOf(a), label(a, sb), x, y, a.src);
      for (const t of tails) link(t.id, id, t.label);
      y += H + GY;
      if (a.kind === 'if') {
        const yes = seq(a.then, x, y, [{ id, label: 'yes' }]);
        const no = a.else?.length ? seq(a.else, x + widthOf(a.then) * COL, y, [{ id, label: 'no' }]) : { tails: [{ id, label: 'no' as const }], y };
        tails = [...yes.tails, ...no.tails];
        y = Math.max(yes.y, no.y);
      } else if (a.kind === 'for_each') {
        const body = seq(a.do, x, y, [{ id, label: 'each' }]);
        for (const t of body.tails) link(t.id, id, undefined, true);
        tails = [{ id, label: 'done' }];
        y = body.y;
      } else tails = [{ id }];
    }
    return { tails, y };
  };

  let x = 0;
  let height = 0;
  for (const r of spec.rules) {
    const head = add('when', `When ${exprWords(r.when, sb)}`, x, 0, r.src);
    const end = seq(r.do, x, H + GY, [{ id: head }]);
    height = Math.max(height, end.y);
    x += widthOf(r.do) * COL;
  }
  if (spec.guardrails.length) {
    add('safety', `Safety: ${spec.guardrails.map((g) => guardText(g, sb)).join('; ')}`, x, 0);
    x += COL;
  }
  return { nodes, edges, width: Math.max(x, COL), height: Math.max(height, H) };
}

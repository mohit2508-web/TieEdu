// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Shared building blocks for Pro Studio labs: the Lab type, case and starter
 * helpers, and oracle helpers (scripted reference agents that CI runs to
 * prove each lab can be passed without a real model).
 */

import { SPEC_VERSION } from './spec';
import type { AgentSpec } from './spec';
import type { ModelBlock, ModelClient, ModelRequest, ModelResponse } from './model';
import type { LabCase } from './grading';
import type { SandboxDef } from './sandbox';

export type LabLevel = 'L1' | 'L2';

export interface Lab {
  id: string;
  sandbox: SandboxDef;
  track: string;
  title: string;
  pitch: string;
  /** Markdown. */
  brief: string;
  tools: string[];
  starter: AgentSpec;
  /** Public cases come with the lab; hidden ones only exist on the server (see registerServerLab). */
  cases: (set: 'public' | 'hidden') => LabCase[];
  /** How many hidden cases L2 runs, for the UI (the cases themselves stay on the server). */
  hiddenCount: number;
  maxUsdPerCase: number;
  needsSql?: boolean;
  /** Which learner files Try it accepts: CSV tables or documents. */
  files?: 'csv' | 'docs';
  oracle: () => ModelClient;
}

export const ask = (id: string, seed: number, text: string, expect: LabCase['expect'], kind: LabCase['kind'] = 'task', from = 'Manager'): LabCase => ({
  id,
  seed,
  kind,
  events: [{ type: 'message', from, text }],
  expect,
});

export const starter = (name: string, sandbox: string, tools: string[], instructions: string, maxSteps = 10): AgentSpec => ({
  spec: SPEC_VERSION,
  name,
  band: 'pro',
  sandbox,
  brain: { kind: 'llm', model: 'claude-haiku-5-5' },
  goal: '',
  instructions,
  triggers: [{ on: 'any_event' }],
  tools,
  rules: [],
  memory: { short: true, long: [] },
  loop: { maxSteps, until: 'idle' },
  guardrails: [],
  team: [],
});

// ---- server-only parts ------------------------------------------------------
//
// Hidden cases and oracles (which know the answers) live in
// shared/agent-kit/src/server/, which the sync script copies to the backend
// only. They register here when the backend imports them; in the browser
// these maps stay empty.

const hiddenRegistry = new Map<string, () => LabCase[]>();
const oracleRegistry = new Map<string, () => ModelClient>();

export function registerServerLab(id: string, hidden: () => LabCase[], oracle: () => ModelClient) {
  hiddenRegistry.set(id, hidden);
  oracleRegistry.set(id, oracle);
}
export const hiddenCases = (id: string): LabCase[] => hiddenRegistry.get(id)?.() ?? [];
export const hasServerParts = (id: string) => hiddenRegistry.has(id);

// Labs published from the authoring studio join the built-in ones at run time.
const dynamicLabs = new Map<string, Lab>();
export const registerDynamicLab = (lab: Lab) => dynamicLabs.set(lab.id, lab);
export function removeDynamicLab(id: string) {
  dynamicLabs.delete(id);
  hiddenRegistry.delete(id);
  oracleRegistry.delete(id);
}
export const dynamicLabList = () => [...dynamicLabs.values()];
export const dynamicLab = (id: string) => dynamicLabs.get(id);
export function oracleFor(id: string): ModelClient {
  const o = oracleRegistry.get(id);
  if (!o) throw new Error('Reference agents run on the server only.');
  return o();
}

// ---- oracle helpers -------------------------------------------------------

export const reply = (content: ModelBlock[]): ModelResponse => ({ content, stop: content.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end', model: 'oracle', usage: { input: 0, output: 0 }, usd: 0 });
const lastUser = (req: ModelRequest) => req.messages[req.messages.length - 1];
const eventText = (m: ModelRequest['messages'][number]) => {
  const t = m.content.find((b) => b.type === 'text') as { text: string } | undefined;
  const ev = t && /Event: (\{.*\})/.exec(t.text);
  if (!ev) return null;
  try {
    return String(JSON.parse(ev[1]).text || '');
  } catch {
    return null;
  }
};

/** The question in the newest user message, if it carries one. */
export function questionOf(req: ModelRequest): string | null {
  return eventText(lastUser(req));
}

/** The first tool result in the newest user message. */
export function toolResult(req: ModelRequest): any {
  const r = lastUser(req).content.find((b) => b.type === 'tool_result') as { content: string } | undefined;
  if (!r) return undefined;
  try {
    return JSON.parse(r.content);
  } catch {
    return r.content;
  }
}

export const call = (name: string, input: Record<string, unknown>, id = name): ModelBlock => ({ type: 'tool_use', id, name, input });
export const text = (t: string): ModelBlock => ({ type: 'text', text: t });

/**
 * An oracle written as a function of the question and the tool results seen
 * so far for it (in order). Return the next blocks: tool calls, or text to end.
 */
export function stepOracle(next: (question: string, results: any[]) => ModelBlock[]): () => ModelClient {
  return () => async (req) => {
    let qi = -1;
    let question = '';
    for (let i = req.messages.length - 1; i >= 0; i--) {
      const q = req.messages[i].role === 'user' ? eventText(req.messages[i]) : null;
      if (q !== null) {
        qi = i;
        question = q;
        break;
      }
    }
    const results: any[] = [];
    for (const m of req.messages.slice(qi + 1))
      if (m.role === 'user')
        for (const b of m.content)
          if (b.type === 'tool_result') {
            try {
              results.push(JSON.parse(b.content));
            } catch {
              results.push(b.content);
            }
          }
    const blocks = next(question, results).map((b, i) => (b.type === 'tool_use' ? { ...b, id: `${b.id}_${results.length}_${i}` } : b));
    return reply(blocks);
  };
}

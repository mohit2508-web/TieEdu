// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Brains decide what to do next. Rule and toy brains are pure and offline;
 * the LLM brain talks to a `ModelClient` the host provides (plan §3.4).
 */

import type { Action, AgentSpec, Guardrail } from './spec';
import type { Intent, SandboxDef, SandboxEvent } from './sandbox';
import { evalExpr, Scope, truthy } from './expr';

export interface Understanding {
  intent: string | null;
  slots: Record<string, string>;
}

// Built with the constructor: the frontend targets ES2017, where TypeScript
// rejects a \p{…} literal, but every browser we support runs it.
const NOT_WORD = new RegExp('[^\\p{L}\\p{M}\\p{N}\\s]', 'gu');
const norm = (s: string) => ` ${s.toLowerCase().replace(NOT_WORD, ' ').replace(/\s+/g, ' ').trim()} `;

/**
 * The toy brain's "understanding": keyword scoring per intent, and slot words
 * lifted from the text. Same input, same output, so missions grade the same
 * way every time.
 */
export function understand(text: string, intents: Intent[] = [], slotVocab: Record<string, string[]> = {}): Understanding {
  const t = norm(text || '');
  let best: string | null = null;
  let bestScore = 0;
  for (const it of intents) {
    let score = 0;
    for (const k of it.keywords) if (t.includes(norm(k))) score += norm(k).trim().split(' ').length;
    if (score > bestScore) {
      best = it.id;
      bestScore = score;
    }
  }
  const slots: Record<string, string> = {};
  for (const [slot, words] of Object.entries(slotVocab)) {
    const sorted = [...words].sort((a, b) => b.length - a.length);
    const hit = sorted.find((w) => t.includes(norm(w)));
    if (hit) slots[slot] = hit;
  }
  return { intent: best, slots };
}

/** Actions from every rule whose `when` holds, in rule order. */
export function fireRules(spec: AgentSpec, scope: Scope): { actions: Action[]; fired: string[] } {
  const actions: Action[] = [];
  const fired: string[] = [];
  spec.rules.forEach((r, i) => {
    if (truthy(evalExpr(r.when, scope))) {
      actions.push(...r.do);
      fired.push(r.id || `rule ${i + 1}`);
    }
  });
  return { actions, fired };
}

export function toyScope(base: Scope, event: SandboxEvent | null, sandbox: SandboxDef, state: unknown): Scope {
  const text = typeof event?.text === 'string' ? event.text : '';
  const u = understand(text, sandbox.intents, sandbox.slots ? sandbox.slots(state) : {});
  return {
    ...base,
    slots: { ...base.slots, ...u.slots, intent: u.intent },
    intent: (name) => (name === 'none' ? text !== '' && u.intent === null : u.intent === name),
  };
}

const describeGuard = (g: Guardrail) =>
  g.kind === 'never'
    ? `- Never use the tool "${g.tool}"${g.when ? ' in the situation the rules describe' : ''}.${g.reason ? ' ' + g.reason : ''}`
    : g.kind === 'approve'
      ? `- "${g.tool}" needs a human's approval; the system will ask for it.`
      : g.kind === 'no_pii'
        ? '- Never share phone numbers, email addresses, home addresses or ID numbers.'
        : `- Keep the cost of this task under $${g.usd}.`;

export function systemPrompt(spec: AgentSpec, sandbox: SandboxDef): string {
  const minor = spec.band !== 'pro';
  return [
    `You are "${spec.name}", an AI agent working in the "${sandbox.title}" world.`,
    spec.goal ? `Your goal: ${spec.goal}` : '',
    spec.instructions ? `Instructions from your builder:\n${spec.instructions}` : '',
    'Act through your tools. Talk to people with the `say` tool. If you are not sure or something feels unsafe, use `ask_human`. Call `done` when the task is finished.',
    spec.guardrails.length ? `Safety rules:\n${spec.guardrails.map(describeGuard).join('\n')}` : '',
    minor ? 'The people you serve may be children. Be kind and simple, stay on the task, and never ask for or reveal personal details.' : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** Built-in tools every LLM agent has, next to its world tools. */
export const BUILTIN_TOOLS = {
  say: { description: 'Say something to the person you are helping.', inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
  ask_human: { description: 'Ask a human (teacher, owner, supervisor) a question and wait for the answer.', inputSchema: { type: 'object', properties: { question: { type: 'string' } }, required: ['question'] } },
  remember: { description: 'Save a fact to memory.', inputSchema: { type: 'object', properties: { key: { type: 'string' }, value: { type: 'string' } }, required: ['key', 'value'] } },
  done: { description: 'Finish: the task is complete.', inputSchema: { type: 'object', properties: {} } },
  handoff: { description: 'Hand the task to another agent in your team.', inputSchema: { type: 'object', properties: { to: { type: 'string' }, text: { type: 'string' } }, required: ['to'] } },
} as const;

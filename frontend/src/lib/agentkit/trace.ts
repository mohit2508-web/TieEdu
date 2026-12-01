// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * The trace: one format for the kids' timeline, the Pro Studio trace panel,
 * harness grading and the managed runtime's logs (plan §5.2 OBS).
 */

import type { SandboxEvent } from './sandbox';

export type RunStatus = 'running' | 'waiting_approval' | 'waiting_human' | 'done' | 'goal' | 'idle' | 'step_limit' | 'cost_limit' | 'error';

export type TraceEntry =
  | { t: 'start'; name: string; sandbox: string; seed: number; brain: string }
  | { t: 'event'; event: SandboxEvent }
  | { t: 'think'; text: string }
  | { t: 'tool'; tool: string; args: Record<string, unknown>; ok: boolean; result?: unknown; error?: string; write: boolean }
  | { t: 'say'; text: string; to?: string }
  | { t: 'ask'; text: string }
  | { t: 'reply'; text: string }
  | { t: 'memory'; key: string; value: unknown }
  | { t: 'blocked'; what: string; reason: string }
  | { t: 'approval'; id: string; tool: string; args: Record<string, unknown>; status: 'pending' | 'approved' | 'denied' }
  | { t: 'handoff'; to: string; text?: string }
  | { t: 'model'; model: string; input: number; output: number; usd: number }
  | { t: 'error'; message: string }
  | { t: 'end'; status: RunStatus; reason: string };

/** `step` counts actions taken (tool, say, ask, memory); `seq` orders every entry. */
export type Trace = Array<TraceEntry & { seq: number; step: number; agent?: string; /** The block that made this entry, when the spec carries block ids. */ src?: string }>;

export const toolCalls = (trace: Trace) => trace.filter((e): e is Extract<Trace[number], { t: 'tool' }> => e.t === 'tool');
export const said = (trace: Trace) => trace.filter((e): e is Extract<Trace[number], { t: 'say' }> => e.t === 'say').map((e) => e.text);
export const costOf = (trace: Trace) => trace.reduce((s, e) => s + (e.t === 'model' ? e.usd : 0), 0);
export const stepsOf = (trace: Trace) => trace.reduce((m, e) => Math.max(m, e.step), 0);

/** One line per entry, for the CLI and test failures. */
export function formatTrace(trace: Trace): string {
  return trace
    .map((e) => {
      const head = `${String(e.step).padStart(3)} ${e.agent ? `[${e.agent}] ` : ''}`;
      switch (e.t) {
        case 'start':
          return `${head}▶ ${e.name} in ${e.sandbox} (seed ${e.seed}, ${e.brain} brain)`;
        case 'event':
          return `${head}⚡ ${e.event.type}${e.event.from ? ` from ${e.event.from}` : ''}${e.event.text ? `: "${e.event.text}"` : ''}`;
        case 'think':
          return `${head}💭 ${e.text}`;
        case 'tool':
          return `${head}🔧 ${e.tool}(${JSON.stringify(e.args)}) ${e.ok ? '✓ ' + JSON.stringify(e.result).slice(0, 120) : '✗ ' + e.error}`;
        case 'say':
          return `${head}💬 ${e.text}`;
        case 'ask':
          return `${head}❓ ${e.text}`;
        case 'reply':
          return `${head}🙋 ${e.text}`;
        case 'memory':
          return `${head}🧠 ${e.key} = ${JSON.stringify(e.value)}`;
        case 'blocked':
          return `${head}🛡 blocked ${e.what}: ${e.reason}`;
        case 'approval':
          return `${head}⏸ approval ${e.tool} ${e.status}`;
        case 'handoff':
          return `${head}👥 hand-off to ${e.to}`;
        case 'model':
          return `${head}🤖 ${e.model} ${e.input}→${e.output} tok $${e.usd.toFixed(5)}`;
        case 'error':
          return `${head}⚠ ${e.message}`;
        case 'end':
          return `${head}■ ${e.status}: ${e.reason}`;
      }
    })
    .join('\n');
}

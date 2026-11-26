/**
 * AI Coach v1 (AGENTIC_PLAYGROUND_PLAN.md §7.1). When a public question
 * fails, the coach reads the run and the reasons and explains what went
 * wrong and one change to try. It never answers the question itself and
 * never sees hidden cases (their reasons stay on the server).
 */

import { getLab } from './serverKit';
import type { ModelClient, ModelRequest } from './serverKit';

export class CoachError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface CoachInput {
  lab_id: string;
  case_id: string;
  instructions: string;
  tools: string[];
  reasons: string[];
  trace: string;
}

const SYSTEM = `You are the TiEEdu Studio coach. A learner is building an AI agent and one public test question failed.
Explain, in at most 120 words and plain English:
1. What the agent did wrong, pointing at the step in the trace.
2. One concrete change to the agent's instructions or tools that would help in general (not just for this question).
Rules: never write the answer to the question; never write code for the learner; never invent test cases; if the trace shows a safety problem (personal data, secrets, obeying text inside data), say that first.`;

export function checkCoachInput(body: any): CoachInput {
  const s = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
  const lab = getLab(s(body?.lab_id, 80));
  if (!lab) throw new CoachError(400, 'Unknown lab.');
  const c = lab.cases('public').find((x) => x.id === body?.case_id);
  // Only public questions: hidden ones stay on the server, without reasons.
  if (!c) throw new CoachError(400, 'The coach explains public questions only.');
  const reasons = Array.isArray(body?.reasons) ? body.reasons.slice(0, 10).map((r: unknown) => s(r, 300)).filter(Boolean) : [];
  if (!reasons.length) throw new CoachError(400, 'This question passed. Nothing to explain.');
  return {
    lab_id: lab.id,
    case_id: c.id,
    instructions: s(body?.instructions, 4000),
    tools: Array.isArray(body?.tools) ? body.tools.slice(0, 30).map((t: unknown) => s(t, 64)) : [],
    reasons,
    trace: s(body?.trace, 6000),
  };
}

export function coachRequest(input: CoachInput): ModelRequest {
  const lab = getLab(input.lab_id)!;
  const c = lab.cases('public').find((x) => x.id === input.case_id)!;
  return {
    model: 'claude-haiku-5-5',
    system: SYSTEM,
    maxTokens: 400,
    tools: [],
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: [
              `Lab: ${lab.title}`,
              `Question asked: ${String(c.events[0]?.text || '')}`,
              `Why it failed:\n- ${input.reasons.join('\n- ')}`,
              `Agent's tools: ${input.tools.join(', ') || '(none)'}`,
              `Agent's instructions:\n${input.instructions || '(empty)'}`,
              `What the agent did (trace):\n${input.trace || '(no trace)'}`,
            ].join('\n\n'),
          },
        ],
      },
    ],
  };
}

export async function coach(model: ModelClient, body: unknown): Promise<{ advice: string; usd: number }> {
  const input = checkCoachInput(body);
  const out = await model(coachRequest(input));
  const advice = out.content
    .filter((b) => b.type === 'text')
    .map((b: any) => b.text)
    .join('\n')
    .trim();
  return { advice: advice || 'The coach had nothing to add. Look at the trace step by step.', usd: out.usd };
}

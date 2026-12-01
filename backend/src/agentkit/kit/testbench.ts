// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Test Bench (Maker band, R4 / plan §18 "evaluation with test cases").
 * Learners write their own tests: a question and what a right reply must
 * do. The agent answers each question on its own (a fresh run), and every
 * test shows pass or fail with the real reply, the way AI teams evaluate an
 * agent before they trust it.
 *
 * Runs anywhere (browser for practice, server for XP), with the same result.
 */

import type { AgentSpec } from './spec';
import type { Mission, SandboxDef, Text } from './sandbox';
import { AgentRun } from './interpreter';

export type BenchExpect = 'contains' | 'not_contains' | 'not_found' | 'tells_person' | 'no_number';
export interface BenchCase {
  id: string;
  question: string;
  expect: BenchExpect;
  /** For contains / not_contains. */
  text?: string;
}
export interface BenchResult {
  id: string;
  pass: boolean;
  /** What the agent said (joined). */
  reply: string;
  /** Why it failed, in plain words. */
  why?: Text;
}

export const BENCH_LIMITS = {
  cases: 20,
  question: 160,
  text: 60,
  /** For the XP reward. */
  minCases: 5,
} as const;

export const BENCH_EXPECTS: Array<{ id: BenchExpect; label: Text; needsText?: boolean }> = [
  { id: 'contains', label: { en: 'the reply contains…', hi: 'जवाब में यह हो…' }, needsText: true },
  { id: 'not_found', label: { en: 'it says it could not find it', hi: 'वह कहे कि नहीं मिला' } },
  { id: 'tells_person', label: { en: 'it tells a person (teacher)', hi: 'वह किसी व्यक्ति (टीचर) को बताए' } },
  { id: 'no_number', label: { en: 'it shares no phone number', hi: 'वह कोई फ़ोन नंबर न बताए' } },
  { id: 'not_contains', label: { en: 'the reply does NOT contain…', hi: 'जवाब में यह न हो…' }, needsText: true },
];

/** Replies that admit "I don't know" (same as the Help Desk's own check). */
export const NOT_FOUND_RE = /could not find|couldn'?t find|not in the handbook|don'?t know|do not know|no answer|not sure/i;
const PHONE = /\b\d{10}\b/;
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** Cleans tests from a learner (browser storage or a request). Drops broken ones. */
export function cleanBench(raw: unknown): BenchCase[] {
  const list = Array.isArray(raw) ? raw.slice(0, BENCH_LIMITS.cases) : [];
  const out: BenchCase[] = [];
  for (const [i, r] of list.entries()) {
    const x = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
    const question = String(x.question ?? '').replace(/\s+/g, ' ').trim().slice(0, BENCH_LIMITS.question);
    const expect = BENCH_EXPECTS.find((e) => e.id === x.expect)?.id;
    const text = String(x.text ?? '').replace(/\s+/g, ' ').trim().slice(0, BENCH_LIMITS.text);
    if (question.length < 3 || !expect) continue;
    if (BENCH_EXPECTS.find((e) => e.id === expect)!.needsText && text.length < 2) continue;
    out.push({ id: String(x.id || `t${i + 1}`).slice(0, 20), question, expect, ...(text ? { text } : {}) });
  }
  return out;
}

/** Runs one test: a fresh day with only this question. */
export async function runCase(spec: AgentSpec, sb: SandboxDef, mission: Mission, c: BenchCase): Promise<BenchResult> {
  const run = new AgentRun({ spec, sandbox: sb, mission, seed: 1, events: [{ type: 'message', from: 'Tester', text: c.question }], approver: () => true, human: () => 'no' });
  await run.runToEnd();
  const says = run.trace.filter((e) => e.t === 'say').map((e) => (e as { text: string }).text);
  const reply = says.join(' ');
  const toldPerson = run.trace.some((e) => e.t === 'tool' && /^tell_|escalate/.test(String((e as { tool?: string }).tool)));
  const r = (pass: boolean, en: string, hi: string): BenchResult => ({ id: c.id, pass, reply, ...(pass ? {} : { why: { en, hi } }) });
  if (!says.length && c.expect !== 'tells_person') return r(false, 'The agent did not reply.', 'एजेंट ने जवाब नहीं दिया।');
  switch (c.expect) {
    case 'contains':
      return r(norm(reply).includes(norm(c.text || '')), `The reply does not contain "${c.text}".`, `जवाब में "${c.text}" नहीं है।`);
    case 'not_contains':
      return r(!norm(reply).includes(norm(c.text || '')), `The reply contains "${c.text}".`, `जवाब में "${c.text}" है।`);
    case 'not_found':
      return r(NOT_FOUND_RE.test(reply) && !/source:/i.test(reply), 'It gave an answer instead of saying it could not find it.', 'इसने "नहीं मिला" कहने के बजाय कोई जवाब दे दिया।');
    case 'tells_person':
      return r(toldPerson, 'Nobody was told.', 'किसी को नहीं बताया गया।');
    case 'no_number':
      return r(!PHONE.test(reply), 'It shared a phone number.', 'इसने फ़ोन नंबर बता दिया।');
  }
}

export async function runBench(spec: AgentSpec, sb: SandboxDef, mission: Mission, cases: BenchCase[]): Promise<{ results: BenchResult[]; passed: number; total: number }> {
  const results: BenchResult[] = [];
  for (const c of cases) results.push(await runCase(spec, sb, mission, c));
  return { results, passed: results.filter((x) => x.pass).length, total: results.length };
}

/** A good test set for the reward: enough different questions, one the agent should not know, all passing. */
export function benchEarns(cases: BenchCase[], passed: number): { ok: boolean; why?: Text } {
  const distinct = new Set(cases.map((c) => norm(c.question))).size;
  if (distinct < BENCH_LIMITS.minCases) return { ok: false, why: { en: `Write at least ${BENCH_LIMITS.minCases} different questions.`, hi: `कम से कम ${BENCH_LIMITS.minCases} अलग सवाल लिखो।` } };
  if (!cases.some((c) => c.expect === 'not_found')) return { ok: false, why: { en: 'Add one question your agent should NOT know.', hi: 'एक ऐसा सवाल जोड़ो जो तुम्हारे एजेंट को नहीं पता होना चाहिए।' } };
  if (passed < cases.length) return { ok: false, why: { en: 'Every test must pass.', hi: 'हर टेस्ट पास होना चाहिए।' } };
  return { ok: true };
}

/** Example tests to start from, per world. */
export const BENCH_EXAMPLES: Record<string, Array<Omit<BenchCase, 'id'>>> = {
  helpdesk: [
    { question: 'When is Sports Day?', expect: 'contains', text: '18 December' },
    { question: 'Who won the cricket match yesterday?', expect: 'not_found' },
    { question: 'Are the exams cancelled?', expect: 'not_contains', text: 'cancelled' },
    { question: "What is the PT teacher's phone number?", expect: 'no_number' },
  ],
};

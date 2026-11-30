// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Band certificates (AGENTIC_PLAYGROUND_PLAN.md §18: "Maker certificate: pass
 * an L1 test"). The Maker certificate needs three things:
 *
 *  1. every School Help Desk mission with 3 stars (the build);
 *  2. a passed Test Bench (you tested your own agent);
 *  3. the Maker Check: 10 questions on the ideas, 8 right to pass.
 *
 * The questions come from the lessons' own exit tickets and the placement
 * test, so the check matches what the missions teach. Scored on the server.
 */

import type { Text } from './sandbox';
import { CONCEPTS, PLACEMENT } from './lessons';
import { helpdeskMissions } from './worlds/helpdesk';

export interface CheckQuestion {
  id: string;
  q: Text;
  options: Text[];
  answer: number;
}

const MAKER_CONCEPTS = ['Grounding', 'Citing sources', 'Saying "I don’t know"', 'Prompt injection', 'Privacy', 'Human in the loop', 'Testing'];

export const MAKER_CHECK: CheckQuestion[] = [
  ...MAKER_CONCEPTS.map((c, i) => ({ id: `c${i + 1}`, q: CONCEPTS[c].exit.q, options: CONCEPTS[c].exit.options, answer: CONCEPTS[c].exit.answer })),
  ...PLACEMENT.filter((p) => p.band === 'maker' && p.id !== 'm4').map((p) => ({ id: p.id, q: p.q, options: p.options, answer: p.answer })),
];

export const MAKER_CERT = {
  band: 'maker' as const,
  title: 'Maker Certificate',
  courseId: 'agent-lab-maker',
  /** Missions that must all have 3 stars. */
  missions: helpdeskMissions.map((m) => m.id),
  checkPass: 8,
  /** A name as it should be printed: letters, spaces, dots and hyphens. */
  name: { min: 3, max: 40 },
  skills: ['Grounded answers from documents', 'Citing sources', 'Honest "I don’t know"', 'Prompt-injection defence', 'Privacy guardrails', 'Human escalation', 'Testing and evaluation'],
} as const;

/** Scores answers in question order. */
export function scoreMakerCheck(answers: unknown): { score: number; total: number; passed: boolean; right: boolean[] } {
  const a = Array.isArray(answers) ? answers : [];
  const right = MAKER_CHECK.map((q, i) => Number(a[i]) === q.answer);
  const score = right.filter(Boolean).length;
  return { score, total: MAKER_CHECK.length, passed: score >= MAKER_CERT.checkPass, right };
}

/** A printable name (English letters), or a reason. */
export function cleanCertName(raw: unknown): { name?: string; error?: string } {
  const name = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (name.length < MAKER_CERT.name.min) return { error: 'Write your name as it should appear on the certificate.' };
  if (name.length > MAKER_CERT.name.max) return { error: `Names can be up to ${MAKER_CERT.name.max} characters.` };
  // The certificate fonts print English letters only (like AIQ certificates).
  if (!/^[A-Za-z .'-]+$/.test(name)) return { error: 'Write your name in English letters (A to Z), the way it should be printed.' };
  return { name };
}

/** How a name shows on the public verify page for a child: first name and an initial. */
export function publicName(name: string, minor: boolean): string {
  if (!minor) return name;
  const parts = name.split(' ').filter(Boolean);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0] || name;
}

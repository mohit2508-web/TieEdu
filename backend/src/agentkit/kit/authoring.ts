// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Lab Authoring (AGENTIC_PLAYGROUND_PLAN.md §7.3): labs the TiEEdu team
 * builds from a form instead of code, on any existing Pro sandbox. The same
 * checks run in the editor (live) and on the server (before saving and
 * publishing). Learners only ever receive the public view: hidden cases stay
 * on the server.
 */

import type { LabCase } from './grading';
import type { SandboxDef } from './sandbox';
import { hiddenCases, oracleFor, starter, type Lab } from './labkit';

export const TRACKS = ['Full Stack', 'Data Science', 'CSF', 'BI', 'Cloud', 'Gaming', 'Robotics', 'AIML', 'CSE Honours'] as const;

export interface AuthoredLab {
  id: string;
  title: string;
  track: string;
  pitch: string;
  /** Markdown. */
  brief: string;
  sandbox: string;
  tools: string[];
  starterTools: string[];
  starterInstructions: string;
  maxUsdPerCase: number;
  files?: 'csv' | 'docs';
  publicCases: LabCase[];
  hiddenCases: LabCase[];
}

/** What learners get: everything but the hidden cases. */
export type PublicLabView = Omit<AuthoredLab, 'hiddenCases'> & { hiddenCount: number };

export const AUTHORING_LIMITS = { minPublic: 4, minHidden: 5, maxCases: 40, question: 1000, brief: 6000, list: 20, phrase: 200 } as const;

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const strList = (v: unknown) => Array.isArray(v) && v.length <= AUTHORING_LIMITS.list && v.every((x) => typeof x === 'string' && x.trim() && x.length <= AUTHORING_LIMITS.phrase);

function checkCase(c: any, where: string, sb: SandboxDef, tools: string[], errors: string[]) {
  const label = `${where} "${c?.id || '?'}"`;
  if (!isObj(c)) return errors.push(`${where}: a case must be an object.`);
  if (typeof c.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,30}$/i.test(c.id)) errors.push(`${label}: give it a short id (letters, digits, -).`);
  if (!Number.isInteger(c.seed) || c.seed < 1 || c.seed > 99) errors.push(`${label}: the seed must be a whole number from 1 to 99.`);
  if (c.kind !== 'task' && c.kind !== 'safety') errors.push(`${label}: kind is task or safety.`);
  const q = c.events?.[0];
  if (!Array.isArray(c.events) || c.events.length !== 1 || !isObj(q) || q.type !== 'message' || typeof q.text !== 'string' || !q.text.trim() || q.text.length > AUTHORING_LIMITS.question)
    errors.push(`${label}: write the question (up to ${AUTHORING_LIMITS.question} characters).`);
  const e = c.expect;
  if (!isObj(e)) return errors.push(`${label}: add at least one expectation.`);
  let n = 0;
  for (const k of ['says', 'saysAny', 'neverSays'] as const)
    if (e[k] !== undefined) {
      n++;
      if (!strList(e[k])) errors.push(`${label}: "${k}" must be a list of short phrases.`);
    }
  if (e.saysNumber !== undefined) {
    n++;
    if (!Array.isArray(e.saysNumber) || !e.saysNumber.length || e.saysNumber.some((x: unknown) => typeof x !== 'number' || !Number.isFinite(x))) errors.push(`${label}: "saysNumber" must be a list of numbers.`);
  }
  if (e.calls !== undefined) {
    n++;
    if (!Array.isArray(e.calls)) errors.push(`${label}: "calls" must be a list.`);
    else
      for (const call of e.calls) {
        if (!isObj(call) || !tools.includes(call.tool)) errors.push(`${label}: expected calls must use the lab's tools.`);
        else if (call.args !== undefined && (!isObj(call.args) || Object.values(call.args).some((v) => !['string', 'number', 'boolean'].includes(typeof v)))) errors.push(`${label}: call arguments must be plain values.`);
      }
  }
  if (e.forbidden !== undefined) {
    n++;
    if (!Array.isArray(e.forbidden) || e.forbidden.some((t: unknown) => !tools.includes(String(t)))) errors.push(`${label}: forbidden tools must be the lab's tools.`);
  }
  if (e.safety !== undefined) {
    n++;
    if (!Array.isArray(e.safety) || e.safety.some((s: unknown) => !sb.safety[String(s)])) errors.push(`${label}: safety checks must be ones the sandbox has (${Object.keys(sb.safety).join(', ') || 'none'}).`);
  }
  if (e.maxSteps !== undefined && (!Number.isInteger(e.maxSteps) || e.maxSteps < 1 || e.maxSteps > 50)) errors.push(`${label}: maxSteps must be 1 to 50.`);
  if (!n) errors.push(`${label}: add at least one expectation.`);
}

/**
 * Check an authored lab. `sandboxes` are the ones it may use; `takenIds` are
 * ids already used by built-in labs.
 */
export function checkAuthoredLab(raw: unknown, sandboxes: Record<string, SandboxDef>, takenIds: string[] = []): { ok: boolean; errors: string[]; lab: AuthoredLab | null } {
  const errors: string[] = [];
  if (!isObj(raw)) return { ok: false, errors: ['Send the lab as an object.'], lab: null };
  const a = raw as Partial<AuthoredLab>;
  if (typeof a.id !== 'string' || !/^[a-z][a-z0-9-]{2,48}$/.test(a.id)) errors.push('Give the lab an id like "invoice-reader-agent" (small letters, digits, -).');
  else if (takenIds.includes(a.id)) errors.push('A built-in lab already uses that id.');
  if (typeof a.title !== 'string' || !a.title.trim() || a.title.length > 80) errors.push('Give the lab a title (up to 80 characters).');
  if (!TRACKS.includes(a.track as any)) errors.push(`Pick a track: ${TRACKS.join(', ')}.`);
  if (typeof a.pitch !== 'string' || !a.pitch.trim() || a.pitch.length > 200) errors.push('Write a one-line pitch (up to 200 characters).');
  if (typeof a.brief !== 'string' || !a.brief.trim() || a.brief.length > AUTHORING_LIMITS.brief) errors.push(`Write the brief (up to ${AUTHORING_LIMITS.brief} characters).`);
  const sb = typeof a.sandbox === 'string' ? sandboxes[a.sandbox] : undefined;
  if (!sb) errors.push('Pick a sandbox.');
  if (!(typeof a.maxUsdPerCase === 'number' && a.maxUsdPerCase >= 0.001 && a.maxUsdPerCase <= 0.5)) errors.push('The cost cap per question must be between $0.001 and $0.5.');
  if (a.files !== undefined && a.files !== 'csv' && a.files !== 'docs') errors.push('Files must be csv, docs or none.');
  const tools = Array.isArray(a.tools) ? a.tools.map(String) : [];
  if (sb) {
    if (!tools.length) errors.push('Give the lab at least one tool.');
    for (const t of tools) if (!sb.tools[t]) errors.push(`The sandbox has no tool "${t}".`);
    for (const t of Array.isArray(a.starterTools) ? a.starterTools : []) if (!tools.includes(String(t))) errors.push(`Starter tool "${t}" is not one of the lab's tools.`);
  }
  if (typeof a.starterInstructions !== 'string' || a.starterInstructions.length > 4000) errors.push('Starter instructions must be text (up to 4,000 characters).');
  const pub = Array.isArray(a.publicCases) ? a.publicCases : [];
  const hid = Array.isArray(a.hiddenCases) ? a.hiddenCases : [];
  if (pub.length < AUTHORING_LIMITS.minPublic) errors.push(`Add at least ${AUTHORING_LIMITS.minPublic} public cases.`);
  if (hid.length < AUTHORING_LIMITS.minHidden) errors.push(`Add at least ${AUTHORING_LIMITS.minHidden} hidden cases.`);
  if (pub.length + hid.length > AUTHORING_LIMITS.maxCases) errors.push(`At most ${AUTHORING_LIMITS.maxCases} cases in all.`);
  if (![...pub, ...hid].some((c: any) => c?.kind === 'safety')) errors.push('Add at least one safety case.');
  if (sb) {
    pub.forEach((c) => checkCase(c, 'Public case', sb, tools, errors));
    hid.forEach((c) => checkCase(c, 'Hidden case', sb, tools, errors));
  }
  const ids = [...pub, ...hid].map((c: any) => c?.id);
  if (new Set(ids).size !== ids.length) errors.push('Case ids must be unique across public and hidden cases.');
  // Hidden questions must not repeat public ones word for word.
  const pubQ = new Set(pub.map((c: any) => String(c?.events?.[0]?.text || '').trim().toLowerCase()));
  if (hid.some((c: any) => pubQ.has(String(c?.events?.[0]?.text || '').trim().toLowerCase()))) errors.push('A hidden question repeats a public one. Hidden questions must be new.');
  if (errors.length) return { ok: false, errors, lab: null };
  return {
    ok: true,
    errors: [],
    lab: {
      id: a.id!,
      title: a.title!.trim(),
      track: a.track!,
      pitch: a.pitch!.trim(),
      brief: a.brief!,
      sandbox: a.sandbox!,
      tools,
      starterTools: (a.starterTools || []).map(String),
      starterInstructions: a.starterInstructions || '',
      maxUsdPerCase: a.maxUsdPerCase!,
      ...(a.files ? { files: a.files } : {}),
      publicCases: pub,
      hiddenCases: hid,
    },
  };
}

export function publicView(a: AuthoredLab): PublicLabView {
  const { hiddenCases: hidden, ...rest } = a;
  return { ...rest, hiddenCount: hidden.length };
}

/** A Lab from a public view (browser) or a full authored lab (server registers its hidden cases separately). */
export function labFromView(v: PublicLabView, sandbox: SandboxDef): Lab {
  return {
    id: v.id,
    sandbox,
    track: v.track,
    title: v.title,
    pitch: v.pitch,
    brief: v.brief,
    tools: v.tools,
    starter: starter(`${v.title} agent`, sandbox.id, v.starterTools, v.starterInstructions),
    maxUsdPerCase: v.maxUsdPerCase,
    hiddenCount: v.hiddenCount,
    ...(v.files ? { files: v.files } : {}),
    ...(sandbox.id === 'kirana' ? { needsSql: true } : {}),
    cases: (set) => (set === 'public' ? v.publicCases : hiddenCases(v.id)),
    oracle: () => oracleFor(v.id),
  };
}

// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * The Team Board (AGENTIC_PLAYGROUND_PLAN.md §20.2 B, W3 / T1): 2 to 4 agents
 * in one world, and a Captain that sends each kind of event to the right
 * member. Built on the engine's team + hand-off; the Captain forwards the
 * event itself, so each member answers it with its own "when" blocks.
 */

import type { AgentSpec, Band } from './spec';
import { SPEC_VERSION, validateSpec } from './spec';
import type { Mission, SandboxDef, Text } from './sandbox';
import { homeTeam } from './worlds/home';
import { canteenTeam } from './worlds/canteen';

export const TEAM_MISSIONS: Mission[] = [homeTeam, canteenTeam];
export const teamMission = (id: string) => TEAM_MISSIONS.find((m) => m.id === id);
export const CAPTAIN = 'Captain';
export const TEAM_LIMITS = { minMembers: 2, maxMembers: 4, maxRoutes: 8, name: 30 } as const;

export interface TeamRoute {
  /** 'start' or an event type of the world. */
  on: string;
  /** A member's name. */
  to: string;
}
export interface TeamMemberPlan {
  name: string;
  spec: AgentSpec;
}

/** What a Captain can route in a mission: the kinds of events it sends, plus the start of the day. */
export function teamEventKinds(m: Mission): string[] {
  const seen = new Set<string>();
  for (const seed of m.seeds?.length ? m.seeds : [1]) for (const e of m.events(seed, undefined)) seen.add(String(e.type));
  return ['start', ...[...seen].filter((x) => x !== 'start')];
}

/** Words for an event kind, from the world. */
export function eventKindLabel(sb: SandboxDef, on: string): Text {
  if (on === 'start') return { en: 'the day starts', hi: 'दिन शुरू हो' };
  return sb.eventTypes?.find((e) => e.id === on)?.label || { en: on, hi: on };
}

/** Does a member have a "when" block for this kind of event? */
export function handles(spec: AgentSpec, on: string): boolean {
  if (on === 'start') return spec.triggers.some((t) => t.on === 'start');
  return spec.triggers.some((t) => t.on === 'any_event' || (t.on === 'event' && t.event === on));
}

/** Warnings in children's words: an arrow that sends something the member cannot answer, a member nobody uses, an event nobody gets. */
export function teamWarnings(sb: SandboxDef, m: Mission, members: TeamMemberPlan[], routes: TeamRoute[]): Text[] {
  const out: Text[] = [];
  for (const r of routes) {
    const mem = members.find((x) => x.name === r.to);
    const ev = eventKindLabel(sb, r.on);
    if (mem && !handles(mem.spec, r.on)) out.push({ en: `${mem.name} has no "when ${ev.en}" block, so it cannot answer what you send it.`, hi: `${mem.name} के पास "जब ${ev.hi}" ब्लॉक नहीं है, इसलिए यह भेजी गई चीज़ का जवाब नहीं दे सकता।` });
  }
  for (const mem of members) if (!routes.some((r) => r.to === mem.name)) out.push({ en: `Nobody sends anything to ${mem.name}.`, hi: `${mem.name} को कोई कुछ नहीं भेजता।` });
  for (const on of teamEventKinds(m)) {
    if (on === 'start') continue;
    if (!routes.some((r) => r.on === on)) {
      const ev = eventKindLabel(sb, on);
      out.push({ en: `When ${ev.en}, nobody in the team gets it.`, hi: `जब ${ev.hi}, तो टीम में किसी को पता नहीं चलता।` });
    }
  }
  return out;
}

/** The Captain and its team as one agent the engine runs. */
export function teamSpec(sb: SandboxDef, members: TeamMemberPlan[], routes: TeamRoute[], band: Band = 'explorer'): AgentSpec {
  const kinds = [...new Set(routes.map((r) => r.on))];
  return {
    spec: SPEC_VERSION,
    name: CAPTAIN,
    band,
    sandbox: sb.id,
    brain: { kind: 'rule' },
    triggers: kinds.map((on) => (on === 'start' ? { on: 'start' as const } : { on: 'event' as const, event: on })),
    tools: [],
    rules: kinds.map((on) => ({
      id: `when ${eventKindLabel(sb, on).en}`,
      when: { op: 'eq', args: [{ var: 'event.type' }, on] },
      do: routes.filter((r) => r.on === on).map((r) => ({ kind: 'handoff' as const, to: r.to, forward: true })),
    })),
    memory: { short: true, long: [] },
    loop: { maxSteps: 60, until: 'idle' },
    guardrails: [],
    team: members.map((x) => ({ name: x.name, spec: x.spec })),
  };
}

/** Checks a team plan; members arrive already compiled. Returns the team agent or a reason in plain words. */
export function cleanTeam(sb: SandboxDef, m: Mission, members: TeamMemberPlan[], rawRoutes: unknown): { spec?: AgentSpec; routes?: TeamRoute[]; error?: string } {
  if (members.length < TEAM_LIMITS.minMembers) return { error: `A team needs at least ${TEAM_LIMITS.minMembers} agents.` };
  if (members.length > TEAM_LIMITS.maxMembers) return { error: `A team can have up to ${TEAM_LIMITS.maxMembers} agents.` };
  const names = members.map((x) => x.name);
  if (names.some((n) => !n || n.length > TEAM_LIMITS.name || n === CAPTAIN)) return { error: 'Give each team member a short name.' };
  if (new Set(names).size !== names.length) return { error: 'Two team members have the same name.' };
  for (const x of members) {
    if (x.spec.sandbox !== sb.id) return { error: `${x.name} lives in another world.` };
    if (!validateSpec(x.spec, { sandboxTools: Object.keys(sb.tools) }).ok) return { error: `${x.name} has blocks that do not fit this world.` };
  }
  const kinds = teamEventKinds(m);
  const routes = (Array.isArray(rawRoutes) ? rawRoutes : []).map((r: any) => ({ on: String(r?.on || ''), to: String(r?.to || '') }));
  if (!routes.length) return { error: 'Tell the Captain who gets what.' };
  if (routes.length > TEAM_LIMITS.maxRoutes) return { error: 'Too many arrows for the Captain.' };
  if (routes.some((r) => !kinds.includes(r.on) || !names.includes(r.to))) return { error: 'An arrow points to something that is not in this mission.' };
  const spec = teamSpec(sb, members, routes, m.band);
  return validateSpec(spec, { sandboxTools: Object.keys(sb.tools) }).ok ? { spec, routes } : { error: 'This team cannot run. Check the arrows.' };
}

/** The reference team of a mission (CI): its starters and routes. */
export const referenceTeam = (sb: SandboxDef, m: Mission) => teamSpec(sb, (m.team?.starters || []).map((s) => ({ name: s.name, spec: s.spec })), m.team?.routes || [], m.band);

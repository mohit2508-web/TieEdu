// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Team-up suggestions (AGENTIC_PLAYGROUND_PLAN.md §20.2, W4). Given some
 * agents (yours, or your squad's), find teams that could win a team mission:
 * every kind of event the mission sends is handled by a member, and at least
 * two members have a job. Also says what is still missing, so a learner knows
 * which agent to build next.
 */

import type { AgentSpec } from './spec';
import type { Text } from './sandbox';
import { TEAM_LIMITS, TEAM_MISSIONS, handles, teamEventKinds, type TeamRoute } from './teams';

export interface AgentForTeam {
  /** Opaque, unique in the list. */
  key: string;
  name: string;
  emoji: string;
  /** Lab name of the maker (for squad suggestions). */
  owner: string;
  mine: boolean;
  world: string;
  spec: AgentSpec;
}

export interface TeamUp {
  mission_id: string;
  title: Text;
  world: string;
  picks: Array<{ key: string; name: string; emoji: string; owner: string; mine: boolean; handles: string[] }>;
  routes: TeamRoute[];
  /** Event kinds no agent in the list can answer yet. */
  missing: string[];
  /** Every kind covered and at least two members with a job. */
  complete: boolean;
}

/** Best teams for each team mission, from the agents given. `needFriend`: only teams with someone else's agent and one of mine. */
export function suggestTeamUps(agents: AgentForTeam[], opts: { needFriend?: boolean } = {}): TeamUp[] {
  const out: TeamUp[] = [];
  for (const m of TEAM_MISSIONS) {
    const kinds = teamEventKinds(m).filter((k) => k !== 'start');
    const pool = agents.filter((a) => a.world === m.sandbox && a.spec.rules.length && kinds.some((k) => handles(a.spec, k)));
    if (!pool.length) continue;
    const picks: AgentForTeam[] = [];
    const covered = new Set<string>();
    // Greedy cover: the agent that answers the most uncovered kinds; mine first on a tie (or a friend's, to make it a team-up).
    while (picks.length < TEAM_LIMITS.maxMembers && covered.size < kinds.length) {
      const gain = (a: AgentForTeam) => kinds.filter((k) => !covered.has(k) && handles(a.spec, k)).length;
      const rest = pool.filter((a) => !picks.includes(a) && gain(a) > 0);
      if (!rest.length) break;
      const friendNeeded = opts.needFriend && !picks.some((p) => !p.mine);
      rest.sort((a, b) => gain(b) - gain(a) || Number(friendNeeded ? !b.mine : b.mine) - Number(friendNeeded ? !a.mine : a.mine));
      picks.push(rest[0]);
      kinds.forEach((k) => handles(rest[0].spec, k) && covered.add(k));
    }
    // One agent that does everything still needs a team-mate with a job.
    if (picks.length === 1) {
      const mate = pool.find((a) => a !== picks[0] && kinds.some((k) => handles(a.spec, k)));
      if (mate) picks.push(mate);
    }
    // Spread the jobs: each kind goes to the first pick that handles it, but every pick gets at least one kind if it can.
    const routes: TeamRoute[] = [];
    const busy = new Map<string, number>();
    for (const k of kinds) {
      const able = picks.filter((p) => handles(p.spec, k));
      if (!able.length) continue;
      able.sort((a, b) => (busy.get(a.key) || 0) - (busy.get(b.key) || 0));
      routes.push({ on: k, to: able[0].key });
      busy.set(able[0].key, (busy.get(able[0].key) || 0) + 1);
    }
    const used = picks.filter((p) => busy.get(p.key));
    if (opts.needFriend && !(used.some((p) => p.mine) && used.some((p) => !p.mine))) continue;
    const missing = kinds.filter((k) => !routes.some((r) => r.on === k));
    out.push({
      mission_id: m.id,
      title: { en: m.title, hi: m.hi?.title || m.title },
      world: m.sandbox,
      picks: used.map((p) => ({ key: p.key, name: p.name, emoji: p.emoji, owner: p.owner, mine: p.mine, handles: kinds.filter((k) => routes.some((r) => r.on === k && r.to === p.key)) })),
      routes,
      missing,
      complete: !missing.length && used.length >= TEAM_LIMITS.minMembers,
    });
  }
  return out.sort((a, b) => Number(b.complete) - Number(a.complete) || a.missing.length - b.missing.length);
}

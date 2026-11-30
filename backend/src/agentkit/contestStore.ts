/**
 * Team contests (W5, T4): the weekly Team Arena and the monthly Agent Jam.
 * A squad enters a team of its own agents (no ready-made starters). Every
 * entry is scored here on five secret days; five entries per squad per
 * contest, the best counts. Boards show squad names and badges only (squad
 * names come from a safe list). After a contest closes, every member of the
 * top three squads gets XP, and the Jam's best squads go to the showcase.
 */

import { getPool, isDbReachable } from '../db/client';
import { TEAM_CONTEST_LIMITS, XP_RULES, arenaScore, contestScenario, dayKey, jamAt, jamFor, lastJam, teamArenaFor, weekKey } from './kit';
import type { ArenaScore, ContestKind, Mission } from './kit';
import { LabDeps, LabError, afterAward, canShare, compileTeam, secretSeeds } from './labStore';
import type { SquadStore } from './squadStore';

export interface ContestEntry {
  kind: ContestKind;
  /** A week (Monday, IST) for the Team Arena, a month (YYYY-MM) for the Jam. */
  period: string;
  squad_id: string;
  scenario: string;
  squad_name: string;
  squad_emoji: string;
  /** Frozen team: member names with their blocks, and the Captain's arrows. */
  team: { members: Array<{ name: string; workspace: unknown }>; routes: Array<{ on: string; to: string }> };
  score: number;
  detail: ArenaScore;
  tries: number;
  best_at: string;
  submitted_by: string;
}
export interface ContestWinner {
  rank: number;
  name: string;
  emoji: string;
  score: number;
  members: number;
}
export interface ContestResult {
  kind: ContestKind;
  period: string;
  scenario: string;
  winners: ContestWinner[];
  settled_at: string;
}

export interface ContestStore {
  get(kind: ContestKind, period: string, squadId: string): Promise<ContestEntry | null>;
  save(e: ContestEntry): Promise<void>;
  top(kind: ContestKind, period: string, limit: number): Promise<ContestEntry[]>;
  rank(kind: ContestKind, period: string, score: number, bestAt: string): Promise<{ ahead: number; total: number }>;
  result(kind: ContestKind, period: string): Promise<ContestResult | null>;
  /** Saves a result once; false when it was already there. */
  addResult(r: ContestResult): Promise<boolean>;
  results(kind: ContestKind, limit: number): Promise<ContestResult[]>;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const better = (a: ContestEntry, b: ContestEntry) => b.score - a.score || a.best_at.localeCompare(b.best_at);
const k3 = (kind: string, period: string, sq: string) => `${kind}|${period}|${sq}`;

export class MemoryContestStore implements ContestStore {
  rows = new Map<string, ContestEntry>();
  res = new Map<string, ContestResult>();
  async get(kind: ContestKind, period: string, sq: string) {
    const e = this.rows.get(k3(kind, period, sq));
    return e ? clone(e) : null;
  }
  async save(e: ContestEntry) {
    this.rows.set(k3(e.kind, e.period, e.squad_id), clone(e));
  }
  private of(kind: string, period: string) {
    return [...this.rows.values()].filter((e) => e.kind === kind && e.period === period);
  }
  async top(kind: ContestKind, period: string, limit: number) {
    return this.of(kind, period).sort(better).slice(0, limit).map(clone);
  }
  async rank(kind: ContestKind, period: string, score: number, bestAt: string) {
    const all = this.of(kind, period);
    return { ahead: all.filter((e) => e.score > score || (e.score === score && e.best_at < bestAt)).length, total: all.length };
  }
  async result(kind: ContestKind, period: string) {
    const r = this.res.get(`${kind}|${period}`);
    return r ? clone(r) : null;
  }
  async addResult(r: ContestResult) {
    const key = `${r.kind}|${r.period}`;
    if (this.res.has(key)) return false;
    this.res.set(key, clone(r));
    return true;
  }
  async results(kind: ContestKind, limit: number) {
    return [...this.res.values()].filter((r) => r.kind === kind).sort((a, b) => b.period.localeCompare(a.period)).slice(0, limit).map(clone);
  }
}

const iso = (v: any) => new Date(v).toISOString();
export class PgContestStore implements ContestStore {
  private q = (sql: string, args: unknown[] = []) => getPool().query(sql, args);
  private row = (r: any): ContestEntry => ({
    kind: r.kind, period: r.period, squad_id: r.squad_id, scenario: r.scenario, squad_name: r.squad_name, squad_emoji: r.squad_emoji, team: r.team,
    score: r.score, detail: r.detail, tries: r.tries, best_at: iso(r.best_at), submitted_by: r.submitted_by,
  });
  async get(kind: ContestKind, period: string, sq: string) {
    const r = await this.q('SELECT * FROM pg_al_contest WHERE kind = $1 AND period = $2 AND squad_id = $3', [kind, period, sq]);
    return r.rows[0] ? this.row(r.rows[0]) : null;
  }
  async save(e: ContestEntry) {
    await this.q(
      `INSERT INTO pg_al_contest (kind, period, squad_id, scenario, squad_name, squad_emoji, team, score, detail, tries, best_at, submitted_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       ON CONFLICT (kind, period, squad_id) DO UPDATE SET squad_name = EXCLUDED.squad_name, squad_emoji = EXCLUDED.squad_emoji, team = EXCLUDED.team,
         score = EXCLUDED.score, detail = EXCLUDED.detail, tries = EXCLUDED.tries, best_at = EXCLUDED.best_at, submitted_by = EXCLUDED.submitted_by`,
      [e.kind, e.period, e.squad_id, e.scenario, e.squad_name, e.squad_emoji, JSON.stringify(e.team), e.score, JSON.stringify(e.detail), e.tries, e.best_at, e.submitted_by]
    );
  }
  async top(kind: ContestKind, period: string, limit: number) {
    return (await this.q("SELECT kind, period, squad_id, scenario, squad_name, squad_emoji, '{}'::jsonb AS team, score, detail, tries, best_at, submitted_by FROM pg_al_contest WHERE kind = $1 AND period = $2 ORDER BY score DESC, best_at ASC LIMIT $3", [kind, period, limit])).rows.map(this.row);
  }
  async rank(kind: ContestKind, period: string, score: number, bestAt: string) {
    const r = await this.q('SELECT COUNT(*) FILTER (WHERE score > $3 OR (score = $3 AND best_at < $4))::int AS ahead, COUNT(*)::int AS total FROM pg_al_contest WHERE kind = $1 AND period = $2', [kind, period, score, bestAt]);
    return { ahead: r.rows[0].ahead, total: r.rows[0].total };
  }
  private res = (r: any): ContestResult => ({ kind: r.kind, period: r.period, scenario: r.scenario, winners: r.winners, settled_at: iso(r.settled_at) });
  async result(kind: ContestKind, period: string) {
    const r = await this.q('SELECT * FROM pg_al_contest_result WHERE kind = $1 AND period = $2', [kind, period]);
    return r.rows[0] ? this.res(r.rows[0]) : null;
  }
  async addResult(x: ContestResult) {
    const r = await this.q('INSERT INTO pg_al_contest_result (kind, period, scenario, winners, settled_at) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING', [x.kind, x.period, x.scenario, JSON.stringify(x.winners), x.settled_at]);
    return (r.rowCount || 0) > 0;
  }
  async results(kind: ContestKind, limit: number) {
    return (await this.q('SELECT * FROM pg_al_contest_result WHERE kind = $1 ORDER BY period DESC LIMIT $2', [kind, limit])).rows.map(this.res);
  }
}

export async function runContestMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_al_contest (
      kind TEXT NOT NULL, period TEXT NOT NULL, squad_id TEXT NOT NULL, scenario TEXT NOT NULL, squad_name TEXT NOT NULL, squad_emoji TEXT NOT NULL,
      team JSONB NOT NULL, score INT NOT NULL, detail JSONB NOT NULL, tries INT NOT NULL DEFAULT 1, best_at TIMESTAMPTZ NOT NULL, submitted_by TEXT NOT NULL,
      PRIMARY KEY (kind, period, squad_id)
    );
    CREATE INDEX IF NOT EXISTS pg_al_contest_board ON pg_al_contest (kind, period, score DESC, best_at ASC);
    CREATE TABLE IF NOT EXISTS pg_al_contest_result (
      kind TEXT NOT NULL, period TEXT NOT NULL, scenario TEXT NOT NULL, winners JSONB NOT NULL, settled_at TIMESTAMPTZ NOT NULL,
      PRIMARY KEY (kind, period)
    );
  `);
  return true;
}

let store: ContestStore = new MemoryContestStore();
export const contestStore = () => store;
export const setContestStore = (s: ContestStore) => (store = s);
export async function runContestBoot() {
  if (await runContestMigrations()) setContestStore(new PgContestStore());
}

// ---------------------------------------------------------------- logic
export interface ContestDeps {
  contest: ContestStore;
  squads: SquadStore;
  lab: LabDeps;
}

const WEEK = 7 * 864e5;
const XP = {
  tarena: { enter: XP_RULES.teamArena, top: XP_RULES.teamArenaTop },
  jam: { enter: XP_RULES.jam, top: XP_RULES.jamTop },
} as const;
const scenarioView = (m: Mission) => ({ id: m.id, world: m.sandbox, title: m.title, hi: m.hi, pitch: m.pitch, story: m.story, goals: m.goals, safety: m.safety, par: m.par, team: m.team?.starters.map((s) => ({ name: s.name, emoji: s.emoji, role: s.role })) || [] });
const boardRow = (e: ContestEntry, i: number) => ({ rank: i + 1, name: e.squad_name, emoji: e.squad_emoji, score: e.score, safe: e.detail.safe, members: e.team.members?.length || 0 });

/** Close a finished contest once: the top squads' members get XP, the result is kept. */
export async function settleContest(d: ContestDeps, kind: ContestKind, period: string, scenario: string) {
  if (await d.contest.result(kind, period)) return;
  const top = await d.contest.top(kind, period, Math.max(TEAM_CONTEST_LIMITS.top, TEAM_CONTEST_LIMITS.showcase));
  const winners: ContestWinner[] = top.slice(0, TEAM_CONTEST_LIMITS.showcase).map((e, i) => ({ rank: i + 1, name: e.squad_name, emoji: e.squad_emoji, score: e.score, members: e.team.members?.length || 0 }));
  if (!(await d.contest.addResult({ kind, period, scenario, winners, settled_at: new Date().toISOString() }))) return;
  for (const e of top.slice(0, TEAM_CONTEST_LIMITS.top)) {
    for (const m of await d.squads.members(e.squad_id)) {
      if (await d.lab.store.addXp(`${kind}-top:${period}`, m.user_id, XP[kind].top, `${kind}-top`)) await afterAward(d.lab, m.user_id);
    }
  }
}

/** My squad's line in a contest. */
async function mine(d: ContestDeps, kind: ContestKind, period: string, squadId: string | null) {
  if (!squadId) return null;
  const e = await d.contest.get(kind, period, squadId);
  if (!e) return null;
  const { ahead, total } = await d.contest.rank(kind, period, e.score, e.best_at);
  return { score: e.score, detail: e.detail, tries: e.tries, tries_left: Math.max(0, TEAM_CONTEST_LIMITS.entries - e.tries), rank: ahead + 1, total, team: e.team };
}

async function squadOf(d: ContestDeps, uid: string | null) {
  if (!uid) return null;
  const m = await d.squads.memberOf(uid);
  return m ? d.squads.get(m.squad_id) : null;
}

/** This week's Team Arena: the scenario, the squad board, my squad's entry and last week's result. */
export async function currentTeamArena(d: ContestDeps, uid: string | null, at = Date.now()) {
  const week = weekKey(at);
  const m = teamArenaFor(week);
  const lastWeek = weekKey(at - WEEK);
  await settleContest(d, 'tarena', lastWeek, teamArenaFor(lastWeek).id);
  const sq = await squadOf(d, uid);
  const last = sq ? await mine(d, 'tarena', lastWeek, sq.id) : null;
  const lastResult = await d.contest.result('tarena', lastWeek);
  return {
    week,
    closes_at: new Date(Date.parse(`${week}T00:00:00+05:30`) + WEEK).toISOString(),
    scenario: scenarioView(m),
    limits: TEAM_CONTEST_LIMITS,
    board: (await d.contest.top('tarena', week, TEAM_CONTEST_LIMITS.board)).map(boardRow),
    total: (await d.contest.rank('tarena', week, Number.MAX_SAFE_INTEGER, '')).total,
    squad: sq ? { name: sq.name, emoji: sq.emoji } : null,
    mine: sq ? await mine(d, 'tarena', week, sq.id) : null,
    last: last ? { week: lastWeek, scenario: lastResult?.scenario || '', score: last.score, rank: last.rank, total: last.total, top: last.rank <= TEAM_CONTEST_LIMITS.top } : null,
  };
}

/** The Jam now: its weekend, the surprise scenario (only while open), the board, my squad, and the showcase. */
export async function currentJam(d: ContestDeps, uid: string | null, at = Date.now()) {
  const j = jamAt(at);
  const prev = lastJam(at);
  await settleContest(d, 'jam', prev.month, jamFor(prev.month).id);
  const sq = await squadOf(d, uid);
  const open = j.state === 'open';
  const showcase = (await d.contest.results('jam', 6)).filter((r) => r.winners.length).map((r) => ({ month: r.period, scenario: contestScenario(r.scenario)?.title || r.scenario, winners: r.winners }));
  return {
    month: j.month,
    state: j.state,
    opens_at: new Date(j.opens).toISOString(),
    closes_at: new Date(j.closes).toISOString(),
    scenario: open ? scenarioView(jamFor(j.month)) : null,
    limits: TEAM_CONTEST_LIMITS,
    board: open ? (await d.contest.top('jam', j.month, TEAM_CONTEST_LIMITS.board)).map(boardRow) : [],
    total: open ? (await d.contest.rank('jam', j.month, Number.MAX_SAFE_INTEGER, '')).total : 0,
    squad: sq ? { name: sq.name, emoji: sq.emoji } : null,
    mine: open && sq ? await mine(d, 'jam', j.month, sq.id) : null,
    showcase,
  };
}

/** An official entry for my squad: frozen team, scored on secret days; the best of five counts. */
export async function submitContest(d: ContestDeps, kind: ContestKind, uid: string, body: any, at = Date.now()) {
  let period: string;
  let m: Mission;
  if (kind === 'tarena') {
    period = weekKey(at);
    m = teamArenaFor(period);
    if (body?.scenario && body.scenario !== m.id) throw new LabError(409, 'A new Team Arena week has started. Open this week’s challenge.');
  } else {
    const j = jamAt(at);
    if (j.state !== 'open') throw new LabError(409, 'The Agent Jam is not open right now.');
    period = j.month;
    m = jamFor(period);
    if (body?.scenario && body.scenario !== m.id) throw new LabError(409, 'This is not this Jam’s challenge.');
  }
  const p = await d.lab.store.getProfile(uid);
  if (!p?.display_name) throw new LabError(400, 'Make your Lab Passport first.');
  if (!canShare(p)) throw new LabError(403, 'Ask a grown-up to say yes first. Open your Passport to send them a link.');
  const sq = await squadOf(d, uid);
  if (!sq) throw new LabError(403, 'Join or make a squad first. Team contests are for squads.');
  const team = compileTeam(m, body, { starters: false });
  const old = await d.contest.get(kind, period, sq.id);
  if (old && old.tries >= TEAM_CONTEST_LIMITS.entries) throw new LabError(429, `Your squad has used its ${TEAM_CONTEST_LIMITS.entries} entries. Your best one counts.`);
  const detail = await arenaScore(team.spec, m, secretSeeds(kind, period, TEAM_CONTEST_LIMITS.secretDays));
  const t = new Date(at).toISOString();
  const improved = !old || detail.score > old.score;
  const frozen = { members: team.raw.map((x: any) => ({ name: String(x?.name || '').slice(0, 40), workspace: x?.workspace })), routes: team.routes };
  const entry: ContestEntry = improved
    ? { kind, period, squad_id: sq.id, scenario: m.id, squad_name: sq.name, squad_emoji: sq.emoji, team: frozen, score: detail.score, detail, tries: (old?.tries || 0) + 1, best_at: t, submitted_by: uid }
    : { ...old!, tries: old!.tries + 1, squad_name: sq.name, squad_emoji: sq.emoji };
  await d.contest.save(entry);
  let xp = 0;
  if (await d.lab.store.addXp(`${kind}:${period}`, uid, XP[kind].enter, kind)) xp = XP[kind].enter;
  await d.lab.store.addDay(uid, dayKey(at));
  const { ahead, total } = await d.contest.rank(kind, period, entry.score, entry.best_at);
  const after = await afterAward(d.lab, uid);
  return { score: detail.score, detail, best: entry.score, improved, tries_left: TEAM_CONTEST_LIMITS.entries - entry.tries, rank: ahead + 1, total, xp_gained: xp, ...after };
}

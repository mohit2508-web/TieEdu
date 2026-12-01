/**
 * The Weekly Arena (W3). One scenario a week; every entry is a frozen copy of
 * the learner's blocks, scored here on five secret days that change every
 * week (§21.10). Five entries a week, the best one counts. The board shows
 * Lab names and bots only, and any learner can hide from it.
 */

import { getPool, isDbReachable } from '../db/client';
import { ARENA_LIMITS, DEFAULT_BOT, XP_RULES, arenaById, arenaFor, arenaScore, dayKey, validateSpec, weekKey, workspaceToSpec, FREE_WORLDS } from './kit';
import type { ArenaScore, MyBotLook } from './kit';
import { LabDeps, LabError, afterAward, secretSeeds } from './labStore';

export interface ArenaEntry {
  week: string;
  user_id: string;
  scenario: string;
  name: string;
  bot: MyBotLook | null;
  hidden: boolean;
  workspace: unknown;
  score: number;
  detail: ArenaScore;
  tries: number;
  best_at: string;
}

export interface ArenaStore {
  get(week: string, uid: string): Promise<ArenaEntry | null>;
  save(e: ArenaEntry): Promise<void>;
  /** Best first; ties go to whoever reached the score first. */
  top(week: string, limit: number): Promise<ArenaEntry[]>;
  /** How many entries are ahead of this one, and how many there are. */
  rank(week: string, score: number, bestAt: string): Promise<{ ahead: number; total: number }>;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const better = (a: ArenaEntry, b: ArenaEntry) => b.score - a.score || a.best_at.localeCompare(b.best_at);

export class MemoryArenaStore implements ArenaStore {
  rows = new Map<string, ArenaEntry>();
  async get(week: string, uid: string) {
    const e = this.rows.get(`${week}|${uid}`);
    return e ? clone(e) : null;
  }
  async save(e: ArenaEntry) {
    this.rows.set(`${e.week}|${e.user_id}`, clone(e));
  }
  async top(week: string, limit: number) {
    return [...this.rows.values()].filter((e) => e.week === week).sort(better).slice(0, limit).map(clone);
  }
  async rank(week: string, score: number, bestAt: string) {
    const all = [...this.rows.values()].filter((e) => e.week === week);
    return { ahead: all.filter((e) => e.score > score || (e.score === score && e.best_at < bestAt)).length, total: all.length };
  }
}

const iso = (v: any) => new Date(v).toISOString();
export class PgArenaStore implements ArenaStore {
  private q = (sql: string, args: unknown[] = []) => getPool().query(sql, args);
  private row = (r: any): ArenaEntry => ({ week: r.week, user_id: r.user_id, scenario: r.scenario, name: r.name, bot: r.bot, hidden: r.hidden, workspace: r.workspace, score: r.score, detail: r.detail, tries: r.tries, best_at: iso(r.best_at) });
  async get(week: string, uid: string) {
    const r = await this.q('SELECT * FROM pg_al_arena WHERE week = $1 AND user_id = $2', [week, uid]);
    return r.rows[0] ? this.row(r.rows[0]) : null;
  }
  async save(e: ArenaEntry) {
    await this.q(
      `INSERT INTO pg_al_arena (week, user_id, scenario, name, bot, hidden, workspace, score, detail, tries, best_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (week, user_id) DO UPDATE SET name = EXCLUDED.name, bot = EXCLUDED.bot, hidden = EXCLUDED.hidden, workspace = EXCLUDED.workspace,
         score = EXCLUDED.score, detail = EXCLUDED.detail, tries = EXCLUDED.tries, best_at = EXCLUDED.best_at`,
      [e.week, e.user_id, e.scenario, e.name, e.bot ? JSON.stringify(e.bot) : null, e.hidden, JSON.stringify(e.workspace), e.score, JSON.stringify(e.detail), e.tries, e.best_at]
    );
  }
  async top(week: string, limit: number) {
    return (await this.q('SELECT week, user_id, scenario, name, bot, hidden, NULL AS workspace, score, detail, tries, best_at FROM pg_al_arena WHERE week = $1 ORDER BY score DESC, best_at ASC LIMIT $2', [week, limit])).rows.map(this.row);
  }
  async rank(week: string, score: number, bestAt: string) {
    const r = await this.q('SELECT COUNT(*) FILTER (WHERE score > $2 OR (score = $2 AND best_at < $3))::int AS ahead, COUNT(*)::int AS total FROM pg_al_arena WHERE week = $1', [week, score, bestAt]);
    return { ahead: r.rows[0].ahead, total: r.rows[0].total };
  }
}

export async function runArenaMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_al_arena (
      week TEXT NOT NULL, user_id TEXT NOT NULL, scenario TEXT NOT NULL, name TEXT NOT NULL, bot JSONB, hidden BOOLEAN NOT NULL DEFAULT FALSE,
      workspace JSONB NOT NULL, score INT NOT NULL, detail JSONB NOT NULL, tries INT NOT NULL DEFAULT 1, best_at TIMESTAMPTZ NOT NULL,
      PRIMARY KEY (week, user_id)
    );
    CREATE INDEX IF NOT EXISTS pg_al_arena_board ON pg_al_arena (week, score DESC, best_at ASC);
  `);
  return true;
}

let store: ArenaStore = new MemoryArenaStore();
export const arenaStore = () => store;
export const setArenaStore = (s: ArenaStore) => (store = s);
export async function runArenaBoot() {
  if (await runArenaMigrations()) setArenaStore(new PgArenaStore());
}

// ---------------------------------------------------------------- logic
export interface ArenaDeps {
  arena: ArenaStore;
  lab: LabDeps;
}

const WEEK = 7 * 864e5;
/** When this Arena week closes: next Monday 00:00 IST. */
const closesAt = (week: string) => new Date(Date.parse(`${week}T00:00:00+05:30`) + WEEK).toISOString();
const publicEntry = (e: ArenaEntry, i: number) => ({ rank: i + 1, name: e.hidden ? null : e.name, bot: e.hidden ? null : e.bot, score: e.score, safe: e.detail.safe });
const topCut = (total: number) => Math.max(1, Math.ceil(total * 0.1));

/** Last week's result for this learner; pays the top-10% XP the first time it is seen. */
async function settle(d: ArenaDeps, uid: string, at: number) {
  const last = weekKey(at - WEEK);
  const mine = await d.arena.get(last, uid);
  if (!mine) return null;
  const { ahead, total } = await d.arena.rank(last, mine.score, mine.best_at);
  const rank = ahead + 1;
  const top = rank <= topCut(total);
  let xp = 0;
  if (top && (await d.lab.store.addXp(`arena-top:${last}`, uid, XP_RULES.arenaTop, 'arena-top'))) xp = XP_RULES.arenaTop;
  return { week: last, scenario: mine.scenario, score: mine.score, rank, total, top, xp_gained: xp };
}

/** This week's Arena: the scenario, the board, my entry, and last week's result. */
export async function currentArena(d: ArenaDeps, uid: string | null, at = Date.now()) {
  const week = weekKey(at);
  const m = arenaFor(week);
  const board = (await d.arena.top(week, ARENA_LIMITS.board)).map(publicEntry);
  const total = (await d.arena.rank(week, Number.MAX_SAFE_INTEGER, '')).total;
  let me = null;
  let last = null;
  if (uid) {
    const e = await d.arena.get(week, uid);
    if (e) {
      const { ahead } = await d.arena.rank(week, e.score, e.best_at);
      me = { score: e.score, detail: e.detail, tries: e.tries, tries_left: Math.max(0, ARENA_LIMITS.entriesPerWeek - e.tries), rank: ahead + 1, hidden: e.hidden, workspace: e.workspace };
    }
    last = await settle(d, uid, at);
  }
  return {
    week,
    closes_at: closesAt(week),
    scenario: { id: m.id, world: m.sandbox, title: m.title, hi: m.hi, pitch: m.pitch, story: m.story, goals: m.goals, safety: m.safety, par: m.par },
    limits: ARENA_LIMITS,
    board,
    total,
    me,
    last,
  };
}

const WORK_MAX = 64_000;

/** An official entry: frozen blocks, scored on this week's secret days; the best of five counts. */
export async function submitArena(d: ArenaDeps, uid: string, body: any, at = Date.now()) {
  const week = weekKey(at);
  const m = arenaFor(week);
  if (body?.scenario && body.scenario !== m.id) throw new LabError(409, 'A new Arena week has started. Open this week’s challenge.');
  const p = await d.lab.store.getProfile(uid);
  if (!p?.display_name) throw new LabError(400, 'Make your Lab Passport first, so the board can show your Lab name.');
  const ws = body?.workspace;
  if (!ws || typeof ws !== 'object' || JSON.stringify(ws).length > WORK_MAX) throw new LabError(400, 'These blocks could not be read.');
  const sb = FREE_WORLDS.find((w) => w.id === m.sandbox)!;
  const spec = workspaceToSpec(ws, { sandbox: sb, name: `${p.display_name}'s agent`, band: m.band }).spec;
  if (!spec || !spec.rules.length) throw new LabError(400, 'Your agent needs at least one "when" block.');
  if (!validateSpec(spec, { sandboxTools: Object.keys(sb.tools) }).ok) throw new LabError(400, 'This agent does not fit the Arena world.');
  const old = await d.arena.get(week, uid);
  if (old && old.tries >= ARENA_LIMITS.entriesPerWeek) throw new LabError(429, `You have used your ${ARENA_LIMITS.entriesPerWeek} entries this week. Your best one counts.`);
  const detail = await arenaScore(spec, m, secretSeeds('arena', week, ARENA_LIMITS.secretDays));
  const t = new Date(at).toISOString();
  const improved = !old || detail.score > old.score;
  const entry: ArenaEntry = improved
    ? { week, user_id: uid, scenario: m.id, name: p.display_name, bot: p.bot || DEFAULT_BOT, hidden: !!p.board_hidden, workspace: ws, score: detail.score, detail, tries: (old?.tries || 0) + 1, best_at: t }
    : { ...old!, tries: old!.tries + 1, name: p.display_name, bot: p.bot || DEFAULT_BOT, hidden: !!p.board_hidden };
  await d.arena.save(entry);
  let xp = 0;
  if (await d.lab.store.addXp(`arena:${week}`, uid, XP_RULES.arena, 'arena')) xp = XP_RULES.arena;
  await d.lab.store.addDay(uid, dayKey(at));
  const { ahead, total } = await d.arena.rank(week, entry.score, entry.best_at);
  const after = await afterAward(d.lab, uid);
  return { score: detail.score, detail, best: entry.score, improved, tries_left: ARENA_LIMITS.entriesPerWeek - entry.tries, rank: ahead + 1, total, xp_gained: xp, ...after };
}

/** Practice scenarios by id (the editor needs the Mission). */
export const arenaScenario = (id: string) => arenaById(id);

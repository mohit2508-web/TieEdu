/**
 * Agent Town (W5, T5). One town per squad with four jobs. A member puts one
 * of their own agents in a job (a frozen copy of its blocks). Every day
 * (IST) the town lives a new day: each job is scored here on that day, and
 * the town score is the average. Squad members see the jobs, who holds
 * them (Lab names), today's scores and the last week. A member whose agent
 * does its job perfectly gets a little XP once a day.
 */

import { getPool, isDbReachable } from '../db/client';
import { FREE_WORLDS, TOWN_JOBS, TOWN_LIMITS, XP_RULES, arenaScore, dayKey, jobsPerMember, moderationFlags, townDaySeed, townJob, townLevel, townScore, validateSpec, workspaceToSpec } from './kit';
import type { TownJob } from './kit';
import { LabDeps, LabError, afterAward, canShare } from './labStore';
import type { SquadStore } from './squadStore';

export interface TownSeat {
  user_id: string;
  name: string;
  emoji: string;
  workspace: unknown;
  set_at: string;
}
export interface Town {
  squad_id: string;
  jobs: Partial<Record<TownJob['id'], TownSeat>>;
  best: number;
  updated_at: string;
}
export interface TownDay {
  squad_id: string;
  day: string;
  score: number;
  jobs: Partial<Record<TownJob['id'], { score: number; safe: boolean; goals: number }>>;
  computed_at: string;
}

export interface TownStore {
  get(squadId: string): Promise<Town | null>;
  save(t: Town): Promise<void>;
  day(squadId: string, day: string): Promise<TownDay | null>;
  saveDay(d: TownDay): Promise<void>;
  days(squadId: string, limit: number): Promise<TownDay[]>;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
export class MemoryTownStore implements TownStore {
  towns = new Map<string, Town>();
  dayRows = new Map<string, TownDay>();
  async get(id: string) {
    const t = this.towns.get(id);
    return t ? clone(t) : null;
  }
  async save(t: Town) {
    this.towns.set(t.squad_id, clone(t));
  }
  async day(id: string, day: string) {
    const r = this.dayRows.get(`${id}|${day}`);
    return r ? clone(r) : null;
  }
  async saveDay(d: TownDay) {
    this.dayRows.set(`${d.squad_id}|${d.day}`, clone(d));
  }
  async days(id: string, limit: number) {
    return [...this.dayRows.values()].filter((r) => r.squad_id === id).sort((a, b) => b.day.localeCompare(a.day)).slice(0, limit).map(clone);
  }
}

const iso = (v: any) => new Date(v).toISOString();
export class PgTownStore implements TownStore {
  private q = (sql: string, args: unknown[] = []) => getPool().query(sql, args);
  async get(id: string) {
    const r = await this.q('SELECT * FROM pg_al_town WHERE squad_id = $1', [id]);
    const x = r.rows[0];
    return x ? { squad_id: x.squad_id, jobs: x.jobs || {}, best: x.best, updated_at: iso(x.updated_at) } : null;
  }
  async save(t: Town) {
    await this.q(
      `INSERT INTO pg_al_town (squad_id, jobs, best, updated_at) VALUES ($1,$2,$3,$4)
       ON CONFLICT (squad_id) DO UPDATE SET jobs = EXCLUDED.jobs, best = EXCLUDED.best, updated_at = EXCLUDED.updated_at`,
      [t.squad_id, JSON.stringify(t.jobs), t.best, t.updated_at]
    );
  }
  private dayRow = (x: any): TownDay => ({ squad_id: x.squad_id, day: x.day, score: x.score, jobs: x.jobs || {}, computed_at: iso(x.computed_at) });
  async day(id: string, day: string) {
    const r = await this.q('SELECT * FROM pg_al_town_day WHERE squad_id = $1 AND day = $2', [id, day]);
    return r.rows[0] ? this.dayRow(r.rows[0]) : null;
  }
  async saveDay(d: TownDay) {
    await this.q(
      `INSERT INTO pg_al_town_day (squad_id, day, score, jobs, computed_at) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (squad_id, day) DO UPDATE SET score = EXCLUDED.score, jobs = EXCLUDED.jobs, computed_at = EXCLUDED.computed_at`,
      [d.squad_id, d.day, d.score, JSON.stringify(d.jobs), d.computed_at]
    );
  }
  async days(id: string, limit: number) {
    return (await this.q('SELECT * FROM pg_al_town_day WHERE squad_id = $1 ORDER BY day DESC LIMIT $2', [id, limit])).rows.map(this.dayRow);
  }
}

export async function runTownMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_al_town (
      squad_id TEXT PRIMARY KEY, jobs JSONB NOT NULL DEFAULT '{}'::jsonb, best INT NOT NULL DEFAULT 0, updated_at TIMESTAMPTZ NOT NULL
    );
    CREATE TABLE IF NOT EXISTS pg_al_town_day (
      squad_id TEXT NOT NULL, day TEXT NOT NULL, score INT NOT NULL, jobs JSONB NOT NULL, computed_at TIMESTAMPTZ NOT NULL,
      PRIMARY KEY (squad_id, day)
    );
  `);
  return true;
}

let store: TownStore = new MemoryTownStore();
export const townStore = () => store;
export const setTownStore = (s: TownStore) => (store = s);
export async function runTownBoot() {
  if (await runTownMigrations()) setTownStore(new PgTownStore());
}

// ---------------------------------------------------------------- logic
export interface TownDeps {
  town: TownStore;
  squads: SquadStore;
  lab: LabDeps;
}

const WORK_MAX = 64_000;
const worldOf = (id: string) => FREE_WORLDS.find((w) => w.id === id)!;
const compile = (j: TownJob, seat: TownSeat) => workspaceToSpec(seat.workspace as never, { sandbox: worldOf(j.mission.sandbox), name: seat.name, band: j.mission.band }).spec;

/** Who may use the town: a member of a squad with a Passport (and a guardian's yes for children). */
async function member(d: TownDeps, uid: string) {
  const p = await d.lab.store.getProfile(uid);
  if (!p?.display_name) throw new LabError(400, 'Make your Lab Passport first.');
  if (!canShare(p)) throw new LabError(403, 'Ask a grown-up to say yes first. Open your Passport to send them a link.');
  const m = await d.squads.memberOf(uid);
  const sq = m ? await d.squads.get(m.squad_id) : null;
  if (!sq) throw new LabError(403, 'Agent Town belongs to a squad. Make or join one with your friends first.');
  const members = await d.squads.members(sq.id);
  return { squad: sq, members };
}

/** Plays every job on today's day. Pays the daily XP to holders whose agent did its job perfectly. `at` is the same clock as the town's updated_at, so a changed job is always replayed. */
async function liveDay(d: TownDeps, t: Town, day: string, at: number): Promise<TownDay> {
  const seed = townDaySeed(day);
  const jobs: TownDay['jobs'] = {};
  for (const j of TOWN_JOBS) {
    const seat = t.jobs[j.id];
    if (!seat) continue;
    const r = await arenaScore(compile(j, seat), j.mission, [seed]);
    jobs[j.id] = { score: r.score, safe: r.safe, goals: r.goals };
    if (r.score === 1000 && (await d.lab.store.addXp(`town:${day}:${seat.user_id}`, seat.user_id, XP_RULES.townDay, 'town'))) await afterAward(d.lab, seat.user_id);
  }
  const row: TownDay = { squad_id: t.squad_id, day, score: townScore(Object.fromEntries(Object.entries(jobs).map(([k, v]) => [k, v!.score]))), jobs, computed_at: new Date(at).toISOString() };
  await d.town.saveDay(row);
  if (row.score > t.best) {
    t.best = row.score;
    await d.town.save(t);
  }
  return row;
}

/** My squad's town today: jobs, holders (Lab names), scores, level and the last week. */
export async function myTown(d: TownDeps, uid: string, at = Date.now()) {
  const { squad, members } = await member(d, uid);
  const t = (await d.town.get(squad.id)) || { squad_id: squad.id, jobs: {}, best: 0, updated_at: new Date(0).toISOString() };
  // Jobs of members who left are freed.
  const ids = new Set(members.map((m) => m.user_id));
  let changed = false;
  for (const j of TOWN_JOBS) if (t.jobs[j.id] && !ids.has(t.jobs[j.id]!.user_id)) (delete t.jobs[j.id], (changed = true));
  if (changed) (t.updated_at = new Date(at).toISOString()), await d.town.save(t);
  const day = dayKey(at);
  let today = await d.town.day(squad.id, day);
  if (!today || today.computed_at <= t.updated_at) today = await liveDay(d, t, day, at);
  const names = new Map<string, string>();
  for (const m of members) names.set(m.user_id, (await d.lab.store.getProfile(m.user_id))?.display_name || 'A learner');
  const lv = townLevel(t.best);
  const mineCount = TOWN_JOBS.filter((j) => t.jobs[j.id]?.user_id === uid).length;
  return {
    squad: { name: squad.name, emoji: squad.emoji, size: members.length },
    day,
    score: today.score,
    best: t.best,
    level: lv.now,
    next: lv.next,
    jobs_each: jobsPerMember(members.length),
    my_jobs: mineCount,
    jobs: TOWN_JOBS.map((j) => {
      const seat = t.jobs[j.id];
      const r = today!.jobs[j.id];
      return {
        id: j.id,
        mission: j.mission.id,
        world: j.mission.sandbox,
        title: j.title,
        duty: j.duty,
        emoji: j.emoji,
        holder: seat ? { agent: seat.name, emoji: seat.emoji, by: names.get(seat.user_id) || 'A learner', mine: seat.user_id === uid } : null,
        today: r || null,
      };
    }),
    history: (await d.town.days(squad.id, TOWN_LIMITS.history)).map((x) => ({ day: x.day, score: x.score })).reverse(),
  };
}

/** Put one of my agents in a job (or take it out with `clear`). */
export async function setTownJob(d: TownDeps, uid: string, body: any, at = Date.now()) {
  const { squad, members } = await member(d, uid);
  const j = townJob(String(body?.job || ''));
  if (!j) throw new LabError(400, 'That job is not in Agent Town.');
  const t = (await d.town.get(squad.id)) || { squad_id: squad.id, jobs: {}, best: 0, updated_at: new Date(0).toISOString() };
  const seat = t.jobs[j.id];
  const ids = new Set(members.map((m) => m.user_id));
  if (seat && seat.user_id !== uid && ids.has(seat.user_id)) throw new LabError(409, 'A friend in your squad already does this job.');
  if (body?.clear) {
    if (!seat || seat.user_id !== uid) throw new LabError(404, 'Your agent is not in this job.');
    delete t.jobs[j.id];
  } else {
    const held = TOWN_JOBS.filter((x) => x.id !== j.id && t.jobs[x.id]?.user_id === uid).length;
    if (held >= jobsPerMember(members.length)) throw new LabError(409, `Each member can do up to ${jobsPerMember(members.length)} ${jobsPerMember(members.length) === 1 ? 'job' : 'jobs'}, so everyone gets a turn.`);
    const ws = body?.workspace;
    if (!ws || typeof ws !== 'object' || JSON.stringify(ws).length > WORK_MAX) throw new LabError(400, 'These blocks could not be read.');
    const name = String(body?.name || '').replace(/\s+/g, ' ').trim().slice(0, 30) || 'My agent';
    if (moderationFlags([name]).length) throw new LabError(400, 'Give this agent a different name first: no personal details.');
    const emoji = String(body?.emoji || '🤖').slice(0, 8);
    const sb = worldOf(j.mission.sandbox);
    const spec = workspaceToSpec(ws, { sandbox: sb, name, band: j.mission.band }).spec;
    if (!spec.rules.length) throw new LabError(400, 'Your agent needs at least one "when" block.');
    if (!validateSpec(spec, { sandboxTools: Object.keys(sb.tools) }).ok) throw new LabError(400, `This agent does not fit ${j.title.en}. Use an agent from this world.`);
    t.jobs[j.id] = { user_id: uid, name, emoji, workspace: ws, set_at: new Date(at).toISOString() };
  }
  t.updated_at = new Date(at).toISOString();
  await d.town.save(t);
  await d.lab.store.addDay(uid, dayKey(at));
  return myTown(d, uid, at);
}

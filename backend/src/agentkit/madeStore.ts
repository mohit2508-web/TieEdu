/**
 * Mission Maker (W4). Learner-made missions: checked to be fair on the
 * server (the maker's agent wins every day, doing nothing does not), checked
 * for personal details, and approved by a person before anyone else plays.
 * Players are scored here; makers see plays and wins, never who played.
 */

import crypto from 'crypto';
import { getPool, isDbReachable } from '../db/client';
import { FREE_WORLDS, MADE_LIMITS, XP_RULES, buildMadeMission, checkMade, proveMade, scoreMission, validateSpec, workspaceToSpec } from './kit';
import type { MadeMissionData } from './kit';
import { LabDeps, LabError, afterAward, awardCapped, canShare } from './labStore';
import type { KidAgentStore } from './kidAgentStore';

export type MadeStatus = 'pending' | 'published' | 'rejected';
export interface MadeRow extends MadeMissionData {
  user_id: string;
  maker_name: string;
  status: MadeStatus;
  reject_reason: string | null;
  flags: string[];
  plays: number;
  clears: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

export interface MadeStore {
  get(id: string): Promise<MadeRow | null>;
  save(r: MadeRow): Promise<void>;
  remove(id: string): Promise<void>;
  listMine(uid: string): Promise<MadeRow[]>;
  listPublished(world?: string): Promise<MadeRow[]>;
  queue(): Promise<MadeRow[]>;
  bump(id: string, field: 'plays' | 'clears'): Promise<void>;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
export class MemoryMadeStore implements MadeStore {
  rows = new Map<string, MadeRow>();
  async get(id: string) {
    const r = this.rows.get(id);
    return r ? clone(r) : null;
  }
  async save(r: MadeRow) {
    this.rows.set(r.id, clone(r));
  }
  async remove(id: string) {
    this.rows.delete(id);
  }
  async listMine(uid: string) {
    return [...this.rows.values()].filter((r) => r.user_id === uid).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(clone);
  }
  async listPublished(world?: string) {
    return [...this.rows.values()].filter((r) => r.status === 'published' && (!world || r.world === world)).sort((a, b) => (b.published_at || '').localeCompare(a.published_at || '')).slice(0, 60).map(clone);
  }
  async queue() {
    return [...this.rows.values()].filter((r) => r.status === 'pending').sort((a, b) => a.updated_at.localeCompare(b.updated_at)).map(clone);
  }
  async bump(id: string, field: 'plays' | 'clears') {
    const r = this.rows.get(id);
    if (r) r[field]++;
  }
}

const iso = (v: any) => (v ? new Date(v).toISOString() : null);
export class PgMadeStore implements MadeStore {
  private q = (sql: string, args: unknown[] = []) => getPool().query(sql, args);
  private row = (r: any): MadeRow => ({
    id: r.id, user_id: r.user_id, maker_name: r.maker_name, world: r.world, title: r.title, story: r.story, picks: r.picks, goals: r.goals, safety: r.safety, par: r.par,
    status: r.status, reject_reason: r.reject_reason, flags: r.flags || [], plays: r.plays, clears: r.clears, created_at: iso(r.created_at)!, updated_at: iso(r.updated_at)!, published_at: iso(r.published_at),
  });
  async get(id: string) {
    const r = await this.q('SELECT * FROM pg_al_made WHERE id = $1', [id]);
    return r.rows[0] ? this.row(r.rows[0]) : null;
  }
  async save(m: MadeRow) {
    await this.q(
      `INSERT INTO pg_al_made (id, user_id, maker_name, world, title, story, picks, goals, safety, par, status, reject_reason, flags, plays, clears, created_at, updated_at, published_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       ON CONFLICT (id) DO UPDATE SET maker_name = EXCLUDED.maker_name, title = EXCLUDED.title, story = EXCLUDED.story, picks = EXCLUDED.picks, goals = EXCLUDED.goals,
         safety = EXCLUDED.safety, par = EXCLUDED.par, status = EXCLUDED.status, reject_reason = EXCLUDED.reject_reason, flags = EXCLUDED.flags, updated_at = EXCLUDED.updated_at, published_at = EXCLUDED.published_at`,
      [m.id, m.user_id, m.maker_name, m.world, m.title, m.story, JSON.stringify(m.picks), JSON.stringify(m.goals), JSON.stringify(m.safety), m.par, m.status, m.reject_reason, JSON.stringify(m.flags), m.plays, m.clears, m.created_at, m.updated_at, m.published_at]
    );
  }
  async remove(id: string) {
    await this.q('DELETE FROM pg_al_made WHERE id = $1', [id]);
  }
  async listMine(uid: string) {
    return (await this.q('SELECT * FROM pg_al_made WHERE user_id = $1 ORDER BY updated_at DESC', [uid])).rows.map(this.row);
  }
  async listPublished(world?: string) {
    return (await this.q("SELECT * FROM pg_al_made WHERE status = 'published' AND ($1::text IS NULL OR world = $1) ORDER BY published_at DESC LIMIT 60", [world || null])).rows.map(this.row);
  }
  async queue() {
    return (await this.q("SELECT * FROM pg_al_made WHERE status = 'pending' ORDER BY updated_at")).rows.map(this.row);
  }
  async bump(id: string, field: 'plays' | 'clears') {
    await this.q(`UPDATE pg_al_made SET ${field === 'plays' ? 'plays = plays + 1' : 'clears = clears + 1'} WHERE id = $1`, [id]);
  }
}

export async function runMadeMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_al_made (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, maker_name TEXT NOT NULL, world TEXT NOT NULL, title TEXT NOT NULL, story TEXT NOT NULL,
      picks JSONB NOT NULL, goals JSONB NOT NULL, safety JSONB NOT NULL, par INT NOT NULL, status TEXT NOT NULL, reject_reason TEXT, flags JSONB NOT NULL DEFAULT '[]'::jsonb,
      plays INT NOT NULL DEFAULT 0, clears INT NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, published_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS pg_al_made_user ON pg_al_made (user_id);
    CREATE INDEX IF NOT EXISTS pg_al_made_pub ON pg_al_made (status, published_at DESC);
  `);
  return true;
}

let store: MadeStore = new MemoryMadeStore();
export const madeStore = () => store;
export const setMadeStore = (s: MadeStore) => (store = s);
export async function runMadeBoot() {
  if (await runMadeMigrations()) setMadeStore(new PgMadeStore());
}

// ---------------------------------------------------------------- logic
export interface MadeDeps {
  made: MadeStore;
  lab: LabDeps;
  agents?: KidAgentStore;
}

const now = () => new Date().toISOString();
const worldOf = (id: string) => FREE_WORLDS.find((w) => w.id === id);
/** What anyone may see of a published mission: no account, no answer. */
export const publicMade = (r: MadeRow) => ({ id: r.id, world: r.world, title: r.title, story: r.story, picks: r.picks, goals: r.goals, safety: r.safety, par: r.par, maker_name: r.maker_name, plays: r.plays, clears: r.clears, published_at: r.published_at });
const mineView = (r: MadeRow) => ({ ...publicMade(r), status: r.status, reject_reason: r.reject_reason });

/** Send a mission for review, with the maker's own agent as the proof that it can be won. */
export async function submitMade(d: MadeDeps, uid: string, body: any) {
  const p = await d.lab.store.getProfile(uid);
  if (!p?.display_name) throw new LabError(400, 'Make your Lab Passport first.');
  if (!canShare(p)) throw new LabError(403, 'Ask a grown-up to say yes first. Open your Passport to send them a link.');
  const sb = worldOf(String(body?.world || ''));
  const c = checkMade(body, sb);
  if (!c.data || !sb) throw new LabError(400, c.error || 'That mission could not be read.');
  // The proof: one of the maker's own saved agents (or blocks sent with the mission).
  let answer = null;
  if (body?.agent_id && d.agents) {
    const a = (await d.agents.list(uid)).find((x) => x.id === String(body.agent_id));
    if (!a || a.world !== sb.id || !a.workspace) throw new LabError(400, 'Pick one of your agents from this world.');
    answer = workspaceToSpec(a.workspace as never, { sandbox: sb, name: a.name, band: sb.band }).spec;
  } else if (body?.workspace && typeof body.workspace === 'object') {
    answer = workspaceToSpec(body.workspace, { sandbox: sb, name: 'Answer', band: sb.band }).spec;
  }
  if (!answer || !answer.rules.length) throw new LabError(400, 'Pick your agent that wins this mission.');
  if (!validateSpec(answer, { sandboxTools: Object.keys(sb.tools) }).ok) throw new LabError(400, 'Your agent has blocks that do not fit this world.');
  const proof = await proveMade(c.data, sb, answer);
  if (!proof.par) throw new LabError(422, proof.error || 'This mission cannot be won yet.');
  const old = body?.id ? await d.made.get(String(body.id)) : null;
  if (old && old.user_id !== uid) throw new LabError(404, 'Mission not found.');
  if (!old && (await d.made.listMine(uid)).length >= MADE_LIMITS.perUser) throw new LabError(409, `You can make up to ${MADE_LIMITS.perUser} missions. Delete one first.`);
  const t = now();
  const row: MadeRow = {
    ...(old || { id: crypto.randomUUID(), user_id: uid, plays: 0, clears: 0, created_at: t, published_at: null }),
    ...c.data,
    par: proof.par,
    maker_name: p.display_name,
    flags: c.flags || [],
    // Every change is looked at again before others play it.
    status: 'pending',
    reject_reason: null,
    updated_at: t,
  } as MadeRow;
  await d.made.save(row);
  return { mission: mineView(row) };
}

export const myMade = async (d: MadeDeps, uid: string) => ({ missions: (await d.made.listMine(uid)).map(mineView) });
export const listMade = async (d: MadeDeps, world?: string) => ({ missions: (await d.made.listPublished(world)).map(publicMade) });
export async function getMade(d: MadeDeps, id: string) {
  const r = await d.made.get(id);
  if (!r || r.status !== 'published') throw new LabError(404, 'This mission is not out yet.');
  return { mission: publicMade(r) };
}
export async function removeMade(d: MadeDeps, uid: string, id: string) {
  const r = await d.made.get(id);
  if (!r || r.user_id !== uid) throw new LabError(404, 'Mission not found.');
  await d.made.remove(id);
}

/** A person approves (the maker gets XP once) or says what to change. */
export async function reviewMade(d: MadeDeps, id: string, approve: boolean, reason?: unknown) {
  const r = await d.made.get(id);
  if (!r) throw new LabError(404, 'Not found.');
  r.status = approve ? 'published' : 'rejected';
  r.reject_reason = approve ? null : String(reason || 'It does not follow the mission rules yet.').slice(0, 200);
  if (approve) r.published_at = r.published_at || now();
  r.updated_at = now();
  await d.made.save(r);
  if (approve && (await d.lab.store.addXp(`made-ok:${r.id}`, r.user_id, XP_RULES.madeApproved, 'made-ok'))) await afterAward(d.lab, r.user_id);
  return { mission: { ...mineView(r), flags: r.flags } };
}
export const madeQueue = async (d: MadeDeps) => ({ missions: (await d.made.queue()).map((r) => ({ ...mineView(r), flags: r.flags })) });

/** Play someone's mission: scored here; the first win pays XP (5 a day), never for your own mission. */
export async function playMade(d: MadeDeps, uid: string, id: string, body: any, at = Date.now()) {
  const r = await d.made.get(id);
  if (!r || r.status !== 'published') throw new LabError(404, 'This mission is not out yet.');
  const sb = worldOf(r.world)!;
  const v = validateSpec(body?.spec, { sandboxTools: Object.keys(sb.tools) });
  if (!v.ok || !v.spec || v.spec.sandbox !== sb.id) throw new LabError(400, 'This agent does not fit the mission.');
  const stars = await scoreMission(v.spec, sb, buildMadeMission(r, sb));
  await d.made.bump(id, 'plays');
  let xpGained = 0;
  if (stars === 3 && r.user_id !== uid) {
    const a = await awardCapped(d.lab, uid, `made:${id}`, XP_RULES.madeClear, 'made-clear', 'made:', 5);
    if (a.first) await d.made.bump(id, 'clears');
    xpGained = a.paid;
  }
  return { stars, xp_gained: xpGained, own: r.user_id === uid, ...(await afterAward(d.lab, uid)) };
}

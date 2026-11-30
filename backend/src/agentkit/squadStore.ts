/**
 * Squads (W4). Invite code only, children with children, a guardian's yes
 * first, preset messages only (squads.ts has the rules). One squad per
 * learner. Members see each other's Lab names and bots, never accounts.
 */

import crypto from 'crypto';
import { getPool, isDbReachable } from '../db/client';
import { FREE_WORLDS, moderationFlags, suggestTeamUps, workspaceTexts, workspaceToSpec, DEFAULT_BOT, SQUAD_CODE_CHARS, SQUAD_EMOJI, SQUAD_LIMITS, isMinorBand, isSafeSquadName, isSquadCode, roleFor, squadMessage, squadNameChoices, weekKey } from './kit';
import type { AgentForTeam } from './kit';
import { LabDeps, LabError, canShare } from './labStore';
import type { KidAgentStore } from './kidAgentStore';
import { saveKidAgent } from './kidAgentStore';

export interface Squad {
  id: string;
  name: string;
  emoji: string;
  code: string;
  /** Under-18 squad (children only) or adult squad. */
  minors: boolean;
  created_by: string;
  created_at: string;
}
export interface SquadMember {
  squad_id: string;
  user_id: string;
  joined_at: string;
}
export interface SquadMsg {
  squad_id: string;
  user_id: string;
  msg: string;
  at: string;
}

export interface SquadStore {
  get(id: string): Promise<Squad | null>;
  byCode(code: string): Promise<Squad | null>;
  save(s: Squad): Promise<void>;
  remove(id: string): Promise<void>;
  memberOf(uid: string): Promise<SquadMember | null>;
  members(id: string): Promise<SquadMember[]>;
  addMember(m: SquadMember): Promise<boolean>;
  removeMember(id: string, uid: string): Promise<void>;
  addMsg(m: SquadMsg): Promise<void>;
  msgs(id: string, limit: number): Promise<SquadMsg[]>;
  msgsSince(uid: string, sinceIso: string): Promise<number>;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
export class MemorySquadStore implements SquadStore {
  squads = new Map<string, Squad>();
  mem = new Map<string, SquadMember>();
  feed: SquadMsg[] = [];
  async get(id: string) {
    const s = this.squads.get(id);
    return s ? clone(s) : null;
  }
  async byCode(code: string) {
    const s = [...this.squads.values()].find((x) => x.code === code);
    return s ? clone(s) : null;
  }
  async save(s: Squad) {
    this.squads.set(s.id, clone(s));
  }
  async remove(id: string) {
    this.squads.delete(id);
    this.feed = this.feed.filter((m) => m.squad_id !== id);
  }
  async memberOf(uid: string) {
    const m = this.mem.get(uid);
    return m ? clone(m) : null;
  }
  async members(id: string) {
    return [...this.mem.values()].filter((m) => m.squad_id === id).sort((a, b) => a.joined_at.localeCompare(b.joined_at)).map(clone);
  }
  async addMember(m: SquadMember) {
    if (this.mem.has(m.user_id)) return false;
    this.mem.set(m.user_id, clone(m));
    return true;
  }
  async removeMember(_id: string, uid: string) {
    this.mem.delete(uid);
  }
  async addMsg(m: SquadMsg) {
    this.feed.push(clone(m));
  }
  async msgs(id: string, limit: number) {
    return this.feed.filter((m) => m.squad_id === id).slice(-limit).map(clone);
  }
  async msgsSince(uid: string, sinceIso: string) {
    return this.feed.filter((m) => m.user_id === uid && m.at >= sinceIso).length;
  }
}

const iso = (v: any) => new Date(v).toISOString();
export class PgSquadStore implements SquadStore {
  private q = (sql: string, args: unknown[] = []) => getPool().query(sql, args);
  private sq = (r: any): Squad => ({ id: r.id, name: r.name, emoji: r.emoji, code: r.code, minors: r.minors, created_by: r.created_by, created_at: iso(r.created_at) });
  async get(id: string) {
    const r = await this.q('SELECT * FROM pg_al_squad WHERE id = $1', [id]);
    return r.rows[0] ? this.sq(r.rows[0]) : null;
  }
  async byCode(code: string) {
    const r = await this.q('SELECT * FROM pg_al_squad WHERE code = $1', [code]);
    return r.rows[0] ? this.sq(r.rows[0]) : null;
  }
  async save(s: Squad) {
    await this.q(
      `INSERT INTO pg_al_squad (id, name, emoji, code, minors, created_by, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, emoji = EXCLUDED.emoji, code = EXCLUDED.code`,
      [s.id, s.name, s.emoji, s.code, s.minors, s.created_by, s.created_at]
    );
  }
  async remove(id: string) {
    await this.q('DELETE FROM pg_al_squad_msg WHERE squad_id = $1', [id]);
    await this.q('DELETE FROM pg_al_squad WHERE id = $1', [id]);
  }
  async memberOf(uid: string) {
    const r = await this.q('SELECT * FROM pg_al_squad_member WHERE user_id = $1', [uid]);
    return r.rows[0] ? { squad_id: r.rows[0].squad_id, user_id: r.rows[0].user_id, joined_at: iso(r.rows[0].joined_at) } : null;
  }
  async members(id: string) {
    return (await this.q('SELECT * FROM pg_al_squad_member WHERE squad_id = $1 ORDER BY joined_at', [id])).rows.map((r: any) => ({ squad_id: r.squad_id, user_id: r.user_id, joined_at: iso(r.joined_at) }));
  }
  async addMember(m: SquadMember) {
    const r = await this.q('INSERT INTO pg_al_squad_member (squad_id, user_id, joined_at) VALUES ($1,$2,$3) ON CONFLICT (user_id) DO NOTHING', [m.squad_id, m.user_id, m.joined_at]);
    return (r.rowCount || 0) > 0;
  }
  async removeMember(id: string, uid: string) {
    await this.q('DELETE FROM pg_al_squad_member WHERE squad_id = $1 AND user_id = $2', [id, uid]);
  }
  async addMsg(m: SquadMsg) {
    await this.q('INSERT INTO pg_al_squad_msg (squad_id, user_id, msg, at) VALUES ($1,$2,$3,$4)', [m.squad_id, m.user_id, m.msg, m.at]);
  }
  async msgs(id: string, limit: number) {
    const rows = (await this.q('SELECT squad_id, user_id, msg, at FROM pg_al_squad_msg WHERE squad_id = $1 ORDER BY at DESC LIMIT $2', [id, limit])).rows;
    return rows.reverse().map((r: any) => ({ squad_id: r.squad_id, user_id: r.user_id, msg: r.msg, at: iso(r.at) }));
  }
  async msgsSince(uid: string, sinceIso: string) {
    const r = await this.q('SELECT COUNT(*)::int AS n FROM pg_al_squad_msg WHERE user_id = $1 AND at >= $2', [uid, sinceIso]);
    return Number(r.rows[0]?.n || 0);
  }
}

export async function runSquadMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_al_squad (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, emoji TEXT NOT NULL, code TEXT NOT NULL UNIQUE, minors BOOLEAN NOT NULL,
      created_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS pg_al_squad_member (squad_id TEXT NOT NULL, user_id TEXT PRIMARY KEY, joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
    CREATE INDEX IF NOT EXISTS pg_al_squad_member_squad ON pg_al_squad_member (squad_id);
    CREATE TABLE IF NOT EXISTS pg_al_squad_msg (id BIGSERIAL PRIMARY KEY, squad_id TEXT NOT NULL, user_id TEXT NOT NULL, msg TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT NOW());
    CREATE INDEX IF NOT EXISTS pg_al_squad_msg_squad ON pg_al_squad_msg (squad_id, at);
  `);
  return true;
}

let store: SquadStore = new MemorySquadStore();
export const squadStore = () => store;
export const setSquadStore = (s: SquadStore) => (store = s);
export async function runSquadBoot() {
  if (await runSquadMigrations()) setSquadStore(new PgSquadStore());
}

// ---------------------------------------------------------------- logic
export interface SquadDeps {
  squads: SquadStore;
  lab: LabDeps;
  /** Learners' saved agents (My Agents on the account), for team-ups. */
  agents?: KidAgentStore;
}

const now = () => new Date().toISOString();
const newCode = () => Array.from(crypto.randomBytes(6), (b) => SQUAD_CODE_CHARS[b % SQUAD_CODE_CHARS.length]).join('');
const WEEK = 7 * 864e5;
const weekNumber = (at: number) => Math.floor(Date.parse(`${weekKey(at)}T00:00:00Z`) / WEEK);

/** Who may be in a squad: a Lab Passport, and for children a guardian's yes. */
async function eligible(d: SquadDeps, uid: string) {
  const p = await d.lab.store.getProfile(uid);
  if (!p?.display_name || !p.band) throw new LabError(400, 'Make your Lab Passport first.');
  if (!canShare(p)) throw new LabError(403, 'Ask a grown-up to say yes first. Open your Passport to send them a link.');
  return { profile: p, minor: isMinorBand(p.band) };
}

/** My squad as members see it: Lab names, bots, roles this week, squad XP this week, the message board. */
export async function mySquad(d: SquadDeps, uid: string, at = Date.now()) {
  const m = await d.squads.memberOf(uid);
  const choices = squadNameChoices(uid);
  if (!m) return { squad: null, name_choices: choices };
  const s = await d.squads.get(m.squad_id);
  if (!s) return { squad: null, name_choices: choices };
  const members = await d.squads.members(s.id);
  const since = new Date(Date.parse(`${weekKey(at)}T00:00:00+05:30`)).toISOString();
  const until = new Date(at + 1000).toISOString();
  const wk = weekNumber(at);
  const people = await Promise.all(
    members.map(async (x, i) => {
      const p = await d.lab.store.getProfile(x.user_id);
      return { you: x.user_id === uid, name: p?.display_name || 'A learner', bot: p?.bot || DEFAULT_BOT, role: roleFor(i, wk), xp_week: await d.lab.store.xpBetween(x.user_id, since, until) };
    })
  );
  const idx = new Map(members.map((x, i) => [x.user_id, i]));
  const feed = (await d.squads.msgs(s.id, SQUAD_LIMITS.feed)).map((x) => {
    const pre = squadMessage(x.msg);
    const who = idx.has(x.user_id) ? people[idx.get(x.user_id)!] : null;
    return { name: who?.name || 'A former member', you: x.user_id === uid, emoji: pre?.emoji || '💬', text: pre?.text || { en: '', hi: '' }, at: x.at };
  });
  return {
    squad: { name: s.name, emoji: s.emoji, code: s.code, minors: s.minors, mine: s.created_by === uid, size: members.length, max: SQUAD_LIMITS.max, members: people, xp_week: people.reduce((a, p) => a + p.xp_week, 0), feed },
    name_choices: choices,
  };
}

export async function createSquad(d: SquadDeps, uid: string, body: any) {
  const { minor } = await eligible(d, uid);
  if (await d.squads.memberOf(uid)) throw new LabError(409, 'You are already in a squad. Leave it first.');
  if (!isSafeSquadName(body?.name)) throw new LabError(400, 'Pick one of the squad names shown.');
  const emoji = (SQUAD_EMOJI as readonly string[]).includes(body?.emoji) ? body.emoji : SQUAD_EMOJI[0];
  let code = newCode();
  for (let i = 0; i < 5 && (await d.squads.byCode(code)); i++) code = newCode();
  const s: Squad = { id: crypto.randomUUID(), name: body.name.trim(), emoji, code, minors: minor, created_by: uid, created_at: now() };
  await d.squads.save(s);
  await d.squads.addMember({ squad_id: s.id, user_id: uid, joined_at: now() });
  return mySquad(d, uid);
}

export async function joinSquad(d: SquadDeps, uid: string, body: any) {
  const { minor } = await eligible(d, uid);
  if (await d.squads.memberOf(uid)) throw new LabError(409, 'You are already in a squad. Leave it first.');
  const code = String(body?.code || '').trim().toUpperCase();
  if (!isSquadCode(code)) throw new LabError(400, 'A squad code has 6 letters and numbers.');
  const s = await d.squads.byCode(code);
  // The same answer for "no such squad" and "not for you", so codes cannot be probed.
  if (!s || s.minors !== minor) throw new LabError(404, 'No squad has this code. Check it with your friend.');
  if ((await d.squads.members(s.id)).length >= SQUAD_LIMITS.max) throw new LabError(409, `This squad is full (${SQUAD_LIMITS.max} members).`);
  await d.squads.addMember({ squad_id: s.id, user_id: uid, joined_at: now() });
  await d.squads.addMsg({ squad_id: s.id, user_id: uid, msg: 'hi', at: now() });
  return mySquad(d, uid);
}

export async function leaveSquad(d: SquadDeps, uid: string) {
  const m = await d.squads.memberOf(uid);
  if (!m) throw new LabError(404, 'You are not in a squad.');
  await d.squads.removeMember(m.squad_id, uid);
  const left = await d.squads.members(m.squad_id);
  if (!left.length) await d.squads.remove(m.squad_id);
  else {
    const s = await d.squads.get(m.squad_id);
    // The squad goes on; a new code, so the old one cannot bring in someone new.
    if (s) await d.squads.save({ ...s, code: newCode(), created_by: s.created_by === uid ? left[0].user_id : s.created_by });
  }
  return mySquad(d, uid);
}

export async function sendSquadMessage(d: SquadDeps, uid: string, body: any, at = Date.now()) {
  const m = await d.squads.memberOf(uid);
  if (!m) throw new LabError(404, 'You are not in a squad.');
  const pre = squadMessage(String(body?.msg || ''));
  if (!pre) throw new LabError(400, 'Pick one of the messages.');
  const dayStart = new Date(Date.parse(`${new Date(at + 330 * 60_000).toISOString().slice(0, 10)}T00:00:00+05:30`)).toISOString();
  if ((await d.squads.msgsSince(uid, dayStart)) >= SQUAD_LIMITS.messagesPerDay) throw new LabError(429, 'That is enough messages for today. Go build something!');
  await d.squads.addMsg({ squad_id: m.squad_id, user_id: uid, msg: pre.id, at: new Date(at).toISOString() });
  return mySquad(d, uid, at);
}

/** The squad's maker can change the invite code (if an old one went somewhere it should not). */
export async function newSquadCode(d: SquadDeps, uid: string) {
  const m = await d.squads.memberOf(uid);
  if (!m) throw new LabError(404, 'You are not in a squad.');
  const s = await d.squads.get(m.squad_id);
  if (!s || s.created_by !== uid) throw new LabError(403, 'Only the squad’s maker can change the code.');
  await d.squads.save({ ...s, code: newCode() });
  return mySquad(d, uid);
}

// ---------------------------------------------------------------- team-ups

/**
 * Agents of everyone in my squad that may be shown to the squad: saved on
 * the account, in a kids' world, and with no personal details or links in
 * their text (the same check the Gallery uses).
 */
async function squadAgents(d: SquadDeps, uid: string) {
  if (!d.agents) throw new LabError(503, 'Team-ups are not available right now.');
  const m = await d.squads.memberOf(uid);
  if (!m) throw new LabError(404, 'You are not in a squad.');
  const members = await d.squads.members(m.squad_id);
  const out: Array<AgentForTeam & { owner_uid: string; agent_id: string }> = [];
  for (const [i, mem] of members.entries()) {
    const p = await d.lab.store.getProfile(mem.user_id);
    for (const a of await d.agents.list(mem.user_id)) {
      const sb = FREE_WORLDS.find((w) => w.id === a.world);
      if (!sb || !a.workspace) continue;
      if (moderationFlags(workspaceTexts(a.workspace)).length) continue;
      const spec = workspaceToSpec(a.workspace as never, { sandbox: sb, name: a.name, band: sb.band }).spec;
      if (!spec?.rules.length) continue;
      out.push({ key: `${i}:${a.id}`, name: a.name, emoji: a.emoji, owner: p?.display_name || 'A learner', mine: mem.user_id === uid, world: a.world, spec, owner_uid: mem.user_id, agent_id: a.id });
    }
  }
  return out;
}

/** Team-ups across my squad: my agent plus a friend's, for each team mission. */
export async function squadTeamUps(d: SquadDeps, uid: string) {
  const agents = await squadAgents(d, uid);
  return { teamups: suggestTeamUps(agents, { needFriend: true }) };
}

/** Borrow a copy of a squad-mate's agent into My Agents (like a remix: the friend's agent is not changed). */
export async function borrowAgent(d: SquadDeps, uid: string, body: any) {
  const agents = await squadAgents(d, uid);
  const a = agents.find((x) => x.key === String(body?.key || ''));
  if (!a || a.mine) throw new LabError(404, 'That agent is not in your squad.');
  const orig = (await d.agents!.list(a.owner_uid)).find((x) => x.id === a.agent_id)!;
  const id = `ag-${crypto.randomBytes(8).toString('hex')}`;
  const t = new Date().toISOString();
  const copy = { ...orig, id, name: `${orig.name} (from ${a.owner})`.slice(0, 40), created_at: t, updated_at: t };
  try {
    const saved = await saveKidAgent(d.agents!, uid, id, copy);
    return { agent: saved.agent };
  } catch (e: any) {
    throw new LabError(e?.status || 400, e?.message || 'That agent could not be copied.');
  }
}

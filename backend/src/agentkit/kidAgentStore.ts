/**
 * "My Agents" on the account (plan §17, phase B). The browser keeps every
 * agent on the device; a signed-in learner's agents are also kept here so
 * they open on any device. Postgres when present; memory otherwise.
 */

import { getPool, isDbReachable } from '../db/client';
import { AGENT_LIMITS, cleanKidAgent } from './kit';
import type { KidAgent } from './kit';

export class KidAgentError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface KidAgentStore {
  list(userId: string): Promise<KidAgent[]>;
  get(userId: string, id: string): Promise<KidAgent | null>;
  put(userId: string, a: KidAgent): Promise<void>;
  remove(userId: string, id: string): Promise<boolean>;
  count(userId: string): Promise<number>;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

export class MemoryKidAgentStore implements KidAgentStore {
  rows = new Map<string, KidAgent & { user_id: string }>();
  async list(userId: string) {
    return [...this.rows.values()].filter((r) => r.user_id === userId).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(({ user_id: _u, ...a }) => clone(a));
  }
  async get(userId: string, id: string) {
    const r = this.rows.get(id);
    if (!r || r.user_id !== userId) return null;
    const { user_id: _u, ...a } = r;
    return clone(a);
  }
  async put(userId: string, a: KidAgent) {
    const old = this.rows.get(a.id);
    if (old && old.user_id !== userId) return; // like the Postgres upsert: never take over someone else's row
    this.rows.set(a.id, { ...clone(a), user_id: userId });
  }
  async remove(userId: string, id: string) {
    const r = this.rows.get(id);
    if (!r || r.user_id !== userId) return false;
    this.rows.delete(id);
    return true;
  }
  async count(userId: string) {
    return [...this.rows.values()].filter((r) => r.user_id === userId).length;
  }
}

export class PgKidAgentStore implements KidAgentStore {
  private row = (r: any): KidAgent => ({ id: r.agent_id, name: r.name, emoji: r.emoji, tint: r.tint, world: r.world, workspace: r.workspace, created_at: new Date(r.created_at).toISOString(), updated_at: new Date(r.updated_at).toISOString() });
  async list(userId: string) {
    return (await getPool().query('SELECT * FROM pg_kid_agent WHERE user_id = $1 ORDER BY updated_at DESC', [userId])).rows.map(this.row);
  }
  async get(userId: string, id: string) {
    const r = await getPool().query('SELECT * FROM pg_kid_agent WHERE user_id = $1 AND agent_id = $2', [userId, id]);
    return r.rows[0] ? this.row(r.rows[0]) : null;
  }
  async put(userId: string, a: KidAgent) {
    await getPool().query(
      `INSERT INTO pg_kid_agent (agent_id, user_id, name, emoji, tint, world, workspace, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (agent_id) DO UPDATE SET name=EXCLUDED.name, emoji=EXCLUDED.emoji, tint=EXCLUDED.tint, workspace=EXCLUDED.workspace, updated_at=EXCLUDED.updated_at
       WHERE pg_kid_agent.user_id = EXCLUDED.user_id`,
      [a.id, userId, a.name, a.emoji, a.tint, a.world, JSON.stringify(a.workspace), a.created_at, a.updated_at],
    );
  }
  async remove(userId: string, id: string) {
    return ((await getPool().query('DELETE FROM pg_kid_agent WHERE user_id = $1 AND agent_id = $2', [userId, id])).rowCount || 0) > 0;
  }
  async count(userId: string) {
    return Number((await getPool().query('SELECT COUNT(*)::int AS n FROM pg_kid_agent WHERE user_id = $1', [userId])).rows[0].n);
  }
}

export async function runKidAgentMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_kid_agent (
      agent_id   TEXT PRIMARY KEY,
      user_id    TEXT NOT NULL,
      name       TEXT NOT NULL,
      emoji      TEXT NOT NULL,
      tint       TEXT NOT NULL,
      world      TEXT NOT NULL,
      workspace  JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS pg_kid_agent_user ON pg_kid_agent (user_id, updated_at DESC);
  `);
  return true;
}

let store: KidAgentStore = new MemoryKidAgentStore();
export const kidAgentStore = () => store;
export const setKidAgentStore = (s: KidAgentStore) => (store = s);
export async function runKidAgentBoot() {
  if (await runKidAgentMigrations()) setKidAgentStore(new PgKidAgentStore());
}

/** Save (create or update). The newer copy wins, so a stale device never overwrites newer work. */
export async function saveKidAgent(s: KidAgentStore, userId: string, id: string, raw: unknown) {
  const c = cleanKidAgent(raw);
  if (!c.agent) throw new KidAgentError(400, c.error || 'That agent could not be saved.');
  if (c.agent.id !== id) throw new KidAgentError(400, 'The agent id must match the address.');
  const old = await s.get(userId, id);
  if (!old && (await s.count(userId)) >= AGENT_LIMITS.perUser) throw new KidAgentError(409, `You can keep up to ${AGENT_LIMITS.perUser} agents. Delete one first.`);
  if (old && Date.parse(old.updated_at) > Date.parse(c.agent.updated_at)) return { agent: old, kept: 'server' as const };
  // Another user cannot take over an id: the store refuses rows that belong to someone else.
  await s.put(userId, { ...c.agent, world: old?.world || c.agent.world, created_at: old?.created_at || c.agent.created_at });
  const saved = await s.get(userId, id);
  if (!saved) throw new KidAgentError(409, 'That agent id is taken. Make a copy instead.');
  return { agent: saved, kept: 'yours' as const };
}

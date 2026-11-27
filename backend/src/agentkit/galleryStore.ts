/**
 * The Agent Gallery (plan §17, phase D). Learners publish their own agents;
 * a person approves each one before anyone sees it (children use the
 * gallery). Likes, remixes and reports; three reports hide an item until it
 * is looked at again. Postgres when present; memory otherwise.
 */

import crypto from 'crypto';
import { getPool, isDbReachable } from '../db/client';
import { GALLERY_LIMITS, checkPublish } from './kit';
import type { GalleryItem } from './kit';

export class GalleryError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface StoredItem extends GalleryItem {
  user_id: string;
}

export interface GalleryStore {
  get(id: string): Promise<StoredItem | null>;
  bySource(userId: string, sourceId: string): Promise<StoredItem | null>;
  save(item: StoredItem): Promise<void>;
  remove(id: string): Promise<void>;
  listPublished(o: { world?: string; sort: 'new' | 'popular'; q?: string; limit: number }): Promise<StoredItem[]>;
  listMine(userId: string): Promise<StoredItem[]>;
  listQueue(): Promise<StoredItem[]>;
  liked(itemId: string, userId: string): Promise<boolean>;
  setLike(itemId: string, userId: string, on: boolean): Promise<void>;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const matches = (g: StoredItem, q?: string) => !q || `${g.title} ${g.tagline} ${g.creator_name}`.toLowerCase().includes(q.toLowerCase());

export class MemoryGalleryStore implements GalleryStore {
  items = new Map<string, StoredItem>();
  likes = new Set<string>();
  async get(id: string) {
    const g = this.items.get(id);
    return g ? clone(g) : null;
  }
  async bySource(userId: string, sourceId: string) {
    const g = [...this.items.values()].find((x) => x.user_id === userId && x.source_id === sourceId);
    return g ? clone(g) : null;
  }
  async save(item: StoredItem) {
    this.items.set(item.id, clone(item));
  }
  async remove(id: string) {
    this.items.delete(id);
  }
  async listPublished(o: { world?: string; sort: 'new' | 'popular'; q?: string; limit: number }) {
    return [...this.items.values()]
      .filter((g) => g.status === 'published' && (!o.world || g.world === o.world) && matches(g, o.q))
      .sort((a, b) => (o.sort === 'popular' ? b.likes + b.remixes - (a.likes + a.remixes) || String(b.published_at).localeCompare(String(a.published_at)) : String(b.published_at).localeCompare(String(a.published_at))))
      .slice(0, o.limit)
      .map(clone);
  }
  async listMine(userId: string) {
    return [...this.items.values()].filter((g) => g.user_id === userId).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(clone);
  }
  async listQueue() {
    return [...this.items.values()].filter((g) => g.status === 'pending').sort((a, b) => a.updated_at.localeCompare(b.updated_at)).map(clone);
  }
  async liked(itemId: string, userId: string) {
    return this.likes.has(`${itemId}|${userId}`);
  }
  async setLike(itemId: string, userId: string, on: boolean) {
    if (on) this.likes.add(`${itemId}|${userId}`);
    else this.likes.delete(`${itemId}|${userId}`);
  }
}

const iso = (v: any) => (v ? new Date(v).toISOString() : null);

export class PgGalleryStore implements GalleryStore {
  private row = (r: any): StoredItem => ({
    id: r.item_id,
    user_id: r.user_id,
    source_id: r.source_id,
    title: r.title,
    tagline: r.tagline,
    emoji: r.emoji,
    tint: r.tint,
    world: r.world,
    workspace: r.workspace,
    creator_name: r.creator_name,
    status: r.status,
    reject_reason: r.reject_reason,
    flags: r.flags || [],
    likes: r.likes,
    remixes: r.remixes,
    reports: r.reports,
    created_at: iso(r.created_at)!,
    updated_at: iso(r.updated_at)!,
    published_at: iso(r.published_at),
  });
  private q = (sql: string, args: unknown[] = []) => getPool().query(sql, args);
  async get(id: string) {
    const r = await this.q('SELECT * FROM pg_gallery_item WHERE item_id = $1', [id]);
    return r.rows[0] ? this.row(r.rows[0]) : null;
  }
  async bySource(userId: string, sourceId: string) {
    const r = await this.q('SELECT * FROM pg_gallery_item WHERE user_id = $1 AND source_id = $2', [userId, sourceId]);
    return r.rows[0] ? this.row(r.rows[0]) : null;
  }
  async save(g: StoredItem) {
    await this.q(
      `INSERT INTO pg_gallery_item (item_id, user_id, source_id, title, tagline, emoji, tint, world, workspace, creator_name, status, reject_reason, flags, likes, remixes, reports, created_at, updated_at, published_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
       ON CONFLICT (item_id) DO UPDATE SET title=EXCLUDED.title, tagline=EXCLUDED.tagline, emoji=EXCLUDED.emoji, tint=EXCLUDED.tint, workspace=EXCLUDED.workspace, creator_name=EXCLUDED.creator_name,
         status=EXCLUDED.status, reject_reason=EXCLUDED.reject_reason, flags=EXCLUDED.flags, likes=EXCLUDED.likes, remixes=EXCLUDED.remixes, reports=EXCLUDED.reports, updated_at=EXCLUDED.updated_at, published_at=EXCLUDED.published_at`,
      [g.id, g.user_id, g.source_id, g.title, g.tagline, g.emoji, g.tint, g.world, JSON.stringify(g.workspace), g.creator_name, g.status, g.reject_reason, JSON.stringify(g.flags), g.likes, g.remixes, g.reports, g.created_at, g.updated_at, g.published_at],
    );
  }
  async remove(id: string) {
    await this.q('DELETE FROM pg_gallery_like WHERE item_id = $1', [id]);
    await this.q('DELETE FROM pg_gallery_item WHERE item_id = $1', [id]);
  }
  async listPublished(o: { world?: string; sort: 'new' | 'popular'; q?: string; limit: number }) {
    const args: unknown[] = [];
    const where = ["status = 'published'"];
    if (o.world) where.push(`world = $${args.push(o.world)}`);
    if (o.q) where.push(`(title || ' ' || tagline || ' ' || creator_name) ILIKE $${args.push(`%${o.q.replace(/[%_]/g, '')}%`)}`);
    const order = o.sort === 'popular' ? '(likes + remixes) DESC, published_at DESC' : 'published_at DESC';
    return (await this.q(`SELECT * FROM pg_gallery_item WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${Math.min(100, o.limit)}`, args)).rows.map(this.row);
  }
  async listMine(userId: string) {
    return (await this.q('SELECT * FROM pg_gallery_item WHERE user_id = $1 ORDER BY updated_at DESC', [userId])).rows.map(this.row);
  }
  async listQueue() {
    return (await this.q("SELECT * FROM pg_gallery_item WHERE status = 'pending' ORDER BY updated_at ASC LIMIT 200")).rows.map(this.row);
  }
  async liked(itemId: string, userId: string) {
    return (await this.q('SELECT 1 FROM pg_gallery_like WHERE item_id = $1 AND user_id = $2', [itemId, userId])).rows.length > 0;
  }
  async setLike(itemId: string, userId: string, on: boolean) {
    if (on) await this.q('INSERT INTO pg_gallery_like (item_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [itemId, userId]);
    else await this.q('DELETE FROM pg_gallery_like WHERE item_id = $1 AND user_id = $2', [itemId, userId]);
  }
}

export async function runGalleryMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_gallery_item (
      item_id       TEXT PRIMARY KEY,
      user_id       TEXT NOT NULL,
      source_id     TEXT NOT NULL,
      title         TEXT NOT NULL,
      tagline       TEXT NOT NULL,
      emoji         TEXT NOT NULL,
      tint          TEXT NOT NULL,
      world         TEXT NOT NULL,
      workspace     JSONB NOT NULL,
      creator_name  TEXT NOT NULL,
      status        TEXT NOT NULL DEFAULT 'pending',
      reject_reason TEXT,
      flags         JSONB NOT NULL DEFAULT '[]',
      likes         INT NOT NULL DEFAULT 0,
      remixes       INT NOT NULL DEFAULT 0,
      reports       INT NOT NULL DEFAULT 0,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      published_at  TIMESTAMPTZ
    );
    CREATE UNIQUE INDEX IF NOT EXISTS pg_gallery_item_source ON pg_gallery_item (user_id, source_id);
    CREATE INDEX IF NOT EXISTS pg_gallery_item_status ON pg_gallery_item (status, published_at DESC);
    CREATE TABLE IF NOT EXISTS pg_gallery_like (
      item_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      PRIMARY KEY (item_id, user_id)
    );
  `);
  return true;
}

let store: GalleryStore = new MemoryGalleryStore();
export const galleryStore = () => store;
export const setGalleryStore = (s: GalleryStore) => (store = s);
export async function runGalleryBoot() {
  if (await runGalleryMigrations()) setGalleryStore(new PgGalleryStore());
}

const now = () => new Date().toISOString();

/** Publish (or re-publish) one of the learner's agents. It waits for a person to approve it. */
export async function publishItem(s: GalleryStore, userId: string, raw: unknown): Promise<StoredItem> {
  const c = checkPublish(raw);
  if (!c.ok) throw new GalleryError(400, c.error);
  const old = await s.bySource(userId, c.item.source_id);
  if (!old && (await s.listMine(userId)).length >= GALLERY_LIMITS.perUser) throw new GalleryError(409, `You can publish up to ${GALLERY_LIMITS.perUser} agents.`);
  const t = now();
  const item: StoredItem = {
    ...(old || { id: crypto.randomUUID(), user_id: userId, likes: 0, remixes: 0, reports: 0, created_at: t, published_at: null }),
    ...c.item,
    // Every change is looked at again before it shows.
    status: 'pending',
    reject_reason: null,
    reports: 0,
    updated_at: t,
  } as StoredItem;
  await s.save(item);
  return item;
}

export async function reviewItem(s: GalleryStore, id: string, approve: boolean, reason?: unknown) {
  const g = await s.get(id);
  if (!g) throw new GalleryError(404, 'Not found.');
  g.status = approve ? 'published' : 'rejected';
  g.reject_reason = approve ? null : String(reason || 'It does not follow the gallery rules.').slice(0, 200);
  if (approve) {
    g.published_at = g.published_at || now();
    g.reports = 0;
  }
  g.updated_at = now();
  await s.save(g);
  return g;
}

export async function toggleLike(s: GalleryStore, id: string, userId: string) {
  const g = await s.get(id);
  if (!g || g.status !== 'published') throw new GalleryError(404, 'Not found.');
  const was = await s.liked(id, userId);
  await s.setLike(id, userId, !was);
  g.likes = Math.max(0, g.likes + (was ? -1 : 1));
  await s.save(g);
  return { liked: !was, likes: g.likes };
}

export async function remixItem(s: GalleryStore, id: string) {
  const g = await s.get(id);
  if (!g || g.status !== 'published') throw new GalleryError(404, 'Not found.');
  g.remixes++;
  await s.save(g);
  return g;
}

export async function reportItem(s: GalleryStore, id: string) {
  const g = await s.get(id);
  if (!g || g.status !== 'published') throw new GalleryError(404, 'Not found.');
  g.reports++;
  // Enough reports take it down until a person looks again.
  if (g.reports >= GALLERY_LIMITS.hideAfterReports) g.status = 'pending';
  await s.save(g);
  return { reported: true };
}

/**
 * The TiEEdu Agent Store (plan §17, phase E; owner decisions 2026-11-27):
 * learners list agents that passed their tests, a person approves each
 * listing, companies "Request this agent", and TiEEdu works the deal. Makers
 * see how many companies asked, never the companies' contact details.
 *
 * A Pro agent needs a passed server L2 check on its saved version. A young
 * maker's agent needs to be in the gallery and to earn three stars on at least
 * one mission of its world. Postgres when present; memory otherwise.
 */

import crypto from 'crypto';
import { getPool, isDbReachable } from '../db/client';
import { FREE_WORLDS, MISSIONS, STORE_LIMITS, checkListingText, checkQuote, getLab, scoreMission, workspaceToSpec, freeMission, DEAL_STATUSES } from './kit';
import type { AgentSpec, DealStatus, StoreCategory, Verification } from './kit';
import type { ProjectStore } from './projectStore';
import type { GradeStore } from './gradeStore';
import type { GalleryStore } from './galleryStore';

export class StoreError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export type ListingStatus = 'pending' | 'listed' | 'rejected' | 'paused';

export interface Listing {
  id: string;
  user_id: string;
  kind: 'pro' | 'kid';
  source_id: string;
  title: string;
  summary: string;
  description: string;
  uses: string[];
  category: StoreCategory;
  creator_name: string;
  emoji: string;
  tint: string;
  verification: Verification;
  /** Shown on the page: tools, safety rules, sample questions (Pro) or the blocks for the live demo (young makers). */
  showcase: { tools: string[]; safety: string[]; questions: string[]; world?: string; workspace?: unknown };
  /** The agent itself, kept for TiEEdu to set it up for the company. Never public. */
  spec: AgentSpec;
  status: ListingStatus;
  reject_reason: string | null;
  requests: number;
  created_at: string;
  updated_at: string;
  listed_at: string | null;
}

export interface QuoteRequest {
  id: string;
  listing_id: string;
  company: string;
  contact_name: string;
  email: string;
  phone: string;
  need: string;
  timeline: string;
  budget: string;
  status: DealStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface StoreStore {
  getListing(id: string): Promise<Listing | null>;
  bySource(userId: string, kind: string, sourceId: string): Promise<Listing | null>;
  saveListing(l: Listing): Promise<void>;
  removeListing(id: string): Promise<void>;
  listListings(o: { status?: ListingStatus; userId?: string; category?: string; kind?: string; q?: string }): Promise<Listing[]>;
  saveRequest(r: QuoteRequest): Promise<void>;
  getRequest(id: string): Promise<QuoteRequest | null>;
  listRequests(): Promise<QuoteRequest[]>;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const now = () => new Date().toISOString();

export class MemoryStoreStore implements StoreStore {
  listings = new Map<string, Listing>();
  requests = new Map<string, QuoteRequest>();
  async getListing(id: string) {
    const l = this.listings.get(id);
    return l ? clone(l) : null;
  }
  async bySource(userId: string, kind: string, sourceId: string) {
    const l = [...this.listings.values()].find((x) => x.user_id === userId && x.kind === kind && x.source_id === sourceId);
    return l ? clone(l) : null;
  }
  async saveListing(l: Listing) {
    this.listings.set(l.id, clone(l));
  }
  async removeListing(id: string) {
    this.listings.delete(id);
  }
  async listListings(o: { status?: ListingStatus; userId?: string; category?: string; kind?: string; q?: string }) {
    return [...this.listings.values()]
      .filter((l) => (!o.status || l.status === o.status) && (!o.userId || l.user_id === o.userId) && (!o.category || l.category === o.category) && (!o.kind || l.kind === o.kind) && (!o.q || `${l.title} ${l.summary} ${l.uses.join(' ')}`.toLowerCase().includes(o.q.toLowerCase())))
      .sort((a, b) => String(b.listed_at || b.updated_at).localeCompare(String(a.listed_at || a.updated_at)))
      .map(clone);
  }
  async saveRequest(r: QuoteRequest) {
    this.requests.set(r.id, clone(r));
  }
  async getRequest(id: string) {
    const r = this.requests.get(id);
    return r ? clone(r) : null;
  }
  async listRequests() {
    return [...this.requests.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(clone);
  }
}

const iso = (v: any) => (v ? new Date(v).toISOString() : null);

export class PgStoreStore implements StoreStore {
  private l = (r: any): Listing => ({ ...r.data, id: r.listing_id, user_id: r.user_id, kind: r.kind, source_id: r.source_id, status: r.status, category: r.category, requests: r.requests, created_at: iso(r.created_at)!, updated_at: iso(r.updated_at)!, listed_at: iso(r.listed_at) });
  private r = (r: any): QuoteRequest => ({ ...r.data, id: r.request_id, listing_id: r.listing_id, status: r.status, notes: r.notes || '', created_at: iso(r.created_at)!, updated_at: iso(r.updated_at)! });
  private q = (sql: string, args: unknown[] = []) => getPool().query(sql, args);
  async getListing(id: string) {
    const r = await this.q('SELECT * FROM pg_store_listing WHERE listing_id = $1', [id]);
    return r.rows[0] ? this.l(r.rows[0]) : null;
  }
  async bySource(userId: string, kind: string, sourceId: string) {
    const r = await this.q('SELECT * FROM pg_store_listing WHERE user_id = $1 AND kind = $2 AND source_id = $3', [userId, kind, sourceId]);
    return r.rows[0] ? this.l(r.rows[0]) : null;
  }
  async saveListing(x: Listing) {
    const { id, user_id, kind, source_id, status, category, requests, created_at, updated_at, listed_at, ...data } = x;
    await this.q(
      `INSERT INTO pg_store_listing (listing_id, user_id, kind, source_id, status, category, requests, data, created_at, updated_at, listed_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (listing_id) DO UPDATE SET status=EXCLUDED.status, category=EXCLUDED.category, requests=EXCLUDED.requests, data=EXCLUDED.data, updated_at=EXCLUDED.updated_at, listed_at=EXCLUDED.listed_at`,
      [id, user_id, kind, source_id, status, category, requests, JSON.stringify(data), created_at, updated_at, listed_at],
    );
  }
  async removeListing(id: string) {
    await this.q('DELETE FROM pg_store_listing WHERE listing_id = $1', [id]);
  }
  async listListings(o: { status?: ListingStatus; userId?: string; category?: string; kind?: string; q?: string }) {
    const args: unknown[] = [];
    const where: string[] = ['TRUE'];
    if (o.status) where.push(`status = $${args.push(o.status)}`);
    if (o.userId) where.push(`user_id = $${args.push(o.userId)}`);
    if (o.category) where.push(`category = $${args.push(o.category)}`);
    if (o.kind) where.push(`kind = $${args.push(o.kind)}`);
    if (o.q) where.push(`(data->>'title' || ' ' || (data->>'summary')) ILIKE $${args.push(`%${o.q.replace(/[%_]/g, '')}%`)}`);
    return (await this.q(`SELECT * FROM pg_store_listing WHERE ${where.join(' AND ')} ORDER BY COALESCE(listed_at, updated_at) DESC LIMIT 200`, args)).rows.map(this.l);
  }
  async saveRequest(x: QuoteRequest) {
    const { id, listing_id, status, notes, created_at, updated_at, ...data } = x;
    await this.q(
      `INSERT INTO pg_store_request (request_id, listing_id, status, notes, data, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (request_id) DO UPDATE SET status=EXCLUDED.status, notes=EXCLUDED.notes, updated_at=EXCLUDED.updated_at`,
      [id, listing_id, status, notes, JSON.stringify(data), created_at, updated_at],
    );
  }
  async getRequest(id: string) {
    const r = await this.q('SELECT * FROM pg_store_request WHERE request_id = $1', [id]);
    return r.rows[0] ? this.r(r.rows[0]) : null;
  }
  async listRequests() {
    return (await this.q('SELECT * FROM pg_store_request ORDER BY created_at DESC LIMIT 500')).rows.map(this.r);
  }
}

export async function runStoreMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_store_listing (
      listing_id TEXT PRIMARY KEY,
      user_id    TEXT NOT NULL,
      kind       TEXT NOT NULL,
      source_id  TEXT NOT NULL,
      status     TEXT NOT NULL DEFAULT 'pending',
      category   TEXT NOT NULL,
      requests   INT NOT NULL DEFAULT 0,
      data       JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      listed_at  TIMESTAMPTZ
    );
    CREATE UNIQUE INDEX IF NOT EXISTS pg_store_listing_source ON pg_store_listing (user_id, kind, source_id);
    CREATE INDEX IF NOT EXISTS pg_store_listing_status ON pg_store_listing (status, listed_at DESC);
    CREATE TABLE IF NOT EXISTS pg_store_request (
      request_id TEXT PRIMARY KEY,
      listing_id TEXT NOT NULL,
      status     TEXT NOT NULL DEFAULT 'new',
      notes      TEXT,
      data       JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS pg_store_request_listing ON pg_store_request (listing_id);
  `);
  return true;
}

let store: StoreStore = new MemoryStoreStore();
export const storeStore = () => store;
export const setStoreStore = (s: StoreStore) => (store = s);
export async function runStoreBoot() {
  if (await runStoreMigrations()) setStoreStore(new PgStoreStore());
}

// ---------------------------------------------------------------------------
// Making a listing
// ---------------------------------------------------------------------------

export interface StoreDeps {
  store: StoreStore;
  projects: ProjectStore;
  grades: GradeStore;
  gallery: GalleryStore;
}

const guardWords = (spec: AgentSpec) =>
  spec.guardrails.map((g) => (g.kind === 'never' ? `Never uses "${g.tool}"${g.reason ? `: ${g.reason}` : ''}` : g.kind === 'approve' ? `Asks a person before "${g.tool}"` : g.kind === 'no_pii' ? 'Never shares personal details' : `Cost cap $${g.usd}`));

/** A Pro project: its saved version must have passed L2 on our server. */
async function fromPro(d: StoreDeps, userId: string, projectId: string) {
  const p = await d.projects.get(userId, projectId);
  if (!p) throw new StoreError(404, 'Project not found.');
  const lab = getLab(p.lab_id);
  if (!lab || lab.hiddenCount === 0) throw new StoreError(400, 'Only agents that passed a lab’s hidden tests (L2) can be listed for now.');
  const passed = (await d.grades.list(userId, projectId)).filter((g) => g.level === 'L2' && g.status === 'done' && g.passed);
  const latest = passed.sort((a, b) => String(b.finished_at).localeCompare(String(a.finished_at)))[0];
  if (!latest) throw new StoreError(409, 'Pass L2 (the hidden tests on our server) first, then list it.');
  if (Date.parse(String(latest.finished_at)) < Date.parse(p.updated_at) - 5_000) throw new StoreError(409, 'You changed the agent after it passed L2. Run L2 again on this version, then list it.');
  const verification: Verification = { kind: 'L2', lab_id: lab.id, lab_title: lab.title, track: lab.track, task_rate: latest.task_rate ?? 0, safety_rate: latest.safety_rate ?? 0, usd_per_case: latest.usd_per_case ?? 0, at: String(latest.finished_at) };
  const showcase = { tools: p.spec.tools, safety: guardWords(p.spec), questions: lab.cases('public').filter((c) => c.kind === 'task').slice(0, 4).map((c) => String(c.events[0]?.text || '')) };
  return { spec: p.spec, verification, showcase, emoji: '🤖', tint: 'sky' };
}

/** A young maker's agent: published in the gallery, and three stars on at least one mission of its world. */
async function fromKid(d: StoreDeps, userId: string, galleryId: string) {
  const g = await d.gallery.get(galleryId);
  if (!g || g.user_id !== userId) throw new StoreError(404, 'Agent not found in your gallery.');
  if (g.status !== 'published') throw new StoreError(409, 'Your agent must be approved in the gallery first.');
  const sb = FREE_WORLDS.find((w) => w.id === g.world);
  if (!sb) throw new StoreError(400, 'Unknown world.');
  const spec = workspaceToSpec(g.workspace, { sandbox: sb, name: g.title, band: freeMission(sb).band }).spec;
  const passed: string[] = [];
  for (const m of MISSIONS.filter((x) => x.sandbox === sb.id)) if ((await scoreMission(spec, sb, m)) === 3) passed.push(m.title);
  if (!passed.length) throw new StoreError(409, 'Your agent must earn three stars on at least one mission of its world to be listed.');
  const verification: Verification = { kind: 'missions', world: sb.id, passed, at: now() };
  return { spec, verification, showcase: { tools: spec.tools, safety: guardWords(spec), questions: [], world: sb.id, workspace: g.workspace }, emoji: g.emoji, tint: g.tint };
}

/** Create or update a listing. Every change waits for a person to approve it. */
export async function submitListing(d: StoreDeps, userId: string, body: any): Promise<Listing> {
  const kind = body?.kind === 'kid' ? 'kid' : body?.kind === 'pro' ? 'pro' : null;
  if (!kind) throw new StoreError(400, 'Say which agent to list.');
  const sourceId = String(body?.source_id || '');
  const text = checkListingText(body);
  if (!text.ok) throw new StoreError(400, text.error);
  const src = kind === 'pro' ? await fromPro(d, userId, sourceId) : await fromKid(d, userId, sourceId);
  const old = await d.store.bySource(userId, kind, sourceId);
  if (!old && (await d.store.listListings({ userId })).length >= STORE_LIMITS.perUser) throw new StoreError(409, `You can list up to ${STORE_LIMITS.perUser} agents.`);
  const t = now();
  const l: Listing = {
    id: old?.id || crypto.randomUUID(),
    user_id: userId,
    kind,
    source_id: sourceId,
    title: text.title,
    summary: text.summary,
    description: text.description,
    uses: text.uses,
    category: text.category,
    creator_name: text.creator_name,
    emoji: src.emoji,
    tint: src.tint,
    verification: src.verification,
    showcase: src.showcase,
    spec: src.spec,
    status: 'pending',
    reject_reason: null,
    requests: old?.requests || 0,
    created_at: old?.created_at || t,
    updated_at: t,
    listed_at: old?.listed_at || null,
  };
  await d.store.saveListing(l);
  return l;
}

export async function reviewListing(s: StoreStore, id: string, action: unknown, reason?: unknown) {
  const l = await s.getListing(id);
  if (!l) throw new StoreError(404, 'Not found.');
  if (action === 'approve') {
    l.status = 'listed';
    l.reject_reason = null;
    l.listed_at = l.listed_at || now();
  } else if (action === 'reject' || action === 'pause') {
    l.status = action === 'reject' ? 'rejected' : 'paused';
    l.reject_reason = String(reason || (action === 'pause' ? 'Paused by TiEEdu.' : 'It does not meet the Store rules yet.')).slice(0, 300);
  } else throw new StoreError(400, 'Action must be approve, reject or pause.');
  l.updated_at = now();
  await s.saveListing(l);
  return l;
}

/** A company asks for an agent. Only TiEEdu sees who asked. */
export async function requestQuote(s: StoreStore, listingId: string, body: unknown) {
  const l = await s.getListing(listingId);
  if (!l || l.status !== 'listed') throw new StoreError(404, 'This agent is not in the Store.');
  const q = checkQuote(body);
  if (!q.ok) throw new StoreError(q.bot ? 202 : 400, q.error);
  const t = now();
  const { ok: _ok, ...fields } = q;
  const r: QuoteRequest = { id: crypto.randomUUID(), listing_id: l.id, ...fields, status: 'new', notes: '', created_at: t, updated_at: t };
  await s.saveRequest(r);
  l.requests++;
  await s.saveListing(l);
  return r;
}

export async function updateDeal(s: StoreStore, id: string, body: any) {
  const r = await s.getRequest(id);
  if (!r) throw new StoreError(404, 'Not found.');
  if (body?.status !== undefined) {
    if (!(DEAL_STATUSES as readonly string[]).includes(body.status)) throw new StoreError(400, 'Unknown status.');
    r.status = body.status;
  }
  if (body?.notes !== undefined) r.notes = String(body.notes).slice(0, 2000);
  r.updated_at = now();
  await s.saveRequest(r);
  return r;
}

/** What anyone may see of a listing. */
export const publicListing = (l: Listing) => ({
  id: l.id,
  kind: l.kind,
  title: l.title,
  summary: l.summary,
  description: l.description,
  uses: l.uses,
  category: l.category,
  creator_name: l.creator_name,
  emoji: l.emoji,
  tint: l.tint,
  verification: l.verification,
  showcase: l.showcase,
  listed_at: l.listed_at,
});
/** What the maker sees of their own listing: its status and how many companies asked, never who. */
export const ownListing = (l: Listing) => ({ ...publicListing(l), status: l.status, reject_reason: l.reject_reason, requests: l.requests, source_id: l.source_id });

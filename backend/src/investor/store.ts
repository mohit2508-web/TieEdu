/**
 * Investor Dashboard — records (INVESTOR_DASHBOARD_PLAN.md §6).
 *
 * Investors, the deal ledger and the owner's updates live in the JSON store:
 * they are small, written rarely, and must persist in every deployment —
 * Postgres is optional in development, so it cannot be the only home for a
 * deal the owner typed in.
 *
 * Nothing here is reachable from an investor route: these functions are the
 * write side, and only the admin router calls the writers.
 */

import crypto from 'crypto';
import { loadDb, saveDb } from '../data/db';

export type DealKind = 'school' | 'college' | 'corporate' | 'other';
export const DEAL_KINDS: DealKind[] = ['school', 'college', 'corporate', 'other'];

/** One stage list for every source; HQ sales stages are mapped onto it. */
export const DEAL_STAGES = ['lead', 'contacted', 'demo', 'proposal', 'negotiation', 'signed', 'live', 'renewal', 'lost'] as const;
export type DealStage = (typeof DEAL_STAGES)[number];
export const DEAL_STAGE_LABEL: Record<DealStage, string> = {
  lead: 'Lead',
  contacted: 'Contacted',
  demo: 'Demo',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  signed: 'Signed',
  live: 'Live',
  renewal: 'Renewal',
  lost: 'Lost',
};
/** Stages that count as a won deal. */
export const WON_STAGES: DealStage[] = ['signed', 'live', 'renewal'];

export type DealLink = { kind: 'hq_lead' | 'school'; id: string };

export interface Investor {
  id: string;
  name: string;
  firm: string;
  /** Lower-cased; the investor signs in with this email. */
  email: string;
  /** Shared in their link: tieedu.in/?ref=INV-XXXX */
  ref_code: string;
  active: boolean;
  /** 'all': every deal (others' shown without the investor's name). 'own': only theirs. */
  deal_scope: 'all' | 'own';
  /** false: rupee values are hidden server-side; charts show an index instead. */
  show_amounts: boolean;
  can_print: boolean;
  created_at: string;
  updated_at: string;
}

export interface InvestorDeal {
  id: string;
  name: string;
  kind: DealKind;
  city: string;
  state: string;
  students: number;
  value_inr: number;
  received_inr: number;
  stage: DealStage;
  lost_reason: string;
  investor_id: string | null;
  link: DealLink | null;
  signed_on: string | null;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface InvestorUpdate {
  id: string;
  title: string;
  body: string;
  tag: string;
  date: string;
  created_at: string;
}

export interface InvestorView {
  investor_id: string;
  path: string;
  at: string;
}

const VIEW_LOG_CAP = 5000;

export class InvestorInputError extends Error {
  status = 400;
}

const nowIso = () => new Date().toISOString();
const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${crypto.randomBytes(4).toString('hex')}`;

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const money = (v: unknown): number => {
  const n = typeof v === 'string' ? Number(v.replace(/[,₹\s]/g, '')) : Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
};
const count = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
};
const isoDate = (v: unknown): string | null => {
  const s = str(v, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null;
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Unambiguous characters only, so a code read aloud on a call is typed right. */
function makeRefCode(taken: Set<string>): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  for (;;) {
    let code = 'INV-';
    for (const b of crypto.randomBytes(5)) code += alphabet[b % alphabet.length];
    if (!taken.has(code)) return code;
  }
}

function db(): any {
  const d = loadDb();
  if (!Array.isArray(d.investors)) d.investors = [];
  if (!Array.isArray(d.investor_deals)) d.investor_deals = [];
  if (!Array.isArray(d.investor_updates)) d.investor_updates = [];
  if (!Array.isArray(d.investor_views)) d.investor_views = [];
  return d;
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export const listInvestors = (): Investor[] => db().investors;
export const listDeals = (): InvestorDeal[] => db().investor_deals;
export const listUpdates = (): InvestorUpdate[] =>
  [...db().investor_updates].sort((a: InvestorUpdate, b: InvestorUpdate) => (b.date || '').localeCompare(a.date || '') || b.created_at.localeCompare(a.created_at));
export const listViews = (limit = 300): InvestorView[] => db().investor_views.slice(-limit).reverse();

export function findInvestorByEmail(email: string | undefined | null): Investor | null {
  const e = (email || '').trim().toLowerCase();
  if (!e) return null;
  return listInvestors().find((i) => i.active && i.email === e) || null;
}

export function findInvestorById(id: string): Investor | null {
  return listInvestors().find((i) => i.id === id) || null;
}

/** An active investor's ref code, normalised; null when unknown or inactive. */
export function resolveRefCode(code: unknown): Investor | null {
  const c = str(code, 16).toUpperCase();
  if (!/^INV-[A-Z0-9]{4,8}$/.test(c)) return null;
  return listInvestors().find((i) => i.active && i.ref_code === c) || null;
}

// ---------------------------------------------------------------------------
// Writes (admin router only)
// ---------------------------------------------------------------------------

export function createInvestor(input: any): Investor {
  const d = db();
  const name = str(input?.name, 80);
  const email = str(input?.email, 160).toLowerCase();
  if (!name) throw new InvestorInputError('Name is required');
  if (!EMAIL_RE.test(email)) throw new InvestorInputError('A valid sign-in email is required');
  if (d.investors.some((i: Investor) => i.email === email)) throw new InvestorInputError('An investor with this email already exists');
  const at = nowIso();
  const inv: Investor = {
    id: newId('inv'),
    name,
    firm: str(input?.firm, 120),
    email,
    ref_code: makeRefCode(new Set(d.investors.map((i: Investor) => i.ref_code))),
    active: true,
    deal_scope: input?.deal_scope === 'own' ? 'own' : 'all',
    show_amounts: input?.show_amounts !== false,
    can_print: input?.can_print !== false,
    created_at: at,
    updated_at: at,
  };
  d.investors.push(inv);
  saveDb(d);
  return inv;
}

export function updateInvestor(id: string, input: any): Investor {
  const d = db();
  const inv: Investor | undefined = d.investors.find((i: Investor) => i.id === id);
  if (!inv) throw Object.assign(new InvestorInputError('Investor not found'), { status: 404 });
  if (input?.name !== undefined) {
    const name = str(input.name, 80);
    if (!name) throw new InvestorInputError('Name is required');
    inv.name = name;
  }
  if (input?.firm !== undefined) inv.firm = str(input.firm, 120);
  if (input?.email !== undefined) {
    const email = str(input.email, 160).toLowerCase();
    if (!EMAIL_RE.test(email)) throw new InvestorInputError('A valid sign-in email is required');
    if (d.investors.some((i: Investor) => i.id !== id && i.email === email)) throw new InvestorInputError('Another investor already uses this email');
    inv.email = email;
  }
  if (input?.active !== undefined) inv.active = !!input.active;
  if (input?.deal_scope !== undefined) inv.deal_scope = input.deal_scope === 'own' ? 'own' : 'all';
  if (input?.show_amounts !== undefined) inv.show_amounts = !!input.show_amounts;
  if (input?.can_print !== undefined) inv.can_print = !!input.can_print;
  if (input?.new_ref_code === true) inv.ref_code = makeRefCode(new Set(d.investors.map((i: Investor) => i.ref_code)));
  inv.updated_at = nowIso();
  saveDb(d);
  return inv;
}

function readDeal(input: any, base?: InvestorDeal): Omit<InvestorDeal, 'id' | 'created_at' | 'updated_at'> {
  const pick = <K extends keyof InvestorDeal>(k: K, fn: (v: unknown) => InvestorDeal[K]): InvestorDeal[K] =>
    input?.[k] !== undefined ? fn(input[k]) : base ? base[k] : fn(undefined);
  const name = pick('name', (v) => str(v, 140));
  if (!name) throw new InvestorInputError('Deal name is required');
  const kind = pick('kind', (v) => (DEAL_KINDS.includes(v as DealKind) ? (v as DealKind) : 'school'));
  const stage = pick('stage', (v) => (DEAL_STAGES.includes(v as DealStage) ? (v as DealStage) : 'lead'));
  const investorId = pick('investor_id', (v) => (typeof v === 'string' && v ? v : null));
  if (investorId && !findInvestorById(investorId)) throw new InvestorInputError('Unknown investor');
  const link = pick('link', (v: any) => {
    if (!v || typeof v !== 'object') return null;
    const k = v.kind === 'hq_lead' || v.kind === 'school' ? v.kind : null;
    const id = str(v.id, 64);
    return k && id ? { kind: k, id } : null;
  });
  return {
    name,
    kind,
    city: pick('city', (v) => str(v, 60)),
    state: pick('state', (v) => str(v, 60)),
    students: pick('students', count),
    value_inr: pick('value_inr', money),
    received_inr: pick('received_inr', money),
    stage,
    lost_reason: pick('lost_reason', (v) => str(v, 120)),
    investor_id: investorId,
    link,
    signed_on: pick('signed_on', isoDate),
    note: pick('note', (v) => str(v, 600)),
  };
}

export function createDeal(input: any): InvestorDeal {
  const d = db();
  const at = nowIso();
  const fields = readDeal(input);
  if (fields.link && d.investor_deals.some((x: InvestorDeal) => x.link && x.link.kind === fields.link!.kind && x.link.id === fields.link!.id)) {
    throw new InvestorInputError('Another deal is already linked to that record');
  }
  const deal: InvestorDeal = { id: newId('deal'), ...fields, created_at: at, updated_at: at };
  d.investor_deals.push(deal);
  saveDb(d);
  return deal;
}

export function updateDeal(id: string, input: any): InvestorDeal {
  const d = db();
  const deal: InvestorDeal | undefined = d.investor_deals.find((x: InvestorDeal) => x.id === id);
  if (!deal) throw Object.assign(new InvestorInputError('Deal not found'), { status: 404 });
  const fields = readDeal(input, deal);
  if (fields.link && d.investor_deals.some((x: InvestorDeal) => x.id !== id && x.link && x.link.kind === fields.link!.kind && x.link.id === fields.link!.id)) {
    throw new InvestorInputError('Another deal is already linked to that record');
  }
  Object.assign(deal, fields, { updated_at: nowIso() });
  saveDb(d);
  return deal;
}

export function deleteDeal(id: string): void {
  const d = db();
  const before = d.investor_deals.length;
  d.investor_deals = d.investor_deals.filter((x: InvestorDeal) => x.id !== id);
  if (d.investor_deals.length === before) throw Object.assign(new InvestorInputError('Deal not found'), { status: 404 });
  saveDb(d);
}

export function createUpdate(input: any): InvestorUpdate {
  const d = db();
  const title = str(input?.title, 140);
  if (!title) throw new InvestorInputError('Title is required');
  const u: InvestorUpdate = {
    id: newId('upd'),
    title,
    body: str(input?.body, 2000),
    tag: str(input?.tag, 30) || 'Milestone',
    date: isoDate(input?.date) || nowIso().slice(0, 10),
    created_at: nowIso(),
  };
  d.investor_updates.push(u);
  saveDb(d);
  return u;
}

export function deleteUpdate(id: string): void {
  const d = db();
  const before = d.investor_updates.length;
  d.investor_updates = d.investor_updates.filter((x: InvestorUpdate) => x.id !== id);
  if (d.investor_updates.length === before) throw Object.assign(new InvestorInputError('Update not found'), { status: 404 });
  saveDb(d);
}

/**
 * One line per investor request. Buffered and written with the next reach
 * flush (reach.ts), so reading the dashboard never costs a full store write.
 */
const pendingViews: InvestorView[] = [];
export function logView(investorId: string, path: string): void {
  pendingViews.push({ investor_id: investorId, path: path.slice(0, 120), at: nowIso() });
}

/** Moves buffered view lines into the store document. Caller saves. */
export function drainViews(d: any): boolean {
  if (!pendingViews.length) return false;
  if (!Array.isArray(d.investor_views)) d.investor_views = [];
  d.investor_views.push(...pendingViews.splice(0));
  if (d.investor_views.length > VIEW_LOG_CAP) d.investor_views = d.investor_views.slice(-VIEW_LOG_CAP);
  return true;
}

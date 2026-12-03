/**
 * School leads (SCHOOLS_LANDING_PAGE_PLAN.md §6): a principal, teacher or
 * parent asks for a demo on /schools. TiEEdu works each lead from "new" to
 * "won" or "lost" in the admin tab. Postgres when present; memory otherwise.
 * Never db.json: it is saved synchronously and slows every other request.
 */

import crypto from 'crypto';
import { getPool, isDbReachable } from '../db/client';

export class LeadError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const LEAD_ROLES = ['principal', 'director', 'teacher', 'parent', 'other'] as const;
export const LEAD_BOARDS = ['cbse', 'icse', 'state', 'ib', 'other'] as const;
export const LEAD_SIZES = ['under_300', '300_800', '800_1500', 'over_1500'] as const;
export const LEAD_INTERESTS = ['agent_lab', 'school_website', 'teacher_tools', 'admissions', 'events', 'all'] as const;
export const LEAD_TIMES = ['morning', 'afternoon', 'evening', 'any'] as const;
export const LEAD_STATUSES = ['new', 'contacted', 'demo_booked', 'pilot', 'won', 'lost'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export interface SchoolLead {
  id: string;
  school: string;
  city: string;
  state: string;
  board: string;
  size: string;
  classes: string;
  interest: string;
  role: string;
  name: string;
  phone: string;
  email: string;
  time: string;
  message: string;
  /** Where on the page (or which campaign) the lead came from: hero, form, whatsapp, poster... */
  source: string;
  status: LeadStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clean = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const pick = (v: unknown, list: readonly string[], fallback: string) => (list.includes(String(v)) ? String(v) : fallback);

/** Checks the demo form. `bot` is true when the hidden field was filled. */
export function checkLead(raw: unknown):
  | { ok: true; lead: Omit<SchoolLead, 'id' | 'status' | 'notes' | 'created_at' | 'updated_at'> }
  | { ok: false; error: string; bot?: boolean } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (clean(r.website, 200)) return { ok: false, error: 'Request not accepted.', bot: true };
  const school = clean(r.school, 120);
  if (school.length < 3) return { ok: false, error: 'Type your school’s name.' };
  const city = clean(r.city, 60);
  if (city.length < 2) return { ok: false, error: 'Type your city.' };
  const name = clean(r.name, 80);
  if (name.length < 2) return { ok: false, error: 'Type your name.' };
  const phone = String(r.phone ?? '').replace(/[^\d+]/g, '').slice(0, 15);
  if (phone.replace(/\D/g, '').length < 10) return { ok: false, error: 'Type a 10-digit mobile number we can call or WhatsApp.' };
  const email = clean(r.email, 120).toLowerCase();
  if (email && !EMAIL.test(email)) return { ok: false, error: 'The email address does not look right.' };
  if (!LEAD_ROLES.includes(String(r.role) as any)) return { ok: false, error: 'Tell us your role at the school.' };
  if (r.consent !== true) return { ok: false, error: 'Please allow TiEEdu to contact you about this request.' };
  return {
    ok: true,
    lead: {
      school,
      city,
      state: clean(r.state, 60),
      board: pick(r.board, LEAD_BOARDS, 'other'),
      size: pick(r.size, LEAD_SIZES, ''),
      classes: clean(r.classes, 80),
      interest: pick(r.interest, LEAD_INTERESTS, 'all'),
      role: String(r.role),
      name,
      phone,
      email,
      time: pick(r.time, LEAD_TIMES, 'any'),
      message: String(r.message ?? '').trim().slice(0, 1500),
      source: clean(r.source, 40).replace(/[^\w-]/g, '') || 'form',
    },
  };
}

export interface LeadStore {
  save(l: SchoolLead): Promise<void>;
  get(id: string): Promise<SchoolLead | null>;
  list(): Promise<SchoolLead[]>;
}

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const now = () => new Date().toISOString();
const iso = (v: any) => new Date(v).toISOString();

export class MemoryLeadStore implements LeadStore {
  rows = new Map<string, SchoolLead>();
  async save(l: SchoolLead) {
    this.rows.set(l.id, copy(l));
  }
  async get(id: string) {
    const l = this.rows.get(id);
    return l ? copy(l) : null;
  }
  async list() {
    return [...this.rows.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(copy);
  }
}

export class PgLeadStore implements LeadStore {
  private q = (sql: string, args: unknown[] = []) => getPool().query(sql, args);
  private row = (r: any): SchoolLead => ({ ...r.data, id: r.lead_id, status: r.status, notes: r.notes || '', created_at: iso(r.created_at), updated_at: iso(r.updated_at) });
  async save(x: SchoolLead) {
    const { id, status, notes, created_at, updated_at, ...data } = x;
    await this.q(
      `INSERT INTO pg_school_lead (lead_id, status, notes, data, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (lead_id) DO UPDATE SET status=EXCLUDED.status, notes=EXCLUDED.notes, updated_at=EXCLUDED.updated_at`,
      [id, status, notes, JSON.stringify(data), created_at, updated_at],
    );
  }
  async get(id: string) {
    const r = await this.q('SELECT * FROM pg_school_lead WHERE lead_id = $1', [id]);
    return r.rows[0] ? this.row(r.rows[0]) : null;
  }
  async list() {
    return (await this.q('SELECT * FROM pg_school_lead ORDER BY created_at DESC LIMIT 1000')).rows.map(this.row);
  }
}

export async function runLeadMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_school_lead (
      lead_id    TEXT PRIMARY KEY,
      status     TEXT NOT NULL DEFAULT 'new',
      notes      TEXT,
      data       JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS pg_school_lead_created ON pg_school_lead (created_at DESC);
  `);
  return true;
}

let store: LeadStore = new MemoryLeadStore();
export const leadStore = () => store;
export const setLeadStore = (s: LeadStore) => (store = s);
export async function runSchoolLeadBoot() {
  if (await runLeadMigrations()) setLeadStore(new PgLeadStore());
}

export async function createLead(s: LeadStore, body: unknown): Promise<SchoolLead> {
  const c = checkLead(body);
  if (!c.ok) throw new LeadError(c.bot ? 202 : 400, c.error);
  const t = now();
  const lead: SchoolLead = { id: crypto.randomUUID(), ...c.lead, status: 'new', notes: '', created_at: t, updated_at: t };
  await s.save(lead);
  return lead;
}

export async function updateLead(s: LeadStore, id: string, body: any): Promise<SchoolLead> {
  const l = await s.get(id);
  if (!l) throw new LeadError(404, 'Not found.');
  if (body?.status !== undefined) {
    if (!(LEAD_STATUSES as readonly string[]).includes(body.status)) throw new LeadError(400, 'Unknown status.');
    l.status = body.status;
  }
  if (body?.notes !== undefined) l.notes = String(body.notes).slice(0, 3000);
  l.updated_at = now();
  await s.save(l);
  return l;
}

/** Tells the TiEEdu team about a new lead (transactional; never a marketing list). */
export async function notifyTeam(lead: SchoolLead): Promise<boolean> {
  const to = (process.env.SCHOOL_LEADS_EMAIL || 'contact@tieedu.in').trim();
  if (!to) return false;
  try {
    const { loadDb, saveDb } = await import('../data/db');
    const { queueMessage, dispatchMessage } = await import('../lib/email/send');
    const db = loadDb();
    const message = queueMessage(db, {
      email: to,
      lead_id: '',
      template_id: 'school-lead',
      subject: `New school lead: ${lead.school}`.slice(0, 80),
      vars: {
        school: lead.school,
        city: [lead.city, lead.state].filter(Boolean).join(', '),
        person: `${lead.name} (${lead.role})`,
        phone: lead.phone,
        email: lead.email || '—',
        details: [lead.board.toUpperCase(), lead.size, lead.classes, lead.interest, `call: ${lead.time}`, `from: ${lead.source}`].filter(Boolean).join(' · '),
        message: lead.message || '—',
        cta_url: '/admin#tab=schoolleads',
      },
    });
    saveDb(db);
    const r = await dispatchMessage(message.id);
    return r.ok && r.status === 'sent';
  } catch (e: any) {
    console.error('[school-leads] email failed:', e?.message || e);
    return false;
  }
}

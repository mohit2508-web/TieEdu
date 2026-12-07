/**
 * Admin student segments: filter students by college / batch / branch, list the
 * colleges with counts, export a CSV, and put a college's students on the email
 * list so a campaign can target them by tag.
 *
 * `user.college` is free text typed at sign-up, so "GLA University",
 * "gla university " and "G.L.A. University" must land in one bucket. The bucket
 * key is the name lower-cased with punctuation stripped; the label shown is the
 * spelling most students used.
 *
 * Pure functions over the loaded db object, so the test can drive them without
 * a server.
 */
import type { EmailLead } from '../data/db';

export const NO_COLLEGE = '__none__';

/** "G.L.A. University, Mathura" -> "gla university mathura" */
export function collegeKey(name: unknown): string {
  return String(name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The email tag for a college bucket: "college:gla-university-mathura". */
export function collegeTag(key: string): string {
  return `college:${key.replace(/\s+/g, '-').slice(0, 60)}`;
}

export interface StudentFilters {
  q?: string;
  /** College keys (from collegeKey) or NO_COLLEGE. Empty = every college. */
  colleges?: string[];
  /** Graduation year, or 'none' for students who never set it. */
  grad_year?: string;
  /** Branch, matched case-insensitively. */
  branch?: string;
  paid?: 'yes' | 'no';
  /** YYYY-MM-DD, inclusive. */
  joined_from?: string;
  joined_to?: string;
}

export interface StudentRow {
  id: string;
  name: string;
  email: string;
  role: string;
  disabled: boolean;
  xp: number;
  streak: number;
  college: string | null;
  college_key: string;
  grad_year: number | null;
  branch: string | null;
  whatsapp: string | null;
  whatsapp_verified: boolean;
  email_opt_in: boolean;
  whatsapp_opt_in: boolean;
  email_verified: boolean;
  badge: string | null;
  created_at: string;
  orders_count: number;
  revenue_inr: number;
  unlocks_count: number;
  reports_count: number;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Reads filters from an Express query object; junk values are dropped. */
export function parseFilters(query: Record<string, unknown>): StudentFilters {
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const f: StudentFilters = {};
  const q = str(query.q).toLowerCase();
  if (q) f.q = q.slice(0, 100);
  const rawColleges = Array.isArray(query.college) ? query.college : [query.college];
  const colleges = rawColleges
    .flatMap((c) => str(c).split('|'))
    .map((c) => (c === NO_COLLEGE ? c : collegeKey(c)))
    .filter(Boolean);
  if (colleges.length) f.colleges = Array.from(new Set(colleges)).slice(0, 50);
  const gy = str(query.grad_year);
  if (gy === 'none' || /^\d{4}$/.test(gy)) f.grad_year = gy;
  const branch = str(query.branch);
  if (branch) f.branch = branch.toLowerCase().slice(0, 60);
  const paid = str(query.paid);
  if (paid === 'yes' || paid === 'no') f.paid = paid;
  const from = str(query.joined_from);
  if (DATE_RE.test(from)) f.joined_from = from;
  const to = str(query.joined_to);
  if (DATE_RE.test(to)) f.joined_to = to;
  return f;
}

/** Every account as an admin row (same counts the Users tab always showed, plus segment fields). */
export function buildStudentRows(db: any): StudentRow[] {
  const paidOrdersByUser = new Map<string, any[]>();
  for (const o of db.orders || []) {
    if (!o || o.status !== 'paid') continue;
    if (!paidOrdersByUser.has(o.user_id)) paidOrdersByUser.set(o.user_id, []);
    paidOrdersByUser.get(o.user_id)!.push(o);
  }
  const unlocksByUser = new Map<string, number>();
  for (const u of db.unlocks || []) {
    if (!u || (u.status !== 'active' && u.status)) continue;
    unlocksByUser.set(u.user_id, (unlocksByUser.get(u.user_id) || 0) + 1);
  }
  const reportsByUser = new Map<string, number>();
  for (const r of db.reports || []) {
    if (!r || !r.user_id) continue;
    reportsByUser.set(r.user_id, (reportsByUser.get(r.user_id) || 0) + 1);
  }

  return (db.users || [])
    .filter((u: any) => u && typeof u.email === 'string')
    .map((u: any): StudentRow => {
      const paid = paidOrdersByUser.get(u.id) || [];
      const college = typeof u.college === 'string' && u.college.trim() ? u.college.trim() : null;
      return {
        id: u.id,
        name: String(u.name || ''),
        email: u.email,
        role: u.role,
        disabled: !!u.disabled,
        xp: u.xp || 0,
        streak: u.streak || 0,
        college,
        college_key: college ? collegeKey(college) : '',
        grad_year: Number.isInteger(u.grad_year) ? u.grad_year : null,
        branch: typeof u.branch === 'string' && u.branch.trim() ? u.branch.trim() : null,
        whatsapp: u.whatsapp?.number || null,
        whatsapp_verified: !!u.whatsapp?.verified,
        // Absent notify = never asked; only an explicit "no" opts out.
        email_opt_in: u.notify?.email !== false,
        whatsapp_opt_in: !!u.notify?.whatsapp,
        email_verified: !!u.email_verified,
        badge: u.badge || null,
        created_at: u.created_at,
        orders_count: paid.length,
        revenue_inr: Math.round(paid.reduce((s: number, o: any) => s + (o.amount_paisa || 0) / 100, 0) * 100) / 100,
        unlocks_count: unlocksByUser.get(u.id) || 0,
        reports_count: reportsByUser.get(u.id) || 0,
      };
    });
}

export function applyFilters(rows: StudentRow[], f: StudentFilters): StudentRow[] {
  return rows.filter((r) => {
    if (f.q && !r.name.toLowerCase().includes(f.q) && !r.email.toLowerCase().includes(f.q)) return false;
    if (f.colleges?.length) {
      const key = r.college_key || NO_COLLEGE;
      if (!f.colleges.includes(key)) return false;
    }
    if (f.grad_year) {
      if (f.grad_year === 'none' ? r.grad_year !== null : String(r.grad_year) !== f.grad_year) return false;
    }
    if (f.branch && (r.branch || '').toLowerCase() !== f.branch) return false;
    if (f.paid === 'yes' && r.orders_count === 0) return false;
    if (f.paid === 'no' && r.orders_count > 0) return false;
    const day = String(r.created_at || '').slice(0, 10);
    if (f.joined_from && day < f.joined_from) return false;
    if (f.joined_to && day > f.joined_to) return false;
    return true;
  });
}

export interface CollegeFacet { key: string; name: string; count: number; paid: number }

/** Students per college (admins left out), biggest first; the no-college bucket last. */
export function collegeFacets(rows: StudentRow[]): CollegeFacet[] {
  const buckets = new Map<string, { spellings: Map<string, number>; count: number; paid: number }>();
  for (const r of rows) {
    if (r.role === 'admin') continue;
    const key = r.college_key || NO_COLLEGE;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { spellings: new Map(), count: 0, paid: 0 }));
    b.count++;
    if (r.orders_count > 0) b.paid++;
    if (r.college) b.spellings.set(r.college, (b.spellings.get(r.college) || 0) + 1);
  }
  const out: CollegeFacet[] = [];
  for (const [key, b] of buckets) {
    let name = 'No college set';
    let best = 0;
    for (const [spelling, n] of b.spellings) if (n > best) { best = n; name = spelling; }
    out.push({ key, name, count: b.count, paid: b.paid });
  }
  return out.sort((a, b) =>
    (a.key === NO_COLLEGE ? 1 : 0) - (b.key === NO_COLLEGE ? 1 : 0) || b.count - a.count || a.name.localeCompare(b.name));
}

/** Distinct batches and branches for the filter dropdowns. */
export function otherFacets(rows: StudentRow[]) {
  const years = new Set<number>();
  const branches = new Map<string, string>();
  for (const r of rows) {
    if (r.role === 'admin') continue;
    if (r.grad_year) years.add(r.grad_year);
    if (r.branch && !branches.has(r.branch.toLowerCase())) branches.set(r.branch.toLowerCase(), r.branch);
  }
  return {
    grad_years: Array.from(years).sort((a, b) => a - b),
    branches: Array.from(branches.values()).sort((a, b) => a.localeCompare(b)),
  };
}

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  // Formula injection: spreadsheets run a cell that starts with = + - @ as a formula.
  // A phone number like +91 98… is plain digits and stays as it is.
  const safe = /^[=+\-@]/.test(s) && !/^[+-]?\d[\d\s-]*$/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export const STUDENT_CSV_HEADER = [
  'name', 'email', 'college', 'grad_year', 'branch', 'whatsapp', 'whatsapp_verified',
  'email_opt_in', 'whatsapp_opt_in', 'email_verified', 'paid', 'orders', 'revenue_inr',
  'xp', 'joined', 'disabled',
];

export function studentsCsv(rows: StudentRow[]): string {
  const yn = (b: boolean) => (b ? 'yes' : 'no');
  const lines = rows.map((r) => [
    r.name, r.email, r.college, r.grad_year, r.branch, r.whatsapp, yn(r.whatsapp_verified),
    yn(r.email_opt_in), yn(r.whatsapp_opt_in), yn(r.email_verified), yn(r.orders_count > 0),
    r.orders_count, r.revenue_inr, r.xp, String(r.created_at || '').slice(0, 10), yn(r.disabled),
  ].map(csvCell).join(','));
  // BOM so Excel opens Hindi names and ₹ correctly.
  return '﻿' + [STUDENT_CSV_HEADER.join(','), ...lines].join('\r\n') + '\r\n';
}

export interface SyncResult {
  added: number;
  tagged: number;
  already: number;
  skipped_opted_out: number;
  skipped_blocked: number;
  skipped_converted: number;
  tags: string[];
}

/**
 * Puts the given students on the email list, tagged per college, so a campaign
 * with segment tag "college:<key>" reaches exactly them.
 *
 * Never forges consent: a student who said no to email at onboarding is left
 * out, and an address already marked unsubscribed / bounced / complained is
 * never touched. Paid students become 'converted' leads (the automation pass
 * does that) and general campaigns skip them; they still get the tag.
 */
export function syncStudentsToEmailList(db: any, rows: StudentRow[], extraTag?: string): SyncResult {
  const now = new Date().toISOString();
  const leads: EmailLead[] = (db.email_leads ||= []);
  const byEmail = new Map<string, EmailLead>();
  for (const l of leads) if (l && typeof l.email === 'string') byEmail.set(l.email.toLowerCase(), l);

  const res: SyncResult = { added: 0, tagged: 0, already: 0, skipped_opted_out: 0, skipped_blocked: 0, skipped_converted: 0, tags: [] };
  const tagsSeen = new Set<string>();
  const extra = extraTag ? extraTag.trim().toLowerCase().replace(/[^a-z0-9:_-]+/g, '-').slice(0, 60) : '';

  for (const r of rows) {
    if (r.role === 'admin' || r.disabled) continue;
    if (!r.email_opt_in) { res.skipped_opted_out++; continue; }
    const tags = ['student'];
    if (r.college_key) tags.push(collegeTag(r.college_key));
    if (extra) tags.push(extra);
    tags.forEach((t) => tagsSeen.add(t));

    const email = r.email.toLowerCase();
    const lead = byEmail.get(email);
    if (!lead) {
      const created: EmailLead = {
        id: `el-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        email,
        name: r.name || undefined,
        college: r.college || undefined,
        // lead.year is the study year ("2"), not the graduation year, so it stays empty.
        status: 'active',
        source: 'students',
        tags,
        // A TiEEdu account that did not opt out of email; consent dates from sign-up.
        consent_at: r.created_at || now,
        created_at: now,
        updated_at: now,
      };
      leads.push(created);
      byEmail.set(email, created);
      res.added++;
      continue;
    }
    if (lead.status === 'unsubscribed' || lead.status === 'bounced' || lead.status === 'complained') {
      res.skipped_blocked++;
      continue;
    }
    const missing = tags.filter((t) => !(lead.tags || []).includes(t));
    if (missing.length) {
      lead.tags = [...(lead.tags || []), ...missing].slice(0, 30);
      if (!lead.college && r.college) lead.college = r.college;
      lead.updated_at = now;
      res.tagged++;
    } else {
      res.already++;
    }
    if (lead.status === 'converted') res.skipped_converted++;
  }
  res.tags = Array.from(tagsSeen).sort();
  return res;
}

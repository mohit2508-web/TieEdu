import crypto from 'crypto';

/**
 * Company Readiness Programme — the pure rules (no database, no HTTP).
 * Plan: HACKWITHINFY_CAMPUS_PLAN.md §5, §17, §18, §19.
 *
 * Every company-specific number (dates, tiers, readiness weights, bands,
 * prices) comes from the programme's config. Nothing here knows which company
 * a programme is for.
 */

// ---------------------------------------------------------------------------
// Programme config
// ---------------------------------------------------------------------------

export type PartKey = 'tests' | 'mastery' | 'practice' | 'consistency' | 'interview';
export const PART_KEYS: PartKey[] = ['tests', 'mastery', 'practice', 'consistency', 'interview'];
export const PART_LABELS: Record<PartKey, string> = {
  tests: 'Mock tests',
  mastery: 'Topic quizzes',
  practice: 'Practice problems',
  consistency: 'Consistency',
  interview: 'Interview readiness',
};

export interface ProgrammeConfig {
  dates: { key: string; label: string; date: string }[];
  /** The date the countdown counts to (e.g. Round 1). */
  primary_date: string;
  roles: { key: string; label: string; blurb: string }[];
  rounds: { key: string; label: string; type: 'coding' | 'mcq' | 'essay' | 'interview' | 'other'; detail: string }[];
  tiers: { key: string; label: string; min_pct: number; daily_quota: number; target: string }[];
  weeks: number;
  readiness: { parts: { key: PartKey; weight: number }[]; bands: { key: string; label: string; min: number }[] };
  /** Add-ons that open extra content (e.g. 'interview'). */
  addons: { key: string; label: string }[];
  /** Optional topic per week, index = week number (e.g. "Binary search and two pointers"). */
  week_titles?: string[];
}

export type ConfigTemplate = 'coding_contest' | 'aptitude_mass' | 'mixed';

/** Starting configs for the "New programme" wizard (§19.3 step 4). */
export function templateConfig(t: ConfigTemplate): ProgrammeConfig {
  const base = {
    dates: [] as ProgrammeConfig['dates'],
    primary_date: 'round1',
    weeks: 12,
    addons: [{ key: 'interview', label: 'Interview Sprint' }],
  };
  if (t === 'coding_contest') {
    return {
      ...base,
      dates: [
        { key: 'registration', label: 'Registration opens', date: '' },
        { key: 'round1', label: 'Round 1', date: '' },
        { key: 'interviews', label: 'Interviews', date: '' },
      ],
      roles: [],
      rounds: [
        { key: 'r1', label: 'Online coding round', type: 'coding', detail: '' },
        { key: 'iv', label: 'Interview', type: 'interview', detail: '' },
      ],
      tiers: [
        { key: 'A', label: 'Power', min_pct: 60, daily_quota: 5, target: '' },
        { key: 'B', label: 'Core', min_pct: 30, daily_quota: 4, target: '' },
        { key: 'C', label: 'Foundation', min_pct: 0, daily_quota: 3, target: '' },
      ],
      readiness: {
        parts: [
          { key: 'tests', weight: 45 },
          { key: 'mastery', weight: 25 },
          { key: 'consistency', weight: 15 },
          { key: 'practice', weight: 15 },
        ],
        bands: [
          { key: 'top', label: 'Top-role ready', min: 80 },
          { key: 'mid', label: 'Mid-role ready', min: 60 },
          { key: 'base', label: 'Base-role ready', min: 40 },
          { key: 'building', label: 'Building', min: 0 },
        ],
      },
    };
  }
  if (t === 'aptitude_mass') {
    return {
      ...base,
      weeks: 8,
      dates: [
        { key: 'registration', label: 'Registration', date: '' },
        { key: 'round1', label: 'Online test', date: '' },
      ],
      roles: [],
      rounds: [
        { key: 'apt', label: 'Aptitude sections', type: 'mcq', detail: '' },
        { key: 'code', label: 'Coding', type: 'coding', detail: '' },
        { key: 'iv', label: 'Interview', type: 'interview', detail: '' },
      ],
      tiers: [
        { key: 'A', label: 'Advanced', min_pct: 70, daily_quota: 4, target: '' },
        { key: 'B', label: 'Standard', min_pct: 40, daily_quota: 3, target: '' },
        { key: 'C', label: 'Foundation', min_pct: 0, daily_quota: 3, target: '' },
      ],
      readiness: {
        parts: [
          { key: 'tests', weight: 50 },
          { key: 'mastery', weight: 25 },
          { key: 'consistency', weight: 15 },
          { key: 'practice', weight: 10 },
        ],
        bands: [
          { key: 'ready', label: 'Ready', min: 70 },
          { key: 'close', label: 'Close', min: 50 },
          { key: 'building', label: 'Building', min: 0 },
        ],
      },
    };
  }
  return {
    ...templateConfig('coding_contest'),
    readiness: {
      parts: [
        { key: 'tests', weight: 40 },
        { key: 'mastery', weight: 20 },
        { key: 'practice', weight: 15 },
        { key: 'consistency', weight: 15 },
        { key: 'interview', weight: 10 },
      ],
      bands: [
        { key: 'ready', label: 'Ready', min: 70 },
        { key: 'close', label: 'Close', min: 50 },
        { key: 'building', label: 'Building', min: 0 },
      ],
    },
  };
}

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const slugKey = (v: unknown) => str(v, 40).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
const isoDate = (v: unknown) => {
  const s = str(v, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : '';
};
const num = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : dflt;
};

/** Admin input → a clean config, or a list of problems. */
export function cleanConfig(raw: any): { value: ProgrammeConfig } | { errors: string[] } {
  const errors: string[] = [];
  const r = raw && typeof raw === 'object' ? raw : {};
  const dates = (Array.isArray(r.dates) ? r.dates : []).slice(0, 12).map((d: any) => ({ key: slugKey(d?.key), label: str(d?.label, 80), date: isoDate(d?.date) })).filter((d: any) => d.key && d.label);
  const roles = (Array.isArray(r.roles) ? r.roles : []).slice(0, 12).map((x: any) => ({ key: slugKey(x?.key), label: str(x?.label, 80), blurb: str(x?.blurb, 300) })).filter((x: any) => x.key && x.label);
  const ROUND_TYPES = ['coding', 'mcq', 'essay', 'interview', 'other'];
  const rounds = (Array.isArray(r.rounds) ? r.rounds : []).slice(0, 12).map((x: any) => ({
    key: slugKey(x?.key), label: str(x?.label, 80), type: ROUND_TYPES.includes(x?.type) ? x.type : 'other', detail: str(x?.detail, 400),
  })).filter((x: any) => x.key && x.label);
  const tiers = (Array.isArray(r.tiers) ? r.tiers : []).slice(0, 6).map((x: any) => ({
    key: slugKey(x?.key).toUpperCase(), label: str(x?.label, 60), min_pct: num(x?.min_pct, 0, 100, 0), daily_quota: num(x?.daily_quota, 0, 50, 3), target: str(x?.target, 200),
  })).filter((x: any) => x.key && x.label).sort((a: any, b: any) => b.min_pct - a.min_pct);
  if (!tiers.length) errors.push('Add at least one tier.');
  else if (tiers[tiers.length - 1].min_pct !== 0) errors.push('The lowest tier must start at 0% so every student gets a tier.');
  const parts = (Array.isArray(r.readiness?.parts) ? r.readiness.parts : [])
    .filter((p: any) => PART_KEYS.includes(p?.key))
    .map((p: any) => ({ key: p.key as PartKey, weight: num(p.weight, 0, 100, 0) }))
    .filter((p: any, i: number, all: any[]) => p.weight > 0 && all.findIndex((x) => x.key === p.key) === i);
  const sum = parts.reduce((n: number, p: any) => n + p.weight, 0);
  if (!parts.length) errors.push('Readiness needs at least one part with a weight.');
  else if (sum !== 100) errors.push(`Readiness weights must add up to 100 (now ${sum}).`);
  const bands = (Array.isArray(r.readiness?.bands) ? r.readiness.bands : []).slice(0, 6).map((b: any) => ({ key: slugKey(b?.key), label: str(b?.label, 60), min: num(b?.min, 0, 100, 0) }))
    .filter((b: any) => b.key && b.label).sort((a: any, b: any) => b.min - a.min);
  if (!bands.length) errors.push('Add at least one readiness band.');
  else if (bands[bands.length - 1].min !== 0) errors.push('The lowest band must start at 0.');
  const addons = (Array.isArray(r.addons) ? r.addons : []).slice(0, 6).map((a: any) => ({ key: slugKey(a?.key), label: str(a?.label, 60) })).filter((a: any) => a.key && a.label);
  const weeks = num(r.weeks, 1, 52, 12);
  const week_titles = (Array.isArray(r.week_titles) ? r.week_titles : []).slice(0, 53).map((t: unknown) => str(t, 80));
  const primary = slugKey(r.primary_date) || (dates[0]?.key ?? '');
  if (dates.length && !dates.some((d: any) => d.key === primary)) errors.push('The countdown date must be one of the programme dates.');
  if (errors.length) return { errors };
  return { value: { dates, primary_date: primary, roles, rounds, tiers, weeks, readiness: { parts, bands }, addons, week_titles } };
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

const DAY = 86_400_000;
/** Today in IST as YYYY-MM-DD. */
export function istToday(now = Date.now()): string {
  return new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / DAY);
}
/** Week 0 starts on the cohort start date; -1 before it. */
export function currentWeek(startsOn: string, today: string): number {
  const d = daysBetween(startsOn, today);
  return d < 0 ? -1 : Math.floor(d / 7);
}
export function daysLeft(config: ProgrammeConfig, today: string): { label: string; date: string; days: number } | null {
  const d = config.dates.find((x) => x.key === config.primary_date && x.date);
  if (!d) return null;
  return { label: d.label, date: d.date, days: daysBetween(today, d.date) };
}

// ---------------------------------------------------------------------------
// Tiers and syllabus visibility
// ---------------------------------------------------------------------------

export function tierFor(config: ProgrammeConfig, diagnosticPct: number | null): string {
  const tiers = [...config.tiers].sort((a, b) => b.min_pct - a.min_pct);
  if (!tiers.length) return '';
  if (diagnosticPct === null) return tiers[tiers.length - 1].key;
  return (tiers.find((t) => diagnosticPct >= t.min_pct) || tiers[tiers.length - 1]).key;
}

export interface SyllabusRow { item_id: string; week: number; tier: string; role: string; position: number }

/** Is this syllabus row for this student (tier/role) and already released (week)? */
export function itemVisible(row: SyllabusRow, tier: string, role: string, week: number): boolean {
  if (row.week > week) return false;
  if (row.tier !== '*' && row.tier !== tier) return false;
  if (row.role !== '*' && row.role !== role) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Entitlements (§17.2)
// ---------------------------------------------------------------------------

export interface EntitlementRow { source: string; valid_from: string; valid_until: string; revoked_at: string; addons: string[] }

export function entitlementActive(e: EntitlementRow, nowIso: string, ctx?: { cohortStatus?: string; memberRemoved?: boolean }): boolean {
  if (e.revoked_at) return false;
  if (nowIso < e.valid_from || nowIso > e.valid_until) return false;
  if (e.source === 'college') {
    if (ctx?.memberRemoved) return false;
    if (ctx?.cohortStatus && ctx.cohortStatus !== 'active') return false;
  }
  return true;
}

export function activeAddons(rows: { e: EntitlementRow; ok: boolean }[]): string[] {
  const out = new Set<string>();
  for (const r of rows) if (r.ok) for (const a of r.e.addons || []) out.add(a);
  return [...out];
}

// ---------------------------------------------------------------------------
// Readiness (§5.4, configurable per programme §19)
// ---------------------------------------------------------------------------

export interface ReadinessInput {
  /** Scored tests, newest last. kind: diagnostic | quiz | weekly | mock | grand | interview */
  results: { kind: string; pct: number; at: string }[];
  quizzesReleased: number;
  quizzesPassed: number;
  problemsReleased: number;
  problemsDone: number;
  /** YYYY-MM-DD dates with any activity. */
  activeDays: string[];
  today: string;
  /** Days since the student started (caps the consistency window). */
  daysInProgramme: number;
}

export interface ReadinessOut {
  score: number | null;
  band: { key: string; label: string } | null;
  parts: { key: PartKey; label: string; weight: number; value: number | null }[];
  /** The part that would raise the score most, with how much (score points at 100%). */
  next: { key: PartKey; label: string; gain: number } | null;
}

const MOCK_KINDS = new Set(['weekly', 'mock', 'grand']);

export function partValue(key: PartKey, i: ReadinessInput): number | null {
  if (key === 'tests') {
    const mocks = i.results.filter((r) => MOCK_KINDS.has(r.kind)).slice(-3).map((r) => r.pct).sort((a, b) => b - a).slice(0, 2);
    return mocks.length ? Math.round(mocks.reduce((n, x) => n + x, 0) / mocks.length) : null;
  }
  if (key === 'interview') {
    const iv = i.results.filter((r) => r.kind === 'interview').slice(-3).map((r) => r.pct);
    return iv.length ? Math.round(iv.reduce((n, x) => n + x, 0) / iv.length) : null;
  }
  if (key === 'mastery') return i.quizzesReleased > 0 ? Math.round((Math.min(i.quizzesPassed, i.quizzesReleased) / i.quizzesReleased) * 100) : null;
  if (key === 'practice') return i.problemsReleased > 0 ? Math.round((Math.min(i.problemsDone, i.problemsReleased) / i.problemsReleased) * 100) : null;
  // consistency: active days in the last 21 (or since start, if shorter).
  const windowDays = Math.max(0, Math.min(21, i.daysInProgramme + 1));
  if (windowDays === 0) return null;
  const set = new Set(i.activeDays);
  let active = 0;
  for (let k = 0; k < windowDays; k++) {
    const d = new Date(Date.parse(i.today + 'T00:00:00Z') - k * DAY).toISOString().slice(0, 10);
    if (set.has(d)) active++;
  }
  return Math.round((active / windowDays) * 100);
}

export function computeReadiness(config: ProgrammeConfig, input: ReadinessInput): ReadinessOut {
  const parts = config.readiness.parts.map((p) => ({ key: p.key, label: PART_LABELS[p.key], weight: p.weight, value: partValue(p.key, input) }));
  const present = parts.filter((p) => p.value !== null);
  // No mock taken yet → no score (a quiz streak alone isn't readiness).
  const hasMock = parts.some((p) => p.key === 'tests' && p.value !== null) || !parts.some((p) => p.key === 'tests');
  if (!present.length || !hasMock) return { score: null, band: null, parts, next: bestNext(parts) };
  const w = present.reduce((n, p) => n + p.weight, 0);
  const score = Math.round(present.reduce((n, p) => n + (p.value as number) * p.weight, 0) / w);
  return { score, band: bandFor(config, score), parts, next: bestNext(parts) };
}

export function bandFor(config: ProgrammeConfig, score: number | null): { key: string; label: string } | null {
  if (score === null) return null;
  const b = [...config.readiness.bands].sort((a, b) => b.min - a.min).find((x) => score >= x.min);
  return b ? { key: b.key, label: b.label } : null;
}

function bestNext(parts: ReadinessOut['parts']): ReadinessOut['next'] {
  let best: ReadinessOut['next'] = null;
  for (const p of parts) {
    const gain = Math.round(((100 - (p.value ?? 0)) * p.weight) / 100);
    if (gain > 0 && (!best || gain > best.gain)) best = { key: p.key, label: p.label, gain };
  }
  return best;
}

/** Early-warning reasons (§5.4). */
export function alertsFor(a: { lastActiveDay: string | null; today: string; missedLastMock: boolean; scoreDrop: number; registeredExt: boolean; registrationDue: string | null }): string[] {
  const out: string[] = [];
  if (!a.lastActiveDay || daysBetween(a.lastActiveDay, a.today) >= 5) out.push('No practice for 5+ days');
  if (a.missedLastMock) out.push('Missed the last mock');
  if (a.scoreDrop >= 15) out.push(`Score dropped ${a.scoreDrop} points`);
  if (!a.registeredExt && a.registrationDue && daysBetween(a.today, a.registrationDue) <= 14) out.push('Not registered for the company exam');
  return out;
}

// ---------------------------------------------------------------------------
// Pricing (§18): prices are data; this only adds them up.
// ---------------------------------------------------------------------------

export interface PlanRow { id: string; kind: string; audience: string; price_paise: number; min_seats: number; volume: { min: number; price_paise: number }[] }

/** Per-seat price for a seat count, using the plan's volume steps. */
export function seatPrice(plan: PlanRow, seats: number): number {
  const steps = [...(plan.volume || [])].filter((v) => v && v.min > 0 && v.price_paise >= 0).sort((a, b) => b.min - a.min);
  const hit = steps.find((v) => seats >= v.min);
  return hit ? hit.price_paise : plan.price_paise;
}

export function quote(plan: PlanRow, addons: PlanRow[], seats = 1): { lines: { id: string; seats: number; unit_paise: number; total_paise: number }[]; total_paise: number; error?: string } {
  if (plan.kind !== 'plan' && !(plan.kind === 'addon' && plan.audience === 'individual' && addons.length === 0)) {
    // An add-on can be bought alone only when it's sold that way (Interview Sprint only).
  }
  if (plan.audience === 'university' && seats < (plan.min_seats || 0)) {
    return { lines: [], total_paise: 0, error: `This plan needs at least ${plan.min_seats} students.` };
  }
  const lines = [plan, ...addons].map((p) => {
    const unit = seatPrice(p, seats);
    return { id: p.id, seats, unit_paise: unit, total_paise: unit * seats };
  });
  return { lines, total_paise: lines.reduce((n, l) => n + l.total_paise, 0) };
}

// ---------------------------------------------------------------------------
// Anti-theft (§17.4)
// ---------------------------------------------------------------------------

/** A short code printed in the watermark; the same account+item+day → the same code. */
export function watermarkCode(secret: string, accountId: string, itemId: string, day: string): string {
  return crypto.createHmac('sha256', secret).update(`${accountId}|${itemId}|${day}`).digest('base64url').replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase();
}

/**
 * Invisible per-account marking of lesson text: zero-width characters after
 * the first few sentence ends spell out bits of the account hash. A copied
 * paragraph keeps them and can be traced back.
 */
export function markText(text: string, accountId: string, secret: string): string {
  const bits = crypto.createHmac('sha256', secret).update(accountId).digest()[0].toString(2).padStart(8, '0');
  let i = 0;
  return text.replace(/([.!?])( )/g, (m, p, s) => {
    if (i >= 8) return m;
    const ch = bits[i++] === '1' ? '​' : '‌';
    return p + ch + s;
  });
}

export function readMark(text: string): string {
  return [...text.matchAll(/[.!?]([​‌])/g)].slice(0, 8).map((m) => (m[1] === '​' ? '1' : '0')).join('');
}

export function markFor(accountId: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(accountId).digest()[0].toString(2).padStart(8, '0');
}

export const SCRAPE_WINDOW_MIN = 10;
export const SCRAPE_LIMIT = 40;
/** Too many content opens in a short window → slow down and flag. */
export function isScraping(viewsInWindow: number): boolean {
  return viewsInWindow >= SCRAPE_LIMIT;
}

export const MAX_DEVICES = 2;

// ---------------------------------------------------------------------------
// CSV roster import
// ---------------------------------------------------------------------------

export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQ) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') inQ = false;
      else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

export interface RosterRow { email: string; name: string; roll_no: string; branch: string; phone: string }

export function parseRoster(csv: string): { rows: RosterRow[]; errors: string[] } {
  const lines = csv.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { rows: [], errors: ['The file is empty.'] };
  const head = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z]/g, ''));
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const ie = col('email', 'emailid', 'mail');
  const iname = col('name', 'studentname', 'fullname');
  const iroll = col('roll', 'rollno', 'rollnumber', 'enrollment', 'enrollmentno');
  const ibr = col('branch', 'department', 'dept', 'course');
  const iph = col('phone', 'mobile', 'mobileno', 'phoneno');
  const errors: string[] = [];
  if (ie < 0 || iname < 0) return { rows: [], errors: ['The first row must have "email" and "name" columns.'] };
  const rows: RosterRow[] = [];
  const seen = new Set<string>();
  lines.slice(1).forEach((l, n) => {
    const c = parseCsvLine(l);
    const email = (c[ie] || '').toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { errors.push(`Row ${n + 2}: email "${email}" is not valid.`); return; }
    if (seen.has(email)) { errors.push(`Row ${n + 2}: ${email} appears twice.`); return; }
    seen.add(email);
    const name = (c[iname] || '').slice(0, 120);
    if (!name) { errors.push(`Row ${n + 2}: name is empty.`); return; }
    rows.push({ email, name, roll_no: iroll >= 0 ? (c[iroll] || '').slice(0, 40) : '', branch: ibr >= 0 ? (c[ibr] || '').slice(0, 60) : '', phone: iph >= 0 ? (c[iph] || '').replace(/[^0-9+]/g, '').slice(0, 15) : '' });
  });
  return { rows, errors };
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(9).toString('base64url')}`;
}

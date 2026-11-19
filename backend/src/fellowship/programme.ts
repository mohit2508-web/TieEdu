/**
 * Fellowship HQ phase 1 — pure rules for a college programme
 * (FELLOWSHIP_PORTAL_PLAN.md §4.3, §4.4; Gap doc "College onboarding playbook").
 *
 * The onboarding checklist template, its hard gates, the lab-audit verdict,
 * and roll-list parsing + diff. No I/O, so every rule that keeps a college
 * from starting half-ready is unit-tested.
 */

import { cleanHeader, detectDelimiter, parseCsv } from '../placement/glaImport';

// ---------------------------------------------------------------------------
// Stages
// ---------------------------------------------------------------------------

export const PROGRAMME_STAGES = ['setup', 'enrolment', 'testing', 'lab', 'completed', 'cancelled'] as const;
export type ProgrammeStage = (typeof PROGRAMME_STAGES)[number];
export const isProgrammeStage = (v: unknown): v is ProgrammeStage =>
  typeof v === 'string' && (PROGRAMME_STAGES as readonly string[]).includes(v);

// ---------------------------------------------------------------------------
// Checklist template
// ---------------------------------------------------------------------------

export type StepKey =
  | 'mou_signed'
  | 'lab_audit'
  | 'roll_list'
  | 'registration_shared'
  | 'staff_named'
  | 'slots_published'
  | 'load_test'
  | 'dry_run'
  | 'test_held'
  | 'mentors_assigned'
  | 'content_frozen';

export interface StepTemplate {
  key: StepKey;
  title: string;
  /** Days relative to the anchor date (negative = before). */
  offsetDays: number;
  anchor: 'test' | 'lab';
  /** System steps complete themselves from real data and cannot be ticked by hand. */
  system: boolean;
  help: string;
}

export const CHECKLIST: StepTemplate[] = [
  { key: 'mou_signed', title: 'MoU signed and uploaded', offsetDays: -42, anchor: 'test', system: false, help: 'Link to the signed PDF. Only the standard MoU; any changed clause needs programme-head approval.' },
  { key: 'lab_audit', title: 'Lab audit passed', offsetDays: -35, anchor: 'test', system: true, help: 'Completes itself when a lab audit passes.' },
  { key: 'roll_list', title: 'Roll list imported', offsetDays: -35, anchor: 'test', system: true, help: 'Completes itself when a roll list is applied.' },
  { key: 'registration_shared', title: 'Registration page shared with students', offsetDays: -30, anchor: 'test', system: false, help: 'Note where and when the link was shared (class groups, notice board, orientation).' },
  { key: 'staff_named', title: 'Campus lead, invigilators and tech support named', offsetDays: -28, anchor: 'test', system: false, help: 'One invigilator per 30 seats, one tech person per lab block.' },
  { key: 'slots_published', title: 'Test slots cover every listed student', offsetDays: -21, anchor: 'test', system: true, help: 'Completes itself when open slot capacity covers every listed student.' },
  { key: 'load_test', title: 'Load test passed at 1.5x slot size', offsetDays: -7, anchor: 'test', system: false, help: 'Attach the load-test report.' },
  { key: 'dry_run', title: 'Dry-run test with staff accounts', offsetDays: -7, anchor: 'test', system: false, help: 'Full flow on a sandbox cohort: login, test, submit, scoring, release.' },
  { key: 'test_held', title: 'Entry test held', offsetDays: 0, anchor: 'test', system: false, help: 'Note slots run, attendance and incidents.' },
  { key: 'mentors_assigned', title: 'Mentors assigned at 1 per 30 students', offsetDays: -21, anchor: 'lab', system: false, help: 'Names and pods. The lab cannot start below ratio.' },
  { key: 'content_frozen', title: 'Block 1 content frozen', offsetDays: -14, anchor: 'lab', system: false, help: 'Track leads confirm briefs for weeks 1 to 4 are approved and locked.' },
];

export const stepTemplate = (key: string): StepTemplate | undefined => CHECKLIST.find((s) => s.key === key);

/** Due date for a step, end of day IST; null when its anchor date is not set. */
export function stepDueAt(step: StepTemplate, testDate: string | null, labStart: string | null): Date | null {
  const anchor = step.anchor === 'test' ? testDate : labStart;
  if (!anchor || !/^\d{4}-\d{2}-\d{2}$/.test(anchor)) return null;
  const d = new Date(`${anchor}T23:59:00+05:30`);
  d.setUTCDate(d.getUTCDate() + step.offsetDays);
  return d;
}

// ---------------------------------------------------------------------------
// Gates
// ---------------------------------------------------------------------------

export type StepState = Partial<Record<StepKey, boolean>>;

export interface GateResult {
  ok: boolean;
  missing: string[];
}

const need = (done: StepState, keys: StepKey[]): GateResult => {
  const missing = keys.filter((k) => !done[k]).map((k) => stepTemplate(k)!.title);
  return { ok: missing.length === 0, missing };
};

/** Slots may be created only once the lab passed its audit and students are listed. */
export const canCreateSlots = (done: StepState) => need(done, ['lab_audit', 'roll_list']);

/** Stage transitions and what each requires. */
export function stageGate(from: ProgrammeStage, to: ProgrammeStage, done: StepState): GateResult {
  if (to === 'cancelled') return { ok: from !== 'completed', missing: from === 'completed' ? ['A completed programme cannot be cancelled'] : [] };
  const order: ProgrammeStage[] = ['setup', 'enrolment', 'testing', 'lab', 'completed'];
  const fi = order.indexOf(from);
  const ti = order.indexOf(to);
  if (fi < 0 || ti !== fi + 1) return { ok: false, missing: [`Stages move one step at a time (${from} → ${order[fi + 1] ?? 'none'})`] };
  if (to === 'enrolment') return need(done, ['mou_signed', 'roll_list']);
  if (to === 'testing') return need(done, ['lab_audit', 'slots_published', 'staff_named', 'load_test', 'dry_run']);
  if (to === 'lab') return need(done, ['test_held', 'mentors_assigned', 'content_frozen']);
  return { ok: true, missing: [] };
}

/** Registration is open while students can still join and book. */
export const registrationOpen = (stage: ProgrammeStage) => stage === 'enrolment' || stage === 'testing';

// ---------------------------------------------------------------------------
// Lab audit
// ---------------------------------------------------------------------------

export interface LabRoom {
  name: string;
  seats: number;
  working_machines: number;
}

export interface LabAuditInput {
  rooms: LabRoom[];
  bandwidth_mbps: number;
  power_backup: boolean;
  invigilators: number;
}

/** Minimum per concurrent seat: browser test + code runner + autosave. */
export const MBPS_PER_SEAT = 0.5;
export const MIN_BANDWIDTH_MBPS = 20;
export const SEATS_PER_INVIGILATOR = 30;

export interface LabAuditVerdict {
  pass: boolean;
  usable_seats: number;
  reasons: string[];
}

/** Usable seats = working machines (never more than seats). Every failed rule is named. */
export function evaluateLabAudit(a: LabAuditInput): LabAuditVerdict {
  const reasons: string[] = [];
  const rooms = (a.rooms || []).filter((r) => r && String(r.name || '').trim());
  if (!rooms.length) reasons.push('Add at least one lab room.');
  const names = rooms.map((r) => r.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) reasons.push('Room names must be unique.');
  let usable = 0;
  for (const r of rooms) {
    if (!Number.isInteger(r.seats) || r.seats <= 0) reasons.push(`${r.name}: seats must be a whole number above 0.`);
    if (!Number.isInteger(r.working_machines) || r.working_machines < 0) reasons.push(`${r.name}: working machines must be a whole number.`);
    if (r.working_machines > r.seats) reasons.push(`${r.name}: more working machines than seats.`);
    usable += Math.max(0, Math.min(r.seats || 0, r.working_machines || 0));
  }
  const neededMbps = Math.max(MIN_BANDWIDTH_MBPS, usable * MBPS_PER_SEAT);
  if (!(a.bandwidth_mbps >= neededMbps)) reasons.push(`Bandwidth ${a.bandwidth_mbps || 0} Mbps is below the ${neededMbps} Mbps needed for ${usable} seats.`);
  if (!a.power_backup) reasons.push('Power backup is required for test days.');
  const neededInvigilators = Math.ceil(usable / SEATS_PER_INVIGILATOR);
  if (!(a.invigilators >= neededInvigilators)) reasons.push(`${neededInvigilators} invigilators needed for ${usable} seats (1 per ${SEATS_PER_INVIGILATOR}); ${a.invigilators || 0} named.`);
  return { pass: reasons.length === 0, usable_seats: usable, reasons };
}

// ---------------------------------------------------------------------------
// Roll list
// ---------------------------------------------------------------------------

export interface RollRow {
  roll_no: string;
  name: string;
  email: string | null;
  branch: string | null;
  batch: string | null;
  placed: boolean | null;
}

export interface RollIssue {
  line: number;
  roll_no: string | null;
  problem: string;
}

const HEADERS: Record<keyof RollRow, string[]> = {
  roll_no: ['roll no', 'roll no.', 'roll', 'roll number', 'university roll no', 'enrollment no', 'enrolment no'],
  name: ['name', 'student name', 'full name'],
  email: ['email', 'college email', 'official email', 'email id'],
  branch: ['branch', 'course', 'department', 'programme', 'program'],
  batch: ['batch', 'passing year', 'year of passing', 'graduation year'],
  placed: ['placed', 'is placed', 'placement status'],
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MAX_ROLL_ROWS = 20_000;

export const normRoll = (v: string) => String(v || '').trim().toUpperCase().replace(/\s+/g, '');
const normBranch = (v: string) => String(v || '').trim().toUpperCase().replace(/\s+/g, ' ');

/**
 * Parses a pasted or uploaded CSV/TSV roll list. Header names are matched
 * loosely (GLA's masterfile headers included). Rows with problems are
 * reported, never silently dropped or "fixed".
 */
export function parseRollList(text: string, allowedBranches: string[] | null): { rows: RollRow[]; issues: RollIssue[]; columns: Record<string, boolean> } {
  const grid = parseCsv(String(text || '').replace(/^﻿/, ''), detectDelimiter(text));
  const issues: RollIssue[] = [];
  if (!grid.length) return { rows: [], issues: [{ line: 0, roll_no: null, problem: 'The file is empty.' }], columns: {} };
  const header = grid[0].map((h) => cleanHeader(h));
  const col = (k: keyof RollRow) => header.findIndex((h) => HEADERS[k].includes(h));
  const idx = { roll_no: col('roll_no'), name: col('name'), email: col('email'), branch: col('branch'), batch: col('batch'), placed: col('placed') };
  const columns = Object.fromEntries(Object.entries(idx).map(([k, i]) => [k, i >= 0]));
  if (idx.roll_no < 0 || idx.name < 0) {
    return { rows: [], issues: [{ line: 1, roll_no: null, problem: 'The first row must be headers and include "Roll No" and "Name".' }], columns };
  }
  if (grid.length - 1 > MAX_ROLL_ROWS) {
    return { rows: [], issues: [{ line: 0, roll_no: null, problem: `At most ${MAX_ROLL_ROWS.toLocaleString('en-IN')} students per file.` }], columns };
  }
  const allowed = allowedBranches && allowedBranches.length ? new Set(allowedBranches.map(normBranch)) : null;
  const seenRoll = new Map<string, number>();
  const seenEmail = new Map<string, number>();
  const rows: RollRow[] = [];
  for (let r = 1; r < grid.length; r++) {
    const c = grid[r];
    const line = r + 1;
    const cell = (i: number) => (i >= 0 ? String(c[i] ?? '').trim() : '');
    if (c.every((x) => !String(x ?? '').trim())) continue;
    const roll = normRoll(cell(idx.roll_no));
    const name = cell(idx.name).replace(/\s+/g, ' ');
    const emailRaw = cell(idx.email).toLowerCase();
    const branchRaw = cell(idx.branch);
    const placedRaw = cell(idx.placed).toUpperCase();
    let bad = false;
    if (!roll) {
      issues.push({ line, roll_no: null, problem: 'Roll number is missing.' });
      bad = true;
    }
    if (!name) {
      issues.push({ line, roll_no: roll || null, problem: 'Name is missing.' });
      bad = true;
    }
    if (emailRaw && !EMAIL_RE.test(emailRaw)) {
      issues.push({ line, roll_no: roll || null, problem: `"${emailRaw}" is not a valid email.` });
      bad = true;
    }
    if (roll && seenRoll.has(roll)) {
      issues.push({ line, roll_no: roll, problem: `Duplicate roll number (also on line ${seenRoll.get(roll)}).` });
      bad = true;
    }
    if (emailRaw && seenEmail.has(emailRaw)) {
      issues.push({ line, roll_no: roll || null, problem: `Duplicate email (also on line ${seenEmail.get(emailRaw)}).` });
      bad = true;
    }
    const branch = branchRaw ? normBranch(branchRaw) : null;
    if (allowed && (!branch || !allowed.has(branch))) {
      issues.push({ line, roll_no: roll || null, problem: branch ? `Branch "${branchRaw}" is not one of this programme's branches.` : 'Branch is missing.' });
      bad = true;
    }
    if (roll && !seenRoll.has(roll)) seenRoll.set(roll, line);
    if (emailRaw && !seenEmail.has(emailRaw)) seenEmail.set(emailRaw, line);
    if (bad) continue;
    rows.push({
      roll_no: roll,
      name,
      email: emailRaw || null,
      branch,
      batch: cell(idx.batch) || null,
      placed: placedRaw === 'Y' || placedRaw === 'YES' || placedRaw === 'PLACED' ? true : placedRaw === 'N' || placedRaw === 'NO' || placedRaw === 'NOT PLACED' ? false : null,
    });
  }
  if (!rows.length && !issues.length) issues.push({ line: 0, roll_no: null, problem: 'No student rows found under the headers.' });
  return { rows, issues, columns };
}

export interface ExistingEnrolment {
  roll_no: string;
  name: string;
  email: string | null;
  branch: string | null;
  batch: string | null;
  placed: boolean | null;
  /** A student who has registered: their email can no longer be changed by an import. */
  registered: boolean;
}

export interface RollDiff {
  create: RollRow[];
  update: Array<{ roll_no: string; changes: Record<string, { from: unknown; to: unknown }> }>;
  unchanged: number;
  /** Listed before, absent from this file. Never removed automatically. */
  missing: string[];
  /** Updates refused because they would change a registered student's email. */
  conflicts: Array<{ roll_no: string; problem: string }>;
}

const FIELDS: Array<keyof RollRow> = ['name', 'email', 'branch', 'batch', 'placed'];

export function diffRoll(existing: ExistingEnrolment[], incoming: RollRow[]): RollDiff {
  const byRoll = new Map(existing.map((e) => [e.roll_no, e]));
  const seen = new Set<string>();
  const out: RollDiff = { create: [], update: [], unchanged: 0, missing: [], conflicts: [] };
  for (const row of incoming) {
    seen.add(row.roll_no);
    const cur = byRoll.get(row.roll_no);
    if (!cur) {
      out.create.push(row);
      continue;
    }
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const f of FIELDS) {
      const to = row[f];
      const from = (cur as any)[f] ?? null;
      // A blank cell never erases what is already known.
      if (to === null || to === '') continue;
      if (from !== to) changes[f] = { from, to };
    }
    if (changes.email && cur.registered) {
      out.conflicts.push({ roll_no: row.roll_no, problem: `Registered student; email stays ${cur.email}. Change it by hand after checking with the student.` });
      delete changes.email;
    }
    if (Object.keys(changes).length) out.update.push({ roll_no: row.roll_no, changes });
    else out.unchanged++;
  }
  for (const e of existing) if (!seen.has(e.roll_no)) out.missing.push(e.roll_no);
  return out;
}

// ---------------------------------------------------------------------------
// Consent (versioned; the version is stored with every registration)
// ---------------------------------------------------------------------------

export const CONSENT_VERSION = 'fellowship-consent-v1';

export const CONSENT_TEXT = [
  'TiEEdu will use my name, roll number, branch, college email, test scores, attendance, hours and project work to run the Fellowship and to award certificates.',
  'My college will see totals for the batch (for example, how many students attended or were certified), never my individual scores or name in reports.',
  'Recruiters will not see my profile unless I separately opt in after certification, and my contact details are shared only with a recruiter whose request I accept.',
  'The Fellowship does not promise a job, placement or earnings. Outcomes depend on employers.',
  'I can withdraw from the Fellowship at any time by writing to my College Advisor.',
];

// ---------------------------------------------------------------------------
// Slots and bookings
// ---------------------------------------------------------------------------

export const TEST_MINUTES = 150;
/** Students may book, change or cancel until this many hours before the slot. */
export const BOOKING_CUTOFF_HOURS = 24;

export function bookingBlocker(slot: { starts_at: string | Date; status: string; capacity: number; booked: number }, now: Date = new Date()): string | null {
  if (slot.status !== 'open') return 'This slot is not open for booking.';
  if (new Date(slot.starts_at).getTime() - now.getTime() < BOOKING_CUTOFF_HOURS * 3_600_000) return `Booking closes ${BOOKING_CUTOFF_HOURS} hours before the slot starts.`;
  if (slot.booked >= slot.capacity) return 'This slot is full. Choose another slot.';
  return null;
}

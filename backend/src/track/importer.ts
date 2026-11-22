/**
 * Campus Track — CSV parsing and validation for roster imports and marks
 * uploads (CAMPUS_TRACK_PLAN.md §10). Pure; the route decides what to write.
 */

export function parseCsv(text: string): string[][] {
  const src = String(text || '').replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] || '';
  const sep = firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows.map((r) => r.map((c) => c.trim()));
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Indian mobile → +91XXXXXXXXXX; '' when empty; null when it is not a valid number. */
export function normalizePhone(raw: string): string | null {
  const s = String(raw || '').trim();
  if (!s) return '';
  let d = s.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (/^[6-9]\d{9}$/.test(d)) return `+91${d}`;
  // International numbers written with a leading + are kept as digits.
  if (s.startsWith('+') && d.length >= 10 && d.length <= 15) return `+${d}`;
  return null;
}

const ALIASES: Record<string, string> = {
  name: 'name', 'full name': 'name', 'student name': 'name', 'trainer name': 'name',
  email: 'email', 'email id': 'email', 'e-mail': 'email', 'mail': 'email', 'college email': 'email', 'email address': 'email',
  phone: 'phone', mobile: 'phone', 'mobile no': 'phone', 'mobile number': 'phone', 'phone number': 'phone', contact: 'phone', 'contact no': 'phone', 'student phone': 'phone', 'student mobile': 'phone',
  roll: 'roll_no', 'roll no': 'roll_no', 'roll number': 'roll_no', 'roll_no': 'roll_no', 'university roll no': 'roll_no', 'enrollment no': 'roll_no', 'enrolment no': 'roll_no',
  branch: 'branch', department: 'branch', course: 'branch',
  section: 'section', sec: 'section',
  year: 'year', 'passing year': 'year', 'batch year': 'year', 'graduation year': 'year',
  batch: 'batch', 'batch name': 'batch', batches: 'batch', group: 'batch',
  role: 'role',
  'parent1 name': 'parent1_name', 'parent name': 'parent1_name', 'father name': 'parent1_name', "father's name": 'parent1_name', 'guardian name': 'parent1_name',
  'parent1 relation': 'parent1_relation', 'parent relation': 'parent1_relation',
  'parent1 phone': 'parent1_phone', 'parent phone': 'parent1_phone', 'parent mobile': 'parent1_phone', 'father phone': 'parent1_phone', 'father mobile': 'parent1_phone', "father's mobile": 'parent1_phone', 'guardian phone': 'parent1_phone',
  'parent2 name': 'parent2_name',
  'parent2 relation': 'parent2_relation',
  'parent2 phone': 'parent2_phone',
  marks: 'marks', score: 'marks', 'marks obtained': 'marks',
  attempted: 'attempted', absent: 'absent',
};

const normHeader = (h: string) => h.toLowerCase().replace(/[_.]+/g, ' ').replace(/\s+/g, ' ').trim();

export function mapHeaders(header: string[]): { keys: (string | null)[]; implied: Record<string, string> } {
  const implied: Record<string, string> = {};
  const keys = header.map((h) => {
    const n = normHeader(h);
    const key = ALIASES[n] || ALIASES[n.replace(/ /g, '_')] || null;
    if (key === 'parent1_name' && /father/.test(n)) implied.parent1_relation = 'Father';
    if (key === 'parent1_phone' && /father/.test(n)) implied.parent1_relation = 'Father';
    if (key === 'parent1_name' && /guardian/.test(n)) implied.parent1_relation = 'Guardian';
    return key;
  });
  return { keys, implied };
}

export type RosterKind = 'students' | 'trainers' | 'heads';

export interface RosterRow {
  line: number;
  name: string;
  email: string;
  phone: string;
  roll_no: string;
  branch: string;
  section: string;
  year: string;
  batches: string[];
  role: 'student' | 'trainer' | 'head' | 'viewer';
  parent1_name: string;
  parent1_relation: string;
  parent1_phone: string;
  parent2_name: string;
  parent2_relation: string;
  parent2_phone: string;
}

export interface Issue { line: number; message: string }

export interface RosterParse {
  rows: RosterRow[];
  errors: Issue[];
  warnings: Issue[];
  columns: string[];
}

export const MAX_ROSTER_ROWS = 3000;

export function parseRoster(kind: RosterKind, csv: string): RosterParse {
  const table = parseCsv(csv);
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  if (table.length < 2) return { rows: [], errors: [{ line: 1, message: 'The file needs a header row and at least one data row.' }], warnings, columns: [] };
  const { keys, implied } = mapHeaders(table[0]);
  const columns = keys.filter(Boolean) as string[];
  if (!columns.includes('name') || !columns.includes('email')) {
    return { rows: [], errors: [{ line: 1, message: 'The header row must have "name" and "email" columns.' }], warnings, columns };
  }
  if (kind === 'students' && !columns.includes('batch')) warnings.push({ line: 1, message: 'No "batch" column: students will be imported without a batch. You can place them later.' });
  if (table.length - 1 > MAX_ROSTER_ROWS) {
    return { rows: [], errors: [{ line: 1, message: `At most ${MAX_ROSTER_ROWS} rows per file.` }], warnings, columns };
  }

  const seen = new Set<string>();
  const rows: RosterRow[] = [];
  for (let i = 1; i < table.length; i++) {
    const line = i + 1;
    const rec: Record<string, string> = { ...implied };
    keys.forEach((k, j) => {
      if (k && table[i][j] !== undefined && table[i][j] !== '') rec[k] = table[i][j];
    });
    const name = (rec.name || '').replace(/\s+/g, ' ').trim();
    const email = (rec.email || '').trim().toLowerCase();
    if (name.length < 2) { errors.push({ line, message: 'Name is missing.' }); continue; }
    if (!EMAIL_RE.test(email)) { errors.push({ line, message: `"${rec.email || ''}" is not a valid email.` }); continue; }
    if (seen.has(email)) { errors.push({ line, message: `${email} appears twice in this file.` }); continue; }
    seen.add(email);

    const phones: Record<string, string> = {};
    for (const p of ['phone', 'parent1_phone', 'parent2_phone']) {
      const n = normalizePhone(rec[p] || '');
      if (n === null) {
        warnings.push({ line, message: `${p.replace('_', ' ')} "${rec[p]}" is not a valid mobile number; left empty.` });
        phones[p] = '';
      } else phones[p] = n;
    }
    if (!phones.phone) warnings.push({ line, message: `${name} has no phone number, so the Call button will be off.` });

    let role: RosterRow['role'] = kind === 'students' ? 'student' : kind === 'trainers' ? 'trainer' : 'head';
    if (kind === 'heads' && /view|read/i.test(rec.role || '')) role = 'viewer';

    const batches = (rec.batch || '').split(/[|;]/).map((b) => b.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (kind === 'students' && batches.length > 1) { errors.push({ line, message: 'A student can be in one batch only.' }); continue; }

    rows.push({
      line,
      name: name.slice(0, 120),
      email,
      phone: phones.phone,
      roll_no: (rec.roll_no || '').slice(0, 40),
      branch: (rec.branch || '').slice(0, 60),
      section: (rec.section || '').slice(0, 20),
      year: (rec.year || '').slice(0, 10),
      batches: batches.map((b) => b.slice(0, 80)),
      role,
      parent1_name: (rec.parent1_name || '').slice(0, 120),
      parent1_relation: (rec.parent1_relation || (rec.parent1_name || rec.parent1_phone ? 'Parent' : '')).slice(0, 30),
      parent1_phone: phones.parent1_phone,
      parent2_name: (rec.parent2_name || '').slice(0, 120),
      parent2_relation: (rec.parent2_relation || (rec.parent2_name || rec.parent2_phone ? 'Parent' : '')).slice(0, 30),
      parent2_phone: phones.parent2_phone,
    });
  }
  return { rows, errors, warnings, columns };
}

export interface MarksRow { line: number; key: string; marks: number | null; attempted: boolean }

/** Marks CSV: a roll_no or email column, plus marks. Blank or "AB" marks = absent. */
export function parseMarks(csv: string, maxMarks: number): { rows: MarksRow[]; errors: Issue[]; by: 'roll_no' | 'email' | null } {
  const table = parseCsv(csv);
  const errors: Issue[] = [];
  if (table.length < 2) return { rows: [], errors: [{ line: 1, message: 'The file needs a header row and at least one data row.' }], by: null };
  const { keys } = mapHeaders(table[0]);
  const by = keys.includes('roll_no') ? 'roll_no' : keys.includes('email') ? 'email' : null;
  const mi = keys.indexOf('marks');
  if (!by || mi < 0) return { rows: [], errors: [{ line: 1, message: 'The header row needs "roll_no" (or "email") and "marks".' }], by };
  const ki = keys.indexOf(by);
  const rows: MarksRow[] = [];
  for (let i = 1; i < table.length; i++) {
    const line = i + 1;
    const key = (table[i][ki] || '').trim();
    if (!key) continue;
    const raw = (table[i][mi] || '').trim();
    if (!raw || /^(ab|absent|a|-|na)$/i.test(raw)) { rows.push({ line, key: by === 'email' ? key.toLowerCase() : key, marks: null, attempted: false }); continue; }
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > maxMarks) { errors.push({ line, message: `Marks "${raw}" must be a number from 0 to ${maxMarks}.` }); continue; }
    rows.push({ line, key: by === 'email' ? key.toLowerCase() : key, marks: n, attempted: true });
  }
  return { rows, errors, by };
}

/** RFC 4180 CSV with a BOM so Excel opens UTF-8 names correctly. */
export function toCsv(headers: string[], rows: (string | number | null | undefined | boolean)[][]): string {
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return '';
    let s = String(v);
    // Spreadsheet formula injection guard.
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + [headers, ...rows].map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------------------
// Attendance upload (programme head). Three layouts are accepted:
//  1. one day:   roll_no (or email), status            → the date picked on screen
//  2. long:      roll_no, date, status [, reason]       → one row per student per day
//  3. register:  roll_no, 21-11-2026, 22-11-2026, ...   → one column per day (P / A / L / E)
// ---------------------------------------------------------------------------

export type AttCode = 'present' | 'absent' | 'late' | 'excused';
export interface AttRow { line: number; key: string; date: string; status: AttCode; reason: string }

const STATUS_WORDS: Record<string, AttCode> = {
  p: 'present', present: 'present', '1': 'present', y: 'present', yes: 'present', pr: 'present',
  a: 'absent', absent: 'absent', '0': 'absent', n: 'absent', no: 'absent', ab: 'absent',
  l: 'late', late: 'late', lt: 'late',
  e: 'excused', excused: 'excused', leave: 'excused', lv: 'excused', od: 'excused', ml: 'excused', ex: 'excused', 'on duty': 'excused',
};

export function attStatus(raw: string): AttCode | null | '' {
  const s = String(raw || '').trim().toLowerCase().replace(/\.$/, '');
  if (!s || s === '-') return '';
  return STATUS_WORDS[s] || null;
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

/** A date as colleges write it (day first) → YYYY-MM-DD, or null. */
export function parseDay(raw: string): string | null {
  const s = String(raw || '').trim().toLowerCase();
  let y = 0; let m = 0; let d = 0;
  let r = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (r) { y = +r[1]; m = +r[2]; d = +r[3]; } else {
    r = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/);
    if (r) { d = +r[1]; m = +r[2]; y = +r[3]; } else {
      r = s.match(/^(\d{1,2})[-\s/.]?([a-z]{3,4})[a-z]*[-\s/.,]*(\d{2}|\d{4})$/);
      if (!r || !MONTHS[r[2]]) return null;
      d = +r[1]; m = MONTHS[r[2]]; y = +r[3];
    }
  }
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return dt.toISOString().slice(0, 10);
}

export const MAX_ATT_ROWS = 20000;

export function parseAttendance(csv: string, defaultDate: string | null): { rows: AttRow[]; errors: Issue[]; by: 'roll_no' | 'email' | null; layout: 'day' | 'long' | 'register' | null } {
  const table = parseCsv(csv);
  if (table.length < 2) return { rows: [], errors: [{ line: 1, message: 'The file needs a header row and at least one data row.' }], by: null, layout: null };
  const header = table[0];
  const norm = header.map((h) => h.toLowerCase().replace(/[_.]+/g, ' ').replace(/\s+/g, ' ').trim());
  const { keys } = mapHeaders(header);
  const by = keys.includes('roll_no') ? 'roll_no' : keys.includes('email') ? 'email' : null;
  if (!by) return { rows: [], errors: [{ line: 1, message: 'The header row needs a "roll_no" (or "email") column.' }], by, layout: null };
  const ki = keys.indexOf(by);
  const si = norm.findIndex((h) => ['status', 'attendance', 'present', 'p/a', 'p / a', 'mark'].includes(h));
  const di = norm.findIndex((h) => ['date', 'class date', 'session date', 'day'].includes(h));
  const ri = norm.findIndex((h) => ['reason', 'remarks', 'remark', 'note', 'notes'].includes(h));
  const dateCols = header.map((h, i) => ({ i, date: i === ki ? null : parseDay(h) })).filter((x) => x.date) as { i: number; date: string }[];
  const errors: Issue[] = [];
  const rows: AttRow[] = [];
  if (table.length - 1 > MAX_ATT_ROWS) return { rows, errors: [{ line: 1, message: `At most ${MAX_ATT_ROWS} rows per file.` }], by, layout: null };
  const keyOf = (v: string) => (by === 'email' ? v.toLowerCase() : v);

  if (si < 0 && dateCols.length) {
    for (let i = 1; i < table.length; i++) {
      const key = (table[i][ki] || '').trim();
      if (!key) continue;
      for (const col of dateCols) {
        const raw = table[i][col.i] || '';
        const st = attStatus(raw);
        if (st === '') continue;
        if (st === null) { errors.push({ line: i + 1, message: `"${raw}" on ${col.date} is not P, A, L or E.` }); continue; }
        rows.push({ line: i + 1, key: keyOf(key), date: col.date, status: st, reason: '' });
      }
    }
    return { rows, errors, by, layout: 'register' };
  }
  if (si < 0) return { rows, errors: [{ line: 1, message: 'Add a "status" column (P / A / L / E), or one column per date.' }], by, layout: null };
  if (di < 0 && !defaultDate) return { rows, errors: [{ line: 1, message: 'Choose the date for this file, or add a "date" column.' }], by, layout: null };
  for (let i = 1; i < table.length; i++) {
    const key = (table[i][ki] || '').trim();
    if (!key) continue;
    const raw = table[i][si] || '';
    const st = attStatus(raw);
    if (st === '') { errors.push({ line: i + 1, message: `No status for ${key}.` }); continue; }
    if (st === null) { errors.push({ line: i + 1, message: `"${raw}" is not P, A, L or E.` }); continue; }
    let date = defaultDate as string;
    if (di >= 0) {
      const dv = parseDay(table[i][di] || '');
      if (!dv) { errors.push({ line: i + 1, message: `"${table[i][di] || ''}" is not a date (use DD-MM-YYYY).` }); continue; }
      date = dv;
    }
    rows.push({ line: i + 1, key: keyOf(key), date, status: st, reason: ri >= 0 && st !== 'present' ? (table[i][ri] || '').slice(0, 300) : '' });
  }
  return { rows, errors, by, layout: di >= 0 ? 'long' : 'day' };
}

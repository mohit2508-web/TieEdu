import type { PlacementAuthority } from './access';
import { withCollege } from './tenant';
import { StudentsError } from './students';
import { invalidateCompanyFacts } from './companies';

/**
 * Semester academics import (plan M1.2, P1). The Data Officer pastes or
 * uploads the university result sheet; the server previews it (nothing is
 * written), then commits only after the preview is clean, or with
 * `skip_invalid` when the officer chooses to load the good rows and fix the
 * rest later. Every commit leaves one placement_audit row with counts.
 */

export interface AcademicRow {
  roll_no: string;
  term_no: number;
  sgpa: number | null;
  cgpa: number | null;
  backlogs_live: number;
  backlogs_cleared: number;
  credits: number | null;
}

export interface RowError {
  row: number;
  roll_no: string | null;
  message: string;
}

export const MAX_ACADEMIC_ROWS = 20000;

const HEADER_ALIASES: Record<keyof AcademicRow, string[]> = {
  roll_no: ['roll_no', 'roll', 'rollno', 'roll number', 'enrollment', 'enrolment', 'enrollment_no', 'university roll no', 'univ roll no'],
  term_no: ['term_no', 'term', 'sem', 'semester', 'sem_no'],
  sgpa: ['sgpa', 'spi', 'gpa'],
  cgpa: ['cgpa', 'cpi', 'cgpa_till_date'],
  backlogs_live: ['backlogs_live', 'backlogs', 'live_backlogs', 'active_backlogs', 'back', 'carry'],
  backlogs_cleared: ['backlogs_cleared', 'cleared_backlogs', 'cleared'],
  credits: ['credits', 'credit', 'earned_credits'],
};

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

/** Tab- or comma-separated text with quoted fields → array of records keyed by header. */
export function parseDelimited(text: string): Record<string, string>[] {
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const delim = (lines[0].match(/\t/g) || []).length > (lines[0].match(/,/g) || []).length ? '\t' : ',';
  const split = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') quoted = false;
        else cur += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === delim) {
        out.push(cur);
        cur = '';
      } else cur += ch;
    }
    out.push(cur);
    return out.map((c) => c.trim());
  };
  const head = split(lines[0]);
  return lines.slice(1).map((l) => {
    const cells = split(l);
    const rec: Record<string, string> = {};
    head.forEach((h, i) => (rec[h] = cells[i] ?? ''));
    return rec;
  });
}

function pickColumn(record: Record<string, unknown>, field: keyof AcademicRow): unknown {
  const keys = Object.keys(record);
  for (const alias of HEADER_ALIASES[field]) {
    const k = keys.find((key) => norm(key) === norm(alias));
    if (k !== undefined) return record[k];
  }
  return undefined;
}

const blank = (v: unknown) => v === undefined || v === null || String(v).trim() === '' || String(v).trim() === '-';

/** Validates and normalises. Pure: no database. */
export function validateAcademicRows(records: Record<string, unknown>[]): { rows: AcademicRow[]; errors: RowError[] } {
  const rows: AcademicRow[] = [];
  const errors: RowError[] = [];
  const seen = new Set<string>();
  if (records.length > MAX_ACADEMIC_ROWS) {
    return { rows, errors: [{ row: 0, roll_no: null, message: `Too many rows (${records.length}); split the file into parts of ${MAX_ACADEMIC_ROWS}.` }] };
  }
  records.forEach((rec, i) => {
    const line = i + 2; // header is line 1
    const roll = blank(pickColumn(rec, 'roll_no')) ? '' : String(pickColumn(rec, 'roll_no')).trim();
    const fail = (message: string) => errors.push({ row: line, roll_no: roll || null, message });
    if (!roll) return fail('Roll number is missing');
    if (roll.length > 40) return fail('Roll number is too long');

    const termRaw = String(pickColumn(rec, 'term_no') ?? '').replace(/^(sem(ester)?\s*)/i, '').trim();
    const term = /^\d+$/.test(termRaw) ? Number(termRaw) : NaN;
    if (!Number.isInteger(term) || term < 1 || term > 12) return fail(`Semester must be a number from 1 to 12 (got "${termRaw}")`);

    const grade = (field: 'sgpa' | 'cgpa'): number | null | 'bad' => {
      const v = pickColumn(rec, field);
      if (blank(v)) return null;
      const n = Number(String(v).trim());
      return Number.isFinite(n) && n >= 0 && n <= 10 ? Math.round(n * 100) / 100 : 'bad';
    };
    const sgpa = grade('sgpa');
    const cgpa = grade('cgpa');
    if (sgpa === 'bad') return fail('SGPA must be between 0 and 10');
    if (cgpa === 'bad') return fail('CGPA must be between 0 and 10');
    if (sgpa === null && cgpa === null) return fail('Give at least SGPA or CGPA');

    const count = (field: 'backlogs_live' | 'backlogs_cleared' | 'credits'): number | null | 'bad' => {
      const v = pickColumn(rec, field);
      if (blank(v)) return null;
      const n = Number(String(v).trim());
      return Number.isInteger(n) && n >= 0 && n <= 400 ? n : 'bad';
    };
    const live = count('backlogs_live');
    const cleared = count('backlogs_cleared');
    const credits = count('credits');
    if (live === 'bad' || cleared === 'bad') return fail('Backlogs must be whole numbers, 0 or more');
    if (credits === 'bad') return fail('Credits must be a whole number');

    const key = `${roll.toLowerCase()}#${term}`;
    if (seen.has(key)) return fail(`Semester ${term} for ${roll} appears twice in the file`);
    seen.add(key);

    rows.push({
      roll_no: roll,
      term_no: term,
      sgpa,
      cgpa,
      backlogs_live: live ?? 0,
      backlogs_cleared: cleared ?? 0,
      credits,
    });
  });
  return { rows, errors };
}

function recordsFrom(body: any): Record<string, unknown>[] {
  if (Array.isArray(body?.rows)) return body.rows.filter((r: unknown) => r && typeof r === 'object');
  if (typeof body?.text === 'string') return parseDelimited(body.text);
  throw new StudentsError(400, 'Send rows (array) or text (CSV / tab-separated with a header row)');
}

async function knownRolls(collegeId: string, rolls: string[]): Promise<Map<string, string>> {
  if (!rolls.length) return new Map();
  return withCollege(collegeId, async (q) => {
    const r = await q(`SELECT roll_no FROM placement_student WHERE college_id = $1 AND lower(roll_no) = ANY($2::text[])`, [
      collegeId,
      [...new Set(rolls.map((x) => x.toLowerCase()))],
    ]);
    return new Map(r.rows.map((x: any) => [String(x.roll_no).toLowerCase(), String(x.roll_no)]));
  });
}

export async function previewAcademics(auth: PlacementAuthority, body: any) {
  if (!auth.collegeId) throw new StudentsError(400, 'No college selected');
  const records = recordsFrom(body);
  const { rows, errors } = validateAcademicRows(records);
  const known = await knownRolls(auth.collegeId, rows.map((r) => r.roll_no));
  const unknown = [...new Set(rows.filter((r) => !known.has(r.roll_no.toLowerCase())).map((r) => r.roll_no))];
  const ready = rows.filter((r) => known.has(r.roll_no.toLowerCase()));
  return {
    total: records.length,
    ready: ready.length,
    errors,
    unknown_rolls: unknown.slice(0, 500),
    unknown_count: unknown.length,
    terms: [...new Set(ready.map((r) => r.term_no))].sort((a, b) => a - b),
    sample: ready.slice(0, 8),
  };
}

export async function commitAcademics(auth: PlacementAuthority, body: any) {
  const collegeId = auth.collegeId;
  if (!collegeId) throw new StudentsError(400, 'No college selected');
  const records = recordsFrom(body);
  const { rows, errors } = validateAcademicRows(records);
  const known = await knownRolls(collegeId, rows.map((r) => r.roll_no));
  const ready = rows.filter((r) => known.has(r.roll_no.toLowerCase()));
  const skipped = errors.length + (rows.length - ready.length);
  if (skipped > 0 && body?.skip_invalid !== true) {
    throw new StudentsError(422, `${skipped} row(s) have problems. Fix them, or commit with "skip invalid rows" to load the ${ready.length} good rows.`);
  }
  if (!ready.length) throw new StudentsError(422, 'No valid rows to load');

  return withCollege(collegeId, async (q) => {
    let inserted = 0;
    let updated = 0;
    for (const r of ready) {
      const roll = known.get(r.roll_no.toLowerCase())!;
      const res = await q(
        `INSERT INTO placement_academic_term (college_id, roll_no, term_no, sgpa, cgpa, backlogs_live, backlogs_cleared, credits, source, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'import',$9)
         ON CONFLICT (college_id, roll_no, term_no) DO UPDATE SET
           sgpa = EXCLUDED.sgpa, cgpa = EXCLUDED.cgpa, backlogs_live = EXCLUDED.backlogs_live,
           backlogs_cleared = EXCLUDED.backlogs_cleared, credits = EXCLUDED.credits,
           source = 'import', updated_by = EXCLUDED.updated_by, updated_at = NOW()
         RETURNING (xmax = 0) AS inserted`,
        [collegeId, roll, r.term_no, r.sgpa, r.cgpa, r.backlogs_live, r.backlogs_cleared, r.credits, auth.userId]
      );
      if (res.rows[0]?.inserted) inserted++;
      else updated++;
    }
    await q(
      `INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason)
       VALUES ($1, 'placement_academic_term', 'import', 'rows', $2, $3, $4)`,
      [collegeId, JSON.stringify({ inserted, updated, skipped }), auth.userId, String(body?.note || 'Semester results import').slice(0, 200)]
    );
    invalidateCompanyFacts(collegeId);
    return { inserted, updated, skipped };
  });
}

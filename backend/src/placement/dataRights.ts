import crypto from 'crypto';
import { getPool } from '../db/client';
import type { PlacementAuthority } from './access';
import { placementCan } from './permissions';
import { withCollege, type TenantQuery } from './tenant';
import { StudentsError, studentScopeOf } from './students';
import { studentIdentity } from './driveExtras';
import { decryptPii } from './pii';
import { invalidateCompanyFacts } from './companies';

/**
 * P6 data rights (DPA §3.7, §5.2; DPDP Act 2023 rights of the data principal).
 *
 * Students: download everything Placement Cloud holds about them, and ask the
 * placement cell to correct a field. The cell decides each request.
 *
 * Retention: the college sets how many years after a season a graduated
 * batch is kept. The TPO Head sees the batches past that period and
 * anonymises them on purpose (never automatically): names, contacts and
 * links are removed and roll numbers replaced with a one-way code in every
 * table, so the batch's counts (placed, offers, salaries) still serve
 * accreditation reports, but no student can be identified. Irreversible.
 */

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');
const SAFE = /^[a-z_0-9]+$/;
export const CORRECTABLE = ['name', 'gender', 'branch', 'course', 'email', 'email_personal', 'mobile', 'state', 'district', 'cgpa', 'semester_result', 'backlogs', 'class10', 'class12', 'offer', 'other'] as const;
const PHONES = new Set(['mobile', 'father_mobile']);

async function rollTables(): Promise<string[]> {
  const r = await getPool().query(
    `SELECT DISTINCT c.table_name FROM information_schema.columns c
       JOIN information_schema.columns k ON k.table_name = c.table_name AND k.table_schema = c.table_schema AND k.column_name = 'college_id'
      WHERE c.column_name = 'roll_no' AND c.table_schema = current_schema()
        AND (c.table_name LIKE 'placement\\_%' OR c.table_name LIKE 'pc\\_%')
      ORDER BY 1`
  );
  return r.rows.map((x: any) => String(x.table_name)).filter((t: string) => SAFE.test(t));
}

// ---------------------------------------------------------------------------
// Student side
// ---------------------------------------------------------------------------
async function me(userId: string) {
  const m = await studentIdentity(userId);
  if (!m) throw new StudentsError(404, 'Your account is not linked to a college roster');
  return m;
}

/** Everything about this one student, phones decrypted for them. */
export async function myPlacementData(userId: string) {
  const m = await me(userId);
  const tables = (await rollTables()).filter((t) => t !== 'placement_view_log');
  return withCollege(m.collegeId, async (q) => {
    const college = (await q(`SELECT name FROM placement_college WHERE college_id = $1`, [m.collegeId])).rows[0]?.name || '';
    const data: Record<string, any[]> = {};
    for (const t of tables) {
      const r = await q(`SELECT * FROM ${t} WHERE college_id = $1 AND roll_no = $2`, [m.collegeId, m.roll]);
      if (!r.rows.length) continue;
      data[t] = r.rows.map((row: any) => {
        const copy = { ...row };
        delete copy.college_id;
        for (const k of Object.keys(copy)) if (PHONES.has(k) && typeof copy[k] === 'string') copy[k] = decryptPii(copy[k]);
        return copy;
      });
    }
    const views = await q(
      `SELECT kind, COUNT(*)::int AS n, MAX(at) AS last_at FROM placement_view_log WHERE college_id = $1 AND roll_no = $2 GROUP BY kind`,
      [m.collegeId, m.roll]
    );
    const corrections = await q(`SELECT id, field, requested, note, status, reply, created_at, decided_at FROM pc_correction WHERE college_id = $1 AND roll_no = $2 ORDER BY created_at DESC`, [m.collegeId, m.roll]);
    return {
      generated_at: new Date().toISOString(),
      college,
      roll_no: m.roll,
      note: 'Everything TiEEdu Placement Cloud holds about you for your college. Ask your placement cell to correct anything that is wrong.',
      data,
      viewed_by_staff: views.rows,
      corrections: corrections.rows,
    };
  });
}

export async function requestCorrection(userId: string, body: any) {
  const m = await me(userId);
  const field = clean(body?.field, 40);
  if (!(CORRECTABLE as readonly string[]).includes(field)) throw new StudentsError(400, 'Pick what is wrong');
  const requested = clean(body?.requested, 300);
  if (requested.length < 1) throw new StudentsError(400, 'Say what it should be');
  const note = clean(body?.note, 500) || null;
  return withCollege(m.collegeId, async (q) => {
    const open = await q(`SELECT COUNT(*)::int AS n FROM pc_correction WHERE college_id = $1 AND roll_no = $2 AND status = 'open'`, [m.collegeId, m.roll]);
    if (open.rows[0].n >= 5) throw new StudentsError(429, 'You already have 5 requests waiting. Your placement cell will answer them first.');
    const r = await q(`INSERT INTO pc_correction (college_id, roll_no, field, requested, note) VALUES ($1,$2,$3,$4,$5) RETURNING id`, [m.collegeId, m.roll, field, requested, note]);
    return { id: r.rows[0].id };
  });
}

// ---------------------------------------------------------------------------
// College side: correction queue
// ---------------------------------------------------------------------------
export async function listCorrections(auth: PlacementAuthority, statusIn?: unknown) {
  if (!auth.collegeId) throw new StudentsError(400, 'No college selected');
  const collegeId = auth.collegeId;
  const status = statusIn === 'done' || statusIn === 'rejected' ? statusIn : 'open';
  const scope = studentScopeOf(auth);
  if (scope.kind === 'none') throw new StudentsError(403, 'Your role cannot see student requests');
  return withCollege(collegeId, async (q) => {
    const params: any[] = [collegeId, status];
    let where = 'TRUE';
    if (scope.kind === 'branches') {
      params.push(scope.branches);
      where = `lower(coalesce(s.branch,'')) = ANY($3::text[])`;
    } else if (scope.kind === 'mentees') {
      params.push(scope.mentorUserId);
      where = `x.mentor_user_id = $3`;
    }
    const r = await q(
      `SELECT c.*, s.name, s.branch FROM pc_correction c
         LEFT JOIN placement_student s ON s.college_id = c.college_id AND s.roll_no = c.roll_no
         LEFT JOIN placement_student_extra x ON x.college_id = c.college_id AND x.roll_no = c.roll_no
        WHERE c.college_id = $1 AND c.status = $2 AND ${where} ORDER BY c.created_at ${status === 'open' ? 'ASC' : 'DESC'} LIMIT 300`,
      params
    );
    const rows = r.rows;
    const counts = await q(`SELECT status, COUNT(*)::int AS n FROM pc_correction WHERE college_id = $1 GROUP BY status`, [collegeId]);
    return {
      status,
      counts: Object.fromEntries(counts.rows.map((x: any) => [x.status, x.n])),
      can_decide: placementCan(auth, 'placement.imports.write') || placementCan(auth, 'placement.settings.write'),
      requests: rows.map(({ college_id: _c, ...x }: any) => x),
    };
  });
}

export async function decideCorrection(auth: PlacementAuthority, id: string, body: any) {
  if (!auth.collegeId) throw new StudentsError(400, 'No college selected');
  const collegeId = auth.collegeId;
  const status = body?.status === 'done' ? 'done' : body?.status === 'rejected' ? 'rejected' : null;
  if (!status) throw new StudentsError(400, 'Mark it done or rejected');
  const reply = clean(body?.reply, 400) || null;
  if (status === 'rejected' && !reply) throw new StudentsError(400, 'Tell the student why');
  return withCollege(collegeId, async (q) => {
    const r = await q(
      `UPDATE pc_correction SET status = $3, reply = $4, decided_by = $5, decided_at = NOW() WHERE college_id = $1 AND id = $2 AND status = 'open' RETURNING roll_no, field`,
      [collegeId, String(id).slice(0, 80), status, reply, auth.userId]
    );
    if (!r.rows[0]) throw new StudentsError(404, 'Request not found or already answered');
    await q(`INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,'pc_correction',$2,$3,$4,$5,'Correction request answered')`, [
      collegeId,
      id,
      r.rows[0].field,
      status,
      auth.userId,
    ]);
    return { status };
  });
}

// ---------------------------------------------------------------------------
// Retention
// ---------------------------------------------------------------------------
const seasonEndYear = (s: string) => Number(s.slice(0, 4)) + 1; // '2025-26' ends in 2026

/** Students whose most recent season is `season` (they are not in any later batch). */
async function batchRolls(q: TenantQuery, collegeId: string, season: string): Promise<string[]> {
  const r = await q(
    `SELECT roll_no FROM placement_student_season ss WHERE college_id = $1 AND season_id = $2 AND roll_no NOT LIKE 'ANON-%'
       AND NOT EXISTS (SELECT 1 FROM placement_student_season l WHERE l.college_id = ss.college_id AND l.roll_no = ss.roll_no AND l.season_id > $2)`,
    [collegeId, season]
  );
  return r.rows.map((x: any) => x.roll_no);
}

export async function retentionView(auth: PlacementAuthority, now = new Date()) {
  if (!auth.collegeId) throw new StudentsError(400, 'No college selected');
  const collegeId = auth.collegeId;
  return withCollege(collegeId, async (q) => {
    const pol = await q(`SELECT retention_years FROM pc_policy WHERE college_id = $1`, [collegeId]);
    const years = pol.rows[0]?.retention_years ?? null;
    const seasons = (await q(`SELECT DISTINCT season_id FROM placement_student_season WHERE college_id = $1 ORDER BY 1`, [collegeId])).rows.map((x: any) => x.season_id as string);
    const out = [];
    for (const s of seasons) {
      const rolls = await batchRolls(q, collegeId, s);
      const anon = await q(`SELECT COUNT(*)::int AS n FROM placement_student_season WHERE college_id = $1 AND season_id = $2 AND roll_no LIKE 'ANON-%'`, [collegeId, s]);
      const due = years != null ? seasonEndYear(s) + years <= now.getFullYear() : false;
      out.push({ season: s, students: rolls.length, anonymised: anon.rows[0].n, keep_until: years != null ? seasonEndYear(s) + years : null, due });
    }
    return { retention_years: years, can_set: placementCan(auth, 'placement.settings.write'), can_anonymise: placementCan(auth, 'placement.nudges.approve'), seasons: out };
  });
}

export async function setRetention(auth: PlacementAuthority, body: any) {
  if (!auth.collegeId) throw new StudentsError(400, 'No college selected');
  const collegeId = auth.collegeId;
  const years = body?.years === null || body?.years === '' ? null : Number(body?.years);
  if (years !== null && (!Number.isInteger(years) || years < 1 || years > 30)) throw new StudentsError(400, 'Years must be 1 to 30, or empty to keep until you decide');
  return withCollege(collegeId, async (q) => {
    await q(
      `INSERT INTO pc_policy (college_id, retention_years, updated_by) VALUES ($1,$2,$3)
       ON CONFLICT (college_id) DO UPDATE SET retention_years = EXCLUDED.retention_years, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [collegeId, years, auth.userId]
    );
    await q(`INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,'pc_policy',$1,'retention_years',$2,$3,'Retention period set')`, [
      collegeId,
      String(years),
      auth.userId,
    ]);
    return { retention_years: years };
  });
}

/** Irreversible. The season must be typed again in `confirm`, and be past the retention period. */
export async function anonymiseBatch(auth: PlacementAuthority, body: any, now = new Date()) {
  if (!auth.collegeId) throw new StudentsError(400, 'No college selected');
  const collegeId = auth.collegeId;
  const season = clean(body?.season, 7);
  if (!/^\d{4}-\d{2}$/.test(season)) throw new StudentsError(400, 'Pick a season');
  if (body?.confirm !== season) throw new StudentsError(400, 'Type the season again to confirm');
  const tables = await rollTables();
  const salt = crypto.createHash('sha256').update(`${collegeId}:${season}:${crypto.randomBytes(16).toString('hex')}`).digest('hex').slice(0, 16);
  const result = await withCollege(collegeId, async (q) => {
    const pol = await q(`SELECT retention_years FROM pc_policy WHERE college_id = $1`, [collegeId]);
    const years = pol.rows[0]?.retention_years;
    if (years == null) throw new StudentsError(409, 'Set a retention period first');
    if (seasonEndYear(season) + years > now.getFullYear()) throw new StudentsError(409, `This batch is kept until ${seasonEndYear(season) + years}`);
    const rolls = await batchRolls(q, collegeId, season);
    if (!rolls.length) return { students: 0 };
    // 1. Remove identity and links.
    await q(
      `UPDATE placement_student SET name = 'Former student', email = NULL, email_personal = NULL, mobile = NULL, father_mobile = NULL, district = NULL, updated_at = NOW()
        WHERE college_id = $1 AND roll_no = ANY($2::text[])`,
      [collegeId, rolls]
    );
    for (const [t, sql] of [
      ['placement_student_link', `DELETE FROM placement_student_link WHERE college_id = $1 AND roll_no = ANY($2::text[])`],
      ['placement_view_log', `DELETE FROM placement_view_log WHERE college_id = $1 AND roll_no = ANY($2::text[])`],
      ['placement_skill_evidence', `DELETE FROM placement_skill_evidence WHERE college_id = $1 AND roll_no = ANY($2::text[])`],
      ['placement_student_extra', `UPDATE placement_student_extra SET mentor_user_id = NULL, preferences = '{}', links = '{}', projects = '[]', opt_out_reason = NULL WHERE college_id = $1 AND roll_no = ANY($2::text[])`],
      ['pc_debrief', `UPDATE pc_debrief SET share_name = false, tips = NULL WHERE college_id = $1 AND roll_no = ANY($2::text[])`],
      ['pc_correction', `DELETE FROM pc_correction WHERE college_id = $1 AND roll_no = ANY($2::text[])`],
    ] as const) {
      if (tables.includes(t)) await q(sql, [collegeId, rolls]);
    }
    // 2. Replace roll numbers with a one-way code, the same in every table.
    for (const t of tables) {
      await q(`UPDATE ${t} SET roll_no = 'ANON-' || substr(md5($3 || roll_no), 1, 12) WHERE college_id = $1 AND roll_no = ANY($2::text[])`, [collegeId, rolls, salt]);
    }
    await q(`INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,'placement_student',$2,'anonymised',$3,$4,'Retention: batch anonymised')`, [
      collegeId,
      season,
      String(rolls.length),
      auth.userId,
    ]);
    return { students: rolls.length };
  });
  invalidateCompanyFacts(collegeId);
  return result;
}

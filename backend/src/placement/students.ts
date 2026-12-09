import { placementCan } from './permissions';
import type { PlacementAuthority } from './access';
import { withCollege, type TenantQuery } from './tenant';
import { decryptPii, isPiiField, maskedPii, PII_FIELDS, type PiiField } from './pii';
import { SKILL_BY_ID } from './skills';

/**
 * Students workbench + Student 360 (TPO_PLACEMENT_CLOUD_PLAN.md M1, §7.2, §9).
 *
 * Three rules every function here keeps:
 *  1. College comes from the authority (the login grant), never the request.
 *  2. Scope narrows rows IN THE QUERY: an HoD sees only their branches, a
 *     faculty mentor only their mentees. A student outside scope is a 404,
 *     the same answer as a student who does not exist (no probing).
 *  3. Named records are logged (placement_view_log). One account opening
 *     too many profiles in an hour raises an alarm, and past a hard ceiling
 *     it is paused until the next hour.
 */

export class StudentsError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'StudentsError';
  }
}

export type StudentScope =
  | { kind: 'all' }
  | { kind: 'branches'; branches: string[] }
  | { kind: 'mentees'; mentorUserId: string }
  | { kind: 'none' };

/** Views of named records per user per hour: alarm, then pause. */
export const VIEW_ALARM_PER_HOUR = 150;
export const VIEW_PAUSE_PER_HOUR = 400;

const arr = (v: unknown): string[] =>
  (Array.isArray(v) ? v : typeof v === 'string' && v ? [v] : [])
    .map((x) => String(x).trim().toLowerCase())
    .filter(Boolean);

export function studentScopeOf(auth: PlacementAuthority): StudentScope {
  if (!placementCan(auth, 'placement.students.read')) return { kind: 'none' };
  if (auth.permissions.has('*')) return { kind: 'all' };
  const role = auth.grant?.role;
  const scopes = (auth.grant?.scopes || {}) as Record<string, unknown>;
  if (role === 'hod') {
    const branches = [...new Set([...arr(scopes.branches), ...arr(scopes.department), ...arr(scopes.branch)])];
    return branches.length ? { kind: 'branches', branches } : { kind: 'none' };
  }
  if (role === 'faculty_mentor') return { kind: 'mentees', mentorUserId: auth.userId };
  return { kind: 'all' };
}

/** SQL fragment over aliases s (placement_student) and x (placement_student_extra). */
function scopeClause(scope: StudentScope, params: any[]): string {
  if (scope.kind === 'all') return 'TRUE';
  if (scope.kind === 'branches') {
    params.push(scope.branches);
    return `lower(coalesce(s.branch,'')) = ANY($${params.length}::text[])`;
  }
  if (scope.kind === 'mentees') {
    params.push(scope.mentorUserId);
    return `x.mentor_user_id = $${params.length}`;
  }
  return 'FALSE';
}

function needCollege(auth: PlacementAuthority): string {
  if (!auth.collegeId) throw new StudentsError(400, 'No college selected');
  return auth.collegeId;
}

/** The season the portal treats as "this season": the open one that started last. */
export async function currentSeasonId(q: TenantQuery, collegeId: string): Promise<string | null> {
  const r = await q(
    `SELECT season_id FROM placement_season WHERE college_id = $1
      ORDER BY (status = 'open') DESC, start_date DESC NULLS LAST, season_id DESC LIMIT 1`,
    [collegeId]
  );
  return r.rows[0]?.season_id ?? null;
}

async function logView(
  q: TenantQuery,
  collegeId: string,
  userId: string,
  kind: 'profile' | 'reveal' | 'export' | 'list',
  rollNo: string | null,
  field: string | null = null
): Promise<void> {
  const r = await q(
    `SELECT COUNT(*)::int AS n FROM placement_view_log
      WHERE college_id = $1 AND user_id = $2 AND kind IN ('profile','reveal') AND at > NOW() - INTERVAL '1 hour'`,
    [collegeId, userId]
  );
  const n = Number(r.rows[0]?.n || 0);
  if (kind !== 'list' && n >= VIEW_PAUSE_PER_HOUR) {
    throw new StudentsError(
      429,
      'Paused: this account opened an unusual number of student records in the last hour. Your T&P Head has been alerted. Try again later.'
    );
  }
  await q(`INSERT INTO placement_view_log (college_id, user_id, roll_no, kind, field) VALUES ($1,$2,$3,$4,$5)`, [
    collegeId,
    userId,
    rollNo,
    kind,
    field,
  ]);
  if (kind !== 'list' && n + 1 === VIEW_ALARM_PER_HOUR) {
    await q(
      `INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason)
       VALUES ($1, 'security', $2, 'view_rate', $3, $2, 'Unusual volume of student profile views in one hour')`,
      [collegeId, userId, String(VIEW_ALARM_PER_HOUR)]
    );
  }
}

// ---------------------------------------------------------------------------
// Workbench list
// ---------------------------------------------------------------------------

export interface StudentListQuery {
  q?: string;
  branch?: string;
  batch?: string;
  cgpa_min?: number;
  cgpa_max?: number;
  max_backlogs?: number;
  placed?: 'yes' | 'no';
  opted_out?: 'yes' | 'no';
  /** Skill Passport filter: a taxonomy skill id and the minimum verified level (1–5). */
  skill?: string;
  min_level?: number;
  sort?: 'name' | 'roll' | 'cgpa' | 'backlogs' | 'offers' | 'skill';
  dir?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

const num = (v: unknown): number | undefined => {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

export function cleanListQuery(raw: Record<string, unknown>): StudentListQuery {
  const s = (v: unknown, max = 80) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
  const sort = s(raw.sort);
  const pick = <T extends string>(v: string | undefined, ok: readonly T[]) => (v && (ok as readonly string[]).includes(v) ? (v as T) : undefined);
  return {
    q: s(raw.q),
    branch: s(raw.branch),
    batch: s(raw.batch, 10),
    cgpa_min: num(raw.cgpa_min),
    cgpa_max: num(raw.cgpa_max),
    max_backlogs: num(raw.max_backlogs),
    placed: pick(s(raw.placed), ['yes', 'no'] as const),
    opted_out: pick(s(raw.opted_out), ['yes', 'no'] as const),
    skill: (() => {
      const id = s(raw.skill, 40);
      return id && SKILL_BY_ID.has(id) ? id : undefined;
    })(),
    min_level: (() => {
      const n = num(raw.min_level);
      return n !== undefined && n >= 1 && n <= 5 ? Math.floor(n) : undefined;
    })(),
    sort: pick(sort, ['name', 'roll', 'cgpa', 'backlogs', 'offers', 'skill'] as const) || 'name',
    dir: s(raw.dir) === 'desc' ? 'desc' : 'asc',
    limit: Math.min(100, Math.max(1, num(raw.limit) ?? 50)),
    offset: Math.max(0, Math.floor(num(raw.offset) ?? 0)),
  };
}

/** Columns of the `base` CTE the outer query orders by (never user text). */
const SORT_SQL: Record<string, string> = {
  name: 'lower(name)',
  roll: 'roll_no',
  cgpa: 'cgpa',
  backlogs: 'backlogs',
  offers: 'offers',
  skill: 'skill_level',
};

export async function listStudents(auth: PlacementAuthority, query: StudentListQuery) {
  const collegeId = needCollege(auth);
  const scope = studentScopeOf(auth);
  if (scope.kind === 'none') throw new StudentsError(403, 'You do not have access to named student records');

  return withCollege(collegeId, async (q) => {
    const season = await currentSeasonId(q, collegeId);
    const params: any[] = [collegeId, season];
    const where: string[] = ['s.college_id = $1', scopeClause(scope, params)];
    if (query.q) {
      params.push(`%${query.q.toLowerCase()}%`);
      where.push(`(lower(s.name) LIKE $${params.length} OR lower(s.roll_no) LIKE $${params.length})`);
    }
    if (query.branch) {
      params.push(query.branch.toLowerCase());
      where.push(`lower(coalesce(s.branch,'')) = $${params.length}`);
    }
    if (query.batch) {
      params.push(query.batch);
      where.push(`s.admission_year = $${params.length}`);
    }
    let skillSel = 'NULL::int AS skill_level';
    if (query.skill) {
      params.push(query.skill);
      const p = params.length;
      skillSel = `(SELECT l.level FROM placement_skill_level l WHERE l.college_id = s.college_id AND l.roll_no = s.roll_no AND l.skill_id = $${p}) AS skill_level`;
      if (query.min_level) {
        params.push(query.min_level);
        where.push(`EXISTS (SELECT 1 FROM placement_skill_level l WHERE l.college_id = s.college_id AND l.roll_no = s.roll_no AND l.skill_id = $${p} AND l.level >= $${params.length})`);
      }
    }
    const having: string[] = [];
    if (query.cgpa_min !== undefined) {
      params.push(query.cgpa_min);
      having.push(`cgpa >= $${params.length}`);
    }
    if (query.cgpa_max !== undefined) {
      params.push(query.cgpa_max);
      having.push(`cgpa <= $${params.length}`);
    }
    if (query.max_backlogs !== undefined) {
      params.push(query.max_backlogs);
      having.push(`backlogs <= $${params.length}`);
    }
    if (query.placed === 'yes') having.push('offers > 0');
    if (query.placed === 'no') having.push('offers = 0');
    if (query.opted_out === 'yes') having.push('opted_out IS NOT NULL');
    if (query.opted_out === 'no') having.push('opted_out IS NULL');

    const base = `
      WITH base AS (
        SELECT s.roll_no, s.name, s.branch, s.course, s.admission_year, s.gender,
               COALESCE(
                 (SELECT t.cgpa FROM placement_academic_term t
                   WHERE t.college_id = s.college_id AND t.roll_no = s.roll_no AND t.cgpa IS NOT NULL
                   ORDER BY t.term_no DESC LIMIT 1),
                 ss.cpi
               )::float AS cgpa,
               COALESCE(
                 (SELECT t.backlogs_live FROM placement_academic_term t
                   WHERE t.college_id = s.college_id AND t.roll_no = s.roll_no
                   ORDER BY t.term_no DESC LIMIT 1),
                 ss.backlogs, 0
               )::int AS backlogs,
               ss.year_of_study, ss.eligible,
               (SELECT COUNT(*) FROM placement_offer o
                 WHERE o.college_id = s.college_id AND o.roll_no = s.roll_no AND ($2::text IS NULL OR o.season_id = $2))::int AS offers,
               (SELECT MAX(o.ctc_lpa) FROM placement_offer o
                 WHERE o.college_id = s.college_id AND o.roll_no = s.roll_no AND ($2::text IS NULL OR o.season_id = $2))::float AS best_ctc,
               COALESCE(x.opt_out, ss.opted_out) AS opted_out,
               (SELECT COUNT(*) FROM placement_skill_level l WHERE l.college_id = s.college_id AND l.roll_no = s.roll_no AND l.level >= 3)::int AS strong_skills,
               ${skillSel}
          FROM placement_student s
          LEFT JOIN placement_student_season ss
            ON ss.college_id = s.college_id AND ss.roll_no = s.roll_no AND ss.season_id = $2
          LEFT JOIN placement_student_extra x
            ON x.college_id = s.college_id AND x.roll_no = s.roll_no
         WHERE ${where.join(' AND ')}
      )
      SELECT * FROM base ${having.length ? 'WHERE ' + having.join(' AND ') : ''}`;

    const total = await q(`SELECT COUNT(*)::int AS n FROM (${base}) c`, params);
    const order = `${SORT_SQL[query.sort || 'name']} ${query.dir === 'desc' ? 'DESC' : 'ASC'} NULLS LAST, roll_no ASC`;
    const pageParams = [...params, query.limit ?? 50, query.offset ?? 0];
    const rows = await q(
      `${base} ORDER BY ${order}
       LIMIT $${pageParams.length - 1} OFFSET $${pageParams.length}`,
      pageParams
    );

    // Facets inside the same scope, for filter chips.
    const fParams: any[] = [collegeId];
    const fScope = scopeClause(scope, fParams);
    const facets = await q(
      `SELECT coalesce(s.branch,'') AS branch, COUNT(*)::int AS n
         FROM placement_student s
         LEFT JOIN placement_student_extra x ON x.college_id = s.college_id AND x.roll_no = s.roll_no
        WHERE s.college_id = $1 AND ${fScope}
        GROUP BY 1 ORDER BY 2 DESC LIMIT 40`,
      fParams
    );

    await logView(q, collegeId, auth.userId, 'list', null);
    return {
      season_id: season,
      scope: scope.kind,
      total: Number(total.rows[0]?.n || 0),
      limit: query.limit ?? 50,
      offset: query.offset ?? 0,
      students: rows.rows,
      facets: { branches: facets.rows },
    };
  });
}

// ---------------------------------------------------------------------------
// Student 360
// ---------------------------------------------------------------------------

async function loadScopedStudent(q: TenantQuery, auth: PlacementAuthority, collegeId: string, rollNo: string) {
  const params: any[] = [collegeId, rollNo];
  const clause = scopeClause(studentScopeOf(auth), params);
  const r = await q(
    `SELECT s.*, x.mentor_user_id, x.preferences, x.links, x.projects, x.opt_out AS extra_opt_out, x.opt_out_reason
       FROM placement_student s
       LEFT JOIN placement_student_extra x ON x.college_id = s.college_id AND x.roll_no = s.roll_no
      WHERE s.college_id = $1 AND s.roll_no = $2 AND ${clause}`,
    params
  );
  if (!r.rows[0]) throw new StudentsError(404, 'Student not found');
  return r.rows[0];
}

export async function getStudent360(auth: PlacementAuthority, rollNo: string) {
  const collegeId = needCollege(auth);
  if (studentScopeOf(auth).kind === 'none') throw new StudentsError(403, 'You do not have access to named student records');
  const roll = String(rollNo || '').trim().slice(0, 40);
  if (!roll) throw new StudentsError(400, 'Roll number is required');

  return withCollege(collegeId, async (q) => {
    const s = await loadScopedStudent(q, auth, collegeId, roll);
    await logView(q, collegeId, auth.userId, 'profile', roll);

    const [skillLevels, skillEvidence] = await Promise.all([
      q(
        `SELECT skill_id, level, score, confidence, evidence, proctored, last_at, capped
           FROM placement_skill_level WHERE college_id = $1 AND roll_no = $2 ORDER BY level DESC, score DESC`,
        [collegeId, roll]
      ),
      q(
        `SELECT skill_id, test_name, part, score_pct, source, held, taken_at
           FROM placement_skill_evidence WHERE college_id = $1 AND roll_no = $2 ORDER BY taken_at DESC LIMIT 40`,
        [collegeId, roll]
      ),
    ]);
    const [seasons, terms, offers, programmes, views] = await Promise.all([
      q(
        `SELECT season_id, year_of_study, class10_pct::float, class12_pct::float, btech_pct::float, cpi::float,
                attendance_pct::float, backlogs, gap_year, eligible, eligibility_reason, drives_participated, opted_out
           FROM placement_student_season WHERE college_id = $1 AND roll_no = $2 ORDER BY season_id DESC`,
        [collegeId, roll]
      ),
      q(
        `SELECT term_no, sgpa::float, cgpa::float, backlogs_live, backlogs_cleared, credits, updated_at
           FROM placement_academic_term WHERE college_id = $1 AND roll_no = $2 ORDER BY term_no ASC`,
        [collegeId, roll]
      ),
      q(
        `SELECT o.offer_id, o.season_id, c.canonical_name AS company, o.ctc_lpa::float, o.offer_type, o.offer_date,
                o.accepted, o.source
           FROM placement_offer o JOIN placement_company c ON c.company_id = o.company_id
          WHERE o.college_id = $1 AND o.roll_no = $2 ORDER BY o.offer_date DESC NULLS LAST`,
        [collegeId, roll]
      ),
      q(
        `SELECT p.programme_id, p.name, m.joined_on, m.left_on
           FROM placement_programme_member m JOIN placement_programme p ON p.programme_id = m.programme_id
          WHERE m.college_id = $1 AND m.roll_no = $2 ORDER BY m.joined_on DESC NULLS LAST`,
        [collegeId, roll]
      ),
      q(
        `SELECT COUNT(*)::int AS n FROM placement_view_log
          WHERE college_id = $1 AND roll_no = $2 AND kind = 'profile' AND at > NOW() - INTERVAL '30 days'`,
        [collegeId, roll]
      ),
    ]);

    const latestTerm = terms.rows[terms.rows.length - 1] || null;
    const latestSeason = seasons.rows[0] || null;
    const contact: Record<string, string | null> = {};
    for (const f of PII_FIELDS) contact[f] = maskedPii(f, s[f]);

    const timeline = [
      ...offers.rows.map((o: any) => ({
        at: o.offer_date,
        kind: 'offer',
        title: `Offer from ${o.company}${o.ctc_lpa ? ` · ${o.ctc_lpa} LPA` : ''}`,
      })),
      ...terms.rows.map((t: any) => ({
        at: t.updated_at,
        kind: 'academics',
        title: `Semester ${t.term_no}: SGPA ${t.sgpa ?? '–'}, CGPA ${t.cgpa ?? '–'}${t.backlogs_live ? `, ${t.backlogs_live} live backlog(s)` : ''}`,
      })),
      ...programmes.rows.map((p: any) => ({ at: p.joined_on, kind: 'programme', title: `Joined ${p.name}` })),
    ]
      .filter((e) => e.at)
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));

    return {
      student: {
        roll_no: s.roll_no,
        name: s.name,
        gender: s.gender,
        course: s.course,
        branch: s.branch,
        program: s.program,
        cluster: s.cluster,
        admission_year: s.admission_year,
        state: s.state,
        district: s.district,
      },
      contact,
      can_reveal: placementCan(auth, 'placement.students.pii'),
      summary: {
        cgpa: latestTerm?.cgpa ?? latestSeason?.cpi ?? null,
        backlogs: latestTerm?.backlogs_live ?? latestSeason?.backlogs ?? 0,
        offers: offers.rows.length,
        best_ctc: offers.rows.reduce((m: number | null, o: any) => (o.ctc_lpa && (!m || o.ctc_lpa > m) ? o.ctc_lpa : m), null),
        eligible: latestSeason?.eligible ?? null,
        opted_out: s.extra_opt_out || latestSeason?.opted_out || null,
        profile_views_30d: Number(views.rows[0]?.n || 0),
      },
      academics: {
        class10_pct: latestSeason?.class10_pct ?? null,
        class12_pct: latestSeason?.class12_pct ?? null,
        terms: terms.rows,
      },
      seasons: seasons.rows,
      offers: offers.rows,
      programmes: programmes.rows,
      extra: {
        mentor_user_id: s.mentor_user_id || null,
        preferences: s.preferences || {},
        links: s.links || {},
        projects: s.projects || [],
        opt_out_reason: s.opt_out_reason || null,
      },
      skills: {
        levels: skillLevels.rows.map((l: any) => ({ ...l, name: SKILL_BY_ID.get(l.skill_id)?.name || l.skill_id, domain: SKILL_BY_ID.get(l.skill_id)?.domain || null })),
        evidence: skillEvidence.rows.map((e: any) => ({ ...e, skill_name: SKILL_BY_ID.get(e.skill_id)?.name || e.skill_id })),
      },
      timeline,
    };
  });
}

/** One contact field in plain text, for a user who holds students.pii. Logged. */
export async function revealContact(auth: PlacementAuthority, rollNo: string, field: unknown) {
  const collegeId = needCollege(auth);
  if (!placementCan(auth, 'placement.students.pii')) throw new StudentsError(403, 'You do not have permission to see contact details');
  if (!isPiiField(field)) throw new StudentsError(400, `Field must be one of: ${PII_FIELDS.join(', ')}`);
  const roll = String(rollNo || '').trim().slice(0, 40);
  return withCollege(collegeId, async (q) => {
    const s = await loadScopedStudent(q, auth, collegeId, roll);
    await logView(q, collegeId, auth.userId, 'reveal', roll, field);
    const value = decryptPii(s[field as PiiField]);
    if (s[field as PiiField] && value === null) {
      throw new StudentsError(503, 'This value is encrypted and the server has no key. Ask TiEEdu support.');
    }
    return { field, value };
  });
}

/** For the TPO Head: who has been opening records, and any alarms. */
export async function securityOverview(auth: PlacementAuthority) {
  const collegeId = needCollege(auth);
  return withCollege(collegeId, async (q) => {
    const viewers = await q(
      `SELECT user_id,
              COUNT(*) FILTER (WHERE kind = 'profile')::int AS profiles,
              COUNT(*) FILTER (WHERE kind = 'reveal')::int AS reveals,
              COUNT(*) FILTER (WHERE kind = 'export')::int AS exports,
              MAX(at) AS last_at
         FROM placement_view_log
        WHERE college_id = $1 AND at > NOW() - INTERVAL '7 days'
        GROUP BY user_id ORDER BY profiles DESC LIMIT 50`,
      [collegeId]
    );
    const alarms = await q(
      `SELECT record_id AS user_id, new_value, changed_at, reason FROM placement_audit
        WHERE college_id = $1 AND table_name = 'security' ORDER BY changed_at DESC LIMIT 50`,
      [collegeId]
    );
    const names = await q(
      `SELECT user_id, name, email, placement_role FROM placement_access WHERE college_id = $1`,
      [collegeId]
    );
    const who = new Map(names.rows.map((r: any) => [r.user_id, r]));
    const label = (id: string) => {
      const r: any = who.get(id);
      return r ? { name: r.name || r.email, role: r.placement_role } : { name: 'TiEEdu platform', role: 'super_admin' };
    };
    return {
      viewers: viewers.rows.map((v: any) => ({ ...v, ...label(v.user_id) })),
      alarms: alarms.rows.map((a: any) => ({ ...a, ...label(a.user_id) })),
      thresholds: { alarm_per_hour: VIEW_ALARM_PER_HOUR, pause_per_hour: VIEW_PAUSE_PER_HOUR },
    };
  });
}

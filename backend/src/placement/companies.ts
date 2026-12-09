import { placementCan } from './permissions';
import type { PlacementAuthority } from './access';
import { withCollege, type TenantQuery } from './tenant';
import { StudentsError, studentScopeOf, type StudentScope } from './students';
import { BANDS, effectiveEligibility, emptyCounts, matchStudent, requirementsOf, type Band, type Eligibility, type StudentFacts } from './match';
import type { BranchFamily, CompanyDnaSeed, ReqTuple } from '../data/companyDna2026';

/**
 * Company library + match engine for one college (TPO_PLACEMENT_CLOUD_PLAN.md
 * M3/M4, §7.3). Student facts (CGPA, backlogs, 10th/12th, gap, branch,
 * verified skill levels) are loaded once per college and cached for two
 * minutes; a skill sync or a results import clears the cache.
 *
 * Aggregates (counts per band) need dashboard.read. Named lists need
 * students.read and are cut to the reader's scope (HoD branch, mentees).
 * Students who opted out of placements (higher studies etc.) are left out.
 */

export interface DnaRow {
  id: string;
  profile_slug: string | null;
  company: string;
  programme: string;
  kind: CompanyDnaSeed['kind'];
  ctc: [number, number] | null;
  eligibility: CompanyDnaSeed['eligibility'];
  requirements: ReqTuple[];
  source_text: CompanyDnaSeed['source_text'];
  checked: string | null;
  status: string;
}

interface CampusRow {
  dna_id: string;
  visits: boolean;
  min_cgpa: number | null;
  min_pct_10: number | null;
  min_pct_12: number | null;
  max_live_backlogs: number | null;
  max_gap_years: number | null;
  branches: BranchFamily[] | null;
  notes: string | null;
  updated_at: string | null;
}

export interface FactRow extends StudentFacts {
  name: string;
  mentor_user_id: string | null;
}

const CACHE_MS = 2 * 60 * 1000;
const factsCache = new Map<string, { at: number; rows: FactRow[] }>();

/** Called after a skill sync or a results import for the college. */
export function invalidateCompanyFacts(collegeId?: string): void {
  if (collegeId) factsCache.delete(collegeId);
  else factsCache.clear();
}

const n = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);

export async function loadFacts(q: TenantQuery, collegeId: string): Promise<FactRow[]> {
  const hit = factsCache.get(collegeId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.rows;
  const r = await q(
    `WITH latest AS (
       SELECT DISTINCT ON (roll_no) roll_no, cgpa, backlogs_live
         FROM placement_academic_term WHERE college_id = $1 ORDER BY roll_no, term_no DESC
     ), season AS (
       SELECT DISTINCT ON (roll_no) roll_no, cpi, backlogs, class10_pct, class12_pct, gap_year, opted_out
         FROM placement_student_season WHERE college_id = $1 ORDER BY roll_no, season_id DESC
     ), lv AS (
       SELECT roll_no, json_object_agg(skill_id, level) AS levels
         FROM placement_skill_level WHERE college_id = $1 GROUP BY roll_no
     )
     SELECT s.roll_no, s.name, s.branch,
            COALESCE(l.cgpa, se.cpi) AS cgpa,
            COALESCE(l.backlogs_live, se.backlogs) AS backlogs,
            se.class10_pct, se.class12_pct, se.gap_year,
            COALESCE(x.opt_out, se.opted_out) AS opted_out,
            x.mentor_user_id, lv.levels
       FROM placement_student s
       LEFT JOIN latest l ON l.roll_no = s.roll_no
       LEFT JOIN season se ON se.roll_no = s.roll_no
       LEFT JOIN placement_student_extra x ON x.college_id = s.college_id AND x.roll_no = s.roll_no
       LEFT JOIN lv ON lv.roll_no = s.roll_no
      WHERE s.college_id = $1`,
    [collegeId]
  );
  const rows: FactRow[] = r.rows
    .filter((x: any) => !x.opted_out)
    .map((x: any) => ({
      roll_no: x.roll_no,
      name: x.name,
      branch: x.branch,
      cgpa: n(x.cgpa),
      backlogs: n(x.backlogs),
      gap_years: n(x.gap_year),
      pct_10: n(x.class10_pct),
      pct_12: n(x.class12_pct),
      levels: (typeof x.levels === 'string' ? JSON.parse(x.levels) : x.levels) || {},
      mentor_user_id: x.mentor_user_id,
    }));
  factsCache.set(collegeId, { at: Date.now(), rows });
  return rows;
}

const parseJson = <T>(v: unknown, fallback: T): T => {
  if (v === null || v === undefined) return fallback;
  if (typeof v === 'string') {
    try {
      return JSON.parse(v) as T;
    } catch {
      return fallback;
    }
  }
  return v as T;
};

export const dnaFrom = (r: any): DnaRow => ({
  id: r.id,
  profile_slug: r.profile_slug,
  company: r.company,
  programme: r.programme,
  kind: r.kind,
  ctc: parseJson(r.ctc, null),
  eligibility: parseJson(r.eligibility, {} as any),
  requirements: parseJson(r.requirements, []),
  source_text: parseJson(r.source_text, {} as any),
  checked: r.checked ? new Date(r.checked).toISOString().slice(0, 10) : null,
  status: r.status,
});

export const campusFrom = (r: any): CampusRow => ({
  dna_id: r.dna_id,
  visits: !!r.visits,
  min_cgpa: n(r.min_cgpa),
  min_pct_10: n(r.min_pct_10),
  min_pct_12: n(r.min_pct_12),
  max_live_backlogs: n(r.max_live_backlogs),
  max_gap_years: n(r.max_gap_years),
  branches: parseJson(r.branches, null),
  notes: r.notes,
  updated_at: r.updated_at,
});

export const overrideOf = (c: CampusRow | undefined): Partial<Eligibility> | null =>
  c
    ? {
        min_cgpa: c.min_cgpa,
        min_pct_10: c.min_pct_10,
        min_pct_12: c.min_pct_12,
        max_live_backlogs: c.max_live_backlogs,
        max_gap_years: c.max_gap_years,
        ...(c.branches ? { branches: c.branches } : {}),
      }
    : null;

function countsFor(facts: StudentFacts[], e: Eligibility, reqs: ReturnType<typeof requirementsOf>) {
  const c = emptyCounts();
  for (const f of facts) c[matchStudent(f, e, reqs).band]++;
  return c;
}

function needCollege(auth: PlacementAuthority): string {
  if (!auth.collegeId) throw new StudentsError(400, 'No college selected');
  return auth.collegeId;
}

export const inScope = (scope: StudentScope, f: FactRow, userId: string) =>
  scope.kind === 'all' ||
  (scope.kind === 'branches' && scope.branches.includes(String(f.branch || '').toLowerCase())) ||
  (scope.kind === 'mentees' && f.mentor_user_id === userId);

// ---------------------------------------------------------------------------

export async function listCompanies(auth: PlacementAuthority) {
  const collegeId = needCollege(auth);
  return withCollege(collegeId, async (q) => {
    const [dna, campus, facts] = await Promise.all([
      q(`SELECT * FROM placement_company_dna WHERE status <> 'retired' ORDER BY company, programme`),
      q(`SELECT * FROM placement_company_campus WHERE college_id = $1`, [collegeId]),
      loadFacts(q, collegeId),
    ]);
    const camp = new Map(campus.rows.map((r: any) => [r.dna_id, campusFrom(r)]));
    const companies = dna.rows.map((r: any) => {
      const d = dnaFrom(r);
      const c = camp.get(d.id);
      const e = effectiveEligibility(d.eligibility, overrideOf(c));
      const counts = countsFor(facts, e, requirementsOf(d.requirements));
      return {
        id: d.id,
        company: d.company,
        programme: d.programme,
        kind: d.kind,
        ctc: d.ctc,
        status: d.status,
        visits: c?.visits ?? false,
        campus_rules: !!c && Object.values(overrideOf(c) || {}).some((v) => v !== null && v !== undefined),
        eligibility: e,
        counts,
        eligible: facts.length - counts.not_eligible,
      };
    });
    return { students: facts.length, companies };
  });
}

export interface WhatIf {
  min_cgpa?: number | null;
  max_live_backlogs?: number | null;
}

export function cleanWhatIf(raw: Record<string, unknown>): WhatIf | null {
  const out: WhatIf = {};
  const c = n(raw.min_cgpa);
  const b = n(raw.max_backlogs);
  if (c !== null && c >= 0 && c <= 10) out.min_cgpa = Math.round(c * 100) / 100;
  if (b !== null && b >= 0 && b <= 20) out.max_live_backlogs = Math.floor(b);
  return Object.keys(out).length ? out : null;
}

export async function companyDetail(auth: PlacementAuthority, id: string, whatIf: WhatIf | null) {
  const collegeId = needCollege(auth);
  const scope = studentScopeOf(auth);
  const named = placementCan(auth, 'placement.students.read') && scope.kind !== 'none';
  return withCollege(collegeId, async (q) => {
    const [dnaR, campR, facts] = await Promise.all([
      q(`SELECT * FROM placement_company_dna WHERE id = $1`, [String(id).slice(0, 80)]),
      q(`SELECT * FROM placement_company_campus WHERE college_id = $1 AND dna_id = $2`, [collegeId, String(id).slice(0, 80)]),
      loadFacts(q, collegeId),
    ]);
    if (!dnaR.rows[0]) throw new StudentsError(404, 'Company not found');
    const d = dnaFrom(dnaR.rows[0]);
    const camp = campR.rows[0] ? campusFrom(campR.rows[0]) : undefined;
    const reqs = requirementsOf(d.requirements);
    const current = effectiveEligibility(d.eligibility, overrideOf(camp));
    const tried = whatIf ? { ...current, ...Object.fromEntries(Object.entries(whatIf).filter(([, v]) => v !== undefined)) } : current;

    const results = facts.map((f) => ({ f, m: matchStudent(f, tried, reqs) }));
    const counts = emptyCounts();
    for (const { m } of results) counts[m.band]++;
    const baseline = whatIf ? countsFor(facts, current, reqs) : counts;

    // How many eligible students meet each requirement (where the campus is short).
    const eligibleRes = results.filter(({ m }) => m.band !== 'not_eligible');
    const requirements = reqs.map((r) => {
      const meeting = eligibleRes.filter(({ m }) => !m.gaps.some((g) => g.skill === r.skill)).length;
      return { ...r, meeting, of: eligibleRes.length };
    });

    // Why students are not eligible (top reasons).
    const reasonCount = new Map<string, number>();
    const reasonOf = (why: string) =>
      /^CGPA/.test(why)
        ? 'CGPA below the cut-off'
        : /live backlog/.test(why)
          ? 'Has live backlogs'
          : /^10th/.test(why)
            ? '10th % below the cut-off'
            : /^12th/.test(why)
              ? '12th % below the cut-off'
              : /gap/.test(why)
                ? 'Gap longer than allowed'
                : /branches/.test(why)
                  ? 'Branch not taken'
                  : why;
    for (const { m } of results) for (const why of m.ineligible) {
      const key = reasonOf(why);
      reasonCount.set(key, (reasonCount.get(key) || 0) + 1);
    }

    let students: any[] | null = null;
    if (named) {
      const order: Record<Band, number> = { ready: 0, almost: 1, building: 2, not_started: 3, not_eligible: 4 };
      students = results
        .filter(({ f }) => inScope(scope, f, auth.userId))
        .sort((a, b) => order[a.m.band] - order[b.m.band] || (b.m.fit ?? -1) - (a.m.fit ?? -1) || (b.f.cgpa ?? 0) - (a.f.cgpa ?? 0))
        .slice(0, 1000)
        .map(({ f, m }) => ({
          roll_no: f.roll_no,
          name: f.name,
          branch: f.branch,
          cgpa: f.cgpa,
          backlogs: f.backlogs,
          band: m.band,
          fit: m.fit,
          met: m.met,
          total: m.total,
          ineligible: m.ineligible,
          unknown: m.unknown,
          gaps: m.gaps.slice(0, 5),
        }));
    }

    return {
      company: {
        id: d.id,
        company: d.company,
        programme: d.programme,
        kind: d.kind,
        ctc: d.ctc,
        status: d.status,
        checked: d.checked,
        source_text: d.source_text,
        published: d.eligibility,
      },
      campus: camp || null,
      eligibility: current,
      what_if: whatIf ? { eligibility: tried, counts, baseline, delta_eligible: (facts.length - counts.not_eligible) - (facts.length - baseline.not_eligible), delta_ready: counts.ready - baseline.ready } : null,
      counts: whatIf ? baseline : counts,
      tried_counts: counts,
      students_in_pool: facts.length,
      requirements,
      not_eligible_reasons: [...reasonCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([reason, count]) => ({ reason, count })),
      students,
      bands: BANDS,
    };
  });
}

const FAMILIES: BranchFamily[] = ['cs', 'circuit', 'mech', 'civil', 'other'];

/** The college's own cut-offs and "visits our campus" flag for one company. */
export async function setCampusRules(auth: PlacementAuthority, id: string, body: any) {
  const collegeId = needCollege(auth);
  const num = (v: unknown, lo: number, hi: number, int = false) => {
    if (v === null || v === undefined || v === '') return null;
    const x = Number(v);
    if (!Number.isFinite(x) || x < lo || x > hi) throw new StudentsError(400, `Value out of range (${lo}–${hi})`);
    return int ? Math.floor(x) : Math.round(x * 100) / 100;
  };
  const branches = Array.isArray(body?.branches) ? body.branches.filter((b: unknown) => FAMILIES.includes(b as BranchFamily)) : null;
  const vals = {
    visits: body?.visits === true,
    min_cgpa: num(body?.min_cgpa, 0, 10),
    min_pct_10: num(body?.min_pct_10, 0, 100),
    min_pct_12: num(body?.min_pct_12, 0, 100),
    max_live_backlogs: num(body?.max_live_backlogs, 0, 20, true),
    max_gap_years: num(body?.max_gap_years, 0, 10, true),
    branches: branches && branches.length ? branches : null,
    notes: typeof body?.notes === 'string' ? body.notes.trim().slice(0, 500) : null,
  };
  return withCollege(collegeId, async (q) => {
    const exists = await q(`SELECT 1 FROM placement_company_dna WHERE id = $1`, [String(id).slice(0, 80)]);
    if (!exists.rows[0]) throw new StudentsError(404, 'Company not found');
    await q(
      `INSERT INTO placement_company_campus (college_id, dna_id, visits, min_cgpa, min_pct_10, min_pct_12, max_live_backlogs, max_gap_years, branches, notes, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11)
       ON CONFLICT (college_id, dna_id) DO UPDATE SET visits = EXCLUDED.visits, min_cgpa = EXCLUDED.min_cgpa, min_pct_10 = EXCLUDED.min_pct_10,
         min_pct_12 = EXCLUDED.min_pct_12, max_live_backlogs = EXCLUDED.max_live_backlogs, max_gap_years = EXCLUDED.max_gap_years,
         branches = EXCLUDED.branches, notes = EXCLUDED.notes, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [collegeId, id, vals.visits, vals.min_cgpa, vals.min_pct_10, vals.min_pct_12, vals.max_live_backlogs, vals.max_gap_years, vals.branches ? JSON.stringify(vals.branches) : null, vals.notes, auth.userId]
    );
    await q(
      `INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason)
       VALUES ($1, 'placement_company_campus', $2, 'rules', $3, $4, 'Campus cut-offs updated')`,
      [collegeId, id, JSON.stringify(vals), auth.userId]
    );
    return { ok: true, campus: vals };
  });
}

/** Best companies for one student (Student 360). Runs inside the caller's transaction. */
export async function matchesForStudent(q: TenantQuery, collegeId: string, rollNo: string) {
  const facts = (await loadFacts(q, collegeId)).find((f) => f.roll_no === rollNo);
  if (!facts) return [];
  const [dna, campus] = await Promise.all([
    q(`SELECT * FROM placement_company_dna WHERE status <> 'retired'`),
    q(`SELECT * FROM placement_company_campus WHERE college_id = $1`, [collegeId]),
  ]);
  const camp = new Map(campus.rows.map((r: any) => [r.dna_id, campusFrom(r)]));
  const order: Record<Band, number> = { ready: 0, almost: 1, building: 2, not_started: 3, not_eligible: 4 };
  return dna.rows
    .map((r: any) => {
      const d = dnaFrom(r);
      const c = camp.get(d.id);
      const m = matchStudent(facts, effectiveEligibility(d.eligibility, overrideOf(c)), requirementsOf(d.requirements));
      return { id: d.id, company: d.company, programme: d.programme, kind: d.kind, visits: c?.visits ?? false, band: m.band, fit: m.fit, gaps: m.gaps.slice(0, 3), ineligible: m.ineligible };
    })
    .sort((a: any, b: any) => order[a.band as Band] - order[b.band as Band] || Number(b.visits) - Number(a.visits) || (b.fit ?? -1) - (a.fit ?? -1));
}

/** Student 360 add-on: called after getStudent360 has already enforced scope (404 outside it). */
export async function studentCompanyMatches(auth: PlacementAuthority, rollNo: string) {
  const collegeId = needCollege(auth);
  return withCollege(collegeId, (q) => matchesForStudent(q, collegeId, String(rollNo).trim().slice(0, 40)));
}

import { placementCan } from './permissions';
import type { PlacementAuthority } from './access';
import { withCollege, type TenantQuery } from './tenant';
import { StudentsError, studentScopeOf, currentSeasonId } from './students';
import { campusFrom, dnaFrom, inScope, loadFacts, overrideOf } from './companies';
import { effectiveEligibility, matchStudent, requirementsOf, type Band } from './match';
import { csvCell } from './driveExtras';

/**
 * Placement analytics (TPO_PLACEMENT_CLOUD_PLAN.md M8, P5a).
 *
 *  - accreditationReport: the placement numbers NAAC (5.2), NBA (SAR 4.6),
 *    NIRF (Graduation Outcomes) and AISHE ask for, computed from the college's
 *    own records. Aggregates only; branches under MIN_GROUP are folded into
 *    "Other branches" (same rule as the management PDF). Every table says
 *    which record it comes from; nothing is estimated.
 *  - placementRegister: the named, official list (who, where, how much, when).
 *    TPO Head / Data Officer only; every download is logged.
 *  - forecast: a RANGE for this season, from today's placements plus each
 *    unplaced student's best band, weighted by how often students in that band
 *    were actually selected in this college's own drives (the trust report).
 *    Never a promise.
 *  - risk: early warning for students not yet placed, from 3rd semester on,
 *    with the reasons.
 */

export const MIN_GROUP = 5;
const PRIORS: Record<Band, number> = { ready: 0.5, almost: 0.3, building: 0.12, not_started: 0.05, not_eligible: 0.02 };
const MIN_CALIBRATION = 10;

const median = (xs: number[]) => {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  return s.length % 2 ? s[(s.length - 1) / 2] : Math.round(((s[s.length / 2 - 1] + s[s.length / 2]) / 2) * 100) / 100;
};
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);

function needCollege(auth: PlacementAuthority): string {
  if (!auth.collegeId) throw new StudentsError(400, 'No college selected');
  return auth.collegeId;
}

interface CohortRow {
  roll_no: string;
  branch: string;
  gender: string | null;
  opt: string | null;
  offers: number;
  best: number | null;
}

async function seasonsOf(q: TenantQuery, collegeId: string): Promise<string[]> {
  const r = await q(
    `SELECT season_id FROM placement_season WHERE college_id = $1
     UNION SELECT DISTINCT season_id FROM placement_offer WHERE college_id = $1
     UNION SELECT DISTINCT season_id FROM placement_student_season WHERE college_id = $1
     ORDER BY 1 DESC`,
    [collegeId]
  );
  return r.rows.map((x: any) => x.season_id);
}

/**
 * The graduating pool of a season: students with a season row. With no rows,
 * the current season falls back to everyone on the roster (a first-year
 * college); a past season returns null ("not recorded"), never a guess.
 */
async function cohort(q: TenantQuery, collegeId: string, season: string, fallback = true): Promise<CohortRow[] | null> {
  const has = await q(`SELECT COUNT(*)::int AS n FROM placement_student_season WHERE college_id = $1 AND season_id = $2`, [collegeId, season]);
  const scoped = Number(has.rows[0]?.n || 0) > 0;
  if (!scoped && !fallback) return null;
  const r = await q(
    `SELECT s.roll_no, coalesce(s.branch,'') AS branch, s.gender,
            COALESCE(x.opt_out, ss.opted_out) AS opt,
            (SELECT COUNT(*) FROM placement_offer o WHERE o.college_id = s.college_id AND o.roll_no = s.roll_no AND o.season_id = $2)::int AS offers,
            (SELECT MAX(o.ctc_lpa) FROM placement_offer o WHERE o.college_id = s.college_id AND o.roll_no = s.roll_no AND o.season_id = $2)::float AS best
       FROM placement_student s
       ${scoped ? 'JOIN' : 'LEFT JOIN'} placement_student_season ss ON ss.college_id = s.college_id AND ss.roll_no = s.roll_no AND ss.season_id = $2
       LEFT JOIN placement_student_extra x ON x.college_id = s.college_id AND x.roll_no = s.roll_no
      WHERE s.college_id = $1`,
    [collegeId, season]
  );
  return r.rows.map((x: any) => ({ roll_no: x.roll_no, branch: x.branch || 'No branch', gender: x.gender, opt: x.opt, offers: Number(x.offers), best: x.best == null ? null : Number(x.best) }));
}

const isHigher = (o: string | null) => !!o && /higher|gate|ms|mba|study|studies/i.test(o);
const isEntre = (o: string | null) => !!o && /entrepreneur|startup|start-up|business/i.test(o);

function summarise(rows: CohortRow[]) {
  const placed = rows.filter((r) => r.offers > 0);
  const higher = rows.filter((r) => r.offers === 0 && isHigher(r.opt));
  const entre = rows.filter((r) => r.offers === 0 && isEntre(r.opt));
  const salaries = placed.map((r) => r.best).filter((x): x is number => x != null);
  return {
    students: rows.length,
    placed: placed.length,
    offers: rows.reduce((n, r) => n + r.offers, 0),
    higher_studies: higher.length,
    entrepreneurship: entre.length,
    not_interested: rows.filter((r) => r.offers === 0 && r.opt && !isHigher(r.opt) && !isEntre(r.opt)).length,
    median_ctc: median(salaries),
    average_ctc: salaries.length ? Math.round((salaries.reduce((a, b) => a + b, 0) / salaries.length) * 100) / 100 : null,
    highest_ctc: salaries.length ? Math.max(...salaries) : null,
    lowest_ctc: salaries.length ? Math.min(...salaries) : null,
    salary_known: salaries.length,
  };
}

export async function accreditationReport(auth: PlacementAuthority, seasonIn?: string) {
  const collegeId = needCollege(auth);
  return withCollege(collegeId, async (q) => {
    const seasons = await seasonsOf(q, collegeId);
    const season = seasonIn && seasons.includes(seasonIn) ? seasonIn : (await currentSeasonId(q, collegeId)) || seasons[0];
    if (!season) return { season: null, seasons, empty: true };
    const rows = (await cohort(q, collegeId, season))!;
    const s = summarise(rows);

    // Branch table, small groups folded.
    const byBranch = new Map<string, CohortRow[]>();
    for (const r of rows) byBranch.set(r.branch, [...(byBranch.get(r.branch) || []), r]);
    const branches: Array<{ branch: string } & ReturnType<typeof summarise>> = [];
    const other: CohortRow[] = [];
    for (const [b, list] of byBranch) (list.length < MIN_GROUP ? other.push(...list) : branches.push({ branch: b, ...summarise(list) }));
    if (other.length) branches.push({ branch: 'Other branches', ...summarise(other) });
    branches.sort((a, b) => b.students - a.students);

    // Gender (AISHE asks placed students by gender), folded the same way.
    const gender = (g: string | null) => (/^f/i.test(g || '') ? 'Female' : /^m/i.test(g || '') ? 'Male' : 'Not recorded');
    const genderRows = ['Female', 'Male', 'Not recorded'].map((g) => {
      const list = rows.filter((r) => gender(r.gender) === g);
      return { gender: g, students: list.length, placed: list.filter((r) => r.offers > 0).length };
    });

    const recruiters = await q(
      `SELECT c.canonical_name AS company, COUNT(*)::int AS offers, MAX(o.ctc_lpa)::float AS best
         FROM placement_offer o JOIN placement_company c ON c.company_id = o.company_id
        WHERE o.college_id = $1 AND o.season_id = $2 GROUP BY 1 ORDER BY 2 DESC`,
      [collegeId, season]
    );

    // NIRF wants three graduating years.
    const last3 = seasons.filter((x) => x <= season).slice(0, 3);
    const nirf = [];
    for (const ss of last3) {
      const c = ss === season ? rows : await cohort(q, collegeId, ss, false);
      if (!c) {
        nirf.push({ season: ss, graduating: null, placed: null, higher_studies: null, median_ctc: null, not_recorded: true });
        continue;
      }
      const sum = summarise(c);
      nirf.push({ season: ss, graduating: sum.students, placed: sum.placed, higher_studies: sum.higher_studies, median_ctc: sum.median_ctc });
    }

    const N = s.students;
    return {
      season,
      seasons,
      summary: { ...s, placement_rate: pct(s.placed, N - s.higher_studies - s.entrepreneurship - s.not_interested) },
      naac: {
        placed: s.placed,
        higher_education: s.higher_studies,
        cohort: N,
        note: 'NAAC 5.2.1 (students placed) and 5.2.2 (progression to higher education) for this season. 5.2.3 (qualifying exams such as GATE/CAT) is not recorded here; add it from the exam results.',
      },
      nba: {
        N,
        X: s.placed,
        Y: s.higher_studies,
        Z: s.entrepreneurship,
        placement_index: N ? Math.round(((s.placed + s.higher_studies + s.entrepreneurship) / N) * 1000) / 1000 : null,
        note: 'SAR criterion 4.6: placement index = (X + Y + Z) / N for the final-year batch. Check the current SAR format for your programme tier.',
      },
      nirf,
      aishe: { placed_by_gender: genderRows, offers: s.offers },
      branches,
      recruiters: recruiters.rows,
      sources: 'Offers: placement_offer for the season. Higher studies / entrepreneurship: each student’s opt-out reason. Cohort: students with a record for this season.',
    };
  });
}

/** One accreditation table as CSV (aggregates only, no approval needed). */
export async function accreditationCsv(auth: PlacementAuthority, seasonIn: string | undefined, table: string) {
  const r: any = await accreditationReport(auth, seasonIn);
  if (r.empty) throw new StudentsError(404, 'No season recorded yet');
  const lines: string[] = [`# TiEEdu Placement Cloud · ${table.toUpperCase()} · season ${r.season} · generated ${new Date().toISOString().slice(0, 10)}`];
  const row = (cells: unknown[]) => lines.push(cells.map(csvCell).join(','));
  if (table === 'branches') {
    row(['Branch', 'Students', 'Placed', 'Higher studies', 'Entrepreneurship', 'Median CTC (LPA)', 'Highest CTC (LPA)']);
    for (const b of r.branches) row([b.branch, b.students, b.placed, b.higher_studies, b.entrepreneurship, b.median_ctc ?? '', b.highest_ctc ?? '']);
  } else if (table === 'nirf') {
    row(['Season', 'Graduating students', 'Placed', 'Higher studies', 'Median salary (LPA)']);
    for (const n of r.nirf) row(n.not_recorded ? [n.season, 'Not recorded', '', '', ''] : [n.season, n.graduating, n.placed, n.higher_studies, n.median_ctc ?? '']);
  } else if (table === 'nba') {
    row(['N (final-year students)', 'X (placed)', 'Y (higher studies)', 'Z (entrepreneurs)', 'Placement index (X+Y+Z)/N']);
    row([r.nba.N, r.nba.X, r.nba.Y, r.nba.Z, r.nba.placement_index ?? '']);
  } else if (table === 'aishe') {
    row(['Gender', 'Students', 'Placed']);
    for (const g of r.aishe.placed_by_gender) row([g.gender, g.students, g.placed]);
  } else if (table === 'recruiters') {
    row(['Company', 'Offers', 'Highest CTC (LPA)']);
    for (const c of r.recruiters) row([c.company, c.offers, c.best ?? '']);
  } else throw new StudentsError(400, 'Table must be branches, nirf, nba, aishe or recruiters');
  return { filename: `${table}-${r.season}.csv`, csv: lines.join('\r\n') + '\r\n' };
}

// ---------------------------------------------------------------------------

export async function placementRegister(auth: PlacementAuthority, seasonIn: string | undefined, download: boolean) {
  const collegeId = needCollege(auth);
  if (!placementCan(auth, 'placement.students.read')) throw new StudentsError(403, 'The register lists students by name');
  return withCollege(collegeId, async (q) => {
    const season = seasonIn || (await currentSeasonId(q, collegeId));
    if (!season) return { season: null, rows: [] };
    const r = await q(
      `SELECT o.offer_id, s.roll_no, s.name, s.branch, c.canonical_name AS company, o.ctc_lpa::float AS ctc, o.offer_type, o.offer_date, o.accepted, o.source
         FROM placement_offer o
         JOIN placement_student s ON s.college_id = o.college_id AND s.roll_no = o.roll_no
         JOIN placement_company c ON c.company_id = o.company_id
        WHERE o.college_id = $1 AND o.season_id = $2
        ORDER BY o.offer_date NULLS LAST, s.roll_no`,
      [collegeId, season]
    );
    const rows = r.rows.map((x: any) => ({ ...x, offer_date: x.offer_date ? new Date(x.offer_date).toISOString().slice(0, 10) : null }));
    if (!download) return { season, rows };
    const lines = [
      `# Placement Register · season ${season} · ${rows.length} offers · downloaded ${new Date(Date.now() + 5.5 * 3600_000).toISOString().replace('T', ' ').slice(0, 16)} IST · official record, do not forward`,
      ['S. no.', 'Roll number', 'Name', 'Branch', 'Company', 'CTC (LPA)', 'Offer type', 'Offer date', 'Accepted', 'Source'].map(csvCell).join(','),
      ...rows.map((x: any, i: number) => [i + 1, x.roll_no, x.name, x.branch, x.company, x.ctc ?? 'Not recorded', x.offer_type, x.offer_date ?? '', x.accepted ?? '', x.source].map(csvCell).join(',')),
    ];
    await q(`INSERT INTO placement_view_log (college_id, user_id, roll_no, kind, field) VALUES ($1,$2,NULL,'export',$3)`, [collegeId, auth.userId, `register:${season}:${rows.length}`]);
    return { filename: `placement-register-${season}.csv`, csv: lines.join('\r\n') + '\r\n' };
  });
}

// ---------------------------------------------------------------------------
// Forecast + trust report
// ---------------------------------------------------------------------------

const BAND_ORDER: Band[] = ['ready', 'almost', 'building', 'not_started', 'not_eligible'];

async function bestBands(q: TenantQuery, collegeId: string) {
  const [facts, dna, campus] = await Promise.all([
    loadFacts(q, collegeId),
    q(`SELECT * FROM placement_company_dna WHERE status <> 'retired' AND kind <> 'contest'`),
    q(`SELECT * FROM placement_company_campus WHERE college_id = $1`, [collegeId]),
  ]);
  const camp = new Map(campus.rows.map((r: any) => [r.dna_id, campusFrom(r)]));
  const visiting = dna.rows.filter((r: any) => camp.get(r.id)?.visits);
  const pool = (visiting.length ? visiting : dna.rows.filter((r: any) => r.kind === 'mass')).map((r: any) => {
    const d = dnaFrom(r);
    return { e: effectiveEligibility(d.eligibility, overrideOf(camp.get(d.id))), reqs: requirementsOf(d.requirements) };
  });
  const best = new Map<string, Band>();
  for (const f of facts) {
    let b: Band = 'not_eligible';
    for (const c of pool) {
      const m = matchStudent(f, c.e, c.reqs).band;
      if (BAND_ORDER.indexOf(m) < BAND_ORDER.indexOf(b)) b = m;
      if (b === 'ready') break;
    }
    best.set(f.roll_no, b);
  }
  return { facts, best, basis: visiting.length ? `${visiting.length} companies that visit your campus` : 'the mass recruiters in the library (mark the companies that visit you for a sharper forecast)' };
}

export async function forecast(auth: PlacementAuthority) {
  const collegeId = needCollege(auth);
  return withCollege(collegeId, async (q) => {
    const season = await currentSeasonId(q, collegeId);
    if (!season) return { season: null };
    const rows = (await cohort(q, collegeId, season))!;
    const pool = rows.filter((r) => !r.opt);
    const placed = pool.filter((r) => r.offers > 0).length;

    // Trust report: in this college's drives, how often were registered students selected, by their band at the start?
    const cal = await q(
      `SELECT band_at_start AS band, COUNT(*)::int AS decided, COUNT(*) FILTER (WHERE outcome = 'selected')::int AS selected
         FROM pc_drive_candidate WHERE college_id = $1 AND registration = 'registered' AND outcome IN ('selected','rejected','absent')
        GROUP BY band_at_start`,
      [collegeId]
    );
    const calib = new Map(cal.rows.map((r: any) => [r.band, { decided: Number(r.decided), selected: Number(r.selected) }]));
    const rate = (b: Band) => {
      const c = calib.get(b);
      return c && c.decided >= MIN_CALIBRATION ? c.selected / c.decided : PRIORS[b];
    };
    const trust = BAND_ORDER.filter((b) => b !== 'not_eligible').map((b) => {
      const c = calib.get(b) || { decided: 0, selected: 0 };
      return { band: b, decided: c.decided, selected: c.selected, rate: c.decided ? Math.round((c.selected / c.decided) * 1000) / 10 : null, used: Math.round(rate(b) * 1000) / 10, from_history: c.decided >= MIN_CALIBRATION };
    });

    const { best, basis } = await bestBands(q, collegeId);
    let mean = 0;
    let variance = 0;
    const unplacedBands: Record<string, number> = { ready: 0, almost: 0, building: 0, not_started: 0, not_eligible: 0 };
    for (const r of pool.filter((x) => x.offers === 0)) {
      const b = best.get(r.roll_no) || 'not_started';
      unplacedBands[b]++;
      const p = rate(b);
      mean += p;
      variance += p * (1 - p);
    }
    const sd = Math.sqrt(variance);
    const lo = Math.max(placed, Math.round(placed + mean - 1.645 * sd));
    const hi = Math.min(pool.length, Math.round(placed + mean + 1.645 * sd));
    return {
      season,
      pool: pool.length,
      placed_now: placed,
      placed_now_pct: pct(placed, pool.length),
      expected: Math.round(placed + mean),
      range: { low: lo, high: hi, low_pct: pct(lo, pool.length), high_pct: pct(hi, pool.length) },
      unplaced_by_band: unplacedBands,
      basis,
      trust,
      note: 'A 90% range if this season goes like your past drives. It moves as students level up and companies visit. It is not a promise.',
    };
  });
}

// ---------------------------------------------------------------------------
// Early warning
// ---------------------------------------------------------------------------

export async function riskList(auth: PlacementAuthority) {
  const collegeId = needCollege(auth);
  const scope = studentScopeOf(auth);
  const named = placementCan(auth, 'placement.students.read') && scope.kind !== 'none';
  return withCollege(collegeId, async (q) => {
    const season = await currentSeasonId(q, collegeId);
    const { facts, best } = await bestBands(q, collegeId);
    const [offers, lastEv, trend, drives, extra] = await Promise.all([
      q(`SELECT DISTINCT roll_no FROM placement_offer WHERE college_id = $1 AND ($2::text IS NULL OR season_id = $2)`, [collegeId, season]),
      q(`SELECT roll_no, MAX(last_at) AS last FROM placement_skill_level WHERE college_id = $1 GROUP BY roll_no`, [collegeId]),
      q(
        `SELECT roll_no, array_agg(sgpa::float ORDER BY term_no DESC) AS sg, MAX(term_no) AS term
           FROM placement_academic_term WHERE college_id = $1 GROUP BY roll_no`,
        [collegeId]
      ),
      q(`SELECT roll_no, COUNT(*) FILTER (WHERE outcome = 'absent')::int AS absent, COUNT(*) FILTER (WHERE registration = 'declined')::int AS declined FROM pc_drive_candidate WHERE college_id = $1 GROUP BY roll_no`, [collegeId]),
      q(`SELECT roll_no, mentor_user_id FROM placement_student_extra WHERE college_id = $1`, [collegeId]),
    ]);
    const placed = new Set(offers.rows.map((r: any) => r.roll_no));
    const last = new Map(lastEv.rows.map((r: any) => [r.roll_no, r.last ? new Date(r.last).getTime() : null]));
    const tr = new Map(trend.rows.map((r: any) => [r.roll_no, { sg: (r.sg || []).filter((x: any) => x != null) as number[], term: Number(r.term) }]));
    const dr = new Map(drives.rows.map((r: any) => [r.roll_no, r]));
    const now = Date.now();
    const out = [];
    for (const f of facts) {
      if (placed.has(f.roll_no)) continue;
      const t = tr.get(f.roll_no);
      if (t && t.term && t.term < 2) continue; // from 3rd semester on (2 results in)
      const reasons: Array<[number, string]> = [];
      const levels = Object.keys(f.levels).length;
      if (!levels) reasons.push([30, 'No verified skill yet']);
      else {
        const l = last.get(f.roll_no);
        if (l && now - l > 120 * 86_400_000) reasons.push([15, 'No test in the last 4 months']);
      }
      if ((f.backlogs ?? 0) > 0) reasons.push([20, `${f.backlogs} live backlog${(f.backlogs ?? 0) > 1 ? 's' : ''}`]);
      if (f.cgpa != null && f.cgpa < 6) reasons.push([20, `CGPA ${f.cgpa.toFixed(2)}, below most cut-offs`]);
      if (t && t.sg.length >= 2 && t.sg[0] <= t.sg[1] - 0.7) reasons.push([10, `SGPA fell from ${t.sg[1]} to ${t.sg[0]}`]);
      const b = best.get(f.roll_no);
      if (b === 'not_eligible') reasons.push([25, 'Not eligible for any recruiter that visits']);
      else if (b === 'building') reasons.push([15, 'Not yet Almost ready for any visiting recruiter']);
      else if (b === 'not_started' && levels) reasons.push([10, 'Has not tested the skills recruiters check']);
      const d: any = dr.get(f.roll_no);
      if (d?.absent) reasons.push([10, `Missed ${d.absent} drive${d.absent > 1 ? 's' : ''} after registering`]);
      else if (d?.declined >= 2) reasons.push([5, `Said not interested to ${d.declined} drives`]);
      const score = Math.min(100, reasons.reduce((n, [p]) => n + p, 0));
      if (score < 20) continue;
      out.push({ f, score, level: score >= 50 ? 'high' : score >= 30 ? 'medium' : 'low', reasons: reasons.sort((a, c) => c[0] - a[0]).map(([, r]) => r), best_band: b || null });
    }
    out.sort((a, b) => b.score - a.score);
    const counts = { high: out.filter((x) => x.level === 'high').length, medium: out.filter((x) => x.level === 'medium').length, low: out.filter((x) => x.level === 'low').length };
    const reasonCounts = new Map<string, number>();
    for (const x of out) for (const r of x.reasons) {
      const k = r.replace(/\d+(\.\d+)?/g, '#').replace(/ from # to #/, '').replace(/# live backlogs?/, 'Live backlogs').replace(/CGPA #, /, 'CGPA ').replace(/Missed # drives?/, 'Missed drives').replace(/to # drives/, 'to several drives');
      reasonCounts.set(k, (reasonCounts.get(k) || 0) + 1);
    }
    return {
      counts,
      top_reasons: [...reasonCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([reason, n]) => ({ reason, n })),
      students: named
        ? out
            .filter((x) => inScope(scope, x.f, auth.userId))
            .slice(0, 500)
            .map((x) => ({ roll_no: x.f.roll_no, name: x.f.name, branch: x.f.branch, cgpa: x.f.cgpa, score: x.score, level: x.level, reasons: x.reasons, best_band: x.best_band }))
        : null,
    };
  });
}

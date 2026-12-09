import { placementCan } from './permissions';
import type { PlacementAuthority } from './access';
import { withCollege } from './tenant';
import { currentSeasonId, StudentsError, studentScopeOf } from './students';

/**
 * Command Center numbers (TPO_PLACEMENT_CLOUD_PLAN.md §7.1, M8) for the
 * current season, from data the college already has: student records,
 * semester results, offers. Aggregates for everyone with dashboard.read;
 * the short "needs attention" list carries names only for roles that hold
 * students.read, and only inside their scope (management never sees names).
 *
 * Counting rules (kept apart, never mixed): "placed" = distinct students with
 * at least one offer this season; offers are counted separately. Students who
 * opted out (higher studies etc.) are excluded from the placement-rate base.
 */

const CGPA_BANDS: Array<[string, number, number]> = [
  ['Below 6', 0, 6],
  ['6–7', 6, 7],
  ['7–8', 7, 8],
  ['8–9', 8, 9],
  ['9+', 9, 10.01],
];

export async function placementOverview(auth: PlacementAuthority) {
  const collegeId = auth.collegeId;
  if (!collegeId) throw new StudentsError(400, 'No college selected');
  const named = studentScopeOf(auth);

  return withCollege(collegeId, async (q) => {
    const season = await currentSeasonId(q, collegeId);
    const base = await q(
      `WITH latest AS (
         SELECT DISTINCT ON (roll_no) roll_no, cgpa::float AS cgpa, backlogs_live
           FROM placement_academic_term WHERE college_id = $1
          ORDER BY roll_no, term_no DESC
       ), off AS (
         SELECT roll_no, COUNT(*)::int AS n, MAX(ctc_lpa)::float AS best
           FROM placement_offer WHERE college_id = $1 AND ($2::text IS NULL OR season_id = $2)
          GROUP BY roll_no
       )
       SELECT s.roll_no, s.name, coalesce(s.branch, '') AS branch,
              COALESCE(l.cgpa, ss.cpi::float) AS cgpa,
              COALESCE(l.backlogs_live, ss.backlogs, 0)::int AS backlogs,
              ss.eligible, COALESCE(x.opt_out, ss.opted_out) AS opted_out,
              COALESCE(o.n, 0) AS offers, o.best
         FROM placement_student s
         LEFT JOIN latest l ON l.roll_no = s.roll_no
         LEFT JOIN placement_student_season ss ON ss.college_id = s.college_id AND ss.roll_no = s.roll_no AND ss.season_id = $2
         LEFT JOIN placement_student_extra x ON x.college_id = s.college_id AND x.roll_no = s.roll_no
         LEFT JOIN off o ON o.roll_no = s.roll_no
        WHERE s.college_id = $1`,
      [collegeId, season]
    );
    const rows = base.rows as Array<{ roll_no: string; name: string; branch: string; cgpa: number | null; backlogs: number; eligible: string | null; opted_out: string | null; offers: number; best: number | null }>;

    const offers = await q(
      `SELECT c.canonical_name AS company, o.ctc_lpa::float AS ctc, o.offer_date
         FROM placement_offer o JOIN placement_company c ON c.company_id = o.company_id
        WHERE o.college_id = $1 AND ($2::text IS NULL OR o.season_id = $2)`,
      [collegeId, season]
    );

    const inPool = rows.filter((r) => !r.opted_out);
    const placed = inPool.filter((r) => r.offers > 0);
    const eligible = inPool.filter((r) => r.eligible !== 'N' && (r.backlogs ?? 0) === 0);
    const ctcs = offers.rows.map((o: any) => o.ctc).filter((v: any) => typeof v === 'number' && v > 0).sort((a: number, b: number) => a - b);
    const median = ctcs.length ? (ctcs.length % 2 ? ctcs[(ctcs.length - 1) / 2] : (ctcs[ctcs.length / 2 - 1] + ctcs[ctcs.length / 2]) / 2) : null;

    const branches = new Map<string, { branch: string; students: number; eligible: number; placed: number }>();
    for (const r of inPool) {
      const b = branches.get(r.branch) || { branch: r.branch || 'No branch', students: 0, eligible: 0, placed: 0 };
      b.students++;
      if (r.eligible !== 'N' && (r.backlogs ?? 0) === 0) b.eligible++;
      if (r.offers > 0) b.placed++;
      branches.set(r.branch, b);
    }

    const byCompany = new Map<string, { company: string; offers: number; ctc: number[] }>();
    for (const o of offers.rows as any[]) {
      const c = byCompany.get(o.company) || { company: o.company, offers: 0, ctc: [] as number[] };
      c.offers++;
      if (o.ctc) c.ctc.push(o.ctc);
      byCompany.set(o.company, c);
    }

    const months = new Map<string, number>();
    for (const o of offers.rows as any[]) {
      if (!o.offer_date) continue;
      const k = new Date(o.offer_date).toISOString().slice(0, 7);
      months.set(k, (months.get(k) || 0) + 1);
    }

    const cgpaBands = CGPA_BANDS.map(([label, lo, hi]) => {
      const inBand = inPool.filter((r) => r.cgpa != null && r.cgpa >= lo && r.cgpa < hi);
      return { label, students: inBand.length, placed: inBand.filter((r) => r.offers > 0).length };
    });

    // Needs attention: eligible, strong academics, still unplaced. Names only for roles with student access, inside scope.
    let attention: Array<{ roll_no: string; name: string; branch: string; cgpa: number | null; reason: string }> | null = null;
    if (placementCan(auth, 'placement.students.read') && named.kind !== 'none') {
      const inScope = (r: (typeof rows)[number]) =>
        named.kind === 'all' || (named.kind === 'branches' && named.branches.includes(r.branch.toLowerCase()));
      attention = eligible
        .filter((r) => r.offers === 0 && (r.cgpa ?? 0) >= 7.5 && named.kind !== 'mentees' && inScope(r))
        .sort((a, b) => (b.cgpa ?? 0) - (a.cgpa ?? 0))
        .slice(0, 8)
        .map((r) => ({ roll_no: r.roll_no, name: r.name, branch: r.branch, cgpa: r.cgpa, reason: 'Strong CGPA, eligible, no offer yet' }));
    }

    return {
      season_id: season,
      totals: {
        students: rows.length,
        opted_out: rows.length - inPool.length,
        in_pool: inPool.length,
        eligible: eligible.length,
        placed: placed.length,
        offers: offers.rows.length,
        placement_rate: inPool.length ? Math.round((placed.length / inPool.length) * 1000) / 10 : null,
        eligible_placement_rate: eligible.length ? Math.round((eligible.filter((r) => r.offers > 0).length / eligible.length) * 1000) / 10 : null,
        median_ctc: median,
        highest_ctc: ctcs.length ? ctcs[ctcs.length - 1] : null,
        companies: byCompany.size,
        with_backlogs: inPool.filter((r) => (r.backlogs ?? 0) > 0).length,
        no_results: rows.filter((r) => r.cgpa == null).length,
      },
      branches: [...branches.values()].sort((a, b) => b.students - a.students),
      companies: [...byCompany.values()]
        .map((c) => {
          const s = c.ctc.sort((a, b) => a - b);
          return { company: c.company, offers: c.offers, median_ctc: s.length ? s[Math.floor((s.length - 1) / 2)] : null };
        })
        .sort((a, b) => b.offers - a.offers),
      offers_by_month: [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, n]) => ({ month, offers: n })),
      cgpa_bands: cgpaBands,
      attention,
    };
  });
}

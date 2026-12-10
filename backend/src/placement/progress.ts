import type { PlacementAuthority } from './access';
import { withCollege } from './tenant';
import { StudentsError } from './students';
import { dnaFrom, campusFrom, loadFacts, overrideOf } from './companies';
import { BANDS, effectiveEligibility, matchStudent, requirementsOf, type Band } from './match';
import { levelsOf, type SkillEvidence } from './skills';

/**
 * Training progress for one company (readiness mode, the college's
 * transparency view of TiEEdu's 3T training).
 *
 * Readiness is recomputed as it stood at the end of each past week, from the
 * test evidence the student had by then (same level rules, same company
 * needs, today's eligibility facts). So the TPO sees how many students moved
 * up since training began, how many tests were taken each week, and how each
 * skill the company needs has changed. Aggregates only.
 */

const DAY = 86_400_000;
const emptyCounts = (): Record<Band, number> => ({ ready: 0, almost: 0, building: 0, not_started: 0, not_eligible: 0 });

export async function companyProgress(auth: PlacementAuthority, dnaId: string, weeksIn?: unknown, nowMs: number = Date.now()) {
  if (!auth.collegeId) throw new StudentsError(400, 'No college selected');
  const collegeId = auth.collegeId;
  const weeks = Math.max(4, Math.min(26, Number(weeksIn) || 12));
  return withCollege(collegeId, async (q) => {
    const [dnaR, campR, facts, evR] = await Promise.all([
      q(`SELECT * FROM placement_company_dna WHERE id = $1`, [String(dnaId).slice(0, 80)]),
      q(`SELECT * FROM placement_company_campus WHERE college_id = $1 AND dna_id = $2`, [collegeId, String(dnaId).slice(0, 80)]),
      loadFacts(q, collegeId),
      q(
        `SELECT roll_no, skill_id, attempt_id, score_pct, source, held, taken_at FROM placement_skill_evidence
          WHERE college_id = $1 AND taken_at IS NOT NULL AND taken_at <= $2`,
        [collegeId, new Date(nowMs).toISOString()]
      ),
    ]);
    if (!dnaR.rows[0]) throw new StudentsError(404, 'Company not found');
    const d = dnaFrom(dnaR.rows[0]);
    const camp = campR.rows[0] ? campusFrom(campR.rows[0]) : undefined;
    const reqs = requirementsOf(d.requirements);
    const elig = effectiveEligibility(d.eligibility, overrideOf(camp));

    const byRoll = new Map<string, (SkillEvidence & { t: number })[]>();
    let first = Infinity;
    for (const r of evR.rows) {
      const t = new Date(r.taken_at).getTime();
      if (!Number.isFinite(t)) continue;
      first = Math.min(first, t);
      const e = {
        skill_id: r.skill_id,
        ref: '',
        attempt_id: r.attempt_id,
        test_slug: '',
        test_name: '',
        part: null,
        score_pct: Number(r.score_pct),
        source: r.source,
        held: !!r.held,
        taken_at: new Date(t).toISOString(),
        t,
      };
      const list = byRoll.get(r.roll_no) || [];
      list.push(e);
      byRoll.set(r.roll_no, list);
    }

    const company = { id: d.id, company: d.company, programme: d.programme };
    if (!Number.isFinite(first)) {
      return { company, started_at: null, weeks: [], skills: [], note: 'No test results yet. Progress appears once students start taking TiEEdu tests.' };
    }

    // Week ends, oldest first: from the week of the first test (or `weeks` back) to now.
    const ends: number[] = [];
    const startFrom = Math.max(first, nowMs - (weeks - 1) * 7 * DAY);
    for (let t = nowMs; t >= startFrom - 7 * DAY + 1; t -= 7 * DAY) ends.unshift(t);
    if (ends.length > weeks) ends.splice(0, ends.length - weeks);

    const meetingAt = new Map<number, Map<string, number>>();
    const points = ends.map((end) => {
      const counts = emptyCounts();
      const meet = new Map<string, number>();
      let tested = 0;
      let eligible = 0;
      for (const f of facts) {
        const ev = (byRoll.get(f.roll_no) || []).filter((e) => e.t <= end);
        if (ev.length) tested++;
        const levels: Record<string, number> = {};
        for (const l of levelsOf(ev, end)) levels[l.skill_id] = l.level;
        const m = matchStudent({ ...f, levels }, elig, reqs);
        counts[m.band]++;
        if (m.band === 'not_eligible') continue;
        eligible++;
        for (const r of reqs) if (!m.gaps.some((g) => g.skill === r.skill)) meet.set(r.skill, (meet.get(r.skill) || 0) + 1);
      }
      meetingAt.set(end, meet);
      const weekStart = end - 7 * DAY;
      const inWeek = evR.rows.filter((r: any) => {
        const t = new Date(r.taken_at).getTime();
        return t > weekStart && t <= end;
      });
      return {
        week_end: new Date(end).toISOString().slice(0, 10),
        counts,
        eligible,
        tested,
        tests: new Set(inWeek.map((r: any) => r.attempt_id)).size,
        active_students: new Set(inWeek.map((r: any) => r.roll_no)).size,
      };
    });

    const firstEnd = ends[0];
    const lastEnd = ends[ends.length - 1];
    const firstPoint = points[0];
    const lastPoint = points[points.length - 1];
    const skills = reqs.map((r) => ({
      skill: r.skill,
      name: r.name,
      need: r.need,
      must: r.must,
      start: meetingAt.get(firstEnd)?.get(r.skill) || 0,
      start_of: firstPoint.eligible,
      now: meetingAt.get(lastEnd)?.get(r.skill) || 0,
      now_of: lastPoint.eligible,
    }));

    return {
      company,
      started_at: new Date(first).toISOString().slice(0, 10),
      bands: BANDS,
      weeks: points,
      skills,
      note: null,
    };
  });
}

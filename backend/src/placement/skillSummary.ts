import type { PlacementAuthority } from './access';
import { withCollege } from './tenant';
import { StudentsError } from './students';
import { DOMAINS, SKILLS, taxonomy } from './skills';
import { lastSkillSync } from './skillSync';

/**
 * College-wide Skill Passport numbers (aggregates only, safe for management):
 * coverage, per-skill level distribution, and the branch × domain heatmap
 * (a student's domain level = their best skill level in that domain).
 */
export async function skillSummary(auth: PlacementAuthority) {
  const collegeId = auth.collegeId;
  if (!collegeId) throw new StudentsError(400, 'No college selected');
  return withCollege(collegeId, async (q) => {
    const [students, tested, dist, heat, sync] = await Promise.all([
      q(`SELECT COUNT(*)::int AS n FROM placement_student WHERE college_id = $1`, [collegeId]),
      q(`SELECT COUNT(DISTINCT roll_no)::int AS n FROM placement_skill_level WHERE college_id = $1`, [collegeId]),
      q(
        `SELECT skill_id, level, COUNT(*)::int AS n, SUM(CASE WHEN proctored > 0 THEN 1 ELSE 0 END)::int AS proctored
           FROM placement_skill_level WHERE college_id = $1 GROUP BY skill_id, level`,
        [collegeId]
      ),
      q(
        `SELECT coalesce(s.branch,'') AS branch, l.skill_id, l.roll_no, l.level
           FROM placement_skill_level l
           JOIN placement_student s ON s.college_id = l.college_id AND s.roll_no = l.roll_no
          WHERE l.college_id = $1`,
        [collegeId]
      ),
      lastSkillSync(q, collegeId),
    ]);

    const domainOf = new Map(SKILLS.map((s) => [s.id, s.domain]));
    const skills = SKILLS.map((s) => {
      const rows = dist.rows.filter((r: any) => r.skill_id === s.id);
      const levels = [0, 1, 2, 3, 4, 5].map((lv) => rows.filter((r: any) => r.level === lv).reduce((n: number, r: any) => n + r.n, 0));
      const testedN = levels.reduce((a, b) => a + b, 0);
      return {
        id: s.id,
        name: s.name,
        domain: s.domain,
        tested: testedN,
        good_or_better: levels[3] + levels[4] + levels[5],
        proctored: rows.reduce((n: number, r: any) => n + r.proctored, 0),
        levels,
        avg: testedN ? Math.round((levels.reduce((sum, c, lv) => sum + c * lv, 0) / testedN) * 10) / 10 : null,
      };
    });

    // best level per student per domain, then average per branch × domain
    const best = new Map<string, { branch: string; domain: string; level: number }>();
    for (const r of heat.rows as any[]) {
      const d = domainOf.get(r.skill_id);
      if (!d) continue;
      const k = `${r.roll_no}|${d}`;
      const cur = best.get(k);
      if (!cur || r.level > cur.level) best.set(k, { branch: r.branch || 'No branch', domain: d, level: r.level });
    }
    const cells = new Map<string, { sum: number; n: number }>();
    for (const v of best.values()) {
      const k = `${v.branch}|${v.domain}`;
      const c = cells.get(k) || { sum: 0, n: 0 };
      c.sum += v.level;
      c.n++;
      cells.set(k, c);
    }
    const branches = [...new Set([...best.values()].map((v) => v.branch))].sort();
    const heatmap = {
      domains: DOMAINS.map((d) => ({ id: d.id, name: d.name })),
      rows: branches.map((b) => ({
        branch: b,
        cells: DOMAINS.map((d) => {
          const c = cells.get(`${b}|${d.id}`);
          return c ? { avg: Math.round((c.sum / c.n) * 10) / 10, students: c.n } : null;
        }),
      })),
    };

    const total = Number(students.rows[0]?.n || 0);
    const testedN = Number(tested.rows[0]?.n || 0);
    return {
      students: total,
      tested: testedN,
      coverage: total ? Math.round((testedN / total) * 1000) / 10 : 0,
      last_sync: sync,
      skills,
      heatmap,
      taxonomy: taxonomy(),
    };
  });
}

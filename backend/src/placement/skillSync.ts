import { loadDb } from '../data/db';
import { getPool } from '../db/client';
import { withCollege, type TenantQuery } from './tenant';
import { evidenceFromAttempt, levelsOf, type SkillEvidence } from './skills';
import { invalidateCompanyFacts } from './companies';

/**
 * Skill Passport sync (TPO_PLACEMENT_CLOUD_PLAN.md P2). For one college:
 *  1. match each student on the roster to their TiEEdu account
 *     (placement_student_link first, then college or personal email);
 *  2. turn every scored test attempt of that account into evidence
 *     (placement/skills.ts evidenceFromAttempt);
 *  3. store evidence and derived levels, replacing the college's previous set
 *     in one transaction, so a reader never sees half a rebuild.
 *
 * Runs every PLACEMENT_SKILL_SYNC_MIN minutes (default 30, 0 = off) and on
 * demand from the Skills page.
 */

/** Colleges whose slug starts with this are sales demos with synthetic data. */
export const DEMO_SLUG_PREFIX = 'sample-';

export interface SyncResult {
  students: number;
  linked: number;
  attempts: number;
  evidence: number;
  levels: number;
  took_ms: number;
}

async function rosterLinks(q: TenantQuery, collegeId: string, users: any[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const links = await q(`SELECT roll_no, user_id FROM placement_student_link WHERE college_id = $1`, [collegeId]);
  for (const r of links.rows) out.set(String(r.roll_no), String(r.user_id));
  const byEmail = new Map<string, string>();
  for (const u of users) if (u?.email && u?.id) byEmail.set(String(u.email).toLowerCase(), String(u.id));
  const roster = await q(`SELECT roll_no, email, email_personal FROM placement_student WHERE college_id = $1`, [collegeId]);
  for (const r of roster.rows) {
    if (out.has(r.roll_no)) continue;
    const id = (r.email && byEmail.get(String(r.email).toLowerCase())) || (r.email_personal && byEmail.get(String(r.email_personal).toLowerCase()));
    if (id) out.set(String(r.roll_no), id);
  }
  return out;
}

const chunk = <T>(arr: T[], n: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
};

export async function syncCollegeSkills(collegeId: string, opts: { db?: any; now?: number } = {}): Promise<SyncResult> {
  const t0 = Date.now();
  const db = opts.db || loadDb();
  const now = opts.now ?? Date.now();
  const skillById = new Map<string, { slug: string; name: string }>();
  for (const s of db.skills || []) if (s?.id) skillById.set(s.id, { slug: String(s.slug || ''), name: String(s.name || s.slug || 'Test') });
  const attemptsByUser = new Map<string, any[]>();
  for (const a of db.attempts || []) {
    if (!a?.userId) continue;
    const list = attemptsByUser.get(a.userId) || [];
    list.push(a);
    attemptsByUser.set(a.userId, list);
  }

  return withCollege(collegeId, async (q) => {
    const students = await q(`SELECT COUNT(*)::int AS n FROM placement_student WHERE college_id = $1`, [collegeId]);
    // A sales demo college (scripts/placementDemoTenant.ts) has made-up skill
    // levels and no real accounts; a rebuild would wipe them.
    const col = await q(`SELECT slug FROM placement_college WHERE college_id = $1`, [collegeId]);
    if (String(col.rows[0]?.slug || '').startsWith(DEMO_SLUG_PREFIX)) {
      return { students: Number(students.rows[0]?.n || 0), linked: 0, attempts: 0, evidence: 0, levels: 0, took_ms: Date.now() - t0 };
    }
    const links = await rosterLinks(q, collegeId, db.users || []);
    const evRows: Array<[string, SkillEvidence]> = [];
    const lvRows: Array<[string, ReturnType<typeof levelsOf>[number]]> = [];
    let attempts = 0;
    for (const [roll, userId] of links) {
      const ev: SkillEvidence[] = [];
      for (const a of attemptsByUser.get(userId) || []) {
        const sk = skillById.get(a.skillId);
        if (!sk) continue;
        const e = evidenceFromAttempt(a, sk.slug, sk.name);
        if (e.length) attempts++;
        ev.push(...e);
      }
      for (const e of ev) evRows.push([roll, e]);
      for (const l of levelsOf(ev, now)) lvRows.push([roll, l]);
    }

    await q(`DELETE FROM placement_skill_evidence WHERE college_id = $1`, [collegeId]);
    await q(`DELETE FROM placement_skill_level WHERE college_id = $1`, [collegeId]);
    for (const part of chunk(evRows, 500)) {
      await q(
        `INSERT INTO placement_skill_evidence (college_id, roll_no, ref, skill_id, attempt_id, test_slug, test_name, part, score_pct, source, held, taken_at)
         SELECT $1, * FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::int[], $10::text[], $11::bool[], $12::timestamptz[])
         ON CONFLICT DO NOTHING`,
        [
          collegeId,
          part.map(([r]) => r),
          part.map(([, e]) => e.ref),
          part.map(([, e]) => e.skill_id),
          part.map(([, e]) => e.attempt_id),
          part.map(([, e]) => e.test_slug),
          part.map(([, e]) => e.test_name),
          part.map(([, e]) => e.part),
          part.map(([, e]) => e.score_pct),
          part.map(([, e]) => e.source),
          part.map(([, e]) => e.held),
          part.map(([, e]) => e.taken_at),
        ]
      );
    }
    for (const part of chunk(lvRows, 500)) {
      await q(
        `INSERT INTO placement_skill_level (college_id, roll_no, skill_id, level, score, confidence, evidence, proctored, last_at, capped)
         SELECT $1, * FROM unnest($2::text[], $3::text[], $4::int[], $5::int[], $6::text[], $7::int[], $8::int[], $9::timestamptz[], $10::bool[])`,
        [
          collegeId,
          part.map(([r]) => r),
          part.map(([, l]) => l.skill_id),
          part.map(([, l]) => l.level),
          part.map(([, l]) => l.score),
          part.map(([, l]) => l.confidence),
          part.map(([, l]) => l.evidence),
          part.map(([, l]) => l.proctored),
          part.map(([, l]) => l.last_at),
          part.map(([, l]) => l.capped),
        ]
      );
    }
    await q(
      `INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason)
       VALUES ($1, 'placement_skill_level', 'sync', 'rows', $2, 'system', 'Skill Passport sync')`,
      [collegeId, JSON.stringify({ linked: links.size, evidence: evRows.length, levels: lvRows.length })]
    );
    invalidateCompanyFacts(collegeId);
    return {
      students: Number(students.rows[0]?.n || 0),
      linked: links.size,
      attempts,
      evidence: evRows.length,
      levels: lvRows.length,
      took_ms: Date.now() - t0,
    };
  });
}

/** When the college last synced (from the audit row the sync writes). */
export async function lastSkillSync(q: TenantQuery, collegeId: string): Promise<{ at: string | null; linked: number | null }> {
  const r = await q(
    `SELECT changed_at, new_value FROM placement_audit
      WHERE college_id = $1 AND table_name = 'placement_skill_level' AND record_id = 'sync'
      ORDER BY changed_at DESC LIMIT 1`,
    [collegeId]
  );
  const row = r.rows[0];
  if (!row) return { at: null, linked: null };
  let linked: number | null = null;
  try {
    linked = Number(JSON.parse(row.new_value || '{}').linked ?? null);
  } catch {
    /* older row */
  }
  return { at: row.changed_at, linked };
}

let timer: ReturnType<typeof setInterval> | null = null;

/** Background sync of every active college. Never throws into the server. */
export function startSkillSync(): void {
  const minutes = Number(process.env.PLACEMENT_SKILL_SYNC_MIN ?? 30);
  if (!Number.isFinite(minutes) || minutes <= 0 || timer) return;
  const runAll = async () => {
    try {
      const cols = await getPool().query(`SELECT college_id FROM placement_college WHERE status = 'active'`);
      for (const c of cols.rows || []) {
        try {
          await syncCollegeSkills(c.college_id);
        } catch (err: any) {
          console.log(`💡 [PlacementCloud] Skill sync failed for ${c.college_id}: ${err?.message}`);
        }
      }
    } catch (err: any) {
      console.log(`💡 [PlacementCloud] Skill sync skipped: ${err?.message}`);
    }
  };
  setTimeout(() => void runAll(), 60_000).unref?.();
  timer = setInterval(() => void runAll(), minutes * 60_000);
  timer.unref?.();
}

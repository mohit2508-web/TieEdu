import { placementCan } from './permissions';
import type { PlacementAuthority } from './access';
import { withCollege, type TenantQuery } from './tenant';
import { StudentsError, studentScopeOf } from './students';
import { campusFrom, dnaFrom, inScope, loadFacts, overrideOf } from './companies';
import { effectiveEligibility, matchStudent, requirementsOf, type Band, type Eligibility } from './match';
import { cleanPolicy, DEFAULT_POLICY, policyCheck, seasonOf, type Policy, type StudentHistory } from './policy';
import { SKILL_BY_ID } from './skills';
import { PROFILES } from '../data/companyProfiles2026';
import type { ReqTuple } from '../data/companyDna2026';

/**
 * Drive Room (TPO_PLACEMENT_CLOUD_PLAN.md M5, P4a).
 *
 * A drive is created from a company in the DNA library (or a custom one). At
 * creation every student in the pool is matched once: not-eligible students
 * are left out, eligible ones become candidates with their band and fit at
 * the start (so the sprint can show who moved up), and the college's
 * placement policy marks the ones who may not sit it (already placed, no-show).
 *
 * Then the officer records registration, each round's cleared list, no-shows
 * and offers. Offers go into placement_offer, so the Command Center, Student
 * 360 and the policy for the next drive all see them at once.
 */

const ORDER: Record<Band, number> = { ready: 0, almost: 1, building: 2, not_started: 3, not_eligible: 4 };
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function needCollege(auth: PlacementAuthority): string {
  if (!auth.collegeId) throw new StudentsError(400, 'No college selected');
  return auth.collegeId;
}

/** "2315001100, 2315001101\n2315001102" → unique roll numbers. */
export function parseRolls(input: unknown): string[] {
  const list = Array.isArray(input) ? input.map(String) : String(input || '').split(/[\s,;]+/);
  return [...new Set(list.map((r) => r.trim()).filter((r) => r && r.length <= 40))].slice(0, 5000);
}

// ---------------------------------------------------------------------------
// Policy
// ---------------------------------------------------------------------------

async function policyOf(q: TenantQuery, collegeId: string): Promise<Policy> {
  const r = await q(`SELECT * FROM pc_policy WHERE college_id = $1`, [collegeId]);
  const p = r.rows[0];
  if (!p) return DEFAULT_POLICY;
  return {
    one_offer: !!p.one_offer,
    dream_upgrades: Number(p.dream_upgrades),
    dream_min_ctc: Number(p.dream_min_ctc),
    dream_factor: Number(p.dream_factor),
    no_show_block: Number(p.no_show_block),
  };
}

export async function getPolicy(auth: PlacementAuthority) {
  const collegeId = needCollege(auth);
  return withCollege(collegeId, async (q) => ({ policy: await policyOf(q, collegeId), defaults: DEFAULT_POLICY }));
}

export async function setPolicy(auth: PlacementAuthority, body: any) {
  const collegeId = needCollege(auth);
  return withCollege(collegeId, async (q) => {
    const cleaned = cleanPolicy(body, await policyOf(q, collegeId));
    if ('error' in cleaned) throw new StudentsError(400, cleaned.error);
    await q(
      `INSERT INTO pc_policy (college_id, one_offer, dream_upgrades, dream_min_ctc, dream_factor, no_show_block, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (college_id) DO UPDATE SET one_offer = EXCLUDED.one_offer, dream_upgrades = EXCLUDED.dream_upgrades,
         dream_min_ctc = EXCLUDED.dream_min_ctc, dream_factor = EXCLUDED.dream_factor, no_show_block = EXCLUDED.no_show_block,
         updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [collegeId, cleaned.one_offer, cleaned.dream_upgrades, cleaned.dream_min_ctc, cleaned.dream_factor, cleaned.no_show_block, auth.userId]
    );
    await audit(q, collegeId, 'pc_policy', collegeId, 'policy', JSON.stringify(cleaned), auth.userId, 'Placement policy updated');
    return { policy: cleaned };
  });
}

async function audit(q: TenantQuery, collegeId: string, table: string, record: string, field: string, value: string, by: string, reason: string) {
  await q(
    `INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [collegeId, table, record, field, value.slice(0, 4000), by, reason]
  );
}

/** Offers this season and the no-show rule, per student. */
async function histories(q: TenantQuery, collegeId: string, seasonId: string): Promise<Map<string, StudentHistory>> {
  const out = new Map<string, StudentHistory>();
  const get = (roll: string) => {
    let h = out.get(roll);
    if (!h) {
      h = { offers: [], drives_since_no_show: Number.POSITIVE_INFINITY };
      out.set(roll, h);
    }
    return h;
  };
  const offers = await q(`SELECT roll_no, ctc_lpa FROM placement_offer WHERE college_id = $1 AND season_id = $2`, [collegeId, seasonId]);
  for (const o of offers.rows) get(o.roll_no).offers.push(o.ctc_lpa == null ? null : Number(o.ctc_lpa));
  const absent = await q(
    `SELECT c.roll_no, MAX(d.created_at) AS last_absent
       FROM pc_drive_candidate c JOIN pc_drive d ON d.id = c.drive_id
      WHERE c.college_id = $1 AND c.outcome = 'absent' GROUP BY c.roll_no`,
    [collegeId]
  );
  for (const a of absent.rows) {
    const since = await q(`SELECT COUNT(*)::int AS n FROM pc_drive WHERE college_id = $1 AND status <> 'cancelled' AND created_at > $2`, [collegeId, a.last_absent]);
    get(a.roll_no).drives_since_no_show = Number(since.rows[0]?.n || 0);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

export async function createDrive(auth: PlacementAuthority, body: any) {
  const collegeId = needCollege(auth);
  const driveDate = String(body?.drive_date || '');
  if (!ISO_DATE.test(driveDate)) throw new StudentsError(400, 'Drive date is required (YYYY-MM-DD)');
  const registerBy = body?.register_by ? String(body.register_by) : null;
  if (registerBy && !ISO_DATE.test(registerBy)) throw new StudentsError(400, 'Register-by date must be YYYY-MM-DD');
  const sprintDays = body?.sprint_days === undefined || body?.sprint_days === '' ? 14 : Number(body.sprint_days);
  if (!Number.isInteger(sprintDays) || sprintDays < 0 || sprintDays > 60) throw new StudentsError(400, 'Sprint length must be 0–60 days');
  const ctcIn = body?.ctc_lpa === undefined || body?.ctc_lpa === '' || body?.ctc_lpa === null ? null : Number(body.ctc_lpa);
  if (ctcIn !== null && (!Number.isFinite(ctcIn) || ctcIn < 0 || ctcIn > 100)) throw new StudentsError(400, 'CTC must be 0–100 LPA');

  return withCollege(collegeId, async (q) => {
    let company = String(body?.company || '').trim().slice(0, 120);
    let role = String(body?.role || '').trim().slice(0, 120);
    let eligibility: Eligibility = { min_cgpa: null, min_pct_10: null, min_pct_12: null, max_live_backlogs: null, max_gap_years: null, branches: 'all' };
    let requirements: ReqTuple[] = [];
    let rounds: string[] = [];
    let ctc = ctcIn;
    const dnaId = body?.dna_id ? String(body.dna_id).slice(0, 80) : null;
    if (dnaId) {
      const d = await q(`SELECT * FROM placement_company_dna WHERE id = $1`, [dnaId]);
      if (!d.rows[0]) throw new StudentsError(404, 'Company not found in the library');
      const dna = dnaFrom(d.rows[0]);
      const c = await q(`SELECT * FROM placement_company_campus WHERE college_id = $1 AND dna_id = $2`, [collegeId, dnaId]);
      eligibility = effectiveEligibility(dna.eligibility, overrideOf(c.rows[0] ? campusFrom(c.rows[0]) : undefined));
      requirements = dna.requirements;
      company = company || dna.company;
      role = role || dna.programme;
      if (ctc === null && dna.ctc) ctc = dna.ctc[0];
      const profile = PROFILES.find((p) => p.slug === dna.profile_slug);
      rounds = (profile?.rounds || []).map((r) => r[0]).slice(0, 10);
    }
    if (!company || !role) throw new StudentsError(400, 'Company and role are required');
    if (Array.isArray(body?.rounds) && body.rounds.length) rounds = body.rounds.map((r: unknown) => String(r).trim().slice(0, 60)).filter(Boolean).slice(0, 10);
    if (!rounds.length) rounds = ['Online test', 'Technical interview', 'HR interview'];
    // Drive-specific cut-offs on top of the campus ones.
    for (const k of ['min_cgpa', 'max_live_backlogs'] as const) {
      if (body?.[k] !== undefined && body?.[k] !== '' && body?.[k] !== null) {
        const v = Number(body[k]);
        if (!Number.isFinite(v) || v < 0 || (k === 'min_cgpa' && v > 10)) throw new StudentsError(400, `${k} out of range`);
        eligibility = { ...eligibility, [k]: v };
      }
    }

    const season = seasonOf(driveDate);
    // Read history BEFORE this drive exists, so it never counts itself in the no-show rule.
    const [facts, policy, hist] = await Promise.all([loadFacts(q, collegeId), policyOf(q, collegeId), histories(q, collegeId, season)]);
    const ins = await q(
      `INSERT INTO pc_drive (college_id, season_id, dna_id, company, role, ctc_lpa, drive_date, register_by, rounds, eligibility, requirements, sprint_days, notes, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11::jsonb,$12,$13,$14) RETURNING id`,
      [collegeId, season, dnaId, company, role, ctc, driveDate, registerBy, JSON.stringify(rounds), JSON.stringify(eligibility), JSON.stringify(requirements), sprintDays, String(body?.notes || '').slice(0, 500) || null, auth.userId]
    );
    const id = ins.rows[0].id as string;

    const reqs = requirementsOf(requirements);
    let eligible = 0;
    let blocked = 0;
    const rows: any[][] = [];
    for (const f of facts) {
      const m = matchStudent(f, eligibility, reqs);
      if (m.band === 'not_eligible') continue;
      const pol = policyCheck(policy, hist.get(f.roll_no) || { offers: [], drives_since_no_show: Number.POSITIVE_INFINITY }, ctc);
      eligible++;
      if (!pol.allowed) blocked++;
      rows.push([f.roll_no, m.band, m.fit, pol.allowed ? null : pol.reason]);
    }
    for (let i = 0; i < rows.length; i += 500) {
      const part = rows.slice(i, i + 500);
      await q(
        `INSERT INTO pc_drive_candidate (college_id, drive_id, roll_no, band_at_start, fit_at_start, blocked_reason)
         SELECT $1, $2, * FROM unnest($3::text[], $4::text[], $5::int[], $6::text[])`,
        [collegeId, id, part.map((r) => r[0]), part.map((r) => r[1]), part.map((r) => r[2]), part.map((r) => r[3])]
      );
    }
    await audit(q, collegeId, 'pc_drive', id, 'created', JSON.stringify({ company, role, driveDate, eligible, blocked }), auth.userId, 'Drive created');
    return { id, eligible, blocked, season_id: season };
  });
}

// ---------------------------------------------------------------------------
// Read
// ---------------------------------------------------------------------------

const driveFrom = (r: any) => ({
  id: r.id,
  season_id: r.season_id,
  dna_id: r.dna_id,
  company: r.company,
  role: r.role,
  ctc_lpa: r.ctc_lpa == null ? null : Number(r.ctc_lpa),
  drive_date: r.drive_date ? new Date(r.drive_date).toISOString().slice(0, 10) : null,
  register_by: r.register_by ? new Date(r.register_by).toISOString().slice(0, 10) : null,
  rounds: typeof r.rounds === 'string' ? JSON.parse(r.rounds) : r.rounds || [],
  eligibility: typeof r.eligibility === 'string' ? JSON.parse(r.eligibility) : r.eligibility,
  requirements: typeof r.requirements === 'string' ? JSON.parse(r.requirements) : r.requirements || [],
  sprint_days: Number(r.sprint_days),
  status: r.status,
  notes: r.notes,
  created_at: r.created_at,
});

export async function listDrives(auth: PlacementAuthority) {
  const collegeId = needCollege(auth);
  return withCollege(collegeId, async (q) => {
    const d = await q(`SELECT * FROM pc_drive WHERE college_id = $1 ORDER BY drive_date DESC NULLS LAST, created_at DESC LIMIT 200`, [collegeId]);
    const c = await q(
      `SELECT drive_id,
              COUNT(*)::int AS eligible,
              COUNT(*) FILTER (WHERE blocked_reason IS NOT NULL)::int AS blocked,
              COUNT(*) FILTER (WHERE band_at_start = 'ready' AND blocked_reason IS NULL)::int AS ready,
              COUNT(*) FILTER (WHERE band_at_start = 'almost' AND blocked_reason IS NULL)::int AS almost,
              COUNT(*) FILTER (WHERE registration = 'registered')::int AS registered,
              COUNT(*) FILTER (WHERE outcome = 'selected')::int AS selected
         FROM pc_drive_candidate WHERE college_id = $1 GROUP BY drive_id`,
      [collegeId]
    );
    const counts = new Map(c.rows.map((r: any) => [r.drive_id, r]));
    const policy = await policyOf(q, collegeId);
    return {
      policy,
      drives: d.rows.map((r: any) => ({ ...driveFrom(r), counts: counts.get(r.id) || { eligible: 0, blocked: 0, ready: 0, almost: 0, registered: 0, selected: 0 } })),
    };
  });
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000);
const todayIso = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10); // IST date

export async function driveDetail(auth: PlacementAuthority, id: string) {
  const collegeId = needCollege(auth);
  const scope = studentScopeOf(auth);
  const named = placementCan(auth, 'placement.students.read') && scope.kind !== 'none';
  return withCollege(collegeId, async (q) => {
    const d = await q(`SELECT * FROM pc_drive WHERE college_id = $1 AND id = $2`, [collegeId, String(id).slice(0, 80)]);
    if (!d.rows[0]) throw new StudentsError(404, 'Drive not found');
    const drive = driveFrom(d.rows[0]);
    const [cands, facts] = await Promise.all([q(`SELECT * FROM pc_drive_candidate WHERE college_id = $1 AND drive_id = $2`, [collegeId, drive.id]), loadFacts(q, collegeId)]);
    const factBy = new Map(facts.map((f) => [f.roll_no, f]));
    const reqs = requirementsOf(drive.requirements);

    const rows = cands.rows.map((c: any) => {
      const f = factBy.get(c.roll_no);
      const now = f ? matchStudent(f, drive.eligibility, reqs) : null;
      return { c, f, now };
    });

    const active = rows.filter(({ c }) => !c.blocked_reason);
    const registered = active.filter(({ c }) => c.registration === 'registered');
    const pipeline = {
      eligible: rows.length,
      blocked: rows.length - active.length,
      not_registered: active.filter(({ c }) => c.registration === 'pending').length,
      declined: active.filter(({ c }) => c.registration === 'declined').length,
      registered: registered.length,
      rounds: drive.rounds.map((name: string, i: number) => ({ name, cleared: registered.filter(({ c }) => Number(c.round_reached) >= i + 1).length })),
      selected: rows.filter(({ c }) => c.outcome === 'selected').length,
      rejected: rows.filter(({ c }) => c.outcome === 'rejected').length,
      absent: rows.filter(({ c }) => c.outcome === 'absent').length,
    };

    // Sprint: the cohort is every active candidate who started Ready or Almost.
    const today = todayIso();
    const daysLeft = drive.drive_date ? daysBetween(today, drive.drive_date) : null;
    const cohort = active.filter(({ c }) => c.band_at_start === 'ready' || c.band_at_start === 'almost' || c.band_at_start === 'building');
    const improved = cohort.filter(({ c, now }) => now && ORDER[now.band] < ORDER[c.band_at_start as Band]).length;
    const nowCounts: Record<string, number> = { ready: 0, almost: 0, building: 0, not_started: 0, not_eligible: 0 };
    const startCounts: Record<string, number> = { ready: 0, almost: 0, building: 0, not_started: 0, not_eligible: 0 };
    for (const { c, now } of active) {
      startCounts[c.band_at_start] = (startCounts[c.band_at_start] || 0) + 1;
      if (now) nowCounts[now.band]++;
    }
    const gapCount = new Map<string, { name: string; students: number; must: number }>();
    for (const { now } of active) {
      if (!now || (now.band !== 'almost' && now.band !== 'building')) continue;
      for (const g of now.gaps) {
        const e = gapCount.get(g.skill) || { name: g.name, students: 0, must: 0 };
        e.students++;
        if (g.must) e.must++;
        gapCount.set(g.skill, e);
      }
    }
    const topGaps = [...gapCount.entries()]
      .sort((a, b) => b[1].must - a[1].must || b[1].students - a[1].students)
      .slice(0, 6)
      .map(([skill, v]) => ({ skill, ...v, test_slug: skill === 'lang' ? 'java' : SKILL_BY_ID.get(skill)?.tests?.[0] || null }));

    let students: any[] | null = null;
    if (named) {
      students = rows
        .filter(({ f }) => f && inScope(scope, f, auth.userId))
        .map(({ c, f, now }) => ({
          roll_no: c.roll_no,
          name: f!.name,
          branch: f!.branch,
          cgpa: f!.cgpa,
          band_at_start: c.band_at_start,
          band_now: now?.band ?? c.band_at_start,
          fit_now: now?.fit ?? null,
          gaps: now ? now.gaps.slice(0, 3) : [],
          blocked_reason: c.blocked_reason,
          registration: c.registration,
          round_reached: Number(c.round_reached),
          outcome: c.outcome,
          offer_ctc: c.offer_ctc == null ? null : Number(c.offer_ctc),
        }))
        .sort((a, b) => ORDER[a.band_now as Band] - ORDER[b.band_now as Band] || (b.fit_now ?? -1) - (a.fit_now ?? -1));
    }

    return {
      drive,
      pipeline,
      sprint: {
        days: drive.sprint_days,
        days_left: daysLeft,
        started: daysLeft !== null ? daysLeft <= drive.sprint_days : false,
        cohort: cohort.length,
        improved,
        start: startCounts,
        now: nowCounts,
        top_gaps: topGaps,
      },
      students,
    };
  });
}

// ---------------------------------------------------------------------------
// Write: registration, rounds, no-shows, offers, status
// ---------------------------------------------------------------------------

export async function loadDrive(q: TenantQuery, collegeId: string, id: string) {
  const d = await q(`SELECT * FROM pc_drive WHERE college_id = $1 AND id = $2`, [collegeId, String(id).slice(0, 80)]);
  if (!d.rows[0]) throw new StudentsError(404, 'Drive not found');
  const drive = driveFrom(d.rows[0]);
  if (drive.status === 'cancelled') throw new StudentsError(409, 'This drive was cancelled');
  return drive;
}

const notFoundRolls = (asked: string[], found: string[]) => asked.filter((r) => !found.includes(r));

/** register | decline | reset | absent | withdraw for a list of roll numbers. */
export async function updateCandidates(auth: PlacementAuthority, id: string, body: any) {
  const collegeId = needCollege(auth);
  const action = String(body?.action || '');
  const rolls = parseRolls(body?.rolls);
  if (!rolls.length) throw new StudentsError(400, 'Give at least one roll number');
  const set: Record<string, string> = {
    register: `registration = 'registered'`,
    decline: `registration = 'declined'`,
    reset: `registration = 'pending', outcome = 'pending', round_reached = 0`,
    absent: `outcome = 'absent'`,
    withdraw: `outcome = 'withdrawn'`,
  };
  if (!set[action]) throw new StudentsError(400, 'Action must be register, decline, reset, absent or withdraw');
  return withCollege(collegeId, async (q) => {
    await loadDrive(q, collegeId, id);
    const blockGuard = action === 'register' && body?.override !== true ? `AND blocked_reason IS NULL` : '';
    const regGuard = action === 'absent' || action === 'withdraw' ? `AND registration = 'registered'` : '';
    const r = await q(
      `UPDATE pc_drive_candidate SET ${set[action]}, updated_by = $4, updated_at = NOW()
        WHERE college_id = $1 AND drive_id = $2 AND roll_no = ANY($3::text[]) ${blockGuard} ${regGuard}
        RETURNING roll_no`,
      [collegeId, id, rolls, auth.userId]
    );
    const done = r.rows.map((x: any) => x.roll_no);
    await audit(q, collegeId, 'pc_drive_candidate', id, action, JSON.stringify({ rolls: done, override: body?.override === true }), auth.userId, `Drive candidates: ${action}`);
    return { updated: done.length, skipped: notFoundRolls(rolls, done) };
  });
}

/** Round N (1-based): who cleared it. With reject_rest, everyone else still in the race at N-1 is out. */
export async function recordRound(auth: PlacementAuthority, id: string, body: any) {
  const collegeId = needCollege(auth);
  const round = Number(body?.round);
  const cleared = parseRolls(body?.cleared);
  return withCollege(collegeId, async (q) => {
    const drive = await loadDrive(q, collegeId, id);
    if (!Number.isInteger(round) || round < 1 || round > drive.rounds.length) throw new StudentsError(400, `Round must be 1–${drive.rounds.length}`);
    const up = await q(
      `UPDATE pc_drive_candidate SET round_reached = $4, updated_by = $5, updated_at = NOW()
        WHERE college_id = $1 AND drive_id = $2 AND roll_no = ANY($3::text[])
          AND registration = 'registered' AND outcome = 'pending' AND round_reached = $4 - 1
        RETURNING roll_no`,
      [collegeId, id, cleared, round, auth.userId]
    );
    let rejected = 0;
    if (body?.reject_rest === true) {
      const rj = await q(
        `UPDATE pc_drive_candidate SET outcome = 'rejected', updated_by = $3, updated_at = NOW()
          WHERE college_id = $1 AND drive_id = $2 AND registration = 'registered' AND outcome = 'pending' AND round_reached = $4 - 1
          RETURNING roll_no`,
        [collegeId, id, auth.userId, round]
      );
      rejected = rj.rows.length;
    }
    const done = up.rows.map((x: any) => x.roll_no);
    await audit(q, collegeId, 'pc_drive_candidate', id, `round_${round}`, JSON.stringify({ cleared: done, rejected }), auth.userId, `Round ${round} results`);
    return { cleared: done.length, rejected, skipped: notFoundRolls(cleared, done) };
  });
}

/** Final selections become offers (placement_offer), so every screen and the next drive's policy see them. */
export async function recordOffers(auth: PlacementAuthority, id: string, body: any) {
  const collegeId = needCollege(auth);
  const rolls = parseRolls(body?.rolls);
  if (!rolls.length) throw new StudentsError(400, 'Give at least one roll number');
  return withCollege(collegeId, async (q) => {
    const drive = await loadDrive(q, collegeId, id);
    const ctc = body?.ctc_lpa === undefined || body?.ctc_lpa === '' || body?.ctc_lpa === null ? drive.ctc_lpa : Number(body.ctc_lpa);
    if (ctc !== null && (!Number.isFinite(ctc) || ctc < 0 || ctc > 100)) throw new StudentsError(400, 'CTC must be 0–100 LPA');
    let company = await q(`SELECT company_id FROM placement_company WHERE college_id = $1 AND lower(canonical_name) = lower($2) LIMIT 1`, [collegeId, drive.company]);
    if (!company.rows[0]) {
      company = await q(`INSERT INTO placement_company (college_id, canonical_name) VALUES ($1,$2) RETURNING company_id`, [collegeId, drive.company]);
    }
    const companyId = company.rows[0].company_id;
    await q(`INSERT INTO placement_season (college_id, season_id, status) VALUES ($1,$2,'open') ON CONFLICT DO NOTHING`, [collegeId, drive.season_id]);
    const cand = await q(
      `SELECT roll_no FROM pc_drive_candidate
        WHERE college_id = $1 AND drive_id = $2 AND roll_no = ANY($3::text[]) AND registration = 'registered' AND outcome IN ('pending','selected') AND offer_id IS NULL`,
      [collegeId, id, rolls]
    );
    const done: string[] = [];
    for (const { roll_no } of cand.rows) {
      const o = await q(
        `INSERT INTO placement_offer (college_id, roll_no, season_id, company_id, ctc_lpa, offer_type, offer_date, source, verified_at, verified_by, proof)
         VALUES ($1,$2,$3,$4,$5,'FTE',$6,'campus',NOW(),$7,$8) RETURNING offer_id`,
        [collegeId, roll_no, drive.season_id, companyId, ctc, drive.drive_date, auth.userId, auth.userId.startsWith("recruiter:") ? `Entered by verified recruiter (${drive.company})` : `Drive Room result list (${drive.company})`]
      );
      await q(
        `UPDATE pc_drive_candidate SET outcome = 'selected', round_reached = $4, offer_ctc = $5, offer_id = $6, updated_by = $7, updated_at = NOW()
          WHERE college_id = $1 AND drive_id = $2 AND roll_no = $3`,
        [collegeId, id, roll_no, drive.rounds.length, ctc, o.rows[0].offer_id, auth.userId]
      );
      done.push(roll_no);
    }
    await audit(q, collegeId, 'pc_drive_candidate', id, 'offers', JSON.stringify({ rolls: done, ctc }), auth.userId, 'Offers recorded');
    return { offers: done.length, skipped: notFoundRolls(rolls, done) };
  });
}

export async function setDriveStatus(auth: PlacementAuthority, id: string, status: unknown) {
  const collegeId = needCollege(auth);
  if (!['open', 'closed', 'done', 'cancelled'].includes(String(status))) throw new StudentsError(400, 'Status must be open, closed, done or cancelled');
  return withCollege(collegeId, async (q) => {
    const r = await q(`UPDATE pc_drive SET status = $3, updated_at = NOW() WHERE college_id = $1 AND id = $2 RETURNING id`, [collegeId, String(id).slice(0, 80), status]);
    if (!r.rows[0]) throw new StudentsError(404, 'Drive not found');
    await audit(q, collegeId, 'pc_drive', String(id), 'status', String(status), auth.userId, 'Drive status changed');
    return { ok: true, status };
  });
}

import { placementCan } from './permissions';
import type { PlacementAuthority } from './access';
import { withCollege, type TenantQuery } from './tenant';
import { StudentsError } from './students';
import { studentIdentity } from './driveExtras';

/**
 * Interview Vault (TPO_PLACEMENT_CLOUD_PLAN.md M6, P5b; decision D7).
 *
 *  1. A student shares what each round asked (after a drive, or for any
 *     company). Phone numbers and email addresses are removed on save.
 *  2. The college moderates it (placement.interviews.write): approved ones go
 *     on the campus wall for juniors; the student's name shows only if they
 *     said yes.
 *  3. Anonymous network sharing (D7: on by default for questions, never the
 *     name): the student did not opt out, the college nominates it, and the
 *     TiEEdu platform admin approves it. Network copies carry the company,
 *     role, rounds and tips only: no name, roll number or college.
 */

export const OUTCOMES = ['selected', 'rejected', 'in_process', 'not_said'] as const;
const MAX_ROUNDS = 8;
const MAX_QUESTIONS = 15;

/** Strips contact details people paste by mistake. */
export function redact(text: string): string {
  return text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email removed]')
    .replace(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, '[number removed]');
}

const clean = (v: unknown, max: number) => redact(String(v ?? '').replace(/\s+/g, ' ').trim()).slice(0, max);

export interface RoundIn {
  name: string;
  questions: string[];
  difficulty: number | null;
}

export function cleanRounds(raw: unknown): RoundIn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, MAX_ROUNDS)
    .map((r: any) => ({
      name: clean(r?.name, 60) || 'Round',
      questions: (Array.isArray(r?.questions) ? r.questions : String(r?.questions || '').split('\n'))
        .map((x: unknown) => clean(x, 300))
        .filter(Boolean)
        .slice(0, MAX_QUESTIONS),
      difficulty: Number.isInteger(Number(r?.difficulty)) && Number(r.difficulty) >= 1 && Number(r.difficulty) <= 5 ? Number(r.difficulty) : null,
    }))
    .filter((r) => r.questions.length > 0);
}

// ---------------------------------------------------------------------------
// Student
// ---------------------------------------------------------------------------

export async function submitDebrief(userId: string, body: any) {
  const me = await studentIdentity(userId);
  if (!me) throw new StudentsError(404, 'Your account is not linked to a college roster');
  const rounds = cleanRounds(body?.rounds);
  if (!rounds.length) throw new StudentsError(400, 'Add at least one question from at least one round');
  const outcome = OUTCOMES.includes(body?.outcome) ? body.outcome : 'not_said';
  return withCollege(me.collegeId, async (q) => {
    let company = clean(body?.company, 120);
    let role = clean(body?.role, 120);
    let dnaId: string | null = null;
    const driveId = body?.drive_id ? String(body.drive_id).slice(0, 80) : null;
    if (driveId) {
      const d = await q(
        `SELECT d.company, d.role, d.dna_id FROM pc_drive d JOIN pc_drive_candidate c ON c.college_id = d.college_id AND c.drive_id = d.id
          WHERE d.college_id = $1 AND d.id = $2 AND c.roll_no = $3 AND c.registration = 'registered'`,
        [me.collegeId, driveId, me.roll]
      );
      if (!d.rows[0]) throw new StudentsError(404, 'You can share about drives you registered for');
      company = d.rows[0].company;
      role = d.rows[0].role;
      dnaId = d.rows[0].dna_id;
    }
    if (!company) throw new StudentsError(400, 'Which company was it?');
    const values = [me.collegeId, me.roll, driveId, dnaId, company, role, outcome, JSON.stringify(rounds), clean(body?.tips, 1000) || null, body?.share_name === true, body?.network_ok !== false];
    if (driveId) {
      const existing = await q(`SELECT id, status FROM pc_debrief WHERE college_id = $1 AND roll_no = $2 AND drive_id = $3`, [me.collegeId, me.roll, driveId]);
      if (existing.rows[0]) {
        if (existing.rows[0].status !== 'pending') throw new StudentsError(409, 'Already reviewed by your placement cell; thank you');
        await q(
          `UPDATE pc_debrief SET outcome = $4, rounds = $5::jsonb, tips = $6, share_name = $7, network_ok = $8, updated_at = NOW()
            WHERE college_id = $1 AND roll_no = $2 AND drive_id = $3`,
          [values[0], values[1], values[2], ...values.slice(6)]
        );
        return { id: existing.rows[0].id, updated: true };
      }
    }
    const r = await q(
      `INSERT INTO pc_debrief (college_id, roll_no, drive_id, dna_id, company, role, outcome, rounds, tips, share_name, network_ok)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11) RETURNING id`,
      values
    );
    return { id: r.rows[0].id, updated: false };
  });
}

export async function myDebriefs(userId: string) {
  const me = await studentIdentity(userId);
  if (!me) return { debriefs: [] };
  return withCollege(me.collegeId, async (q) => {
    const r = await q(`SELECT id, drive_id, company, role, status, network, created_at FROM pc_debrief WHERE college_id = $1 AND roll_no = $2 ORDER BY created_at DESC`, [me.collegeId, me.roll]);
    return { debriefs: r.rows };
  });
}

// ---------------------------------------------------------------------------
// Questions for a company (campus wall + anonymous network)
// ---------------------------------------------------------------------------

const roundsOf = (v: unknown): RoundIn[] => (typeof v === 'string' ? JSON.parse(v) : (v as RoundIn[])) || [];

/** Runs inside the caller's withCollege for the campus part; the network part reads across colleges. */
export async function askedFor(q: TenantQuery, collegeId: string, company: string, dnaId: string | null, limit = 12) {
  const campus = await q(
    `SELECT rounds, role, created_at FROM pc_debrief
      WHERE college_id = $1 AND status = 'campus' AND (lower(company) = lower($2) OR ($3::text IS NOT NULL AND dna_id = $3))
      ORDER BY created_at DESC LIMIT 40`,
    [collegeId, company, dnaId]
  );
  // Network: switch the session to the cross-college view for one read of anonymous fields only.
  await q(`SELECT set_config('app.college_id', '*', true)`);
  const network = await q(
    `SELECT rounds, role, created_at FROM pc_debrief
      WHERE network = 'approved' AND college_id <> $1 AND (lower(company) = lower($2) OR ($3::text IS NOT NULL AND dna_id = $3))
      ORDER BY created_at DESC LIMIT 40`,
    [collegeId, company, dnaId]
  );
  await q(`SELECT set_config('app.college_id', $1, true)`, [collegeId]);
  const flatten = (rows: any[], where: 'campus' | 'network') =>
    rows.flatMap((r) => roundsOf(r.rounds).flatMap((rd) => rd.questions.map((question) => ({ question, round: rd.name, difficulty: rd.difficulty, where, month: new Date(r.created_at).toISOString().slice(0, 7) }))));
  const all = [...flatten(campus.rows, 'campus'), ...flatten(network.rows, 'network')];
  const seen = new Set<string>();
  const unique = all.filter((x) => {
    const k = x.question.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const diffs = all.map((x) => x.difficulty).filter((d): d is number => d != null);
  return {
    questions: unique.slice(0, limit),
    total: unique.length,
    from_campus: campus.rows.length,
    from_network: network.rows.length,
    avg_difficulty: diffs.length ? Math.round((diffs.reduce((a, b) => a + b, 0) / diffs.length) * 10) / 10 : null,
  };
}

export async function companyAsked(auth: PlacementAuthority, dnaId: string) {
  const collegeId = auth.collegeId!;
  return withCollege(collegeId, async (q) => {
    const d = await q(`SELECT company FROM placement_company_dna WHERE id = $1`, [String(dnaId).slice(0, 80)]);
    if (!d.rows[0]) throw new StudentsError(404, 'Company not found');
    return askedFor(q, collegeId, d.rows[0].company, dnaId, 30);
  });
}

// ---------------------------------------------------------------------------
// College moderation + campus wall
// ---------------------------------------------------------------------------

export async function vaultForCollege(auth: PlacementAuthority) {
  const collegeId = auth.collegeId!;
  const canModerate = placementCan(auth, 'placement.interviews.write');
  return withCollege(collegeId, async (q) => {
    const wall = await q(
      `SELECT d.id, d.company, d.role, d.outcome, d.rounds, d.tips, d.share_name, d.network, d.created_at, s.name
         FROM pc_debrief d JOIN placement_student s ON s.college_id = d.college_id AND s.roll_no = d.roll_no
        WHERE d.college_id = $1 AND d.status = 'campus' ORDER BY d.created_at DESC LIMIT 300`,
      [collegeId]
    );
    const pending = canModerate
      ? await q(
          `SELECT d.id, d.company, d.role, d.outcome, d.rounds, d.tips, d.share_name, d.network_ok, d.created_at, s.name, d.roll_no
             FROM pc_debrief d JOIN placement_student s ON s.college_id = d.college_id AND s.roll_no = d.roll_no
            WHERE d.college_id = $1 AND d.status = 'pending' ORDER BY d.created_at ASC LIMIT 200`,
          [collegeId]
        )
      : { rows: [] as any[] };
    const byCompany = new Map<string, number>();
    for (const w of wall.rows) byCompany.set(w.company, (byCompany.get(w.company) || 0) + 1);
    return {
      can_moderate: canModerate,
      companies: [...byCompany.entries()].sort((a, b) => b[1] - a[1]).map(([company, n]) => ({ company, debriefs: n })),
      wall: wall.rows.map((w: any) => ({ id: w.id, company: w.company, role: w.role, outcome: w.outcome, rounds: roundsOf(w.rounds), tips: w.tips, by: w.share_name ? w.name : 'A senior', network: w.network, created_at: w.created_at })),
      pending: pending.rows.map((p: any) => ({ id: p.id, company: p.company, role: p.role, outcome: p.outcome, rounds: roundsOf(p.rounds), tips: p.tips, name: p.name, roll_no: p.roll_no, share_name: p.share_name, network_ok: p.network_ok, created_at: p.created_at })),
    };
  });
}

/** approve → campus wall (+ nominate for the network if the student allowed it); reject → hidden. */
export async function moderateDebrief(auth: PlacementAuthority, id: string, body: any) {
  const collegeId = auth.collegeId!;
  const action = String(body?.action || '');
  if (!['approve', 'reject'].includes(action)) throw new StudentsError(400, 'Action must be approve or reject');
  return withCollege(collegeId, async (q) => {
    const d = await q(`SELECT status, network_ok FROM pc_debrief WHERE college_id = $1 AND id = $2`, [collegeId, String(id).slice(0, 80)]);
    if (!d.rows[0]) throw new StudentsError(404, 'Not found');
    if (d.rows[0].status !== 'pending') throw new StudentsError(409, 'Already moderated');
    const nominate = action === 'approve' && body?.nominate === true && d.rows[0].network_ok;
    await q(
      `UPDATE pc_debrief SET status = $3, network = $4, moderated_by = $5, moderated_at = NOW() WHERE college_id = $1 AND id = $2`,
      [collegeId, id, action === 'approve' ? 'campus' : 'rejected', nominate ? 'nominated' : 'none', auth.userId]
    );
    await q(`INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,'pc_debrief',$2,'moderation',$3,$4,'Interview Vault')`, [
      collegeId,
      id,
      `${action}${nominate ? '+nominated' : ''}`,
      auth.userId,
    ]);
    return { status: action === 'approve' ? 'campus' : 'rejected', network: nominate ? 'nominated' : 'none' };
  });
}

// ---------------------------------------------------------------------------
// TiEEdu platform admin: network approvals across colleges (anonymous view)
// ---------------------------------------------------------------------------

const isPlatformAdmin = (auth: PlacementAuthority) => auth.permissions.has('*');

export async function networkQueue(auth: PlacementAuthority) {
  if (!isPlatformAdmin(auth)) throw new StudentsError(403, 'TiEEdu platform admins only');
  return withCollege('*', async (q) => {
    const r = await q(`SELECT id, company, role, outcome, rounds, tips, created_at FROM pc_debrief WHERE network = 'nominated' ORDER BY created_at ASC LIMIT 200`);
    return { queue: r.rows.map((x: any) => ({ ...x, rounds: roundsOf(x.rounds) })) };
  });
}

export async function decideNetwork(auth: PlacementAuthority, id: string, approve: boolean) {
  if (!isPlatformAdmin(auth)) throw new StudentsError(403, 'TiEEdu platform admins only');
  return withCollege('*', async (q) => {
    const r = await q(`UPDATE pc_debrief SET network = $2 WHERE id = $1 AND network = 'nominated' RETURNING college_id`, [String(id).slice(0, 80), approve ? 'approved' : 'declined']);
    if (!r.rows[0]) throw new StudentsError(404, 'Not waiting for a network decision');
    await q(`INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,'pc_debrief',$2,'network',$3,$4,'Interview Vault network')`, [
      r.rows[0].college_id,
      id,
      approve ? 'approved' : 'declined',
      auth.userId,
    ]);
    return { network: approve ? 'approved' : 'declined' };
  });
}

/** Student drives page: each drive with what this company asked (campus + anonymous network). */
export async function studentDrivesWithAsked(userId: string) {
  const { studentDrives } = await import('./driveExtras');
  const base = await studentDrives(userId);
  if (!base.linked || !base.drives.length) return { ...base, debriefs: [] };
  const me = await studentIdentity(userId);
  const { studentRecruiterBits } = await import('./recruiterPortal');
  const bits = await studentRecruiterBits(me!.collegeId, me!.roll, base.drives.map((d: any) => d.id));
  return withCollege(me!.collegeId, async (q) => {
    const ids = base.drives.map((d: any) => d.id);
    const dna = await q(`SELECT id, dna_id FROM pc_drive WHERE college_id = $1 AND id = ANY($2::text[])`, [me!.collegeId, ids]);
    const dnaOf = new Map(dna.rows.map((r: any) => [r.id, r.dna_id]));
    const mine = await q(`SELECT drive_id, status FROM pc_debrief WHERE college_id = $1 AND roll_no = $2`, [me!.collegeId, me!.roll]);
    const shared = new Map(mine.rows.map((r: any) => [r.drive_id, r.status]));
    const drives = [];
    for (const d of base.drives as any[]) {
      const asked = await askedFor(q, me!.collegeId, d.company, dnaOf.get(d.id) || null, 8);
      drives.push({ ...d, asked, my_debrief: shared.get(d.id) || null, recruiter: bits.get(d.id) || null });
    }
    return { linked: true, drives };
  });
}

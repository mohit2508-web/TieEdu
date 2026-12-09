import { loadDb } from '../data/db';
import { recruitersOf } from '../lib/talentSearch';
import type { PlacementAuthority } from './access';
import { placementCan } from './permissions';
import { withCollege } from './tenant';
import { StudentsError } from './students';
import { createDrive } from './drives';

/**
 * P6c TiEEdu pool drives (plan wave 3, D16). TiEEdu brings one company to
 * several client colleges at once. The platform admin creates the pool and
 * invites colleges; each college's TPO joins (a normal drive is created in
 * their college, with their own cut-offs, policy and students) or declines.
 * TiEEdu sees totals per college only, never students. If the pool has a
 * verified recruiter, each joining college's drive gives that recruiter
 * access to consenting students, exactly as a college-attached recruiter.
 */

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');
const asDate = (v: any) => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
const isPlatformAdmin = (auth: PlacementAuthority) => auth.permissions.has('*');

function needAdmin(auth: PlacementAuthority) {
  if (!isPlatformAdmin(auth)) throw new StudentsError(403, 'TiEEdu platform admins only');
}
function approved(recruiterId: string | null) {
  if (!recruiterId) return null;
  const r = recruitersOf(loadDb()).find((x) => x.id === recruiterId);
  if (!r || r.status !== 'approved') throw new StudentsError(409, 'Only recruiters verified by TiEEdu can be attached');
  return r;
}

export async function createPool(auth: PlacementAuthority, body: any) {
  needAdmin(auth);
  const title = clean(body?.title, 140);
  if (title.length < 4) throw new StudentsError(400, 'Give the pool drive a title');
  const dnaId = clean(body?.dna_id, 80);
  const driveDate = clean(body?.drive_date, 10);
  if (!ISO.test(driveDate)) throw new StudentsError(400, 'Drive date is required (YYYY-MM-DD)');
  const registerBy = body?.register_by ? clean(body.register_by, 10) : null;
  if (registerBy && !ISO.test(registerBy)) throw new StudentsError(400, 'Register-by date must be YYYY-MM-DD');
  const colleges: string[] = [...new Set((Array.isArray(body?.college_ids) ? body.college_ids : []).map((c: unknown) => clean(c, 80)).filter(Boolean))].slice(0, 100) as string[];
  if (colleges.length < 2) throw new StudentsError(400, 'Invite at least two colleges');
  const rec = approved(clean(body?.recruiter_id, 80) || null);
  return withCollege('*', async (q) => {
    const dna = await q(`SELECT id FROM placement_company_dna WHERE id = $1`, [dnaId]);
    if (!dna.rows[0]) throw new StudentsError(404, 'Company not found in the library');
    const known = await q(`SELECT college_id FROM placement_college WHERE college_id = ANY($1::text[]) AND status = 'active'`, [colleges]);
    if (known.rows.length !== colleges.length) throw new StudentsError(400, 'One or more colleges were not found');
    const p = await q(
      `INSERT INTO pc_pool (title, dna_id, drive_date, register_by, notes, recruiter_id, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [title, dnaId, driveDate, registerBy, clean(body?.notes, 500) || null, rec?.id || null, auth.userId]
    );
    const id = p.rows[0].id;
    for (const c of colleges) {
      await q(`INSERT INTO pc_pool_college (pool_id, college_id) VALUES ($1,$2)`, [id, c]);
      await q(`INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,'pc_pool',$2,'invited',$3,$4,'TiEEdu pool drive invitation')`, [c, id, title, auth.userId]);
    }
    return { id };
  });
}

export async function listPools(auth: PlacementAuthority) {
  needAdmin(auth);
  return withCollege('*', async (q) => {
    const pools = await q(
      `SELECT p.*, d.company, d.programme FROM pc_pool p LEFT JOIN placement_company_dna d ON d.id = p.dna_id ORDER BY p.created_at DESC LIMIT 100`
    );
    const rows = await q(
      `SELECT pc.pool_id, pc.college_id, c.name AS college, pc.status, pc.drive_id, pc.decided_at,
              (SELECT COUNT(*) FROM pc_drive_candidate x WHERE x.college_id = pc.college_id AND x.drive_id = pc.drive_id)::int AS eligible,
              (SELECT COUNT(*) FROM pc_drive_candidate x WHERE x.college_id = pc.college_id AND x.drive_id = pc.drive_id AND x.registration = 'registered')::int AS registered,
              (SELECT COUNT(*) FROM pc_drive_candidate x WHERE x.college_id = pc.college_id AND x.drive_id = pc.drive_id AND x.share_consent = 'yes')::int AS shared,
              (SELECT COUNT(*) FROM pc_drive_candidate x WHERE x.college_id = pc.college_id AND x.drive_id = pc.drive_id AND x.outcome = 'selected')::int AS selected
         FROM pc_pool_college pc JOIN placement_college c ON c.college_id = pc.college_id
        ORDER BY c.name`
    );
    const colleges = await q(`SELECT college_id, name FROM placement_college WHERE status = 'active' ORDER BY name`);
    const recs = recruitersOf(loadDb()).filter((r) => r.status === 'approved').map((r) => ({ id: r.id, company: r.company }));
    return {
      pools: pools.rows.map((p: any) => ({
        id: p.id,
        title: p.title,
        dna_id: p.dna_id,
        company: p.company,
        programme: p.programme,
        drive_date: asDate(p.drive_date),
        register_by: asDate(p.register_by),
        status: p.status,
        recruiter: recs.find((r) => r.id === p.recruiter_id) || null,
        colleges: rows.rows.filter((r: any) => r.pool_id === p.id).map(({ pool_id: _p, drive_id: _d, ...r }: any) => r),
      })),
      colleges: colleges.rows,
      recruiters: recs,
    };
  });
}

export async function setPoolRecruiter(auth: PlacementAuthority, poolId: string, body: any) {
  needAdmin(auth);
  const rec = approved(clean(body?.recruiter_id, 80) || null);
  if (!rec) throw new StudentsError(400, 'Pick a verified recruiter');
  return withCollege('*', async (q) => {
    const p = await q(`UPDATE pc_pool SET recruiter_id = $2 WHERE id = $1 RETURNING id`, [String(poolId).slice(0, 80), rec.id]);
    if (!p.rows[0]) throw new StudentsError(404, 'Pool drive not found');
    const joined = await q(`SELECT college_id, drive_id FROM pc_pool_college WHERE pool_id = $1 AND status = 'joined' AND drive_id IS NOT NULL`, [poolId]);
    for (const j of joined.rows) {
      await q(
        `INSERT INTO pc_drive_recruiter (college_id, drive_id, recruiter_id, recruiter_user_id, company, added_by) VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (college_id, drive_id, recruiter_id) DO UPDATE SET status = 'active'`,
        [j.college_id, j.drive_id, rec.id, rec.user_id, rec.company, auth.userId]
      );
    }
    return { recruiter: { id: rec.id, company: rec.company }, drives: joined.rows.length };
  });
}

export async function poolInvites(auth: PlacementAuthority) {
  if (!auth.collegeId) throw new StudentsError(400, 'No college selected');
  const collegeId = auth.collegeId;
  return withCollege(collegeId, async (q) => {
    const r = await q(
      `SELECT p.id, p.title, p.dna_id, p.drive_date, p.register_by, p.notes, p.status AS pool_status, pc.status, pc.drive_id, d.company, d.programme,
              (SELECT COUNT(*) FROM pc_pool_college o WHERE o.pool_id = p.id AND o.status = 'joined')::int AS joined_colleges
         FROM pc_pool_college pc JOIN pc_pool p ON p.id = pc.pool_id LEFT JOIN placement_company_dna d ON d.id = p.dna_id
        WHERE pc.college_id = $1 ORDER BY p.drive_date DESC NULLS LAST`,
      [collegeId]
    );
    return {
      can_respond: placementCan(auth, 'placement.drives.write'),
      invites: r.rows.map((x: any) => ({ ...x, drive_date: asDate(x.drive_date), register_by: asDate(x.register_by) })),
    };
  });
}

export async function respondPool(auth: PlacementAuthority, poolId: string, body: any) {
  if (!auth.collegeId) throw new StudentsError(400, 'No college selected');
  const collegeId = auth.collegeId;
  const join = body?.join === true;
  const inv = await withCollege(collegeId, (q) =>
    q(
      `SELECT pc.status AS invite_status, p.id, p.title, p.dna_id, p.drive_date, p.register_by, p.recruiter_id, p.status AS pool_status
         FROM pc_pool_college pc JOIN pc_pool p ON p.id = pc.pool_id WHERE pc.pool_id = $1 AND pc.college_id = $2`,
      [String(poolId).slice(0, 80), collegeId]
    )
  );
  const p = inv.rows[0];
  if (!p) throw new StudentsError(404, 'Invitation not found');
  if (p.invite_status !== 'invited') throw new StudentsError(409, `You have already ${p.invite_status} this pool drive`);
  if (p.pool_status !== 'open') throw new StudentsError(409, 'This pool drive is no longer open');
  if (!join) {
    await withCollege(collegeId, async (q) => {
      await q(`UPDATE pc_pool_college SET status = 'declined', decided_by = $3, decided_at = NOW() WHERE pool_id = $1 AND college_id = $2`, [p.id, collegeId, auth.userId]);
      await q(`INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,'pc_pool',$2,'declined','',$3,'Pool drive declined')`, [collegeId, p.id, auth.userId]);
    });
    return { status: 'declined', drive_id: null };
  }
  const drive = await createDrive(auth, {
    dna_id: p.dna_id,
    drive_date: asDate(p.drive_date),
    register_by: asDate(p.register_by),
    notes: `TiEEdu pool drive: ${p.title}`,
  });
  const rec = p.recruiter_id ? recruitersOf(loadDb()).find((r) => r.id === p.recruiter_id && r.status === 'approved') : null;
  await withCollege(collegeId, async (q) => {
    await q(`UPDATE pc_drive SET pool_id = $3 WHERE college_id = $1 AND id = $2`, [collegeId, drive.id, p.id]);
    await q(`UPDATE pc_pool_college SET status = 'joined', drive_id = $3, decided_by = $4, decided_at = NOW() WHERE pool_id = $1 AND college_id = $2`, [p.id, collegeId, drive.id, auth.userId]);
    if (rec) {
      await q(
        `INSERT INTO pc_drive_recruiter (college_id, drive_id, recruiter_id, recruiter_user_id, company, added_by) VALUES ($1,$2,$3,$4,$5,'tieedu-pool') ON CONFLICT DO NOTHING`,
        [collegeId, drive.id, rec.id, rec.user_id, rec.company]
      );
    }
    await q(`INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,'pc_pool',$2,'joined',$3,$4,'Pool drive joined')`, [collegeId, p.id, drive.id, auth.userId]);
  });
  return { status: 'joined', drive_id: drive.id };
}

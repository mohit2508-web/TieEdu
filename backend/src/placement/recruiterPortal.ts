import { loadDb } from '../data/db';
import { recruitersOf } from '../lib/talentSearch';
import type { PlacementAuthority } from './access';
import { withCollege, type TenantQuery } from './tenant';
import { StudentsError } from './students';
import { loadDrive, parseRolls, recordOffers } from './drives';
import { studentIdentity } from './driveExtras';
import { SKILL_BY_ID } from './skills';

/**
 * P6c recruiter self-service (plan wave 3; E4 rules).
 *
 * - Only TiEEdu-verified recruiters (db.recruiters, status approved) can be
 *   attached to a drive, and only by the college (drives.write).
 * - Students registered for the drive decide whether that company may see
 *   their name, college email, branch, CGPA and verified skills. No answer
 *   means no. The recruiter never sees phone numbers or anyone who did not
 *   say yes, and every list view is logged.
 * - The recruiter enters round results and offers for those students only
 *   (offers are recorded as "Entered by verified recruiter"), opens interview
 *   slots, and leaves feedback on the batch.
 * - A recruiter removed by the college, or suspended by TiEEdu, loses access
 *   at once.
 */

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');
const asDate = (v: any) => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

function needCollege(auth: PlacementAuthority): string {
  if (!auth.collegeId) throw new StudentsError(400, 'No college selected');
  return auth.collegeId;
}

async function audit(q: TenantQuery, collegeId: string, table: string, record: string, field: string, value: string, by: string, reason: string) {
  await q(
    `INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [collegeId, table, record, field, value.slice(0, 4000), by, reason]
  );
}

async function consentCounts(q: TenantQuery, collegeId: string, driveId: string) {
  const r = await q(
    `SELECT COUNT(*) FILTER (WHERE share_consent = 'yes')::int AS yes,
            COUNT(*) FILTER (WHERE share_consent = 'no')::int AS no,
            COUNT(*) FILTER (WHERE share_consent IS NULL)::int AS waiting
       FROM pc_drive_candidate WHERE college_id = $1 AND drive_id = $2 AND registration = 'registered'`,
    [collegeId, driveId]
  );
  return r.rows[0] || { yes: 0, no: 0, waiting: 0 };
}

async function slotsOf(q: TenantQuery, collegeId: string, driveId: string) {
  const r = await q(
    `SELECT s.id, s.starts_at, s.minutes, s.capacity, s.place,
            (SELECT COUNT(*) FROM pc_slot_booking b WHERE b.college_id = s.college_id AND b.slot_id = s.id)::int AS booked
       FROM pc_slot s WHERE s.college_id = $1 AND s.drive_id = $2 ORDER BY s.starts_at`,
    [collegeId, driveId]
  );
  return r.rows.map((x: any) => ({ ...x, starts_at: new Date(x.starts_at).toISOString() }));
}

// ---------------------------------------------------------------------------
// College side
// ---------------------------------------------------------------------------
export async function driveRecruiters(auth: PlacementAuthority, driveId: string) {
  const collegeId = needCollege(auth);
  const db = loadDb();
  return withCollege(collegeId, async (q) => {
    const drive = await loadDrive(q, collegeId, driveId);
    const a = await q(`SELECT recruiter_id, company, status, added_at FROM pc_drive_recruiter WHERE college_id = $1 AND drive_id = $2 ORDER BY added_at`, [collegeId, drive.id]);
    const fb = await q(`SELECT recruiter_id, rating, gaps, note, updated_at FROM pc_recruiter_feedback WHERE college_id = $1 AND drive_id = $2`, [collegeId, drive.id]);
    const approved = recruitersOf(db).filter((r) => r.status === 'approved');
    return {
      assigned: a.rows,
      options: approved.map((r) => ({ id: r.id, company: r.company, website: r.website })).sort((x, y) => x.company.localeCompare(y.company)),
      consent: await consentCounts(q, collegeId, drive.id),
      slots: await slotsOf(q, collegeId, drive.id),
      feedback: fb.rows.map((f: any) => ({
        ...f,
        company: a.rows.find((x: any) => x.recruiter_id === f.recruiter_id)?.company || 'Recruiter',
        gaps: (typeof f.gaps === 'string' ? JSON.parse(f.gaps) : f.gaps || []).map((id: string) => ({ id, name: SKILL_BY_ID.get(id)?.name || id })),
      })),
    };
  });
}

export async function setDriveRecruiter(auth: PlacementAuthority, driveId: string, body: any) {
  const collegeId = needCollege(auth);
  const recruiterId = clean(body?.recruiter_id, 80);
  const remove = body?.remove === true;
  const rec = recruitersOf(loadDb()).find((r) => r.id === recruiterId);
  if (!rec) throw new StudentsError(404, 'Recruiter not found');
  if (!remove && rec.status !== 'approved') throw new StudentsError(409, 'Only recruiters verified by TiEEdu can be given access');
  return withCollege(collegeId, async (q) => {
    const drive = await loadDrive(q, collegeId, driveId);
    if (remove) {
      await q(`UPDATE pc_drive_recruiter SET status = 'removed' WHERE college_id = $1 AND drive_id = $2 AND recruiter_id = $3`, [collegeId, drive.id, rec.id]);
    } else {
      await q(
        `INSERT INTO pc_drive_recruiter (college_id, drive_id, recruiter_id, recruiter_user_id, company, added_by) VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (college_id, drive_id, recruiter_id) DO UPDATE SET status = 'active', added_by = EXCLUDED.added_by, added_at = NOW()`,
        [collegeId, drive.id, rec.id, rec.user_id, rec.company, auth.userId]
      );
    }
    await audit(q, collegeId, 'pc_drive_recruiter', drive.id, remove ? 'removed' : 'added', `${rec.id} ${rec.company}`, auth.userId, remove ? 'Recruiter access removed' : 'Recruiter given access to consenting students');
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Student side
// ---------------------------------------------------------------------------
async function myCandidate(userId: string, driveId: string) {
  const me = await studentIdentity(userId);
  if (!me) throw new StudentsError(404, 'Your account is not linked to a college roster');
  return me;
}

export async function studentConsent(userId: string, driveId: string, allow: unknown) {
  const me = await myCandidate(userId, driveId);
  return withCollege(me.collegeId, async (q) => {
    const c = await q(
      `SELECT c.registration FROM pc_drive_candidate c JOIN pc_drive d ON d.id = c.drive_id
        WHERE c.college_id = $1 AND c.drive_id = $2 AND c.roll_no = $3 AND d.status <> 'cancelled'`,
      [me.collegeId, String(driveId).slice(0, 80), me.roll]
    );
    if (!c.rows[0]) throw new StudentsError(404, 'This drive is not open to you');
    if (c.rows[0].registration !== 'registered') throw new StudentsError(409, 'Apply for the drive first');
    const value = allow === true ? 'yes' : 'no';
    await q(`UPDATE pc_drive_candidate SET share_consent = $4, consent_at = NOW() WHERE college_id = $1 AND drive_id = $2 AND roll_no = $3`, [me.collegeId, driveId, me.roll, value]);
    if (value === 'no') await q(`DELETE FROM pc_slot_booking WHERE college_id = $1 AND drive_id = $2 AND roll_no = $3`, [me.collegeId, driveId, me.roll]);
    await audit(q, me.collegeId, 'pc_drive_candidate', driveId, 'share_consent', `${me.roll} ${value}`, `student:${userId}`, 'Student decided on sharing with the recruiter');
    return { share_consent: value };
  });
}

export async function studentBookSlot(userId: string, driveId: string, slotId: unknown) {
  const me = await myCandidate(userId, driveId);
  return withCollege(me.collegeId, async (q) => {
    const c = await q(`SELECT registration, share_consent, outcome FROM pc_drive_candidate WHERE college_id = $1 AND drive_id = $2 AND roll_no = $3`, [me.collegeId, String(driveId).slice(0, 80), me.roll]);
    const row = c.rows[0];
    if (!row || row.registration !== 'registered') throw new StudentsError(409, 'Apply for the drive first');
    if (row.share_consent !== 'yes') throw new StudentsError(409, 'Allow the company to see your profile before you book a slot');
    if (row.outcome !== 'pending') throw new StudentsError(409, 'Your result for this drive is already recorded');
    if (slotId === null || slotId === '') {
      await q(`DELETE FROM pc_slot_booking WHERE college_id = $1 AND drive_id = $2 AND roll_no = $3`, [me.collegeId, driveId, me.roll]);
      return { slot_id: null };
    }
    const s = await q(
      `SELECT s.id, s.capacity, s.starts_at,
              (SELECT COUNT(*) FROM pc_slot_booking b WHERE b.college_id = s.college_id AND b.slot_id = s.id AND b.roll_no <> $4)::int AS booked
         FROM pc_slot s WHERE s.college_id = $1 AND s.drive_id = $2 AND s.id = $3 FOR UPDATE`,
      [me.collegeId, driveId, String(slotId).slice(0, 80), me.roll]
    );
    const slot = s.rows[0];
    if (!slot) throw new StudentsError(404, 'Slot not found');
    if (new Date(slot.starts_at).getTime() < Date.now()) throw new StudentsError(409, 'That slot has already started');
    if (slot.booked >= slot.capacity) throw new StudentsError(409, 'That slot is full. Pick another one.');
    await q(
      `INSERT INTO pc_slot_booking (college_id, drive_id, roll_no, slot_id) VALUES ($1,$2,$3,$4)
       ON CONFLICT (college_id, drive_id, roll_no) DO UPDATE SET slot_id = EXCLUDED.slot_id, booked_at = NOW()`,
      [me.collegeId, driveId, me.roll, slot.id]
    );
    return { slot_id: slot.id };
  });
}

/** Extra fields for the student's drive cards: who may ask, my answer, slots. */
export async function studentRecruiterBits(collegeId: string, roll: string, driveIds: string[]) {
  if (!driveIds.length) return new Map<string, any>();
  return withCollege(collegeId, async (q) => {
    const rec = await q(`SELECT drive_id, company FROM pc_drive_recruiter WHERE college_id = $1 AND drive_id = ANY($2::text[]) AND status = 'active'`, [collegeId, driveIds]);
    const cand = await q(`SELECT drive_id, share_consent FROM pc_drive_candidate WHERE college_id = $1 AND roll_no = $2 AND drive_id = ANY($3::text[])`, [collegeId, roll, driveIds]);
    const mine = await q(`SELECT drive_id, slot_id FROM pc_slot_booking WHERE college_id = $1 AND roll_no = $2 AND drive_id = ANY($3::text[])`, [collegeId, roll, driveIds]);
    const out = new Map<string, any>();
    for (const id of driveIds) {
      const companies = [...new Set(rec.rows.filter((r: any) => r.drive_id === id).map((r: any) => r.company))];
      if (!companies.length) continue;
      const consent = cand.rows.find((c: any) => c.drive_id === id)?.share_consent ?? null;
      const slots = consent === 'yes' ? (await slotsOf(q, collegeId, id)).filter((s: any) => new Date(s.starts_at).getTime() > Date.now() - 3600000) : [];
      out.set(id, { companies, share_consent: consent, slots, my_slot: mine.rows.find((m: any) => m.drive_id === id)?.slot_id ?? null });
    }
    return out;
  });
}

// ---------------------------------------------------------------------------
// Recruiter side
// ---------------------------------------------------------------------------
/**
 * Verified (approved) recruiter only. Independent of the talent-search
 * switch: drive access is given by a college, not by open search.
 */
function recruiterOf(userId: string) {
  const r = recruitersOf(loadDb()).find((x) => x.user_id === userId);
  if (!r || r.status !== 'approved') throw new StudentsError(403, 'Only recruiters verified by TiEEdu can open placement drives');
  return r;
}

async function assignment(userId: string, driveId: string) {
  const rec = recruiterOf(userId);
  const a = await withCollege('*', (q) =>
    q(
      `SELECT r.college_id, r.recruiter_id FROM pc_drive_recruiter r
        WHERE r.drive_id = $1 AND r.recruiter_id = $2 AND r.recruiter_user_id = $3 AND r.status = 'active'`,
      [String(driveId).slice(0, 80), rec.id, userId]
    )
  );
  if (!a.rows[0]) throw new StudentsError(404, 'Drive not found');
  return { rec, collegeId: a.rows[0].college_id as string };
}

const recruiterAuth = (userId: string, collegeId: string): any => ({
  userId: `recruiter:${userId}`,
  grants: [],
  collegeId,
  grant: { role: 'tpo_officer', scopes: {} },
  permissions: new Set(['placement.drives.write', 'placement.offers.write']),
  colleges: [],
});

export async function recruiterDrives(userId: string) {
  const rec = recruiterOf(userId);
  const r = await withCollege('*', (q) =>
    q(
      `SELECT d.id, d.company, d.role, d.drive_date, d.status, d.ctc_lpa, c.name AS college, d.pool_id,
              (SELECT COUNT(*) FROM pc_drive_candidate x WHERE x.college_id = d.college_id AND x.drive_id = d.id AND x.registration = 'registered' AND x.share_consent = 'yes')::int AS candidates
         FROM pc_drive_recruiter a
         JOIN pc_drive d ON d.id = a.drive_id AND d.college_id = a.college_id
         JOIN placement_college c ON c.college_id = a.college_id
        WHERE a.recruiter_id = $1 AND a.recruiter_user_id = $2 AND a.status = 'active' AND d.status <> 'cancelled'
        ORDER BY d.drive_date DESC NULLS LAST`,
      [rec.id, userId]
    )
  );
  return { company: rec.company, drives: r.rows.map((d: any) => ({ ...d, drive_date: asDate(d.drive_date), ctc_lpa: d.ctc_lpa == null ? null : Number(d.ctc_lpa) })) };
}

export async function recruiterDrive(userId: string, driveId: string) {
  const { rec, collegeId } = await assignment(userId, driveId);
  return withCollege(collegeId, async (q) => {
    const drive = await loadDrive(q, collegeId, driveId);
    const college = (await q(`SELECT name FROM placement_college WHERE college_id = $1`, [collegeId])).rows[0]?.name || '';
    const c = await q(
      `SELECT c.roll_no, s.name, s.email, s.branch, ss.cpi::float AS cgpa, c.round_reached, c.outcome, c.offer_ctc::float AS offer_ctc, b.slot_id
         FROM pc_drive_candidate c
         JOIN placement_student s ON s.college_id = c.college_id AND s.roll_no = c.roll_no
         LEFT JOIN placement_student_season ss ON ss.college_id = c.college_id AND ss.roll_no = c.roll_no AND ss.season_id = $3
         LEFT JOIN pc_slot_booking b ON b.college_id = c.college_id AND b.drive_id = c.drive_id AND b.roll_no = c.roll_no
        WHERE c.college_id = $1 AND c.drive_id = $2 AND c.registration = 'registered' AND c.share_consent = 'yes'
        ORDER BY s.name`,
      [collegeId, drive.id, drive.season_id]
    );
    const rolls = c.rows.map((x: any) => x.roll_no);
    const lv = rolls.length
      ? await q(`SELECT roll_no, skill_id, level, proctored FROM placement_skill_level WHERE college_id = $1 AND roll_no = ANY($2::text[]) AND level >= 1 ORDER BY level DESC`, [collegeId, rolls])
      : { rows: [] as any[] };
    const skills = new Map<string, { id: string; name: string; level: number; proctored: boolean }[]>();
    for (const l of lv.rows) {
      const list = skills.get(l.roll_no) || [];
      if (list.length < 8) list.push({ id: l.skill_id, name: SKILL_BY_ID.get(l.skill_id)?.name || l.skill_id, level: Number(l.level), proctored: Number(l.proctored) > 0 });
      skills.set(l.roll_no, list);
    }
    if (rolls.length) {
      await q(`INSERT INTO placement_view_log (college_id, user_id, roll_no, kind, field) VALUES ($1,$2,NULL,'list',$3)`, [collegeId, `recruiter:${userId}`, `drive ${drive.id}: ${rolls.length} students`]);
    }
    const fb = await q(`SELECT rating, gaps, note FROM pc_recruiter_feedback WHERE college_id = $1 AND drive_id = $2 AND recruiter_id = $3`, [collegeId, drive.id, rec.id]);
    const f = fb.rows[0];
    return {
      drive: { id: drive.id, company: drive.company, role: drive.role, drive_date: drive.drive_date, status: drive.status, rounds: drive.rounds, ctc_lpa: drive.ctc_lpa, college },
      consent: await consentCounts(q, collegeId, drive.id),
      candidates: c.rows.map((x: any) => ({ ...x, skills: skills.get(x.roll_no) || [] })),
      slots: await slotsOf(q, collegeId, drive.id),
      feedback: f ? { rating: f.rating, gaps: typeof f.gaps === 'string' ? JSON.parse(f.gaps) : f.gaps, note: f.note } : null,
    };
  });
}

async function consentedRolls(q: TenantQuery, collegeId: string, driveId: string, asked: string[]) {
  const r = await q(
    `SELECT roll_no FROM pc_drive_candidate WHERE college_id = $1 AND drive_id = $2 AND roll_no = ANY($3::text[]) AND registration = 'registered' AND share_consent = 'yes'`,
    [collegeId, driveId, asked]
  );
  return r.rows.map((x: any) => x.roll_no as string);
}

export async function recruiterRound(userId: string, driveId: string, body: any) {
  const { collegeId } = await assignment(userId, driveId);
  const by = `recruiter:${userId}`;
  return withCollege(collegeId, async (q) => {
    const drive = await loadDrive(q, collegeId, driveId);
    const round = Number(body?.round);
    if (!Number.isInteger(round) || round < 1 || round > drive.rounds.length) throw new StudentsError(400, `Round must be 1–${drive.rounds.length}`);
    const ok = await consentedRolls(q, collegeId, drive.id, parseRolls(body?.cleared));
    const up = await q(
      `UPDATE pc_drive_candidate SET round_reached = $4, updated_by = $5, updated_at = NOW()
        WHERE college_id = $1 AND drive_id = $2 AND roll_no = ANY($3::text[]) AND outcome = 'pending' AND round_reached = $4 - 1
        RETURNING roll_no`,
      [collegeId, drive.id, ok, round, by]
    );
    let rejected = 0;
    if (body?.reject_rest === true) {
      // Only students the recruiter can see; others stay with the college.
      const rj = await q(
        `UPDATE pc_drive_candidate SET outcome = 'rejected', updated_by = $3, updated_at = NOW()
          WHERE college_id = $1 AND drive_id = $2 AND registration = 'registered' AND share_consent = 'yes' AND outcome = 'pending' AND round_reached = $4 - 1
          RETURNING roll_no`,
        [collegeId, drive.id, by, round]
      );
      rejected = rj.rows.length;
    }
    await audit(q, collegeId, 'pc_drive_candidate', drive.id, `round_${round}`, JSON.stringify({ cleared: up.rows.map((x: any) => x.roll_no), rejected }), by, `Round ${round} results from the recruiter`);
    return { cleared: up.rows.length, rejected };
  });
}

export async function recruiterOffers(userId: string, driveId: string, body: any) {
  const { collegeId } = await assignment(userId, driveId);
  const ok = await withCollege(collegeId, (q) => consentedRolls(q, collegeId, String(driveId).slice(0, 80), parseRolls(body?.rolls)));
  if (!ok.length) throw new StudentsError(400, 'None of those roll numbers are on your list');
  return recordOffers(recruiterAuth(userId, collegeId), driveId, { rolls: ok.join(' '), ctc_lpa: body?.ctc_lpa });
}

export async function recruiterSlots(userId: string, driveId: string, body: any) {
  const { collegeId } = await assignment(userId, driveId);
  const by = `recruiter:${userId}`;
  return withCollege(collegeId, async (q) => {
    const drive = await loadDrive(q, collegeId, driveId);
    if (body?.delete) {
      await q(`DELETE FROM pc_slot WHERE college_id = $1 AND drive_id = $2 AND id = $3`, [collegeId, drive.id, String(body.delete).slice(0, 80)]);
      return { slots: await slotsOf(q, collegeId, drive.id) };
    }
    const starts = new Date(String(body?.starts_at || ''));
    if (Number.isNaN(starts.getTime())) throw new StudentsError(400, 'Give a start time');
    if (starts.getTime() < Date.now()) throw new StudentsError(400, 'The start time is in the past');
    const count = Math.max(1, Math.min(40, Number(body?.count) || 1));
    const minutes = Math.max(5, Math.min(480, Number(body?.minutes) || 30));
    const capacity = Math.max(1, Math.min(500, Number(body?.capacity) || 1));
    const place = clean(body?.place, 160);
    for (let i = 0; i < count; i++) {
      await q(`INSERT INTO pc_slot (college_id, drive_id, starts_at, minutes, capacity, place, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [
        collegeId,
        drive.id,
        new Date(starts.getTime() + i * minutes * 60000).toISOString(),
        minutes,
        capacity,
        place,
        by,
      ]);
    }
    await audit(q, collegeId, 'pc_slot', drive.id, 'created', JSON.stringify({ count, minutes, capacity, place, starts: starts.toISOString() }), by, 'Interview slots opened by the recruiter');
    return { slots: await slotsOf(q, collegeId, drive.id) };
  });
}

export async function recruiterFeedback(userId: string, driveId: string, body: any) {
  const { rec, collegeId } = await assignment(userId, driveId);
  const rating = Number(body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new StudentsError(400, 'Rate the batch from 1 to 5');
  const gaps = [...new Set((Array.isArray(body?.gaps) ? body.gaps : []).filter((g: unknown) => typeof g === 'string' && SKILL_BY_ID.has(g)))].slice(0, 8);
  const note = clean(body?.note, 600) || null;
  return withCollege(collegeId, async (q) => {
    const drive = await loadDrive(q, collegeId, driveId);
    await q(
      `INSERT INTO pc_recruiter_feedback (college_id, drive_id, recruiter_id, rating, gaps, note) VALUES ($1,$2,$3,$4,$5::jsonb,$6)
       ON CONFLICT (college_id, drive_id, recruiter_id) DO UPDATE SET rating = EXCLUDED.rating, gaps = EXCLUDED.gaps, note = EXCLUDED.note, updated_at = NOW()`,
      [collegeId, drive.id, rec.id, rating, JSON.stringify(gaps), note]
    );
    return { rating, gaps, note };
  });
}

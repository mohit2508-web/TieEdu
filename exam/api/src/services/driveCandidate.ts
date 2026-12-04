import type { Db, Queryable } from '../db/db';
import { appendAudit } from '../audit/ledger';
import { sha256 } from '../lib/crypto';
import { consentText, eligibilityProblems, newAdmitCode, registrationProblem, type ProfileFacts } from '../drives/rules';
import { driveView, type DriveRow } from './drives';
import { candidateResults } from './results';
import { HttpError, bad, conflict, forbidden, notFound } from './context';

/**
 * Hiring drives, candidate side (TIEEDU_EXAM_PORTAL_PLAN.md §4.3, §4.5):
 * browse open drives, see eligibility with reasons, register (with explicit
 * consent to share the profile with that organisation), book a slot,
 * withdraw, and the admit card.
 */

const LOBBY_MINUTES = 30;

const PUBLIC_DRIVE_SQL = `SELECT d.*, o.name AS org_name, o.slug AS org_slug FROM ex_drive d JOIN ex_org o ON o.org_id = d.org_id
  WHERE d.status = 'open' AND o.status = 'verified'`;

type PublicDriveRow = DriveRow & { org_name: string; org_slug: string };

const publicView = (d: PublicDriveRow) => {
  const v = driveView(d);
  return {
    driveId: v.drive_id, slug: v.slug, title: v.title, roleTitle: v.role_title, description: v.description, location: v.location, ctc: v.ctc_text,
    orgName: d.org_name, orgSlug: d.org_slug, visibility: v.visibility,
    eligibility: { batch_years: v.batch_years, degrees: v.degrees, branches: v.branches, colleges: v.colleges.length ? `${v.colleges.length} colleges` : null, min_cgpa: v.min_cgpa, max_backlogs: v.max_backlogs },
    registrationOpensAt: v.registration_opens_at, registrationClosesAt: v.registration_closes_at,
  };
};

export async function publicDrives(db: Db, now: Date, f: { org?: unknown; q?: unknown }) {
  const params: unknown[] = [now];
  let sql = `${PUBLIC_DRIVE_SQL} AND d.visibility = 'public' AND d.registration_closes_at > $1`;
  if (typeof f.org === 'string' && f.org) {
    params.push(f.org);
    sql += ` AND o.slug = $${params.length}`;
  }
  if (typeof f.q === 'string' && f.q.trim()) {
    params.push(`%${f.q.trim().toLowerCase().slice(0, 60)}%`);
    sql += ` AND (LOWER(d.title) LIKE $${params.length} OR LOWER(d.role_title) LIKE $${params.length} OR LOWER(o.name) LIKE $${params.length} OR LOWER(d.location) LIKE $${params.length})`;
  }
  const rows = (await db.query<PublicDriveRow>(`${sql} ORDER BY d.registration_closes_at LIMIT 200`, params)).rows;
  return rows.map(publicView);
}

async function loadOpenDrive(q: Queryable, slug: string, lock = false): Promise<PublicDriveRow> {
  const d = (await q.query<PublicDriveRow>(`${PUBLIC_DRIVE_SQL} AND d.slug = $1${lock ? ' FOR UPDATE OF d' : ''}`, [String(slug).slice(0, 100)])).rows[0];
  if (!d) throw notFound('Drive not found or no longer open.');
  return d;
}

/** Public detail (invite-only drives show only to people with an invite link or already registered). */
export async function publicDrive(db: Db, slug: string, invite: string | null) {
  const d = await loadOpenDrive(db, slug);
  if (d.visibility === 'invite_only' && !(invite && (await db.query('SELECT 1 FROM ex_drive_invite WHERE drive_id = $1 AND token_hash = $2', [d.drive_id, sha256(invite)])).rows.length)) {
    throw notFound('Drive not found or no longer open.');
  }
  const rounds = (await db.query<{ seq: number; title: string; kind: string }>('SELECT seq, title, kind FROM ex_drive_round WHERE drive_id = $1 ORDER BY seq', [d.drive_id])).rows;
  return { ...publicView(d), rounds };
}

async function profileOf(q: Queryable, candidateId: string): Promise<ProfileFacts | null> {
  const p = (await q.query<{ college: string; degree: string; branch: string; batch_year: number | null; cgpa: string | null; backlogs: number | null }>('SELECT college, degree, branch, batch_year, cgpa, backlogs FROM ex_candidate_profile WHERE candidate_id = $1', [candidateId])).rows[0];
  return p ? { ...p, cgpa: p.cgpa === null ? null : Number(p.cgpa) } : null;
}

/** Everything the drive page shows a signed-in candidate. */
export async function myDrive(db: Db, candidateId: string, slug: string, invite: string | null, now: Date) {
  const d = (await db.query<PublicDriveRow>(`SELECT d.*, o.name AS org_name, o.slug AS org_slug FROM ex_drive d JOIN ex_org o ON o.org_id = d.org_id WHERE d.slug = $1`, [slug])).rows[0];
  if (!d) throw notFound('Drive not found.');
  const reg = (await db.query<{ status: string; created_at: Date }>('SELECT status, created_at FROM ex_drive_registration WHERE drive_id = $1 AND candidate_id = $2', [d.drive_id, candidateId])).rows[0];
  if (!reg && (d.status !== 'open' || d.visibility === 'invite_only')) {
    const ok = d.status === 'open' && invite && (await db.query('SELECT 1 FROM ex_drive_invite WHERE drive_id = $1 AND token_hash = $2', [d.drive_id, sha256(invite)])).rows.length;
    if (!ok) throw notFound('Drive not found or no longer open.');
  }
  const v = driveView(d);
  const profile = await profileOf(db, candidateId);
  const rounds = (await db.query<{ round_id: string; seq: number; title: string; kind: string }>('SELECT round_id, seq, title, kind FROM ex_drive_round WHERE drive_id = $1 ORDER BY seq', [d.drive_id])).rows;
  const mine = (await db.query<{ round_id: string; status: string; slot_id: string | null; admit_code: string | null }>(`SELECT round_id, status, slot_id, admit_code FROM ex_round_candidate WHERE candidate_id = $1 AND round_id = ANY($2)`, [candidateId, rounds.map((r) => r.round_id)])).rows;
  const slots = (await db.query<{ slot_id: string; round_id: string; sitting_id: string; starts_at: Date; capacity: number; booked: string; duration_minutes: number; attempt_status: string | null; attempt_id: string | null }>(
    `SELECT s.slot_id, s.round_id, s.sitting_id, s.starts_at, s.capacity, t.duration_minutes,
       (SELECT COUNT(*)::INT FROM ex_round_candidate rc WHERE rc.slot_id = s.slot_id) AS booked,
       (SELECT a.status FROM ex_attempt a WHERE a.sitting_id = s.sitting_id AND a.candidate_id = $2) AS attempt_status,
       (SELECT a.attempt_id FROM ex_attempt a WHERE a.sitting_id = s.sitting_id AND a.candidate_id = $2) AS attempt_id
     FROM ex_drive_slot s JOIN ex_sitting t ON t.sitting_id = s.sitting_id WHERE s.round_id = ANY($1) AND t.status = 'scheduled' ORDER BY s.starts_at`,
    [rounds.map((r) => r.round_id), candidateId]
  )).rows;
  const results = await candidateResults(db, candidateId, rounds.map((r) => r.round_id));
  return {
    drive: { ...publicView(d), status: v.status, statusReason: v.status_reason },
    registration: reg ? { status: reg.status, at: reg.created_at } : null,
    canRegister: !reg ? registrationProblem(v, now) : 'You have already registered.',
    eligibilityProblems: eligibilityProblems(v, profile),
    consent: consentText(d.org_name),
    rounds: rounds.map((r) => {
      const m = mine.find((x) => x.round_id === r.round_id);
      return {
        roundId: r.round_id, seq: r.seq, title: r.title, kind: r.kind,
        status: m?.status ?? 'locked',
        admitCode: m?.admit_code ?? null,
        slotId: m?.slot_id ?? null,
        result: results.find((x) => x.roundId === r.round_id) ?? null,
        slots: slots.filter((s) => s.round_id === r.round_id).map((s) => ({
          slotId: s.slot_id, sittingId: s.sitting_id, startsAt: s.starts_at, minutes: s.duration_minutes, seatsLeft: Math.max(0, s.capacity - Number(s.booked)),
          bookingClosed: now.getTime() >= new Date(s.starts_at).getTime() - LOBBY_MINUTES * 60_000,
          attemptStatus: s.attempt_status, attemptId: s.attempt_id,
        })),
      };
    }),
  };
}

const cAudit = (q: Queryable, candidateId: string, action: string, driveId: string, detail: Record<string, unknown>, now: Date, ip: string | null) =>
  appendAudit(q, { actor_type: 'candidate', actor_id: candidateId, action, target_type: 'drive', target_id: driveId, detail, ip }, now);

export async function register(db: Db, candidateId: string, slug: string, raw: { consent?: unknown; invite?: unknown }, now: Date, ip: string | null) {
  if (raw.consent !== true) throw bad('Tick the box to agree to share your profile with this organisation.');
  return db.tx(async (q) => {
    const d = await loadOpenDrive(q, slug, true);
    const v = driveView(d);
    const why = registrationProblem(v, now);
    if (why) throw conflict(why);
    if ((await q.query('SELECT 1 FROM ex_drive_registration WHERE drive_id = $1 AND candidate_id = $2', [d.drive_id, candidateId])).rows.length) throw conflict('You have already registered (or withdrew from) this drive.');
    const cand = (await q.query<{ email: string; name: string; phone: string | null; exam_id: string }>('SELECT email, name, phone, exam_id FROM ex_candidate WHERE candidate_id = $1', [candidateId])).rows[0];
    let source: 'public' | 'invite' = 'public';
    if (typeof raw.invite === 'string' && raw.invite) {
      const inv = (await q.query<{ invite_id: string; email: string; used_by: string | null }>('SELECT invite_id, email, used_by FROM ex_drive_invite WHERE drive_id = $1 AND token_hash = $2 FOR UPDATE', [d.drive_id, sha256(raw.invite)])).rows[0];
      if (!inv) throw forbidden('This invite link is not valid for this drive.');
      if (inv.email !== cand.email) throw forbidden(`This invite was sent to ${inv.email}. Sign in with that email to use it.`);
      if (inv.used_by && inv.used_by !== candidateId) throw forbidden('This invite has already been used.');
      await q.query('UPDATE ex_drive_invite SET used_by = $1, used_at = $2 WHERE invite_id = $3', [candidateId, now, inv.invite_id]);
      source = 'invite';
    } else if (v.visibility === 'invite_only') {
      throw forbidden('This drive is by invitation only.');
    }
    const profile = await profileOf(q, candidateId);
    const problems = eligibilityProblems(v, profile);
    if (problems.length) throw new HttpError(409, `You are not eligible: ${problems.join(' ')}`, 'ineligible');
    if (v.capacity !== null) {
      const n = Number((await q.query<{ n: string }>(`SELECT COUNT(*)::INT AS n FROM ex_drive_registration WHERE drive_id = $1 AND status = 'registered'`, [d.drive_id])).rows[0].n);
      if (n >= v.capacity) throw conflict('This drive is full.');
    }
    const consent = consentText(d.org_name);
    await q.query(`INSERT INTO ex_drive_registration (drive_id, candidate_id, status, source, profile, consent_text, created_at, updated_at) VALUES ($1,$2,'registered',$3,$4,$5,$6,$6)`, [
      d.drive_id, candidateId, source, JSON.stringify({ ...profile, name: cand.name, email: cand.email, phone: cand.phone, exam_id: cand.exam_id }), consent, now,
    ]);
    const first = (await q.query<{ round_id: string }>('SELECT round_id FROM ex_drive_round WHERE drive_id = $1 ORDER BY seq LIMIT 1', [d.drive_id])).rows[0];
    if (first) await q.query(`INSERT INTO ex_round_candidate (round_id, candidate_id, status, created_at, updated_at) VALUES ($1,$2,'eligible',$3,$3)`, [first.round_id, candidateId, now]);
    await cAudit(q, candidateId, 'drive.registered', d.drive_id, { source, consent_hash: sha256(consent) }, now, ip);
    return { registered: true };
  });
}

/** Seats are checked under a lock on the slot, so two people cannot take the last seat. */
export async function bookSlot(db: Db, candidateId: string, roundId: string, slotId: string, now: Date, ip: string | null) {
  return db.tx(async (q) => {
    const rc = (await q.query<{ status: string; slot_id: string | null; admit_code: string | null }>('SELECT status, slot_id, admit_code FROM ex_round_candidate WHERE round_id = $1 AND candidate_id = $2 FOR UPDATE', [roundId, candidateId])).rows[0];
    if (!rc || !['eligible', 'booked'].includes(rc.status)) throw forbidden('This round is not open for you.');
    const r = (await q.query<{ drive_id: string; status: string }>('SELECT r.drive_id, d.status FROM ex_drive_round r JOIN ex_drive d ON d.drive_id = r.drive_id WHERE r.round_id = $1', [roundId])).rows[0];
    if (r.status !== 'open' && r.status !== 'closed') throw conflict('This drive is not running.');
    if ((await q.query(`SELECT 1 FROM ex_drive_registration WHERE drive_id = $1 AND candidate_id = $2 AND status = 'registered'`, [r.drive_id, candidateId])).rows.length === 0) throw forbidden('You are not registered for this drive.');
    const slot = (await q.query<{ slot_id: string; round_id: string; sitting_id: string; starts_at: Date; capacity: number }>('SELECT * FROM ex_drive_slot WHERE slot_id = $1 FOR UPDATE', [slotId])).rows[0];
    if (!slot || slot.round_id !== roundId) throw notFound('Slot not found.');
    const sitting = (await q.query<{ status: string }>('SELECT status FROM ex_sitting WHERE sitting_id = $1', [slot.sitting_id])).rows[0];
    if (sitting?.status !== 'scheduled') throw conflict('This slot was cancelled.');
    if (now.getTime() >= new Date(slot.starts_at).getTime() - LOBBY_MINUTES * 60_000) throw conflict('Booking for this slot has closed.');
    if (rc.slot_id === slotId) return { slotId, admitCode: rc.admit_code };
    const booked = Number((await q.query<{ n: string }>('SELECT COUNT(*)::INT AS n FROM ex_round_candidate WHERE slot_id = $1', [slotId])).rows[0].n);
    if (booked >= slot.capacity) throw conflict('This slot is full. Pick another.');
    if (rc.slot_id) {
      const old = (await q.query<{ sitting_id: string; starts_at: Date }>('SELECT sitting_id, starts_at FROM ex_drive_slot WHERE slot_id = $1', [rc.slot_id])).rows[0];
      if (now.getTime() >= new Date(old.starts_at).getTime() - LOBBY_MINUTES * 60_000) throw conflict('Your current slot is about to start; it can no longer be changed.');
      if ((await q.query('SELECT 1 FROM ex_attempt WHERE sitting_id = $1 AND candidate_id = $2', [old.sitting_id, candidateId])).rows.length) throw conflict('You already opened the exam in your current slot.');
      await q.query('DELETE FROM ex_sitting_candidate WHERE sitting_id = $1 AND candidate_id = $2', [old.sitting_id, candidateId]);
    }
    await q.query(`INSERT INTO ex_sitting_candidate (sitting_id, candidate_id, added_by, created_at) VALUES ($1,$2,'drive',$3) ON CONFLICT DO NOTHING`, [slot.sitting_id, candidateId, now]);
    const admit = rc.admit_code || newAdmitCode();
    await q.query(`UPDATE ex_round_candidate SET slot_id = $1, status = 'booked', admit_code = $2, updated_at = $3 WHERE round_id = $4 AND candidate_id = $5`, [slotId, admit, now, roundId, candidateId]);
    await cAudit(q, candidateId, rc.slot_id ? 'drive.slot_changed' : 'drive.slot_booked', r.drive_id, { round_id: roundId, slot_id: slotId, from: rc.slot_id }, now, ip);
    return { slotId, admitCode: admit };
  });
}

export async function withdraw(db: Db, candidateId: string, slug: string, now: Date, ip: string | null) {
  return db.tx(async (q) => {
    const d = (await q.query<{ drive_id: string }>('SELECT drive_id FROM ex_drive WHERE slug = $1', [slug])).rows[0];
    if (!d) throw notFound('Drive not found.');
    const reg = (await q.query<{ status: string }>('SELECT status FROM ex_drive_registration WHERE drive_id = $1 AND candidate_id = $2 FOR UPDATE', [d.drive_id, candidateId])).rows[0];
    if (!reg || reg.status !== 'registered') throw conflict('You are not registered for this drive.');
    const sittings = (await q.query<{ sitting_id: string }>(`SELECT s.sitting_id FROM ex_drive_slot s JOIN ex_drive_round r ON r.round_id = s.round_id WHERE r.drive_id = $1`, [d.drive_id])).rows.map((x) => x.sitting_id);
    if (sittings.length && (await q.query(`SELECT 1 FROM ex_attempt WHERE candidate_id = $1 AND sitting_id = ANY($2) AND status <> 'lobby'`, [candidateId, sittings])).rows.length) {
      throw conflict('You have already taken an exam in this drive, so you cannot withdraw now.');
    }
    if (sittings.length) await q.query('DELETE FROM ex_sitting_candidate WHERE candidate_id = $1 AND sitting_id = ANY($2) AND NOT EXISTS (SELECT 1 FROM ex_attempt a WHERE a.sitting_id = ex_sitting_candidate.sitting_id AND a.candidate_id = $1)', [candidateId, sittings]);
    await q.query(`UPDATE ex_drive_registration SET status = 'withdrawn', updated_at = $1 WHERE drive_id = $2 AND candidate_id = $3`, [now, d.drive_id, candidateId]);
    await q.query(`UPDATE ex_round_candidate SET status = 'withdrawn', slot_id = NULL, updated_at = $1 WHERE candidate_id = $2 AND round_id IN (SELECT round_id FROM ex_drive_round WHERE drive_id = $3)`, [now, candidateId, d.drive_id]);
    await cAudit(q, candidateId, 'drive.withdrawn', d.drive_id, {}, now, ip);
    return { status: 'withdrawn' };
  });
}

interface AdmitRow { admit_code: string; status: string; name: string; exam_id: string; drive_title: string; org_name: string; round_title: string; starts_at: Date; duration_minutes: number; level: string; candidate_id: string }

const ADMIT_SQL = `SELECT rc.admit_code, rc.status, rc.candidate_id, c.name, c.exam_id, d.title AS drive_title, o.name AS org_name, r.title AS round_title, s.starts_at, t.duration_minutes, t.level
  FROM ex_round_candidate rc JOIN ex_candidate c ON c.candidate_id = rc.candidate_id JOIN ex_drive_round r ON r.round_id = rc.round_id JOIN ex_drive d ON d.drive_id = r.drive_id
  JOIN ex_org o ON o.org_id = d.org_id JOIN ex_drive_slot s ON s.slot_id = rc.slot_id JOIN ex_sitting t ON t.sitting_id = s.sitting_id`;

export async function admitCard(db: Db, candidateId: string, roundId: string) {
  const a = (await db.query<AdmitRow>(`${ADMIT_SQL} WHERE rc.round_id = $1 AND rc.candidate_id = $2`, [roundId, candidateId])).rows[0];
  if (!a) throw notFound('Book a slot first; the admit card appears after booking.');
  return {
    code: a.admit_code, name: a.name, examId: a.exam_id, drive: a.drive_title, org: a.org_name, round: a.round_title,
    startsAt: a.starts_at, lobbyOpensAt: new Date(new Date(a.starts_at).getTime() - LOBBY_MINUTES * 60_000), minutes: a.duration_minutes, level: a.level, status: a.status,
  };
}

/** Anyone holding an admit card can check it is genuine; personal details are masked. */
export async function verifyAdmit(db: Db, code: string) {
  const a = (await db.query<AdmitRow>(`${ADMIT_SQL} WHERE rc.admit_code = $1`, [String(code).toUpperCase().slice(0, 20)])).rows[0];
  if (!a) throw notFound('No admit card has this code.');
  const mask = (s: string) => s.split(' ').map((w) => (w.length <= 1 ? w : `${w[0]}${'•'.repeat(Math.min(6, w.length - 1))}`)).join(' ');
  return { valid: a.status !== 'withdrawn', name: mask(a.name), examId: `${a.exam_id.slice(0, 5)}••${a.exam_id.slice(-2)}`, drive: a.drive_title, org: a.org_name, round: a.round_title, startsAt: a.starts_at };
}

export async function myDrives(db: Db, candidateId: string) {
  return (await db.query<{ slug: string; title: string; org_name: string; status: string; drive_status: string }>(
    `SELECT d.slug, d.title, o.name AS org_name, r.status, d.status AS drive_status FROM ex_drive_registration r JOIN ex_drive d ON d.drive_id = r.drive_id JOIN ex_org o ON o.org_id = d.org_id WHERE r.candidate_id = $1 ORDER BY r.created_at DESC`, [candidateId]
  )).rows;
}

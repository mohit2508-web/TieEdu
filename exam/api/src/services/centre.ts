import type { Db, Queryable } from '../db/db';
import { newId } from '../lib/crypto';
import { can } from '../auth/permissions';
import { QR_PREFIX, allocate, checkinCode, cleanNetworks, ipAllowed, isSeat, readCode, usableSeats } from '../centre/rules';
import { hasOrgAccess } from './access';
import { TIEEDU_ORG } from './content';
import { HttpError, audit, bad, conflict, forbidden, notFound, requirePerm, staffNames, str, type StaffCtx } from './context';

/**
 * TiEEdu Exam E5b: test centres, L4 (TIEEDU_EXAM_PORTAL_PLAN.md §7.1, E5).
 *
 * - A centre (a college lab) has a seat layout and the lab's network addresses.
 * - An L4 sitting takes place in one centre. Seats are shuffled so people who
 *   registered together do not sit together; "spacing" leaves every other seat empty.
 * - At the door an invigilator scans the candidate's QR code (or types the
 *   8-character code), checks a photo ID and checks them in. The exam does not
 *   open for anyone who was not checked in.
 * - The exam opens and answers are saved only from the lab's network.
 * - What invigilators write down about a candidate becomes a flag for the
 *   integrity review.
 */

interface Centre { centre_id: string; name: string; city: string; address: string; contact: string | null; seat_rows: number; seat_cols: number; blocked_seats: string[] | string; networks: string[] | string; status: string }
const arr = (v: string[] | string): string[] => (typeof v === 'string' ? JSON.parse(v) : v) || [];
const publicCentre = (c: Centre) => ({ centreId: c.centre_id, name: c.name, city: c.city, address: c.address, contact: c.contact, rows: Number(c.seat_rows), cols: Number(c.seat_cols), blocked: arr(c.blocked_seats), networks: arr(c.networks), status: c.status });

// ---------------------------------------------------------------------------
// Centres (exam team)
// ---------------------------------------------------------------------------

function readCentre(raw: Record<string, unknown>) {
  const name = str(raw.name, 120);
  const city = str(raw.city, 60);
  const address = str(raw.address, 400);
  const contact = str(raw.contact, 200) || null;
  const rows = Math.round(Number(raw.rows));
  const cols = Math.round(Number(raw.cols));
  if (name.length < 3) throw bad('Give the centre a name.');
  if (city.length < 2 || address.length < 10) throw bad('Write the city and the full address (candidates use it to find the lab).');
  if (!Number.isInteger(rows) || rows < 1 || rows > 40 || !Number.isInteger(cols) || cols < 1 || cols > 40) throw bad('Seats: 1 to 40 rows and 1 to 40 per row.');
  const blockedList = (Array.isArray(raw.blocked) ? raw.blocked : String(raw.blocked ?? '').split(/[\s,]+/)).map((x) => String(x).trim().toUpperCase()).filter(Boolean);
  const wrong = blockedList.filter((s) => !isSeat(rows, cols, s));
  if (wrong.length) throw bad(`These seats are not in the layout: ${wrong.join(', ')}.`);
  const nets = cleanNetworks((Array.isArray(raw.networks) ? raw.networks : String(raw.networks ?? '').split(/[\s,]+/)).map(String));
  if (nets.bad.length) throw bad(`Not a network address: ${nets.bad.join(', ')}. Use forms like 103.21.4.0/24 or 103.21.4.7.`);
  return { name, city, address, contact, rows, cols, blocked: [...new Set(blockedList)], networks: nets.ok };
}

export async function listCentres(db: Db, ctx: StaffCtx) {
  requirePerm(ctx, 'ex.centre.manage');
  return { centres: (await db.query<Centre>(`SELECT * FROM ex_centre ORDER BY status, city, name`)).rows.map((c) => ({ ...publicCentre(c), seats: usableSeats(Number(c.seat_rows), Number(c.seat_cols), arr(c.blocked_seats), false).length })) };
}

export async function createCentre(db: Db, ctx: StaffCtx, raw: Record<string, unknown>) {
  requirePerm(ctx, 'ex.centre.manage');
  const c = readCentre(raw);
  const id = newId();
  return db.tx(async (q) => {
    await q.query(
      `INSERT INTO ex_centre (centre_id, name, city, address, contact, seat_rows, seat_cols, blocked_seats, networks, created_by, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11)`,
      [id, c.name, c.city, c.address, c.contact, c.rows, c.cols, JSON.stringify(c.blocked), JSON.stringify(c.networks), ctx.staffId, ctx.now]
    );
    await audit(q, ctx, { action: 'centre.created', target_type: 'centre', target_id: id, detail: { name: c.name, seats: usableSeats(c.rows, c.cols, c.blocked, false).length, networks: c.networks } });
    return { centreId: id };
  });
}

export async function updateCentre(db: Db, ctx: StaffCtx, centreId: string, raw: Record<string, unknown>) {
  requirePerm(ctx, 'ex.centre.manage');
  const c = readCentre(raw);
  const status = raw.status === 'archived' ? 'archived' : 'active';
  return db.tx(async (q) => {
    const cur = (await q.query<Centre>('SELECT * FROM ex_centre WHERE centre_id = $1 FOR UPDATE', [centreId])).rows[0];
    if (!cur) throw notFound('Centre not found.');
    // Seats already given out must stay in the layout.
    const taken = (await q.query<{ seat: string }>(`SELECT e.seat FROM ex_seat e JOIN ex_sitting s ON s.sitting_id = e.sitting_id WHERE s.centre_id = $1 AND s.closes_at > $2`, [centreId, ctx.now])).rows.map((r) => r.seat);
    const lost = taken.filter((s) => !isSeat(c.rows, c.cols, s) || c.blocked.includes(s));
    if (lost.length) throw conflict(`Seats ${lost.slice(0, 5).join(', ')} are given to candidates of an upcoming exam. Move them first.`);
    await q.query(
      `UPDATE ex_centre SET name = $1, city = $2, address = $3, contact = $4, seat_rows = $5, seat_cols = $6, blocked_seats = $7, networks = $8, status = $9, updated_at = $10 WHERE centre_id = $11`,
      [c.name, c.city, c.address, c.contact, c.rows, c.cols, JSON.stringify(c.blocked), JSON.stringify(c.networks), status, ctx.now, centreId]
    );
    await audit(q, ctx, { action: 'centre.updated', target_type: 'centre', target_id: centreId, detail: { networks: c.networks, blocked: c.blocked.length, status } });
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Seats for one sitting
// ---------------------------------------------------------------------------

interface SittingC { sitting_id: string; org_id: string; level: string; title: string; seed: string; seat_spacing: boolean; centre_seb: boolean; centre_id: string | null; opens_at: Date; closes_at: Date; status: string }

async function sittingCentre(q: Queryable, ctx: StaffCtx | null, sittingId: string) {
  const s = (await q.query<SittingC>('SELECT sitting_id, org_id, level, title, seed, seat_spacing, centre_seb, centre_id, opens_at, closes_at, status FROM ex_sitting WHERE sitting_id = $1', [sittingId])).rows[0];
  if (!s) throw notFound('Exam not found.');
  if (s.level !== 'L4' || !s.centre_id) throw bad('This exam does not take place in a test centre.');
  if (ctx && s.org_id !== TIEEDU_ORG && !(await hasOrgAccess(q, ctx.staffId, s.org_id, 'org_manage', ctx.now))) throw forbidden('Ask for access to this organisation first.');
  const c = (await q.query<Centre>('SELECT * FROM ex_centre WHERE centre_id = $1', [s.centre_id])).rows[0];
  return { s, c };
}

export async function allocateSeats(db: Db, ctx: StaffCtx, sittingId: string) {
  requirePerm(ctx, 'ex.centre.manage');
  return db.tx(async (q) => {
    const { s, c } = await sittingCentre(q, ctx, sittingId);
    await q.query('SELECT 1 FROM ex_sitting WHERE sitting_id = $1 FOR UPDATE', [sittingId]);
    const roster = (await q.query<{ candidate_id: string }>('SELECT candidate_id FROM ex_sitting_candidate WHERE sitting_id = $1 ORDER BY candidate_id', [sittingId])).rows.map((r) => r.candidate_id);
    const have = (await q.query<{ candidate_id: string; seat: string }>('SELECT candidate_id, seat FROM ex_seat WHERE sitting_id = $1', [sittingId])).rows;
    const seated = new Set(have.map((h) => h.candidate_id));
    const taken = new Set(have.map((h) => h.seat));
    const todo = roster.filter((id) => !seated.has(id));
    const free = usableSeats(Number(c.seat_rows), Number(c.seat_cols), arr(c.blocked_seats), s.seat_spacing).filter((x) => !taken.has(x));
    if (todo.length > free.length) throw conflict(`${todo.length} candidates need a seat but only ${free.length} seats are free${s.seat_spacing ? ' with spacing on' : ''}. Remove candidates, unblock seats, turn spacing off, or use a second centre.`);
    const map = allocate(todo, free, Number(s.seed) ^ have.length);
    const codes = new Set((await q.query<{ checkin_code: string }>('SELECT checkin_code FROM ex_seat WHERE sitting_id = $1', [sittingId])).rows.map((r) => r.checkin_code));
    for (const [cand, seat] of map) {
      let code = checkinCode();
      while (codes.has(code)) code = checkinCode();
      codes.add(code);
      await q.query('INSERT INTO ex_seat (sitting_id, candidate_id, seat, checkin_code) VALUES ($1,$2,$3,$4)', [sittingId, cand, seat, code]);
    }
    await audit(q, ctx, { action: 'centre.seats_allocated', target_type: 'sitting', target_id: sittingId, detail: { new: map.size, total: have.length + map.size, spacing: s.seat_spacing } });
    return { allocated: map.size, total: have.length + map.size, free: free.length - map.size };
  });
}

/** The invigilator's view: layout, who sits where, live status, notes. */
export async function centreView(db: Db, ctx: StaffCtx, sittingId: string) {
  requirePerm(ctx, 'ex.centre.invigilate');
  const { s, c } = await sittingCentre(db, ctx, sittingId);
  const seats = (await db.query<{ candidate_id: string; seat: string; checkin_code: string; checked_in_at: Date | null; checked_in_by: string | null; absent_at: Date | null; name: string; exam_id: string; status: string | null; submit_reason: string | null; strikes: number | null; paused_at: Date | null }>(
    `SELECT e.candidate_id, e.seat, e.checkin_code, e.checked_in_at, e.checked_in_by, e.absent_at, c.name, c.exam_id, a.status, a.submit_reason, a.strikes, a.paused_at
     FROM ex_seat e JOIN ex_candidate c ON c.candidate_id = e.candidate_id LEFT JOIN ex_attempt a ON a.sitting_id = e.sitting_id AND a.candidate_id = e.candidate_id
     WHERE e.sitting_id = $1 ORDER BY e.seat`, [sittingId]
  )).rows;
  const unseated = Number((await db.query<{ n: string }>('SELECT COUNT(*)::INT AS n FROM ex_sitting_candidate sc WHERE sc.sitting_id = $1 AND NOT EXISTS (SELECT 1 FROM ex_seat e WHERE e.sitting_id = sc.sitting_id AND e.candidate_id = sc.candidate_id)', [sittingId])).rows[0].n);
  const notes = (await db.query<{ note_id: string; candidate_id: string | null; kind: string; body: string; staff_id: string; created_at: Date; name: string | null }>(
    `SELECT n.*, c.name FROM ex_centre_note n LEFT JOIN ex_candidate c ON c.candidate_id = n.candidate_id WHERE n.sitting_id = $1 ORDER BY n.created_at DESC LIMIT 50`, [sittingId]
  )).rows;
  const nm = await staffNames(db, [...seats.map((x) => x.checked_in_by), ...notes.map((n) => n.staff_id)]);
  const st = (x: (typeof seats)[number]) => (x.status === 'submitted' ? (x.submit_reason === 'terminated' ? 'terminated' : 'submitted') : x.status === 'in_progress' ? (x.paused_at ? 'paused' : 'in_exam') : x.absent_at ? 'absent' : x.checked_in_at ? 'checked_in' : 'expected');
  const list = seats.map((x) => ({ candidateId: x.candidate_id, name: x.name, examId: x.exam_id, seat: x.seat, status: st(x), checkedInAt: x.checked_in_at, checkedInBy: nm(x.checked_in_by), strikes: Number(x.strikes ?? 0) }));
  const count = (k: string) => list.filter((x) => x.status === k).length;
  return {
    sitting: { sittingId, title: s.title, opensAt: s.opens_at, closesAt: s.closes_at, spacing: s.seat_spacing, seb: s.centre_seb },
    centre: { ...publicCentre(c), usable: usableSeats(Number(c.seat_rows), Number(c.seat_cols), arr(c.blocked_seats), s.seat_spacing) },
    seats: list,
    counts: { seated: list.length, unseated, expected: count('expected'), checkedIn: count('checked_in'), inExam: count('in_exam') + count('paused'), submitted: count('submitted') + count('terminated'), absent: count('absent') },
    notes: notes.map((n) => ({ noteId: n.note_id, candidateId: n.candidate_id, name: n.name, kind: n.kind, body: n.body, by: nm(n.staff_id), at: n.created_at })),
    can: { manage: can(ctx.perms, 'ex.centre.manage') },
  };
}

async function seatOf(q: Queryable, sittingId: string, candidateId: string) {
  const r = (await q.query<{ seat: string; checked_in_at: Date | null; absent_at: Date | null; name: string; exam_id: string }>(
    'SELECT e.seat, e.checked_in_at, e.absent_at, c.name, c.exam_id FROM ex_seat e JOIN ex_candidate c ON c.candidate_id = e.candidate_id WHERE e.sitting_id = $1 AND e.candidate_id = $2', [sittingId, candidateId]
  )).rows[0];
  if (!r) throw notFound('This candidate has no seat in this exam.');
  return r;
}

/** Step 1 at the door: who is this code? Shows the name to compare with a photo ID. Changes nothing. */
export async function lookupCode(db: Db, ctx: StaffCtx, sittingId: string, raw: { code?: unknown }) {
  requirePerm(ctx, 'ex.centre.invigilate');
  await sittingCentre(db, ctx, sittingId);
  const code = readCode(String(raw.code ?? ''));
  if (!code) throw bad('That is not a check-in code (8 letters and numbers).');
  const r = (await db.query<{ candidate_id: string }>('SELECT candidate_id FROM ex_seat WHERE sitting_id = $1 AND checkin_code = $2', [sittingId, code])).rows[0];
  if (!r) throw notFound('This code is not for this exam. The candidate may be at the wrong centre or time: ask for their admit details.');
  const s = await seatOf(db, sittingId, r.candidate_id);
  const college = (await db.query<{ college: string }>('SELECT college FROM ex_candidate_profile WHERE candidate_id = $1', [r.candidate_id])).rows[0]?.college || null;
  return { candidateId: r.candidate_id, name: s.name, examId: s.exam_id, college, seat: s.seat, checkedInAt: s.checked_in_at, absent: !!s.absent_at };
}

/** Step 2: the invigilator confirms they checked a photo ID; the candidate may now start. */
export async function checkIn(db: Db, ctx: StaffCtx, sittingId: string, candidateId: string, raw: { idChecked?: unknown }) {
  requirePerm(ctx, 'ex.centre.invigilate');
  if (raw.idChecked !== true) throw bad('Confirm that you checked a photo ID against the name.');
  return db.tx(async (q) => {
    await sittingCentre(q, ctx, sittingId);
    const s = await seatOf(q, sittingId, candidateId);
    if (s.checked_in_at) return { seat: s.seat, already: true };
    await q.query('UPDATE ex_seat SET checked_in_at = $1, checked_in_by = $2, absent_at = NULL, absent_by = NULL WHERE sitting_id = $3 AND candidate_id = $4', [ctx.now, ctx.staffId, sittingId, candidateId]);
    await audit(q, ctx, { action: 'centre.checked_in', target_type: 'sitting', target_id: sittingId, detail: { candidate_id: candidateId, seat: s.seat } });
    return { seat: s.seat, already: false };
  });
}

async function note(q: Queryable, ctx: StaffCtx, sittingId: string, candidateId: string | null, kind: string, body: string) {
  await q.query('INSERT INTO ex_centre_note (note_id, sitting_id, candidate_id, kind, body, staff_id, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)', [newId(), sittingId, candidateId, kind, body, ctx.staffId, ctx.now]);
}

export async function refuseEntry(db: Db, ctx: StaffCtx, sittingId: string, candidateId: string, raw: { reason?: unknown }) {
  requirePerm(ctx, 'ex.centre.invigilate');
  const reason = str(raw.reason, 500);
  if (reason.length < 10) throw bad('Write why entry was refused (for example: the ID did not match).');
  return db.tx(async (q) => {
    await sittingCentre(q, ctx, sittingId);
    await seatOf(q, sittingId, candidateId);
    await note(q, ctx, sittingId, candidateId, 'refused', reason);
    await audit(q, ctx, { action: 'centre.entry_refused', target_type: 'sitting', target_id: sittingId, detail: { candidate_id: candidateId, reason } });
    return { ok: true };
  });
}

export async function markAbsent(db: Db, ctx: StaffCtx, sittingId: string, candidateId: string) {
  requirePerm(ctx, 'ex.centre.invigilate');
  return db.tx(async (q) => {
    await sittingCentre(q, ctx, sittingId);
    const s = await seatOf(q, sittingId, candidateId);
    if (s.checked_in_at) throw conflict('This candidate is checked in.');
    await q.query('UPDATE ex_seat SET absent_at = $1, absent_by = $2 WHERE sitting_id = $3 AND candidate_id = $4', [ctx.now, ctx.staffId, sittingId, candidateId]);
    await note(q, ctx, sittingId, candidateId, 'absent', 'Marked absent');
    await audit(q, ctx, { action: 'centre.marked_absent', target_type: 'sitting', target_id: sittingId, detail: { candidate_id: candidateId } });
    return { ok: true };
  });
}

/** A broken PC, or someone too close to a friend: move them, with a reason. */
export async function moveSeat(db: Db, ctx: StaffCtx, sittingId: string, candidateId: string, raw: { seat?: unknown; reason?: unknown }) {
  requirePerm(ctx, 'ex.centre.invigilate');
  const to = str(raw.seat, 4).toUpperCase();
  const reason = str(raw.reason, 300);
  if (reason.length < 5) throw bad('Write why the seat is changed.');
  return db.tx(async (q) => {
    const { c } = await sittingCentre(q, ctx, sittingId);
    const s = await seatOf(q, sittingId, candidateId);
    if (!isSeat(Number(c.seat_rows), Number(c.seat_cols), to) || arr(c.blocked_seats).includes(to)) throw bad(`${to || 'That'} is not a usable seat in this centre.`);
    if ((await q.query('SELECT 1 FROM ex_seat WHERE sitting_id = $1 AND seat = $2', [sittingId, to])).rows.length) throw conflict(`Seat ${to} is taken.`);
    await q.query('UPDATE ex_seat SET seat = $1 WHERE sitting_id = $2 AND candidate_id = $3', [to, sittingId, candidateId]);
    await note(q, ctx, sittingId, candidateId, 'seat_move', `${s.seat} → ${to}: ${reason}`);
    await audit(q, ctx, { action: 'centre.seat_moved', target_type: 'sitting', target_id: sittingId, detail: { candidate_id: candidateId, from: s.seat, to, reason } });
    return { seat: to };
  });
}

/** An incident (a phone found, talking). It is also a flag on the attempt for the integrity review. */
export async function incident(db: Db, ctx: StaffCtx, sittingId: string, candidateId: string, raw: { note?: unknown }) {
  requirePerm(ctx, 'ex.centre.invigilate');
  const body = str(raw.note, 500);
  if (body.length < 10) throw bad('Describe what you saw (at least 10 characters).');
  return db.tx(async (q) => {
    await sittingCentre(q, ctx, sittingId);
    await seatOf(q, sittingId, candidateId);
    await note(q, ctx, sittingId, candidateId, 'incident', body);
    const a = (await q.query<{ attempt_id: string }>('SELECT attempt_id FROM ex_attempt WHERE sitting_id = $1 AND candidate_id = $2', [sittingId, candidateId])).rows[0];
    if (a) {
      await q.query(`INSERT INTO ex_attempt_event (event_id, attempt_id, type, strike, detail, at) VALUES ($1,$2,'invigilator_incident',FALSE,$3,$4)`, [newId(), a.attempt_id, JSON.stringify({ note: body, by: ctx.staffId }), ctx.now]);
    }
    await audit(q, ctx, { action: 'centre.incident', target_type: 'sitting', target_id: sittingId, detail: { candidate_id: candidateId, flagged: !!a } });
    return { ok: true, flagged: !!a };
  });
}

export async function seatsCsv(db: Db, ctx: StaffCtx, sittingId: string) {
  const v = await centreView(db, ctx, sittingId);
  const codes = new Map((await db.query<{ candidate_id: string; checkin_code: string }>('SELECT candidate_id, checkin_code FROM ex_seat WHERE sitting_id = $1', [sittingId])).rows.map((r) => [r.candidate_id, r.checkin_code]));
  const cell = (x: unknown) => {
    const t = String(x ?? '');
    const safe = /^[=+\-@\t\r]/.test(t) ? `'${t}` : t;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const lines = [['seat', 'exam_id', 'name', 'door_code', 'checked_in'].join(',')];
  for (const x of v.seats) lines.push([x.seat, x.examId, x.name, codes.get(x.candidateId), x.checkedInAt ? 'yes' : ''].map(cell).join(','));
  await db.tx((q) => audit(q, ctx, { action: 'centre.seat_list_downloaded', target_type: 'sitting', target_id: sittingId, detail: { rows: v.seats.length } }));
  return lines.join('\n') + '\n';
}

// ---------------------------------------------------------------------------
// Candidate, and the checks when the exam starts and while it runs
// ---------------------------------------------------------------------------

export async function candidateCentre(db: Db, candidateId: string, sittingId: string) {
  const s = (await db.query<{ level: string; centre_id: string | null }>('SELECT s.level, s.centre_id FROM ex_sitting s JOIN ex_sitting_candidate sc ON sc.sitting_id = s.sitting_id WHERE s.sitting_id = $1 AND sc.candidate_id = $2', [sittingId, candidateId])).rows[0];
  if (!s) throw notFound('Exam not found.');
  if (s.level !== 'L4' || !s.centre_id) return { centre: null };
  const c = (await db.query<Centre>('SELECT * FROM ex_centre WHERE centre_id = $1', [s.centre_id])).rows[0];
  const seat = (await db.query<{ seat: string; checkin_code: string; checked_in_at: Date | null; absent_at: Date | null }>('SELECT seat, checkin_code, checked_in_at, absent_at FROM ex_seat WHERE sitting_id = $1 AND candidate_id = $2', [sittingId, candidateId])).rows[0];
  return {
    centre: { name: c.name, city: c.city, address: c.address, contact: c.contact },
    seat: seat?.seat ?? null,
    code: seat?.checkin_code ?? null,
    qr: seat ? `${QR_PREFIX}${seat.checkin_code}` : null,
    checkedIn: !!seat?.checked_in_at,
  };
}

const offNetwork = () => new HttpError(403, 'This exam can only be taken on the test centre’s computers and network. Ask the invigilator.', 'centre_network');

/** At the start (and resume) of an L4 exam: checked in at the door, and on the lab network. */
export async function centreStartCheck(q: Queryable, sittingId: string, centreId: string | null, candidateId: string, ip: string | null) {
  const c = centreId ? (await q.query<Centre>('SELECT * FROM ex_centre WHERE centre_id = $1', [centreId])).rows[0] : undefined;
  if (!c) throw conflict('This exam has no test centre set. Tell the exam team.');
  const seat = (await q.query<{ checked_in_at: Date | null }>('SELECT checked_in_at FROM ex_seat WHERE sitting_id = $1 AND candidate_id = $2', [sittingId, candidateId])).rows[0];
  if (!seat?.checked_in_at) throw new HttpError(409, 'Check in at the door first: show your QR code and a photo ID to the invigilator.', 'not_checked_in');
  if (!ipAllowed(ip, arr(c.networks))) throw offNetwork();
}

/** Every write of an L4 exam must come from the lab network. */
export async function centreGuard(q: Queryable, attemptId: string, ip: string | null) {
  const r = (await q.query<{ level: string; networks: string[] | string | null }>(
    'SELECT s.level, c.networks FROM ex_attempt a JOIN ex_sitting s ON s.sitting_id = a.sitting_id LEFT JOIN ex_centre c ON c.centre_id = s.centre_id WHERE a.attempt_id = $1', [attemptId]
  )).rows[0];
  if (!r || r.level !== 'L4') return;
  if (!ipAllowed(ip, r.networks ? arr(r.networks) : [])) throw offNetwork();
}

/** Centre exams from yesterday onwards, for the invigilator's start page. */
export async function centreSittings(db: Db, ctx: StaffCtx) {
  requirePerm(ctx, 'ex.centre.invigilate');
  const rows = (await db.query<{ sitting_id: string; title: string; opens_at: Date; closes_at: Date; org_id: string; centre: string; city: string; seats: string; checked: string }>(
    `SELECT s.sitting_id, s.title, s.opens_at, s.closes_at, s.org_id, c.name AS centre, c.city,
       (SELECT COUNT(*)::INT FROM ex_seat e WHERE e.sitting_id = s.sitting_id) AS seats,
       (SELECT COUNT(*)::INT FROM ex_seat e WHERE e.sitting_id = s.sitting_id AND e.checked_in_at IS NOT NULL) AS checked
     FROM ex_sitting s JOIN ex_centre c ON c.centre_id = s.centre_id
     WHERE s.level = 'L4' AND s.status = 'scheduled' AND s.closes_at > $1 ORDER BY s.opens_at LIMIT 100`, [new Date(ctx.now.getTime() - 24 * 3600_000)]
  )).rows;
  const out = [];
  for (const r of rows) {
    if (r.org_id !== TIEEDU_ORG && !(await hasOrgAccess(db, ctx.staffId, r.org_id, 'org_manage', ctx.now))) continue;
    out.push({ sittingId: r.sitting_id, title: r.title, opensAt: r.opens_at, closesAt: r.closes_at, centre: r.centre, city: r.city, seats: Number(r.seats), checkedIn: Number(r.checked) });
  }
  return { sittings: out };
}

import crypto from 'crypto';
import { aq } from './db';
import type { AiqCertificate } from './certificate';
import { Question, RegistrationInput, Track, newRefCode, RankOutput, Scored } from './engine';

/**
 * AIQ India 2026 — every SQL statement lives here (AIQ_INDIA_2026_PLAN.md).
 * JSONB values go in as JSON text with an explicit ::jsonb cast (node-postgres
 * would otherwise send a JS array as a Postgres array).
 */

const j = (v: unknown) => JSON.stringify(v);
const num = (v: any) => (v === null || v === undefined ? null : Number(v));
const isUniqueViolation = (e: any) => String(e?.code) === '23505' || /duplicate key|unique constraint/i.test(String(e?.message));

// ---------------------------------------------------------------------------
// Registrations
// ---------------------------------------------------------------------------

export interface Registration extends Omit<RegistrationInput, 'referred_by_code'> {
  user_id: string;
  name: string;
  email: string;
  ref_code: string;
  referred_by: string | null;
  created_at: string;
}

const regRow = (r: any): Registration | null =>
  r
    ? {
        user_id: r.user_id, name: r.name, email: r.email, phone: r.phone, track: r.track, grade: r.grade,
        institution_code: r.institution_code || null, institution_name: r.institution_name, state: r.state, city: r.city,
        ref_code: r.ref_code, referred_by: r.referred_by || null, source: r.source, consent_contact: !!r.consent_contact,
        show_name: !!r.show_name, parent_name: r.parent_name, parent_email: r.parent_email, parent_consent: !!r.parent_consent,
        created_at: r.created_at,
      }
    : null;

export async function getRegistration(userId: string): Promise<Registration | null> {
  const { rows } = await aq('SELECT * FROM aiq_registration WHERE user_id = $1', [userId]);
  return regRow(rows[0]);
}

export async function getRegistrationByRef(code: string): Promise<Registration | null> {
  const { rows } = await aq('SELECT * FROM aiq_registration WHERE ref_code = $1', [code]);
  return regRow(rows[0]);
}

export async function phoneOwner(phone: string): Promise<string | null> {
  const { rows } = await aq('SELECT user_id FROM aiq_registration WHERE phone = $1', [phone]);
  return rows[0]?.user_id || null;
}

export class DuplicatePhoneError extends Error {}

/** Inserts the registration with a fresh referral code (retries a code clash). */
export async function insertRegistration(
  user: { id: string; name: string; email: string },
  v: RegistrationInput,
  referredBy: string | null,
  nowIso: string
): Promise<Registration> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = newRefCode(() => crypto.randomInt(0, 1_000_000) / 1_000_000);
    try {
      await aq(
        `INSERT INTO aiq_registration (user_id, name, email, phone, track, grade, institution_code, institution_name, state, city,
          ref_code, referred_by, source, consent_contact, show_name, parent_name, parent_email, parent_consent, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
        [user.id, user.name, user.email, v.phone, v.track, v.grade, v.institution_code, v.institution_name, v.state, v.city,
          code, referredBy, v.source, v.consent_contact, v.show_name, v.parent_name, v.parent_email, v.parent_consent, nowIso]
      );
      return (await getRegistration(user.id))!;
    } catch (e: any) {
      if (!isUniqueViolation(e)) throw e;
      if (/phone/i.test(String(e?.message)) || (await phoneOwner(v.phone))) throw new DuplicatePhoneError('phone');
      if (await getRegistration(user.id)) return (await getRegistration(user.id))!;
      // otherwise the referral code clashed: try another
    }
  }
  throw new Error('Could not create a referral code');
}

/** Profile fields a student may change after registering (not track, not phone). */
export async function updateRegistration(userId: string, patch: { show_name?: boolean; consent_contact?: boolean; city?: string }) {
  const r = await getRegistration(userId);
  if (!r) return null;
  await aq('UPDATE aiq_registration SET show_name = $2, consent_contact = $3, city = $4 WHERE user_id = $1', [
    userId,
    patch.show_name ?? r.show_name,
    patch.consent_contact ?? r.consent_contact,
    patch.city ?? r.city,
  ]);
  return getRegistration(userId);
}

export async function registrationCounts(): Promise<{ total: number; by_track: Record<string, number> }> {
  const { rows } = await aq('SELECT track, COUNT(*) AS n FROM aiq_registration GROUP BY track');
  const by_track: Record<string, number> = { junior: 0, senior: 0, college: 0 };
  let total = 0;
  for (const r of rows) {
    by_track[r.track] = Number(r.n);
    total += Number(r.n);
  }
  return { total, by_track };
}

export async function referralStats(userId: string): Promise<{ joined: number; tested: number }> {
  const { rows } = await aq(
    `SELECT COUNT(*) AS joined,
            COUNT(a.user_id) FILTER (WHERE a.status = 'submitted' AND a.dry_run = FALSE) AS tested
       FROM aiq_registration r LEFT JOIN aiq_attempt a ON a.user_id = r.user_id
      WHERE r.referred_by = $1`,
    [userId]
  );
  return { joined: Number(rows[0]?.joined || 0), tested: Number(rows[0]?.tested || 0) };
}

const INST_KEY = `COALESCE('code:' || r.institution_code, 'name:' || LOWER(TRIM(r.institution_name)))`;

/** Registrations per state, for the public India map (aggregates only). */
export async function stateCounts(): Promise<{ state: string; registrations: number }[]> {
  const { rows } = await aq('SELECT state, COUNT(*) AS n FROM aiq_registration GROUP BY state ORDER BY n DESC, state ASC');
  return rows.map((r) => ({ state: r.state, registrations: Number(r.n) }));
}

/** Pre-event board: institutions by registrations (only those with `min`+). */
export async function institutionBoard(limit = 20, min = 5): Promise<{ name: string; city: string; registrations: number }[]> {
  const { rows } = await aq(
    `SELECT ${INST_KEY} AS k,
            MAX(COALESCE(i.name, r.institution_name)) AS name,
            MAX(COALESCE(NULLIF(i.city, ''), r.city)) AS city,
            COUNT(*) AS n
       FROM aiq_registration r LEFT JOIN aiq_institution i ON i.code = r.institution_code
      GROUP BY ${INST_KEY}
     HAVING COUNT(*) >= $2
      ORDER BY n DESC, name ASC
      LIMIT $1`,
    [limit, min]
  );
  return rows.map((r) => ({ name: r.name, city: r.city, registrations: Number(r.n) }));
}

export async function listRegistrations(opts: { track?: string; q?: string; inst?: string; limit: number; offset: number }) {
  const where: string[] = [];
  const params: any[] = [];
  if (opts.track) { params.push(opts.track); where.push(`r.track = $${params.length}`); }
  if (opts.inst) { params.push(opts.inst); where.push(`r.institution_code = $${params.length}`); }
  if (opts.q) {
    params.push(`%${opts.q.toLowerCase()}%`);
    where.push(`(LOWER(r.name) LIKE $${params.length} OR LOWER(r.email) LIKE $${params.length} OR r.phone LIKE $${params.length} OR LOWER(r.institution_name) LIKE $${params.length})`);
  }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = Number((await aq(`SELECT COUNT(*) AS n FROM aiq_registration r ${w}`, params)).rows[0]?.n || 0);
  params.push(opts.limit, opts.offset);
  const { rows } = await aq(
    `SELECT r.*, a.status AS attempt_status, a.score, a.rank_national, a.dry_run
       FROM aiq_registration r LEFT JOIN aiq_attempt a ON a.user_id = r.user_id
       ${w} ORDER BY r.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { total, rows: rows.map((r) => ({ ...regRow(r)!, attempt_status: r.attempt_status || null, score: num(r.score), rank_national: num(r.rank_national), dry_run: !!r.dry_run })) };
}

// ---------------------------------------------------------------------------
// Institutions (tracking codes)
// ---------------------------------------------------------------------------

export interface Institution {
  code: string;
  name: string;
  kind: string;
  city: string;
  state: string;
  contact_name: string;
  contact_email: string;
  created_at: string;
}

/** Institutions whose contact is this email (the teacher/TPO kit, AIQ_NEXT_LEVEL_PLAN.md §1.6). */
export async function institutionsByContact(email: string): Promise<Institution[]> {
  const e = String(email || '').trim().toLowerCase();
  if (!e) return [];
  const { rows } = await aq('SELECT * FROM aiq_institution WHERE LOWER(contact_email) = $1 ORDER BY name', [e]);
  return rows as Institution[];
}

/**
 * Counts for one institution link: by track and grade, how many took the test,
 * and its place among all institutions by registrations. Counts only, never names.
 */
export async function institutionStats(code: string) {
  const [byTrack, byGrade, tested, rank] = await Promise.all([
    aq('SELECT track, COUNT(*) AS n FROM aiq_registration WHERE institution_code = $1 GROUP BY track', [code]),
    aq('SELECT track, grade, COUNT(*) AS n FROM aiq_registration WHERE institution_code = $1 GROUP BY track, grade ORDER BY track, grade', [code]),
    aq(`SELECT COUNT(*) AS n FROM aiq_attempt a JOIN aiq_registration r ON r.user_id = a.user_id
         WHERE r.institution_code = $1 AND a.status = 'submitted' AND NOT a.dry_run`, [code]),
    aq(`WITH c AS (SELECT ${INST_KEY} AS k, COUNT(*) AS n FROM aiq_registration r GROUP BY ${INST_KEY})
        SELECT (SELECT n FROM c WHERE k = 'code:' || $1) AS mine,
               (SELECT COUNT(*) FROM c WHERE n > COALESCE((SELECT n FROM c WHERE k = 'code:' || $1), 0)) AS ahead,
               (SELECT COUNT(*) FROM c) AS total`, [code]),
  ]);
  const by_track: Record<string, number> = { junior: 0, senior: 0, college: 0 };
  let total = 0;
  for (const r of byTrack.rows) { by_track[r.track] = Number(r.n); total += Number(r.n); }
  const rr = rank.rows[0] || {};
  return {
    total,
    by_track,
    by_grade: byGrade.rows.map((r) => ({ track: r.track, grade: r.grade, registrations: Number(r.n) })),
    tested: Number(tested.rows[0]?.n || 0),
    rank: total ? Number(rr.ahead || 0) + 1 : null,
    institutions: Number(rr.total || 0),
  };
}

export async function getInstitution(code: string): Promise<Institution | null> {
  const { rows } = await aq('SELECT * FROM aiq_institution WHERE code = $1', [code]);
  return rows[0] || null;
}

/** A known institution whose name matches what the student typed (case and spacing ignored). */
export async function institutionByName(name: string): Promise<Institution | null> {
  const { rows } = await aq(
    `SELECT * FROM aiq_institution WHERE LOWER(REGEXP_REPLACE(TRIM(name), '\\s+', ' ', 'g')) = LOWER($1) ORDER BY created_at LIMIT 1`,
    [name.replace(/\s+/g, ' ').trim()]
  );
  return rows[0] || null;
}

export async function upsertInstitution(i: Omit<Institution, 'created_at'>, nowIso: string): Promise<Institution> {
  await aq(
    `INSERT INTO aiq_institution (code, name, kind, city, state, contact_name, contact_email, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, kind = EXCLUDED.kind, city = EXCLUDED.city, state = EXCLUDED.state,
       contact_name = EXCLUDED.contact_name, contact_email = EXCLUDED.contact_email`,
    [i.code, i.name, i.kind, i.city, i.state, i.contact_name, i.contact_email, nowIso]
  );
  return (await getInstitution(i.code))!;
}

export async function listInstitutions() {
  const { rows } = await aq(
    `SELECT i.*, COUNT(r.user_id) AS registrations,
            COUNT(a.user_id) FILTER (WHERE a.status = 'submitted' AND a.dry_run = FALSE) AS tested
       FROM aiq_institution i
       LEFT JOIN aiq_registration r ON r.institution_code = i.code
       LEFT JOIN aiq_attempt a ON a.user_id = r.user_id
      GROUP BY i.code, i.name, i.kind, i.city, i.state, i.contact_name, i.contact_email, i.created_at
      ORDER BY registrations DESC, i.name ASC`
  );
  return rows.map((r) => ({ ...r, registrations: Number(r.registrations), tested: Number(r.tested) }));
}

export async function deleteInstitution(code: string) {
  await aq('DELETE FROM aiq_institution WHERE code = $1', [code]);
}

// ---------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------

const qRow = (r: any): Question => ({
  id: r.id, track: r.track, kind: r.kind, topic: r.topic, text: r.text,
  options: typeof r.options === 'string' ? JSON.parse(r.options) : r.options,
  answer: Number(r.answer), explanation: r.explanation, image_url: r.image_url, day: r.day || null, active: !!r.active,
});

export async function insertQuestions(list: Omit<Question, 'id' | 'active'>[], nowIso: string): Promise<number> {
  for (const q of list) {
    await aq(
      `INSERT INTO aiq_question (id, track, kind, topic, text, options, answer, explanation, image_url, day, active, created_at)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,TRUE,$11)`,
      [`aiqq-${crypto.randomBytes(6).toString('hex')}`, q.track, q.kind, q.topic, q.text, j(q.options), q.answer, q.explanation, q.image_url, q.day, nowIso]
    );
  }
  return list.length;
}

export async function listQuestions(kind?: string): Promise<Question[]> {
  const { rows } = kind
    ? await aq('SELECT * FROM aiq_question WHERE kind = $1 ORDER BY day NULLS LAST, created_at', [kind])
    : await aq('SELECT * FROM aiq_question ORDER BY kind, day NULLS LAST, created_at');
  return rows.map(qRow);
}

export async function questionsByIds(ids: string[]): Promise<Map<string, Question>> {
  if (!ids.length) return new Map();
  const { rows } = await aq('SELECT * FROM aiq_question WHERE id = ANY($1::text[])', [ids]);
  return new Map(rows.map((r) => [r.id, qRow(r)]));
}

export async function setQuestionActive(id: string, active: boolean) {
  await aq('UPDATE aiq_question SET active = $2 WHERE id = $1', [id, active]);
}

export async function deleteQuestion(id: string) {
  await aq('DELETE FROM aiq_question WHERE id = $1', [id]);
}

/** Active questions of a kind (test/practice), all tracks — the engine filters by track. */
export async function bank(kind: 'test' | 'practice'): Promise<Question[]> {
  const { rows } = await aq('SELECT * FROM aiq_question WHERE kind = $1 AND active = TRUE', [kind]);
  return rows.map(qRow);
}

/** Today's daily question for a track: the track's own first, else an 'all' one. */
export async function dailyQuestion(day: string, track: Track): Promise<Question | null> {
  const { rows } = await aq(
    `SELECT * FROM aiq_question WHERE kind = 'daily' AND active = TRUE AND day = $1 AND (track = $2 OR track = 'all')
      ORDER BY CASE WHEN track = $2 THEN 0 ELSE 1 END, created_at LIMIT 1`,
    [day, track]
  );
  return rows[0] ? qRow(rows[0]) : null;
}

// ---------------------------------------------------------------------------
// Daily answers
// ---------------------------------------------------------------------------

export async function getDailyAnswer(userId: string, day: string) {
  const { rows } = await aq('SELECT * FROM aiq_daily_answer WHERE user_id = $1 AND day = $2', [userId, day]);
  return rows[0] ? { day: rows[0].day, question_id: rows[0].question_id, choice: Number(rows[0].choice), correct: !!rows[0].correct } : null;
}

/** First answer wins; a second POST the same day changes nothing. */
export async function insertDailyAnswer(userId: string, day: string, questionId: string, choice: number, correct: boolean, nowIso: string) {
  await aq(
    `INSERT INTO aiq_daily_answer (user_id, day, question_id, choice, correct, at) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (user_id, day) DO NOTHING`,
    [userId, day, questionId, choice, correct, nowIso]
  );
  return getDailyAnswer(userId, day);
}

export async function dailyDays(userId: string): Promise<{ days: string[]; correct: number }> {
  const { rows } = await aq('SELECT day, correct FROM aiq_daily_answer WHERE user_id = $1', [userId]);
  return { days: rows.map((r) => r.day), correct: rows.filter((r) => r.correct).length };
}

// ---------------------------------------------------------------------------
// Attempts
// ---------------------------------------------------------------------------

export interface Attempt {
  user_id: string;
  track: Track;
  dry_run: boolean;
  question_ids: string[];
  option_orders: number[][];
  answers: (number | null)[];
  started_at: string;
  deadline_at: string;
  submitted_at: string | null;
  status: 'open' | 'submitted';
  score: number | null;
  correct: number | null;
  correct_last10: number | null;
  time_ms: number | null;
  tab_switches: number;
  flagged: boolean;
  rank_national: number | null;
  rank_state: number | null;
  rank_institution: number | null;
  percentile: number | null;
  badge: string | null;
  award: string | null;
}

const parse = (v: any) => (typeof v === 'string' ? JSON.parse(v) : v);

const aRow = (r: any): Attempt | null =>
  r
    ? {
        user_id: r.user_id, track: r.track, dry_run: !!r.dry_run, question_ids: parse(r.question_ids), option_orders: parse(r.option_orders),
        answers: parse(r.answers), started_at: r.started_at, deadline_at: r.deadline_at, submitted_at: r.submitted_at || null,
        status: r.status, score: num(r.score), correct: num(r.correct), correct_last10: num(r.correct_last10), time_ms: num(r.time_ms),
        tab_switches: Number(r.tab_switches || 0), flagged: !!r.flagged, rank_national: num(r.rank_national), rank_state: num(r.rank_state),
        rank_institution: num(r.rank_institution), percentile: num(r.percentile), badge: r.badge || null, award: r.award || null,
      }
    : null;

export async function getAttempt(userId: string): Promise<Attempt | null> {
  const { rows } = await aq('SELECT * FROM aiq_attempt WHERE user_id = $1', [userId]);
  return aRow(rows[0]);
}

/** Creates the attempt once; a second start returns the first one unchanged. */
export async function createAttempt(a: Pick<Attempt, 'user_id' | 'track' | 'dry_run' | 'question_ids' | 'option_orders' | 'started_at' | 'deadline_at'>) {
  await aq(
    `INSERT INTO aiq_attempt (user_id, track, dry_run, question_ids, option_orders, answers, started_at, deadline_at, status)
     VALUES ($1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,$7,$8,'open') ON CONFLICT (user_id) DO NOTHING`,
    [a.user_id, a.track, a.dry_run, j(a.question_ids), j(a.option_orders), j(a.question_ids.map(() => null)), a.started_at, a.deadline_at]
  );
  return (await getAttempt(a.user_id))!;
}

/** Autosave one answer. Only while open and before the deadline; returns whether it landed. */
export async function saveAnswer(userId: string, index: number, choice: number | null, nowIso: string): Promise<boolean> {
  const { rows } = await aq(
    `UPDATE aiq_attempt SET answers = jsonb_set(answers, ARRAY[$2::text], $3::jsonb)
      WHERE user_id = $1 AND status = 'open' AND deadline_at > $4 RETURNING user_id`,
    [userId, String(index), j(choice), nowIso]
  );
  return rows.length > 0;
}

export async function addTabSwitch(userId: string): Promise<number | null> {
  const { rows } = await aq(
    `UPDATE aiq_attempt SET tab_switches = tab_switches + 1, flagged = (tab_switches + 1 >= 5)
      WHERE user_id = $1 AND status = 'open' RETURNING tab_switches`,
    [userId]
  );
  return rows[0] ? Number(rows[0].tab_switches) : null;
}

/** Closes an open attempt with its score. Returns false if it was already submitted. */
export async function finishAttempt(userId: string, s: Scored, timeMs: number, submittedIso: string): Promise<boolean> {
  const { rows } = await aq(
    `UPDATE aiq_attempt SET status = 'submitted', submitted_at = $2, score = $3, correct = $4, correct_last10 = $5, time_ms = $6
      WHERE user_id = $1 AND status = 'open' RETURNING user_id`,
    [userId, submittedIso, s.score, s.correct, s.correct_last10, Math.max(0, Math.round(timeMs))]
  );
  return rows.length > 0;
}

export async function openExpiredAttempts(nowIso: string): Promise<Attempt[]> {
  const { rows } = await aq(`SELECT * FROM aiq_attempt WHERE status = 'open' AND deadline_at <= $1`, [nowIso]);
  return rows.map((r) => aRow(r)!);
}

export async function rankRows(track: Track) {
  const { rows } = await aq(
    `SELECT a.user_id, a.score, a.time_ms, a.correct_last10, r.state, r.institution_code, r.institution_name
       FROM aiq_attempt a JOIN aiq_registration r ON r.user_id = a.user_id
      WHERE a.track = $1 AND a.status = 'submitted' AND a.dry_run = FALSE`,
    [track]
  );
  return rows.map((r) => ({
    user_id: r.user_id, score: Number(r.score), time_ms: Number(r.time_ms), correct_last10: Number(r.correct_last10),
    state: r.state, institution_code: r.institution_code || null, institution_name: r.institution_name,
  }));
}

/** Writes ranks in chunks of 400 rows per statement. */
export async function writeRanks(ranks: Map<string, RankOutput>) {
  const entries = [...ranks.entries()];
  for (let i = 0; i < entries.length; i += 400) {
    const chunk = entries.slice(i, i + 400);
    const params: any[] = [];
    const values = chunk.map(([uid, r], k) => {
      params.push(uid, r.rank_national, r.rank_state, r.rank_institution, r.percentile, r.badge);
      const b = k * 6;
      return `($${b + 1}::text,$${b + 2}::int,$${b + 3}::int,$${b + 4}::int,$${b + 5}::real,$${b + 6}::text)`;
    });
    await aq(
      `UPDATE aiq_attempt AS a SET rank_national = v.rn, rank_state = v.rs, rank_institution = v.ri, percentile = v.p, badge = v.b
         FROM (VALUES ${values.join(',')}) AS v(uid, rn, rs, ri, p, b) WHERE a.user_id = v.uid`,
      params
    );
  }
}

export async function setAward(userId: string, award: string | null) {
  const { rows } = await aq('UPDATE aiq_attempt SET award = $2 WHERE user_id = $1 RETURNING user_id', [userId, award]);
  return rows.length > 0;
}

export async function deleteDryRuns(): Promise<number> {
  const { rows } = await aq('DELETE FROM aiq_attempt WHERE dry_run = TRUE RETURNING user_id');
  return rows.length;
}

export async function attemptCounts() {
  const { rows } = await aq(
    `SELECT track, status, COUNT(*) AS n, COUNT(*) FILTER (WHERE flagged) AS flagged FROM aiq_attempt WHERE dry_run = FALSE GROUP BY track, status`
  );
  return rows.map((r) => ({ track: r.track, status: r.status, n: Number(r.n), flagged: Number(r.flagged) }));
}

export interface BoardRow {
  rank: number;
  name: string;
  track: Track;
  show_name: boolean;
  institution: string;
  state: string;
  score: number;
  award: string | null;
}

/** Top of a results board. scope: national | state | institution. */
export async function resultsBoard(track: Track, scope: 'national' | 'state' | 'institution', filter: string, limit: number): Promise<BoardRow[]> {
  const params: any[] = [track];
  let where = `a.track = $1 AND a.status = 'submitted' AND a.dry_run = FALSE AND a.rank_national IS NOT NULL`;
  let rankCol = 'a.rank_national';
  if (scope === 'state') { params.push(filter); where += ` AND r.state = $${params.length}`; rankCol = 'a.rank_state'; }
  if (scope === 'institution') { params.push(filter); where += ` AND r.institution_code = $${params.length}`; rankCol = 'a.rank_institution'; }
  params.push(limit);
  const { rows } = await aq(
    `SELECT ${rankCol} AS rank, r.name, r.track, r.show_name, COALESCE(i.name, r.institution_name) AS institution, r.state, a.score, a.award
       FROM aiq_attempt a JOIN aiq_registration r ON r.user_id = a.user_id
       LEFT JOIN aiq_institution i ON i.code = r.institution_code
      WHERE ${where} ORDER BY ${rankCol} ASC, a.time_ms ASC LIMIT $${params.length}`,
    params
  );
  return rows.map((r) => ({ rank: Number(r.rank), name: r.name, track: r.track, show_name: !!r.show_name, institution: r.institution, state: r.state, score: Number(r.score), award: r.award || null }));
}

/** Finalists view for admin: top N per track with contact details. */
export async function topOfTrack(track: Track, n: number) {
  const { rows } = await aq(
    `SELECT a.user_id, a.rank_national, a.score, a.time_ms, a.tab_switches, a.flagged, a.award, r.name, r.email, r.phone,
            r.institution_name, r.state, r.parent_name, r.parent_email
       FROM aiq_attempt a JOIN aiq_registration r ON r.user_id = a.user_id
      WHERE a.track = $1 AND a.status = 'submitted' AND a.dry_run = FALSE AND a.rank_national IS NOT NULL
      ORDER BY a.rank_national ASC LIMIT $2`,
    [track, n]
  );
  return rows.map((r) => ({ ...r, rank_national: Number(r.rank_national), score: Number(r.score), time_ms: Number(r.time_ms), tab_switches: Number(r.tab_switches) }));
}

// ---------------------------------------------------------------------------
// Certificates
// ---------------------------------------------------------------------------


const cRow = (r: any): AiqCertificate | null =>
  r
    ? {
        serial: r.serial, user_id: r.user_id, kind: r.kind, title: r.title, recipient_name: r.recipient_name,
        recipient_email: r.recipient_email, institution: r.institution, track: r.track, score: Number(r.score),
        correct: Number(r.correct), total: Number(r.total), rank_national: num(r.rank_national), percentile: num(r.percentile),
        tested_at: r.tested_at, issued_at: r.issued_at, signature: r.signature, signing_key_id: r.signing_key_id,
        status: r.status === 'revoked' ? 'revoked' : 'active', revoked_reason: r.revoked_reason || '', revoked_at: r.revoked_at || null,
      }
    : null;

export async function certificateBySerial(serial: string): Promise<AiqCertificate | null> {
  const { rows } = await aq('SELECT * FROM aiq_certificate WHERE serial = $1', [serial]);
  return cRow(rows[0]);
}

export async function activeCertificateFor(userId: string): Promise<AiqCertificate | null> {
  const { rows } = await aq(`SELECT * FROM aiq_certificate WHERE user_id = $1 AND status = 'active' ORDER BY issued_at DESC LIMIT 1`, [userId]);
  return cRow(rows[0]);
}

export async function insertCertificate(c: AiqCertificate): Promise<void> {
  await aq(
    `INSERT INTO aiq_certificate (serial, user_id, kind, title, recipient_name, recipient_email, institution, track, score, correct, total,
      rank_national, percentile, tested_at, issued_at, signature, signing_key_id, status, revoked_reason, revoked_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'active','',NULL)`,
    [c.serial, c.user_id, c.kind, c.title, c.recipient_name, c.recipient_email, c.institution, c.track, c.score, c.correct, c.total,
      c.rank_national, c.percentile, c.tested_at, c.issued_at, c.signature, c.signing_key_id]
  );
}

export async function revokeCertificate(serial: string, reason: string, atIso: string): Promise<void> {
  await aq(`UPDATE aiq_certificate SET status = 'revoked', revoked_reason = $2, revoked_at = $3 WHERE serial = $1 AND status = 'active'`, [serial, reason, atIso]);
}

export async function certificateCounts() {
  const { rows } = await aq(`SELECT kind, COUNT(*) AS n FROM aiq_certificate WHERE status = 'active' GROUP BY kind`);
  return Object.fromEntries(rows.map((r) => [r.kind, Number(r.n)])) as Record<string, number>;
}

import crypto from 'crypto';
import { getPool } from '../db/client';
import { User } from '../data/db';
import { HqAuthority, writeHqAudit } from './access';
import { HqError, createApproval, registerApprovalEffect } from './store';
import { inCollegeScope } from './rules';
import { hqCan } from './permissions';
import { allowRun, runSuite, runnerConfigured, MAX_CODE_BYTES } from '../lib/codeRunner';
import { BlueprintSpec, CODE_LANGS, PoolItem, drawPaper } from './assessment';
import {
  FrozenItem,
  PaperSection,
  PILOT_RULES,
  Response,
  TRACK_RULE,
  TRACK_RULE_VERSION,
  itemStatistics,
  paperFrom,
  placeTrack,
  releaseChecks,
  rescoreFlat,
  scoreAttempt,
  scoreItem,
} from './scoring';
import { programmePortal, trackFromSections } from './examPortal';

/** Where the exam team runs TiEEdu Exam (links from the HQ control room). */
const EXAM_CONSOLE = (process.env.EXAM_PORTAL_URL || 'https://exam.tieedu.in').replace(/\/$/, '');

/**
 * Fellowship HQ phase 2b — the entry test itself (FELLOWSHIP_PORTAL_PLAN.md §4.6, §7.2).
 *
 * Server-authoritative: the clock, the section a student is in, strikes and
 * the paper all live here; the browser only shows them. A paper is drawn per
 * student from the programme's published blueprint and frozen by item
 * version, so later edits to an item never change a paper already sat.
 */

type Q = { query: (text: string, params?: any[]) => Promise<any> };
async function tx<T>(fn: (c: Q) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}
const iso = (v: any) => (v ? new Date(v).toISOString() : null);
const j = <T>(v: any, fb: T): T => (v === null || v === undefined ? fb : typeof v === 'string' ? (JSON.parse(v) as T) : (v as T));

/** Students may start up to this many minutes after the invigilator starts the slot. */
export const LATE_ENTRY_MINUTES = 30;
/** Answers that arrive this late after a section ends are still accepted (network delay). */
const GRACE_MS = 30_000;
export const MAX_EXTRA_MINUTES = 30;

// ---------------------------------------------------------------------------
// Attempt state
// ---------------------------------------------------------------------------

interface AttemptRow {
  attempt_id: string;
  programme_id: string;
  enrol_id: string;
  user_id: string;
  slot_id: string;
  blueprint_id: string;
  paper: PaperSection[];
  status: 'in_progress' | 'submitted' | 'auto_submitted' | 'voided';
  section_index: number;
  section_started_at: Date;
  extra_minutes: number;
  strikes: number;
  resit_required: boolean;
  started_at: Date;
  submitted_at: Date | null;
  /** E8d-2: 'exam' = taken on TiEEdu Exam (the clock and paper live there). */
  source: string;
  integrity: string | null;
}

const toAttempt = (r: any): AttemptRow => ({
  attempt_id: r.attempt_id,
  programme_id: r.programme_id,
  enrol_id: r.enrol_id,
  user_id: r.user_id,
  slot_id: r.slot_id,
  blueprint_id: r.blueprint_id,
  paper: j(r.paper, []),
  status: r.status,
  section_index: Number(r.section_index),
  section_started_at: new Date(r.section_started_at),
  extra_minutes: Number(r.extra_minutes || 0),
  strikes: Number(r.strikes || 0),
  resit_required: !!r.resit_required,
  started_at: new Date(r.started_at),
  submitted_at: r.submitted_at ? new Date(r.submitted_at) : null,
  source: r.source || 'hq',
  integrity: r.integrity ?? null,
});

const sectionDeadline = (a: AttemptRow) =>
  new Date(a.section_started_at.getTime() + (a.paper[a.section_index]?.minutes || 0) * 60_000 + a.extra_minutes * 60_000);

/**
 * Moves an attempt forward when sections have run out of time. A section that
 * ends while the student is away starts the next one at its deadline, not
 * "now", so being offline never buys time.
 */
async function sync(c: Q, a: AttemptRow, now = new Date()): Promise<AttemptRow> {
  if (a.status !== 'in_progress') return a;
  // E8d-2: TiEEdu Exam keeps the clock for its attempts; results arrive as events.
  if (a.source === 'exam') return a;
  let changed = false;
  while (a.status === 'in_progress' && now.getTime() > sectionDeadline(a).getTime() + GRACE_MS) {
    const end = sectionDeadline(a);
    a.section_index += 1;
    a.section_started_at = end;
    a.extra_minutes = 0;
    changed = true;
    if (a.section_index >= a.paper.length) {
      a.status = 'submitted';
      a.submitted_at = end;
    }
  }
  if (changed) {
    await c.query(`UPDATE fellow_attempt SET section_index=$2, section_started_at=$3, extra_minutes=$4, status=$5, submitted_at=$6 WHERE attempt_id=$1`, [
      a.attempt_id,
      a.section_index,
      a.section_started_at,
      a.extra_minutes,
      a.status,
      a.submitted_at,
    ]);
    if (a.status !== 'in_progress') await finalize(c, a.attempt_id);
  }
  return a;
}

async function programmeBySlug(c: Q, slug: string) {
  const r = await c.query(`SELECT * FROM fellow_programme WHERE slug=$1`, [String(slug || '').toLowerCase()]);
  if (!r.rows?.length) throw new HqError(404, 'Programme not found');
  return r.rows[0];
}

async function myEnrolment(c: Q, programmeId: string, userId: string) {
  const r = await c.query(`SELECT * FROM fellow_enrolment WHERE programme_id=$1 AND user_id=$2 AND status='registered'`, [programmeId, userId]);
  if (!r.rows?.length) throw new HqError(403, 'Register for the programme first.');
  return r.rows[0];
}

async function frozenItems(c: Q, paper: PaperSection[]): Promise<Map<string, any>> {
  const refs = paper.flatMap((s) => s.items);
  const out = new Map<string, any>();
  if (!refs.length) return out;
  const r = await c.query(
    `SELECT v.item_id, v.version, v.content, i.code FROM fellow_item_version v JOIN fellow_item i ON i.item_id = v.item_id
      WHERE (v.item_id, v.version) IN (${refs.map((_, k) => `($${2 * k + 1}, $${2 * k + 2}::int)`).join(',')})`,
    refs.flatMap((x) => [x.item_id, x.version])
  );
  for (const row of r.rows || []) out.set(row.item_id, { ...j<any>(row.content, {}), item_id: row.item_id, code: row.code });
  return out;
}

// ---------------------------------------------------------------------------
// Student: status, start, view, answer, run, strike, next section, submit
// ---------------------------------------------------------------------------

export async function testStatus(user: User, slug: string) {
  const c = getPool();
  const p = await programmeBySlug(c, slug);
  const e = await c.query(`SELECT enrol_id FROM fellow_enrolment WHERE programme_id=$1 AND user_id=$2 AND status='registered'`, [p.programme_id, user.id]);
  if (!e.rows?.length) return { state: 'not_registered' as const, exam_portal: !!programmePortal(p) };
  const enrolId = e.rows[0].enrol_id;
  const exam = !!programmePortal(p);
  const at = await c.query(`SELECT * FROM fellow_attempt WHERE programme_id=$1 AND enrol_id=$2 AND status <> 'voided' ORDER BY started_at DESC LIMIT 1`, [p.programme_id, enrolId]);
  if (at.rows?.length) {
    const a = await sync(c, toAttempt(at.rows[0]));
    if (a.status === 'in_progress') return { state: 'in_progress' as const, exam_portal: exam };
    return { state: 'finished' as const, resit_required: a.resit_required, released: !!p.results_released_at, exam_portal: exam };
  }
  const b = await c.query(
    `SELECT s.* FROM fellow_booking k JOIN fellow_slot s ON s.slot_id=k.slot_id WHERE k.enrol_id=$1 AND k.status='booked' AND s.status <> 'cancelled'`,
    [enrolId]
  );
  const slot = b.rows?.[0];
  if (!slot) return { state: 'no_slot' as const, exam_portal: exam };
  // E8d-2: on TiEEdu Exam the slot's start, late entry and door check-in are TiEEdu Exam's.
  if (exam) {
    return {
      state: slot.exam_sitting_id ? ('ready' as const) : ('waiting' as const),
      slot: { starts_at: iso(slot.starts_at), room: slot.room, started: !!slot.exam_sitting_id },
      has_blueprint: true,
      exam_portal: true,
    };
  }
  const now = Date.now();
  const startedAt = slot.started_at ? new Date(slot.started_at).getTime() : null;
  const open = startedAt !== null && now >= startedAt && now <= startedAt + LATE_ENTRY_MINUTES * 60_000;
  return {
    state: open ? ('ready' as const) : startedAt !== null && now > startedAt + LATE_ENTRY_MINUTES * 60_000 ? ('missed' as const) : ('waiting' as const),
    slot: { starts_at: iso(slot.starts_at), room: slot.room, started: startedAt !== null },
    has_blueprint: !!p.blueprint_id,
    exam_portal: false,
  };
}

export async function startAttempt(user: User, slug: string) {
  return tx(async (c) => {
    const p = await programmeBySlug(c, slug);
    if (programmePortal(p)) throw new HqError(409, 'This test runs on TiEEdu Exam. Use "Start on TiEEdu Exam".');
    const enrol = await myEnrolment(c, p.programme_id, user.id);
    await c.query(`SELECT enrol_id FROM fellow_enrolment WHERE enrol_id=$1 FOR UPDATE`, [enrol.enrol_id]);
    const existing = await c.query(`SELECT attempt_id FROM fellow_attempt WHERE programme_id=$1 AND enrol_id=$2 AND status <> 'voided'`, [p.programme_id, enrol.enrol_id]);
    if (existing.rows?.length) return { attempt_id: existing.rows[0].attempt_id, resumed: true };
    const b = await c.query(
      `SELECT s.* FROM fellow_booking k JOIN fellow_slot s ON s.slot_id=k.slot_id WHERE k.enrol_id=$1 AND k.status='booked' AND s.status <> 'cancelled'`,
      [enrol.enrol_id]
    );
    const slot = b.rows?.[0];
    if (!slot) throw new HqError(409, 'You have no test slot booked.');
    if (!slot.started_at) throw new HqError(409, 'Your slot has not been started by the invigilator yet. Wait in the lab.');
    const startedAt = new Date(slot.started_at).getTime();
    if (Date.now() > startedAt + LATE_ENTRY_MINUTES * 60_000) throw new HqError(409, `Entry closed ${LATE_ENTRY_MINUTES} minutes after the slot started. Speak to the invigilator about a re-sit.`);
    if (!p.blueprint_id) throw new HqError(409, 'The test paper is not set for this programme yet. Tell the invigilator.');
    const bp = await c.query(`SELECT * FROM fellow_blueprint WHERE blueprint_id=$1 AND status='published'`, [p.blueprint_id]);
    if (!bp.rows?.length) throw new HqError(409, 'The test blueprint is not published. Tell the invigilator.');
    const spec = j<BlueprintSpec>(bp.rows[0].spec, { sections: [] });
    const statuses = bp.rows[0].purpose === 'live' ? ['live'] : ['approved', 'live'];
    const poolR = await c.query(
      `SELECT i.item_id, i.section, i.domain, i.difficulty, i.passage_id, i.p_value, i.version FROM fellow_item i LEFT JOIN fellow_passage ps ON ps.passage_id=i.passage_id
        WHERE i.status = ANY($1::text[]) AND (i.passage_id IS NULL OR ps.status='approved')`,
      [statuses]
    );
    const pool: PoolItem[] = (poolR.rows || []).map((x: any) => ({ item_id: x.item_id, section: x.section, domain: x.domain, difficulty: x.difficulty, passage_id: x.passage_id ?? null, p_value: x.p_value === null ? null : Number(x.p_value) }));
    const versions = new Map<string, number>((poolR.rows || []).map((x: any) => [x.item_id, Number(x.version)]));
    const seed = crypto.randomBytes(4).readUInt32BE(0);
    const drawn = drawPaper(spec, pool, seed);
    if (drawn.shortages.length) throw new HqError(409, 'The question bank cannot fill a paper right now. Tell the invigilator; nothing was started.');
    const paper = paperFrom(spec, drawn.sections, versions);
    const ins = await c.query(
      `INSERT INTO fellow_attempt (programme_id, enrol_id, user_id, slot_id, blueprint_id, seed, paper) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING attempt_id`,
      [p.programme_id, enrol.enrol_id, user.id, slot.slot_id, p.blueprint_id, seed, JSON.stringify(paper)]
    );
    const ids = paper.flatMap((s) => s.items.map((x) => x.item_id));
    await c.query(`UPDATE fellow_item SET exposure = exposure + 1 WHERE item_id = ANY($1::text[])`, [ids]);
    await writeHqAudit({ actor_id: user.id, actor_email: user.email, action: 'test.start', object_type: 'attempt', object_id: ins.rows[0].attempt_id, college_id: p.college_id, after: { slot_id: slot.slot_id, seed, items: ids.length } }, c);
    return { attempt_id: ins.rows[0].attempt_id, resumed: false };
  });
}

async function currentAttempt(c: Q, user: User, slug: string, lock = false) {
  const p = await programmeBySlug(c, slug);
  const r = await c.query(`SELECT * FROM fellow_attempt WHERE programme_id=$1 AND user_id=$2 AND status <> 'voided' ORDER BY started_at DESC LIMIT 1 ${lock ? 'FOR UPDATE' : ''}`, [p.programme_id, user.id]);
  if (!r.rows?.length) throw new HqError(404, 'You have not started the test.');
  return { p, a: await sync(c, toAttempt(r.rows[0])) };
}

/** The student's view: the current section only, no keys, server time left. */
export async function attemptView(user: User, slug: string) {
  const c = getPool();
  const { a } = await currentAttempt(c, user, slug);
  await c.query(`UPDATE fellow_attempt SET last_seen_at=NOW() WHERE attempt_id=$1`, [a.attempt_id]);
  if (a.status !== 'in_progress') return { status: a.status, resit_required: a.resit_required };
  const s = a.paper[a.section_index];
  const items = await frozenItems(c, [s]);
  const resp = await c.query(`SELECT item_id, answer, code FROM fellow_response WHERE attempt_id=$1`, [a.attempt_id]);
  const saved = new Map((resp.rows || []).map((x: any) => [x.item_id, { answer: j(x.answer, null), code: j(x.code, null) }]));
  let passage = null;
  if (s.passage_id) {
    const pr = await c.query(`SELECT title, body FROM fellow_passage WHERE passage_id=$1`, [s.passage_id]);
    passage = pr.rows?.[0] || null;
  }
  return {
    status: a.status,
    strikes: a.strikes,
    section: { index: a.section_index, count: a.paper.length, code: s.code, minutes: s.minutes },
    sections: a.paper.map((x) => ({ code: x.code, minutes: x.minutes, items: x.items.length })),
    seconds_left: Math.max(0, Math.round((sectionDeadline(a).getTime() - Date.now()) / 1000)),
    passage,
    items: s.items.map((ref, n) => {
      const it = items.get(ref.item_id);
      const coding = it.coding ? { languages: it.coding.languages, starter: it.coding.starter || {}, samples: (it.coding.tests || []).filter((t: any) => t.sample) } : null;
      return { n: n + 1, item_id: ref.item_id, kind: it.kind, stem: it.stem, options: it.options || [], coding, saved: saved.get(ref.item_id) || null };
    }),
  };
}

function checkAnswer(it: any, body: { answer?: unknown; code?: { lang: string; code: string } }) {
  if (it.kind === 'coding') {
    const code = body.code;
    if (!code || typeof code.code !== 'string' || !CODE_LANGS.includes(code.lang as any)) throw new HqError(400, 'Choose a language and write your code.');
    if (!it.coding.languages.includes(code.lang)) throw new HqError(400, 'That language is not allowed for this problem.');
    if (Buffer.byteLength(code.code, 'utf8') > MAX_CODE_BYTES) throw new HqError(413, 'Code is larger than 64 KB.');
    return { answer: null, code: { lang: code.lang, code: code.code } };
  }
  if (it.kind === 'numeric') {
    const v = body.answer;
    if (v === null || v === undefined || v === '') return { answer: null, code: null };
    if (!Number.isFinite(Number(v))) throw new HqError(400, 'Enter a number.');
    return { answer: String(v).slice(0, 40), code: null };
  }
  const ids = new Set((it.options || []).map((o: any) => o.id));
  const given = Array.isArray(body.answer) ? [...new Set(body.answer.map(String))] : [];
  if (given.some((g) => !ids.has(g))) throw new HqError(400, 'Unknown option.');
  if (it.kind === 'mcq_single' && given.length > 1) throw new HqError(400, 'Choose one option.');
  return { answer: given, code: null };
}

export async function saveAnswer(user: User, slug: string, itemId: string, body: { answer?: unknown; code?: { lang: string; code: string } }) {
  return tx(async (c) => {
    const { a } = await currentAttempt(c, user, slug, true);
    if (a.status !== 'in_progress') throw new HqError(409, 'Your test has been submitted; answers can no longer change.');
    const s = a.paper[a.section_index];
    if (!s.items.some((x) => x.item_id === itemId)) throw new HqError(409, 'That question is not in your current section.');
    const it = (await frozenItems(c, [{ ...s, items: s.items.filter((x) => x.item_id === itemId) }])).get(itemId);
    const v = checkAnswer(it, body);
    await c.query(
      `INSERT INTO fellow_response (attempt_id, item_id, answer, code, saved_at) VALUES ($1,$2,$3,$4,NOW())
       ON CONFLICT (attempt_id, item_id) DO UPDATE SET answer=EXCLUDED.answer, code=EXCLUDED.code, saved_at=NOW()`,
      [a.attempt_id, itemId, JSON.stringify(v.answer), JSON.stringify(v.code)]
    );
    await c.query(`UPDATE fellow_attempt SET last_seen_at=NOW() WHERE attempt_id=$1`, [a.attempt_id]);
    return { saved_at: new Date().toISOString(), seconds_left: Math.max(0, Math.round((sectionDeadline(a).getTime() - Date.now()) / 1000)) };
  });
}

/** Runs the student's code on the SAMPLE tests only. Hidden tests run once, after submission. */
export async function runSamples(user: User, slug: string, itemId: string, lang: string, code: string) {
  const { a } = await currentAttempt(getPool(), user, slug);
  if (a.status !== 'in_progress') throw new HqError(409, 'Your test has been submitted.');
  const s = a.paper[a.section_index];
  if (!s.items.some((x) => x.item_id === itemId)) throw new HqError(409, 'That problem is not in your current section.');
  const it = (await frozenItems(getPool(), [{ ...s, items: s.items.filter((x) => x.item_id === itemId) }])).get(itemId);
  if (it?.kind !== 'coding') throw new HqError(400, 'Not a coding problem.');
  checkAnswer(it, { code: { lang, code } });
  if (!runnerConfigured()) throw new HqError(503, 'The code runner is not available. Your code is still saved; tell the invigilator.');
  if (!allowRun(user.id, 12)) throw new HqError(429, 'Too many runs in a minute. Wait a moment.');
  const suite = await runSuite(lang as any, code, (it.coding.tests || []).filter((t: any) => t.sample));
  return { verdict: suite.verdict, passed: suite.passed, total: suite.total, tests: suite.tests, compile_error: suite.compile_error || null };
}

export async function recordStrike(user: User, slug: string, reason: string) {
  return tx(async (c) => {
    const { p, a } = await currentAttempt(c, user, slug, true);
    if (a.status !== 'in_progress') return { strikes: a.strikes, status: a.status };
    const strikes = a.strikes + 1;
    const out = strikes >= 3;
    await c.query(
      `UPDATE fellow_attempt SET strikes=$2, status=CASE WHEN $3::boolean THEN 'auto_submitted' ELSE status END, submitted_at=CASE WHEN $3::boolean THEN NOW() ELSE submitted_at END,
              resit_required = resit_required OR $3::boolean WHERE attempt_id=$1`,
      [a.attempt_id, strikes, out]
    );
    await c.query(`INSERT INTO fellow_incident (programme_id, slot_id, attempt_id, kind, note, by_id, by_email) VALUES ($1,$2,$3,'strike',$4,$5,$6)`, [
      p.programme_id,
      a.slot_id,
      a.attempt_id,
      `Strike ${strikes}: ${String(reason || '').slice(0, 200)}`,
      user.id,
      user.email,
    ]);
    if (out) await finalize(c, a.attempt_id);
    return { strikes, status: out ? 'auto_submitted' : 'in_progress' };
  });
}

export async function nextSection(user: User, slug: string) {
  return tx(async (c) => {
    const { a } = await currentAttempt(c, user, slug, true);
    if (a.status !== 'in_progress') throw new HqError(409, 'Your test has been submitted.');
    const last = a.section_index + 1 >= a.paper.length;
    await c.query(
      `UPDATE fellow_attempt SET section_index=section_index+1, section_started_at=NOW(), extra_minutes=0, status=$2, submitted_at=$3 WHERE attempt_id=$1`,
      [a.attempt_id, last ? 'submitted' : 'in_progress', last ? new Date() : null]
    );
    if (last) await finalize(c, a.attempt_id);
    return { finished: last };
  });
}

export async function submitAttempt(user: User, slug: string) {
  return tx(async (c) => {
    const { p, a } = await currentAttempt(c, user, slug, true);
    if (a.status !== 'in_progress') return { status: a.status };
    await c.query(`UPDATE fellow_attempt SET status='submitted', submitted_at=NOW() WHERE attempt_id=$1`, [a.attempt_id]);
    await finalize(c, a.attempt_id);
    await writeHqAudit({ actor_id: user.id, actor_email: user.email, action: 'test.submit', object_type: 'attempt', object_id: a.attempt_id, college_id: p.college_id }, c);
    return { status: 'submitted' };
  });
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

/** After submission: queue coding answers for hidden tests, or score at once when there are none. */
async function finalize(c: Q, attemptId: string) {
  const a = toAttempt((await c.query(`SELECT * FROM fellow_attempt WHERE attempt_id=$1`, [attemptId])).rows[0]);
  const codingIds = a.paper.filter((s) => s.code === 'B2').flatMap((s) => s.items.map((x) => x.item_id));
  if (codingIds.length) {
    await c.query(`UPDATE fellow_response SET coding_status='pending' WHERE attempt_id=$1 AND item_id = ANY($2::text[]) AND code IS NOT NULL AND code::text <> 'null' AND coding_status IS NULL`, [attemptId, codingIds]);
  }
  const pending = await c.query(`SELECT 1 FROM fellow_response WHERE attempt_id=$1 AND coding_status='pending' LIMIT 1`, [attemptId]);
  if (!pending.rows?.length) await computeScore(c, attemptId);
}

async function computeScore(c: Q, attemptId: string) {
  const a = toAttempt((await c.query(`SELECT * FROM fellow_attempt WHERE attempt_id=$1`, [attemptId])).rows[0]);
  const items = await frozenItems(c, a.paper);
  const frozen = new Map<string, FrozenItem>([...items.entries()].map(([k, v]) => [k, { item_id: k, kind: v.kind, answer: v.answer, domain: v.domain, section: v.section }]));
  const resp = await c.query(`SELECT item_id, answer, coding_share FROM fellow_response WHERE attempt_id=$1`, [attemptId]);
  const responses: Response[] = (resp.rows || []).map((x: any) => ({ item_id: x.item_id, answer: j(x.answer, null), coding_share: x.coding_share === null ? null : Number(x.coding_share) }));
  const s = scoreAttempt(a.paper, frozen, responses);
  await c.query(
    `INSERT INTO fellow_score (attempt_id, programme_id, enrol_id, sections, domains, track_score) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (attempt_id) DO UPDATE SET sections=EXCLUDED.sections, domains=EXCLUDED.domains, track_score=EXCLUDED.track_score, scored_at=NOW()`,
    [attemptId, a.programme_id, a.enrol_id, JSON.stringify(s.sections), JSON.stringify(s.domains), s.track_score]
  );
}

/** Runs hidden tests for queued coding answers. Called on a timer and from HQ. */
export async function runCodingQueue(limit = 6): Promise<{ done: number; waiting: number }> {
  if (!runnerConfigured()) {
    const w = await getPool().query(`SELECT COUNT(*) AS n FROM fellow_response WHERE coding_status='pending'`);
    return { done: 0, waiting: Number(w.rows[0].n) };
  }
  const r = await getPool().query(`SELECT attempt_id, item_id, code FROM fellow_response WHERE coding_status='pending' ORDER BY saved_at LIMIT $1`, [limit]);
  let done = 0;
  for (const row of r.rows || []) {
    const a = toAttempt((await getPool().query(`SELECT * FROM fellow_attempt WHERE attempt_id=$1`, [row.attempt_id])).rows[0]);
    const it = (await frozenItems(getPool(), a.paper)).get(row.item_id);
    const code = j<any>(row.code, null);
    const hidden = (it?.coding?.tests || []).filter((t: any) => !t.sample);
    const suite = await runSuite(code.lang, code.code, hidden);
    if (suite.verdict === 'system_error') {
      await getPool().query(`UPDATE fellow_response SET coding_detail=$3 WHERE attempt_id=$1 AND item_id=$2`, [row.attempt_id, row.item_id, JSON.stringify({ last_error: suite.compile_error || 'runner error', at: new Date().toISOString() })]);
      continue; // stays pending; retried next round
    }
    const share = suite.total ? suite.passed / suite.total : 0;
    await tx(async (c) => {
      await c.query(`UPDATE fellow_response SET coding_status='done', coding_share=$3, coding_detail=$4 WHERE attempt_id=$1 AND item_id=$2`, [
        row.attempt_id,
        row.item_id,
        share,
        JSON.stringify({ verdict: suite.verdict, passed: suite.passed, total: suite.total }),
      ]);
      const left = await c.query(`SELECT 1 FROM fellow_response WHERE attempt_id=$1 AND coding_status='pending' LIMIT 1`, [row.attempt_id]);
      if (!left.rows?.length) await computeScore(c, row.attempt_id);
    });
    done++;
  }
  const w = await getPool().query(`SELECT COUNT(*) AS n FROM fellow_response WHERE coding_status='pending'`);
  return { done, waiting: Number(w.rows[0].n) };
}

let codingTimer: NodeJS.Timeout | null = null;
export function startCodingQueue(intervalMs = 20_000) {
  if (codingTimer) return;
  codingTimer = setInterval(() => {
    runCodingQueue().catch((e) => console.log('💡 [HQ] coding queue: ' + (e?.message || e)));
  }, intervalMs);
  codingTimer.unref?.();
}

// ---------------------------------------------------------------------------
// HQ: test-day control room
// ---------------------------------------------------------------------------

async function programmeFor(c: Q, actor: HqAuthority, id: string) {
  const r = await c.query(`SELECT * FROM fellow_programme WHERE programme_id=$1`, [id]);
  if (!r.rows?.length || !inCollegeScope(actor, r.rows[0].college_id)) throw new HqError(404, 'Programme not found');
  return r.rows[0];
}

export async function setProgrammeBlueprint(actor: HqAuthority, id: string, blueprintId: string) {
  return tx(async (c) => {
    const p = await programmeFor(c, actor, id);
    if (p.results_released_at) throw new HqError(409, 'Results are released; the blueprint is fixed.');
    const started = await c.query(`SELECT 1 FROM fellow_attempt WHERE programme_id=$1 LIMIT 1`, [id]);
    if (started.rows?.length) throw new HqError(409, 'Students have started the test; the blueprint cannot change now.');
    const bp = await c.query(`SELECT purpose FROM fellow_blueprint WHERE blueprint_id=$1 AND status='published'`, [blueprintId]);
    if (!bp.rows?.length) throw new HqError(400, 'Choose a published blueprint.');
    await c.query(`UPDATE fellow_programme SET blueprint_id=$2, updated_at=NOW() WHERE programme_id=$1`, [id, blueprintId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'programme.blueprint', object_type: 'programme', object_id: id, college_id: p.college_id, before: { blueprint_id: p.blueprint_id }, after: { blueprint_id: blueprintId } }, c);
    return { ok: true };
  });
}

export async function controlRoom(actor: HqAuthority, id: string, slotId: string | null) {
  const c = getPool();
  const p = await programmeFor(c, actor, id);
  const slots = await c.query(
    `SELECT s.slot_id, s.starts_at, s.room, s.capacity, s.status, s.started_at, s.exam_sitting_id,
            (SELECT COUNT(*) FROM fellow_booking b WHERE b.slot_id=s.slot_id AND b.status='booked') AS booked,
            (SELECT COUNT(*) FROM fellow_attempt a WHERE a.slot_id=s.slot_id AND a.status <> 'voided') AS started,
            (SELECT COUNT(*) FROM fellow_attempt a WHERE a.slot_id=s.slot_id AND a.status='in_progress') AS in_progress,
            (SELECT COUNT(*) FROM fellow_attempt a WHERE a.slot_id=s.slot_id AND a.status IN ('submitted','auto_submitted')) AS finished,
            (SELECT COUNT(*) FROM fellow_attempt a WHERE a.slot_id=s.slot_id AND a.strikes > 0 AND a.status <> 'voided') AS with_strikes
       FROM fellow_slot s WHERE s.programme_id=$1 AND s.status <> 'cancelled' ORDER BY s.starts_at`,
    [id]
  );
  let students: any[] = [];
  if (slotId) {
    const r = await c.query(
      `SELECT e.roll_no, e.name, e.enrol_id, a.attempt_id, a.status, a.section_index, a.strikes, a.last_seen_at, a.resit_required, a.paper, a.section_started_at, a.extra_minutes, a.source, a.integrity
         FROM fellow_booking k JOIN fellow_enrolment e ON e.enrol_id=k.enrol_id
         LEFT JOIN fellow_attempt a ON a.enrol_id=e.enrol_id AND a.programme_id=k.programme_id AND a.status <> 'voided'
        WHERE k.slot_id=$1 AND k.status='booked' ORDER BY e.roll_no`,
      [slotId]
    );
    students = (r.rows || []).map((x: any) => {
      let secondsLeft: number | null = null;
      const onExam = x.source === 'exam';
      if (x.attempt_id && x.status === 'in_progress' && !onExam) {
        const a = toAttempt({ ...x, programme_id: id, enrol_id: x.enrol_id, user_id: '', slot_id: slotId, blueprint_id: '', started_at: x.section_started_at });
        secondsLeft = Math.max(0, Math.round((sectionDeadline(a).getTime() - Date.now()) / 1000));
      }
      return {
        roll_no: x.roll_no,
        name: x.name,
        attempt_id: x.attempt_id || null,
        status: x.attempt_id ? x.status : 'not_started',
        section: x.attempt_id && !onExam ? `${Number(x.section_index) + 1} of ${j<any[]>(x.paper, []).length}` : null,
        on_exam: onExam,
        integrity: x.integrity ?? null,
        strikes: Number(x.strikes || 0),
        resit_required: !!x.resit_required,
        last_seen_at: iso(x.last_seen_at),
        seconds_left: secondsLeft,
      };
    });
  }
  const inc = await c.query(`SELECT * FROM fellow_incident WHERE programme_id=$1 ORDER BY at DESC LIMIT 100`, [id]);
  const portal = programmePortal(p);
  return {
    blueprint_id: p.blueprint_id,
    exam_portal: portal,
    exam_console: portal ? EXAM_CONSOLE : null,
    slots: (slots.rows || []).map((x: any) => ({
      exam_sitting_id: x.exam_sitting_id ?? null,
      exam_control_room: portal && x.exam_sitting_id ? `${EXAM_CONSOLE}/ops/sittings/${x.exam_sitting_id}/live` : null,
      slot_id: x.slot_id,
      starts_at: iso(x.starts_at),
      room: x.room,
      status: x.status,
      started_at: iso(x.started_at),
      booked: Number(x.booked),
      started: Number(x.started),
      in_progress: Number(x.in_progress),
      finished: Number(x.finished),
      with_strikes: Number(x.with_strikes),
    })),
    students,
    incidents: (inc.rows || []).map((x: any) => ({ incident_id: x.incident_id, slot_id: x.slot_id, attempt_id: x.attempt_id, kind: x.kind, note: x.note, by_email: x.by_email, at: iso(x.at) })),
  };
}

export const ROOM_CHECKLIST = ['Every seat logged in to the right account', 'College ID checked for every student', 'Phones away from desks', 'Invigilators present (1 per 30 seats)', 'Seat plan recorded'];

export async function startSlot(actor: HqAuthority, id: string, slotId: string, confirmed: string[]) {
  const missing = ROOM_CHECKLIST.filter((x) => !confirmed.includes(x));
  if (missing.length) throw new HqError(400, `Confirm the room checklist first: ${missing.join('; ')}.`);
  return tx(async (c) => {
    const p = await programmeFor(c, actor, id);
    if (programmePortal(p)) throw new HqError(409, 'This test runs on TiEEdu Exam: the invigilator starts the slot and checks students in there.');
    if (!p.blueprint_id) throw new HqError(409, 'Set the test blueprint for this programme before starting a slot.');
    const s = await c.query(`SELECT * FROM fellow_slot WHERE slot_id=$1 AND programme_id=$2 FOR UPDATE`, [slotId, id]);
    if (!s.rows?.length) throw new HqError(404, 'Slot not found');
    if (s.rows[0].status === 'cancelled') throw new HqError(409, 'This slot is cancelled.');
    if (s.rows[0].started_at) throw new HqError(409, 'This slot has already started.');
    const startsAt = new Date(s.rows[0].starts_at).getTime();
    if (Math.abs(Date.now() - startsAt) > 60 * 60_000) throw new HqError(409, 'A slot can be started only within an hour of its scheduled time.');
    await c.query(`UPDATE fellow_slot SET started_at=NOW(), started_by=$2 WHERE slot_id=$1`, [slotId, actor.userId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'slot.start', object_type: 'programme', object_id: id, college_id: p.college_id, after: { slot_id: slotId, checklist: confirmed } }, c);
    return { ok: true };
  });
}

export async function grantExtraTime(actor: HqAuthority, id: string, attemptId: string, minutes: number, reason: string) {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_EXTRA_MINUTES) throw new HqError(400, `Extra time is 1 to ${MAX_EXTRA_MINUTES} minutes.`);
  if (!reason.trim()) throw new HqError(400, 'Say why (power cut, accommodation, device change).');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, id);
    const r = await c.query(`SELECT * FROM fellow_attempt WHERE attempt_id=$1 AND programme_id=$2 FOR UPDATE`, [attemptId, id]);
    if (!r.rows?.length) throw new HqError(404, 'Attempt not found');
    const a = await sync(c, toAttempt(r.rows[0]));
    if (a.source === 'exam') throw new HqError(409, 'This attempt runs on TiEEdu Exam: give extra time in its control room.');
    if (a.status !== 'in_progress') throw new HqError(409, 'This attempt is no longer in progress.');
    await c.query(`UPDATE fellow_attempt SET extra_minutes = extra_minutes + $2 WHERE attempt_id=$1`, [attemptId, minutes]);
    await c.query(`INSERT INTO fellow_incident (programme_id, slot_id, attempt_id, kind, note, by_id, by_email) VALUES ($1,$2,$3,'extra_time',$4,$5,$6)`, [id, a.slot_id, attemptId, `+${minutes} min: ${reason}`, actor.userId, actor.email]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'attempt.extra_time', object_type: 'attempt', object_id: attemptId, college_id: p.college_id, after: { minutes }, reason }, c);
    return { ok: true };
  });
}

/** Voids an attempt so the student can re-sit in a later slot. The old answers are kept for the record. */
export async function voidAttempt(actor: HqAuthority, id: string, attemptId: string, reason: string) {
  if (!reason.trim()) throw new HqError(400, 'Say why the attempt is void.');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, id);
    if (p.results_released_at) throw new HqError(409, 'Results are released. A late re-sit goes through the programme head.');
    const r = await c.query(`UPDATE fellow_attempt SET status='voided', void_reason=$3 WHERE attempt_id=$1 AND programme_id=$2 AND status <> 'voided' RETURNING slot_id`, [attemptId, id, reason]);
    if (!r.rowCount) throw new HqError(404, 'Attempt not found or already void');
    await c.query(`DELETE FROM fellow_score WHERE attempt_id=$1`, [attemptId]);
    await c.query(`UPDATE fellow_response SET coding_status=NULL WHERE attempt_id=$1 AND coding_status='pending'`, [attemptId]);
    await c.query(`INSERT INTO fellow_incident (programme_id, slot_id, attempt_id, kind, note, by_id, by_email) VALUES ($1,$2,$3,'void',$4,$5,$6)`, [id, r.rows[0].slot_id, attemptId, reason, actor.userId, actor.email]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'attempt.void', object_type: 'attempt', object_id: attemptId, college_id: p.college_id, reason }, c);
    return { ok: true };
  });
}

const INCIDENT_KINDS = ['power', 'network', 'unwell', 'device', 'other'];
export async function logIncident(actor: HqAuthority, id: string, input: { slot_id?: string; kind: string; note: string }) {
  if (!INCIDENT_KINDS.includes(input.kind)) throw new HqError(400, 'Choose what happened.');
  if (!input.note.trim()) throw new HqError(400, 'Describe what happened.');
  const p = await programmeFor(getPool(), actor, id);
  await getPool().query(`INSERT INTO fellow_incident (programme_id, slot_id, kind, note, by_id, by_email) VALUES ($1,$2,$3,$4,$5,$6)`, [id, input.slot_id || null, input.kind, input.note.slice(0, 1000), actor.userId, actor.email]);
  await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'incident.log', object_type: 'programme', object_id: id, college_id: p.college_id, after: { kind: input.kind } });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// HQ: results, release, pilot statistics
// ---------------------------------------------------------------------------

async function releaseData(c: Q, id: string) {
  const r = await c.query(
    `SELECT a.attempt_id, a.slot_id, a.status, a.paper, a.resit_required, a.enrol_id, a.source, a.integrity, s.track_score, s.sections, s.domains,
            (SELECT COUNT(*) FROM fellow_response x WHERE x.attempt_id=a.attempt_id AND x.coding_status='pending') AS pending
       FROM fellow_attempt a LEFT JOIN fellow_score s ON s.attempt_id=a.attempt_id
      WHERE a.programme_id=$1 AND a.status <> 'voided'`,
    [id]
  );
  const rows = r.rows || [];
  const attempts = [];
  for (const x of rows) {
    let recomputed: number | null = null;
    const onExam = x.source === 'exam';
    if (onExam) {
      // Scored twice on TiEEdu Exam (it never sends a score its two scorers disagree on); here TRACK is checked again from the stored sections.
      recomputed = trackFromSections(j<any>(x.sections, null));
    } else if (x.track_score !== null && x.track_score !== undefined) {
      const paper = j<PaperSection[]>(x.paper, []);
      const items = await frozenItems(c, paper);
      const frozen = new Map<string, FrozenItem>([...items.entries()].map(([k, v]) => [k, { item_id: k, kind: v.kind, answer: v.answer, domain: v.domain, section: v.section }]));
      const resp = await c.query(`SELECT item_id, answer, coding_share FROM fellow_response WHERE attempt_id=$1`, [x.attempt_id]);
      recomputed = rescoreFlat(paper, frozen, (resp.rows || []).map((y: any) => ({ item_id: y.item_id, answer: j(y.answer, null), coding_share: y.coding_share === null ? null : Number(y.coding_share) })));
    }
    attempts.push({
      attempt_id: x.attempt_id,
      slot_id: x.slot_id,
      status: x.status,
      enrol_id: x.enrol_id,
      resit_required: !!x.resit_required,
      stored_track: x.track_score === null || x.track_score === undefined ? null : Number(x.track_score),
      recomputed,
      coding_pending: Number(x.pending) > 0,
      // E8d-2: TiEEdu Exam's integrity verdict must be in before release.
      integrity_pending: onExam && x.status !== 'in_progress' && !x.integrity,
      integrity: (x.integrity ?? null) as string | null,
      sections: j<any>(x.sections, null),
      domains: j<any>(x.domains, null),
    });
  }
  return attempts;
}

const scoresHash = (attempts: Array<{ attempt_id: string; stored_track: number | null }>) =>
  crypto
    .createHash('sha256')
    .update(JSON.stringify([...attempts].sort((a, b) => a.attempt_id.localeCompare(b.attempt_id)).map((a) => [a.attempt_id, a.stored_track])))
    .digest('hex');

export async function resultsSummary(actor: HqAuthority, id: string) {
  const c = getPool();
  const p = await programmeFor(c, actor, id);
  const attempts = await releaseData(c, id);
  const checks = releaseChecks(attempts);
  const registered = await c.query(`SELECT COUNT(*) AS n FROM fellow_enrolment WHERE programme_id=$1 AND status='registered'`, [id]);
  const tracks: Record<string, number> = { fde: 0, development: 0, standard: 0 };
  const bands = Array.from({ length: 10 }, (_, i) => ({ from: i * 10, to: i * 10 + 10, n: 0 }));
  for (const a of attempts) {
    if (a.stored_track === null || !a.sections) continue;
    if (!a.resit_required) tracks[placeTrack({ sections: a.sections, domains: a.domains || {}, track_score: a.stored_track }).track]++;
    bands[Math.min(9, Math.floor(a.stored_track / 10))].n++;
  }
  const pendingApproval = await c.query(`SELECT approval_id FROM fellow_approval WHERE kind='results_release' AND object_id=$1 AND state='pending'`, [id]);
  return {
    released_at: iso(p.results_released_at),
    registered: Number(registered.rows[0].n),
    attempts: attempts.length,
    finished: attempts.filter((a) => a.status !== 'in_progress').length,
    scored: attempts.filter((a) => a.stored_track !== null).length,
    coding_pending: attempts.filter((a) => a.coding_pending).length,
    resit_required: attempts.filter((a) => a.resit_required).length,
    tracks_preview: tracks,
    bands,
    blockers: checks.blockers,
    warnings: checks.warnings,
    pending_approval_id: pendingApproval.rows?.[0]?.approval_id || null,
    rule: { version: TRACK_RULE_VERSION, ...TRACK_RULE },
    runner_configured: runnerConfigured(),
  };
}

export async function requestRelease(actor: HqAuthority, id: string, note: string) {
  if (!hqCan(actor.permissions, 'hq.results.manage')) throw new HqError(403, 'Only the assessment lead asks for release.');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, id);
    await c.query(`SELECT programme_id FROM fellow_programme WHERE programme_id=$1 FOR UPDATE`, [id]);
    if (p.results_released_at) throw new HqError(409, 'Results are already released.');
    const open = await c.query(`SELECT 1 FROM fellow_approval WHERE kind='results_release' AND object_id=$1 AND state='pending'`, [id]);
    if (open.rows?.length) throw new HqError(409, 'A release request is already waiting.');
    const attempts = await releaseData(c, id);
    const checks = releaseChecks(attempts);
    if (checks.blockers.length) throw new HqError(409, `Cannot release yet: ${checks.blockers.join(' ')}`);
    const approval = await createApproval(
      actor,
      {
        kind: 'results_release',
        object_type: 'programme',
        object_id: id,
        college_id: p.college_id,
        summary: `Release entry-test results for ${p.cohort_label} (${attempts.length} attempts)`,
        payload: { hash: scoresHash(attempts), attempts: attempts.length, warnings: checks.warnings, rule_version: TRACK_RULE_VERSION },
        note: note || null,
      },
      c
    );
    return { approval_id: approval.approval_id, warnings: checks.warnings };
  });
}

registerApprovalEffect('results_release', {
  approved: async (c, approval, actor) => {
    const id = approval.object_id;
    const p = (await c.query(`SELECT * FROM fellow_programme WHERE programme_id=$1 FOR UPDATE`, [id])).rows?.[0];
    if (!p) throw new HqError(404, 'Programme not found');
    if (p.results_released_at) throw new HqError(409, 'Results are already released.');
    const attempts = await releaseData(c, id);
    const checks = releaseChecks(attempts);
    if (checks.blockers.length) throw new HqError(409, `No longer releasable: ${checks.blockers.join(' ')}`);
    if (scoresHash(attempts) !== approval.payload?.hash) throw new HqError(409, 'Scores changed after the request (a re-sit, a void or a late coding result). Ask for a new release request.');
    let placed = 0;
    for (const a of attempts) {
      if (a.resit_required) {
        await c.query(
          `INSERT INTO fellow_placement (enrol_id, programme_id, track, reasons, rule_version, basis) VALUES ($1,$2,'standard',$3,$4,'resit_pending')
           ON CONFLICT (enrol_id) DO UPDATE SET track='standard', reasons=EXCLUDED.reasons, rule_version=EXCLUDED.rule_version, basis='resit_pending', placed_at=NOW()`,
          [a.enrol_id, id, JSON.stringify([a.integrity === 'invalid' ? 'The integrity review found this attempt invalid: a re-sit is due. Standard until then.' : 'Test ended after 3 secure-mode warnings: a re-sit is due. Standard until then.']), TRACK_RULE_VERSION]
        );
        continue;
      }
      const t = placeTrack({ sections: a.sections, domains: a.domains || {}, track_score: a.stored_track! });
      await c.query(
        `INSERT INTO fellow_placement (enrol_id, programme_id, track, reasons, rule_version, basis) VALUES ($1,$2,$3,$4,$5,'test')
         ON CONFLICT (enrol_id) DO UPDATE SET track=EXCLUDED.track, reasons=EXCLUDED.reasons, rule_version=EXCLUDED.rule_version, basis='test', placed_at=NOW()`,
        [a.enrol_id, id, t.track, JSON.stringify(t.reasons), TRACK_RULE_VERSION]
      );
      placed++;
    }
    const absent = await c.query(
      `SELECT e.enrol_id FROM fellow_enrolment e WHERE e.programme_id=$1 AND e.status='registered'
         AND NOT EXISTS (SELECT 1 FROM fellow_attempt a WHERE a.enrol_id=e.enrol_id AND a.status <> 'voided')`,
      [id]
    );
    for (const x of absent.rows || []) {
      await c.query(
        `INSERT INTO fellow_placement (enrol_id, programme_id, track, reasons, rule_version, basis) VALUES ($1,$2,'standard',$3,$4,'absent') ON CONFLICT (enrol_id) DO NOTHING`,
        [x.enrol_id, id, JSON.stringify(['Did not take the entry test: Standard track, reviewed at the week-4 remap.']), TRACK_RULE_VERSION]
      );
    }
    await c.query(`UPDATE fellow_programme SET results_released_at=NOW(), updated_at=NOW() WHERE programme_id=$1`, [id]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'results.release', object_type: 'programme', object_id: id, college_id: p.college_id, after: { placed, absent: absent.rows?.length || 0, approval_id: approval.approval_id } }, c);
  },
});

/** The student's score card, only after release. */
export async function myResult(user: User, slug: string) {
  const c = getPool();
  const p = await programmeBySlug(c, slug);
  if (!p.results_released_at) return { released: false };
  const e = await c.query(`SELECT enrol_id FROM fellow_enrolment WHERE programme_id=$1 AND user_id=$2`, [p.programme_id, user.id]);
  if (!e.rows?.length) throw new HqError(403, 'Not registered in this programme.');
  const pl = await c.query(`SELECT * FROM fellow_placement WHERE enrol_id=$1`, [e.rows[0].enrol_id]);
  const sc = await c.query(
    `SELECT s.* FROM fellow_score s JOIN fellow_attempt a ON a.attempt_id=s.attempt_id WHERE s.enrol_id=$1 AND a.status <> 'voided' ORDER BY s.scored_at DESC LIMIT 1`,
    [e.rows[0].enrol_id]
  );
  const s = sc.rows?.[0];
  const placement = pl.rows?.[0];
  return {
    released: true,
    released_at: iso(p.results_released_at),
    track: placement?.track ?? null,
    basis: placement?.basis ?? null,
    reasons: j<string[]>(placement?.reasons, []),
    track_score: s ? Number(s.track_score) : null,
    sections: s ? j<any>(s.sections, {}) : null,
    domains: s ? j<any>(s.domains, {}) : null,
    rule: { version: TRACK_RULE_VERSION, ...TRACK_RULE },
  };
}

/** Pilot statistics from a programme's scored attempts (normally the pilot cohort). */
export async function pilotStatistics(actor: HqAuthority, programmeId: string) {
  if (!hqCan(actor.permissions, 'hq.results.manage')) throw new HqError(403, 'Only the assessment lead computes pilot statistics.');
  const c = getPool();
  const at = await c.query(
    `SELECT a.attempt_id, a.paper FROM fellow_attempt a JOIN fellow_score s ON s.attempt_id=a.attempt_id WHERE a.programme_id=$1 AND a.status IN ('submitted','auto_submitted') AND NOT a.resit_required`,
    [programmeId]
  );
  const matrix: Array<Record<string, number>> = [];
  const itemIds = new Set<string>();
  for (const a of at.rows || []) {
    const paper = j<PaperSection[]>(a.paper, []);
    const items = await frozenItems(c, paper);
    const resp = await c.query(`SELECT item_id, answer, coding_share FROM fellow_response WHERE attempt_id=$1`, [a.attempt_id]);
    const byItem = new Map((resp.rows || []).map((y: any) => [y.item_id, { item_id: y.item_id, answer: j(y.answer, null), coding_share: y.coding_share === null ? null : Number(y.coding_share) }]));
    const row: Record<string, number> = {};
    for (const s of paper)
      for (const ref of s.items) {
        const it = items.get(ref.item_id);
        row[ref.item_id] = scoreItem({ item_id: ref.item_id, kind: it.kind, answer: it.answer, domain: it.domain, section: it.section }, byItem.get(ref.item_id) as any);
        itemIds.add(ref.item_id);
      }
    matrix.push(row);
  }
  const stats = itemStatistics(matrix, [...itemIds]);
  for (const s of stats) {
    if (s.p_value === null) continue;
    await c.query(`UPDATE fellow_item SET p_value=$2, discrimination=$3, pilot_n=$4 WHERE item_id=$1`, [s.item_id, s.p_value, s.discrimination, s.n]);
  }
  await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'pilot.statistics', object_type: 'programme', object_id: programmeId, after: { attempts: matrix.length, items: stats.length } });
  const codes = await c.query(`SELECT item_id, code, status FROM fellow_item WHERE item_id = ANY($1::text[])`, [[...itemIds]]);
  const byId = new Map((codes.rows || []).map((x: any) => [x.item_id, x]));
  return { attempts: matrix.length, rules: PILOT_RULES, items: stats.map((s) => ({ ...s, code: (byId.get(s.item_id) as any)?.code, status: (byId.get(s.item_id) as any)?.status })) };
}

/** Approved → live, only for items whose stored pilot statistics meet the rules. */
export async function promoteItems(actor: HqAuthority, itemIds: string[]) {
  if (!hqCan(actor.permissions, 'hq.results.manage')) throw new HqError(403, 'Only the assessment lead promotes items.');
  return tx(async (c) => {
    const r = await c.query(`SELECT item_id, code, status, p_value, discrimination, pilot_n FROM fellow_item WHERE item_id = ANY($1::text[]) FOR UPDATE`, [itemIds]);
    const promoted: string[] = [];
    const refused: Array<{ code: string; why: string }> = [];
    for (const x of r.rows || []) {
      const p = x.p_value === null ? null : Number(x.p_value);
      const d = x.discrimination === null ? null : Number(x.discrimination);
      const n = Number(x.pilot_n || 0);
      const why =
        x.status !== 'approved' ? `status is ${x.status}`
        : p === null ? 'no pilot data'
        : n < PILOT_RULES.min_n ? `only ${n} pilot answers (need ${PILOT_RULES.min_n})`
        : p < PILOT_RULES.p_min || p > PILOT_RULES.p_max ? `${Math.round(p * 100)}% answered correctly (need ${PILOT_RULES.p_min * 100}–${PILOT_RULES.p_max * 100}%)`
        : d! < PILOT_RULES.d_min ? `discrimination ${d} (need ${PILOT_RULES.d_min})`
        : null;
      if (why) refused.push({ code: x.code, why });
      else {
        await c.query(`UPDATE fellow_item SET status='live', updated_at=NOW() WHERE item_id=$1`, [x.item_id]);
        promoted.push(x.code);
      }
    }
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'items.promote', object_type: 'item', object_id: 'bulk', after: { promoted, refused } }, c);
    return { promoted, refused };
  });
}

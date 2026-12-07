import crypto from 'node:crypto';
import type { Db, Queryable } from '../db/db';
import { decrypt, encrypt, encryptForBrowser, newId } from '../lib/crypto';
import { appendAudit } from '../audit/ledger';
import { MARKED_KINDS, drawPaper, typingScore, type BlueprintSpec, type ItemContent, type PoolItem } from '../content/rules';
import { openContent } from './content';
import { getPublishedVersion } from './assessments';
import {
  EVENT_TYPES,
  GRACE_MS,
  MAX_BATCH,
  MAX_RESPONSE_BYTES,
  acceptsWrites,
  buildPaper,
  canPreload,
  canStart,
  computeEndsAt,
  hashSeed,
  isBlank,
  leaksSecrets,
  receiptHash,
  scoreAttempt,
  strikeCounts,
  type PaperRef,
  type SittingTimes,
  topicScores,
} from '../runner/rules';
import { HttpError, bad, conflict, forbidden, notFound, openTask } from './context';
import { rescoreFlat } from '../runner/rescore';
import { enqueueAttemptEvent, returnUrlFor } from './bridge';
import { readiness, readinessProblems } from './proctoring';
import { candidateIntegrity } from './integrity';
import { sebStart } from './seb';
import { checkFileAnswer, markedFractions } from './marking';
import { TRACKED_KINDS, isJump, keepSnapshot, textOf } from '../runner/trace';
import { centreStartCheck } from './centre';
import type { SebProof } from '../seb/config';
import { currentSection, endAfterMovingOn, sectionWritable, type SectionClock } from '../runner/sections';

/**
 * Candidate side of an exam (TIEEDU_EXAM_PORTAL_PLAN.md §4.5, §9).
 *
 * Lobby: the paper is built for this candidate and can be downloaded
 * ENCRYPTED before the start. Start: the key is released, the server timer
 * begins. Every write is checked against the server's ends_at (+30 s grace).
 */

export interface SittingRow {
  sitting_id: string;
  org_id: string;
  assessment_id: string;
  version: number;
  title: string;
  mode: 'scheduled' | 'window';
  opens_at: Date;
  closes_at: Date;
  lobby_minutes: number;
  duration_minutes: number;
  level: 'L0' | 'L1' | 'L2' | 'L3' | 'L4';
  centre_id: string | null;
  centre_seb: boolean;
  snapshot_seconds: number;
  require_side_cam: boolean;
  strike_limit: number;
  join_code: string | null;
  seed: string;
  status: 'scheduled' | 'cancelled';
}
export interface AttemptRow {
  attempt_id: string;
  sitting_id: string;
  candidate_id: string;
  seed: string;
  paper: PaperRef | string;
  paper_blob: string;
  paper_key_enc: string;
  status: 'lobby' | 'in_progress' | 'submitted';
  submit_reason: string | null;
  started_at: Date | null;
  ends_at: Date | null;
  extra_minutes: number;
  submitted_at: Date | null;
  strikes: number;
  last_strike_at: Date | null;
  receipt_hash: string | null;
  paused_at: Date | null;
  pause_reason: string | null;
  last_seen_at: Date | null;
  score: string | null;
  max_score: string | null;
  section_scores: unknown;
  score_status: string;
  /** E8d: minutes per section when the blueprint has timed sections (else null). */
  section_plan: number[] | string | null;
  section_index: number;
  section_started_at: Date | null;
}

/** E8d: the current section's clock, or null when the paper has one clock for everything. */
export function sectionClockOf(a: Pick<AttemptRow, 'section_plan' | 'section_index' | 'section_started_at' | 'ends_at'>, now: Date): SectionClock | null {
  const plan = typeof a.section_plan === 'string' ? (JSON.parse(a.section_plan) as number[]) : a.section_plan;
  if (!Array.isArray(plan) || !plan.length || !a.section_started_at || !a.ends_at) return null;
  return currentSection(plan.map(Number), Number(a.section_index), new Date(a.section_started_at), new Date(a.ends_at), now);
}

/** E8d: is the item's section open for answers and runs now? (always, without timed sections) */
function sectionOpen(a: AttemptRow, itemId: string, now: Date): { ok: true } | { ok: false; why: string } {
  const clock = sectionClockOf(a, now);
  if (!clock) return { ok: true };
  const idx = parsePaper(a.paper).sections.findIndex((s) => s.items.some((i) => i.item_id === itemId));
  // The stored index is the section the candidate moved to themselves; a later one was reached by the clock.
  const byChoice = clock.index > 0 && clock.index === Number(a.section_index);
  if (idx >= 0 && sectionWritable(idx, clock, now, GRACE_MS, byChoice)) return { ok: true };
  return { ok: false, why: idx < clock.index ? 'That section has ended; its answers are locked.' : 'That section has not started yet.' };
}
function assertSectionOpen(a: AttemptRow, itemId: string, now: Date) {
  const s = sectionOpen(a, itemId, now);
  if (!s.ok) throw new HttpError(409, s.why, 'section_closed');
}

export const times = (s: SittingRow): SittingTimes => ({
  mode: s.mode,
  opens_at: new Date(s.opens_at),
  closes_at: new Date(s.closes_at),
  lobby_minutes: Number(s.lobby_minutes),
  duration_minutes: Number(s.duration_minutes),
  late_entry_minutes: (s as SittingRow & { late_entry_minutes?: number | null }).late_entry_minutes ?? null,
});
export const parsePaper = (p: PaperRef | string): PaperRef => (typeof p === 'string' ? JSON.parse(p) : p);

async function loadSitting(q: Queryable, sittingId: string): Promise<SittingRow> {
  const s = (await q.query<SittingRow>('SELECT * FROM ex_sitting WHERE sitting_id = $1', [sittingId])).rows[0];
  if (!s) throw notFound('Exam not found.');
  return s;
}

/** The candidate's own attempt, or 404 (never reveals other people's attempts). */
export async function loadOwnAttempt(q: Queryable, candidateId: string, attemptId: string, lock = false) {
  const a = (await q.query<AttemptRow>(`SELECT * FROM ex_attempt WHERE attempt_id = $1${lock ? ' FOR UPDATE' : ''}`, [attemptId])).rows[0];
  if (!a || a.candidate_id !== candidateId) throw notFound('Attempt not found.');
  const s = await loadSitting(q, a.sitting_id);
  return { a, s };
}

const candidateAudit = (q: Queryable, candidateId: string, action: string, attemptId: string, detail: Record<string, unknown>, now: Date, ip: string | null) =>
  appendAudit(q, { actor_type: 'candidate', actor_id: candidateId, action, target_type: 'attempt', target_id: attemptId, detail, ip }, now);

// ---------------------------------------------------------------------------
// Listing and joining
// ---------------------------------------------------------------------------

export async function mySittings(db: Db, candidateId: string, now: Date) {
  const rows = (
    await db.query<SittingRow & { attempt_id: string | null; attempt_status: string | null; ends_at: Date | null; org_name: string }>(
      `SELECT s.*, o.name AS org_name, a.attempt_id, a.status AS attempt_status, a.ends_at
       FROM ex_sitting_candidate sc JOIN ex_sitting s ON s.sitting_id = sc.sitting_id JOIN ex_org o ON o.org_id = s.org_id
       LEFT JOIN ex_attempt a ON a.sitting_id = s.sitting_id AND a.candidate_id = sc.candidate_id
       WHERE sc.candidate_id = $1 AND s.status = 'scheduled' ORDER BY s.opens_at`,
      [candidateId]
    )
  ).rows;
  return rows.map((s) => {
    const t = times(s);
    return {
      sittingId: s.sitting_id,
      title: s.title,
      org: s.org_name,
      mode: s.mode,
      level: s.level,
      opensAt: t.opens_at,
      closesAt: t.closes_at,
      lobbyOpensAt: new Date(t.opens_at.getTime() - t.lobby_minutes * 60_000),
      minutes: t.duration_minutes,
      attemptId: s.attempt_id,
      attemptStatus: s.attempt_status,
      canEnter: !canPreload(t, now) && s.attempt_status !== 'submitted',
    };
  });
}

export async function joinByCode(db: Db, candidateId: string, code: unknown, now: Date, ip: string | null) {
  const c = String(code ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{4,12}$/.test(c)) throw bad('Enter the exam code you were given.');
  return db.tx(async (q) => {
    const s = (await q.query<SittingRow>(`SELECT * FROM ex_sitting WHERE join_code = $1 AND status = 'scheduled'`, [c])).rows[0];
    if (!s || now >= new Date(s.closes_at)) throw notFound('No open exam has this code.');
    await q.query(`INSERT INTO ex_sitting_candidate (sitting_id, candidate_id, added_by, created_at) VALUES ($1,$2,'join_code',$3) ON CONFLICT DO NOTHING`, [s.sitting_id, candidateId, now]);
    await appendAudit(q, { actor_type: 'candidate', actor_id: candidateId, action: 'sitting.joined_by_code', target_type: 'sitting', target_id: s.sitting_id, ip }, now);
    return { sittingId: s.sitting_id };
  });
}

// ---------------------------------------------------------------------------
// Opening an attempt: build this candidate's paper
// ---------------------------------------------------------------------------

export async function loadContents(q: Queryable, refs: { item_id: string; version: number }[], key: Buffer): Promise<Map<string, ItemContent>> {
  const out = new Map<string, ItemContent>();
  if (!refs.length) return out;
  const rows = (
    await q.query<{ item_id: string; version: number; content_enc: string }>(
      `SELECT item_id, version, content_enc FROM ex_item_version WHERE (item_id || '@' || version::TEXT) = ANY($1)`,
      [refs.map((r) => `${r.item_id}@${r.version}`)]
    )
  ).rows;
  for (const r of rows) out.set(`${r.item_id}@${Number(r.version)}`, openContent(r.content_enc, key));
  return out;
}

export async function openAttempt(db: Db, candidateId: string, sittingId: string, key: Buffer, now: Date, ip: string | null, userAgent: string | null) {
  return db.tx(async (q) => {
    const s = await loadSitting(q, sittingId);
    if (s.status !== 'scheduled') throw notFound('Exam not found.');
    if (!(await q.query('SELECT 1 FROM ex_sitting_candidate WHERE sitting_id = $1 AND candidate_id = $2', [sittingId, candidateId])).rows.length) {
      throw forbidden('You are not registered for this exam.');
    }
    const existing = (await q.query<{ attempt_id: string; status: string }>('SELECT attempt_id, status FROM ex_attempt WHERE sitting_id = $1 AND candidate_id = $2', [sittingId, candidateId])).rows[0];
    if (existing) return { attemptId: existing.attempt_id, status: existing.status };
    const why = canPreload(times(s), now);
    if (why) throw conflict(why);

    const v = await getPublishedVersion(q, s.assessment_id, Number(s.version));
    if (!v) throw notFound('The assessment version is missing.');
    const spec: BlueprintSpec = v.spec;
    const seed = spec.variety === 'fixed' ? Number(s.seed) >>> 0 : hashSeed(`${s.seed}:${candidateId}`);
    const pool: PoolItem[] = v.pool.map((p) => ({ ...p, p_value: null }));
    const drawn = drawPaper(spec, pool, seed);
    if (drawn.shortages.length) throw new HttpError(500, 'This exam cannot build a full paper. Tell the exam team.', 'shortage');
    const refs = drawn.sections.flatMap((x) => x.items);
    const contents = await loadContents(q, refs, key);
    const passageIds = drawn.sections.map((x) => x.passage_id).filter(Boolean) as string[];
    const passages = new Map<string, { title: string; body: string }>();
    if (passageIds.length) {
      for (const p of (await q.query<{ passage_id: string; title: string; body_enc: string }>('SELECT passage_id, title, body_enc FROM ex_passage WHERE passage_id = ANY($1)', [passageIds])).rows) {
        passages.set(p.passage_id, { title: p.title, body: decrypt(p.body_enc, key) });
      }
    }
    // The order of sections is the blueprint's; within a section the draw already shuffled.
    const mark = crypto.randomBytes(4).readUInt32BE(0) || 1;
    const { ref, delivered } = buildPaper(s.title, spec, drawn, contents, passages, seed, Number(s.duration_minutes), mark);
    const leaks = leaksSecrets(delivered, [...contents.values()]);
    if (leaks.length) throw new HttpError(500, 'The paper failed a safety check. Tell the exam team.', 'leak');

    const paperKey = crypto.randomBytes(32);
    const attemptId = newId();
    await q.query(
      `INSERT INTO ex_attempt (attempt_id, sitting_id, candidate_id, seed, paper, paper_blob, paper_key_enc, client, created_at, updated_at, canary, section_plan) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10,$11)`,
      [attemptId, sittingId, candidateId, seed, JSON.stringify(ref), encryptForBrowser(JSON.stringify(delivered), paperKey), encrypt(paperKey.toString('base64'), key), JSON.stringify({ ua: (userAgent || '').slice(0, 300) }), now, mark,
        // E8d: timed sections keep each section's minutes, in paper order.
        spec.timed_sections ? JSON.stringify(ref.sections.map((rs) => Number(spec.sections.find((x) => x.key === rs.key)?.minutes ?? 0))) : null]
    );
    await candidateAudit(q, candidateId, 'attempt.opened', attemptId, { sitting_id: sittingId, items: refs.length, seed }, now, ip);
    return { attemptId, status: 'lobby' };
  });
}

/** The encrypted paper. Safe to download early: it is useless without the key. */
export async function preload(db: Db, candidateId: string, attemptId: string, now: Date) {
  const { a, s } = await loadOwnAttempt(db, candidateId, attemptId);
  const t = times(s);
  if (a.status !== 'submitted') {
    const why = canPreload(t, now);
    if (why && a.status === 'lobby') throw conflict(why);
  }
  return {
    blob: a.paper_blob,
    sitting: { title: s.title, mode: s.mode, level: s.level, opensAt: t.opens_at, closesAt: t.closes_at, minutes: t.duration_minutes, strikeLimit: Number(s.strike_limit), snapshotSeconds: Number(s.snapshot_seconds), requireSideCam: !!s.require_side_cam, seb: s.level === 'L3' || (s.level === 'L4' && !!s.centre_seb) },
    serverNow: now,
  };
}

const paperKeyOf = (a: AttemptRow, key: Buffer) => decrypt(a.paper_key_enc, key);

/** Releases the key at the start time and starts the server timer. Also the resume path. */
export async function start(db: Db, candidateId: string, attemptId: string, client: Record<string, unknown>, key: Buffer, now: Date, ip: string | null, seb?: { proof: SebProof; webUrl: string }) {
  return db.tx(async (q) => {
    const { a, s } = await loadOwnAttempt(q, candidateId, attemptId, true);
    if (a.status === 'submitted') throw conflict('You have already submitted this exam.');
    if (s.status !== 'scheduled') throw conflict('This exam was cancelled.');
    const t = times(s);
    if (a.status === 'in_progress') {
      const endsAt = new Date(a.ends_at!);
      if (!acceptsWrites(endsAt, now)) throw conflict('Your time is over.');
      // L3 (and L4 with SEB): resuming also needs Safe Exam Browser; L4: still on the lab network.
      if (s.level === 'L4') await centreStartCheck(q, s.sitting_id, s.centre_id, candidateId, ip);
      const sebToken = s.level === 'L3' || (s.level === 'L4' && s.centre_seb) ? await sebStart(q, seb?.webUrl ?? '', s, attemptId, seb?.proof) : null;
      await q.query(`INSERT INTO ex_attempt_event (event_id, attempt_id, type, detail, at) VALUES ($1,$2,'resume',$3,$4)`, [newId(), attemptId, JSON.stringify({ ip }), now]);
      return { key: paperKeyOf(a, key), endsAt, serverNow: now, resumed: true, sebToken };
    }
    const why = canStart(t, now);
    if (why) throw conflict(why);
    // L3 runs inside Safe Exam Browser, which locks the whole computer (one screen, kiosk mode).
    // L4: checked in at the door by an invigilator, and on the lab network.
    if (s.level === 'L4') await centreStartCheck(q, s.sitting_id, s.centre_id, candidateId, ip);
    const sebToken = s.level === 'L3' || (s.level === 'L4' && s.centre_seb) ? await sebStart(q, seb?.webUrl ?? '', s, attemptId, seb?.proof) : null;
    if (s.level === 'L1' || s.level === 'L2' || (s.level === 'L4' && !s.centre_seb)) {
      if (client.extendedScreen === true) throw conflict('A second screen is connected. Disconnect it (or close the extra display) and try again.');
      if (client.fullscreen !== true) throw conflict('This exam runs in full screen. Allow full screen and try again.');
    }
    if (s.level === 'L2') {
      const problems = readinessProblems(await readiness(q, attemptId, s.require_side_cam, now), client);
      if (problems.length) throw new HttpError(409, `Not ready yet: ${problems.join(' ')}`, 'not_ready');
    }
    const endsAt = computeEndsAt(t, now, Number(a.extra_minutes));
    await q.query(`UPDATE ex_attempt SET status = 'in_progress', started_at = $1, ends_at = $2, client = client || $3::JSONB, updated_at = $1, section_index = 0, section_started_at = $1 WHERE attempt_id = $4`, [
      now, endsAt, JSON.stringify({ start: { ip, screen: client.screen ?? null, browser: client.browser ?? null } }), attemptId,
    ]);
    await candidateAudit(q, candidateId, 'attempt.started', attemptId, { ends_at: endsAt.toISOString() }, now, ip);
    await enqueueAttemptEvent(q, attemptId, 'attempt.started', now);
    return { key: paperKeyOf(a, key), endsAt, serverNow: now, resumed: false, sebToken };
  });
}

export async function state(db: Db, candidateId: string, attemptId: string, now: Date) {
  const { a, s } = await loadOwnAttempt(db, candidateId, attemptId);
  const answers = (await db.query<{ item_id: string; response: unknown; marked: boolean; seq: string }>('SELECT item_id, response, marked, seq FROM ex_answer WHERE attempt_id = $1', [attemptId])).rows;
  const me = (await db.query<{ exam_id: string }>('SELECT exam_id FROM ex_candidate WHERE candidate_id = $1', [candidateId])).rows[0];
  return {
    status: a.status,
    examId: me?.exam_id ?? null,
    seb: s.level === 'L3' || (s.level === 'L4' && !!s.centre_seb),
    endsAt: a.ends_at,
    serverNow: now,
    strikes: Number(a.strikes),
    strikeLimit: Number(s.strike_limit),
    level: s.level,
    submitReason: a.submit_reason,
    // E8d: timed sections (null = one clock for the whole paper).
    section: (() => {
      const c = a.status === 'in_progress' ? sectionClockOf(a, now) : null;
      return c ? { index: c.index, endsAt: c.endsAt, last: c.last } : null;
    })(),
    proctoring: s.level === 'L2' ? { snapshotSeconds: Number(s.snapshot_seconds), requireSideCam: !!s.require_side_cam, readiness: await readiness(db, attemptId, !!s.require_side_cam, now) } : null,
    answers: answers.map((r) => ({ itemId: r.item_id, response: r.response, marked: r.marked, seq: Number(r.seq) })),
  };
}

// ---------------------------------------------------------------------------
// Saving answers and reporting events
// ---------------------------------------------------------------------------

async function liveAttempt(q: Queryable, candidateId: string, attemptId: string, now: Date, lock = false) {
  const { a, s } = await loadOwnAttempt(q, candidateId, attemptId, lock);
  if (a.status === 'submitted') throw new HttpError(409, 'This exam has been submitted.', 'submitted');
  if (a.status !== 'in_progress' || !a.ends_at) throw conflict('The exam has not started.');
  if (a.paused_at) throw new HttpError(423, 'Your exam is paused by the proctor. Your answers are kept on this device.', 'paused');
  if (!acceptsWrites(new Date(a.ends_at), now)) throw new HttpError(409, 'Your time is over.', 'time_over');
  return { a, s };
}

/**
 * Batched, idempotent saves. Each answer carries a client sequence number;
 * an answer only replaces a stored one with a lower number, so retries and
 * out-of-order deliveries can never overwrite a newer answer with an older one.
 */
export async function saveAnswers(db: Db, candidateId: string, attemptId: string, batch: unknown, now: Date) {
  if (!Array.isArray(batch) || !batch.length) throw bad('Nothing to save.');
  if (batch.length > MAX_BATCH) throw bad(`Save at most ${MAX_BATCH} answers at a time.`);
  const { a } = await liveAttempt(db, candidateId, attemptId, now);
  const refItems = parsePaper(a.paper).sections.flatMap((s) => s.items);
  const valid = new Set(refItems.map((i) => i.item_id));
  const fileItems = new Set(refItems.filter((i) => i.kind === 'file' || i.kind === 'audio').map((i) => i.item_id));
  const clean: { itemId: string; response: string; marked: boolean; seq: number }[] = [];
  const locked: string[] = [];
  for (const raw of batch) {
    const r = raw as { itemId?: unknown; response?: unknown; marked?: unknown; seq?: unknown };
    const itemId = String(r.itemId ?? '');
    const seq = Number(r.seq);
    if (!valid.has(itemId)) throw bad('An answer refers to a question that is not in your paper.');
    // E8d: an answer for a closed section is skipped (reported), never the whole batch,
    // so an answer in flight at a section's end cannot block the others.
    if (!sectionOpen(a, itemId, now).ok) {
      locked.push(itemId);
      continue;
    }
    if (!Number.isSafeInteger(seq) || seq < 1) throw bad('Each answer needs a sequence number.');
    const response = JSON.stringify(r.response ?? null);
    if (Buffer.byteLength(response) > MAX_RESPONSE_BYTES) throw bad('An answer is too long.');
    // A file or recording answer must point at this attempt's own upload for this question.
    if (fileItems.has(itemId)) await checkFileAnswer(db, attemptId, itemId, r.response ?? null);
    clean.push({ itemId, response, marked: r.marked === true, seq });
  }
  // E6b: what was saved before (for the typing clock, the writing history and text jumps).
  const kindOf = new Map(refItems.map((i) => [i.item_id, i.kind as string]));
  const tracked = clean.filter((c) => TRACKED_KINDS.includes(kindOf.get(c.itemId) || '')).map((c) => c.itemId);
  const before = new Map(tracked.length ? (await db.query<{ item_id: string; response: unknown }>('SELECT item_id, response FROM ex_answer WHERE attempt_id = $1 AND item_id = ANY($2)', [attemptId, tracked])).rows.map((r) => [r.item_id, r.response]) : []);
  const lastSave = tracked.length ? (await db.query<{ at: Date | null }>('SELECT MAX(updated_at) AS at FROM ex_answer WHERE attempt_id = $1', [attemptId])).rows[0]?.at : null;
  const kept = new Map(tracked.length ? (await db.query<{ item_id: string; at: Date; n: string }>('SELECT item_id, MAX(at) AS at, COUNT(*)::INT AS n FROM ex_answer_history WHERE attempt_id = $1 AND item_id = ANY($2) GROUP BY item_id', [attemptId, tracked])).rows.map((r) => [r.item_id, r]) : []);
  let saved = 0;
  for (const c of clean) {
    const kind = kindOf.get(c.itemId) || '';
    let response = c.response;
    if (kind === 'typing') {
      // The server's own clock for typing tests: from the first save to this one (the browser's figure is not trusted alone).
      const prev = before.get(c.itemId) as { _first?: string } | undefined;
      const first = prev?._first && !Number.isNaN(Date.parse(prev._first)) ? new Date(prev._first) : now;
      const obj = { ...(JSON.parse(c.response) || {}), _first: first.toISOString(), _server_ms: now.getTime() - first.getTime() + 1000 };
      response = JSON.stringify(obj);
    }
    const res = await db.query(
      `INSERT INTO ex_answer (attempt_id, item_id, response, marked, seq, updated_at) VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (attempt_id, item_id) DO UPDATE SET response = EXCLUDED.response, marked = EXCLUDED.marked, seq = EXCLUDED.seq, updated_at = EXCLUDED.updated_at
       WHERE ex_answer.seq < EXCLUDED.seq RETURNING item_id`,
      [attemptId, c.itemId, response, c.marked, c.seq, now]
    );
    saved += res.rows.length;
    if (!res.rows.length || !TRACKED_KINDS.includes(kind)) continue;
    const prevText = before.has(c.itemId) ? textOf(kind, before.get(c.itemId)) ?? '' : null;
    const text = textOf(kind, JSON.parse(response)) ?? '';
    // Coding starts from starter code, so a first save of code is not judged; everything after is.
    const added = text.length - (prevText ?? '').length;
    const jump = prevText === null && kind === 'coding' ? false : isJump(prevText === null ? text.length : added, lastSave ? now.getTime() - new Date(lastSave).getTime() : null);
    if (jump) {
      await db.query(`INSERT INTO ex_attempt_event (event_id, attempt_id, type, strike, detail, at) VALUES ($1,$2,'text_jump',FALSE,$3,$4)`, [newId(), attemptId, JSON.stringify({ item_id: c.itemId, added: prevText === null ? text.length : added }), now]);
    }
    const k = kept.get(c.itemId);
    if (keepSnapshot(text !== prevText, jump, k ? now.getTime() - new Date(k.at).getTime() : null, Number(k?.n ?? 0))) {
      await db.query('INSERT INTO ex_answer_history (attempt_id, item_id, seq, at, len, added, jump, text) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING', [attemptId, c.itemId, c.seq, now, text.length, prevText === null ? text.length : added, jump, text.slice(0, 64_000)]);
    }
  }
  return { saved, ignored: clean.length - saved, locked, endsAt: a.ends_at, serverNow: now };
}

export async function reportEvents(db: Db, candidateId: string, attemptId: string, events: unknown, key: Buffer, now: Date, onSubmitted: (attemptId: string) => Promise<void>) {
  if (!Array.isArray(events) || !events.length || events.length > 50) throw bad('Send 1 to 50 events.');
  const result = await db.tx(async (q) => {
    const { a, s } = await liveAttempt(q, candidateId, attemptId, now, true);
    let strikes = Number(a.strikes);
    let last = a.last_strike_at ? new Date(a.last_strike_at) : null;
    for (const raw of events) {
      const e = raw as { type?: unknown; at?: unknown; detail?: unknown };
      const type = String(e.type ?? '');
      if (!(EVENT_TYPES as readonly string[]).includes(type)) continue;
      const clientAt = typeof e.at === 'string' && !Number.isNaN(Date.parse(e.at)) ? new Date(e.at) : null;
      const counts = strikeCounts(s.level, type, last, now);
      if (counts) {
        strikes++;
        last = now;
      }
      const detail = JSON.stringify(e.detail && typeof e.detail === 'object' ? e.detail : {}).slice(0, 2000);
      await q.query(`INSERT INTO ex_attempt_event (event_id, attempt_id, type, strike, detail, client_at, at) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [newId(), attemptId, type, counts, detail, clientAt, now]);
    }
    await q.query('UPDATE ex_attempt SET strikes = $1, last_strike_at = $2, updated_at = $3 WHERE attempt_id = $4', [strikes, last, now, attemptId]);
    const limit = Number(s.strike_limit);
    let submitted = false;
    if (s.level !== 'L0' && strikes >= limit) {
      await submitTx(q, a, 'strike_limit', now, null);
      submitted = true;
    }
    return { strikes, limit, submitted };
  });
  if (result.submitted) await onSubmitted(attemptId);
  return result;
}

// ---------------------------------------------------------------------------
// Code and SQL runs (sample tests only for candidates)
// ---------------------------------------------------------------------------

export const RUN_COOLDOWN_MS = 10_000;

export async function requestRun(db: Db, candidateId: string, attemptId: string, input: { itemId?: unknown; lang?: unknown; code?: unknown }, now: Date) {
  const { a } = await liveAttempt(db, candidateId, attemptId, now);
  const item = parsePaper(a.paper).sections.flatMap((s) => s.items).find((i) => i.item_id === input.itemId);
  if (!item || (item.kind !== 'coding' && item.kind !== 'sql')) throw bad('Only coding and SQL questions can be run.');
  assertSectionOpen(a, item.item_id, now);
  const code = String(input.code ?? '');
  if (!code.trim()) throw bad('Write some code first.');
  if (Buffer.byteLength(code) > MAX_RESPONSE_BYTES) throw bad('The code is too long.');
  const lang = item.kind === 'coding' ? String(input.lang ?? '') : null;
  const recent = (await db.query<{ created_at: Date; status: string }>(`SELECT created_at, status FROM ex_code_run WHERE attempt_id = $1 AND purpose = 'run' ORDER BY created_at DESC LIMIT 1`, [attemptId])).rows[0];
  if (recent && (recent.status === 'queued' || recent.status === 'running')) throw new HttpError(429, 'Your last run is still going. Wait for its result.');
  if (recent && now.getTime() - new Date(recent.created_at).getTime() < RUN_COOLDOWN_MS) throw new HttpError(429, 'Wait a few seconds between runs.');
  const runId = newId();
  await db.query(`INSERT INTO ex_code_run (run_id, attempt_id, item_id, purpose, kind, lang, code, created_at) VALUES ($1,$2,$3,'run',$4,$5,$6,$7)`, [runId, attemptId, item.item_id, item.kind, lang, code, now]);
  const ahead = (await db.query<{ n: string }>(`SELECT COUNT(*)::INT AS n FROM ex_code_run WHERE status = 'queued' AND purpose = 'run' AND created_at < $1`, [now])).rows[0];
  return { runId, queuePosition: Number(ahead?.n ?? 0) + 1 };
}

/** E8d: finish the current section early; the next one starts now. Finished sections stay locked. */
export async function nextSection(db: Db, candidateId: string, attemptId: string, now: Date, ip: string | null) {
  return db.tx(async (q) => {
    const { a } = await liveAttempt(q, candidateId, attemptId, now, true);
    const clock = sectionClockOf(a, now);
    if (!clock) throw conflict('This exam has one clock for all sections.');
    if (clock.last) throw conflict('This is the last section. Submit when you are done.');
    const plan = (typeof a.section_plan === 'string' ? JSON.parse(a.section_plan) : a.section_plan) as number[];
    const next = clock.index + 1;
    const endsAt = endAfterMovingOn(plan.map(Number), next, now, new Date(a.ends_at!));
    await q.query('UPDATE ex_attempt SET section_index = $1, section_started_at = $2, ends_at = $3, updated_at = $2 WHERE attempt_id = $4', [next, now, endsAt, attemptId]);
    await q.query(`INSERT INTO ex_attempt_event (event_id, attempt_id, type, detail, at) VALUES ($1,$2,'section_next',$3,$4)`, [newId(), attemptId, JSON.stringify({ from: clock.index, to: next, left_ms: clock.endsAt.getTime() - now.getTime() }), now]);
    await candidateAudit(q, candidateId, 'attempt.section_moved_on', attemptId, { from: clock.index, to: next }, now, ip);
    const c = sectionClockOf({ ...a, section_index: next, section_started_at: now, ends_at: endsAt }, now)!;
    return { section: { index: c.index, endsAt: c.endsAt, last: c.last }, endsAt };
  });
}

export async function getRun(db: Db, candidateId: string, attemptId: string, runId: string) {
  await loadOwnAttempt(db, candidateId, attemptId);
  const r = (await db.query<{ status: string; result: unknown; purpose: string }>(`SELECT status, result, purpose FROM ex_code_run WHERE run_id = $1 AND attempt_id = $2`, [runId, attemptId])).rows[0];
  if (!r || r.purpose !== 'run') throw notFound('Run not found.');
  return { status: r.status, result: r.result };
}

// ---------------------------------------------------------------------------
// Submitting and scoring
// ---------------------------------------------------------------------------

/** Inside a transaction: freeze answers, write the receipt, queue grading for code/SQL. */
export async function submitTx(q: Queryable, a: AttemptRow, reason: 'candidate' | 'time_up' | 'strike_limit' | 'staff' | 'terminated', now: Date, ip: string | null) {
  const answers = (await q.query<{ item_id: string; response: unknown }>('SELECT item_id, response FROM ex_answer WHERE attempt_id = $1', [a.attempt_id])).rows;
  const receipt = receiptHash(a.attempt_id, now, answers);
  await q.query(`UPDATE ex_attempt SET status = 'submitted', submit_reason = $1, submitted_at = $2, receipt_hash = $3, score_status = 'pending', paused_at = NULL, updated_at = $2 WHERE attempt_id = $4`, [reason, now, receipt, a.attempt_id]);
  const items = parsePaper(a.paper).sections.flatMap((s) => s.items).filter((i) => i.kind === 'coding' || i.kind === 'sql');
  for (const it of items) {
    const resp = answers.find((x) => x.item_id === it.item_id)?.response as { code?: string; lang?: string; query?: string } | undefined;
    if (isBlank(resp)) continue;
    const code = it.kind === 'coding' ? String(resp?.code ?? '') : String(resp?.query ?? '');
    await q.query(`INSERT INTO ex_code_run (run_id, attempt_id, item_id, purpose, kind, lang, code, created_at) VALUES ($1,$2,$3,'grade',$4,$5,$6,$7)`, [newId(), a.attempt_id, it.item_id, it.kind, it.kind === 'coding' ? String(resp?.lang ?? '') : null, code, now]);
  }
  await appendAudit(q, { actor_type: reason === 'candidate' ? 'candidate' : 'system', actor_id: reason === 'candidate' ? a.candidate_id : reason, action: 'attempt.submitted', target_type: 'attempt', target_id: a.attempt_id, detail: { reason, receipt, answers: answers.length }, ip }, now);
  return receipt;
}

export async function submit(db: Db, candidateId: string, attemptId: string, now: Date, ip: string | null, onSubmitted: (attemptId: string) => Promise<void>) {
  const out = await db.tx(async (q) => {
    const { a } = await loadOwnAttempt(q, candidateId, attemptId, true);
    if (a.status === 'submitted') return { receipt: a.receipt_hash, submittedAt: a.submitted_at, already: true };
    if (a.status !== 'in_progress') throw conflict('The exam has not started.');
    if (a.paused_at) throw new HttpError(423, 'Your exam is paused by the proctor. You can submit when it continues.', 'paused');
    // A submit that arrives within the grace window still counts.
    if (!acceptsWrites(new Date(a.ends_at!), now)) throw new HttpError(409, 'Your time is over; the exam was submitted automatically.', 'time_over');
    return { receipt: await submitTx(q, a, 'candidate', now, ip), submittedAt: now, already: false };
  });
  if (!out.already) await onSubmitted(attemptId);
  return out;
}

export async function receipt(db: Db, candidateId: string, attemptId: string, now: Date = new Date()) {
  const { a, s } = await loadOwnAttempt(db, candidateId, attemptId);
  if (a.status !== 'submitted') throw conflict('Not submitted yet.');
  const answered = (await db.query<{ n: string }>(`SELECT COUNT(*)::INT AS n FROM ex_answer WHERE attempt_id = $1 AND response IS NOT NULL AND response::TEXT NOT IN ('null','""','[]')`, [attemptId])).rows[0];
  const total = parsePaper(a.paper).sections.reduce((n, x) => n + x.items.length, 0);
  // Scores are released by the organisation (E3); E2 shows only what was submitted.
  return { title: s.title, submittedAt: a.submitted_at, reason: a.submit_reason, receipt: a.receipt_hash, answered: Number(answered?.n ?? 0), total, returnUrl: await returnUrlFor(db, attemptId), integrity: await candidateIntegrity(db, attemptId, now) };
}

/**
 * Scores an attempt when every grading run has finished. Objective answers
 * are scored against the pinned versions; coding/SQL use the grading runs.
 */
/** `secondScorer` is replaceable only so tests can prove a disagreement holds the result back. */
export async function finalizeScore(db: Db, attemptId: string, key: Buffer, secondScorer: typeof rescoreFlat = rescoreFlat): Promise<void> {
  const a = (await db.query<AttemptRow>('SELECT * FROM ex_attempt WHERE attempt_id = $1', [attemptId])).rows[0];
  if (!a || a.status !== 'submitted') return;
  const runs = (await db.query<{ item_id: string; status: string; result: { fraction?: number } | null }>(`SELECT item_id, status, result FROM ex_code_run WHERE attempt_id = $1 AND purpose = 'grade'`, [attemptId])).rows;
  const pending = runs.some((r) => r.status === 'queued' || r.status === 'running' || r.status === 'error');
  const ref = parsePaper(a.paper);
  const refs = ref.sections.flatMap((s) => s.items.map((i) => ({ item_id: i.item_id, version: i.version })));
  const keys = await loadContents(db, refs, key);
  const answers = new Map((await db.query<{ item_id: string; response: unknown }>('SELECT item_id, response FROM ex_answer WHERE attempt_id = $1', [attemptId])).rows.map((r) => [r.item_id, r.response]));
  const graded = new Map(runs.filter((r) => r.status === 'done').map((r) => [r.item_id, Number(r.result?.fraction ?? 0)]));
  // E6a: written, file and audio answers count once their marking is final.
  const marked = await markedFractions(db, attemptId, ref.sections.flatMap((s) => s.items).filter((i) => MARKED_KINDS.includes(i.kind)), answers);
  for (const [k, v] of marked.graded) graded.set(k, v);
  const s = (await db.query<{ assessment_id: string; version: number }>('SELECT assessment_id, version FROM ex_sitting WHERE sitting_id = $1', [a.sitting_id])).rows[0];
  const v = await getPublishedVersion(db, s.assessment_id, Number(s.version));
  const partialMulti = !!v?.spec.partial_multi;
  const result = scoreAttempt(ref, keys, answers, graded, { partialMulti });
  // E8d: topic (domain) scores, from each item's topic at its pinned version.
  const topicRows = refs.length
    ? (await db.query<{ item_id: string; version: number; topic: string }>(`SELECT item_id, version, topic FROM ex_item_version WHERE (item_id || '@' || version::TEXT) = ANY($1)`, [refs.map((r) => `${r.item_id}@${r.version}`)])).rows
    : [];
  const topics = topicScores(result.items, new Map(topicRows.map((r) => [`${r.item_id}@${Number(r.version)}`, r.topic])));
  // E8d: the independent second scorer. Fractions decided elsewhere (runs, markers, the typing scorer) are inputs to both.
  const fixed = new Map(graded);
  for (const it of ref.sections.flatMap((x) => x.items)) {
    if (it.kind !== 'typing') continue;
    const c = keys.get(`${it.item_id}@${it.version}`);
    if (c?.typing) fixed.set(it.item_id, typingScore(c.typing, answers.get(it.item_id)).fraction);
  }
  const second = secondScorer(ref, keys, answers, fixed, partialMulti);
  const mismatch = Math.abs(second - result.score) > 0.005;
  const final = !pending && !marked.pending && !mismatch;
  await db.query(`UPDATE ex_attempt SET score = $1, max_score = $2, section_scores = $3, score_status = $4, topic_scores = $5, rescore = $6, updated_at = NOW() WHERE attempt_id = $7`, [
    result.score, result.max, JSON.stringify(result.sections), final ? 'final' : 'pending', JSON.stringify(topics), second, attemptId,
  ]);
  if (mismatch && !pending && !marked.pending) {
    // Never sent as final; a person checks it. One open task per attempt.
    await db.tx(async (q) => {
      if ((await q.query(`SELECT 1 FROM ex_task WHERE kind = 'score_mismatch' AND ref_id = $1 AND status = 'open'`, [attemptId])).rows.length) return;
      const now = new Date();
      await openTask(q, { kind: 'score_mismatch', title: `The two scorers disagree (${result.score} vs ${second}); check this attempt before results go out`, ref_type: 'attempt', ref_id: attemptId, assignee_role: 'ops_manager', dueInMs: 24 * 3600_000 }, now);
      await appendAudit(q, { actor_type: 'system', actor_id: 'scorer', action: 'attempt.score_mismatch', target_type: 'attempt', target_id: attemptId, detail: { live: result.score, second }, ip: null }, now);
    });
  }
  if (final) await enqueueAttemptEvent(db, attemptId, 'attempt.completed', new Date());
}

/** Submits every attempt whose time (plus grace) is over. Runs every few seconds. */
export async function autoSubmitDue(db: Db, now: Date, onSubmitted: (attemptId: string) => Promise<void>): Promise<number> {
  const due = (await db.query<{ attempt_id: string }>(`SELECT attempt_id FROM ex_attempt WHERE status = 'in_progress' AND paused_at IS NULL AND ends_at < $1 LIMIT 200`, [new Date(now.getTime() - GRACE_MS)])).rows;
  let n = 0;
  for (const d of due) {
    const done = await db.tx(async (q) => {
      const a = (await q.query<AttemptRow>(`SELECT * FROM ex_attempt WHERE attempt_id = $1 FOR UPDATE`, [d.attempt_id])).rows[0];
      if (!a || a.status !== 'in_progress' || a.paused_at) return false;
      await submitTx(q, a, 'time_up', now, null);
      return true;
    });
    if (done) {
      n++;
      await onSubmitted(d.attempt_id);
    }
  }
  return n;
}

/** Content of one question as pinned in an attempt (for the judge). */
export async function contentForAttempt(q: Queryable, attemptId: string, itemId: string, key: Buffer): Promise<ItemContent | null> {
  const a = (await q.query<{ paper: PaperRef | string }>('SELECT paper FROM ex_attempt WHERE attempt_id = $1', [attemptId])).rows[0];
  if (!a) return null;
  const it = parsePaper(a.paper).sections.flatMap((s) => s.items).find((i) => i.item_id === itemId);
  if (!it) return null;
  return (await loadContents(q, [it], key)).get(`${it.item_id}@${it.version}`) ?? null;
}

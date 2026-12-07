import type { Db, Queryable } from '../db/db';
import { appendAudit } from '../audit/ledger';
import { can } from '../auth/permissions';
import { newId } from '../lib/crypto';
import type { MediaStore } from '../media/storage';
import {
  EVENT_SEVERITY, HEARTBEAT_WRITE_MS, HELP_GAP_MS, MESSAGE_MAX, ONLINE_MS, SEVERITY_RANK, TERMINATE_DECIDE_MS,
  canDecideTermination, colour, effectiveEndsAt, liveStatus, severityOf,
} from '../runner/live';
import { loadOwnAttempt, parsePaper, submitTx, type AttemptRow, type SittingRow } from './attempts';
import { staffSeesOrg } from './access';
import { SIDE_CAM_STALE_MS } from './proctoring';
import { HOUR, HttpError, audit, staffNames, bad, closeTasksFor, conflict, forbidden, notFound, openTask, requirePerm, str, type StaffCtx } from './context';

/**
 * TiEEdu Exam E4b: the live control room (TIEEDU_EXAM_PORTAL_PLAN.md §6.2).
 *
 * - Proctors see every candidate of a sitting, the flag queue (most serious
 *   first, with the nearest picture), and can message, warn, pause/resume.
 * - Terminating is two-person (§5): a proctor puts the attempt ON HOLD (paused)
 *   and asks; a Proctor Lead (a different person) confirms or rejects within
 *   10 minutes. If nobody decides in time, the hold lapses, the candidate
 *   continues with the paused time given back, and a task asks the lead to
 *   review it afterwards. Nobody can end an exam alone, and nobody is left
 *   waiting for ever.
 * - Paused time never counts against the candidate.
 * - Updates are polled (every few seconds); WebSockets can come later.
 */

const HIGH = Object.entries(EVENT_SEVERITY).filter(([, v]) => v === 'high').map(([k]) => k);
const MEDIUM = Object.entries(EVENT_SEVERITY).filter(([, v]) => v === 'medium').map(([k]) => k);
const SYSTEM = 'system';

// ---------------------------------------------------------------------------
// Candidate side: heartbeat + messages + pause state, and asking for help
// ---------------------------------------------------------------------------

async function pendingTermination(q: Queryable, attemptId: string) {
  return (await q.query<{ action_id: string; staff_id: string; created_at: Date }>(`SELECT action_id, staff_id, created_at FROM ex_proctor_action WHERE attempt_id = $1 AND status = 'pending'`, [attemptId])).rows[0] || null;
}

/** Polled by the lobby and the runner every few seconds. Also the heartbeat. */
export async function candidateLive(db: Db, candidateId: string, attemptId: string, after: unknown, now: Date) {
  const { a } = await loadOwnAttempt(db, candidateId, attemptId);
  if (a.status !== 'submitted' && (!a.last_seen_at || now.getTime() - new Date(a.last_seen_at).getTime() >= HEARTBEAT_WRITE_MS)) {
    await db.query('UPDATE ex_attempt SET last_seen_at = $1 WHERE attempt_id = $2', [now, attemptId]);
  }
  const since = typeof after === 'string' && !Number.isNaN(Date.parse(after)) ? new Date(after) : new Date(0);
  const msgs = (await db.query<{ message_id: string; kind: string; body: string; direction: string; created_at: Date }>(
    `SELECT message_id, kind, body, direction, created_at FROM ex_proctor_message
     WHERE sitting_id = $1 AND (attempt_id = $2 OR (attempt_id IS NULL AND kind = 'broadcast')) AND created_at > $3
     ORDER BY created_at DESC LIMIT 30`,
    [a.sitting_id, attemptId, since]
  )).rows.reverse();
  if (msgs.some((m) => m.direction === 'to_candidate')) {
    await db.query(`UPDATE ex_proctor_message SET read_at = $1 WHERE attempt_id = $2 AND direction = 'to_candidate' AND read_at IS NULL`, [now, attemptId]);
  }
  const hold = a.paused_at ? await pendingTermination(db, attemptId) : null;
  return {
    status: a.status,
    submitReason: a.submit_reason,
    paused: a.paused_at ? { reason: a.pause_reason, onHold: !!hold } : null,
    endsAt: effectiveEndsAt(a.ends_at ? new Date(a.ends_at) : null, a.paused_at, now),
    serverNow: now,
    messages: msgs.map((m) => ({ id: m.message_id, kind: m.kind, body: m.body, mine: m.direction === 'from_candidate', at: m.created_at })),
  };
}

export async function askForHelp(db: Db, candidateId: string, attemptId: string, raw: { body?: unknown }, now: Date) {
  const body = str(raw.body, 300);
  if (body.length < 2) throw bad('Write your message.');
  const { a } = await loadOwnAttempt(db, candidateId, attemptId);
  if (a.status === 'submitted') throw conflict('This exam has been submitted. Use the help page instead.');
  const last = (await db.query<{ at: Date }>(`SELECT MAX(created_at) AS at FROM ex_proctor_message WHERE attempt_id = $1 AND direction = 'from_candidate'`, [attemptId])).rows[0];
  if (last?.at && now.getTime() - new Date(last.at).getTime() < HELP_GAP_MS) throw new HttpError(429, 'Wait a few seconds before sending another message.');
  await db.query(
    `INSERT INTO ex_proctor_message (message_id, sitting_id, attempt_id, direction, kind, body, created_at) VALUES ($1,$2,$3,'from_candidate','help',$4,$5)`,
    [newId(), a.sitting_id, attemptId, body, now]
  );
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Staff side: access
// ---------------------------------------------------------------------------

async function sittingFor(q: Queryable, ctx: StaffCtx, sittingId: string): Promise<SittingRow> {
  const s = (await q.query<SittingRow>('SELECT * FROM ex_sitting WHERE sitting_id = $1', [sittingId])).rows[0];
  if (!s) throw notFound('Sitting not found.');
  if (!(await staffSeesOrg(q, ctx, s.org_id))) throw forbidden('Ask for access to this organisation first.');
  return s;
}

async function attemptFor(q: Queryable, ctx: StaffCtx, attemptId: string, lock = false) {
  const a = (await q.query<AttemptRow>(`SELECT * FROM ex_attempt WHERE attempt_id = $1${lock ? ' FOR UPDATE' : ''}`, [attemptId])).rows[0];
  if (!a) throw notFound('Attempt not found.');
  const s = await sittingFor(q, ctx, a.sitting_id);
  return { a, s };
}

const sendToCandidate = (q: Queryable, a: { sitting_id: string; attempt_id: string }, kind: 'message' | 'warning', body: string, staffId: string, now: Date) =>
  q.query(`INSERT INTO ex_proctor_message (message_id, sitting_id, attempt_id, direction, kind, body, staff_id, created_at) VALUES ($1,$2,$3,'to_candidate',$4,$5,$6,$7)`, [newId(), a.sitting_id, a.attempt_id, kind, body, staffId, now]);

async function pauseTx(q: Queryable, a: AttemptRow, reason: string, now: Date) {
  await q.query('UPDATE ex_attempt SET paused_at = $1, pause_reason = $2, updated_at = $1 WHERE attempt_id = $3', [now, reason, a.attempt_id]);
}

/** Gives the paused time back: the end moves forward by exactly that long. */
async function resumeTx(q: Queryable, a: AttemptRow, now: Date) {
  const ms = Math.max(0, now.getTime() - new Date(a.paused_at!).getTime());
  const endsAt = new Date(new Date(a.ends_at!).getTime() + ms);
  // E8d: timed sections get the paused time back too (every section deadline moves by it).
  await q.query(
    `UPDATE ex_attempt SET paused_at = NULL, pause_reason = NULL, paused_ms = paused_ms + $1, ends_at = $2, updated_at = $3,
       section_started_at = CASE WHEN section_started_at IS NULL THEN NULL ELSE section_started_at + ($1::BIGINT * INTERVAL '1 millisecond') END
     WHERE attempt_id = $4`,
    [ms, endsAt, now, a.attempt_id]
  );
  return { pausedMs: ms, endsAt };
}

// ---------------------------------------------------------------------------
// The control room
// ---------------------------------------------------------------------------

export async function controlRoom(db: Db, ctx: StaffCtx, store: MediaStore | null, sittingId: string) {
  requirePerm(ctx, 'ex.sitting.view');
  const s = await sittingFor(db, ctx, sittingId);
  const now = ctx.now;
  const rows = (await db.query<{
    candidate_id: string; exam_id: string; name: string; attempt_id: string | null; status: string | null; submit_reason: string | null; ends_at: Date | null; paused_at: Date | null;
    pause_reason: string | null; last_seen_at: Date | null; strikes: number | null; paper: string | null; answered: string; high: string; medium: string; low: string;
  }>(
    `SELECT c.candidate_id, c.exam_id, c.name, a.attempt_id, a.status, a.submit_reason, a.ends_at, a.paused_at, a.pause_reason, a.last_seen_at, a.strikes, a.paper,
       (SELECT COUNT(*)::INT FROM ex_answer x WHERE x.attempt_id = a.attempt_id AND x.response IS NOT NULL AND x.response::TEXT NOT IN ('null','""','[]')) AS answered,
       COALESCE(f.high, 0) AS high, COALESCE(f.medium, 0) AS medium, COALESCE(f.low, 0) AS low
     FROM ex_sitting_candidate sc JOIN ex_candidate c ON c.candidate_id = sc.candidate_id
     LEFT JOIN ex_attempt a ON a.sitting_id = sc.sitting_id AND a.candidate_id = sc.candidate_id
     LEFT JOIN LATERAL (
       SELECT COUNT(*) FILTER (WHERE e.type = ANY($2::TEXT[]))::INT AS high,
              COUNT(*) FILTER (WHERE e.type = ANY($3::TEXT[]))::INT AS medium,
              COUNT(*) FILTER (WHERE NOT (e.type = ANY($2::TEXT[])) AND NOT (e.type = ANY($3::TEXT[])) AND e.type NOT IN ('online','offline','resume'))::INT AS low
       FROM ex_attempt_event e WHERE e.attempt_id = a.attempt_id AND e.dismissed_at IS NULL
     ) f ON TRUE
     WHERE sc.sitting_id = $1 ORDER BY c.name`,
    [sittingId, HIGH, MEDIUM]
  )).rows;
  const holds = new Map((await db.query<{ attempt_id: string; action_id: string; staff_id: string; reason: string; created_at: Date }>(
    `SELECT p.attempt_id, p.action_id, p.staff_id, p.reason, p.created_at FROM ex_proctor_action p JOIN ex_attempt a ON a.attempt_id = p.attempt_id WHERE a.sitting_id = $1 AND p.status = 'pending'`, [sittingId]
  )).rows.map((r) => [r.attempt_id, r]));
  const snaps = new Map((await db.query<{ attempt_id: string; object_key: string; created_at: Date }>(
    `SELECT DISTINCT ON (m.attempt_id) m.attempt_id, m.object_key, m.created_at FROM ex_media m JOIN ex_attempt a ON a.attempt_id = m.attempt_id
     WHERE a.sitting_id = $1 AND m.kind = 'snapshot' AND m.status = 'uploaded' ORDER BY m.attempt_id, m.created_at DESC`, [sittingId]
  )).rows.map((r) => [r.attempt_id, r]));
  const side = new Map((await db.query<{ attempt_id: string; last_seen_at: Date | null }>(
    `SELECT sc.attempt_id, sc.last_seen_at FROM ex_side_cam sc JOIN ex_attempt a ON a.attempt_id = sc.attempt_id WHERE a.sitting_id = $1`, [sittingId]
  )).rows.map((r) => [r.attempt_id, r.last_seen_at]));
  const url = (key: string | undefined) => (key && store ? store.presignGet(key, 600, now) : null);
  const holdNames = await staffNames(db, [...holds.values()].map((h) => h.staff_id));
  const limit = Number(s.strike_limit);

  const candidates = rows.map((r) => {
    const hold = r.attempt_id ? holds.get(r.attempt_id) : undefined;
    const st = liveStatus(r.attempt_id ? { status: r.status, paused_at: r.paused_at, last_seen_at: r.last_seen_at, submit_reason: r.submit_reason } : null, !!hold, now);
    const ends = effectiveEndsAt(r.ends_at ? new Date(r.ends_at) : null, r.paused_at, now);
    const flags = { high: Number(r.high), medium: Number(r.medium), low: Number(r.low) };
    const snap = r.attempt_id ? snaps.get(r.attempt_id) : undefined;
    const sc = r.attempt_id ? side.get(r.attempt_id) : undefined;
    return {
      candidateId: r.candidate_id,
      examId: r.exam_id,
      name: r.name,
      attemptId: r.attempt_id,
      status: st,
      pauseReason: r.pause_reason,
      timeLeftMs: ends && (st === 'in_exam' || st === 'paused' || st === 'on_hold' || st === 'disconnected') ? Math.max(0, ends.getTime() - now.getTime()) : null,
      lastSeenAt: r.last_seen_at,
      strikes: Number(r.strikes ?? 0),
      flags,
      colour: colour(flags, Number(r.strikes ?? 0), limit),
      answered: Number(r.answered ?? 0),
      total: r.paper ? parsePaper(r.paper).sections.reduce((n, x) => n + x.items.length, 0) : null,
      snapshot: snap ? { url: url(snap.object_key), at: snap.created_at } : null,
      sideCam: s.require_side_cam ? (sc ? (now.getTime() - new Date(sc).getTime() < SIDE_CAM_STALE_MS ? 'live' : 'lost') : 'none') : null,
      hold: hold ? { actionId: hold.action_id, by: holdNames(hold.staff_id), reason: hold.reason, at: hold.created_at, decideBy: new Date(new Date(hold.created_at).getTime() + TERMINATE_DECIDE_MS) } : null,
    };
  });

  const flagRows = (await db.query<{ event_id: string; attempt_id: string; type: string; detail: unknown; at: Date; name: string; snap: string | null }>(
    `SELECT e.event_id, e.attempt_id, e.type, e.detail, e.at, c.name,
       (SELECT m.object_key FROM ex_media m WHERE m.attempt_id = e.attempt_id AND m.kind = 'snapshot' AND m.status = 'uploaded'
          AND m.created_at BETWEEN e.at - INTERVAL '60 seconds' AND e.at + INTERVAL '60 seconds'
          ORDER BY ABS(EXTRACT(EPOCH FROM (m.created_at - e.at))) LIMIT 1) AS snap
     FROM ex_attempt_event e JOIN ex_attempt a ON a.attempt_id = e.attempt_id JOIN ex_candidate c ON c.candidate_id = a.candidate_id
     WHERE a.sitting_id = $1 AND e.dismissed_at IS NULL AND (e.type = ANY($2::TEXT[]) OR e.type = ANY($3::TEXT[]))
     ORDER BY e.at DESC LIMIT 200`,
    [sittingId, HIGH, MEDIUM]
  )).rows;
  const flags = flagRows
    .map((f) => ({ eventId: f.event_id, attemptId: f.attempt_id, name: f.name, type: f.type, severity: severityOf(f.type), at: f.at, detail: f.detail, snapshot: url(f.snap ?? undefined) }))
    .sort((x, y) => SEVERITY_RANK[y.severity] - SEVERITY_RANK[x.severity] || new Date(y.at).getTime() - new Date(x.at).getTime())
    .slice(0, 100);

  const help = (await db.query<{ message_id: string; attempt_id: string; body: string; created_at: Date; name: string; answered: boolean }>(
    `SELECT m.message_id, m.attempt_id, m.body, m.created_at, c.name,
       EXISTS (SELECT 1 FROM ex_proctor_message r WHERE r.attempt_id = m.attempt_id AND r.direction = 'to_candidate' AND r.created_at > m.created_at) AS answered
     FROM ex_proctor_message m JOIN ex_attempt a ON a.attempt_id = m.attempt_id JOIN ex_candidate c ON c.candidate_id = a.candidate_id
     WHERE m.sitting_id = $1 AND m.direction = 'from_candidate' ORDER BY m.created_at DESC LIMIT 50`,
    [sittingId]
  )).rows;
  const broadcasts = (await db.query<{ body: string; created_at: Date; staff_id: string }>(
    `SELECT body, created_at, staff_id FROM ex_proctor_message WHERE sitting_id = $1 AND kind = 'broadcast' ORDER BY created_at DESC LIMIT 10`, [sittingId]
  )).rows;

  const bcNames = await staffNames(db, broadcasts.map((b) => b.staff_id));
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const health = (await db.query<{ events5: string; uploads5: string; saves1: string; queue: string }>(
    `SELECT
       (SELECT COUNT(*)::INT FROM ex_attempt_event e JOIN ex_attempt a ON a.attempt_id = e.attempt_id WHERE a.sitting_id = $1 AND e.at > $2) AS events5,
       (SELECT COUNT(*)::INT FROM ex_media m JOIN ex_attempt a ON a.attempt_id = m.attempt_id WHERE a.sitting_id = $1 AND m.created_at > $2) AS uploads5,
       (SELECT COUNT(*)::INT FROM ex_answer x JOIN ex_attempt a ON a.attempt_id = x.attempt_id WHERE a.sitting_id = $1 AND x.updated_at > $3) AS saves1,
       (SELECT COUNT(*)::INT FROM ex_code_run WHERE status = 'queued') AS queue`,
    [sittingId, ago(5 * 60_000), ago(60_000)]
  )).rows[0];

  const count = (st: string) => candidates.filter((c) => c.status === st).length;
  // Opening the room is audited (at most once per 10 minutes per person, not on every refresh).
  const seen = (await db.query(`SELECT 1 FROM ex_audit WHERE action = 'control_room.viewed' AND actor_id = $1 AND target_id = $2 AND at > $3 LIMIT 1`, [ctx.staffId, sittingId, ago(10 * 60_000).toISOString()])).rows.length;
  if (!seen) await db.tx((q) => audit(q, ctx, { action: 'control_room.viewed', target_type: 'sitting', target_id: sittingId, detail: { candidates: candidates.length } }));

  return {
    sitting: { sittingId, title: s.title, level: s.level, mode: s.mode, opensAt: s.opens_at, closesAt: s.closes_at, strikeLimit: limit, requireSideCam: !!s.require_side_cam, status: s.status },
    serverNow: now,
    counts: {
      roster: candidates.length,
      notStarted: count('not_started'),
      lobby: count('lobby'),
      inExam: count('in_exam'),
      disconnected: count('disconnected'),
      paused: count('paused') + count('on_hold'),
      submitted: count('submitted') + count('terminated'),
      red: candidates.filter((c) => c.colour === 'red' && c.status !== 'submitted' && c.status !== 'terminated').length,
    },
    health: { eventsPerMin: Math.round(Number(health.events5) / 5), uploadsPerMin: Math.round(Number(health.uploads5) / 5), savesLastMin: Number(health.saves1), judgeQueue: Number(health.queue), onlineWindowSeconds: ONLINE_MS / 1000 },
    candidates,
    flags,
    help: help.map((h) => ({ messageId: h.message_id, attemptId: h.attempt_id, name: h.name, body: h.body, at: h.created_at, answered: h.answered })),
    broadcasts: broadcasts.map((b) => ({ body: b.body, at: b.created_at, by: bcNames(b.staff_id) })),
    can: { act: can(ctx.perms, 'ex.proctor.act'), lead: can(ctx.perms, 'ex.proctor.lead'), extend: can(ctx.perms, 'ex.sitting.manage') },
  };
}

/** Everything about one attempt for the side panel: events, actions, messages. */
export async function attemptTimeline(db: Db, ctx: StaffCtx, attemptId: string) {
  requirePerm(ctx, 'ex.sitting.view');
  const { a } = await attemptFor(db, ctx, attemptId);
  const events = (await db.query<{ event_id: string; type: string; strike: boolean; detail: unknown; at: Date; dismissed_by: string | null }>(
    `SELECT event_id, type, strike, detail, at, dismissed_by FROM ex_attempt_event WHERE attempt_id = $1 ORDER BY at DESC LIMIT 300`, [attemptId]
  )).rows;
  const actions = (await db.query<{ action_id: string; kind: string; staff_id: string; reason: string; status: string; decided_by: string | null; decided_at: Date | null; decision_note: string | null; created_at: Date }>(
    `SELECT * FROM ex_proctor_action WHERE attempt_id = $1 ORDER BY created_at DESC`, [attemptId]
  )).rows;
  const messages = (await db.query<{ kind: string; body: string; direction: string; staff_id: string | null; created_at: Date; read_at: Date | null }>(
    `SELECT kind, body, direction, staff_id, created_at, read_at FROM ex_proctor_message WHERE attempt_id = $1 ORDER BY created_at DESC LIMIT 100`, [attemptId]
  )).rows;
  const nm = await staffNames(db, [...actions.flatMap((x) => [x.staff_id, x.decided_by]), ...messages.map((m) => m.staff_id)]);
  return {
    attempt: { attemptId, status: a.status, submitReason: a.submit_reason, strikes: Number(a.strikes), pausedAt: a.paused_at, pauseReason: a.pause_reason, endsAt: a.ends_at, startedAt: a.started_at },
    events: events.map((e) => ({ eventId: e.event_id, type: e.type, severity: severityOf(e.type), strike: e.strike, detail: e.detail, at: e.at, dismissed: !!e.dismissed_by })),
    actions: actions.map((x) => ({ actionId: x.action_id, kind: x.kind, by: nm(x.staff_id), reason: x.reason, status: x.status, decidedBy: nm(x.decided_by), decidedAt: x.decided_at, note: x.decision_note, at: x.created_at })),
    messages: messages.map((m) => ({ kind: m.kind, body: m.body, fromCandidate: m.direction === 'from_candidate', by: nm(m.staff_id), at: m.created_at, read: !!m.read_at })),
  };
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

type ActInput = { action?: unknown; reason?: unknown; body?: unknown };

export async function proctorAct(db: Db, ctx: StaffCtx, attemptId: string, raw: ActInput) {
  requirePerm(ctx, 'ex.proctor.act');
  const action = String(raw.action ?? '');
  if (!['message', 'warn', 'pause', 'resume', 'terminate'].includes(action)) throw bad('Unknown action.');
  const text = str(raw.body ?? raw.reason, MESSAGE_MAX);
  if ((action === 'message' || action === 'warn') && text.length < 2) throw bad('Write the message.');
  if ((action === 'pause' || action === 'terminate') && text.length < 10) throw bad('Write the reason (it is recorded and the reviewer sees it).');
  return db.tx(async (q) => {
    const { a } = await attemptFor(q, ctx, attemptId, true);
    if (a.status === 'submitted') throw conflict('This exam has already been submitted.');
    const live = a.status === 'in_progress';
    const hold = await pendingTermination(q, attemptId);
    const now = ctx.now;
    const record = (kind: string, reason: string, status = 'done') =>
      q.query(`INSERT INTO ex_proctor_action (action_id, attempt_id, kind, staff_id, reason, status, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING action_id`, [newId(), attemptId, kind, ctx.staffId, reason, status, now]);
    let out: Record<string, unknown> = { ok: true };
    switch (action) {
      case 'message':
        await sendToCandidate(q, a, 'message', text, ctx.staffId, now);
        break;
      case 'warn':
        await sendToCandidate(q, a, 'warning', text, ctx.staffId, now);
        await record('warn', text);
        break;
      case 'pause':
        if (!live) throw conflict('Only an exam in progress can be paused.');
        if (a.paused_at) throw conflict('This exam is already paused.');
        await pauseTx(q, a, text, now);
        await record('pause', text);
        break;
      case 'resume': {
        if (!a.paused_at) throw conflict('This exam is not paused.');
        if (hold) throw conflict('A termination is waiting for a Proctor Lead. Confirm or reject it instead.');
        const r = await resumeTx(q, a, now);
        await record('resume', text || 'Resumed');
        await sendToCandidate(q, a, 'message', `Your exam continues. The ${Math.ceil(r.pausedMs / 60_000)} minute(s) it was paused have been added back.`, ctx.staffId, now);
        out = { ok: true, endsAt: r.endsAt, pausedMs: r.pausedMs };
        break;
      }
      case 'terminate': {
        if (!live) throw conflict('Only an exam in progress can be ended.');
        if (hold) throw conflict('A termination for this exam is already waiting for a decision.');
        if (!a.paused_at) await pauseTx(q, a, 'On hold while a senior proctor reviews your exam.', now);
        else await q.query('UPDATE ex_attempt SET pause_reason = $1 WHERE attempt_id = $2', ['On hold while a senior proctor reviews your exam.', attemptId]);
        const id = (await record('terminate', text, 'pending')).rows[0] as { action_id: string };
        await openTask(q, { kind: 'termination_decide', title: `Decide a termination (10 minutes): ${text.slice(0, 80)}`, ref_type: 'proctor_action', ref_id: id.action_id, assignee_role: 'proctor_lead', dueInMs: TERMINATE_DECIDE_MS }, now);
        out = { ok: true, actionId: id.action_id, decideBy: new Date(now.getTime() + TERMINATE_DECIDE_MS) };
        break;
      }
    }
    await audit(q, ctx, { action: `proctor.${action}`, target_type: 'attempt', target_id: attemptId, detail: { text: text.slice(0, 200) } });
    return out;
  });
}

/** The second person: confirm (the exam ends, marked "terminated") or reject (the exam continues). */
export async function decideTermination(db: Db, ctx: StaffCtx, actionId: string, raw: { confirm?: unknown; note?: unknown }, onSubmitted: (attemptId: string) => Promise<void>) {
  requirePerm(ctx, 'ex.proctor.lead');
  const note = str(raw.note, 500);
  if (note.length < 5) throw bad('Write a short note on your decision (it is recorded).');
  const confirm = raw.confirm === true;
  const res = await db.tx(async (q) => {
    const act = (await q.query<{ action_id: string; attempt_id: string; staff_id: string; status: string; created_at: Date; kind: string }>(`SELECT * FROM ex_proctor_action WHERE action_id = $1 FOR UPDATE`, [actionId])).rows[0];
    if (!act || act.kind !== 'terminate') throw notFound('Termination not found.');
    const { a } = await attemptFor(q, ctx, act.attempt_id, true);
    if (act.status !== 'pending') throw conflict(`This termination was already ${act.status}.`);
    if (!canDecideTermination(act.staff_id, ctx.staffId)) throw forbidden('A different person must decide a termination you asked for.');
    if (ctx.now.getTime() - new Date(act.created_at).getTime() > TERMINATE_DECIDE_MS) throw conflict('The 10 minutes have passed; the hold has lapsed and the exam continues. Review it afterwards.');
    await q.query(`UPDATE ex_proctor_action SET status = $1, decided_by = $2, decided_at = $3, decision_note = $4 WHERE action_id = $5`, [confirm ? 'confirmed' : 'rejected', ctx.staffId, ctx.now, note, actionId]);
    await closeTasksFor(q, 'proctor_action', actionId, 'termination_decide', ctx.staffId, ctx.now);
    if (confirm) {
      await submitTx(q, a, 'terminated', ctx.now, ctx.ip);
    } else if (a.paused_at) {
      const r = await resumeTx(q, a, ctx.now);
      await sendToCandidate(q, a, 'message', `Your exam continues. The ${Math.ceil(r.pausedMs / 60_000)} minute(s) it was on hold have been added back.`, ctx.staffId, ctx.now);
    }
    await audit(q, ctx, { action: confirm ? 'proctor.terminate_confirmed' : 'proctor.terminate_rejected', target_type: 'attempt', target_id: a.attempt_id, detail: { action_id: actionId, requested_by: act.staff_id, note } });
    return { attemptId: a.attempt_id };
  });
  if (confirm) await onSubmitted(res.attemptId);
  return { ok: true, status: confirm ? 'confirmed' : 'rejected' };
}

/** Holds nobody decided in 10 minutes: the candidate continues; the lead reviews afterwards. */
export async function lapseTerminations(db: Db, now: Date): Promise<number> {
  const due = (await db.query<{ action_id: string }>(`SELECT action_id FROM ex_proctor_action WHERE status = 'pending' AND created_at < $1 LIMIT 100`, [new Date(now.getTime() - TERMINATE_DECIDE_MS)])).rows;
  let n = 0;
  for (const d of due) {
    const done = await db.tx(async (q) => {
      const act = (await q.query<{ action_id: string; attempt_id: string; status: string; reason: string }>(`SELECT * FROM ex_proctor_action WHERE action_id = $1 FOR UPDATE`, [d.action_id])).rows[0];
      if (!act || act.status !== 'pending') return false;
      await q.query(`UPDATE ex_proctor_action SET status = 'lapsed', decided_at = $1, decided_by = $2 WHERE action_id = $3`, [now, SYSTEM, act.action_id]);
      await closeTasksFor(q, 'proctor_action', act.action_id, 'termination_decide', SYSTEM, now);
      const a = (await q.query<AttemptRow>(`SELECT * FROM ex_attempt WHERE attempt_id = $1 FOR UPDATE`, [act.attempt_id])).rows[0];
      if (a && a.status === 'in_progress' && a.paused_at) {
        const r = await resumeTx(q, a, now);
        await sendToCandidate(q, a, 'message', `Your exam continues. The ${Math.ceil(r.pausedMs / 60_000)} minute(s) it was on hold have been added back.`, SYSTEM, now);
      }
      await openTask(q, { kind: 'termination_lapsed', title: `Termination not decided in time; review the attempt: ${act.reason.slice(0, 80)}`, ref_type: 'attempt', ref_id: act.attempt_id, assignee_role: 'proctor_lead', dueInMs: 24 * HOUR }, now);
      await appendAudit(q, { actor_type: 'system', actor_id: SYSTEM, action: 'proctor.terminate_lapsed', target_type: 'attempt', target_id: act.attempt_id, detail: { action_id: act.action_id }, ip: null }, now);
      return true;
    });
    if (done) n++;
  }
  return n;
}

export async function dismissFlag(db: Db, ctx: StaffCtx, eventId: string, raw: { note?: unknown }) {
  requirePerm(ctx, 'ex.proctor.act');
  const note = str(raw.note, 300);
  return db.tx(async (q) => {
    const e = (await q.query<{ attempt_id: string; type: string; dismissed_at: Date | null }>('SELECT attempt_id, type, dismissed_at FROM ex_attempt_event WHERE event_id = $1', [eventId])).rows[0];
    if (!e) throw notFound('Flag not found.');
    await attemptFor(q, ctx, e.attempt_id);
    if (e.dismissed_at) return { ok: true };
    await q.query('UPDATE ex_attempt_event SET dismissed_by = $1, dismissed_at = $2 WHERE event_id = $3', [ctx.staffId, ctx.now, eventId]);
    await audit(q, ctx, { action: 'proctor.flag_dismissed', target_type: 'attempt', target_id: e.attempt_id, detail: { event_id: eventId, type: e.type, note } });
    return { ok: true };
  });
}

export async function broadcast(db: Db, ctx: StaffCtx, sittingId: string, raw: { body?: unknown }) {
  requirePerm(ctx, 'ex.proctor.act');
  const body = str(raw.body, MESSAGE_MAX);
  if (body.length < 5) throw bad('Write the message for everyone.');
  return db.tx(async (q) => {
    await sittingFor(q, ctx, sittingId);
    await q.query(`INSERT INTO ex_proctor_message (message_id, sitting_id, direction, kind, body, staff_id, created_at) VALUES ($1,$2,'to_candidate','broadcast',$3,$4,$5)`, [newId(), sittingId, body, ctx.staffId, ctx.now]);
    await audit(q, ctx, { action: 'proctor.broadcast', target_type: 'sitting', target_id: sittingId, detail: { body: body.slice(0, 200) } });
    return { ok: true };
  });
}

import type { Db } from '../db/db';

/**
 * TiEEdu Exam E9b: operations (plan §9.3–9.5).
 *
 * - freezeStatus: is it safe to deploy or restart now? No while anyone is
 *   writing an exam, or a scheduled exam is running or starts soon. Window and
 *   on-demand exams freeze only while someone is actually in them (they can
 *   stay open for days).
 * - deepHealth: what a monitor checks every minute during exams.
 * - alerts: pure rules turning a reading into alerts (scripts/monitor.ts).
 */

export const FREEZE_BEFORE_MIN = 60;

export interface FreezeStatus {
  frozen: boolean;
  writing: number;
  inLobby: number;
  scheduled: { sittingId: string; title: string; opensAt: Date; endsAt: Date }[];
  reasons: string[];
}

export async function freezeStatus(db: Db, now: Date, beforeMin = FREEZE_BEFORE_MIN): Promise<FreezeStatus> {
  const writing = Number((await db.query<{ n: string }>(`SELECT COUNT(*)::INT AS n FROM ex_attempt WHERE status = 'in_progress'`)).rows[0].n);
  // In the lobby and seen in the last 10 minutes: about to start.
  const inLobby = Number((await db.query<{ n: string }>(`SELECT COUNT(*)::INT AS n FROM ex_attempt WHERE status = 'lobby' AND last_seen_at > $1`, [new Date(now.getTime() - 10 * 60_000)])).rows[0].n);
  const soon = new Date(now.getTime() + beforeMin * 60_000);
  const scheduled = (
    await db.query<{ sitting_id: string; title: string; opens_at: Date; duration_minutes: number }>(
      `SELECT sitting_id, title, opens_at, duration_minutes FROM ex_sitting
       WHERE status = 'scheduled' AND mode = 'scheduled' AND template_id IS NULL AND on_demand = FALSE
         AND opens_at <= $2 AND opens_at + (duration_minutes * INTERVAL '1 minute') > $1
       ORDER BY opens_at LIMIT 20`,
      [now, soon]
    )
  ).rows.map((r) => ({ sittingId: r.sitting_id, title: r.title, opensAt: new Date(r.opens_at), endsAt: new Date(new Date(r.opens_at).getTime() + Number(r.duration_minutes) * 60_000) }));
  const reasons: string[] = [];
  if (writing) reasons.push(`${writing} candidate(s) are writing an exam now.`);
  if (inLobby) reasons.push(`${inLobby} candidate(s) are in an exam lobby.`);
  for (const s of scheduled) reasons.push(`"${s.title}" ${s.opensAt <= now ? 'is running' : 'starts'} (${s.opensAt.toISOString()} to ${s.endsAt.toISOString()}).`);
  return { frozen: reasons.length > 0, writing, inLobby, scheduled, reasons };
}

export interface DeepHealth {
  ok: boolean;
  db: { ok: boolean; ms: number };
  engine: { lastTickAt: Date | null; ageSec: number | null };
  queues: { gradingQueued: number; gradingErrors: number; outboxPending: number; outboxFailed: number; scorePending: number };
  live: FreezeStatus;
  process: { rssMb: number; uptimeSec: number };
}

export async function deepHealth(db: Db, lastTickAt: Date | null, now: Date): Promise<DeepHealth> {
  const t0 = Date.now();
  let dbOk = true;
  try {
    await db.query('SELECT 1');
  } catch {
    dbOk = false;
  }
  const ms = Date.now() - t0;
  const n = async (sql: string, p: unknown[] = []) => (dbOk ? Number((await db.query<{ n: string }>(sql, p)).rows[0].n) : -1);
  const queues = {
    gradingQueued: await n(`SELECT COUNT(*)::INT AS n FROM ex_code_run WHERE purpose = 'grade' AND status IN ('queued','running')`),
    gradingErrors: await n(`SELECT COUNT(*)::INT AS n FROM ex_code_run WHERE purpose = 'grade' AND status = 'error'`),
    outboxPending: await n(`SELECT COUNT(*)::INT AS n FROM ex_bridge_outbox WHERE status = 'pending'`),
    outboxFailed: await n(`SELECT COUNT(*)::INT AS n FROM ex_bridge_outbox WHERE status = 'failed'`),
    // Submitted more than 10 minutes ago and still not final (grading stuck, or the two scorers disagree).
    scorePending: await n(`SELECT COUNT(*)::INT AS n FROM ex_attempt WHERE status = 'submitted' AND score_status <> 'final' AND submitted_at < $1`, [new Date(now.getTime() - 10 * 60_000)]),
  };
  const live = dbOk ? await freezeStatus(db, now) : { frozen: true, writing: -1, inLobby: -1, scheduled: [], reasons: ['Database unreachable.'] };
  const ageSec = lastTickAt ? Math.round((now.getTime() - lastTickAt.getTime()) / 1000) : null;
  const mem = process.memoryUsage();
  return {
    ok: dbOk && (ageSec === null || ageSec < 60),
    db: { ok: dbOk, ms },
    engine: { lastTickAt, ageSec },
    queues,
    live,
    process: { rssMb: Math.round(mem.rss / 1048576), uptimeSec: Math.round(process.uptime()) },
  };
}

// ---------------------------------------------------------------------------
// Alerts (pure)
// ---------------------------------------------------------------------------

export interface Reading {
  health: Pick<DeepHealth, 'ok' | 'db' | 'engine' | 'queues' | 'live'> | null;
  cpuLoad1: number;
  cpus: number;
  memUsedPct: number;
  diskFreePct: number;
}
export interface Alert { key: string; level: 'critical' | 'warning'; text: string }

/** Plan §9.5: CPU above 80% or RAM above 85% during an exam; plus what breaks exams. */
export function alertsFor(r: Reading): Alert[] {
  const out: Alert[] = [];
  const h = r.health;
  const live = !!h && (h.live.writing > 0 || h.live.scheduled.length > 0);
  if (!h) out.push({ key: 'api_down', level: 'critical', text: 'The exam API is not answering its health check.' });
  else {
    if (!h.db.ok) out.push({ key: 'db_down', level: 'critical', text: 'The exam database is not reachable.' });
    else if (h.db.ms > 500) out.push({ key: 'db_slow', level: live ? 'critical' : 'warning', text: `The database answered in ${h.db.ms} ms (over 500).` });
    if (h.engine.ageSec !== null && h.engine.ageSec >= 60) out.push({ key: 'engine_stalled', level: 'critical', text: `The exam engine last ran ${h.engine.ageSec} s ago: time-ups are not being submitted.` });
    if (h.queues.outboxFailed > 0) out.push({ key: 'outbox_failed', level: 'warning', text: `${h.queues.outboxFailed} result(s) could not be sent to tieedu.in (Ops → tieedu.in link → retry).` });
    if (h.queues.gradingErrors > 0) out.push({ key: 'grading_errors', level: 'warning', text: `${h.queues.gradingErrors} coding answer(s) failed to grade (code runner).` });
    if (h.queues.scorePending > 0) out.push({ key: 'score_pending', level: 'warning', text: `${h.queues.scorePending} submitted exam(s) are not final after 10 minutes (grading stuck, or the scorers disagree).` });
    if (h.queues.gradingQueued > 200) out.push({ key: 'grading_backlog', level: live ? 'critical' : 'warning', text: `${h.queues.gradingQueued} coding answers are waiting to be graded.` });
  }
  const cpuPct = r.cpus > 0 ? (100 * r.cpuLoad1) / r.cpus : 0;
  if (cpuPct > 80) out.push({ key: 'cpu', level: live ? 'critical' : 'warning', text: `CPU at ${Math.round(cpuPct)}% (load ${r.cpuLoad1.toFixed(2)} on ${r.cpus} cores)${live ? ' during a live exam' : ''}.` });
  if (r.memUsedPct > 85) out.push({ key: 'ram', level: live ? 'critical' : 'warning', text: `RAM at ${Math.round(r.memUsedPct)}%${live ? ' during a live exam' : ''}.` });
  if (r.diskFreePct < 10) out.push({ key: 'disk', level: r.diskFreePct < 5 ? 'critical' : 'warning', text: `Only ${Math.round(r.diskFreePct)}% disk space left.` });
  return out;
}

/** Sends an alert once, then again only if it is still there after `repeatMin`; a cleared alert is announced. */
export function dueAlerts(current: Alert[], last: Record<string, number>, now: number, repeatMin = 30): { send: Alert[]; cleared: string[]; next: Record<string, number> } {
  const next: Record<string, number> = {};
  const send: Alert[] = [];
  for (const a of current) {
    const at = last[a.key];
    if (at === undefined || now - at >= repeatMin * 60_000) {
      send.push(a);
      next[a.key] = now;
    } else next[a.key] = at;
  }
  const cleared = Object.keys(last).filter((k) => !current.some((a) => a.key === k));
  return { send, cleared, next };
}

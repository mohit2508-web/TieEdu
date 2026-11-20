import { getPool } from '../db/client';
import { HqAuthority, writeHqAudit } from './access';
import {
  APPROVAL_KINDS,
  APPROVAL_TTL_DAYS,
  ApprovalKind,
  ApprovalState,
  canCheckKind,
  decisionBlocker,
  escalationsDue,
  TaskStatus,
} from './rules';

/**
 * Fellowship HQ — row movement for approvals, tasks and alerts.
 *
 * The decisions (who may approve, when a task escalates) live in rules.ts and
 * are unit-tested; this file only reads and writes rows, and writes an audit
 * row in the same transaction as every change.
 */

export class HqError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function tx<T>(fn: (c: any) => Promise<T>): Promise<T> {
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

// ---------------------------------------------------------------------------
// Approvals
// ---------------------------------------------------------------------------

export interface ApprovalRow {
  approval_id: string;
  kind: ApprovalKind;
  kind_label: string;
  object_type: string;
  object_id: string;
  college_id: string | null;
  summary: string;
  payload: any;
  maker_id: string;
  maker_email: string;
  maker_note: string | null;
  state: ApprovalState;
  checker_id: string | null;
  checker_email: string | null;
  checker_note: string | null;
  created_at: string;
  decided_at: string | null;
  expires_at: string;
}

const toApproval = (r: any): ApprovalRow => ({
  approval_id: r.approval_id,
  kind: r.kind,
  kind_label: (APPROVAL_KINDS as any)[r.kind]?.label || r.kind,
  object_type: r.object_type,
  object_id: r.object_id,
  college_id: r.college_id ?? null,
  summary: r.summary,
  payload: typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload,
  maker_id: r.maker_id,
  maker_email: r.maker_email,
  maker_note: r.maker_note ?? null,
  state: r.state,
  checker_id: r.checker_id ?? null,
  checker_email: r.checker_email ?? null,
  checker_note: r.checker_note ?? null,
  created_at: iso(r.created_at)!,
  decided_at: iso(r.decided_at),
  expires_at: iso(r.expires_at)!,
});

export async function createApproval(
  actor: HqAuthority,
  input: { kind: ApprovalKind; object_type: string; object_id: string; college_id?: string | null; summary: string; payload?: unknown; note?: string | null },
  /** Pass a transaction client to create the request atomically with the caller's own change. */
  inTx?: any
): Promise<ApprovalRow> {
  const expires = new Date(Date.now() + APPROVAL_TTL_DAYS * 86_400_000);
  const run = inTx ? (fn: (c: any) => Promise<ApprovalRow>) => fn(inTx) : tx;
  return run(async (c: any) => {
    const res = await c.query(
      `INSERT INTO fellow_approval (kind, object_type, object_id, college_id, summary, payload, maker_id, maker_email, maker_note, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [input.kind, input.object_type, input.object_id, input.college_id ?? null, input.summary, JSON.stringify(input.payload ?? {}), actor.userId, actor.email, input.note ?? null, expires]
    );
    const row = toApproval(res.rows[0]);
    await writeHqAudit(
      { actor_id: actor.userId, actor_email: actor.email, action: 'approval.request', object_type: 'approval', object_id: row.approval_id, college_id: row.college_id, after: { kind: row.kind, summary: row.summary } },
      c
    );
    return row;
  });
}

/** Approvals the actor made, plus pending ones the actor could decide. */
export async function listApprovals(actor: HqAuthority, state: ApprovalState | 'all' = 'pending'): Promise<{ mine: ApprovalRow[]; waiting: ApprovalRow[] }> {
  const where = state === 'all' ? '' : `WHERE state = $1`;
  const params = state === 'all' ? [] : [state];
  const res = await getPool().query(`SELECT * FROM fellow_approval ${where} ORDER BY created_at DESC LIMIT 300`, params);
  const rows = (res.rows || []).map(toApproval);
  const now = new Date();
  const mine = rows.filter((r) => r.maker_id === actor.userId);
  const waiting = rows.filter(
    (r) => r.maker_id !== actor.userId && r.state === 'pending' && canCheckKind(r.kind, actor) && decisionBlocker(r, actor, now) === null
  );
  return { mine, waiting };
}

/**
 * What an approval DOES once approved (publish a blueprint, release results...).
 * Runs inside the approval's transaction: if the effect fails, the approval is
 * not recorded either. Modules register their kinds at import time.
 * An effect may return a function to run AFTER the commit (notifications,
 * anything that must not happen if the approval rolls back).
 */
type ApprovalEffect = (c: any, approval: ApprovalRow, actor: HqAuthority) => Promise<void | (() => void)>;
const APPROVAL_EFFECTS: Partial<Record<ApprovalKind, { approved?: ApprovalEffect; closed?: ApprovalEffect }>> = {};
export function registerApprovalEffect(kind: ApprovalKind, fx: { approved?: ApprovalEffect; closed?: ApprovalEffect }) {
  APPROVAL_EFFECTS[kind] = fx;
}

export async function decideApproval(actor: HqAuthority, approvalId: string, decision: 'approve' | 'reject', note: string | null): Promise<ApprovalRow> {
  if (decision === 'reject' && !(note || '').trim()) throw new HqError(400, 'Say why you are rejecting it, so the maker can fix it.');
  const after: { fn: void | (() => void) } = { fn: undefined };
  const out = await tx(async (c) => {
    const res = await c.query(`SELECT * FROM fellow_approval WHERE approval_id = $1 FOR UPDATE`, [approvalId]);
    if (!res.rows?.length) throw new HqError(404, 'Approval not found');
    const current = toApproval(res.rows[0]);
    const blocker = decisionBlocker(current, actor);
    if (blocker) throw new HqError(403, blocker);
    const state: ApprovalState = decision === 'approve' ? 'approved' : 'rejected';
    const upd = await c.query(
      `UPDATE fellow_approval SET state = $2, checker_id = $3, checker_email = $4, checker_note = $5, decided_at = NOW()
        WHERE approval_id = $1 RETURNING *`,
      [approvalId, state, actor.userId, actor.email, note || null]
    );
    const row = toApproval(upd.rows[0]);
    const fx = APPROVAL_EFFECTS[row.kind];
    if (state === 'approved' && fx?.approved) after.fn = await fx.approved(c, row, actor);
    if (state === 'rejected' && fx?.closed) after.fn = await fx.closed(c, row, actor);
    await writeHqAudit(
      { actor_id: actor.userId, actor_email: actor.email, action: `approval.${state}`, object_type: 'approval', object_id: approvalId, college_id: row.college_id, before: { state: 'pending' }, after: { state }, reason: note },
      c
    );
    await c.query(
      `INSERT INTO fellow_alert (user_id, kind, title, body, object_type, object_id, college_id, severity)
       VALUES ($1, 'approval_decided', $2, $3, 'approval', $4, $5, $6)`,
      [row.maker_id, `Your request was ${state}: ${row.summary}`.slice(0, 300), note || '', approvalId, row.college_id, state === 'rejected' ? 'warning' : 'info']
    );
    return row;
  });
  const fn = after.fn;
  if (typeof fn === 'function') {
    try {
      fn();
    } catch (e: any) {
      console.log(`💡 [HQ] After-approval step failed: ${e?.message}`);
    }
  }
  return out;
}

export async function withdrawApproval(actor: HqAuthority, approvalId: string): Promise<ApprovalRow> {
  return tx(async (c) => {
    const res = await c.query(`SELECT * FROM fellow_approval WHERE approval_id = $1 FOR UPDATE`, [approvalId]);
    if (!res.rows?.length) throw new HqError(404, 'Approval not found');
    const current = toApproval(res.rows[0]);
    if (current.maker_id !== actor.userId) throw new HqError(403, 'Only the person who made the request can withdraw it.');
    if (current.state !== 'pending') throw new HqError(409, `This approval is already ${current.state}.`);
    const upd = await c.query(`UPDATE fellow_approval SET state = 'withdrawn', decided_at = NOW() WHERE approval_id = $1 RETURNING *`, [approvalId]);
    const fxw = APPROVAL_EFFECTS[current.kind];
    if (fxw?.closed) await fxw.closed(c, toApproval(upd.rows[0]), actor);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'approval.withdrawn', object_type: 'approval', object_id: approvalId, college_id: current.college_id }, c);
    return toApproval(upd.rows[0]);
  });
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

export interface TaskRow {
  task_id: string;
  title: string;
  detail: string;
  owner_id: string;
  owner_email: string;
  created_by: string;
  college_id: string | null;
  object_type: string | null;
  object_id: string | null;
  status: TaskStatus;
  blocked_reason: string | null;
  blocked_since: string | null;
  due_at: string | null;
  escalate_to: string | null;
  escalated_at: string | null;
  done_at: string | null;
  created_at: string;
  updated_at: string;
}

const toTask = (r: any): TaskRow => ({
  task_id: r.task_id,
  title: r.title,
  detail: r.detail || '',
  owner_id: r.owner_id,
  owner_email: r.owner_email || '',
  created_by: r.created_by,
  college_id: r.college_id ?? null,
  object_type: r.object_type ?? null,
  object_id: r.object_id ?? null,
  status: r.status,
  blocked_reason: r.blocked_reason ?? null,
  blocked_since: iso(r.blocked_since),
  due_at: iso(r.due_at),
  escalate_to: r.escalate_to ?? null,
  escalated_at: iso(r.escalated_at),
  done_at: iso(r.done_at),
  created_at: iso(r.created_at)!,
  updated_at: iso(r.updated_at)!,
});

export async function createTask(
  actor: HqAuthority,
  input: { title: string; detail?: string; owner_id: string; owner_email: string; due_at: Date | null; escalate_to: string | null; college_id?: string | null }
): Promise<TaskRow> {
  return tx(async (c) => {
    const res = await c.query(
      `INSERT INTO fellow_task (title, detail, owner_id, owner_email, created_by, college_id, due_at, escalate_to)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [input.title, input.detail || '', input.owner_id, input.owner_email, actor.userId, input.college_id ?? null, input.due_at, input.escalate_to]
    );
    const row = toTask(res.rows[0]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'task.create', object_type: 'task', object_id: row.task_id, college_id: row.college_id, after: { title: row.title, owner: row.owner_email, due_at: row.due_at } }, c);
    if (row.owner_id !== actor.userId) {
      await c.query(
        `INSERT INTO fellow_alert (user_id, kind, title, object_type, object_id, college_id, severity) VALUES ($1,'task_assigned',$2,'task',$3,$4,'info')`,
        [row.owner_id, `New task for you: ${row.title}`.slice(0, 300), row.task_id, row.college_id]
      );
    }
    return row;
  });
}

export async function listTasks(actor: HqAuthority, scope: 'mine' | 'created'): Promise<TaskRow[]> {
  const col = scope === 'mine' ? 'owner_id' : 'created_by';
  const res = await getPool().query(
    `SELECT * FROM fellow_task WHERE ${col} = $1
      ORDER BY (status = 'done') ASC, due_at ASC NULLS LAST, created_at DESC LIMIT 300`,
    [actor.userId]
  );
  return (res.rows || []).map(toTask);
}

export async function updateTask(
  actor: HqAuthority,
  taskId: string,
  patch: { status?: TaskStatus; blocked_reason?: string | null; due_at?: Date | null; reason?: string | null },
  canManageOthers: boolean
): Promise<TaskRow> {
  return tx(async (c) => {
    const res = await c.query(`SELECT * FROM fellow_task WHERE task_id = $1 FOR UPDATE`, [taskId]);
    if (!res.rows?.length) throw new HqError(404, 'Task not found');
    const cur = toTask(res.rows[0]);
    const mineOrCreated = cur.owner_id === actor.userId || cur.created_by === actor.userId;
    if (!mineOrCreated && !canManageOthers) throw new HqError(403, 'You can only update your own tasks.');

    const status = patch.status ?? cur.status;
    let blockedReason = cur.blocked_reason;
    let blockedSince = cur.blocked_since ? new Date(cur.blocked_since) : null;
    if (status === 'blocked') {
      const r = (patch.blocked_reason ?? cur.blocked_reason ?? '').trim();
      if (!r) throw new HqError(400, 'Say what is blocking it, so the right person can unblock it.');
      blockedReason = r;
      if (cur.status !== 'blocked') blockedSince = new Date();
    } else {
      blockedReason = null;
      blockedSince = null;
    }
    // Moving a due date is allowed but always needs a reason (it is how "stuck" hides).
    let dueAt = cur.due_at ? new Date(cur.due_at) : null;
    if (patch.due_at !== undefined) {
      const changed = (patch.due_at?.getTime() ?? null) !== (dueAt?.getTime() ?? null);
      if (changed && cur.due_at && !(patch.reason || '').trim()) throw new HqError(400, 'Moving a due date needs a reason.');
      dueAt = patch.due_at;
    }
    const doneAt = status === 'done' ? (cur.done_at ? new Date(cur.done_at) : new Date()) : null;
    // A new due date or leaving `blocked` re-arms escalation.
    const rearm = patch.due_at !== undefined || (cur.status === 'blocked' && status !== 'blocked');

    const upd = await c.query(
      `UPDATE fellow_task SET status=$2, blocked_reason=$3, blocked_since=$4, due_at=$5, done_at=$6,
              escalated_at = CASE WHEN $7::boolean THEN NULL ELSE escalated_at END, updated_at=NOW()
        WHERE task_id=$1 RETURNING *`,
      [taskId, status, blockedReason, blockedSince, dueAt, doneAt, rearm]
    );
    const row = toTask(upd.rows[0]);
    await writeHqAudit(
      {
        actor_id: actor.userId,
        actor_email: actor.email,
        action: 'task.update',
        object_type: 'task',
        object_id: taskId,
        college_id: row.college_id,
        before: { status: cur.status, due_at: cur.due_at, blocked_reason: cur.blocked_reason },
        after: { status: row.status, due_at: row.due_at, blocked_reason: row.blocked_reason },
        reason: patch.reason ?? null,
      },
      c
    );
    return row;
  });
}

// ---------------------------------------------------------------------------
// Alerts
// ---------------------------------------------------------------------------

export async function listAlerts(userId: string, limit = 50) {
  const res = await getPool().query(
    `SELECT * FROM fellow_alert WHERE user_id = $1 ORDER BY (read_at IS NULL) DESC, created_at DESC LIMIT $2`,
    [userId, limit]
  );
  return (res.rows || []).map((r: any) => ({
    alert_id: r.alert_id,
    kind: r.kind,
    title: r.title,
    body: r.body || '',
    object_type: r.object_type ?? null,
    object_id: r.object_id ?? null,
    severity: r.severity,
    read_at: iso(r.read_at),
    created_at: iso(r.created_at)!,
  }));
}

export async function markAlertsRead(userId: string, ids: string[] | 'all'): Promise<number> {
  const res =
    ids === 'all'
      ? await getPool().query(`UPDATE fellow_alert SET read_at = NOW() WHERE user_id = $1 AND read_at IS NULL`, [userId])
      : await getPool().query(`UPDATE fellow_alert SET read_at = NOW() WHERE user_id = $1 AND alert_id = ANY($2::text[]) AND read_at IS NULL`, [userId, ids]);
  return res.rowCount || 0;
}

// ---------------------------------------------------------------------------
// Sweep: escalations and approval expiry (every 15 minutes)
// ---------------------------------------------------------------------------

export async function runHqSweep(now: Date = new Date()): Promise<{ escalated: number; expired: number }> {
  const open = await getPool().query(
    `SELECT task_id, title, owner_id, status, due_at, escalate_to, escalated_at, blocked_since, college_id
       FROM fellow_task WHERE status <> 'done' AND escalate_to IS NOT NULL AND escalated_at IS NULL`
  );
  const due = escalationsDue((open.rows || []).map((r: any) => ({ ...r, due_at: r.due_at, blocked_since: r.blocked_since })), now);
  for (const e of due) {
    const row = (open.rows || []).find((r: any) => r.task_id === e.task_id);
    await tx(async (c) => {
      const upd = await c.query(`UPDATE fellow_task SET escalated_at = NOW() WHERE task_id = $1 AND escalated_at IS NULL`, [e.task_id]);
      if (!upd.rowCount) return; // another instance got there first
      await c.query(
        `INSERT INTO fellow_alert (user_id, kind, title, body, object_type, object_id, college_id, severity)
         VALUES ($1, 'task_escalated', $2, $3, 'task', $4, $5, 'warning')`,
        [e.to, `${e.reason === 'blocked' ? 'Blocked' : 'Overdue'}: ${e.title}`.slice(0, 300), e.reason === 'blocked' ? 'Blocked for 2 days or more.' : 'More than a day past its due date.', e.task_id, row?.college_id ?? null]
      );
      await writeHqAudit({ actor_id: 'system', actor_email: 'system', action: 'task.escalate', object_type: 'task', object_id: e.task_id, college_id: row?.college_id ?? null, after: { to: e.to, reason: e.reason } }, c);
    });
  }
  const exp = await getPool().query(`UPDATE fellow_approval SET state = 'expired', decided_at = NOW() WHERE state = 'pending' AND expires_at <= $1`, [now]);
  // A blueprint waiting on an approval that expired goes back to draft.
  await getPool().query(
    `UPDATE fellow_blueprint SET status = 'draft', approval_id = NULL, updated_at = NOW()
      WHERE status = 'pending' AND approval_id IN (SELECT approval_id FROM fellow_approval WHERE state = 'expired')`
  );
  return { escalated: due.length, expired: exp.rowCount || 0 };
}

let sweepTimer: NodeJS.Timeout | null = null;

export function startHqSweep(intervalMs = 15 * 60_000): void {
  if (sweepTimer) return;
  const run = () =>
    runHqSweep().then(
      (r) => {
        if (r.escalated || r.expired) console.log(`⏫ [HQ] sweep: ${r.escalated} escalated, ${r.expired} approvals expired`);
      },
      (e) => console.log('💡 [HQ] sweep failed: ' + (e?.message || e))
    );
  sweepTimer = setInterval(run, intervalMs);
  sweepTimer.unref?.();
  setTimeout(run, 30_000).unref?.();
}

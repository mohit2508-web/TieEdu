import type { Db } from '../db/db';
import { escalationsDue, ESCALATION_ROLE, type TaskLike } from '../auth/rules';
import { appendAudit, verifyAuditChain } from '../audit/ledger';
import { audit, bad, notFound, requirePerm, str, type StaffCtx } from './context';

/**
 * Ops home, tasks, audit log reading and the background sweep
 * (TIEEDU_EXAM_PORTAL_PLAN.md §5, §6).
 */

export async function summary(db: Db, ctx: StaffCtx) {
  const n = async (sql: string, params: unknown[] = []) => Number((await db.query<{ n: string }>(sql, params)).rows[0]?.n ?? 0);
  const orgsByStatus = (await db.query<{ status: string; n: string }>(`SELECT status, COUNT(*)::INT AS n FROM ex_org GROUP BY status`)).rows;
  const superAdmins = await n(`SELECT COUNT(*)::INT AS n FROM ex_staff_role sr JOIN ex_staff s ON s.staff_id = sr.staff_id WHERE sr.role = 'super_admin' AND sr.status = 'active' AND s.status = 'active'`);
  return {
    me: { staffId: ctx.staffId, email: ctx.email, roles: ctx.roles },
    orgs: Object.fromEntries(orgsByStatus.map((r) => [r.status, Number(r.n)])),
    staff: await n(`SELECT COUNT(*)::INT AS n FROM ex_staff WHERE status <> 'disabled'`),
    candidates: await n(`SELECT COUNT(*)::INT AS n FROM ex_candidate`),
    pendingRoles: await n(`SELECT COUNT(*)::INT AS n FROM ex_staff_role WHERE status = 'pending'`),
    pendingAccess: await n(`SELECT COUNT(*)::INT AS n FROM ex_access_grant WHERE status = 'pending'`),
    openTasks: await n(`SELECT COUNT(*)::INT AS n FROM ex_task WHERE status = 'open'`),
    overdueTasks: await n(`SELECT COUNT(*)::INT AS n FROM ex_task WHERE status = 'open' AND due_at < $1`, [ctx.now]),
    auditEntries: await n(`SELECT seq AS n FROM ex_audit_head WHERE id = 1`),
    itemsInReview: await n(`SELECT COUNT(*)::INT AS n FROM ex_item i JOIN ex_item_version v ON v.item_id = i.item_id AND v.version = i.current_version WHERE i.status = 'in_review' AND COALESCE(v.created_by, '') <> $1`, [ctx.staffId]),
    pendingPublish: await n(`SELECT COUNT(*)::INT AS n FROM ex_assessment WHERE status = 'pending_publish'`),
    warnings: superAdmins < 2 ? ['Only one super admin is active. Add a second one so every two-person rule has a real second person.'] : [],
  };
}

export async function listTasks(db: Db, ctx: StaffCtx, f: { status?: unknown; mine?: unknown }) {
  requirePerm(ctx, 'ex.task.view');
  const status = f.status === 'done' || f.status === 'cancelled' ? f.status : 'open';
  const rows = (await db.query(`SELECT * FROM ex_task WHERE status = $1 ORDER BY due_at ASC LIMIT 500`, [status])).rows as (TaskLike & { assignee_role: string })[];
  const withOwner = rows.map((t) => ({
    ...t,
    owner_role: t.escalation_level > 0 ? ESCALATION_ROLE[Math.min(2, t.escalation_level)] : t.assignee_role,
    overdue: t.status === 'open' && new Date(t.due_at).getTime() < ctx.now.getTime(),
  }));
  if (f.mine === '1' || f.mine === true) return withOwner.filter((t) => ctx.roles.includes(t.owner_role as never) || ctx.roles.includes('super_admin'));
  return withOwner;
}

/** Manual close, for tasks no screen closes on its own. Decisions close their own tasks. */
export async function closeTask(db: Db, ctx: StaffCtx, taskId: string, input: { note?: unknown }) {
  requirePerm(ctx, 'ex.task.manage');
  const note = str(input.note, 500);
  if (note.length < 3) throw bad('Write a short note on what was done.');
  return db.tx(async (q) => {
    const t = (await q.query<{ status: string; kind: string }>('SELECT status, kind FROM ex_task WHERE task_id = $1 FOR UPDATE', [taskId])).rows[0];
    if (!t) throw notFound('Task not found.');
    if (t.status !== 'open') throw bad('This task is already closed.');
    if (['verify_org', 'approve_access', 'approve_role', 'publish_assessment', 'approve_drive'].includes(t.kind)) throw bad('This task closes itself when the decision is made on its screen.');
    await q.query(`UPDATE ex_task SET status = 'done', closed_at = $1, closed_by = $2 WHERE task_id = $3`, [ctx.now, ctx.staffId, taskId]);
    await audit(q, ctx, { action: 'task.closed', target_type: 'task', target_id: taskId, detail: { note } });
    return { ok: true };
  });
}

export async function listAudit(db: Db, ctx: StaffCtx, f: { before?: unknown; limit?: unknown; targetType?: unknown; targetId?: unknown; actorId?: unknown; action?: unknown }) {
  requirePerm(ctx, 'ex.audit.view');
  const limit = Math.min(200, Math.max(1, Number(f.limit) || 50));
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };
  if (Number(f.before) > 0) add('a.seq < ?', Number(f.before));
  if (typeof f.targetType === 'string' && f.targetType) add('a.target_type = ?', f.targetType);
  if (typeof f.targetId === 'string' && f.targetId) add('a.target_id = ?', f.targetId);
  if (typeof f.actorId === 'string' && f.actorId) add('a.actor_id = ?', f.actorId);
  if (typeof f.action === 'string' && f.action) add('a.action LIKE ?', `${f.action}%`);
  params.push(limit);
  const rows = (
    await db.query(
      `SELECT a.*, s.name AS actor_name FROM ex_audit a LEFT JOIN ex_staff s ON a.actor_type = 'staff' AND s.staff_id = a.actor_id
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY a.seq DESC LIMIT $${params.length}`,
      params
    )
  ).rows;
  return { rows, next: rows.length === limit ? Number((rows[rows.length - 1] as { seq: string }).seq) : null };
}

export async function verifyAudit(db: Db, ctx: StaffCtx) {
  requirePerm(ctx, 'ex.audit.view');
  return verifyAuditChain(db);
}

/**
 * Runs every few minutes: expires access grants, escalates late tasks, and
 * trims old sign-in attempts and dead sessions. Each change is audited as
 * the system.
 */
export async function sweep(db: Db, now = new Date()) {
  const result = { expiredGrants: 0, escalated: 0 };
  await db.tx(async (q) => {
    const expired = (await q.query<{ grant_id: string; staff_id: string; org_id: string; scope: string }>(
      `UPDATE ex_access_grant SET status = 'expired' WHERE status = 'active' AND expires_at <= $1 RETURNING grant_id, staff_id, org_id, scope`,
      [now]
    )).rows;
    for (const g of expired) {
      await appendAudit(q, { actor_type: 'system', actor_id: 'sweep', action: 'access.expired', target_type: 'access_grant', target_id: g.grant_id, detail: { staff_id: g.staff_id, org_id: g.org_id, scope: g.scope } }, now);
    }
    result.expiredGrants = expired.length;

    const open = (await q.query<{ task_id: string; status: string; due_at: Date; escalation_level: number }>(`SELECT task_id, status, due_at, escalation_level FROM ex_task WHERE status = 'open' AND due_at <= $1`, [now])).rows;
    const due = escalationsDue(open.map((t) => ({ ...t, due_at: new Date(t.due_at), escalation_level: Number(t.escalation_level) })), now);
    for (const d of due) {
      await q.query('UPDATE ex_task SET escalation_level = $1 WHERE task_id = $2', [d.to_level, d.task_id]);
      await appendAudit(q, { actor_type: 'system', actor_id: 'sweep', action: 'task.escalated', target_type: 'task', target_id: d.task_id, detail: { to_level: d.to_level, to_role: ESCALATION_ROLE[d.to_level] } }, now);
    }
    result.escalated = due.length;
  });
  await db.query(`DELETE FROM ex_login_attempt WHERE at < $1`, [new Date(now.getTime() - 30 * 24 * 3600_000)]);
  await db.query(`DELETE FROM ex_session WHERE expires_at < $1`, [new Date(now.getTime() - 7 * 24 * 3600_000)]);
  return result;
}

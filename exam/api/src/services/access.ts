import type { Db, Queryable } from '../db/db';
import { ACCESS_SCOPES, can, type AccessScope } from '../auth/permissions';
import { checkerProblem, grantDays } from '../auth/rules';
import { newId } from '../lib/crypto';
import { HOUR, audit, bad, closeTasksFor, forbidden, notFound, openTask, requirePerm, str, type StaffCtx } from './context';
import { activeRoles } from './staff';

/**
 * Access register (TIEEDU_EXAM_PORTAL_PLAN.md §5): which TiEEdu staff member may
 * see or work on which organisation's data, why, who asked, who approved, and
 * until when. Every grant expires (default 30 days, at most 90) and needs a
 * second person. From E3 the org's own owner must also accept; until then the
 * Ops Manager is the checker.
 */

export interface GrantRow {
  grant_id: string;
  staff_id: string;
  org_id: string;
  scope: AccessScope;
  reason: string;
  days: number;
  status: 'pending' | 'active' | 'rejected' | 'revoked' | 'expired';
  requested_by: string;
  decided_by: string | null;
  decided_at: Date | null;
  starts_at: Date | null;
  expires_at: Date | null;
  revoked_by: string | null;
  revoked_at: Date | null;
  created_at: Date;
}

/**
 * Full register for those with ex.access.view. Someone who may only REQUEST
 * access sees just the requests they made or that are about them.
 */
export async function listGrants(db: Db, ctx: StaffCtx, f: { status?: unknown; orgId?: unknown; staffId?: unknown }) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (!can(ctx.perms, 'ex.access.view')) {
    requirePerm(ctx, 'ex.access.request');
    params.push(ctx.staffId);
    where.push(`(g.staff_id = $1 OR g.requested_by = $1)`);
  }
  if (typeof f.status === 'string' && f.status) { params.push(f.status); where.push(`g.status = $${params.length}`); }
  if (typeof f.orgId === 'string' && f.orgId) { params.push(f.orgId); where.push(`g.org_id = $${params.length}`); }
  if (typeof f.staffId === 'string' && f.staffId) { params.push(f.staffId); where.push(`g.staff_id = $${params.length}`); }
  return (
    await db.query(
      `SELECT g.*, s.name AS staff_name, s.email AS staff_email, o.name AS org_name, r.name AS requested_by_name, d.name AS decided_by_name
       FROM ex_access_grant g
       JOIN ex_staff s ON s.staff_id = g.staff_id
       JOIN ex_org o ON o.org_id = g.org_id
       LEFT JOIN ex_staff r ON r.staff_id = g.requested_by
       LEFT JOIN ex_staff d ON d.staff_id = g.decided_by
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY g.created_at DESC LIMIT 500`,
      params
    )
  ).rows;
}

export async function requestGrant(db: Db, ctx: StaffCtx, input: { staffId?: unknown; orgId?: unknown; scope?: unknown; reason?: unknown; days?: unknown }) {
  requirePerm(ctx, 'ex.access.request');
  const staffId = str(input.staffId) || ctx.staffId;
  const orgId = str(input.orgId);
  const reason = str(input.reason, 1000);
  if (!ACCESS_SCOPES.includes(input.scope as AccessScope)) throw bad('Pick what access is needed.');
  if (reason.length < 10) throw bad('Write why this access is needed (at least 10 characters).');
  const days = grantDays(input.days);
  return db.tx(async (q) => {
    const s = (await q.query<{ status: string }>('SELECT status FROM ex_staff WHERE staff_id = $1', [staffId])).rows[0];
    if (!s || s.status === 'disabled') throw notFound('Staff member not found.');
    const o = (await q.query<{ name: string; status: string }>('SELECT name, status FROM ex_org WHERE org_id = $1', [orgId])).rows[0];
    if (!o) throw notFound('Organisation not found.');
    if (o.status === 'suspended') throw bad('This organisation is suspended.');
    const grantId = newId();
    await q.query(
      `INSERT INTO ex_access_grant (grant_id, staff_id, org_id, scope, reason, days, status, requested_by, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,'pending',$7,$8)`,
      [grantId, staffId, orgId, input.scope, reason, days, ctx.staffId, ctx.now]
    );
    await openTask(q, { kind: 'approve_access', title: `Approve ${String(input.scope).replace('_', ' ')} access to ${o.name}`, ref_type: 'access_grant', ref_id: grantId, assignee_role: 'ops_manager', dueInMs: 48 * HOUR }, ctx.now);
    await audit(q, ctx, { action: 'access.requested', target_type: 'access_grant', target_id: grantId, detail: { staff_id: staffId, org_id: orgId, scope: input.scope, days, reason } });
    return { grantId };
  });
}

async function loadGrant(q: Queryable, grantId: string): Promise<GrantRow> {
  const g = (await q.query<GrantRow>('SELECT * FROM ex_access_grant WHERE grant_id = $1 FOR UPDATE', [grantId])).rows[0];
  if (!g) throw notFound('Access request not found.');
  return g;
}

export async function decideGrant(db: Db, ctx: StaffCtx, grantId: string, approve: boolean, input: { note?: unknown }) {
  requirePerm(ctx, 'ex.access.approve');
  return db.tx(async (q) => {
    const g = await loadGrant(q, grantId);
    if (g.status !== 'pending') throw bad('This request has already been decided.');
    const problem = checkerProblem(g.requested_by, ctx.staffId, [g.staff_id]);
    if (problem) throw forbidden(problem);
    if (approve) {
      const expires = new Date(ctx.now.getTime() + g.days * 24 * HOUR);
      await q.query(`UPDATE ex_access_grant SET status = 'active', decided_by = $1, decided_at = $2, starts_at = $2, expires_at = $3 WHERE grant_id = $4`, [ctx.staffId, ctx.now, expires, grantId]);
    } else {
      await q.query(`UPDATE ex_access_grant SET status = 'rejected', decided_by = $1, decided_at = $2 WHERE grant_id = $3`, [ctx.staffId, ctx.now, grantId]);
    }
    await closeTasksFor(q, 'access_grant', grantId, 'approve_access', ctx.staffId, ctx.now);
    await audit(q, ctx, { action: approve ? 'access.approved' : 'access.rejected', target_type: 'access_grant', target_id: grantId, detail: { staff_id: g.staff_id, org_id: g.org_id, scope: g.scope, maker: g.requested_by, note: str(input.note, 500) || undefined } });
    return { status: approve ? 'active' : 'rejected' };
  });
}

/** Approvers can revoke any grant; anyone can give up their own. */
export async function revokeGrant(db: Db, ctx: StaffCtx, grantId: string, input: { reason?: unknown }) {
  return db.tx(async (q) => {
    const g = await loadGrant(q, grantId);
    const own = g.staff_id === ctx.staffId;
    if (!own) requirePerm(ctx, 'ex.access.approve');
    if (g.status !== 'active' && g.status !== 'pending') throw bad('This access is not active.');
    await q.query(`UPDATE ex_access_grant SET status = 'revoked', revoked_by = $1, revoked_at = $2 WHERE grant_id = $3`, [ctx.staffId, ctx.now, grantId]);
    await closeTasksFor(q, 'access_grant', grantId, 'approve_access', ctx.staffId, ctx.now);
    await audit(q, ctx, { action: 'access.revoked', target_type: 'access_grant', target_id: grantId, detail: { staff_id: g.staff_id, org_id: g.org_id, scope: g.scope, reason: str(input.reason, 500) || undefined } });
    return { status: 'revoked' };
  });
}

/**
 * Whether a staff member may use `scope` on an org right now. Later phases call
 * this before showing an org's private data. Super admins and the Ops Manager
 * still need a grant for `question_bank` (question confidentiality, §7.3).
 */
export async function hasOrgAccess(q: Queryable, staffId: string, orgId: string, scope: AccessScope, now: Date): Promise<boolean> {
  if (scope !== 'question_bank') {
    const roles = await activeRoles(q, staffId);
    if (roles.includes('super_admin') || roles.includes('ops_manager')) return true;
  }
  const r = await q.query(
    `SELECT 1 FROM ex_access_grant WHERE staff_id = $1 AND org_id = $2 AND scope = $3 AND status = 'active' AND expires_at > $4 LIMIT 1`,
    [staffId, orgId, scope, now]
  );
  return r.rows.length > 0;
}

const TIEEDU = 'org-tieedu';

/**
 * The one check for "may this console user act on this organisation's records".
 * - An organisation member (ctx.orgScope): only their own organisation.
 * - TiEEdu staff: TiEEdu's own records, and other organisations with an
 *   active grant in the access register.
 */
export async function staffSeesOrg(q: Queryable, ctx: StaffCtx, orgId: string, scope: AccessScope = 'org_manage'): Promise<boolean> {
  if (ctx.orgScope) return orgId === ctx.orgScope;
  if (orgId === TIEEDU) return true;
  return hasOrgAccess(q, ctx.staffId, orgId, scope, ctx.now);
}

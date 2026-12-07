import type { Queryable } from '../db/db';
import { can, type ExPermission, type StaffRole } from '../auth/permissions';
import { appendAudit, type AuditInput } from '../audit/ledger';
import { newId } from '../lib/crypto';

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export const bad = (m: string) => new HttpError(400, m);
export const forbidden = (m = 'You do not have permission for this.') => new HttpError(403, m);
export const notFound = (m = 'Not found.') => new HttpError(404, m);
export const conflict = (m: string) => new HttpError(409, m);

/** Who is acting, from where. Every service call that changes anything gets one. */
export interface StaffCtx {
  staffId: string;
  email: string;
  roles: StaffRole[];
  perms: Set<string>;
  ip: string | null;
  now: Date;
  /**
   * E8a: set when an ORGANISATION member uses the shared console (question bank,
   * assessments, exams). They see only this organisation: never TiEEdu's own
   * content, never another organisation's.
   */
  orgScope?: string;
  actorType?: 'staff' | 'org_member';
}

export function requirePerm(ctx: StaffCtx, p: ExPermission): void {
  if (!can(ctx.perms, p)) throw forbidden(`Your role does not include ${p}.`);
}

export const audit = (q: Queryable, ctx: StaffCtx, e: Omit<AuditInput, 'actor_type' | 'actor_id' | 'ip'>) =>
  appendAudit(q, { ...e, actor_type: ctx.actorType ?? 'staff', actor_id: ctx.staffId, ip: ctx.ip }, ctx.now);

export const HOUR = 3600_000;

/** Opens a task (§6.3). Must run inside the caller's transaction. */
export async function openTask(
  q: Queryable,
  t: { kind: string; title: string; ref_type: string; ref_id: string; assignee_role: string; dueInMs: number },
  now: Date
): Promise<string> {
  const id = newId();
  await q.query(
    `INSERT INTO ex_task (task_id, kind, title, ref_type, ref_id, assignee_role, due_at, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [id, t.kind, t.title, t.ref_type, t.ref_id, t.assignee_role, new Date(now.getTime() + t.dueInMs), now]
  );
  return id;
}

/** Closes the open tasks about one record (the decision was made). */
export async function closeTasksFor(q: Queryable, ref_type: string, ref_id: string, kind: string, by: string, now: Date) {
  await q.query(
    `UPDATE ex_task SET status = 'done', closed_at = $1, closed_by = $2
     WHERE ref_type = $3 AND ref_id = $4 AND kind = $5 AND status = 'open'`,
    [now, by, ref_type, ref_id, kind]
  );
}

/** Staff ids → names for screens ("system" and unknown ids are shown as they are). */
export async function staffNames(q: Queryable, ids: (string | null | undefined)[]): Promise<(id: string | null | undefined) => string | null> {
  const want = [...new Set(ids.filter((x): x is string => !!x))];
  const rows = want.length ? (await q.query<{ staff_id: string; name: string }>('SELECT person_id AS staff_id, name FROM ex_person WHERE person_id = ANY($1)', [want])).rows : [];
  const m = new Map(rows.map((r) => [r.staff_id, r.name]));
  return (id) => (id ? m.get(id) ?? id : null);
}

export const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

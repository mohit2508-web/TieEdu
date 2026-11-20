/**
 * Fellowship HQ — pure workflow rules (FELLOWSHIP_PORTAL_PLAN.md §1, §7.1, §8).
 *
 * Two-person approvals and task escalation, kept free of I/O so the rules
 * that stop mistakes are unit-tested on every `npm test`, and the database
 * layer (`store.ts`) only moves rows.
 */

import { hqCan } from './permissions';

// ---------------------------------------------------------------------------
// Two-person approvals
// ---------------------------------------------------------------------------

/**
 * Every kind of action that needs a maker and a different checker. Later
 * phases add their kinds here (results release, cut-offs, certificate batch,
 * bulk send, discount, refund...) together with the permission that checks.
 */
export const APPROVAL_KINDS = {
  claims_override: {
    label: 'Send text the claims checker warned about',
    checkerPermission: 'hq.claims.approve',
  },
  blueprint_publish: {
    label: 'Publish an entry-test blueprint',
    checkerPermission: 'hq.assessment.approve',
  },
  results_release: {
    label: 'Release entry-test results and tracks',
    checkerPermission: 'hq.assessment.approve',
  },
  certificate_batch: {
    label: 'Sign a batch of Fellowship certificates',
    checkerPermission: 'hq.certs.sign',
  },
  certificate_revoke: {
    label: 'Revoke a Fellowship certificate',
    checkerPermission: 'hq.certs.sign',
  },
  proposal_discount: {
    label: 'Approve a discounted proposal',
    checkerPermission: 'hq.sales.approve',
  },
  price_floor: {
    label: 'Approve a quote below the price floor',
    checkerPermission: 'hq.deal.approve',
  },
  mou_clause: {
    label: 'Approve non-standard MoU clauses',
    checkerPermission: 'hq.deal.approve',
  },
  bulk_send: {
    label: 'Send a campaign to more than 200 people',
    checkerPermission: 'hq.campaign.approve',
  },
  credit_note: {
    label: 'Issue a credit note to a college',
    checkerPermission: 'hq.finance.approve',
  },
  refund: {
    label: 'Refund a college payment',
    checkerPermission: 'hq.finance.approve',
  },
} as const;

export type ApprovalKind = keyof typeof APPROVAL_KINDS;
export const isApprovalKind = (v: unknown): v is ApprovalKind =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(APPROVAL_KINDS, v);

export type ApprovalState = 'pending' | 'approved' | 'rejected' | 'withdrawn' | 'expired';

/** A pending approval nobody decides within this many days expires; the maker starts again. */
export const APPROVAL_TTL_DAYS = 14;

export interface ApprovalLike {
  kind: ApprovalKind;
  state: ApprovalState;
  maker_id: string;
  college_id: string | null;
  expires_at: string | Date;
}

export interface ActorLike {
  userId: string;
  permissions: Set<string>;
  /** null = every college. */
  collegeScope: string[] | null;
}

export function inCollegeScope(actor: Pick<ActorLike, 'collegeScope'>, collegeId: string | null): boolean {
  if (actor.collegeScope === null) return true;
  if (collegeId === null) return false; // a national item needs a national checker
  return actor.collegeScope.includes(collegeId);
}

/** Why `actor` may not decide `approval`, or null when they may. */
export function decisionBlocker(approval: ApprovalLike, actor: ActorLike, now: Date = new Date()): string | null {
  if (approval.state !== 'pending') return `This approval is already ${approval.state}.`;
  if (new Date(approval.expires_at).getTime() <= now.getTime()) return 'This approval has expired. The maker must request it again.';
  if (approval.maker_id === actor.userId) return 'You made this request, so a different person must approve it.';
  const kind = APPROVAL_KINDS[approval.kind];
  if (!kind) return 'Unknown approval kind.';
  if (!hqCan(actor.permissions, kind.checkerPermission)) return 'Your role cannot approve this kind of request.';
  if (!inCollegeScope(actor, approval.college_id)) return 'This request belongs to a college outside your scope.';
  return null;
}

/** True when the actor could decide approvals of this kind (for "waiting for me" lists). */
export function canCheckKind(kind: ApprovalKind, actor: ActorLike): boolean {
  return hqCan(actor.permissions, APPROVAL_KINDS[kind].checkerPermission);
}

// ---------------------------------------------------------------------------
// Tasks and escalation
// ---------------------------------------------------------------------------

export const TASK_STATUSES = ['not_started', 'in_progress', 'blocked', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const isTaskStatus = (v: unknown): v is TaskStatus =>
  typeof v === 'string' && (TASK_STATUSES as readonly string[]).includes(v);

/** An overdue task escalates after this grace; a blocked one after BLOCKED_DAYS. */
export const OVERDUE_GRACE_HOURS = 24;
export const BLOCKED_DAYS = 2;

export interface TaskLike {
  task_id: string;
  title: string;
  owner_id: string;
  status: TaskStatus;
  due_at: string | Date | null;
  escalate_to: string | null;
  escalated_at: string | Date | null;
  /** When the task last entered `blocked` (updated_at at that moment). */
  blocked_since: string | Date | null;
}

export interface Escalation {
  task_id: string;
  to: string;
  reason: 'overdue' | 'blocked';
  title: string;
}

const HOUR = 3_600_000;

/**
 * Tasks to escalate now. A task escalates once (escalated_at is then set); the
 * owner's own overdue alert is separate and comes from the daily digest.
 */
export function escalationsDue(tasks: TaskLike[], now: Date = new Date()): Escalation[] {
  const out: Escalation[] = [];
  for (const t of tasks) {
    if (t.status === 'done' || !t.escalate_to || t.escalated_at) continue;
    if (t.escalate_to === t.owner_id) continue;
    if (t.status === 'blocked' && t.blocked_since) {
      if (now.getTime() - new Date(t.blocked_since).getTime() >= BLOCKED_DAYS * 24 * HOUR) {
        out.push({ task_id: t.task_id, to: t.escalate_to, reason: 'blocked', title: t.title });
        continue;
      }
    }
    if (t.due_at && now.getTime() - new Date(t.due_at).getTime() >= OVERDUE_GRACE_HOURS * HOUR) {
      out.push({ task_id: t.task_id, to: t.escalate_to, reason: 'overdue', title: t.title });
    }
  }
  return out;
}

export function isOverdue(t: Pick<TaskLike, 'status' | 'due_at'>, now: Date = new Date()): boolean {
  return t.status !== 'done' && !!t.due_at && new Date(t.due_at).getTime() < now.getTime();
}

// ---------------------------------------------------------------------------
// Daily digest (one email per person per day; §4.1, §8)
// ---------------------------------------------------------------------------

export interface DigestInput {
  name: string;
  tasks: Array<Pick<TaskLike, 'task_id' | 'title' | 'status' | 'due_at'>>;
  alerts: Array<{ title: string; severity: 'info' | 'warning' | 'critical'; read_at: string | Date | null }>;
  approvalsWaiting: Array<{ summary: string; kind: ApprovalKind }>;
}

export interface Digest {
  empty: boolean;
  subject: string;
  overdue: string[];
  dueToday: string[];
  blocked: string[];
  approvals: string[];
  alerts: string[];
}

const IST_OFFSET_MS = 330 * 60_000;
const istDay = (d: Date) => new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

export function buildDigest(input: DigestInput, now: Date = new Date()): Digest {
  const today = istDay(now);
  const open = input.tasks.filter((t) => t.status !== 'done');
  const overdue = open.filter((t) => isOverdue(t, now)).map((t) => t.title);
  const dueToday = open
    .filter((t) => t.due_at && !isOverdue(t, now) && istDay(new Date(t.due_at)) === today)
    .map((t) => t.title);
  const blocked = open.filter((t) => t.status === 'blocked').map((t) => t.title);
  const approvals = input.approvalsWaiting.map((a) => a.summary);
  const alerts = input.alerts.filter((a) => !a.read_at).map((a) => a.title);
  const empty = !overdue.length && !dueToday.length && !blocked.length && !approvals.length && !alerts.length;
  const parts: string[] = [];
  if (overdue.length) parts.push(`${overdue.length} overdue`);
  if (dueToday.length) parts.push(`${dueToday.length} due today`);
  if (approvals.length) parts.push(`${approvals.length} waiting for your approval`);
  const subject = empty ? 'Fellowship HQ: nothing needs you today' : `Fellowship HQ: ${parts.join(', ') || `${alerts.length + blocked.length} to look at`}`;
  return { empty, subject, overdue, dueToday, blocked, approvals, alerts };
}

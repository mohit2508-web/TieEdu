import { Router, Request, Response } from 'express';
import { getPool } from '../db/client';
import { requireHq, requireHqAuth, isPgConnectionFailure, HQ_UNAVAILABLE } from '../middleware/hqAuth';
import { findUserByEmail, findUserById, invalidateHqCache, rowToGrant, writeHqAudit } from '../fellowship/access';
import {
  assignableHqRoles,
  HQ_ROLE_LABELS,
  HQ_ROLES,
  HQ_WILDCARD,
  hqCan,
  isHqRole,
  isHqTrack,
} from '../fellowship/permissions';
import { checkClaims, CLAIM_RULES } from '../fellowship/claims';
import { buildDigest, isTaskStatus, ApprovalState } from '../fellowship/rules';
import {
  HqError,
  createApproval,
  createTask,
  decideApproval,
  listAlerts,
  listApprovals,
  listTasks,
  markAlertsRead,
  updateTask,
  withdrawApproval,
} from '../fellowship/store';
import { hqProgrammeRouter } from './hqProgrammes.routes';
import { hqItemsRouter } from './hqItems.routes';
import { hqDemandRouter } from './hqDemand.routes';
import { hqSalesRouter } from './hqSales.routes';
import { hqOpsRouter } from './hqOps.routes';
import { toCsv } from '../fellowship/reportStore';

/**
 * Fellowship HQ API — phase 0 (FELLOWSHIP_PORTAL_PLAN.md §3, §11).
 *
 * /api/hq/me          boot: grants, roles, permissions, scope
 * /api/hq/home        my open tasks, alerts, approvals waiting for me
 * /api/hq/people      grants (who may open HQ, as what)
 * /api/hq/approvals   two-person approvals
 * /api/hq/tasks       owned, dated work with escalation
 * /api/hq/alerts      my alerts
 * /api/hq/audit       every HQ write
 * /api/hq/claims      the claims checker and its override request
 * /api/hq/digest      preview of my daily digest
 */

export const hqRouter = Router();
hqRouter.use(requireHqAuth);
hqRouter.use('/programmes', hqProgrammeRouter);
hqRouter.use('/assessment', hqItemsRouter);
hqRouter.use('/employers', hqDemandRouter);
hqRouter.use('/sales', hqSalesRouter);
hqRouter.use('/', hqOpsRouter);

const fail = (res: Response, err: any) => {
  if (err instanceof HqError) return res.status(err.status).json({ error: err.message });
  if (isPgConnectionFailure(err)) return res.status(503).json(HQ_UNAVAILABLE);
  console.error('❌ [HQ]', err?.stack || err?.message || err);
  return res.status(500).json({ error: 'Something went wrong in Fellowship HQ. Nothing was changed.' });
};

const str = (v: unknown, max = 2000): string => String(v ?? '').trim().slice(0, max);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const parseDate = (v: unknown): Date | null | 'invalid' => {
  if (v === null || v === undefined || v === '') return null;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? 'invalid' : d;
};

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

hqRouter.get('/me', (req: Request, res: Response) => {
  const hq = req.hq!;
  const u = req.user!;
  res.json({
    user: { id: u.id, name: (u as any).name || '', email: u.email },
    roles: hq.roles.map((r) => ({ role: r, label: HQ_ROLE_LABELS[r] })),
    grants: hq.grants.map((g) => ({
      access_id: g.access_id,
      role: g.role,
      role_label: HQ_ROLE_LABELS[g.role],
      college_ids: g.college_ids,
      track: g.track,
      expires_at: g.expires_at,
    })),
    permissions: [...hq.permissions],
    college_scope: hq.collegeScope,
    tracks: hq.tracks,
  });
});

hqRouter.get('/home', requireHq('hq.home.read'), async (req: Request, res: Response) => {
  try {
    const hq = req.hq!;
    const [tasks, alerts, approvals] = await Promise.all([listTasks(hq, 'mine'), listAlerts(hq.userId, 20), listApprovals(hq, 'pending')]);
    const open = tasks.filter((t) => t.status !== 'done');
    const now = Date.now();
    res.json({
      tasks: open,
      counts: {
        open: open.length,
        overdue: open.filter((t) => t.due_at && new Date(t.due_at).getTime() < now).length,
        blocked: open.filter((t) => t.status === 'blocked').length,
        unread_alerts: alerts.filter((a) => !a.read_at).length,
        approvals_waiting: approvals.waiting.length,
        my_pending_requests: approvals.mine.length,
      },
      alerts,
      approvals_waiting: approvals.waiting,
    });
  } catch (err) {
    fail(res, err);
  }
});

// ---------------------------------------------------------------------------
// People (grants)
// ---------------------------------------------------------------------------

async function collegeExists(ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const r = await getPool().query(`SELECT college_id FROM placement_college WHERE college_id = ANY($1::text[])`, [ids]);
  const found = new Set((r.rows || []).map((x: any) => x.college_id));
  return ids.filter((id) => !found.has(id));
}

hqRouter.get('/people', requireHq('hq.people.read'), async (req: Request, res: Response) => {
  try {
    const r = await getPool().query(`SELECT * FROM fellow_access ORDER BY status ASC, hq_role ASC, email ASC`);
    let colleges: Array<{ college_id: string; name: string }> = [];
    try {
      const c = await getPool().query(`SELECT college_id, name FROM placement_college WHERE status = 'active' ORDER BY name`);
      colleges = c.rows || [];
    } catch {
      colleges = [];
    }
    res.json({
      grants: (r.rows || []).map((row: any) => ({ ...rowToGrant(row), role_label: HQ_ROLE_LABELS[row.hq_role as keyof typeof HQ_ROLE_LABELS] || row.hq_role })),
      roles: HQ_ROLES.map((role) => ({ role, label: HQ_ROLE_LABELS[role] })),
      assignable: assignableHqRoles(req.hq!.roles),
      colleges,
    });
  } catch (err) {
    fail(res, err);
  }
});

hqRouter.post('/people', requireHq('hq.people.write'), async (req: Request, res: Response) => {
  try {
    const hq = req.hq!;
    const email = str(req.body?.email, 200).toLowerCase();
    const role = req.body?.role;
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (!isHqRole(role)) return res.status(400).json({ error: 'Choose a role.' });
    if (!assignableHqRoles(hq.roles).includes(role)) return res.status(403).json({ error: `Your role cannot grant ${HQ_ROLE_LABELS[role]}.` });

    const user = findUserByEmail(email);
    if (!user) return res.status(404).json({ error: 'No TiEEdu account uses this email. Ask the person to sign up first, then grant access.' });
    if (user.id === hq.userId) return res.status(403).json({ error: 'You cannot change your own access. Ask another HQ owner or the programme head.' });

    let collegeIds: string[] | null = null;
    if (Array.isArray(req.body?.college_ids)) {
      collegeIds = [...new Set(req.body.college_ids.map((x: unknown) => str(x, 64)).filter(Boolean))] as string[];
      if (!collegeIds.length) return res.status(400).json({ error: 'Choose at least one college, or "All colleges".' });
      const missing = await collegeExists(collegeIds);
      if (missing.length) return res.status(400).json({ error: `Unknown college id: ${missing.join(', ')}` });
    }
    if (role === 'college_advisor' && collegeIds === null) return res.status(400).json({ error: 'A College Advisor must be scoped to specific colleges.' });
    // An actor scoped to some colleges cannot grant outside them.
    if (hq.collegeScope !== null) {
      if (collegeIds === null || collegeIds.some((c) => !hq.collegeScope!.includes(c))) {
        return res.status(403).json({ error: 'You can only grant access to colleges in your own scope.' });
      }
    }
    const track = req.body?.track ? req.body.track : null;
    if (track !== null && !isHqTrack(track)) return res.status(400).json({ error: 'Unknown track.' });
    const expires = parseDate(req.body?.expires_at);
    if (expires === 'invalid') return res.status(400).json({ error: 'Invalid expiry date.' });
    if (expires && expires.getTime() <= Date.now()) return res.status(400).json({ error: 'The expiry date must be in the future.' });

    const existing = await getPool().query(`SELECT * FROM fellow_access WHERE user_id = $1 AND hq_role = $2`, [user.id, role]);
    let row: any;
    if (existing.rows?.length) {
      const upd = await getPool().query(
        `UPDATE fellow_access SET status='active', college_ids=$3, track=$4, expires_at=$5, granted_by=$6, email=$7, name=$8, updated_at=NOW()
          WHERE user_id=$1 AND hq_role=$2 RETURNING *`,
        [user.id, role, collegeIds === null ? null : JSON.stringify(collegeIds), track, expires, hq.userId, user.email, (user as any).name || '']
      );
      row = upd.rows[0];
    } else {
      const ins = await getPool().query(
        `INSERT INTO fellow_access (user_id, email, name, hq_role, college_ids, track, expires_at, granted_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [user.id, user.email, (user as any).name || '', role, collegeIds === null ? null : JSON.stringify(collegeIds), track, expires, hq.userId]
      );
      row = ins.rows[0];
    }
    await writeHqAudit({
      actor_id: hq.userId,
      actor_email: hq.email,
      action: existing.rows?.length ? 'grant.update' : 'grant.create',
      object_type: 'access',
      object_id: row.access_id,
      before: existing.rows?.[0] ? rowToGrant(existing.rows[0]) : undefined,
      after: rowToGrant(row),
    });
    invalidateHqCache(user.id);
    res.status(existing.rows?.length ? 200 : 201).json({ grant: { ...rowToGrant(row), role_label: HQ_ROLE_LABELS[role] } });
  } catch (err) {
    fail(res, err);
  }
});

hqRouter.patch('/people/:accessId', requireHq('hq.people.write'), async (req: Request, res: Response) => {
  try {
    const hq = req.hq!;
    const cur = await getPool().query(`SELECT * FROM fellow_access WHERE access_id = $1`, [req.params.accessId]);
    if (!cur.rows?.length) return res.status(404).json({ error: 'Grant not found' });
    const before = rowToGrant(cur.rows[0]);
    if (before.user_id === hq.userId) return res.status(403).json({ error: 'You cannot change your own access.' });
    if (!assignableHqRoles(hq.roles).includes(before.role)) return res.status(403).json({ error: `Your role cannot change a ${HQ_ROLE_LABELS[before.role]} grant.` });
    if (hq.collegeScope !== null && (before.college_ids === null || before.college_ids.some((c) => !hq.collegeScope!.includes(c)))) {
      return res.status(403).json({ error: 'This grant covers colleges outside your scope.' });
    }
    const status = req.body?.status;
    if (status !== undefined && status !== 'active' && status !== 'disabled') return res.status(400).json({ error: 'Status must be active or disabled.' });
    const reason = str(req.body?.reason, 500);
    if (status === 'disabled' && !reason) return res.status(400).json({ error: 'Say why access is being removed.' });
    const expires = req.body?.expires_at === undefined ? undefined : parseDate(req.body.expires_at);
    if (expires === 'invalid') return res.status(400).json({ error: 'Invalid expiry date.' });

    const upd = await getPool().query(
      `UPDATE fellow_access SET status = COALESCE($2, status), expires_at = CASE WHEN $3::boolean THEN $4::timestamptz ELSE expires_at END, updated_at = NOW()
        WHERE access_id = $1 RETURNING *`,
      [req.params.accessId, status ?? null, expires !== undefined, expires === undefined ? null : expires]
    );
    const after = rowToGrant(upd.rows[0]);
    await writeHqAudit({ actor_id: hq.userId, actor_email: hq.email, action: 'grant.update', object_type: 'access', object_id: after.access_id, before, after, reason: reason || null });
    invalidateHqCache(after.user_id);
    res.json({ grant: { ...after, role_label: HQ_ROLE_LABELS[after.role] } });
  } catch (err) {
    fail(res, err);
  }
});

// ---------------------------------------------------------------------------
// Claims checker
// ---------------------------------------------------------------------------

hqRouter.get('/claims/rules', requireHq('hq.claims.check'), (_req: Request, res: Response) => {
  res.json({ rules: CLAIM_RULES });
});

hqRouter.post('/claims/check', requireHq('hq.claims.check'), (req: Request, res: Response) => {
  const text = String(req.body?.text ?? '');
  if (text.length > 50_000) return res.status(413).json({ error: 'Text is too long to check (50,000 characters at most).' });
  res.json(checkClaims(text));
});

/** Ask a second person to clear text the checker WARNED about. Blocked text cannot be overridden. */
hqRouter.post('/claims/override', requireHq('hq.claims.check'), async (req: Request, res: Response) => {
  try {
    const text = String(req.body?.text ?? '');
    const context = str(req.body?.context, 200) || 'Unlabelled text';
    const note = str(req.body?.note, 1000);
    if (!text.trim()) return res.status(400).json({ error: 'Paste the text to be approved.' });
    if (text.length > 50_000) return res.status(413).json({ error: 'Text is too long (50,000 characters at most).' });
    const result = checkClaims(text);
    if (result.status === 'blocked') return res.status(422).json({ error: 'This text contains a blocked promise. Remove it; blocked phrases cannot be approved.', result });
    if (result.status === 'clear') return res.status(400).json({ error: 'Nothing to approve: the checker found no issues.', result });
    if (!note) return res.status(400).json({ error: 'Explain why the warned phrases are true and fair.' });
    const approval = await createApproval(req.hq!, {
      kind: 'claims_override',
      object_type: 'text',
      object_id: context,
      summary: `Claims check for "${context}" (${result.warnings.length} warning${result.warnings.length === 1 ? '' : 's'})`,
      payload: { text, context, warnings: result.warnings },
      note,
    });
    res.status(201).json({ approval });
  } catch (err) {
    fail(res, err);
  }
});

// ---------------------------------------------------------------------------
// Approvals
// ---------------------------------------------------------------------------

const APPROVAL_STATES: Array<ApprovalState | 'all'> = ['pending', 'approved', 'rejected', 'withdrawn', 'expired', 'all'];

hqRouter.get('/approvals', requireHq('hq.home.read'), async (req: Request, res: Response) => {
  try {
    const state = (APPROVAL_STATES as string[]).includes(String(req.query.state)) ? (req.query.state as ApprovalState | 'all') : 'pending';
    res.json(await listApprovals(req.hq!, state));
  } catch (err) {
    fail(res, err);
  }
});

hqRouter.post('/approvals/:id/decide', requireHq('hq.home.read'), async (req: Request, res: Response) => {
  try {
    const decision = req.body?.decision;
    if (decision !== 'approve' && decision !== 'reject') return res.status(400).json({ error: 'Decision must be approve or reject.' });
    res.json({ approval: await decideApproval(req.hq!, req.params.id, decision, str(req.body?.note, 1000) || null) });
  } catch (err) {
    fail(res, err);
  }
});

hqRouter.post('/approvals/:id/withdraw', requireHq('hq.home.read'), async (req: Request, res: Response) => {
  try {
    res.json({ approval: await withdrawApproval(req.hq!, req.params.id) });
  } catch (err) {
    fail(res, err);
  }
});

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

hqRouter.get('/tasks', requireHq('hq.home.read'), async (req: Request, res: Response) => {
  try {
    const scope = req.query.scope === 'created' ? 'created' : 'mine';
    res.json({ tasks: await listTasks(req.hq!, scope) });
  } catch (err) {
    fail(res, err);
  }
});

/** Is this account an active HQ member? Tasks may only be assigned inside HQ. */
async function activeHqUser(userId: string): Promise<boolean> {
  const r = await getPool().query(
    `SELECT 1 FROM fellow_access WHERE user_id = $1 AND status = 'active' AND (expires_at IS NULL OR expires_at > NOW()) LIMIT 1`,
    [userId]
  );
  return !!r.rows?.length;
}

hqRouter.post('/tasks', requireHq('hq.home.read'), async (req: Request, res: Response) => {
  try {
    const hq = req.hq!;
    const title = str(req.body?.title, 200);
    if (title.length < 3) return res.status(400).json({ error: 'Give the task a clear title.' });
    const ownerEmail = str(req.body?.owner_email, 200).toLowerCase() || hq.email.toLowerCase();
    const owner = findUserByEmail(ownerEmail);
    if (!owner) return res.status(404).json({ error: 'No TiEEdu account uses the owner email.' });
    if (owner.id !== hq.userId) {
      if (!hqCan(hq.permissions, 'hq.tasks.write')) return res.status(403).json({ error: 'Your role can create tasks for yourself only.' });
      if (!(await activeHqUser(owner.id))) return res.status(400).json({ error: 'The owner does not have Fellowship HQ access.' });
    }
    const due = parseDate(req.body?.due_at);
    if (due === 'invalid') return res.status(400).json({ error: 'Invalid due date.' });
    if (!due) return res.status(400).json({ error: 'Every task needs a due date, so nothing can sit forever.' });
    let escalateTo: string | null = null;
    const escEmail = str(req.body?.escalate_to_email, 200).toLowerCase();
    if (escEmail) {
      const esc = findUserByEmail(escEmail);
      if (!esc) return res.status(404).json({ error: 'No TiEEdu account uses the escalation email.' });
      if (esc.id === owner.id) return res.status(400).json({ error: 'Escalate to someone other than the owner.' });
      if (!(await activeHqUser(esc.id))) return res.status(400).json({ error: 'The escalation contact does not have Fellowship HQ access.' });
      escalateTo = esc.id;
    } else if (owner.id !== hq.userId) {
      escalateTo = hq.userId; // the person who assigned it hears when it slips
    }
    const task = await createTask(hq, { title, detail: str(req.body?.detail, 4000), owner_id: owner.id, owner_email: owner.email, due_at: due, escalate_to: escalateTo });
    res.status(201).json({ task });
  } catch (err) {
    fail(res, err);
  }
});

hqRouter.patch('/tasks/:id', requireHq('hq.home.read'), async (req: Request, res: Response) => {
  try {
    const patch: any = {};
    if (req.body?.status !== undefined) {
      if (!isTaskStatus(req.body.status)) return res.status(400).json({ error: 'Unknown status.' });
      patch.status = req.body.status;
    }
    if (req.body?.blocked_reason !== undefined) patch.blocked_reason = str(req.body.blocked_reason, 1000);
    if (req.body?.due_at !== undefined) {
      const d = parseDate(req.body.due_at);
      if (d === 'invalid') return res.status(400).json({ error: 'Invalid due date.' });
      if (d === null) return res.status(400).json({ error: 'A task cannot lose its due date.' });
      patch.due_at = d;
    }
    patch.reason = str(req.body?.reason, 500) || null;
    const canManage = hqCan(req.hq!.permissions, HQ_WILDCARD);
    res.json({ task: await updateTask(req.hq!, req.params.id, patch, canManage) });
  } catch (err) {
    fail(res, err);
  }
});

// ---------------------------------------------------------------------------
// Alerts, audit, digest
// ---------------------------------------------------------------------------

hqRouter.get('/alerts', requireHq('hq.home.read'), async (req: Request, res: Response) => {
  try {
    res.json({ alerts: await listAlerts(req.hq!.userId, 100) });
  } catch (err) {
    fail(res, err);
  }
});

hqRouter.post('/alerts/read', requireHq('hq.home.read'), async (req: Request, res: Response) => {
  try {
    const ids = req.body?.ids === 'all' ? 'all' : Array.isArray(req.body?.ids) ? req.body.ids.map((x: unknown) => str(x, 64)) : [];
    res.json({ updated: await markAlertsRead(req.hq!.userId, ids) });
  } catch (err) {
    fail(res, err);
  }
});

hqRouter.get('/audit', requireHq('hq.audit.read'), async (req: Request, res: Response) => {
  try {
    const clauses: string[] = [];
    const params: any[] = [];
    const add = (sql: string, v: unknown) => {
      params.push(v);
      clauses.push(sql.replace('?', `$${params.length}`));
    };
    if (req.query.object_type) add('object_type = ?', str(req.query.object_type, 64));
    if (req.query.object_id) add('object_id = ?', str(req.query.object_id, 200));
    if (req.query.actor) add('actor_email ILIKE ?', `%${str(req.query.actor, 200)}%`);
    if (req.query.action) add('action ILIKE ?', `${str(req.query.action, 64)}%`);
    if (req.query.college_id) add('college_id = ?', str(req.query.college_id, 64));
    if (req.query.before) {
      const d = parseDate(req.query.before);
      if (d && d !== 'invalid') add('at < ?', d);
    }
    if (req.hq!.collegeScope !== null) {
      params.push(req.hq!.collegeScope);
      clauses.push(`college_id = ANY($${params.length}::text[])`);
    }
    const csv = req.query.format === 'csv';
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), csv ? 10_000 : 500);
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const r = await getPool().query(`SELECT * FROM fellow_audit ${where} ORDER BY at DESC LIMIT ${limit}`, params);
    if (csv) {
      const body = toCsv(
        ['At (UTC)', 'Actor', 'Action', 'Object type', 'Object id', 'College id', 'Reason', 'Before', 'After'],
        (r.rows || []).map((x: any) => [new Date(x.at).toISOString(), x.actor_email, x.action, x.object_type, x.object_id, x.college_id ?? '', x.reason ?? '', x.before ? JSON.stringify(x.before) : '', x.after ? JSON.stringify(x.after) : ''])
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="fellowship-audit-${new Date().toISOString().slice(0, 10)}.csv"`);
      res.setHeader('Cache-Control', 'private, no-store');
      return res.send('\uFEFF' + body);
    }
    res.json({
      entries: (r.rows || []).map((x: any) => ({
        id: x.id,
        actor_id: x.actor_id,
        actor_email: x.actor_email,
        action: x.action,
        object_type: x.object_type,
        object_id: x.object_id,
        college_id: x.college_id ?? null,
        before: x.before ?? null,
        after: x.after ?? null,
        reason: x.reason ?? null,
        at: new Date(x.at).toISOString(),
      })),
    });
  } catch (err) {
    fail(res, err);
  }
});

hqRouter.get('/digest/preview', requireHq('hq.home.read'), async (req: Request, res: Response) => {
  try {
    const hq = req.hq!;
    const [tasks, alerts, approvals] = await Promise.all([listTasks(hq, 'mine'), listAlerts(hq.userId, 100), listApprovals(hq, 'pending')]);
    const name = (findUserById(hq.userId) as any)?.name || hq.email;
    res.json(
      buildDigest({
        name,
        tasks,
        alerts: alerts.map((a) => ({ title: a.title, severity: a.severity, read_at: a.read_at })),
        approvalsWaiting: approvals.waiting.map((a) => ({ summary: a.summary, kind: a.kind })),
      })
    );
  } catch (err) {
    fail(res, err);
  }
});

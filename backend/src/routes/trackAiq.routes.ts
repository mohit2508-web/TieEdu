import { Router, Request, Response, NextFunction } from 'express';
import { rateLimit } from '../middleware/auth';
import { requireTrack, TrackRole } from '../middleware/trackAuth';
import { isTrackConnectionFailure, TRACK_PG_ERROR, tqReady } from '../track/db';
import * as store from '../track/store';
import * as aiq from '../track/aiqOutreach';
import { isDate } from '../track/engine';
import { normalizePhone, toCsv } from '../track/importer';

/**
 * AIQ outreach API, mounted at /api/track/aiq. Only for an organisation of
 * type 'aiq'. Roles there:
 *  - head / super: everything, including sharing the call list among callers;
 *  - viewer: read-only;
 *  - trainer (shown as "Caller"): the shared pool plus the people they took.
 */

export const trackAiqRouter = Router();

const ALL: TrackRole[] = ['head', 'viewer', 'super', 'trainer'];
const WRITERS: TrackRole[] = ['head', 'super', 'trainer'];

type Handler = (req: Request, res: Response) => Promise<unknown>;
const wrap = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => {
  fn(req, res).catch((err: any) => {
    if (isTrackConnectionFailure(err)) return res.status(503).json({ error: TRACK_PG_ERROR });
    if (err?.status && err.status < 500) return res.status(err.status).json({ error: err.message });
    console.error('[Track AIQ] route failed:', req.method, req.path, err?.stack || err?.message);
    const detail = req.user?.role === 'admin' ? ` (${String(err?.message || err).slice(0, 300)})` : '';
    if (!res.headersSent) res.status(500).json({ error: `Something went wrong. Please try again.${detail}` });
    else next(err);
  });
};
const fail = (status: number, message: string) => Object.assign(new Error(message), { status });
const str = (v: unknown, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const text = (v: unknown, max = 2000) => String(v ?? '').trim().slice(0, max);

interface Ctx { orgId: string; role: TrackRole; me: { id: string; name: string }; callers: aiq.Caller[] }

async function ctx(req: Request): Promise<Ctx> {
  const t = req.trk!;
  if (!t.org) throw fail(400, 'Choose an organisation first.');
  if (t.org.type !== 'aiq') throw fail(404, 'AIQ outreach is not set up for this organisation.');
  const r = await tqReady(`SELECT id, name FROM trk_member WHERE org_id = $1 AND role = 'trainer' AND status = 'active' ORDER BY name`, [t.org.id]);
  return {
    orgId: t.org.id,
    role: t.role,
    me: { id: t.member?.id || `user:${t.actor.user_id}`, name: t.member?.name || t.actor.name },
    callers: r.rows.map((x: any) => ({ id: x.id, name: x.name })),
  };
}
const isCaller = (c: Ctx) => c.role === 'trainer';
const requireHead = (c: Ctx) => { if (c.role !== 'head' && c.role !== 'super') throw fail(403, 'Only the campaign head can do this.'); };

/** A caller may act on people nobody has taken and on their own; never on another caller's. */
async function assertLeadOpenToMe(c: Ctx, userId: string) {
  if (!(await aiq.registrationExists(userId))) throw fail(404, 'Registration not found.');
  if (!isCaller(c)) return;
  const l = await aiq.leadRow(c.orgId, userId);
  if (l?.assigned_to && l.assigned_to !== c.me.id) {
    const who = c.callers.find((x) => x.id === l.assigned_to)?.name || 'another caller';
    throw fail(403, `${who} is handling this person.`);
  }
}

trackAiqRouter.get('/summary', requireTrack(...ALL), wrap(async (req, res) => {
  const c = await ctx(req);
  res.json(await aiq.summary(c.orgId, c.callers));
}));

trackAiqRouter.get('/leads', requireTrack(...ALL), wrap(async (req, res) => {
  const c = await ctx(req);
  const view = (aiq.LEAD_VIEWS as string[]).includes(String(req.query.view)) ? (req.query.view as aiq.LeadView) : 'todo';
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const callerFilter = str(req.query.caller, 60);
  res.json(await aiq.listLeads(c.orgId, {
    view,
    callerScope: isCaller(c) ? c.me.id : null,
    mineOnly: req.query.mine === '1' ? c.me.id : !isCaller(c) && callerFilter ? callerFilter : null,
    search: str(req.query.q, 80),
    track: str(req.query.track, 20),
    state: str(req.query.state, 60),
    limit, offset, callers: c.callers,
  }));
}));

trackAiqRouter.get('/leads/:uid', requireTrack(...ALL), wrap(async (req, res) => {
  const c = await ctx(req);
  const uid = str(req.params.uid, 80);
  await assertLeadOpenToMe(c, uid);
  const d = await aiq.getLead(c.orgId, uid, c.callers);
  if (!d) throw fail(404, 'Registration not found.');
  res.json({ ...d, callers: c.callers });
}));

trackAiqRouter.post('/calls', requireTrack(...WRITERS), rateLimit(240), wrap(async (req, res) => {
  const c = await ctx(req);
  const uid = str(req.body?.reg_user_id, 80);
  await assertLeadOpenToMe(c, uid);
  const outcome = req.body?.outcome;
  if (!aiq.isOutcome(outcome)) throw fail(400, 'Choose how the call went.');
  const follow = req.body?.follow_up_on ? str(req.body.follow_up_on, 10) : null;
  if (follow && !isDate(follow)) throw fail(400, 'Follow-up date is not valid.');
  if (aiq.OUTCOMES[outcome].status === 'follow_up' && !follow) throw fail(400, 'Pick a date to call again.');
  const r = await aiq.logCall(c.orgId, { reg_user_id: uid, caller: c.me, outcome, notes: text(req.body?.notes, 1000), follow_up_on: follow, takeOver: isCaller(c) });
  res.status(201).json(r);
}));

trackAiqRouter.put('/leads/:uid', requireTrack(...WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  const uid = str(req.params.uid, 80);
  await assertLeadOpenToMe(c, uid);
  const fields: { assigned_to?: string; status?: string } = {};
  if (req.body?.assigned_to !== undefined) {
    const to = str(req.body.assigned_to, 60);
    if (isCaller(c)) {
      // A caller may only take someone or hand them back.
      if (to && to !== c.me.id) throw fail(403, 'Only the campaign head can hand people to another caller.');
    } else if (to && !c.callers.some((x) => x.id === to)) throw fail(400, 'Choose an active caller.');
    fields.assigned_to = to;
  }
  if (req.body?.status !== undefined) {
    // Reopening a closed person (for example a wrong number that was fixed).
    if (!['new', 'volunteer'].includes(req.body.status)) throw fail(400, 'Status can only be reset to new or volunteer.');
    fields.status = req.body.status;
  }
  if (!Object.keys(fields).length) throw fail(400, 'Nothing to change.');
  await aiq.setLead(c.orgId, uid, fields);
  res.json({ ok: true });
}));

trackAiqRouter.post('/assign/split', requireTrack('head', 'super'), wrap(async (req, res) => {
  const c = await ctx(req);
  requireHead(c);
  if (!c.callers.length) throw fail(400, 'Add a caller first (People → Callers).');
  const n = await aiq.splitUnassigned(c.orgId, c.callers.map((x) => x.id));
  await store.audit(c.orgId, req.trk!.actor, 'aiq.split', 'lead', '', { assigned: n, callers: c.callers.length });
  res.json({ assigned: n });
}));

trackAiqRouter.post('/assign/release', requireTrack('head', 'super'), wrap(async (req, res) => {
  const c = await ctx(req);
  requireHead(c);
  const from = str(req.body?.caller_id, 60);
  if (!from) throw fail(400, 'Choose a caller.');
  const n = await aiq.releaseCaller(c.orgId, from);
  await store.audit(c.orgId, req.trk!.actor, 'aiq.release', 'member', from, { released: n });
  res.json({ released: n });
}));

// --- visits -----------------------------------------------------------------

function visitFields(body: any, partial: boolean): Partial<aiq.VisitInput> {
  const out: Partial<aiq.VisitInput> = {};
  const has = (k: string) => body?.[k] !== undefined;
  if (!partial || has('inst_name')) {
    const name = str(body?.inst_name, 160);
    if (name.length < 2) throw fail(400, 'Enter the school or college name.');
    out.inst_name = name;
  }
  if (!partial || has('inst_kind')) out.inst_kind = ['school', 'college', 'coaching', 'other'].includes(body?.inst_kind) ? body.inst_kind : 'school';
  if (!partial || has('city')) out.city = str(body?.city, 80);
  if (!partial || has('contact_name')) out.contact_name = str(body?.contact_name, 120);
  if (!partial || has('contact_phone')) {
    const p = normalizePhone(str(body?.contact_phone, 30));
    if (p === null) throw fail(400, 'Contact mobile number is not valid.');
    out.contact_phone = p;
  }
  if (!partial || has('status')) {
    if (has('status') && !aiq.isVisitStatus(body.status)) throw fail(400, 'Choose a status.');
    out.status = (body?.status as aiq.VisitStatus) || 'planned';
  }
  if (!partial || has('visit_on')) {
    const d = body?.visit_on ? str(body.visit_on, 10) : '';
    if (d && !isDate(d)) throw fail(400, 'Visit date is not valid.');
    out.visit_on = d || null;
  }
  if (!partial || has('notes')) out.notes = text(body?.notes, 1000);
  return out;
}

trackAiqRouter.get('/visits', requireTrack(...ALL), wrap(async (req, res) => {
  const c = await ctx(req);
  res.json({ visits: await aiq.listVisits(c.orgId, { callerScope: isCaller(c) ? c.me.id : null }) });
}));

trackAiqRouter.post('/visits', requireTrack(...WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  const uid = str(req.body?.reg_user_id, 80);
  await assertLeadOpenToMe(c, uid);
  const v = visitFields(req.body, false) as aiq.VisitInput;
  const id = await aiq.addVisit(c.orgId, uid, v, c.me.id);
  // Logging a visit means this person is helping: keep them on the volunteer list.
  const l = await aiq.leadRow(c.orgId, uid);
  if (l?.status !== 'volunteer') await aiq.setLead(c.orgId, uid, { status: 'volunteer', ...(l?.assigned_to ? {} : { assigned_to: isCaller(c) ? c.me.id : '' }) });
  res.status(201).json({ id });
}));

trackAiqRouter.put('/visits/:id', requireTrack(...WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  const v = await aiq.getVisit(c.orgId, str(req.params.id, 60));
  if (!v) throw fail(404, 'Visit not found.');
  await assertLeadOpenToMe(c, v.reg_user_id);
  await aiq.updateVisit(c.orgId, v.id, visitFields(req.body, true));
  res.json({ ok: true });
}));

trackAiqRouter.delete('/visits/:id', requireTrack(...WRITERS), wrap(async (req, res) => {
  const c = await ctx(req);
  const v = await aiq.getVisit(c.orgId, str(req.params.id, 60));
  if (!v) throw fail(404, 'Visit not found.');
  await assertLeadOpenToMe(c, v.reg_user_id);
  await aiq.deleteVisit(c.orgId, v.id);
  res.json({ ok: true });
}));

// --- export -----------------------------------------------------------------

const STATUS_LABEL: Record<string, string> = {
  new: 'Not called', retry: 'Call again', follow_up: 'Follow-up', volunteer: 'Volunteer', closed: 'Closed', do_not_call: 'Do not call',
};

trackAiqRouter.get('/export.csv', requireTrack('head', 'viewer', 'super'), rateLimit(30), wrap(async (req, res) => {
  const c = await ctx(req);
  const [rows, visits] = await Promise.all([aiq.exportRows(c.orgId, c.callers), aiq.listVisits(c.orgId)]);
  const byPerson = new Map<string, typeof visits>();
  for (const v of visits) byPerson.set(v.reg_user_id, [...(byPerson.get(v.reg_user_id) || []), v]);
  const csv = toCsv(
    ['Name', 'Phone', 'Email', 'Track', 'Institution', 'City', 'State', 'Friends registered', 'Status', 'Caller', 'Calls', 'Last outcome', 'Follow-up', 'Schools/colleges reached', 'Places'],
    rows.map((r) => {
      const vs = byPerson.get(r.user_id) || [];
      return [
        r.name, r.phone, r.email, r.track, r.institution, r.city, r.state, r.joined, STATUS_LABEL[r.status] || r.status, r.caller, r.calls,
        (aiq.OUTCOMES as any)[r.last_outcome]?.label || '', r.follow_up_on || '', vs.length,
        vs.map((v) => `${v.inst_name} (${(aiq.VISIT_STATUS as any)[v.status] || v.status})`).join('; '),
      ];
    }),
  );
  await store.audit(c.orgId, req.trk!.actor, 'aiq.export', 'report', 'aiq-outreach.csv', { rows: rows.length });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="aiq-outreach.csv"');
  res.send(csv);
}));

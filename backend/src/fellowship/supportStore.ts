import { getPool } from '../db/client';
import { User } from '../data/db';
import { HqAuthority, writeHqAudit } from './access';
import { HqError } from './store';
import { hqCan } from './permissions';
import { inCollegeScope } from './rules';
import { istDay } from './delivery';
import { LEVEL_LABEL, PATTERN_COUNT, PATTERN_DAYS, PRIORITIES, Priority, TICKET_CATEGORIES, fillMacro, issueKey, slaDue } from './ops';

/**
 * Fellowship HQ phase 8 — support desk (FELLOWSHIP_PORTAL_PLAN.md §4.14).
 * Students raise tickets from their Fellowship page; staff log tickets for
 * college staff and recruiters. Levels 0–3 (campus, College Advisor, HQ
 * support, central) each have a response time; a missed one escalates the
 * ticket a level and tells the next owner. Ten tickets on the same issue in a
 * week raise a pattern alert to product. Internal notes are never shown to
 * the requester.
 */

type Q = { query: (text: string, params?: any[]) => Promise<any> };
async function tx<T>(fn: (c: Q) => Promise<T>): Promise<T> {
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
const str = (v: unknown, max = 500) => String(v ?? '').trim().slice(0, max);

const ticketNo = (n: number) => `T-${String(n).padStart(5, '0')}`;

function ticketView(t: any, now = new Date()) {
  return {
    ticket_id: t.ticket_id,
    number: ticketNo(Number(t.number)),
    programme_id: t.programme_id,
    college_id: t.college_id,
    college: t.college || null,
    requester_kind: t.requester_kind,
    requester_name: t.requester_name,
    requester_email: t.requester_email,
    category: t.category,
    issue: t.issue,
    subject: t.subject,
    priority: t.priority,
    level: t.level,
    level_label: LEVEL_LABEL[t.level],
    status: t.status,
    assignee_email: t.assignee_email,
    test_day: t.test_day,
    sla_due_at: iso(t.sla_due_at),
    overdue: t.status === 'open' && new Date(t.sla_due_at).getTime() < now.getTime(),
    breached: !!t.breached_at,
    created_at: iso(t.created_at),
    updated_at: iso(t.updated_at),
  };
}

async function isTestDay(c: Q, programmeId: string | null, at: Date) {
  if (!programmeId) return false;
  const d = istDay(at);
  const r = await c.query(`SELECT 1 FROM fellow_slot WHERE programme_id=$1 AND status <> 'cancelled' AND (starts_at + INTERVAL '330 minutes')::date = $2::date LIMIT 1`, [programmeId, d]);
  return !!r.rows?.length;
}

/** Who to tell at each level. */
async function ownersFor(c: Q, t: any, level: number): Promise<string[]> {
  if (level === 0 && t.enrol_id) {
    const pod = (await c.query(`SELECT pd.mentor_id, pd.ta_id FROM fellow_pod_member m JOIN fellow_pod pd ON pd.pod_id=m.pod_id WHERE m.enrol_id=$1`, [t.enrol_id])).rows?.[0];
    const ids = [pod?.ta_id, pod?.mentor_id].filter(Boolean);
    if (ids.length) return ids;
  }
  if (level <= 1 && t.programme_id) {
    const p = (await c.query(`SELECT advisor_id FROM fellow_programme WHERE programme_id=$1`, [t.programme_id])).rows?.[0];
    if (p?.advisor_id) return [p.advisor_id];
  }
  const role = level >= 3 ? ['fellowship_advisor', 'hq_owner'] : ['support_agent'];
  const r = (await c.query(`SELECT DISTINCT user_id FROM fellow_access WHERE status='active' AND hq_role = ANY($1::text[])`, [role])).rows || [];
  if (r.length) return r.map((x: any) => x.user_id);
  return ((await c.query(`SELECT DISTINCT user_id FROM fellow_access WHERE status='active' AND hq_role IN ('fellowship_advisor','hq_owner')`)).rows || []).map((x: any) => x.user_id);
}

async function notify(c: Q, ids: string[], t: any, title: string, severity = 'info') {
  for (const id of [...new Set(ids)]) await c.query(`INSERT INTO fellow_alert (user_id, kind, title, object_type, object_id, college_id, severity) VALUES ($1,'ticket',$2,'ticket',$3,$4,$5)`, [id, title.slice(0, 300), t.ticket_id, t.college_id, severity]);
}

async function patternCheck(c: Q, t: any, now: Date) {
  const key = issueKey(t.category, t.issue);
  const since = new Date(now.getTime() - PATTERN_DAYS * 86_400_000);
  const n = Number((await c.query(`SELECT COUNT(*) AS n FROM fellow_ticket WHERE category=$1 AND COALESCE(LOWER(issue),'general')=$2 AND created_at >= $3`, [t.category, (t.issue || 'general').toLowerCase(), since])).rows[0].n);
  if (n < PATTERN_COUNT) return false;
  const week = istDay(new Date(now.getTime() - ((new Date(now.getTime() + 330 * 60_000).getUTCDay() + 6) % 7) * 86_400_000));
  const ins = await c.query(`INSERT INTO fellow_ticket_pattern (issue_key, week_start) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING issue_key`, [key, week]);
  if (!ins.rows?.length) return false;
  const product = ((await c.query(`SELECT DISTINCT user_id FROM fellow_access WHERE status='active' AND hq_role IN ('hq_owner','fellowship_advisor')`)).rows || []).map((x: any) => x.user_id);
  for (const id of product) await c.query(`INSERT INTO fellow_alert (user_id, kind, title, body, object_type, object_id, severity) VALUES ($1,'ticket_pattern',$2,$3,'ticket_pattern',$4,'critical')`, [id, `${n} tickets this week about ${t.category}${t.issue ? `: ${t.issue}` : ''}`, 'A pattern, not a one-off. Fix the product or turn the answer into a rule.', key]);
  return true;
}

async function insertTicket(c: Q, x: any, now = new Date()) {
  const priority = (PRIORITIES as readonly string[]).includes(x.priority) ? (x.priority as Priority) : 'normal';
  const testDay = await isTestDay(c, x.programme_id, now);
  const level = testDay ? 3 : 0;
  const due = slaDue(level, now, testDay, priority);
  const r = (await c.query(
    `INSERT INTO fellow_ticket (programme_id, college_id, requester_kind, requester_user_id, requester_name, requester_email, enrol_id, category, issue, subject, priority, level, test_day, sla_due_at, created_by, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$16) RETURNING *`,
    [x.programme_id, x.college_id, x.requester_kind, x.requester_user_id, x.requester_name, x.requester_email, x.enrol_id, x.category, x.issue, x.subject, priority, level, testDay, due, x.created_by, now]
  )).rows[0];
  await c.query(`INSERT INTO fellow_ticket_event (ticket_id, kind, body, author_id, author_name, author_kind, created_at) VALUES ($1,'message',$2,$3,$4,$5,$6)`, [r.ticket_id, x.body, x.requester_user_id, x.requester_name, x.requester_kind === 'staff' && !x.requester_user_id ? 'staff' : 'requester', now]);
  await notify(c, await ownersFor(c, r, level), r, `${ticketNo(r.number)} ${testDay ? '(test day) ' : ''}${r.subject}`, testDay || priority === 'urgent' ? 'warning' : 'info');
  await patternCheck(c, r, now);
  return r;
}

function validate(input: any) {
  const category = String(input?.category || '');
  if (!(TICKET_CATEGORIES as readonly string[]).includes(category)) throw new HqError(400, 'Choose what the problem is about.');
  const subject = str(input?.subject, 160);
  const body = str(input?.body, 5000);
  if (subject.length < 5) throw new HqError(400, 'Give the problem a short title.');
  if (body.length < 10) throw new HqError(400, 'Describe the problem: what you did, what happened, what you expected.');
  return { category, subject, body, issue: str(input?.issue, 60) || null, priority: String(input?.priority || 'normal') };
}

// ---------------------------------------------------------------------------
// Student side
// ---------------------------------------------------------------------------

async function studentContext(c: Q, user: User, slug: string) {
  const p = (await c.query(`SELECT * FROM fellow_programme WHERE slug=$1`, [String(slug || '').toLowerCase()])).rows?.[0];
  if (!p) throw new HqError(404, 'Programme not found');
  const e = (await c.query(`SELECT * FROM fellow_enrolment WHERE programme_id=$1 AND user_id=$2 AND status='registered'`, [p.programme_id, user.id])).rows?.[0];
  if (!e) throw new HqError(403, 'You are not registered in this programme.');
  return { p, e };
}

export async function studentCreateTicket(user: User, slug: string, input: any) {
  const v = validate(input);
  return tx(async (c) => {
    const { p, e } = await studentContext(c, user, slug);
    const open = Number((await c.query(`SELECT COUNT(*) AS n FROM fellow_ticket WHERE enrol_id=$1 AND status IN ('open','waiting')`, [e.enrol_id])).rows[0].n);
    if (open >= 5) throw new HqError(429, 'You have 5 open requests. Reply on one of them instead.');
    const t = await insertTicket(c, { ...v, priority: v.priority === 'urgent' ? 'high' : v.priority, programme_id: p.programme_id, college_id: p.college_id, requester_kind: 'student', requester_user_id: user.id, requester_name: e.name, requester_email: e.email || user.email, enrol_id: e.enrol_id, created_by: user.id });
    return { ticket_id: t.ticket_id, number: ticketNo(t.number), due: iso(t.sla_due_at) };
  });
}

export async function studentTickets(user: User, slug: string) {
  const c = getPool();
  const { e } = await studentContext(c, user, slug);
  const ts = (await c.query(`SELECT * FROM fellow_ticket WHERE enrol_id=$1 ORDER BY created_at DESC LIMIT 50`, [e.enrol_id])).rows || [];
  const out = [];
  for (const t of ts) {
    const ev = (await c.query(`SELECT kind, body, author_name, author_kind, created_at FROM fellow_ticket_event WHERE ticket_id=$1 AND internal=FALSE AND kind IN ('message','status') ORDER BY created_at`, [t.ticket_id])).rows || [];
    out.push({ ticket_id: t.ticket_id, number: ticketNo(t.number), subject: t.subject, category: t.category, status: t.status, created_at: iso(t.created_at), events: ev.map((x: any) => ({ kind: x.kind, body: x.body, from: x.author_kind === 'requester' ? 'you' : x.author_kind === 'system' ? 'TiEEdu' : x.author_name || 'TiEEdu support', at: iso(x.created_at) })) });
  }
  return { tickets: out, categories: TICKET_CATEGORIES };
}

export async function studentReply(user: User, slug: string, ticketId: string, body: string) {
  if (body.trim().length < 2) throw new HqError(400, 'Write a reply.');
  return tx(async (c) => {
    const { e } = await studentContext(c, user, slug);
    const t = (await c.query(`SELECT * FROM fellow_ticket WHERE ticket_id=$1 AND enrol_id=$2 FOR UPDATE`, [ticketId, e.enrol_id])).rows?.[0];
    if (!t) throw new HqError(404, 'Request not found');
    if (t.status === 'closed') throw new HqError(409, 'This request is closed. Open a new one.');
    const now = new Date();
    await c.query(`INSERT INTO fellow_ticket_event (ticket_id, kind, body, author_id, author_name, author_kind) VALUES ($1,'message',$2,$3,$4,'requester')`, [ticketId, body.trim().slice(0, 5000), user.id, e.name]);
    // The requester replied: the clock restarts at the current level.
    await c.query(`UPDATE fellow_ticket SET status='open', resolved_at=NULL, sla_due_at=$2, updated_at=NOW() WHERE ticket_id=$1`, [ticketId, slaDue(t.level, now, t.test_day, t.priority)]);
    if (t.assignee_id) await notify(c, [t.assignee_id], t, `${ticketNo(t.number)}: new reply from ${e.name}`);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Staff side
// ---------------------------------------------------------------------------

const visible = (actor: HqAuthority, t: any) => (t.college_id ? inCollegeScope(actor, t.college_id) : actor.collegeScope === null);

async function ticketFor(c: Q, actor: HqAuthority, id: string, lock = false) {
  const t = (await c.query(`SELECT * FROM fellow_ticket WHERE ticket_id=$1 ${lock ? 'FOR UPDATE' : ''}`, [id])).rows?.[0];
  if (!t || !visible(actor, t)) throw new HqError(404, 'Ticket not found');
  return t;
}

export async function listTickets(actor: HqAuthority, q: any) {
  const c = getPool();
  const status = String(q?.status || 'active');
  const where = status === 'active' ? `t.status IN ('open','waiting')` : status === 'all' ? 'TRUE' : `t.status = '${['open', 'waiting', 'resolved', 'closed'].includes(status) ? status : 'open'}'`;
  const rows = (await c.query(`SELECT t.*, pc.name AS college FROM fellow_ticket t LEFT JOIN placement_college pc ON pc.college_id=t.college_id WHERE ${where} ORDER BY t.status='open' DESC, t.sla_due_at ASC LIMIT 500`)).rows || [];
  const mine = q?.mine === '1';
  const list = rows.filter((t: any) => visible(actor, t) && (!mine || t.assignee_id === actor.userId)).map((t: any) => ticketView(t));
  const macros = (await c.query(`SELECT * FROM fellow_ticket_macro ORDER BY title`)).rows || [];
  return {
    tickets: list,
    counts: { open: list.filter((t) => t.status === 'open').length, overdue: list.filter((t) => t.overdue).length, test_day: list.filter((t) => t.test_day && t.status === 'open').length },
    macros: macros.map((m: any) => ({ macro_id: m.macro_id, title: m.title, body: m.body, category: m.category })),
    categories: TICKET_CATEGORIES,
    levels: LEVEL_LABEL,
  };
}

export async function ticketDetail(actor: HqAuthority, id: string) {
  const c = getPool();
  const t = await ticketFor(c, actor, id);
  const ev = (await c.query(`SELECT * FROM fellow_ticket_event WHERE ticket_id=$1 ORDER BY created_at`, [id])).rows || [];
  const college = t.college_id ? (await c.query(`SELECT name FROM placement_college WHERE college_id=$1`, [t.college_id])).rows?.[0]?.name : null;
  return { ticket: ticketView({ ...t, college }), events: ev.map((x: any) => ({ kind: x.kind, body: x.body, internal: x.internal, author_name: x.author_name, author_kind: x.author_kind, at: iso(x.created_at) })) };
}

export async function staffCreateTicket(actor: HqAuthority, input: any) {
  const v = validate(input);
  const kind = String(input?.requester_kind || '');
  if (!['college_staff', 'recruiter', 'staff'].includes(kind)) throw new HqError(400, 'Who raised it: college staff, a recruiter or staff?');
  const name = str(input?.requester_name, 120) || actor.email;
  return tx(async (c) => {
    let programmeId: string | null = null;
    let collegeId: string | null = null;
    if (input?.programme_id) {
      const p = (await c.query(`SELECT programme_id, college_id FROM fellow_programme WHERE programme_id=$1`, [str(input.programme_id, 64)])).rows?.[0];
      if (!p || !inCollegeScope(actor, p.college_id)) throw new HqError(404, 'Programme not found');
      programmeId = p.programme_id;
      collegeId = p.college_id;
    } else if (actor.collegeScope !== null) throw new HqError(400, 'Choose the college this is about.');
    const t = await insertTicket(c, { ...v, programme_id: programmeId, college_id: collegeId, requester_kind: kind, requester_user_id: null, requester_name: name, requester_email: str(input?.requester_email, 200).toLowerCase(), enrol_id: null, created_by: actor.userId });
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'ticket.create', object_type: 'ticket', object_id: t.ticket_id, college_id: collegeId, after: { number: ticketNo(t.number), category: v.category } }, c);
    return { ticket_id: t.ticket_id, number: ticketNo(t.number) };
  });
}

/** Reply to the requester (optionally from a macro), add an internal note, change status, assign or escalate. */
export async function staffAction(actor: HqAuthority, id: string, input: any) {
  const action = String(input?.action || '');
  return tx(async (c) => {
    const t = await ticketFor(c, actor, id, true);
    const now = new Date();
    const ev = (kind: string, body: string, internal = false) => c.query(`INSERT INTO fellow_ticket_event (ticket_id, kind, body, internal, author_id, author_name, author_kind) VALUES ($1,$2,$3,$4,$5,$6,'staff')`, [id, kind, body, internal, actor.userId, actor.email]);
    if (action === 'reply' || action === 'macro') {
      let body = str(input?.body, 5000);
      if (action === 'macro') {
        const m = (await c.query(`SELECT body FROM fellow_ticket_macro WHERE macro_id=$1`, [str(input?.macro_id, 64)])).rows?.[0];
        if (!m) throw new HqError(404, 'Macro not found');
        body = fillMacro(m.body, t.requester_name);
      }
      if (body.length < 2) throw new HqError(400, 'Write the reply.');
      if (t.status === 'closed') throw new HqError(409, 'This ticket is closed.');
      await ev('message', body);
      const resolve = input?.resolve === true;
      await c.query(`UPDATE fellow_ticket SET status=$2, first_response_at=COALESCE(first_response_at, NOW()), resolved_at=$3, updated_at=NOW(), assignee_id=COALESCE(assignee_id,$4), assignee_email=COALESCE(assignee_email,$5) WHERE ticket_id=$1`, [id, resolve ? 'resolved' : 'waiting', resolve ? now : null, actor.userId, actor.email]);
    } else if (action === 'note') {
      const body = str(input?.body, 5000);
      if (body.length < 2) throw new HqError(400, 'Write the note.');
      await ev('note', body, true);
    } else if (action === 'status') {
      const to = String(input?.status || '');
      if (!['open', 'resolved', 'closed'].includes(to)) throw new HqError(400, 'Choose open, resolved or closed.');
      await ev('status', to === 'open' ? 'Reopened' : to === 'resolved' ? 'Marked resolved' : 'Closed');
      await c.query(`UPDATE fellow_ticket SET status=$2, resolved_at=$3, sla_due_at=CASE WHEN $2='open' THEN $4 ELSE sla_due_at END, updated_at=NOW() WHERE ticket_id=$1`, [id, to, to === 'open' ? null : now, slaDue(t.level, now, t.test_day, t.priority)]);
    } else if (action === 'assign') {
      const email = str(input?.email, 200).toLowerCase() || actor.email.toLowerCase();
      if (email !== actor.email.toLowerCase() && !hqCan(actor.permissions, 'hq.support.manage')) throw new HqError(403, 'You can take a ticket yourself; reassigning needs support management.');
      const g = (await c.query(`SELECT user_id, email FROM fellow_access WHERE LOWER(email)=$1 AND status='active' LIMIT 1`, [email])).rows?.[0];
      if (!g) throw new HqError(404, 'That person has no HQ access.');
      await c.query(`UPDATE fellow_ticket SET assignee_id=$2, assignee_email=$3, updated_at=NOW() WHERE ticket_id=$1`, [id, g.user_id, g.email]);
      await ev('assign', `Assigned to ${g.email}`);
      if (g.user_id !== actor.userId) await notify(c, [g.user_id], t, `${ticketNo(t.number)} assigned to you: ${t.subject}`);
    } else if (action === 'escalate') {
      const reason = str(input?.reason, 1000);
      if (t.level >= 3) throw new HqError(409, 'This ticket is already at the central level.');
      if (reason.length < 5) throw new HqError(400, 'Say why it needs the next level.');
      const level = t.level + 1;
      await c.query(`UPDATE fellow_ticket SET level=$2, status='open', sla_due_at=$3, assignee_id=NULL, assignee_email=NULL, updated_at=NOW() WHERE ticket_id=$1`, [id, level, slaDue(level, now, t.test_day, t.priority)]);
      await ev('escalation', `Escalated to ${LEVEL_LABEL[level]}: ${reason}`, true);
      await notify(c, await ownersFor(c, t, level), t, `${ticketNo(t.number)} escalated to ${LEVEL_LABEL[level]}: ${t.subject}`, 'warning');
    } else if (action === 'issue') {
      const issue = str(input?.issue, 60) || null;
      await c.query(`UPDATE fellow_ticket SET issue=$2, updated_at=NOW() WHERE ticket_id=$1`, [id, issue]);
      await ev('note', `Tagged as "${issue || 'general'}"`, true);
      await patternCheck(c, { ...t, issue }, now);
    } else throw new HqError(400, 'Unknown action.');
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: `ticket.${action}`, object_type: 'ticket', object_id: id, college_id: t.college_id }, c);
    return { ok: true };
  });
}

export async function createMacro(actor: HqAuthority, input: any) {
  const title = str(input?.title, 120);
  const body = str(input?.body, 4000);
  if (title.length < 3 || body.length < 10) throw new HqError(400, 'Give the macro a title and a reply of at least 10 characters.');
  const cat = input?.category && (TICKET_CATEGORIES as readonly string[]).includes(input.category) ? input.category : null;
  const r = await getPool().query(`INSERT INTO fellow_ticket_macro (title, body, category, created_by) VALUES ($1,$2,$3,$4) RETURNING macro_id`, [title, body, cat, actor.userId]);
  await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'macro.create', object_type: 'macro', object_id: r.rows[0].macro_id, after: { title } });
  return { macro_id: r.rows[0].macro_id };
}

/** Escalate open tickets past their response time, one level at a time. */
export async function runSupportSweep(now = new Date()) {
  const c = getPool();
  const due = (await c.query(`SELECT * FROM fellow_ticket WHERE status='open' AND sla_due_at < $1`, [now])).rows || [];
  let escalated = 0;
  let central = 0;
  for (const t of due) {
    if (t.level < 3) {
      const level = t.level + 1;
      await c.query(`UPDATE fellow_ticket SET level=$2, sla_due_at=$3, breached_at=COALESCE(breached_at,$4), assignee_id=NULL, assignee_email=NULL, updated_at=$4 WHERE ticket_id=$1`, [t.ticket_id, level, slaDue(level, now, t.test_day, t.priority), now]);
      await c.query(`INSERT INTO fellow_ticket_event (ticket_id, kind, body, internal, author_kind, created_at) VALUES ($1,'escalation',$2,TRUE,'system',$3)`, [t.ticket_id, `No response in time at ${LEVEL_LABEL[t.level]}: moved to ${LEVEL_LABEL[level]}`, now]);
      await notify(c, await ownersFor(c, t, level), t, `${ticketNo(t.number)} missed its response time and is now with ${LEVEL_LABEL[level]}: ${t.subject}`, 'warning');
      escalated++;
    } else if (!t.breached_at || new Date(t.breached_at) < new Date(t.sla_due_at)) {
      await c.query(`UPDATE fellow_ticket SET breached_at=$2, sla_due_at=$3 WHERE ticket_id=$1`, [t.ticket_id, now, new Date(now.getTime() + 24 * 3_600_000)]);
      await notify(c, await ownersFor(c, t, 3), t, `${ticketNo(t.number)} is overdue at the central level: ${t.subject}`, 'critical');
      central++;
    }
  }
  return { escalated, central };
}

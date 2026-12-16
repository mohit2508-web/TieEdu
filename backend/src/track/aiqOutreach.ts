import { tq, runTrackMigrations } from './db';
import { runAiqMigrations } from '../aiq/db';
import { newId, nowIso } from './store';
import { istToday, addDays } from './engine';

/**
 * AIQ outreach inside Campus Track (an organisation of type 'aiq').
 *
 * The campaign head sees who is bringing how many AIQ registrations. One or
 * two callers phone the people who registered and ask them to take AIQ to
 * their own (or a nearby) school or college. People who agree become
 * volunteers, and each school or college they reach is logged as a visit.
 *
 * Registrations are read from `aiq_registration` (never written). Everything
 * this module writes lives in `trk_aiq_*`, scoped by the organisation id.
 */

export const OUTCOMES = {
  no_answer: { label: 'Did not pick up', status: 'retry' },
  call_back: { label: 'Asked to call later', status: 'follow_up' },
  thinking: { label: 'Will think about it', status: 'follow_up' },
  agreed: { label: 'Agreed to spread the word', status: 'volunteer' },
  not_interested: { label: 'Not interested', status: 'closed' },
  wrong_number: { label: 'Wrong number', status: 'closed' },
  do_not_call: { label: 'Asked not to be called', status: 'do_not_call' },
} as const;
export type Outcome = keyof typeof OUTCOMES;
export const isOutcome = (v: unknown): v is Outcome => typeof v === 'string' && v in OUTCOMES;

export const VISIT_STATUS = {
  planned: 'Planned',
  visited: 'Visited / spoke to them',
  shared: 'Poster or link shared with students',
  registering: 'Students are registering',
} as const;
export type VisitStatus = keyof typeof VISIT_STATUS;
export const isVisitStatus = (v: unknown): v is VisitStatus => typeof v === 'string' && v in VISIT_STATUS;

const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS trk_aiq_lead (
    org_id       TEXT NOT NULL,
    reg_user_id  TEXT NOT NULL,
    assigned_to  TEXT NOT NULL DEFAULT '',
    status       TEXT NOT NULL DEFAULT 'new',
    last_outcome TEXT NOT NULL DEFAULT '',
    last_call_at TEXT,
    follow_up_on TEXT,
    calls        INTEGER NOT NULL DEFAULT 0,
    updated_at   TEXT NOT NULL,
    PRIMARY KEY (org_id, reg_user_id)
  )`,
  `CREATE INDEX IF NOT EXISTS trk_aiq_lead_assigned ON trk_aiq_lead (org_id, assigned_to)`,
  `CREATE TABLE IF NOT EXISTS trk_aiq_call (
    id           TEXT PRIMARY KEY,
    org_id       TEXT NOT NULL,
    reg_user_id  TEXT NOT NULL,
    caller_id    TEXT NOT NULL,
    caller_name  TEXT NOT NULL DEFAULT '',
    outcome      TEXT NOT NULL,
    notes        TEXT NOT NULL DEFAULT '',
    follow_up_on TEXT,
    at           TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS trk_aiq_call_org ON trk_aiq_call (org_id, at)`,
  `CREATE TABLE IF NOT EXISTS trk_aiq_visit (
    id            TEXT PRIMARY KEY,
    org_id        TEXT NOT NULL,
    reg_user_id   TEXT NOT NULL,
    inst_name     TEXT NOT NULL,
    inst_kind     TEXT NOT NULL DEFAULT 'school',
    city          TEXT NOT NULL DEFAULT '',
    contact_name  TEXT NOT NULL DEFAULT '',
    contact_phone TEXT NOT NULL DEFAULT '',
    status        TEXT NOT NULL DEFAULT 'planned',
    visit_on      TEXT,
    notes         TEXT NOT NULL DEFAULT '',
    added_by      TEXT NOT NULL,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS trk_aiq_visit_org ON trk_aiq_visit (org_id, reg_user_id)`,
];

let ready: Promise<void> | null = null;
export function runAiqOutreachMigrations(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await runTrackMigrations();
      await runAiqMigrations();
      for (const s of STATEMENTS) await tq(s);
    })().catch((err) => { ready = null; throw err; });
  }
  return ready;
}
const q = async (text: string, params: any[] = []) => { await runAiqOutreachMigrations(); return tq(text, params); };

/** Tests only. */
export function __resetAiqOutreach(): void { ready = null; }

const n = (v: unknown) => Number(v) || 0;
/** IST calendar day → the UTC instant it starts at (registrations store UTC ISO). */
const istDayStart = (day: string) => new Date(`${day}T00:00:00+05:30`).toISOString();
const istDayOf = (iso: string) => new Date(new Date(iso).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

export interface Caller { id: string; name: string }

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export async function summary(orgId: string, callers: Caller[], today = istToday()) {
  const since14 = istDayStart(addDays(today, -13));
  const [tot, byTrack, recent, refTotal, topRef, topInst, topState, funnel, visits, perCaller] = await Promise.all([
    q(`SELECT COUNT(*) AS n FROM aiq_registration`),
    q(`SELECT track, COUNT(*) AS n FROM aiq_registration GROUP BY track`),
    q(`SELECT created_at FROM aiq_registration WHERE created_at >= $1`, [since14]),
    q(`SELECT COUNT(*) AS n FROM aiq_registration WHERE referred_by IS NOT NULL AND referred_by <> ''`),
    q(`SELECT r.user_id, r.name, r.institution_name, r.city, r.state, r.track, f.joined, l.status, l.assigned_to
         FROM (SELECT referred_by AS uid, COUNT(*) AS joined FROM aiq_registration
                WHERE referred_by IS NOT NULL AND referred_by <> '' GROUP BY referred_by) f
         JOIN aiq_registration r ON r.user_id = f.uid
         LEFT JOIN trk_aiq_lead l ON l.org_id = $1 AND l.reg_user_id = r.user_id
        ORDER BY f.joined DESC, r.created_at ASC LIMIT 25`, [orgId]),
    q(`SELECT institution_name AS name, MAX(city) AS city, COUNT(*) AS n FROM aiq_registration
        WHERE institution_name <> '' GROUP BY institution_name ORDER BY n DESC LIMIT 15`),
    q(`SELECT state, COUNT(*) AS n FROM aiq_registration GROUP BY state ORDER BY n DESC LIMIT 10`),
    q(`SELECT COUNT(*) FILTER (WHERE calls > 0) AS called,
              COUNT(*) FILTER (WHERE status IN ('follow_up','volunteer')) AS reached,
              COUNT(*) FILTER (WHERE status = 'volunteer') AS volunteers,
              COUNT(*) FILTER (WHERE status = 'follow_up' AND follow_up_on <= $2) AS due
         FROM trk_aiq_lead WHERE org_id = $1`, [orgId, today]),
    q(`SELECT status, COUNT(*) AS n FROM trk_aiq_visit WHERE org_id = $1 GROUP BY status`, [orgId]),
    q(`SELECT c.caller_id,
              COUNT(*) AS calls,
              COUNT(*) FILTER (WHERE c.at >= $2) AS today,
              COUNT(*) FILTER (WHERE c.outcome = 'agreed') AS agreed
         FROM trk_aiq_call c WHERE c.org_id = $1 GROUP BY c.caller_id`, [orgId, istDayStart(today)]),
  ]);

  const days: string[] = [];
  for (let i = 13; i >= 0; i--) days.push(addDays(today, -i));
  const perDay = new Map(days.map((d) => [d, 0]));
  for (const row of recent.rows) {
    const d = istDayOf(row.created_at);
    if (perDay.has(d)) perDay.set(d, (perDay.get(d) || 0) + 1);
  }
  const total = n(tot.rows[0]?.n);
  const last7 = days.slice(-7).reduce((s, d) => s + (perDay.get(d) || 0), 0);

  const assignedCounts = await q(
    `SELECT assigned_to, COUNT(*) AS n,
            COUNT(*) FILTER (WHERE status IN ('new','retry')) AS open,
            COUNT(*) FILTER (WHERE status = 'follow_up' AND follow_up_on <= $2) AS due,
            COUNT(*) FILTER (WHERE status = 'volunteer') AS volunteers
       FROM trk_aiq_lead WHERE org_id = $1 AND assigned_to <> '' GROUP BY assigned_to`, [orgId, today]);
  const asg = new Map(assignedCounts.rows.map((r: any) => [r.assigned_to, r]));
  const pc = new Map(perCaller.rows.map((r: any) => [r.caller_id, r]));
  const callerName = new Map(callers.map((c) => [c.id, c.name]));
  const visitBy: Record<string, number> = {};
  for (const r of visits.rows) visitBy[r.status] = n(r.n);

  return {
    today,
    registrations: {
      total,
      today: perDay.get(today) || 0,
      yesterday: perDay.get(addDays(today, -1)) || 0,
      last7,
      referred: n(refTotal.rows[0]?.n),
      by_track: Object.fromEntries(byTrack.rows.map((r: any) => [r.track, n(r.n)])),
      daily: days.map((d) => ({ day: d, n: perDay.get(d) || 0 })),
    },
    top_referrers: topRef.rows.map((r: any) => ({
      user_id: r.user_id, name: r.name, institution: r.institution_name, city: r.city, state: r.state, track: r.track,
      joined: n(r.joined), status: r.status || 'new', caller: callerName.get(r.assigned_to) || '',
    })),
    top_institutions: topInst.rows.map((r: any) => ({ name: r.name, city: r.city || '', n: n(r.n) })),
    top_states: topState.rows.map((r: any) => ({ state: r.state || '—', n: n(r.n) })),
    funnel: {
      registered: total,
      called: n(funnel.rows[0]?.called),
      reached: n(funnel.rows[0]?.reached),
      volunteers: n(funnel.rows[0]?.volunteers),
      follow_ups_due: n(funnel.rows[0]?.due),
      visits: Object.values(visitBy).reduce((s, x) => s + x, 0),
      visits_done: (visitBy.visited || 0) + (visitBy.shared || 0) + (visitBy.registering || 0),
      registering: visitBy.registering || 0,
    },
    callers: callers.map((c) => {
      const a: any = asg.get(c.id) || {};
      const p: any = pc.get(c.id) || {};
      return {
        id: c.id, name: c.name,
        assigned: n(a.n), open: n(a.open), due: n(a.due), volunteers: n(a.volunteers),
        calls: n(p.calls), calls_today: n(p.today), agreed: n(p.agreed),
      };
    }),
  };
}

// ---------------------------------------------------------------------------
// Call list
// ---------------------------------------------------------------------------

export type LeadView = 'todo' | 'follow_up' | 'volunteers' | 'done' | 'all';
export const LEAD_VIEWS: LeadView[] = ['todo', 'follow_up', 'volunteers', 'done', 'all'];

const LEAD_SELECT = `
  SELECT r.user_id, r.name, r.phone, r.email, r.track, r.grade, r.institution_name, r.city, r.state, r.created_at,
         r.parent_name, r.ref_code,
         (SELECT COUNT(*) FROM aiq_registration f WHERE f.referred_by = r.user_id) AS joined,
         COALESCE(l.status, 'new') AS status, COALESCE(l.assigned_to, '') AS assigned_to, COALESCE(l.last_outcome, '') AS last_outcome,
         l.last_call_at, l.follow_up_on, COALESCE(l.calls, 0) AS calls,
         (SELECT COUNT(*) FROM trk_aiq_visit v WHERE v.org_id = $1 AND v.reg_user_id = r.user_id) AS visits
    FROM aiq_registration r
    LEFT JOIN trk_aiq_lead l ON l.org_id = $1 AND l.reg_user_id = r.user_id`;

function mapLead(r: any, callerName: Map<string, string>) {
  return {
    user_id: r.user_id, name: r.name, phone: r.phone, email: r.email, track: r.track, grade: r.grade,
    institution: r.institution_name, city: r.city, state: r.state, registered_at: r.created_at,
    parent_name: r.parent_name || '', ref_code: r.ref_code,
    joined: n(r.joined), visits: n(r.visits),
    status: r.status, assigned_to: r.assigned_to, caller: callerName.get(r.assigned_to) || '',
    last_outcome: r.last_outcome, last_call_at: r.last_call_at || null, follow_up_on: r.follow_up_on || null, calls: n(r.calls),
  };
}

export async function listLeads(orgId: string, opts: {
  view: LeadView; mineOnly: string | null; callerScope: string | null; search: string; track: string; state: string;
  limit: number; offset: number; callers: Caller[]; today?: string;
}) {
  const today = opts.today || istToday();
  const where: string[] = [];
  const params: any[] = [orgId];
  const p = (v: any) => { params.push(v); return `$${params.length}`; };
  if (opts.view === 'todo') where.push(`COALESCE(l.status, 'new') IN ('new','retry')`);
  else if (opts.view === 'follow_up') where.push(`l.status = 'follow_up'`);
  else if (opts.view === 'volunteers') where.push(`l.status = 'volunteer'`);
  else if (opts.view === 'done') where.push(`l.status IN ('closed','do_not_call')`);
  // A caller sees people nobody has taken yet, plus their own.
  if (opts.callerScope) where.push(`COALESCE(l.assigned_to, '') IN ('', ${p(opts.callerScope)})`);
  if (opts.mineOnly) where.push(`l.assigned_to = ${p(opts.mineOnly)}`);
  if (opts.track) where.push(`r.track = ${p(opts.track)}`);
  if (opts.state) where.push(`r.state = ${p(opts.state)}`);
  if (opts.search) {
    const s = p(`%${opts.search.toLowerCase()}%`);
    where.push(`(LOWER(r.name) LIKE ${s} OR r.phone LIKE ${s} OR LOWER(r.institution_name) LIKE ${s} OR LOWER(r.city) LIKE ${s})`);
  }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const order = opts.view === 'follow_up'
    ? 'l.follow_up_on ASC NULLS LAST, r.created_at DESC'
    : opts.view === 'todo'
      // People who already brought friends are the best volunteers: call them first. Retries after fresh ones.
      ? `CASE WHEN COALESCE(l.status,'new') = 'retry' THEN 1 ELSE 0 END, joined DESC, r.created_at DESC`
      : 'joined DESC, r.created_at DESC';
  const countSql = `SELECT COUNT(*) AS n FROM aiq_registration r LEFT JOIN trk_aiq_lead l ON l.org_id = $1 AND l.reg_user_id = r.user_id ${w}`;
  const [rows, count] = await Promise.all([
    q(`${LEAD_SELECT} ${w} ORDER BY ${order} LIMIT ${p(opts.limit)} OFFSET ${p(opts.offset)}`, params),
    q(countSql, params.slice(0, params.length - 2)),
  ]);
  const callerName = new Map(opts.callers.map((c) => [c.id, c.name]));
  return { total: n(count.rows[0]?.n), today, leads: rows.rows.map((r: any) => mapLead(r, callerName)) };
}

export async function getLead(orgId: string, userId: string, callers: Caller[]) {
  const r = await q(`${LEAD_SELECT} WHERE r.user_id = $2`, [orgId, userId]);
  if (!r.rows[0]) return null;
  const callerName = new Map(callers.map((c) => [c.id, c.name]));
  const [calls, visits, friends] = await Promise.all([
    q(`SELECT id, caller_name, outcome, notes, follow_up_on, at FROM trk_aiq_call WHERE org_id = $1 AND reg_user_id = $2 ORDER BY at DESC`, [orgId, userId]),
    listVisits(orgId, { regUserId: userId }),
    q(`SELECT name, institution_name, city, created_at FROM aiq_registration WHERE referred_by = $1 ORDER BY created_at DESC LIMIT 50`, [userId]),
  ]);
  return {
    lead: mapLead(r.rows[0], callerName),
    calls: calls.rows,
    visits,
    friends: friends.rows.map((f: any) => ({ name: f.name, institution: f.institution_name, city: f.city, at: f.created_at })),
  };
}

async function upsertLead(orgId: string, userId: string, fields: Record<string, any>) {
  const at = nowIso();
  const cols = Object.keys(fields);
  const params = [orgId, userId, at, ...cols.map((c) => fields[c])];
  await q(
    `INSERT INTO trk_aiq_lead (org_id, reg_user_id, updated_at${cols.map((c) => `, ${c}`).join('')})
     VALUES ($1, $2, $3${cols.map((_, i) => `, $${i + 4}`).join('')})
     ON CONFLICT (org_id, reg_user_id) DO UPDATE SET updated_at = EXCLUDED.updated_at${cols.map((c) => `, ${c} = EXCLUDED.${c}`).join('')}`,
    params,
  );
}

export async function leadRow(orgId: string, userId: string): Promise<{ assigned_to: string; status: string; calls: number } | null> {
  const r = await q(`SELECT assigned_to, status, calls FROM trk_aiq_lead WHERE org_id = $1 AND reg_user_id = $2`, [orgId, userId]);
  return r.rows[0] ? { assigned_to: r.rows[0].assigned_to, status: r.rows[0].status, calls: n(r.rows[0].calls) } : null;
}

export async function registrationExists(userId: string): Promise<boolean> {
  const r = await q(`SELECT 1 FROM aiq_registration WHERE user_id = $1`, [userId]);
  return r.rows.length > 0;
}

export async function logCall(orgId: string, input: {
  reg_user_id: string; caller: { id: string; name: string }; outcome: Outcome; notes: string; follow_up_on: string | null;
  /** false when a head makes the call: the person stays with their caller, or in the pool. */
  takeOver?: boolean;
}) {
  const existing = await leadRow(orgId, input.reg_user_id);
  const at = nowIso();
  const id = newId('aqc');
  await q(
    `INSERT INTO trk_aiq_call (id, org_id, reg_user_id, caller_id, caller_name, outcome, notes, follow_up_on, at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [id, orgId, input.reg_user_id, input.caller.id, input.caller.name, input.outcome, input.notes, input.follow_up_on, at],
  );
  const status = OUTCOMES[input.outcome].status;
  await upsertLead(orgId, input.reg_user_id, {
    // Whoever first calls takes the person, so two callers never ring the same student.
    assigned_to: existing?.assigned_to || (input.takeOver === false ? '' : input.caller.id),
    status,
    last_outcome: input.outcome,
    last_call_at: at,
    follow_up_on: status === 'follow_up' ? input.follow_up_on : null,
    calls: (existing?.calls || 0) + 1,
  });
  return { id, status };
}

export async function setLead(orgId: string, userId: string, fields: { assigned_to?: string; status?: string }) {
  await upsertLead(orgId, userId, fields);
}

/** Shares every registration nobody has taken yet equally among the callers, oldest first. */
export async function splitUnassigned(orgId: string, callerIds: string[]): Promise<number> {
  if (!callerIds.length) return 0;
  const at = nowIso();
  const k = callerIds.length;
  const arr = `ARRAY[${callerIds.map((_, i) => `$${i + 3}`).join(', ')}]::TEXT[]`;
  // People with no row yet.
  const a = await q(
    `INSERT INTO trk_aiq_lead (org_id, reg_user_id, assigned_to, status, calls, updated_at)
     SELECT $1, x.user_id, (${arr})[((x.rn - 1) % ${k}) + 1], 'new', 0, $2
       FROM (SELECT r.user_id, ROW_NUMBER() OVER (ORDER BY r.created_at, r.user_id) AS rn
               FROM aiq_registration r
              WHERE NOT EXISTS (SELECT 1 FROM trk_aiq_lead l WHERE l.org_id = $1 AND l.reg_user_id = r.user_id)) x
     ON CONFLICT (org_id, reg_user_id) DO NOTHING
     RETURNING reg_user_id`,
    [orgId, at, ...callerIds],
  );
  // Rows that exist but nobody owns (still open).
  const b = await q(
    `UPDATE trk_aiq_lead t SET assigned_to = (${arr})[((x.rn - 1) % ${k}) + 1], updated_at = $2
       FROM (SELECT reg_user_id, ROW_NUMBER() OVER (ORDER BY updated_at, reg_user_id) AS rn
               FROM trk_aiq_lead WHERE org_id = $1 AND assigned_to = '' AND status NOT IN ('closed','do_not_call')) x
      WHERE t.org_id = $1 AND t.reg_user_id = x.reg_user_id
     RETURNING t.reg_user_id`,
    [orgId, at, ...callerIds],
  );
  return a.rows.length + b.rows.length;
}

/** Hands a departing caller's open people back to the shared pool. */
export async function releaseCaller(orgId: string, callerId: string): Promise<number> {
  const r = await q(
    `UPDATE trk_aiq_lead SET assigned_to = '', updated_at = $3 WHERE org_id = $1 AND assigned_to = $2 AND status IN ('new','retry','follow_up') RETURNING reg_user_id`,
    [orgId, callerId, nowIso()],
  );
  return r.rows.length;
}

// ---------------------------------------------------------------------------
// Volunteers' school and college visits
// ---------------------------------------------------------------------------

export interface VisitInput {
  inst_name: string; inst_kind: 'school' | 'college' | 'coaching' | 'other'; city: string;
  contact_name: string; contact_phone: string; status: VisitStatus; visit_on: string | null; notes: string;
}

export async function listVisits(orgId: string, opts: { regUserId?: string; callerScope?: string | null } = {}) {
  const params: any[] = [orgId];
  const where = ['v.org_id = $1'];
  if (opts.regUserId) { params.push(opts.regUserId); where.push(`v.reg_user_id = $${params.length}`); }
  if (opts.callerScope) { params.push(opts.callerScope); where.push(`l.assigned_to = $${params.length}`); }
  const r = await q(
    `SELECT v.*, r.name AS volunteer_name, r.phone AS volunteer_phone,
            (SELECT COUNT(*) FROM aiq_registration x WHERE LOWER(x.institution_name) = LOWER(v.inst_name)) AS registrations
       FROM trk_aiq_visit v
       LEFT JOIN aiq_registration r ON r.user_id = v.reg_user_id
       LEFT JOIN trk_aiq_lead l ON l.org_id = v.org_id AND l.reg_user_id = v.reg_user_id
      WHERE ${where.join(' AND ')}
      ORDER BY v.updated_at DESC LIMIT 500`,
    params,
  );
  return r.rows.map((v: any) => ({
    id: v.id, reg_user_id: v.reg_user_id, volunteer_name: v.volunteer_name || '', volunteer_phone: v.volunteer_phone || '',
    inst_name: v.inst_name, inst_kind: v.inst_kind, city: v.city, contact_name: v.contact_name, contact_phone: v.contact_phone,
    status: v.status, visit_on: v.visit_on, notes: v.notes, registrations: n(v.registrations), updated_at: v.updated_at,
  }));
}

export async function getVisit(orgId: string, id: string): Promise<{ id: string; reg_user_id: string } | null> {
  const r = await q(`SELECT id, reg_user_id FROM trk_aiq_visit WHERE org_id = $1 AND id = $2`, [orgId, id]);
  return r.rows[0] || null;
}

export async function addVisit(orgId: string, regUserId: string, v: VisitInput, addedBy: string): Promise<string> {
  const id = newId('aqv');
  const at = nowIso();
  await q(
    `INSERT INTO trk_aiq_visit (id, org_id, reg_user_id, inst_name, inst_kind, city, contact_name, contact_phone, status, visit_on, notes, added_by, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13)`,
    [id, orgId, regUserId, v.inst_name, v.inst_kind, v.city, v.contact_name, v.contact_phone, v.status, v.visit_on, v.notes, addedBy, at],
  );
  return id;
}

export async function updateVisit(orgId: string, id: string, v: Partial<VisitInput>) {
  const cols = Object.keys(v) as (keyof VisitInput)[];
  if (!cols.length) return;
  const params: any[] = [orgId, id, nowIso(), ...cols.map((c) => v[c])];
  await q(`UPDATE trk_aiq_visit SET updated_at = $3${cols.map((c, i) => `, ${c} = $${i + 4}`).join('')} WHERE org_id = $1 AND id = $2`, params);
}

export async function deleteVisit(orgId: string, id: string) {
  await q(`DELETE FROM trk_aiq_visit WHERE org_id = $1 AND id = $2`, [orgId, id]);
}

/** Rows for the head's CSV: every volunteer with their referrals and visits. */
export async function exportRows(orgId: string, callers: Caller[]) {
  const callerName = new Map(callers.map((c) => [c.id, c.name]));
  const r = await q(`${LEAD_SELECT} WHERE l.status = 'volunteer' OR l.calls > 0 ORDER BY joined DESC, r.created_at`, [orgId]);
  return r.rows.map((x: any) => mapLead(x, callerName));
}

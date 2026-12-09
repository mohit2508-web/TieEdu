import { loadDb } from '../data/db';
import { getPool } from '../db/client';
import { placementCan } from './permissions';
import type { PlacementAuthority } from './access';
import { withCollege, type TenantQuery } from './tenant';
import { StudentsError, studentScopeOf } from './students';
import { inScope, loadFacts } from './companies';
import { matchStudent, requirementsOf } from './match';
import { SKILL_BY_ID } from './skills';
import { decryptPii } from './pii';

/**
 * Drive Room, part two (TPO_PLACEMENT_CLOUD_PLAN.md P4b, wave-3 items 1–2):
 *  - the student's side: my campus drives, one-click apply / not interested,
 *    and a sprint built from my own gaps for that company;
 *  - notices with read receipts (in-app; "I have read this" when asked);
 *  - company-format exports: an officer asks, the TPO Head approves (a Head's
 *    own request is approved at once), the file carries a watermark, the link
 *    works for 10 minutes, contact columns need contact-details permission
 *    on both sides, and every download is logged.
 */

const todayIso = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const asDate = (d: any) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const parse = <T>(v: unknown, f: T): T => (v == null ? f : typeof v === 'string' ? (JSON.parse(v) as T) : (v as T));

// ---------------------------------------------------------------------------
// Student side
// ---------------------------------------------------------------------------

/** Which college roster row is this account? Link first, then a unique email match. */
export async function studentIdentity(userId: string, db: any = loadDb()): Promise<{ collegeId: string; roll: string } | null> {
  const l = await getPool().query(`SELECT college_id, roll_no FROM placement_student_link WHERE user_id = $1 LIMIT 1`, [userId]);
  if (l.rows?.[0]) return { collegeId: l.rows[0].college_id, roll: l.rows[0].roll_no };
  const email = String((db.users || []).find((u: any) => u.id === userId)?.email || '').toLowerCase();
  if (!email) return null;
  const r = await getPool().query(
    `SELECT college_id, roll_no FROM placement_student WHERE lower(email) = $1 OR lower(email_personal) = $1 LIMIT 2`,
    [email]
  );
  return r.rows?.length === 1 ? { collegeId: r.rows[0].college_id, roll: r.rows[0].roll_no } : null;
}

const taskFor = (skill: string): { label: string; href: string } => {
  if (skill === 'interview') return { label: 'Practise a mock interview', href: '/mock-interview' };
  if (skill === 'spoken') return { label: 'Practise with the English coach', href: '/english-coach' };
  const slug = skill === 'lang' ? 'java' : SKILL_BY_ID.get(skill)?.tests?.[0];
  return slug ? { label: `Take the ${SKILL_BY_ID.get(skill)?.name || 'skill'} test`, href: `/skill-test/${slug}` } : { label: 'Practise this skill', href: '/skill-test' };
};

export async function studentDrives(userId: string) {
  const me = await studentIdentity(userId);
  if (!me) return { linked: false, drives: [] };
  return withCollege(me.collegeId, async (q) => {
    const r = await q(
      `SELECT d.*, c.registration, c.outcome, c.round_reached, c.blocked_reason, c.offer_ctc
         FROM pc_drive_candidate c JOIN pc_drive d ON d.id = c.drive_id
        WHERE c.college_id = $1 AND c.roll_no = $2 AND d.status <> 'cancelled' AND (d.drive_date IS NULL OR d.drive_date >= $3::date - 30)
        ORDER BY d.drive_date ASC NULLS LAST`,
      [me.collegeId, me.roll, todayIso()]
    );
    const facts = (await loadFacts(q, me.collegeId)).find((f) => f.roll_no === me.roll);
    const ids = r.rows.map((x: any) => x.id);
    const notices = ids.length
      ? await q(
          `SELECT n.*, rd.read_at, rd.ack_at FROM pc_notice n
             LEFT JOIN pc_notice_read rd ON rd.college_id = n.college_id AND rd.notice_id = n.id AND rd.roll_no = $2
            WHERE n.college_id = $1 AND n.drive_id = ANY($3::text[]) ORDER BY n.created_at DESC`,
          [me.collegeId, me.roll, ids]
        )
      : { rows: [] as any[] };
    const today = todayIso();
    const drives = r.rows.map((d: any) => {
      const eligibility = parse(d.eligibility, {} as any);
      const reqs = requirementsOf(parse(d.requirements, []));
      const m = facts ? matchStudent(facts, eligibility, reqs) : null;
      const registerBy = asDate(d.register_by);
      const canRespond = d.status === 'open' && !d.blocked_reason && d.outcome === 'pending' && (!registerBy || today <= registerBy);
      const mine = (n: any) =>
        n.audience === 'eligible' ? !d.blocked_reason : n.audience === 'registered' ? d.registration === 'registered' : Number(d.round_reached) >= 1 && ['pending', 'selected'].includes(d.outcome);
      return {
        id: d.id,
        company: d.company,
        role: d.role,
        ctc_lpa: d.ctc_lpa == null ? null : Number(d.ctc_lpa),
        drive_date: asDate(d.drive_date),
        register_by: registerBy,
        rounds: parse<string[]>(d.rounds, []),
        status: d.status,
        registration: d.registration,
        outcome: d.outcome,
        round_reached: Number(d.round_reached),
        blocked_reason: d.blocked_reason,
        offer_ctc: d.offer_ctc == null ? null : Number(d.offer_ctc),
        can_respond: canRespond,
        band: m?.band ?? null,
        sprint: (m?.gaps || []).slice(0, 5).map((g) => ({ skill: g.skill, name: g.name, have: g.have, need: g.need, must: g.must, ...taskFor(g.skill) })),
        notices: notices.rows
          .filter((n: any) => n.drive_id === d.id && mine(n))
          .map((n: any) => ({ id: n.id, title: n.title, body: n.body, needs_ack: n.needs_ack, created_at: n.created_at, read: !!n.read_at, acked: !!n.ack_at })),
      };
    });
    return { linked: true, drives };
  });
}

export async function studentRespond(userId: string, driveId: string, interested: unknown) {
  const me = await studentIdentity(userId);
  if (!me) throw new StudentsError(404, 'Your account is not linked to a college roster');
  return withCollege(me.collegeId, async (q) => {
    const r = await q(
      `SELECT d.status, d.register_by, c.blocked_reason, c.outcome FROM pc_drive_candidate c JOIN pc_drive d ON d.id = c.drive_id
        WHERE c.college_id = $1 AND c.drive_id = $2 AND c.roll_no = $3`,
      [me.collegeId, String(driveId).slice(0, 80), me.roll]
    );
    const row = r.rows[0];
    if (!row) throw new StudentsError(404, 'This drive is not open to you');
    if (row.status !== 'open') throw new StudentsError(409, 'Registration for this drive is closed');
    if (row.blocked_reason) throw new StudentsError(409, row.blocked_reason);
    if (row.outcome !== 'pending') throw new StudentsError(409, 'Your result for this drive is already recorded');
    const by = asDate(row.register_by);
    if (by && todayIso() > by) throw new StudentsError(409, `Registration closed on ${by}`);
    const reg = interested === true ? 'registered' : 'declined';
    await q(`UPDATE pc_drive_candidate SET registration = $4, updated_by = $5, updated_at = NOW() WHERE college_id = $1 AND drive_id = $2 AND roll_no = $3`, [
      me.collegeId,
      driveId,
      me.roll,
      reg,
      `student:${userId}`,
    ]);
    await q(`INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,'pc_drive_candidate',$2,'registration',$3,$4,'Student response')`, [
      me.collegeId,
      driveId,
      `${me.roll}:${reg}`,
      `student:${userId}`,
    ]);
    return { registration: reg };
  });
}

export async function studentNotice(userId: string, noticeId: string, ack: boolean) {
  const me = await studentIdentity(userId);
  if (!me) throw new StudentsError(404, 'Your account is not linked to a college roster');
  return withCollege(me.collegeId, async (q) => {
    // Only a student in the notice's audience can mark it read (same rule as who sees it).
    const n = await q(
      `SELECT n.id FROM pc_notice n JOIN pc_drive_candidate c ON c.college_id = n.college_id AND c.drive_id = n.drive_id AND c.roll_no = $3
        WHERE n.college_id = $1 AND n.id = $2 AND (
          (n.audience = 'eligible' AND ${audienceSql('eligible')}) OR
          (n.audience = 'registered' AND ${audienceSql('registered')}) OR
          (n.audience = 'shortlisted' AND ${audienceSql('shortlisted')}))`,
      [me.collegeId, String(noticeId).slice(0, 80), me.roll]
    );
    if (!n.rows[0]) throw new StudentsError(404, 'Notice not found');
    await q(
      `INSERT INTO pc_notice_read (college_id, notice_id, roll_no, ack_at) VALUES ($1,$2,$3, CASE WHEN $4 THEN NOW() ELSE NULL END)
       ON CONFLICT (college_id, notice_id, roll_no) DO UPDATE SET ack_at = COALESCE(pc_notice_read.ack_at, EXCLUDED.ack_at)`,
      [me.collegeId, noticeId, me.roll, ack]
    );
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Notices (TPO)
// ---------------------------------------------------------------------------

const audienceSql = (aud: string) =>
  aud === 'eligible'
    ? `c.blocked_reason IS NULL`
    : aud === 'registered'
      ? `c.registration = 'registered'`
      : `c.round_reached >= 1 AND c.outcome IN ('pending','selected')`;

export async function createNotice(auth: PlacementAuthority, driveId: string, body: any) {
  const collegeId = auth.collegeId!;
  const audience = String(body?.audience || '');
  if (!['eligible', 'registered', 'shortlisted'].includes(audience)) throw new StudentsError(400, 'Audience must be eligible, registered or shortlisted');
  const title = String(body?.title || '').trim().slice(0, 140);
  const text = String(body?.body || '').trim().slice(0, 2000);
  if (!title || !text) throw new StudentsError(400, 'Title and message are required');
  return withCollege(collegeId, async (q) => {
    const d = await q(`SELECT id FROM pc_drive WHERE college_id = $1 AND id = $2`, [collegeId, String(driveId).slice(0, 80)]);
    if (!d.rows[0]) throw new StudentsError(404, 'Drive not found');
    const n = await q(
      `INSERT INTO pc_notice (college_id, drive_id, audience, title, body, needs_ack, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [collegeId, driveId, audience, title, text, body?.needs_ack !== false, auth.userId]
    );
    const size = await q(`SELECT COUNT(*)::int AS n FROM pc_drive_candidate c WHERE c.college_id = $1 AND c.drive_id = $2 AND ${audienceSql(audience)}`, [collegeId, driveId]);
    await q(`INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,'pc_notice',$2,'sent',$3,$4,'Drive notice')`, [
      collegeId,
      n.rows[0].id,
      JSON.stringify({ audience, title, to: size.rows[0].n }),
      auth.userId,
    ]);
    return { id: n.rows[0].id, recipients: Number(size.rows[0].n) };
  });
}

export async function listNotices(auth: PlacementAuthority, driveId: string) {
  const collegeId = auth.collegeId!;
  const scope = studentScopeOf(auth);
  const named = placementCan(auth, 'placement.students.read') && scope.kind !== 'none';
  return withCollege(collegeId, async (q) => {
    // Another college's drive id answers the same as a made-up one.
    const d = await q(`SELECT 1 FROM pc_drive WHERE college_id = $1 AND id = $2`, [collegeId, String(driveId).slice(0, 80)]);
    if (!d.rows[0]) throw new StudentsError(404, 'Drive not found');
    const ns = await q(`SELECT * FROM pc_notice WHERE college_id = $1 AND drive_id = $2 ORDER BY created_at DESC`, [collegeId, String(driveId).slice(0, 80)]);
    const facts = named ? new Map((await loadFacts(q, collegeId)).map((f) => [f.roll_no, f])) : null;
    const out = [];
    for (const n of ns.rows) {
      const rows = await q(
        `SELECT c.roll_no, rd.read_at, rd.ack_at FROM pc_drive_candidate c
           LEFT JOIN pc_notice_read rd ON rd.college_id = c.college_id AND rd.notice_id = $3 AND rd.roll_no = c.roll_no
          WHERE c.college_id = $1 AND c.drive_id = $2 AND ${audienceSql(n.audience)}`,
        [collegeId, driveId, n.id]
      );
      const unread = rows.rows.filter((x: any) => !x.read_at);
      const unacked = rows.rows.filter((x: any) => x.read_at && !x.ack_at);
      const names = (list: any[]) =>
        facts
          ? list
              .map((x) => facts.get(x.roll_no))
              .filter((f): f is NonNullable<typeof f> => !!f && inScope(scope, f, auth.userId))
              .slice(0, 200)
              .map((f) => ({ roll_no: f.roll_no, name: f.name }))
          : null;
      out.push({
        id: n.id,
        title: n.title,
        body: n.body,
        audience: n.audience,
        needs_ack: n.needs_ack,
        created_at: n.created_at,
        recipients: rows.rows.length,
        read: rows.rows.length - unread.length,
        acked: rows.rows.filter((x: any) => x.ack_at).length,
        not_read: names(unread),
        not_acked: n.needs_ack ? names(unacked) : null,
      });
    }
    return { notices: out };
  });
}

// ---------------------------------------------------------------------------
// Exports (company format, Head approval, watermark)
// ---------------------------------------------------------------------------

export const EXPORT_COLUMNS: Record<string, { label: string; pii?: boolean }> = {
  roll_no: { label: 'Roll number' },
  name: { label: 'Name' },
  branch: { label: 'Branch' },
  course: { label: 'Course' },
  admission_year: { label: 'Batch' },
  gender: { label: 'Gender' },
  cgpa: { label: 'CGPA' },
  pct_10: { label: '10th %' },
  pct_12: { label: '12th %' },
  backlogs: { label: 'Live backlogs' },
  email: { label: 'College email', pii: true },
  email_personal: { label: 'Personal email', pii: true },
  mobile: { label: 'Mobile', pii: true },
  band: { label: 'Readiness band' },
  round: { label: 'Round reached' },
  result: { label: 'Result' },
};
export const EXPORT_TTL_MS = 10 * 60 * 1000;
const canApprove = (auth: PlacementAuthority) => placementCan(auth, 'placement.nudges.approve');

/** CSV cell: quoted, and a leading = + - @ (formula injection) neutralised. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export async function exportTemplate(auth: PlacementAuthority, driveId: string) {
  const collegeId = auth.collegeId!;
  return withCollege(collegeId, async (q) => {
    const d = await q(`SELECT company FROM pc_drive WHERE college_id = $1 AND id = $2`, [collegeId, String(driveId).slice(0, 80)]);
    if (!d.rows[0]) throw new StudentsError(404, 'Drive not found');
    const t = await q(`SELECT columns FROM pc_export_template WHERE college_id = $1 AND lower(company) = lower($2)`, [collegeId, d.rows[0].company]);
    const ex = await q(
      `SELECT id, audience, columns, purpose, requested_by, status, decided_by, decided_at, expires_at, downloads, created_at
         FROM pc_export WHERE college_id = $1 AND drive_id = $2 ORDER BY created_at DESC LIMIT 20`,
      [collegeId, driveId]
    );
    return {
      columns: Object.entries(EXPORT_COLUMNS).map(([id, c]) => ({ id, label: c.label, pii: !!c.pii })),
      template: t.rows[0] ? parse<string[]>(t.rows[0].columns, []) : ['roll_no', 'name', 'branch', 'cgpa', 'pct_10', 'pct_12', 'backlogs'],
      can_pii: placementCan(auth, 'placement.students.pii'),
      can_approve: canApprove(auth),
      exports: ex.rows.map((e: any) => ({ ...e, columns: parse(e.columns, []), mine: e.requested_by === auth.userId })),
    };
  });
}

export async function requestExport(auth: PlacementAuthority, driveId: string, body: any) {
  const collegeId = auth.collegeId!;
  const audience = String(body?.audience || 'registered');
  if (!['eligible', 'registered', 'shortlisted', 'selected'].includes(audience)) throw new StudentsError(400, 'Audience must be eligible, registered, shortlisted or selected');
  const columns = (Array.isArray(body?.columns) ? body.columns : []).map(String).filter((c: string) => c in EXPORT_COLUMNS);
  if (!columns.length) throw new StudentsError(400, 'Choose at least one column');
  if (columns.some((c: string) => EXPORT_COLUMNS[c].pii) && !placementCan(auth, 'placement.students.pii')) {
    throw new StudentsError(403, 'Contact columns need permission to see contact details');
  }
  const purpose = String(body?.purpose || '').trim().slice(0, 200);
  if (purpose.length < 5) throw new StudentsError(400, 'Say what the file is for (e.g. "Shortlist for Infosys HR")');
  return withCollege(collegeId, async (q) => {
    const d = await q(`SELECT company FROM pc_drive WHERE college_id = $1 AND id = $2`, [collegeId, String(driveId).slice(0, 80)]);
    if (!d.rows[0]) throw new StudentsError(404, 'Drive not found');
    const auto = canApprove(auth);
    const e = await q(
      `INSERT INTO pc_export (college_id, drive_id, audience, columns, purpose, requested_by, status, decided_by, decided_at, expires_at)
       VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10) RETURNING id, status, expires_at`,
      [collegeId, driveId, audience, JSON.stringify(columns), purpose, auth.userId, auto ? 'approved' : 'pending', auto ? auth.userId : null, auto ? new Date().toISOString() : null, auto ? new Date(Date.now() + EXPORT_TTL_MS).toISOString() : null]
    );
    await q(
      `INSERT INTO pc_export_template (college_id, company, columns) VALUES ($1,$2,$3::jsonb)
       ON CONFLICT (college_id, company) DO UPDATE SET columns = EXCLUDED.columns, updated_at = NOW()`,
      [collegeId, d.rows[0].company, JSON.stringify(columns)]
    );
    await q(`INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,'pc_export',$2,'requested',$3,$4,$5)`, [
      collegeId,
      e.rows[0].id,
      JSON.stringify({ audience, columns, auto }),
      auth.userId,
      purpose,
    ]);
    return e.rows[0];
  });
}

export async function pendingExports(auth: PlacementAuthority) {
  const collegeId = auth.collegeId!;
  if (!canApprove(auth)) return { exports: [] };
  return withCollege(collegeId, async (q) => {
    const r = await q(
      `SELECT e.id, e.audience, e.columns, e.purpose, e.requested_by, e.created_at, d.company, d.role, d.id AS drive_id
         FROM pc_export e JOIN pc_drive d ON d.id = e.drive_id
        WHERE e.college_id = $1 AND e.status = 'pending' ORDER BY e.created_at ASC`,
      [collegeId]
    );
    const who = await q(`SELECT user_id, name, email FROM placement_access WHERE college_id = $1`, [collegeId]);
    const name = new Map(who.rows.map((w: any) => [w.user_id, w.name || w.email]));
    return { exports: r.rows.map((e: any) => ({ ...e, columns: parse(e.columns, []), requested_by_name: name.get(e.requested_by) || 'Staff' })) };
  });
}

export async function decideExport(auth: PlacementAuthority, exportId: string, approve: boolean) {
  const collegeId = auth.collegeId!;
  if (!canApprove(auth)) throw new StudentsError(403, 'Only the TPO Head approves exports');
  return withCollege(collegeId, async (q) => {
    const e = await q(`SELECT * FROM pc_export WHERE college_id = $1 AND id = $2`, [collegeId, String(exportId).slice(0, 80)]);
    const row = e.rows[0];
    if (!row) throw new StudentsError(404, 'Export not found');
    if (row.status !== 'pending') throw new StudentsError(409, `Already ${row.status}`);
    const cols = parse<string[]>(row.columns, []);
    if (approve && cols.some((c) => EXPORT_COLUMNS[c]?.pii) && !placementCan(auth, 'placement.students.pii')) {
      throw new StudentsError(403, 'Approving contact columns needs permission to see contact details');
    }
    await q(`UPDATE pc_export SET status = $3, decided_by = $4, decided_at = NOW(), expires_at = $5 WHERE college_id = $1 AND id = $2`, [
      collegeId,
      exportId,
      approve ? 'approved' : 'rejected',
      auth.userId,
      approve ? new Date(Date.now() + EXPORT_TTL_MS).toISOString() : null,
    ]);
    await q(`INSERT INTO placement_audit (college_id, table_name, record_id, field, new_value, changed_by, reason) VALUES ($1,'pc_export',$2,'decision',$3,$4,'Export decision')`, [
      collegeId,
      exportId,
      approve ? 'approved' : 'rejected',
      auth.userId,
    ]);
    return { status: approve ? 'approved' : 'rejected' };
  });
}

export async function downloadExport(auth: PlacementAuthority, exportId: string, now: number = Date.now()) {
  const collegeId = auth.collegeId!;
  return withCollege(collegeId, async (q) => {
    const e = await q(`SELECT * FROM pc_export WHERE college_id = $1 AND id = $2`, [collegeId, String(exportId).slice(0, 80)]);
    const row = e.rows[0];
    if (!row) throw new StudentsError(404, 'Export not found');
    if (row.requested_by !== auth.userId) throw new StudentsError(403, 'Only the person who asked for this file can download it');
    if (row.status !== 'approved') throw new StudentsError(409, row.status === 'pending' ? 'Waiting for the TPO Head to approve' : 'This export was not approved');
    if (!row.expires_at || new Date(row.expires_at).getTime() < now) throw new StudentsError(410, 'The link has expired (10 minutes). Ask again.');
    const cols = parse<string[]>(row.columns, []);
    const d = await q(`SELECT * FROM pc_drive WHERE college_id = $1 AND id = $2`, [collegeId, row.drive_id]);
    const drive = d.rows[0];
    const cands = await q(
      `SELECT c.*, s.name, s.branch, s.course, s.admission_year, s.gender, s.email, s.email_personal, s.mobile
         FROM pc_drive_candidate c JOIN placement_student s ON s.college_id = c.college_id AND s.roll_no = c.roll_no
        WHERE c.college_id = $1 AND c.drive_id = $2 AND ${row.audience === 'selected' ? `c.outcome = 'selected'` : audienceSql(row.audience)}
        ORDER BY s.roll_no`,
      [collegeId, row.drive_id]
    );
    const facts = new Map((await loadFacts(q, collegeId)).map((f) => [f.roll_no, f]));
    const reqs = requirementsOf(parse(drive.requirements, []));
    const elig = parse(drive.eligibility, {} as any);
    const rounds = parse<string[]>(drive.rounds, []);
    const who = await q(`SELECT user_id, name, email FROM placement_access WHERE college_id = $1 AND user_id = ANY($2::text[])`, [collegeId, [row.requested_by, row.decided_by].filter(Boolean)]);
    const nm = new Map(who.rows.map((w: any) => [w.user_id, w.name || w.email]));
    const stamp = new Date(now + 5.5 * 3600_000).toISOString().replace('T', ' ').slice(0, 16);
    const value = (c: any, col: string) => {
      const f = facts.get(c.roll_no);
      switch (col) {
        case 'cgpa':
          return f?.cgpa ?? '';
        case 'pct_10':
          return f?.pct_10 ?? '';
        case 'pct_12':
          return f?.pct_12 ?? '';
        case 'backlogs':
          return f?.backlogs ?? '';
        case 'mobile':
          return decryptPii(c.mobile) ?? '';
        case 'band':
          return f ? matchStudent(f, elig, reqs).band.replace('_', ' ') : '';
        case 'round':
          return c.round_reached ? rounds[c.round_reached - 1] || c.round_reached : '';
        case 'result':
          return c.outcome === 'pending' ? (c.registration === 'registered' ? 'In process' : c.registration) : c.outcome;
        default:
          return c[col] ?? '';
      }
    };
    const lines = [
      `# TiEEdu Placement Cloud export · ${drive.company} · ${drive.role} · ${row.audience} students · ${cands.rows.length} rows`,
      `# Requested by ${nm.get(row.requested_by) || row.requested_by}, approved by ${nm.get(row.decided_by) || row.decided_by}, ${stamp} IST · ref ${row.id}`,
      `# Confidential: for "${row.purpose}" only. Do not forward.`,
      cols.map((c) => csvCell(EXPORT_COLUMNS[c].label)).join(','),
      ...cands.rows.map((c: any) => cols.map((col) => csvCell(value(c, col))).join(',')),
    ];
    await q(`UPDATE pc_export SET downloads = downloads + 1 WHERE college_id = $1 AND id = $2`, [collegeId, row.id]);
    await q(`INSERT INTO placement_view_log (college_id, user_id, roll_no, kind, field) VALUES ($1,$2,NULL,'export',$3)`, [collegeId, auth.userId, `export:${row.id}:${cands.rows.length}`]);
    const safe = String(drive.company).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return { filename: `${safe}-${row.audience}-${asDate(drive.drive_date) || 'drive'}.csv`, csv: lines.join('\r\n') + '\r\n', rows: cands.rows.length };
  });
}

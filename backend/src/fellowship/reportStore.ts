import { getPool } from '../db/client';
import { HqAuthority } from './access';
import { HqError } from './store';
import { inCollegeScope } from './rules';
import { istDay } from './delivery';
import { stats } from './deliveryStore';
import { releasedScores } from './gradingStore';
import { outcomeTotals } from './demand';
import { GRADE_LABEL, TRACK_LABEL } from './certify';

/**
 * Fellowship HQ phase 8 — reports (FELLOWSHIP_PORTAL_PLAN.md §4.15).
 * College reports carry totals for the batch only: no names, no roll numbers,
 * no individual scores (the owner's rule for college reports). The national
 * export is for HQ.
 */

type Q = { query: (text: string, params?: any[]) => Promise<any> };
const day = (v: any): string | null => (!v ? null : typeof v === 'string' ? v.slice(0, 10) : new Date(new Date(v).getTime() - new Date(v).getTimezoneOffset() * 60_000).toISOString().slice(0, 10));
const r1 = (x: number) => Math.round(x * 10) / 10;
const avg = (xs: number[]) => (xs.length ? r1(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

async function programmeFor(c: Q, actor: HqAuthority, id: string) {
  const r = await c.query(`SELECT p.*, pc.name AS college_name FROM fellow_programme p LEFT JOIN placement_college pc ON pc.college_id=p.college_id WHERE p.programme_id=$1`, [id]);
  if (!r.rows?.length || !inCollegeScope(actor, r.rows[0].college_id)) throw new HqError(404, 'Programme not found');
  return r.rows[0];
}

/** Totals for one college's batch. */
export async function batchTotals(c: Q, p: any) {
  const pid = p.programme_id;
  const one = async (sql: string, params: any[] = [pid]) => Number((await c.query(sql, params)).rows[0].n);
  const st = await stats(c, p, null);
  const tracks = (await c.query(`SELECT track, COUNT(*) AS n FROM fellow_placement WHERE programme_id=$1 GROUP BY track`, [pid])).rows || [];
  const ms = (await c.query(`SELECT track, COUNT(*) FILTER (WHERE released_at IS NOT NULL) AS released, COUNT(*) AS total FROM fellow_milestone WHERE programme_id=$1 GROUP BY track`, [pid])).rows || [];
  const avgScores: number[] = [];
  for (const s of st) {
    const sc = await releasedScores(c, s.enrol_id);
    if (sc.length) avgScores.push(sc.reduce((a, b) => a + b, 0) / sc.length);
  }
  const certs = (await c.query(`SELECT track, grade, COUNT(*) AS n FROM fellow_certificate WHERE programme_id=$1 AND status='active' GROUP BY track, grade`, [pid])).rows || [];
  const agentsPassed = await one(`SELECT COUNT(DISTINCT enrol_id) AS n FROM fellow_agent_run WHERE programme_id=$1 AND status='done' AND mode IN ('graded','regression') AND (summary->>'pass')::boolean IS TRUE`);
  const today = istDay();
  return {
    as_of: today,
    listed: await one(`SELECT COUNT(*) AS n FROM fellow_enrolment WHERE programme_id=$1 AND status <> 'withdrawn'`),
    registered: await one(`SELECT COUNT(*) AS n FROM fellow_enrolment WHERE programme_id=$1 AND status='registered'`),
    tested: await one(`SELECT COUNT(DISTINCT enrol_id) AS n FROM fellow_attempt WHERE programme_id=$1 AND status IN ('submitted','auto_submitted')`),
    tracks: Object.fromEntries(tracks.map((t: any) => [t.track, Number(t.n)])),
    attendance_avg_pct: avg(st.map((s) => s.attendance_pct)),
    hours_avg: avg(st.map((s) => s.hours)),
    in_lab_today: st.filter((s) => s.today.in_at).length,
    absent_2_days_plus: st.filter((s) => s.absent_streak >= 2).length,
    on_track_for_bar: st.filter((s) => s.bar.on_track).length,
    milestones: ms.map((m: any) => ({ track: m.track, released: Number(m.released), total: Number(m.total) })),
    milestone_avg: avg(avgScores),
    agents_passed_students: agentsPassed,
    certified: certs.reduce((a: number, r: any) => a + Number(r.n), 0),
    certified_by_grade: certs.reduce((o: any, r: any) => ({ ...o, [r.grade]: (o[r.grade] || 0) + Number(r.n) }), {} as Record<string, number>),
    open_tickets: await one(`SELECT COUNT(*) AS n FROM fellow_ticket WHERE programme_id=$1 AND status IN ('open','waiting')`),
  };
}

export async function weeklyReport(actor: HqAuthority, pid: string) {
  const c = getPool();
  const p = await programmeFor(c, actor, pid);
  return { college: p.college_name, cohort: p.cohort_label, stage: p.stage, lab_start: day(p.lab_start), lab_end: day(p.lab_end), totals: await batchTotals(c, p) };
}

export async function weeklyReportPdf(actor: HqAuthority, pid: string) {
  const r = await weeklyReport(actor, pid);
  const { buildWeeklyPdf } = await import('./opsPdf');
  return { pdf: await buildWeeklyPdf(r, TRACK_LABEL), filename: `Fellowship-weekly-${String(r.college || 'college').replace(/[^A-Za-z0-9]+/g, '-')}-${r.totals.as_of}.pdf` };
}

export async function outcomeReport(actor: HqAuthority, pid: string) {
  const c = getPool();
  const p = await programmeFor(c, actor, pid);
  const certs = (await c.query(`SELECT track, grade, COUNT(*) AS n FROM fellow_certificate WHERE programme_id=$1 AND status='active' GROUP BY track, grade`, [pid])).rows || [];
  const certified = certs.reduce((a: number, r: any) => a + Number(r.n), 0);
  const oc = (await c.query(`SELECT enrol_id, kind, ctc_band, gig_value_inr, status FROM fellow_outcome WHERE programme_id=$1`, [pid])).rows || [];
  const totals = outcomeTotals(oc.map((o: any) => ({ enrol_id: o.enrol_id, kind: o.kind, ctc_band: o.ctc_band, gig_value_inr: o.gig_value_inr === null ? null : Number(o.gig_value_inr), confirmed: o.status === 'confirmed' })), certified, false);
  const registered = Number((await c.query(`SELECT COUNT(*) AS n FROM fellow_enrolment WHERE programme_id=$1 AND status='registered'`, [pid])).rows[0].n);
  return {
    college: p.college_name,
    cohort: p.cohort_label,
    lab_end: day(p.lab_end),
    registered,
    certified_by: certs.map((r: any) => ({ track: TRACK_LABEL[r.track] || r.track, grade: GRADE_LABEL[r.grade as keyof typeof GRADE_LABEL] || r.grade, n: Number(r.n) })),
    totals,
    note: 'Counts are students. Outcomes count only once the student confirmed them. Pay is recorded in bands.',
  };
}

export async function outcomeReportPdf(actor: HqAuthority, pid: string) {
  const r = await outcomeReport(actor, pid);
  const { buildOutcomePdf } = await import('./opsPdf');
  return { pdf: await buildOutcomePdf(r), filename: `Fellowship-outcomes-${String(r.college || 'college').replace(/[^A-Za-z0-9]+/g, '-')}.pdf` };
}

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  // Formula injection: a cell starting with = + - @ is opened as a formula by spreadsheets.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export const toCsv = (header: string[], rows: unknown[][]) => [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n') + '\n';

/** One row per college programme: delivery, certification, money and support at a glance. */
export async function nationalCsv(actor: HqAuthority) {
  const c = getPool();
  const ps = (await c.query(`SELECT p.*, pc.name AS college_name FROM fellow_programme p LEFT JOIN placement_college pc ON pc.college_id=p.college_id WHERE p.stage <> 'cancelled' ORDER BY pc.name, p.cohort_label`)).rows || [];
  const rows: unknown[][] = [];
  for (const p of ps.filter((x: any) => inCollegeScope(actor, x.college_id))) {
    const t = await batchTotals(c, p);
    const money = (await c.query(
      `SELECT COALESCE(SUM(i.amount_inr) FILTER (WHERE i.status NOT IN ('draft','cancelled')),0) AS invoiced,
              COALESCE((SELECT SUM(pm.amount_inr) FROM fellow_payment pm JOIN fellow_invoice i2 ON i2.invoice_id=pm.invoice_id WHERE i2.programme_id=$1),0) AS received
         FROM fellow_invoice i WHERE i.programme_id=$1`,
      [p.programme_id]
    )).rows[0];
    const overdueT = Number((await c.query(`SELECT COUNT(*) AS n FROM fellow_ticket WHERE programme_id=$1 AND status='open' AND sla_due_at < NOW()`, [p.programme_id])).rows[0].n);
    rows.push([p.college_name, p.cohort_label, p.stage, t.listed, t.registered, t.tested, t.tracks.standard || 0, t.tracks.development || 0, t.tracks.fde || 0, t.attendance_avg_pct ?? '', t.hours_avg ?? '', t.absent_2_days_plus, t.milestone_avg ?? '', t.agents_passed_students, t.certified, Number(money.invoiced), Number(money.received), t.open_tickets, overdueT]);
  }
  return toCsv(['College', 'Cohort', 'Stage', 'On roll list', 'Registered', 'Tested', 'Standard', 'Development', 'FDE', 'Attendance avg %', 'Hours avg', 'Absent 2+ days', 'Milestone avg', 'Passed an agent', 'Certified', 'Invoiced (Rs, before GST)', 'Received (Rs)', 'Open tickets', 'Overdue tickets'], rows);
}

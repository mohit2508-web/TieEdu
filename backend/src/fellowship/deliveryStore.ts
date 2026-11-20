import QRCode from 'qrcode';
import { getPool } from '../db/client';
import { User } from '../data/db';
import { JWT_SECRET } from '../middleware/auth';
import { HqAuthority, findUserByEmail, writeHqAudit } from './access';
import { HqError } from './store';
import { inCollegeScope } from './rules';
import { hqCan } from './permissions';
import {
  ABSENCE_KINDS,
  ALERT_RULES,
  BAR,
  MAX_ABSENCE_DAYS,
  absenceStreak,
  attendancePct,
  barProgress,
  creditedHours,
  formPods,
  ipAllowed,
  istDay,
  labDays,
  lowRecentAttendance,
  qrToken,
  remapAllowed,
  verifyQr,
} from './delivery';
import { upMoveReady } from './grading';
import { releasedScores } from './gradingStore';

/**
 * Fellowship HQ phase 3 — the daily lab (FELLOWSHIP_PORTAL_PLAN.md §4.5, §8).
 * Pods, QR check-in and check-out, credited hours, daily logs, absences,
 * attendance alerts and track moves. Mentors and TAs see only their pods.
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
const j = <T>(v: any, fb: T): T => (v === null || v === undefined ? fb : typeof v === 'string' ? (JSON.parse(v) as T) : (v as T));
const day = (v: any): string | null => {
  if (!v) return null;
  if (typeof v === 'string') return v.slice(0, 10);
  const d = new Date(v);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const QR_SECRET = () => `fellowship-qr|${JWT_SECRET || 'dev'}`;

async function programme(c: Q, id: string) {
  const r = await c.query(`SELECT * FROM fellow_programme WHERE programme_id=$1`, [id]);
  if (!r.rows?.length) throw new HqError(404, 'Programme not found');
  return r.rows[0];
}
async function programmeFor(c: Q, actor: HqAuthority, id: string) {
  const p = await programme(c, id);
  if (!inCollegeScope(actor, p.college_id)) throw new HqError(404, 'Programme not found');
  return p;
}
async function bySlug(c: Q, slug: string) {
  const r = await c.query(`SELECT * FROM fellow_programme WHERE slug=$1`, [String(slug || '').toLowerCase()]);
  if (!r.rows?.length) throw new HqError(404, 'Programme not found');
  return r.rows[0];
}

/** Pods this actor may see: all for managers and track leads (their tracks), own pods for mentors and TAs. */
function podScope(actor: HqAuthority): { all: boolean; tracks: string[] | null } {
  if (hqCan(actor.permissions, 'hq.delivery.manage')) return { all: true, tracks: null };
  if (hqCan(actor.permissions, 'hq.remap.approve')) return { all: true, tracks: actor.tracks };
  return { all: false, tracks: null };
}

// ---------------------------------------------------------------------------
// Per-student numbers
// ---------------------------------------------------------------------------

interface StudentStats {
  enrol_id: string;
  roll_no: string;
  name: string;
  branch: string | null;
  track: string | null;
  pod_id: string | null;
  attendance_pct: number;
  absent_streak: number;
  hours: number;
  today: { in_at: string | null; out_at: string | null; logged: boolean };
  bar: ReturnType<typeof barProgress>;
}

export async function stats(c: Q, p: any, enrolIds: string[] | null): Promise<StudentStats[]> {
  const today = istDay();
  const days = labDays(day(p.lab_start), day(p.lab_end), j<string[]>(p.holidays, []), today);
  const allDays = labDays(day(p.lab_start), day(p.lab_end), j<string[]>(p.holidays, []), day(p.lab_end) || today);
  const left = allDays.filter((d) => d > today).length;
  const params: any[] = [p.programme_id];
  let filter = '';
  if (enrolIds) {
    params.push(enrolIds);
    filter = `AND e.enrol_id = ANY($2::text[])`;
  }
  const students = await c.query(
    `SELECT e.enrol_id, e.roll_no, e.name, e.branch, pl.track, m.pod_id
       FROM fellow_enrolment e LEFT JOIN fellow_placement pl ON pl.enrol_id=e.enrol_id LEFT JOIN fellow_pod_member m ON m.enrol_id=e.enrol_id
      WHERE e.programme_id=$1 AND e.status='registered' ${filter} ORDER BY e.roll_no`,
    params
  );
  const ids = (students.rows || []).map((x: any) => x.enrol_id);
  if (!ids.length) return [];
  const [ci, logs, abs] = await Promise.all([
    c.query(`SELECT enrol_id, day, in_at, out_at FROM fellow_checkin WHERE enrol_id = ANY($1::text[])`, [ids]),
    c.query(`SELECT enrol_id, day FROM fellow_daily_log WHERE enrol_id = ANY($1::text[])`, [ids]),
    c.query(`SELECT enrol_id, day_from, day_to FROM fellow_absence WHERE enrol_id = ANY($1::text[]) AND status='approved'`, [ids]),
  ]);
  const logSet = new Set((logs.rows || []).map((x: any) => `${x.enrol_id}|${day(x.day)}`));
  return (students.rows || []).map((s: any) => {
    const mine = (ci.rows || []).filter((x: any) => x.enrol_id === s.enrol_id);
    const present = new Set<string>(mine.filter((x: any) => x.in_at).map((x: any) => day(x.day)!));
    const excused = new Set<string>();
    for (const a of (abs.rows || []).filter((x: any) => x.enrol_id === s.enrol_id)) for (const d of allDays) if (d >= day(a.day_from)! && d <= day(a.day_to)!) excused.add(d);
    const hours = mine.reduce((acc: number, x: any) => acc + creditedHours(x.in_at ? new Date(x.in_at) : null, x.out_at ? new Date(x.out_at) : null, logSet.has(`${s.enrol_id}|${day(x.day)}`)), 0);
    const att = attendancePct(days, present, excused);
    const t = mine.find((x: any) => day(x.day) === today);
    return {
      enrol_id: s.enrol_id,
      roll_no: s.roll_no,
      name: s.name,
      branch: s.branch ?? null,
      track: s.track ?? null,
      pod_id: s.pod_id ?? null,
      attendance_pct: att,
      absent_streak: absenceStreak(days, present, excused, today),
      hours: Math.round(hours * 100) / 100,
      today: { in_at: iso(t?.in_at), out_at: iso(t?.out_at), logged: logSet.has(`${s.enrol_id}|${today}`) },
      bar: barProgress(hours, att, left),
    };
  });
}

// ---------------------------------------------------------------------------
// HQ: overview, pods, staff
// ---------------------------------------------------------------------------

export async function deliveryOverview(actor: HqAuthority, id: string) {
  const c = getPool();
  const p = await programmeFor(c, actor, id);
  const scope = podScope(actor);
  const podsR = await c.query(`SELECT * FROM fellow_pod WHERE programme_id=$1 ORDER BY track, name`, [id]);
  let pods = (podsR.rows || []).map((x: any) => ({ pod_id: x.pod_id, track: x.track, name: x.name, mentor_email: x.mentor_email, ta_email: x.ta_email, mentor_id: x.mentor_id, ta_id: x.ta_id }));
  if (!scope.all) pods = pods.filter((x: any) => x.mentor_id === actor.userId || x.ta_id === actor.userId);
  else if (scope.tracks) pods = pods.filter((x: any) => scope.tracks!.includes(x.track));
  const allStats = await stats(c, p, null);
  const visible = scope.all && !scope.tracks ? allStats : allStats.filter((s) => s.pod_id && pods.some((x: any) => x.pod_id === s.pod_id));
  const today = istDay();
  const days = labDays(day(p.lab_start), day(p.lab_end), j<string[]>(p.holidays, []), today);
  const [absences, remaps] = await Promise.all([
    c.query(`SELECT a.*, e.roll_no, e.name FROM fellow_absence a JOIN fellow_enrolment e ON e.enrol_id=a.enrol_id WHERE a.programme_id=$1 ORDER BY (a.status='pending') DESC, a.created_at DESC LIMIT 200`, [id]),
    c.query(`SELECT r.*, e.roll_no, e.name FROM fellow_remap r JOIN fellow_enrolment e ON e.enrol_id=r.enrol_id WHERE r.programme_id=$1 ORDER BY (r.status='proposed') DESC, r.created_at DESC LIMIT 200`, [id]),
  ]);
  const ids = new Set(visible.map((s) => s.enrol_id));
  return {
    stage: p.stage,
    lab: { start: day(p.lab_start), end: day(p.lab_end), days_so_far: days.length, holidays: j<string[]>(p.holidays, []), ip_prefixes: j<string[]>(p.lab_ip_prefixes, []) },
    today: { date: today, lab_day: days.includes(today), present: visible.filter((s) => s.today.in_at).length, checked_out: visible.filter((s) => s.today.out_at).length, students: visible.length },
    averages: {
      attendance: visible.length ? Math.round((10 * visible.reduce((a, s) => a + s.attendance_pct, 0)) / visible.length) / 10 : null,
      hours: visible.length ? Math.round((10 * visible.reduce((a, s) => a + s.hours, 0)) / visible.length) / 10 : null,
    },
    bar: BAR,
    pods: pods.map((x: any) => ({ ...x, members: visible.filter((s) => s.pod_id === x.pod_id) })),
    unpodded: scope.all ? visible.filter((s) => !s.pod_id && s.track) : [],
    at_risk: visible.filter((s) => s.absent_streak >= ALERT_RULES.absent_streak || (days.length >= 5 && s.attendance_pct < ALERT_RULES.attendance_floor) || !s.bar.hours_reachable),
    absences: (absences.rows || [])
      .filter((a: any) => ids.has(a.enrol_id))
      .map((a: any) => ({ absence_id: a.absence_id, roll_no: a.roll_no, name: a.name, from: day(a.day_from), to: day(a.day_to), kind: a.kind, detail: a.detail, evidence: a.evidence, status: a.status, decided_note: a.decided_note, created_at: iso(a.created_at) })),
    remaps: (remaps.rows || [])
      .filter((r: any) => ids.has(r.enrol_id) || hqCan(actor.permissions, 'hq.remap.approve'))
      .map((r: any) => ({ remap_id: r.remap_id, enrol_id: r.enrol_id, roll_no: r.roll_no, name: r.name, from: r.from_track, to: r.to_track, trigger: r.trigger, reason: r.reason, status: r.status, proposed_by: r.proposed_by, decided_note: r.decided_note, created_at: iso(r.created_at) })),
  };
}

const TRACK_CODE: Record<string, string> = { standard: 'STD', development: 'DEV', fde: 'FDE' };

export async function createPods(actor: HqAuthority, id: string) {
  if (!hqCan(actor.permissions, 'hq.delivery.manage')) throw new HqError(403, 'Only the College Advisor forms pods.');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, id);
    await c.query(`SELECT programme_id FROM fellow_programme WHERE programme_id=$1 FOR UPDATE`, [id]);
    if (!p.results_released_at) throw new HqError(409, 'Pods are formed after test results and tracks are released.');
    const r = await c.query(
      `SELECT e.enrol_id, e.branch, pl.track, (SELECT s.track_score FROM fellow_score s JOIN fellow_attempt a ON a.attempt_id=s.attempt_id WHERE s.enrol_id=e.enrol_id AND a.status <> 'voided' ORDER BY s.scored_at DESC LIMIT 1) AS score
         FROM fellow_enrolment e JOIN fellow_placement pl ON pl.enrol_id=e.enrol_id
        WHERE e.programme_id=$1 AND e.status='registered' AND NOT EXISTS (SELECT 1 FROM fellow_pod_member m WHERE m.enrol_id=e.enrol_id)`,
      [id]
    );
    const plan = formPods((r.rows || []).map((x: any) => ({ enrol_id: x.enrol_id, track: x.track, branch: x.branch, score: x.score === null ? null : Number(x.score) })));
    const existing = await c.query(`SELECT track, COUNT(*) AS n FROM fellow_pod WHERE programme_id=$1 GROUP BY track`, [id]);
    const counter: Record<string, number> = Object.fromEntries((existing.rows || []).map((x: any) => [x.track, Number(x.n)]));
    let made = 0;
    for (const pod of plan) {
      counter[pod.track] = (counter[pod.track] || 0) + 1;
      const ins = await c.query(`INSERT INTO fellow_pod (programme_id, track, name) VALUES ($1,$2,$3) RETURNING pod_id`, [id, pod.track, `${TRACK_CODE[pod.track]}-${String(counter[pod.track]).padStart(2, '0')}`]);
      for (const m of pod.members) await c.query(`INSERT INTO fellow_pod_member (enrol_id, pod_id, programme_id) VALUES ($1,$2,$3)`, [m, ins.rows[0].pod_id, id]);
      made++;
    }
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'pods.form', object_type: 'programme', object_id: id, college_id: p.college_id, after: { pods: made, students: plan.reduce((a, x) => a + x.members.length, 0) } }, c);
    return { pods: made, students: plan.reduce((a, x) => a + x.members.length, 0) };
  });
}

async function staffEligible(userId: string, role: 'mentor' | 'ta', collegeId: string, track: string): Promise<boolean> {
  const r = await getPool().query(`SELECT hq_role, college_ids, track FROM fellow_access WHERE user_id=$1 AND status='active' AND (expires_at IS NULL OR expires_at > NOW())`, [userId]);
  return (r.rows || []).some((g: any) => {
    if (g.hq_role !== role) return false;
    const ids = g.college_ids === null ? null : j<string[]>(g.college_ids, []);
    return (ids === null || ids.includes(collegeId)) && (!g.track || g.track === track);
  });
}

export async function assignPodStaff(actor: HqAuthority, id: string, podId: string, mentorEmail: string | null, taEmail: string | null) {
  if (!hqCan(actor.permissions, 'hq.delivery.manage')) throw new HqError(403, 'Only the College Advisor assigns mentors.');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, id);
    const pod = (await c.query(`SELECT * FROM fellow_pod WHERE pod_id=$1 AND programme_id=$2 FOR UPDATE`, [podId, id])).rows?.[0];
    if (!pod) throw new HqError(404, 'Pod not found');
    const pick = async (email: string | null, role: 'mentor' | 'ta') => {
      if (email === null) return { id: pod[`${role}_id`], email: pod[`${role}_email`] };
      if (email === '') return { id: null, email: null };
      const u = findUserByEmail(email);
      if (!u) throw new HqError(404, `No TiEEdu account uses ${email}.`);
      if (!(await staffEligible(u.id, role, p.college_id, pod.track))) throw new HqError(400, `${email} needs an HQ ${role === 'ta' ? 'teaching assistant' : 'mentor'} grant for this college${role === 'mentor' ? ' and track' : ''} first.`);
      return { id: u.id, email: u.email };
    };
    const m = await pick(mentorEmail, 'mentor');
    const t = await pick(taEmail, 'ta');
    if (m.id) {
      const load = await c.query(`SELECT COUNT(*) AS n FROM fellow_pod_member pm JOIN fellow_pod pd ON pd.pod_id=pm.pod_id WHERE pd.mentor_id=$1 AND pd.pod_id <> $2`, [m.id, podId]);
      const here = await c.query(`SELECT COUNT(*) AS n FROM fellow_pod_member WHERE pod_id=$1`, [podId]);
      if (Number(load.rows[0].n) + Number(here.rows[0].n) > 30) throw new HqError(409, `${m.email} would have more than 30 students (the 1:30 ratio). Choose another mentor.`);
    }
    await c.query(`UPDATE fellow_pod SET mentor_id=$2, mentor_email=$3, ta_id=$4, ta_email=$5 WHERE pod_id=$1`, [podId, m.id, m.email, t.id, t.email]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'pod.staff', object_type: 'programme', object_id: id, college_id: p.college_id, before: { mentor: pod.mentor_email, ta: pod.ta_email }, after: { pod: pod.name, mentor: m.email, ta: t.email } }, c);
    return { ok: true };
  });
}

export async function movePodMember(actor: HqAuthority, id: string, enrolId: string, podId: string, reason: string) {
  if (!hqCan(actor.permissions, 'hq.delivery.manage')) throw new HqError(403, 'Only the College Advisor moves students between pods.');
  if (!reason.trim()) throw new HqError(400, 'Say why the student is moving pods.');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, id);
    const pod = (await c.query(`SELECT track, name FROM fellow_pod WHERE pod_id=$1 AND programme_id=$2`, [podId, id])).rows?.[0];
    if (!pod) throw new HqError(404, 'Pod not found');
    const pl = (await c.query(`SELECT track FROM fellow_placement WHERE enrol_id=$1 AND programme_id=$2`, [enrolId, id])).rows?.[0];
    if (!pl) throw new HqError(404, 'Student has no track yet.');
    if (pl.track !== pod.track) throw new HqError(409, `The student is on the ${pl.track} track; ${pod.name} is a ${pod.track} pod.`);
    await c.query(
      `INSERT INTO fellow_pod_member (enrol_id, pod_id, programme_id) VALUES ($1,$2,$3) ON CONFLICT (enrol_id) DO UPDATE SET pod_id=EXCLUDED.pod_id, assigned_at=NOW()`,
      [enrolId, podId, id]
    );
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'pod.move', object_type: 'programme', object_id: id, college_id: p.college_id, after: { enrol_id: enrolId, pod: pod.name }, reason }, c);
    return { ok: true };
  });
}

export async function setLabSettings(actor: HqAuthority, id: string, holidays: string[] | undefined, prefixes: string[] | undefined, reason: string) {
  if (!hqCan(actor.permissions, 'hq.delivery.manage')) throw new HqError(403, 'Only the College Advisor changes lab settings.');
  const h = holidays === undefined ? undefined : [...new Set(holidays.map((x) => String(x).trim()).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)))].sort();
  const ip = prefixes === undefined ? undefined : [...new Set(prefixes.map((x) => String(x).trim()).filter((x) => /^[0-9a-fA-F:.]{2,40}$/.test(x)))];
  if (!reason.trim()) throw new HqError(400, 'Say why (for example "Holi holiday announced").');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, id);
    await c.query(`UPDATE fellow_programme SET holidays=COALESCE($2, holidays), lab_ip_prefixes=COALESCE($3, lab_ip_prefixes), updated_at=NOW() WHERE programme_id=$1`, [
      id,
      h === undefined ? null : JSON.stringify(h),
      ip === undefined ? null : JSON.stringify(ip),
    ]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'lab.settings', object_type: 'programme', object_id: id, college_id: p.college_id, before: { holidays: j(p.holidays, []), ip: j(p.lab_ip_prefixes, []) }, after: { holidays: h, ip }, reason }, c);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// QR screen and check-in
// ---------------------------------------------------------------------------

export async function qrScreen(actor: HqAuthority, id: string, kind: 'in' | 'out', origin: string) {
  if (!hqCan(actor.permissions, 'hq.delivery.manage')) throw new HqError(403, 'Only campus staff run the check-in screen.');
  const p = await programmeFor(getPool(), actor, id);
  if (!/^https?:\/\/[^\s/]+$/.test(origin)) throw new HqError(400, 'Bad site address.');
  const token = qrToken(QR_SECRET(), id, kind);
  const url = `${origin}/fellowship/c/${p.slug}/checkin?t=${encodeURIComponent(token)}`;
  const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  const ms = 60_000 - (Date.now() % 60_000);
  return { kind, url, svg, refresh_in_ms: ms };
}

const clientIp = (req: { headers: Record<string, any>; ip?: string }) => String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
export { clientIp };

async function myEnrolment(c: Q, programmeId: string, userId: string) {
  const r = await c.query(`SELECT * FROM fellow_enrolment WHERE programme_id=$1 AND user_id=$2 AND status='registered'`, [programmeId, userId]);
  if (!r.rows?.length) throw new HqError(403, 'You are not registered in this programme.');
  return r.rows[0];
}

export async function scanCheckin(user: User, slug: string, token: string, ip: string) {
  return tx(async (c) => {
    const p = await bySlug(c, slug);
    const v = verifyQr(QR_SECRET(), p.programme_id, token);
    if (!v.ok) throw new HqError(400, v.reason!);
    if (p.stage !== 'lab') throw new HqError(409, 'The lab programme is not running.');
    const today = istDay();
    if (!labDays(day(p.lab_start), day(p.lab_end), j<string[]>(p.holidays, []), today).includes(today)) throw new HqError(409, 'Today is not a lab day.');
    if (!ipAllowed(ip, j<string[]>(p.lab_ip_prefixes, []))) throw new HqError(403, 'Check in from the lab network (lab Wi-Fi or a lab computer), not mobile data.');
    const e = await myEnrolment(c, p.programme_id, user.id);
    const cur = (await c.query(`SELECT * FROM fellow_checkin WHERE enrol_id=$1 AND day=$2 FOR UPDATE`, [e.enrol_id, today])).rows?.[0];
    if (v.kind === 'in') {
      if (cur?.in_at) return { kind: 'in', already: true, at: iso(cur.in_at) };
      await c.query(`INSERT INTO fellow_checkin (programme_id, enrol_id, day, in_at, in_ip) VALUES ($1,$2,$3,NOW(),$4) ON CONFLICT (enrol_id, day) DO UPDATE SET in_at=NOW(), in_ip=EXCLUDED.in_ip`, [p.programme_id, e.enrol_id, today, ip]);
      return { kind: 'in', already: false, at: new Date().toISOString() };
    }
    if (!cur?.in_at) throw new HqError(409, 'Check in first (morning code), then check out.');
    if (Date.now() - new Date(cur.in_at).getTime() < 30 * 60_000) throw new HqError(409, 'Check-out opens 30 minutes after check-in.');
    await c.query(`UPDATE fellow_checkin SET out_at=NOW(), out_ip=$2 WHERE checkin_id=$1`, [cur.checkin_id, ip]);
    const logged = (await c.query(`SELECT 1 FROM fellow_daily_log WHERE enrol_id=$1 AND day=$2`, [e.enrol_id, today])).rows?.length;
    return { kind: 'out', already: !!cur.out_at, at: new Date().toISOString(), needs_log: !logged };
  });
}

export async function correctCheckin(actor: HqAuthority, id: string, enrolId: string, dayStr: string, inAt: string | null, outAt: string | null, reason: string) {
  if (!reason.trim()) throw new HqError(400, 'Say why the check-in is being corrected.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayStr)) throw new HqError(400, 'Choose the day.');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, id);
    if (!hqCan(actor.permissions, 'hq.delivery.manage')) {
      const ta = await c.query(`SELECT 1 FROM fellow_pod_member m JOIN fellow_pod pd ON pd.pod_id=m.pod_id WHERE m.enrol_id=$1 AND pd.ta_id=$2`, [enrolId, actor.userId]);
      if (!ta.rows?.length) throw new HqError(403, 'Only the College Advisor or the pod’s TA corrects check-ins.');
    }
    const i = inAt ? new Date(inAt) : null;
    const o = outAt ? new Date(outAt) : null;
    if ((i && Number.isNaN(i.getTime())) || (o && Number.isNaN(o.getTime()))) throw new HqError(400, 'Invalid time.');
    if (i && o && o <= i) throw new HqError(400, 'Check-out must be after check-in.');
    for (const t of [i, o]) if (t && istDay(t) !== dayStr) throw new HqError(400, 'Times must be on the chosen day (India time).');
    if (o && o.getTime() > Date.now()) throw new HqError(400, 'A check-out cannot be in the future.');
    const before = (await c.query(`SELECT in_at, out_at FROM fellow_checkin WHERE enrol_id=$1 AND day=$2`, [enrolId, dayStr])).rows?.[0] || null;
    await c.query(
      `INSERT INTO fellow_checkin (programme_id, enrol_id, day, in_at, out_at, corrected_by, correction) VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (enrol_id, day) DO UPDATE SET in_at=EXCLUDED.in_at, out_at=EXCLUDED.out_at, corrected_by=EXCLUDED.corrected_by, correction=EXCLUDED.correction`,
      [id, enrolId, dayStr, i, o, actor.userId, reason]
    );
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'checkin.correct', object_type: 'programme', object_id: id, college_id: p.college_id, before, after: { enrol_id: enrolId, day: dayStr, in_at: iso(i), out_at: iso(o) }, reason }, c);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Student: daily log, absences, my lab page
// ---------------------------------------------------------------------------

export async function writeLog(user: User, slug: string, text: string) {
  const t = String(text || '').trim();
  if (t.length < 40) throw new HqError(400, 'Write at least a few lines: what you worked on, what got stuck, what is next.');
  if (t.length > 3000) throw new HqError(400, 'Keep the log under 3,000 characters.');
  return tx(async (c) => {
    const p = await bySlug(c, slug);
    const e = await myEnrolment(c, p.programme_id, user.id);
    const today = istDay();
    const ci = (await c.query(`SELECT in_at FROM fellow_checkin WHERE enrol_id=$1 AND day=$2`, [e.enrol_id, today])).rows?.[0];
    if (!ci?.in_at) throw new HqError(409, 'Check in at the lab first; the log is for today’s lab work.');
    await c.query(`INSERT INTO fellow_daily_log (enrol_id, day, text) VALUES ($1,$2,$3) ON CONFLICT (enrol_id, day) DO UPDATE SET text=EXCLUDED.text, created_at=NOW()`, [e.enrol_id, today, t]);
    return { ok: true };
  });
}

export async function requestAbsence(user: User, slug: string, input: { from: string; to: string; kind: string; detail: string; evidence?: string }) {
  if (!ABSENCE_KINDS.includes(input.kind as any)) throw new HqError(400, 'Choose the reason.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.from) || !/^\d{4}-\d{2}-\d{2}$/.test(input.to) || input.to < input.from) throw new HqError(400, 'Choose valid dates.');
  const days = Math.round((Date.parse(input.to) - Date.parse(input.from)) / 86_400_000) + 1;
  if (days > MAX_ABSENCE_DAYS) throw new HqError(400, `At most ${MAX_ABSENCE_DAYS} days per request. Speak to your College Advisor for longer.`);
  if (Date.parse(input.from) < Date.parse(istDay()) - 7 * 86_400_000) throw new HqError(400, 'Requests can cover the last 7 days at most.');
  if (String(input.detail || '').trim().length < 10) throw new HqError(400, 'Say a little more (company and round, exam name, and so on).');
  if (input.evidence && !/^https?:\/\//i.test(input.evidence)) throw new HqError(400, 'The evidence link must start with https://');
  return tx(async (c) => {
    const p = await bySlug(c, slug);
    const e = await myEnrolment(c, p.programme_id, user.id);
    const ins = await c.query(
      `INSERT INTO fellow_absence (programme_id, enrol_id, day_from, day_to, kind, detail, evidence) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING absence_id`,
      [p.programme_id, e.enrol_id, input.from, input.to, input.kind, input.detail.trim().slice(0, 1000), input.evidence || null]
    );
    const pod = (await c.query(`SELECT pd.mentor_id FROM fellow_pod_member m JOIN fellow_pod pd ON pd.pod_id=m.pod_id WHERE m.enrol_id=$1`, [e.enrol_id])).rows?.[0];
    await c.query(`INSERT INTO fellow_alert (user_id, kind, title, object_type, object_id, college_id, severity) VALUES ($1,'absence_request',$2,'programme',$3,$4,'info')`, [
      pod?.mentor_id || p.advisor_id,
      `Absence request: ${e.roll_no} ${input.from} to ${input.to} (${input.kind.replace('_', ' ')})`,
      p.programme_id,
      p.college_id,
    ]);
    return { absence_id: ins.rows[0].absence_id };
  });
}

export async function decideAbsence(actor: HqAuthority, id: string, absenceId: string, decision: 'approve' | 'reject', note: string) {
  if (decision === 'reject' && !note.trim()) throw new HqError(400, 'Say why, so the student understands.');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, id);
    const a = (await c.query(`SELECT * FROM fellow_absence WHERE absence_id=$1 AND programme_id=$2 FOR UPDATE`, [absenceId, id])).rows?.[0];
    if (!a) throw new HqError(404, 'Request not found');
    if (a.status !== 'pending') throw new HqError(409, `Already ${a.status}.`);
    if (!hqCan(actor.permissions, 'hq.delivery.manage')) {
      const mine = await c.query(`SELECT 1 FROM fellow_pod_member m JOIN fellow_pod pd ON pd.pod_id=m.pod_id WHERE m.enrol_id=$1 AND pd.mentor_id=$2`, [a.enrol_id, actor.userId]);
      if (!mine.rows?.length) throw new HqError(403, 'Only this student’s mentor or the College Advisor decides.');
    }
    await c.query(`UPDATE fellow_absence SET status=$2, decided_by=$3, decided_note=$4, decided_at=NOW() WHERE absence_id=$1`, [absenceId, decision === 'approve' ? 'approved' : 'rejected', actor.userId, note || null]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: `absence.${decision}`, object_type: 'programme', object_id: id, college_id: p.college_id, after: { absence_id: absenceId, from: day(a.day_from), to: day(a.day_to) }, reason: note || null }, c);
    return { ok: true };
  });
}

export async function myLab(user: User, slug: string) {
  const c = getPool();
  const p = await bySlug(c, slug);
  const e = await myEnrolment(c, p.programme_id, user.id);
  const [s] = await stats(c, p, [e.enrol_id]);
  const pod = (await c.query(`SELECT pd.name, pd.mentor_email, pd.ta_email, pd.track FROM fellow_pod_member m JOIN fellow_pod pd ON pd.pod_id=m.pod_id WHERE m.enrol_id=$1`, [e.enrol_id])).rows?.[0] || null;
  const abs = await c.query(`SELECT absence_id, day_from, day_to, kind, status, decided_note FROM fellow_absence WHERE enrol_id=$1 ORDER BY created_at DESC LIMIT 20`, [e.enrol_id]);
  const rm = await c.query(`SELECT from_track, to_track, status, reason, decided_at FROM fellow_remap WHERE enrol_id=$1 AND status='approved' ORDER BY decided_at DESC LIMIT 5`, [e.enrol_id]);
  const log = (await c.query(`SELECT text FROM fellow_daily_log WHERE enrol_id=$1 AND day=$2`, [e.enrol_id, istDay()])).rows?.[0];
  const scores = await releasedScores(c, e.enrol_id);
  return {
    stage: p.stage,
    lab: { start: day(p.lab_start), end: day(p.lab_end) },
    track: s?.track || null,
    pod,
    today: s?.today || null,
    today_log: log?.text || '',
    attendance_pct: s?.attendance_pct ?? null,
    hours: s?.hours ?? 0,
    bar: s?.bar || null,
    milestones: { released: scores.length, average: scores.length ? Math.round((10 * scores.reduce((a, b) => a + b, 0)) / scores.length) / 10 : null, needed: 60 },
    absences: (abs.rows || []).map((a: any) => ({ absence_id: a.absence_id, from: day(a.day_from), to: day(a.day_to), kind: a.kind, status: a.status, note: a.decided_note })),
    moves: (rm.rows || []).map((r: any) => ({ from: r.from_track, to: r.to_track, reason: r.reason, at: iso(r.decided_at) })),
  };
}

// ---------------------------------------------------------------------------
// Track moves (remaps)
// ---------------------------------------------------------------------------

export const REMAP_TRIGGERS = ['low_attendance', 'student_request', 'milestones'] as const;

export async function proposeRemap(actor: HqAuthority, id: string, enrolId: string, to: string, trigger: string, reason: string, upgradeTest: number | null = null) {
  if (!(REMAP_TRIGGERS as readonly string[]).includes(trigger)) throw new HqError(400, 'Choose the trigger: low attendance, the student asked, or milestone scores (for moving up).');
  if (reason.trim().length < 15) throw new HqError(400, 'Explain the move (what was discussed with the student).');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, id);
    const pl = (await c.query(`SELECT track FROM fellow_placement WHERE enrol_id=$1 AND programme_id=$2`, [enrolId, id])).rows?.[0];
    if (!pl) throw new HqError(404, 'The student has no track yet.');
    const bad = remapAllowed(pl.track, to);
    if (bad) throw new HqError(400, bad);
    const up = ['standard', 'development', 'fde'].indexOf(to) > ['standard', 'development', 'fde'].indexOf(pl.track);
    if (up && trigger !== 'milestones') throw new HqError(409, 'Moving up uses the milestone trigger: two released milestones at 85 or more and an upgrade test at 60 or more.');
    if (!up && trigger === 'milestones') throw new HqError(400, 'The milestone trigger is for moving up.');
    if (up) {
      const why = upMoveReady(await releasedScores(c, enrolId), upgradeTest);
      if (why) throw new HqError(409, why);
    }
    if (!hqCan(actor.permissions, 'hq.delivery.manage') && !hqCan(actor.permissions, 'hq.remap.approve')) {
      const mine = await c.query(`SELECT 1 FROM fellow_pod_member m JOIN fellow_pod pd ON pd.pod_id=m.pod_id WHERE m.enrol_id=$1 AND pd.mentor_id=$2`, [enrolId, actor.userId]);
      if (!mine.rows?.length) throw new HqError(403, 'Mentors propose moves for their own pods only.');
    }
    if (trigger === 'low_attendance') {
      const [s] = await stats(c, p, [enrolId]);
      const ci = await c.query(`SELECT day FROM fellow_checkin WHERE enrol_id=$1 AND in_at IS NOT NULL`, [enrolId]);
      const abs = await c.query(`SELECT day_from, day_to FROM fellow_absence WHERE enrol_id=$1 AND status='approved'`, [enrolId]);
      const today = istDay();
      const days = labDays(day(p.lab_start), day(p.lab_end), j<string[]>(p.holidays, []), today);
      const excused = new Set<string>();
      for (const a of abs.rows || []) for (const d of days) if (d >= day(a.day_from)! && d <= day(a.day_to)!) excused.add(d);
      const recent = lowRecentAttendance(days, new Set((ci.rows || []).map((x: any) => day(x.day)!)), excused, today);
      if (!recent.low) throw new HqError(409, `Attendance over the last two weeks is ${recent.pct}% (the trigger is below 60%, over at least 6 lab days). Overall: ${s?.attendance_pct}%.`);
    }
    const fullReason = up ? `${reason.trim()} (upgrade test ${upgradeTest})` : reason.trim();
    await c.query(`INSERT INTO fellow_remap (programme_id, enrol_id, from_track, to_track, trigger, reason, proposed_by) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [id, enrolId, pl.track, to, trigger, fullReason, actor.userId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'remap.propose', object_type: 'programme', object_id: id, college_id: p.college_id, after: { enrol_id: enrolId, from: pl.track, to, trigger }, reason }, c);
    return { ok: true };
  });
}

export async function decideRemap(actor: HqAuthority, id: string, remapId: string, decision: 'approve' | 'reject', note: string) {
  if (!hqCan(actor.permissions, 'hq.remap.approve')) throw new HqError(403, 'Only a track lead decides track moves.');
  if (decision === 'reject' && !note.trim()) throw new HqError(400, 'Say why.');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, id);
    const r = (await c.query(`SELECT * FROM fellow_remap WHERE remap_id=$1 AND programme_id=$2 FOR UPDATE`, [remapId, id])).rows?.[0];
    if (!r) throw new HqError(404, 'Proposal not found');
    if (r.status !== 'proposed') throw new HqError(409, `Already ${r.status}.`);
    if (r.proposed_by === actor.userId) throw new HqError(403, 'You proposed this move; another track lead decides it.');
    if (actor.tracks && !actor.tracks.includes(r.from_track) && !actor.tracks.includes(r.to_track)) throw new HqError(403, 'This move is outside your tracks.');
    await c.query(`UPDATE fellow_remap SET status=$2, decided_by=$3, decided_note=$4, decided_at=NOW() WHERE remap_id=$1`, [remapId, decision === 'approve' ? 'approved' : 'rejected', actor.userId, note || null]);
    if (decision === 'approve') {
      const cur = (await c.query(`SELECT track, reasons FROM fellow_placement WHERE enrol_id=$1 FOR UPDATE`, [r.enrol_id])).rows[0];
      if (cur.track !== r.from_track) throw new HqError(409, 'The student’s track changed since the proposal.');
      const reasons = [...j<string[]>(cur.reasons, []), `Moved from ${r.from_track} to ${r.to_track} on ${istDay()}: ${r.reason}`];
      await c.query(`UPDATE fellow_placement SET track=$2, reasons=$3, placed_at=NOW() WHERE enrol_id=$1`, [r.enrol_id, r.to_track, JSON.stringify(reasons)]);
      await c.query(`DELETE FROM fellow_pod_member WHERE enrol_id=$1`, [r.enrol_id]);
      await c.query(`INSERT INTO fellow_alert (user_id, kind, title, object_type, object_id, college_id, severity) VALUES ($1,'remap_done',$2,'programme',$3,$4,'info')`, [
        p.advisor_id,
        `Track move approved: place the student in a ${r.to_track} pod`,
        id,
        p.college_id,
      ]);
    }
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: `remap.${decision}`, object_type: 'programme', object_id: id, college_id: p.college_id, after: { remap_id: remapId, from: r.from_track, to: r.to_track }, reason: note || null }, c);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Daily alerts (11:00 IST onwards, once per student per day)
// ---------------------------------------------------------------------------

export async function runDeliveryAlerts(now = new Date()): Promise<number> {
  const istHour = new Date(now.getTime() + 330 * 60_000).getUTCHours();
  if (istHour < 11) return 0;
  const c = getPool();
  const today = istDay(now);
  const progs = await c.query(`SELECT * FROM fellow_programme WHERE stage='lab'`);
  let sent = 0;
  for (const p of progs.rows || []) {
    const days = labDays(day(p.lab_start), day(p.lab_end), j<string[]>(p.holidays, []), today);
    if (!days.includes(today)) continue;
    const list = await stats(c, p, null);
    const pods = await c.query(`SELECT pod_id, mentor_id FROM fellow_pod WHERE programme_id=$1`, [p.programme_id]);
    const mentorOf = new Map((pods.rows || []).map((x: any) => [x.pod_id, x.mentor_id]));
    for (const s of list) {
      const send = async (to: string, kind: string, title: string, severity: string) => {
        const seen = await c.query(`SELECT 1 FROM fellow_alert WHERE user_id=$1 AND kind=$2 AND object_id=$3 AND created_at >= $4::date LIMIT 1`, [to, kind, s.enrol_id, today]);
        if (seen.rows?.length) return;
        await c.query(`INSERT INTO fellow_alert (user_id, kind, title, object_type, object_id, college_id, severity) VALUES ($1,$2,$3,'enrolment',$4,$5,$6)`, [to, kind, title, s.enrol_id, p.college_id, severity]);
        sent++;
      };
      if (s.absent_streak >= ALERT_RULES.absent_streak) {
        await send((s.pod_id && mentorOf.get(s.pod_id)) || p.advisor_id, 'absent_streak', `${s.roll_no} ${s.name}: absent ${s.absent_streak} lab days in a row. Call today.`, 'warning');
      }
      if (days.length >= 5 && s.attendance_pct < ALERT_RULES.attendance_floor && new Date(`${today}T00:00:00Z`).getUTCDay() === 1) {
        await send(p.advisor_id, 'attendance_low', `${s.roll_no} ${s.name}: attendance ${s.attendance_pct}% (bar ${BAR.attendance_pct}%).`, 'warning');
      }
    }
  }
  return sent;
}

let alertTimer: NodeJS.Timeout | null = null;
export function startDeliveryAlerts(intervalMs = 30 * 60_000) {
  if (alertTimer) return;
  alertTimer = setInterval(() => {
    runDeliveryAlerts().catch((e) => console.log('💡 [HQ] delivery alerts: ' + (e?.message || e)));
  }, intervalMs);
  alertTimer.unref?.();
}

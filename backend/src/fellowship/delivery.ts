/**
 * Fellowship HQ phase 3 — delivery rules (FELLOWSHIP_PORTAL_PLAN.md §4.5, §8;
 * GLA plan Pillar 3 and the remap table in Pillar 2). Pure: lab calendar,
 * attendance, credited hours, pod forming, rotating QR tokens, lab IP check,
 * alert and remap triggers, distance to the certification bar.
 */

import crypto from 'crypto';

// ---------------------------------------------------------------------------
// Calendar and attendance
// ---------------------------------------------------------------------------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

/** India date (YYYY-MM-DD) of an instant. */
export const istDay = (at: Date = new Date()) => new Date(at.getTime() + 330 * 60_000).toISOString().slice(0, 10);

/** Lab days: Monday to Saturday from the lab start to `until` (inclusive), minus holidays. */
export function labDays(labStart: string | null, labEnd: string | null, holidays: string[], until: string): string[] {
  if (!labStart || !DATE_RE.test(labStart)) return [];
  const end = labEnd && labEnd < until ? labEnd : until;
  const off = new Set(holidays);
  const out: string[] = [];
  for (let d = labStart; d <= end; d = addDays(d, 1)) {
    if (new Date(`${d}T00:00:00Z`).getUTCDay() === 0) continue; // Sunday
    if (off.has(d)) continue;
    out.push(d);
  }
  return out;
}

/** Attendance % = days present ÷ (lab days − approved-absence days). Approved absences never count against a student. */
export function attendancePct(days: string[], present: Set<string>, approvedAbsent: Set<string>): number {
  const counted = days.filter((d) => !approvedAbsent.has(d));
  if (!counted.length) return 100;
  const here = counted.filter((d) => present.has(d)).length;
  return Math.round((1000 * here) / counted.length) / 10;
}

/** Unexcused absences in a row up to and including `today` (lab days only). */
export function absenceStreak(days: string[], present: Set<string>, approvedAbsent: Set<string>, today: string): number {
  let n = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const d = days[i];
    if (d > today) continue;
    if (present.has(d) || approvedAbsent.has(d)) break;
    n++;
  }
  return n;
}

export const LAB_HOURS_PER_DAY = 5.5;

/**
 * Hours credited for one day: time between check-in and check-out, capped at
 * 5.5. No check-out = 0 (a forgotten check-out is fixed by a TA with a reason).
 * No daily log = half credit (plan: a day with no commit and no log counts half).
 */
export function creditedHours(inAt: Date | null, outAt: Date | null, hasLog: boolean): number {
  if (!inAt || !outAt || outAt <= inAt) return 0;
  const h = Math.min(LAB_HOURS_PER_DAY, (outAt.getTime() - inAt.getTime()) / 3_600_000);
  return Math.round((hasLog ? h : h / 2) * 100) / 100;
}

// ---------------------------------------------------------------------------
// Certification bar (GLA plan Pillar 4; conditions 1 and 2 are tracked here)
// ---------------------------------------------------------------------------

export const BAR = { attendance_pct: 80, hours: 450 };

export function barProgress(hours: number, attendance: number, labDaysLeft: number) {
  const hoursLeft = Math.max(0, BAR.hours - hours);
  const reachable = hours + labDaysLeft * LAB_HOURS_PER_DAY >= BAR.hours;
  return {
    hours: Math.round(hours * 10) / 10,
    hours_needed: BAR.hours,
    hours_left: Math.round(hoursLeft * 10) / 10,
    attendance_pct: attendance,
    attendance_needed: BAR.attendance_pct,
    on_track: attendance >= BAR.attendance_pct && reachable,
    hours_reachable: reachable,
  };
}

// ---------------------------------------------------------------------------
// Pods (10 per pod, within a track, balanced by branch and score)
// ---------------------------------------------------------------------------

export const POD_SIZE = 10;

export interface PodStudent {
  enrol_id: string;
  track: string;
  branch: string | null;
  score: number | null;
}

/**
 * Within each track: sort by score, then deal students to pods in a snake
 * (1..k, k..1, ...) so every pod gets a similar spread of strong and weaker
 * students; branches spread because the sort breaks score ties by branch.
 */
export function formPods(students: PodStudent[], size = POD_SIZE): Array<{ track: string; members: string[] }> {
  const out: Array<{ track: string; members: string[] }> = [];
  const tracks = [...new Set(students.map((s) => s.track))].sort();
  for (const t of tracks) {
    const list = students
      .filter((s) => s.track === t)
      .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || String(a.branch).localeCompare(String(b.branch)) || a.enrol_id.localeCompare(b.enrol_id));
    const k = Math.max(1, Math.ceil(list.length / size));
    const pods: string[][] = Array.from({ length: k }, () => []);
    list.forEach((s, i) => {
      const round = Math.floor(i / k);
      const pos = i % k;
      pods[round % 2 === 0 ? pos : k - 1 - pos].push(s.enrol_id);
    });
    for (const m of pods) if (m.length) out.push({ track: t, members: m });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Rotating QR token (valid for the current and previous 60-second window)
// ---------------------------------------------------------------------------

export const QR_WINDOW_MS = 60_000;

export function qrToken(secret: string, programmeId: string, kind: 'in' | 'out', at: Date = new Date()): string {
  const w = Math.floor(at.getTime() / QR_WINDOW_MS);
  const mac = crypto.createHmac('sha256', secret).update(`${programmeId}|${kind}|${w}`).digest('base64url').slice(0, 16);
  return `${kind}.${w}.${mac}`;
}

export function verifyQr(secret: string, programmeId: string, token: string, at: Date = new Date()): { ok: boolean; kind?: 'in' | 'out'; reason?: string } {
  const m = /^(in|out)\.(\d+)\.([A-Za-z0-9_-]{16})$/.exec(String(token || ''));
  if (!m) return { ok: false, reason: 'This is not a Fellowship check-in code.' };
  const kind = m[1] as 'in' | 'out';
  const w = Number(m[2]);
  const now = Math.floor(at.getTime() / QR_WINDOW_MS);
  if (w > now || now - w > 1) return { ok: false, reason: 'This code has expired. Scan the code on the lab screen again.' };
  const expected = crypto.createHmac('sha256', secret).update(`${programmeId}|${kind}|${w}`).digest('base64url').slice(0, 16);
  const a = Buffer.from(expected);
  const b = Buffer.from(m[3]);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, reason: 'This code is not valid for this programme.' };
  return { ok: true, kind };
}

/** True when no prefixes are set, or the IP starts with one of them (for example "10.20." for the lab network). */
export function ipAllowed(ip: string, prefixes: string[]): boolean {
  if (!prefixes.length) return true;
  const clean = String(ip || '').replace(/^::ffff:/, '');
  return prefixes.some((p) => p && clean.startsWith(p));
}

// ---------------------------------------------------------------------------
// Absences and remaps
// ---------------------------------------------------------------------------

export const ABSENCE_KINDS = ['interview', 'university_exam', 'medical', 'college_duty', 'family_emergency'] as const;
export type AbsenceKind = (typeof ABSENCE_KINDS)[number];
export const MAX_ABSENCE_DAYS = 10;

export const TRACK_ORDER = ['standard', 'development', 'fde'] as const;
export type TrackName = (typeof TRACK_ORDER)[number];

/** Remap moves one track at a time (GLA plan Pillar 2). */
export function remapAllowed(from: string, to: string): string | null {
  const a = TRACK_ORDER.indexOf(from as TrackName);
  const b = TRACK_ORDER.indexOf(to as TrackName);
  if (a < 0 || b < 0) return 'Unknown track.';
  if (a === b) return 'The student is already on that track.';
  if (Math.abs(a - b) !== 1) return 'Students move one track at a time.';
  return null;
}

/** Down-move trigger from attendance: under 60% over the last two weeks (12 lab days). */
export function lowRecentAttendance(days: string[], present: Set<string>, approvedAbsent: Set<string>, today: string): { low: boolean; pct: number } {
  const recent = days.filter((d) => d <= today).slice(-12);
  const pct = attendancePct(recent, present, approvedAbsent);
  return { low: recent.length >= 6 && pct < 60, pct };
}

export const ALERT_RULES = { absent_streak: 2, attendance_floor: 70 };

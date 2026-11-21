/**
 * Campus Track — the scoring engine (CAMPUS_TRACK_PLAN.md §5).
 *
 * Pure functions only: everything here works on an in-memory snapshot of one
 * organisation's rows, so the dashboard, the CSV and the PDF all read the same
 * numbers, and the rules can be tested without a database.
 */

export type Role = 'head' | 'viewer' | 'trainer' | 'student';
export type Band = 'ready' | 'on_track' | 'at_risk' | 'not_started';
export type TestKind = 'daily' | 'weekly' | 'mock' | 'company';
export type AttStatus = 'present' | 'absent' | 'late' | 'excused';

export interface Weights {
  weekly: number;
  daily: number;
  attendance: number;
  attentiveness: number;
  consistency: number;
}

export interface Thresholds {
  ready: number;
  on_track: number;
  attendance_min: number;
  low_test_pct: number;
  readiness_drop: number;
  not_called_days: number;
  edit_window_hours: number;
  marks_due_hours: number;
}

export const DEFAULT_WEIGHTS: Weights = { weekly: 40, daily: 20, attendance: 20, attentiveness: 10, consistency: 10 };
export const DEFAULT_THRESHOLDS: Thresholds = {
  ready: 70,
  on_track: 50,
  attendance_min: 75,
  low_test_pct: 40,
  readiness_drop: 10,
  not_called_days: 7,
  edit_window_hours: 48,
  marks_due_hours: 48,
};

export const WEIGHT_KEYS: (keyof Weights)[] = ['weekly', 'daily', 'attendance', 'attentiveness', 'consistency'];

export const PART_LABELS: Record<keyof Weights, string> = {
  weekly: 'Weekly, mock and company tests',
  daily: 'Daily tests',
  attendance: 'Attendance',
  attentiveness: 'Attentiveness',
  consistency: 'Consistency (last 14 days)',
};

export const BAND_LABELS: Record<Band, string> = {
  ready: 'Ready',
  on_track: 'On track',
  at_risk: 'At risk',
  not_started: 'Not started',
};

export interface Org {
  id: string;
  slug: string;
  name: string;
  short_name: string;
  type: string;
  logo_url: string;
  theme_color: string;
  labels: Record<string, string>;
  status: string;
}

export interface Programme {
  id: string;
  org_id: string;
  name: string;
  starts_on: string;
  ends_on: string;
  weights: Partial<Weights>;
  thresholds: Partial<Thresholds>;
  status: string;
}

export interface Member {
  id: string;
  org_id: string;
  user_id: string;
  role: Role;
  name: string;
  email: string;
  phone: string;
  roll_no: string;
  branch: string;
  section: string;
  year: string;
  parent1_name: string;
  parent1_relation: string;
  parent1_phone: string;
  parent2_name: string;
  parent2_relation: string;
  parent2_phone: string;
  status: string;
  invite_sent_at: string | null;
  activated_at: string | null;
  created_at: string;
}

export interface Batch { id: string; org_id: string; programme_id: string; name: string; status: string; created_at: string }
export interface Assign { id: string; org_id: string; batch_id: string; member_id: string; from_at: string; to_at: string | null }
export interface Session { id: string; org_id: string; batch_id: string; date: string; topic: string; created_by: string; created_at: string }
export interface Attendance {
  org_id: string;
  session_id: string;
  member_id: string;
  status: AttStatus;
  attentiveness: number | null;
  reason_code: string;
  reason_text: string;
  marked_by: string;
  marked_at: string;
}
export interface Test {
  id: string;
  org_id: string;
  programme_id: string;
  batch_id: string | null;
  kind: TestKind;
  title: string;
  company_tag: string;
  date: string;
  max_marks: number;
  pass_pct: number;
  created_by: string;
  created_at: string;
}
export interface Score {
  org_id: string;
  test_id: string;
  member_id: string;
  marks: number | null;
  attempted: boolean;
  attentiveness: number | null;
  entered_by: string;
  entered_at: string;
}
export interface Call {
  id: string;
  org_id: string;
  student_id: string;
  caller_id: string;
  spoke_to: string;
  started_at: string;
  duration_min: number | null;
  outcome: string;
  reason_code: string;
  notes: string;
  follow_up_on: string | null;
  follow_up_done_at: string | null;
  visible_to_student: boolean;
  status: 'pending_notes' | 'done';
  updated_at: string;
}
export interface Note {
  id: string;
  org_id: string;
  student_id: string;
  author_id: string;
  kind: string;
  text: string;
  visible_to_student: boolean;
  created_at: string;
}

export interface Snapshot {
  org: Org;
  programmes: Programme[];
  members: Member[];
  batches: Batch[];
  trainers: Assign[];
  students: Assign[];
  sessions: Session[];
  attendance: Attendance[];
  tests: Test[];
  scores: Score[];
  calls: Call[];
  notes: Note[];
}

// ---------------------------------------------------------------------------
// Dates (IST calendar days, YYYY-MM-DD strings)
// ---------------------------------------------------------------------------

export function istToday(now = new Date()): string {
  return new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** IST calendar day of an ISO timestamp. */
export const istDay = (iso: string): string => istToday(new Date(iso));

export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

const round = (n: number) => Math.round(n);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

export function weightsOf(p: Programme | undefined): Weights {
  const w = { ...DEFAULT_WEIGHTS };
  for (const k of WEIGHT_KEYS) {
    const v = Number(p?.weights?.[k]);
    if (Number.isFinite(v) && v >= 0) w[k] = v;
  }
  return w;
}

export function thresholdsOf(p: Programme | undefined): Thresholds {
  const t = { ...DEFAULT_THRESHOLDS };
  for (const k of Object.keys(t) as (keyof Thresholds)[]) {
    const v = Number(p?.thresholds?.[k]);
    if (Number.isFinite(v) && v >= 0) t[k] = v;
  }
  return t;
}

/** Weights must be whole numbers 0–100 that add up to 100. */
export function validateWeights(input: any): { ok: true; weights: Weights } | { ok: false; error: string } {
  const out = {} as Weights;
  let total = 0;
  for (const k of WEIGHT_KEYS) {
    const v = Number(input?.[k]);
    if (!Number.isInteger(v) || v < 0 || v > 100) return { ok: false, error: `${PART_LABELS[k]} must be a whole number from 0 to 100.` };
    out[k] = v;
    total += v;
  }
  if (total !== 100) return { ok: false, error: `Weights must add up to 100 (now ${total}).` };
  return { ok: true, weights: out };
}

// ---------------------------------------------------------------------------
// Readiness
// ---------------------------------------------------------------------------

export interface AttRow { date: string; status: AttStatus; attentiveness: number | null; reason_code: string; reason_text: string; session_id: string }
export interface ScoreRow { date: string; kind: TestKind; pct: number; attempted: boolean; attentiveness: number | null; test_id: string; title: string }

export interface ReadinessPart { value: number | null; weight: number }
export interface Readiness {
  score: number | null;
  band: Band;
  parts: Record<keyof Weights, ReadinessPart>;
}

export function bandFor(score: number | null, t: Thresholds = DEFAULT_THRESHOLDS): Band {
  if (score === null) return 'not_started';
  if (score >= t.ready) return 'ready';
  if (score >= t.on_track) return 'on_track';
  return 'at_risk';
}

const isTestHeavy = (k: TestKind) => k === 'weekly' || k === 'mock' || k === 'company';

/** Trailing run of absences (excused rows skipped), newest first. */
export function trailingAbsences(att: AttRow[]): number {
  let n = 0;
  for (let i = att.length - 1; i >= 0; i--) {
    const a = att[i];
    if (a.status === 'excused') continue;
    if (a.status === 'absent') n++;
    else break;
  }
  return n;
}

/**
 * Readiness on a given day, from that student's own rows up to and including
 * `asOf`. A part with no data drops out and its weight is shared among the
 * parts that have data; with no data at all the score is null ("Not started").
 */
export function computeReadiness(att: AttRow[], scores: ScoreRow[], weights: Weights, t: Thresholds, asOf: string): Readiness {
  const A = att.filter((a) => a.date <= asOf);
  const S = scores.filter((s) => s.date <= asOf);

  const heavy = S.filter((s) => isTestHeavy(s.kind));
  let weekly: number | null = null;
  if (heavy.length) {
    let num = 0;
    let den = 0;
    heavy.forEach((s, i) => {
      const w = i >= heavy.length - 4 ? 1.5 : 1;
      num += (s.attempted ? s.pct : 0) * w;
      den += w;
    });
    weekly = num / den;
  }

  const daily = avg(S.filter((s) => s.kind === 'daily').slice(-10).map((s) => (s.attempted ? s.pct : 0)));

  const counted = A.filter((a) => a.status !== 'excused');
  const attendance = counted.length
    ? (counted.reduce((n, a) => n + (a.status === 'present' ? 1 : a.status === 'late' ? 0.5 : 0), 0) / counted.length) * 100
    : null;

  const ratings = [
    ...A.filter((a) => a.attentiveness != null).map((a) => ({ date: a.date, r: Number(a.attentiveness) })),
    ...S.filter((s) => s.attentiveness != null).map((s) => ({ date: s.date, r: Number(s.attentiveness) })),
  ]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(-10);
  const meanRating = avg(ratings.map((x) => x.r));
  const attentiveness = meanRating === null ? null : ((meanRating - 1) / 4) * 100;

  const from = addDays(asOf, -13);
  const expected = new Set<string>();
  const active = new Set<string>();
  for (const a of counted) {
    if (a.date < from) continue;
    expected.add(a.date);
    if (a.status === 'present' || a.status === 'late') active.add(a.date);
  }
  for (const s of S) {
    if (s.date < from) continue;
    expected.add(s.date);
    if (s.attempted) active.add(s.date);
  }
  let consistency: number | null = expected.size ? (active.size / expected.size) * 100 : null;
  if (consistency !== null && trailingAbsences(A) >= 3) consistency = Math.max(0, consistency - 15);

  const values: Record<keyof Weights, number | null> = { weekly, daily, attendance, attentiveness, consistency };
  const parts = {} as Record<keyof Weights, ReadinessPart>;
  let num = 0;
  let den = 0;
  for (const k of WEIGHT_KEYS) {
    const v = values[k];
    parts[k] = { value: v === null ? null : round(v), weight: weights[k] };
    if (v !== null && weights[k] > 0) {
      num += v * weights[k];
      den += weights[k];
    }
  }
  const score = den > 0 ? round(num / den) : null;
  return { score, band: bandFor(score, t), parts };
}

// ---------------------------------------------------------------------------
// Index
// ---------------------------------------------------------------------------

export interface Index {
  snap: Snapshot;
  programme: Programme | undefined;
  weights: Weights;
  thresholds: Thresholds;
  members: Map<string, Member>;
  batches: Map<string, Batch>;
  sessions: Map<string, Session>;
  tests: Map<string, Test>;
  /** Current batch of each active student. */
  studentBatch: Map<string, string>;
  /** Current lead trainer of each batch. */
  batchTrainer: Map<string, string>;
  /** Current students of each batch. */
  batchStudents: Map<string, string[]>;
  att: Map<string, AttRow[]>;
  scores: Map<string, ScoreRow[]>;
  calls: Map<string, Call[]>;
  notes: Map<string, Note[]>;
}

const push = <K, V>(m: Map<K, V[]>, k: K, v: V) => {
  const list = m.get(k);
  if (list) list.push(v);
  else m.set(k, [v]);
};
const byDate = <T extends { date: string }>(a: T, b: T) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

export function buildIndex(snap: Snapshot): Index {
  const programme = snap.programmes.find((p) => p.status === 'active') || snap.programmes[0];
  const members = new Map(snap.members.map((m) => [m.id, m]));
  const batches = new Map(snap.batches.map((b) => [b.id, b]));
  const sessions = new Map(snap.sessions.map((s) => [s.id, s]));
  const tests = new Map(snap.tests.map((t) => [t.id, t]));

  const studentBatch = new Map<string, string>();
  const batchStudents = new Map<string, string[]>();
  for (const a of snap.students) {
    if (a.to_at) continue;
    const m = members.get(a.member_id);
    const b = batches.get(a.batch_id);
    if (!m || m.status !== 'active' || !b || b.status !== 'active') continue;
    studentBatch.set(a.member_id, a.batch_id);
  }
  for (const [sid, bid] of studentBatch) push(batchStudents, bid, sid);

  const batchTrainer = new Map<string, string>();
  for (const a of snap.trainers) {
    if (a.to_at) continue;
    batchTrainer.set(a.batch_id, a.member_id);
  }

  const att = new Map<string, AttRow[]>();
  for (const a of snap.attendance) {
    const s = sessions.get(a.session_id);
    if (!s) continue;
    push(att, a.member_id, {
      date: s.date,
      status: a.status,
      attentiveness: a.attentiveness == null ? null : Number(a.attentiveness),
      reason_code: a.reason_code,
      reason_text: a.reason_text,
      session_id: a.session_id,
    });
  }
  for (const list of att.values()) list.sort(byDate);

  const scores = new Map<string, ScoreRow[]>();
  for (const s of snap.scores) {
    const t = tests.get(s.test_id);
    if (!t || !(t.max_marks > 0)) continue;
    const marks = s.marks == null ? 0 : Number(s.marks);
    push(scores, s.member_id, {
      date: t.date,
      kind: t.kind,
      pct: Math.max(0, Math.min(100, (marks / Number(t.max_marks)) * 100)),
      attempted: !!s.attempted && s.marks != null,
      attentiveness: s.attentiveness == null ? null : Number(s.attentiveness),
      test_id: t.id,
      title: t.title,
    });
  }
  for (const list of scores.values()) list.sort(byDate);

  const calls = new Map<string, Call[]>();
  for (const c of snap.calls) push(calls, c.student_id, c);
  for (const list of calls.values()) list.sort((a, b) => (a.started_at < b.started_at ? 1 : -1));

  const notes = new Map<string, Note[]>();
  for (const n of snap.notes) push(notes, n.student_id, n);
  for (const list of notes.values()) list.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));

  return {
    snap,
    programme,
    weights: weightsOf(programme),
    thresholds: thresholdsOf(programme),
    members,
    batches,
    sessions,
    tests,
    studentBatch,
    batchTrainer,
    batchStudents,
    att,
    scores,
    calls,
    notes,
  };
}

export const readinessOf = (idx: Index, studentId: string, asOf: string): Readiness =>
  computeReadiness(idx.att.get(studentId) || [], idx.scores.get(studentId) || [], idx.weights, idx.thresholds, asOf);

// ---------------------------------------------------------------------------
// Student metrics + behind reasons
// ---------------------------------------------------------------------------

export type ReasonCode =
  | 'low_attendance'
  | 'absent_streak'
  | 'low_test'
  | 'readiness_drop'
  | 'skipping_daily'
  | 'not_called'
  | 'low_attention';

export interface Reason { code: ReasonCode; label: string }

export interface StudentMetrics {
  id: string;
  name: string;
  roll_no: string;
  branch: string;
  section: string;
  email: string;
  batch_id: string | null;
  batch_name: string;
  trainer_id: string | null;
  trainer_name: string;
  sessions: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  attendance_pct: number | null;
  attendance_14d: number | null;
  daily_avg: number | null;
  weekly_avg: number | null;
  tests_taken: number;
  last_test: { title: string; pct: number; date: string; attempted: boolean } | null;
  readiness: number | null;
  band: Band;
  change_7d: number | null;
  parts: Record<keyof Weights, ReadinessPart>;
  last_call_at: string | null;
  calls: number;
  follow_up_on: string | null;
  behind: Reason[];
}

const pctOf = (rows: AttRow[]) => {
  const counted = rows.filter((a) => a.status !== 'excused');
  if (!counted.length) return null;
  return round((counted.reduce((n, a) => n + (a.status === 'present' ? 1 : a.status === 'late' ? 0.5 : 0), 0) / counted.length) * 100);
};

export function studentMetrics(idx: Index, studentId: string, today: string): StudentMetrics | null {
  const m = idx.members.get(studentId);
  if (!m) return null;
  const t = idx.thresholds;
  const att = idx.att.get(studentId) || [];
  const sc = idx.scores.get(studentId) || [];
  const calls = idx.calls.get(studentId) || [];
  const batchId = idx.studentBatch.get(studentId) || null;
  const trainerId = batchId ? idx.batchTrainer.get(batchId) || null : null;

  const now = readinessOf(idx, studentId, today);
  const before = readinessOf(idx, studentId, addDays(today, -7));
  const change = now.score !== null && before.score !== null ? now.score - before.score : null;

  const last14 = att.filter((a) => a.date >= addDays(today, -13) && a.date <= today);
  const att14 = pctOf(last14);
  const heavy = sc.filter((s) => isTestHeavy(s.kind));
  const daily = sc.filter((s) => s.kind === 'daily');
  const lastHeavy = heavy[heavy.length - 1];
  const lastAny = sc[sc.length - 1];
  const lastCall = calls[0]?.started_at || null;
  const openFollowUp = calls
    .filter((c) => c.follow_up_on && !c.follow_up_done_at)
    .map((c) => c.follow_up_on as string)
    .sort()[0] || null;

  const behind: Reason[] = [];
  const countedRecent = last14.filter((a) => a.status !== 'excused');
  if (att14 !== null && countedRecent.length >= 3 && att14 < t.attendance_min) {
    behind.push({ code: 'low_attendance', label: `Attendance ${att14}% in the last 14 days` });
  }
  const streak = trailingAbsences(att);
  if (streak >= 2) behind.push({ code: 'absent_streak', label: `Absent ${streak} sessions in a row` });
  if (lastHeavy && (lastHeavy.attempted ? lastHeavy.pct : 0) < t.low_test_pct) {
    behind.push({
      code: 'low_test',
      label: lastHeavy.attempted ? `Scored ${round(lastHeavy.pct)}% in "${lastHeavy.title}"` : `Missed "${lastHeavy.title}"`,
    });
  }
  if (change !== null && change <= -t.readiness_drop) {
    behind.push({ code: 'readiness_drop', label: `Readiness fell ${-change} points this week` });
  }
  const last3Daily = daily.slice(-3);
  if (last3Daily.length === 3 && last3Daily.every((s) => !s.attempted)) {
    behind.push({ code: 'skipping_daily', label: 'Skipped the last 3 daily tests' });
  }
  if (now.band === 'at_risk' && (!lastCall || istDay(lastCall) < addDays(today, -t.not_called_days + 1))) {
    behind.push({ code: 'not_called', label: `At risk and not called in ${t.not_called_days} days` });
  }
  const ratings = [
    ...att.filter((a) => a.attentiveness != null).map((a) => ({ d: a.date, r: Number(a.attentiveness) })),
    ...sc.filter((s) => s.attentiveness != null).map((s) => ({ d: s.date, r: Number(s.attentiveness) })),
  ].sort((a, b) => (a.d < b.d ? -1 : 1));
  const last3r = ratings.slice(-3);
  if (last3r.length === 3 && last3r.every((x) => x.r <= 2)) {
    behind.push({ code: 'low_attention', label: 'Low attentiveness in the last 3 ratings' });
  }

  return {
    id: m.id,
    name: m.name,
    roll_no: m.roll_no,
    branch: m.branch,
    section: m.section,
    email: m.email,
    batch_id: batchId,
    batch_name: batchId ? idx.batches.get(batchId)?.name || '' : '',
    trainer_id: trainerId,
    trainer_name: trainerId ? idx.members.get(trainerId)?.name || '' : '',
    sessions: att.length,
    present: att.filter((a) => a.status === 'present').length,
    late: att.filter((a) => a.status === 'late').length,
    absent: att.filter((a) => a.status === 'absent').length,
    excused: att.filter((a) => a.status === 'excused').length,
    attendance_pct: pctOf(att),
    attendance_14d: att14,
    daily_avg: daily.length ? round(avg(daily.map((s) => (s.attempted ? s.pct : 0))) as number) : null,
    weekly_avg: heavy.length ? round(avg(heavy.map((s) => (s.attempted ? s.pct : 0))) as number) : null,
    tests_taken: sc.filter((s) => s.attempted).length,
    last_test: lastAny ? { title: lastAny.title, pct: round(lastAny.pct), date: lastAny.date, attempted: lastAny.attempted } : null,
    readiness: now.score,
    band: now.band,
    change_7d: change,
    parts: now.parts,
    last_call_at: lastCall,
    calls: calls.length,
    follow_up_on: openFollowUp,
    behind,
  };
}

/** Active students in scope: all (null) or the given batches. */
export function studentsIn(idx: Index, batchIds: string[] | null): string[] {
  const out: string[] = [];
  for (const [sid, bid] of idx.studentBatch) {
    if (!batchIds || batchIds.includes(bid)) out.push(sid);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Trainer scorecard
// ---------------------------------------------------------------------------

export interface TrainerCard {
  id: string;
  name: string;
  email: string;
  phone: string;
  batches: { id: string; name: string }[];
  students: number;
  avg_readiness: number | null;
  change_7d: number | null;
  attendance_7d: number | null;
  sessions_7d: number;
  last_session: string | null;
  unmarked_sessions: number;
  tests_overdue: number;
  at_risk: number;
  at_risk_not_called: number;
  calls_7d: number;
  follow_ups_overdue: number;
  pending_call_notes: number;
  behind: string[];
}

/** Tests that apply to a batch: its own, plus programme-wide tests. */
export const testsForBatch = (idx: Index, batchId: string): Test[] =>
  idx.snap.tests.filter((t) => t.batch_id === batchId || t.batch_id === null);

export function trainerCards(idx: Index, today: string, metrics: Map<string, StudentMetrics>): TrainerCard[] {
  const out: TrainerCard[] = [];
  const weekAgo = addDays(today, -6);
  const attBySession = new Map<string, number>();
  for (const a of idx.snap.attendance) attBySession.set(a.session_id, (attBySession.get(a.session_id) || 0) + 1);
  const scoreCount = new Map<string, Set<string>>();
  for (const s of idx.snap.scores) {
    const set = scoreCount.get(s.test_id) || new Set<string>();
    set.add(s.member_id);
    scoreCount.set(s.test_id, set);
  }

  for (const m of idx.snap.members) {
    if (m.role !== 'trainer' || m.status !== 'active') continue;
    const batchIds = [...idx.batchTrainer.entries()].filter(([, tid]) => tid === m.id).map(([bid]) => bid).filter((b) => idx.batches.get(b)?.status === 'active');
    const sids = studentsIn(idx, batchIds);
    const ms = sids.map((s) => metrics.get(s)).filter(Boolean) as StudentMetrics[];
    const scored = ms.filter((x) => x.readiness !== null);
    const withChange = ms.filter((x) => x.change_7d !== null);

    const sessions = idx.snap.sessions.filter((s) => batchIds.includes(s.batch_id));
    const recent = sessions.filter((s) => s.date >= weekAgo && s.date <= today);
    const last = sessions.map((s) => s.date).filter((d) => d <= today).sort().pop() || null;
    const unmarked = sessions.filter((s) => s.date <= today && !(attBySession.get(s.id) || 0)).length;

    const recentAtt = idx.snap.attendance.filter((a) => {
      const s = idx.sessions.get(a.session_id);
      return s && batchIds.includes(s.batch_id) && s.date >= weekAgo && s.date <= today && a.status !== 'excused';
    });
    const att7 = recentAtt.length
      ? round((recentAtt.reduce((n, a) => n + (a.status === 'present' ? 1 : a.status === 'late' ? 0.5 : 0), 0) / recentAtt.length) * 100)
      : null;

    let overdue = 0;
    const dueBefore = addDays(today, -Math.ceil(idx.thresholds.marks_due_hours / 24));
    for (const bid of batchIds) {
      const roster = new Set(idx.batchStudents.get(bid) || []);
      if (!roster.size) continue;
      for (const t of testsForBatch(idx, bid)) {
        if (t.date > dueBefore) continue;
        const got = [...(scoreCount.get(t.id) || [])].filter((sid) => roster.has(sid)).length;
        if (got < roster.size * 0.5) overdue++;
      }
    }

    const atRisk = ms.filter((x) => x.band === 'at_risk');
    const atRiskNotCalled = atRisk.filter((x) => x.behind.some((r) => r.code === 'not_called')).length;
    const myCalls = idx.snap.calls.filter((c) => c.caller_id === m.id);
    const calls7 = myCalls.filter((c) => istDay(c.started_at) >= weekAgo).length;
    const fuOverdue = myCalls.filter((c) => c.follow_up_on && !c.follow_up_done_at && c.follow_up_on < today).length;
    const pending = myCalls.filter((c) => c.status === 'pending_notes').length;
    const avgR = scored.length ? round(scored.reduce((n, x) => n + (x.readiness as number), 0) / scored.length) : null;
    const change = withChange.length ? round(withChange.reduce((n, x) => n + (x.change_7d as number), 0) / withChange.length) : null;

    const behind: string[] = [];
    if (batchIds.length && (!last || daysBetween(last, today) > 3)) behind.push(last ? `No class logged since ${last}` : 'No class logged yet');
    if (unmarked > 0) behind.push(`${unmarked} session${unmarked > 1 ? 's' : ''} without attendance`);
    if (overdue > 0) behind.push(`Marks missing for ${overdue} test${overdue > 1 ? 's' : ''}`);
    if (atRisk.length && atRiskNotCalled / atRisk.length > 0.3) behind.push(`${atRiskNotCalled} at-risk students not called`);
    if (fuOverdue > 5) behind.push(`${fuOverdue} follow-ups overdue`);
    if (change !== null && change <= -5) behind.push(`Batch readiness fell ${-change} points this week`);

    out.push({
      id: m.id,
      name: m.name,
      email: m.email,
      phone: m.phone,
      batches: batchIds.map((b) => ({ id: b, name: idx.batches.get(b)?.name || '' })),
      students: sids.length,
      avg_readiness: avgR,
      change_7d: change,
      attendance_7d: att7,
      sessions_7d: recent.length,
      last_session: last,
      unmarked_sessions: unmarked,
      tests_overdue: overdue,
      at_risk: atRisk.length,
      at_risk_not_called: atRiskNotCalled,
      calls_7d: calls7,
      follow_ups_overdue: fuOverdue,
      pending_call_notes: pending,
      behind,
    });
  }
  return out.sort((a, b) => b.behind.length - a.behind.length || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------------------
// Overview (dashboard + reports)
// ---------------------------------------------------------------------------

export interface BatchRow {
  id: string;
  name: string;
  trainer_id: string | null;
  trainer_name: string;
  students: number;
  avg_readiness: number | null;
  change_7d: number | null;
  attendance_7d: number | null;
  bands: Record<Band, number>;
  behind: number;
}

export interface Series { id: string; name: string; values: (number | null)[] }

export interface Overview {
  today: string;
  kpis: {
    students: number;
    avg_readiness: number | null;
    change_7d: number | null;
    attendance_7d: number | null;
    tests_7d: number;
    behind: number;
    calls_7d: number;
    trainers_behind: number;
    ready: number;
    at_risk: number;
  };
  batches: BatchRow[];
  readiness_trend: { dates: string[]; series: Series[]; overall: (number | null)[] };
  attendance_trend: { dates: string[]; series: Series[]; overall: (number | null)[] };
  tests: { id: string; title: string; kind: TestKind; date: string; max_marks: number; avg_pct: number | null; by_batch: Record<string, number | null>; taken: number; pass_rate: number | null }[];
  distribution: { label: string; count: number }[];
  heatmap: { dates: string[]; rows: { id: string; name: string; cells: (number | null)[] }[] };
  behind: StudentMetrics[];
  trainers: TrainerCard[];
  students: StudentMetrics[];
}

function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

export function earliestDataDate(idx: Index): string | null {
  let min: string | null = null;
  for (const s of idx.snap.sessions) if (!min || s.date < min) min = s.date;
  for (const t of idx.snap.tests) if (!min || t.date < min) min = t.date;
  return min;
}

/** Everything the dashboards and reports show, for all batches (null) or a subset. */
export function buildOverview(idx: Index, today: string, batchIds: string[] | null, opts: { trendDays?: number; from?: string; to?: string } = {}): Overview {
  const end = opts.to && opts.to < today ? opts.to : today;
  const scopeBatches = idx.snap.batches
    .filter((b) => b.status === 'active' && (!batchIds || batchIds.includes(b.id)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const scopeIds = scopeBatches.map((b) => b.id);
  const sids = studentsIn(idx, scopeIds);

  const metrics = new Map<string, StudentMetrics>();
  for (const s of studentsIn(idx, null)) {
    const m = studentMetrics(idx, s, end);
    if (m) metrics.set(s, m);
  }
  const scoped = sids.map((s) => metrics.get(s)).filter(Boolean) as StudentMetrics[];

  const avgOf = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x !== null);
    return v.length ? round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };
  const emptyBands = (): Record<Band, number> => ({ ready: 0, on_track: 0, at_risk: 0, not_started: 0 });

  const weekAgo = addDays(end, -6);
  // Pre-aggregated attendance per batch and day: { credit, counted }.
  const attAgg = new Map<string, Map<string, { num: number; den: number }>>();
  for (const a of idx.snap.attendance) {
    if (a.status === 'excused' || !idx.studentBatch.has(a.member_id)) continue;
    const s = idx.sessions.get(a.session_id);
    if (!s) continue;
    let byDay = attAgg.get(s.batch_id);
    if (!byDay) attAgg.set(s.batch_id, (byDay = new Map()));
    const cell = byDay.get(s.date) || { num: 0, den: 0 };
    cell.num += a.status === 'present' ? 1 : a.status === 'late' ? 0.5 : 0;
    cell.den += 1;
    byDay.set(s.date, cell);
  }
  const attPctFor = (bids: string[], from: string, to: string): number | null => {
    let num = 0;
    let den = 0;
    for (const bid of bids) {
      const byDay = attAgg.get(bid);
      if (!byDay) continue;
      for (const [d, c] of byDay) {
        if (d < from || d > to) continue;
        num += c.num;
        den += c.den;
      }
    }
    return den ? round((num / den) * 100) : null;
  };

  const batches: BatchRow[] = scopeBatches.map((b) => {
    const ms = (idx.batchStudents.get(b.id) || []).map((s) => metrics.get(s)).filter(Boolean) as StudentMetrics[];
    const bands = emptyBands();
    ms.forEach((x) => bands[x.band]++);
    const tid = idx.batchTrainer.get(b.id) || null;
    return {
      id: b.id,
      name: b.name,
      trainer_id: tid,
      trainer_name: tid ? idx.members.get(tid)?.name || '' : '',
      students: ms.length,
      avg_readiness: avgOf(ms.map((x) => x.readiness)),
      change_7d: avgOf(ms.map((x) => x.change_7d)),
      attendance_7d: attPctFor([b.id], weekAgo, end),
      bands,
      behind: ms.filter((x) => x.behind.length).length,
    };
  });

  // Trend window: the last N days, not before the first recorded class or test.
  const days = Math.max(7, Math.min(120, opts.trendDays || 30));
  let from = addDays(end, -(days - 1));
  const first = earliestDataDate(idx);
  if (opts.from && isDate(opts.from) && opts.from > from) from = opts.from;
  if (first && first > from) from = first;
  if (from > end) from = end;
  const dates = dateRange(from, end);

  const readinessSeries: Series[] = scopeBatches.map((b) => {
    const roster = idx.batchStudents.get(b.id) || [];
    return {
      id: b.id,
      name: b.name,
      values: dates.map((d) => avgOf(roster.map((s) => readinessOf(idx, s, d).score))),
    };
  });
  const overallReadiness = dates.map((d) => avgOf(sids.map((s) => readinessOf(idx, s, d).score)));

  const attSeries: Series[] = scopeBatches.map((b) => ({ id: b.id, name: b.name, values: dates.map((d) => attPctFor([b.id], d, d)) }));
  const overallAtt = dates.map((d) => attPctFor(scopeIds, d, d));

  const roster = new Set(sids);
  const tests = idx.snap.tests
    .filter((t) => t.date <= end && (t.batch_id === null || scopeIds.includes(t.batch_id)))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 12)
    .reverse()
    .map((t) => {
      const rows = idx.snap.scores.filter((s) => s.test_id === t.id && roster.has(s.member_id));
      const pct = (s: Score) => (s.attempted && s.marks != null ? Math.min(100, (Number(s.marks) / t.max_marks) * 100) : 0);
      const by_batch: Record<string, number | null> = {};
      for (const b of scopeBatches) {
        const r = rows.filter((s) => idx.studentBatch.get(s.member_id) === b.id);
        by_batch[b.id] = r.length ? round(r.reduce((n, s) => n + pct(s), 0) / r.length) : null;
      }
      const taken = rows.filter((s) => s.attempted && s.marks != null);
      return {
        id: t.id,
        title: t.title,
        kind: t.kind,
        date: t.date,
        max_marks: t.max_marks,
        avg_pct: rows.length ? round(rows.reduce((n, s) => n + pct(s), 0) / rows.length) : null,
        by_batch,
        taken: taken.length,
        pass_rate: rows.length ? round((rows.filter((s) => pct(s) >= t.pass_pct).length / rows.length) * 100) : null,
      };
    });

  const buckets = [
    { label: '0–29', lo: 0, hi: 29 },
    { label: '30–49', lo: 30, hi: 49 },
    { label: '50–59', lo: 50, hi: 59 },
    { label: '60–69', lo: 60, hi: 69 },
    { label: '70–79', lo: 70, hi: 79 },
    { label: '80–100', lo: 80, hi: 100 },
  ];
  const distribution = [
    ...buckets.map((b) => ({ label: b.label, count: scoped.filter((x) => x.readiness !== null && x.readiness >= b.lo && x.readiness <= b.hi).length })),
    { label: 'No data', count: scoped.filter((x) => x.readiness === null).length },
  ];

  const heatDates = dateRange(addDays(end, -13), end);
  const heatmap = {
    dates: heatDates,
    rows: scopeBatches.map((b) => ({ id: b.id, name: b.name, cells: heatDates.map((d) => attPctFor([b.id], d, d)) })),
  };

  const allTrainers = trainerCards(idx, end, metrics);
  const trainerIds = new Set(scopeBatches.map((b) => idx.batchTrainer.get(b.id)).filter(Boolean) as string[]);
  const trainers = batchIds ? allTrainers.filter((t) => trainerIds.has(t.id)) : allTrainers;

  const behind = scoped
    .filter((x) => x.behind.length)
    .sort((a, b) => b.behind.length - a.behind.length || (a.readiness ?? -1) - (b.readiness ?? -1));

  const bandsAll = emptyBands();
  scoped.forEach((x) => bandsAll[x.band]++);

  return {
    today: end,
    kpis: {
      students: scoped.length,
      avg_readiness: avgOf(scoped.map((x) => x.readiness)),
      change_7d: avgOf(scoped.map((x) => x.change_7d)),
      attendance_7d: attPctFor(scopeIds, weekAgo, end),
      tests_7d: idx.snap.tests.filter((t) => t.date >= weekAgo && t.date <= end && (t.batch_id === null || scopeIds.includes(t.batch_id))).length,
      behind: behind.length,
      calls_7d: idx.snap.calls.filter((c) => roster.has(c.student_id) && istDay(c.started_at) >= weekAgo).length,
      trainers_behind: trainers.filter((t) => t.behind.length).length,
      ready: bandsAll.ready,
      at_risk: bandsAll.at_risk,
    },
    batches,
    readiness_trend: { dates, series: readinessSeries, overall: overallReadiness },
    attendance_trend: { dates, series: attSeries, overall: overallAtt },
    tests,
    distribution,
    heatmap,
    behind,
    trainers,
    students: scoped.sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** One student's readiness for each day in a window (student page chart). */
export function studentTrend(idx: Index, studentId: string, today: string, days = 30): { dates: string[]; values: (number | null)[]; batch_avg: (number | null)[] } {
  let from = addDays(today, -(days - 1));
  const first = earliestDataDate(idx);
  if (first && first > from) from = first;
  if (from > today) from = today;
  const dates = dateRange(from, today);
  const bid = idx.studentBatch.get(studentId);
  const roster = bid ? idx.batchStudents.get(bid) || [] : [];
  return {
    dates,
    values: dates.map((d) => readinessOf(idx, studentId, d).score),
    batch_avg: dates.map((d) => {
      const v = roster.map((s) => readinessOf(idx, s, d).score).filter((x): x is number => x !== null);
      return v.length ? round(v.reduce((a, b) => a + b, 0) / v.length) : null;
    }),
  };
}

/** "What will raise it" lines for the student view. */
export function adviceFor(m: StudentMetrics, t: Thresholds): string[] {
  const out: string[] = [];
  if (m.readiness === null) return ['Your score appears after your first class and first test.'];
  if (m.attendance_pct !== null && m.attendance_pct < t.attendance_min) out.push(`Your attendance is ${m.attendance_pct}%. Attend every session to bring it above ${t.attendance_min}%.`);
  if (m.weekly_avg !== null && m.weekly_avg < 60) out.push(`Your weekly test average is ${m.weekly_avg}%. Revise the topics from your last test and ask your trainer where you lost marks.`);
  if (m.daily_avg !== null && m.daily_avg < 60) out.push('Take every daily test. Small daily scores add up quickly.');
  if (m.behind.some((r) => r.code === 'skipping_daily')) out.push('You skipped the last 3 daily tests. Take the next one.');
  if (!out.length && m.band !== 'ready') out.push(`Keep going. ${t.ready} is the Ready mark.`);
  if (!out.length) out.push('You are in the Ready band. Keep your attendance and test scores steady.');
  return out;
}

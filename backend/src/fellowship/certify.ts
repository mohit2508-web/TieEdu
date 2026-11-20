/**
 * Fellowship HQ phase 6 — certification rules (FELLOWSHIP_PORTAL_PLAN.md §4.10,
 * GLA plan "Pillar 4"). Pure functions, so every rule that decides who is a
 * certified Fellow is unit-tested.
 *
 * The bar has seven conditions, all checked by the system:
 *   1 attendance ≥ 80% of lab days
 *   2 logged practice hours ≥ 450
 *   3 average of all released milestone scores ≥ 60 (every milestone released)
 *   4 capstone score ≥ 65
 *   5 viva at the final milestone passed (≥ 12 of 20)
 *   6 no confirmed integrity case
 *   7 both layers passed: the week-8 technical practical and every agent of the track
 */

import { BAR } from './delivery';

export const BAR_MILESTONE_AVG = 60;
export const BAR_CAPSTONE = 65;
export const BAR_FINAL_VIVA = 12;
export const VIVA_OUT_OF = 20;
/** Pass mark for the week-8 technical practical (owner to confirm). */
export const BAR_PRACTICAL = 60;

/** Grade bands (owner to confirm). Distinction also needs every agent at 85+. */
export const GRADE_RULES = {
  distinction: { milestone_avg: 80, capstone: 80, agent: 85 },
  merit: { milestone_avg: 70, capstone: 70 },
} as const;

/** The agent layer must be renewed every 12 months; a 90-day check follows issue. */
export const AGENT_LAYER_MONTHS = 12;
export const DEPLOY_CHECK_DAYS = 90;
export const DEPLOY_CHECK_GRACE_DAYS = 30;
/** Renewal opens this many days before expiry, using passes from the last RENEW_EVIDENCE_DAYS. */
export const RENEW_WINDOW_DAYS = 60;
export const RENEW_EVIDENCE_DAYS = 90;
/** One extension round per student, after the lab ends. */
export const EXTENSION_DAYS = 30;

export type CondState = 'met' | 'not_met' | 'pending';
export type Grade = 'distinction' | 'merit' | 'pass';

export interface AgentEvidence {
  key: string;
  title: string;
  /** Best passing score, or the latest score when never passed. */
  score: number | null;
  passed: boolean;
  source: 'harness' | 'mentor' | null;
}

export interface BarInput {
  track: string | null;
  attendance_pct: number;
  hours: number;
  /** Milestones scheduled for the track, and the released scores (missing work = 0). */
  milestones_total: number;
  milestone_scores: number[];
  capstone: { score: number; title: string; url: string } | null;
  /** Viva score at the final milestone; null when not held yet. */
  final_viva: number | null;
  integrity_confirmed: boolean;
  practical: { score: number } | null;
  agents: AgentEvidence[];
  /** True once the last lab day has passed: attendance and hours become final. */
  lab_over: boolean;
}

export interface Condition {
  n: number;
  key: string;
  label: string;
  state: CondState;
  detail: string;
}

export interface BarResult {
  conditions: Condition[];
  eligible: boolean;
  /** Conditions that are definitely not met (a pending one is not a failure yet). */
  failing: number[];
  milestone_avg: number | null;
  grade: Grade | null;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function checkBar(x: BarInput): BarResult {
  const c: Condition[] = [];
  const finalOr = (ok: boolean): CondState => (ok ? 'met' : x.lab_over ? 'not_met' : 'pending');

  c.push({ n: 1, key: 'attendance', label: `Attendance at least ${BAR.attendance_pct}%`, state: finalOr(x.attendance_pct >= BAR.attendance_pct), detail: `${x.attendance_pct}%` });
  c.push({ n: 2, key: 'hours', label: `At least ${BAR.hours} practice hours`, state: finalOr(x.hours >= BAR.hours), detail: `${r1(x.hours)} hours` });

  const released = x.milestone_scores.length;
  const avg = released ? r1(x.milestone_scores.reduce((a, b) => a + b, 0) / released) : null;
  const allReleased = x.milestones_total > 0 && released >= x.milestones_total;
  c.push({
    n: 3,
    key: 'milestones',
    label: `Milestone average at least ${BAR_MILESTONE_AVG}`,
    state: allReleased ? (avg! >= BAR_MILESTONE_AVG ? 'met' : 'not_met') : 'pending',
    detail: x.milestones_total ? `${avg ?? '—'} over ${released} of ${x.milestones_total} milestones` : 'No milestones scheduled',
  });

  c.push({
    n: 4,
    key: 'capstone',
    label: `Capstone at least ${BAR_CAPSTONE}`,
    state: x.capstone ? (x.capstone.score >= BAR_CAPSTONE ? 'met' : 'not_met') : 'pending',
    detail: x.capstone ? `${x.capstone.score}` : 'Not scored yet',
  });

  c.push({
    n: 5,
    key: 'viva',
    label: `Final viva at least ${BAR_FINAL_VIVA} of ${VIVA_OUT_OF}`,
    state: x.final_viva === null ? 'pending' : x.final_viva >= BAR_FINAL_VIVA ? 'met' : 'not_met',
    detail: x.final_viva === null ? 'Not held yet' : `${x.final_viva} of ${VIVA_OUT_OF}`,
  });

  c.push({ n: 6, key: 'integrity', label: 'No confirmed integrity case', state: x.integrity_confirmed ? 'not_met' : 'met', detail: x.integrity_confirmed ? 'A case was confirmed' : 'None' });

  const agentsOk = x.agents.length > 0 && x.agents.every((a) => a.passed);
  const anyAgentFailed = x.agents.some((a) => !a.passed && a.score !== null);
  const practicalOk = !!x.practical && x.practical.score >= BAR_PRACTICAL;
  const missing = [
    !x.practical ? 'practical not taken' : !practicalOk ? `practical ${x.practical.score} (needs ${BAR_PRACTICAL})` : null,
    ...x.agents.filter((a) => !a.passed).map((a) => `${a.key} ${a.score === null ? 'not evaluated' : `not passed (${a.score})`}`),
  ].filter(Boolean) as string[];
  c.push({
    n: 7,
    key: 'layers',
    label: 'Technical practical and every agent of the track passed',
    state: practicalOk && agentsOk ? 'met' : (x.practical && !practicalOk) || (x.lab_over && (anyAgentFailed || !x.practical || !agentsOk)) ? 'not_met' : 'pending',
    detail: missing.length ? missing.join('; ') : 'All passed',
  });

  const eligible = !!x.track && c.every((k) => k.state === 'met');
  return { conditions: c, eligible, failing: c.filter((k) => k.state === 'not_met').map((k) => k.n), milestone_avg: avg, grade: eligible ? gradeFor(avg!, x.capstone!.score, x.agents) : null };
}

export function gradeFor(milestoneAvg: number, capstone: number, agents: AgentEvidence[]): Grade {
  const d = GRADE_RULES.distinction;
  if (milestoneAvg >= d.milestone_avg && capstone >= d.capstone && agents.every((a) => (a.score ?? 0) >= d.agent)) return 'distinction';
  if (milestoneAvg >= GRADE_RULES.merit.milestone_avg && capstone >= GRADE_RULES.merit.capstone) return 'merit';
  return 'pass';
}

export const GRADE_LABEL: Record<Grade, string> = { distinction: 'Distinction', merit: 'Merit', pass: 'Pass' };
export const TRACK_LABEL: Record<string, string> = { standard: 'Standard', development: 'Development', fde: 'Forward Deployed Engineer' };

/** A stable fingerprint of what the certificate will say; a batch is refused when it changes. */
export function evidenceKey(x: { track: string | null; grade: Grade | null; milestone_avg: number | null; hours: number; capstone: number | null; agents: AgentEvidence[] }): string {
  return JSON.stringify([x.track, x.grade, x.milestone_avg, Math.floor(x.hours), x.capstone, x.agents.map((a) => [a.key, a.score, a.passed])]);
}

// ---------------------------------------------------------------------------
// Batch preview
// ---------------------------------------------------------------------------

export interface PreviewRow {
  enrol_id: string;
  track: string;
  grade: Grade;
  milestone_avg: number;
  hours: number;
  attendance_pct: number;
  final_viva: number | null;
}

export function batchPreview(rows: PreviewRow[], registered: number, nationalRate: number | null) {
  const byTrack: Record<string, number> = {};
  const byGrade: Record<Grade, number> = { distinction: 0, merit: 0, pass: 0 };
  for (const r of rows) {
    byTrack[r.track] = (byTrack[r.track] || 0) + 1;
    byGrade[r.grade]++;
  }
  const flags: Array<{ enrol_id: string; reason: string }> = [];
  for (const r of rows) {
    if (r.milestone_avg >= 90 && r.final_viva !== null && r.final_viva < 14) flags.push({ enrol_id: r.enrol_id, reason: 'Very high milestone average but a weak final viva. Check the work is their own.' });
    if (r.hours < BAR.hours + 5 && r.attendance_pct < BAR.attendance_pct + 2) flags.push({ enrol_id: r.enrol_id, reason: 'Hours and attendance are both just at the bar. Check the check-in corrections.' });
  }
  const rate = registered ? Math.round((rows.length / registered) * 1000) / 10 : 0;
  const outlier = nationalRate !== null && Math.abs(rate - nationalRate) >= 20 ? `This college certifies ${rate}% of its students; other colleges average ${nationalRate}%. Check before signing.` : null;
  return { count: rows.length, by_track: byTrack, by_grade: byGrade, rate_pct: rate, national_rate_pct: nationalRate, college_outlier: outlier, flags };
}

// ---------------------------------------------------------------------------
// Agent layer: 90-day check and 12-month renewal
// ---------------------------------------------------------------------------

const DAY = 86_400_000;
export function addMonths(d: Date, n: number): Date {
  const x = new Date(d.getTime());
  x.setUTCMonth(x.getUTCMonth() + n);
  return x;
}

export function layerState(validUntil: Date, now = new Date()): 'valid' | 'renewal_due' | 'expired' {
  if (now >= validUntil) return 'expired';
  if (validUntil.getTime() - now.getTime() <= RENEW_WINDOW_DAYS * DAY) return 'renewal_due';
  return 'valid';
}

/** Every brief of the track needs a pass within the last RENEW_EVIDENCE_DAYS. */
export function renewBlocker(validUntil: Date, lastPassPerBrief: Array<{ key: string; at: Date | null }>, now = new Date()): string | null {
  if (layerState(validUntil, now) === 'valid') return `Renewal opens ${RENEW_WINDOW_DAYS} days before the agent layer expires.`;
  const stale = lastPassPerBrief.filter((b) => !b.at || now.getTime() - b.at.getTime() > RENEW_EVIDENCE_DAYS * DAY).map((b) => b.key);
  if (stale.length) return `Needs a passing evaluation in the last ${RENEW_EVIDENCE_DAYS} days for: ${stale.join(', ')}.`;
  return null;
}

/** An early renewal extends from the current expiry; a late one from today. */
export function renewedUntil(validUntil: Date, now = new Date()): Date {
  return addMonths(validUntil > now ? validUntil : now, AGENT_LAYER_MONTHS);
}

/** The 90-day post-deployment check: every brief passes again after day 90 (from day 80). */
export function deployCheck(issuedAt: Date, lastPassPerBrief: Array<{ key: string; at: Date | null }>, now = new Date()): 'not_due' | 'passed' | 'due' | 'missed' {
  const from = issuedAt.getTime() + (DEPLOY_CHECK_DAYS - 10) * DAY;
  if (lastPassPerBrief.length && lastPassPerBrief.every((b) => b.at && b.at.getTime() >= from)) return 'passed';
  const age = (now.getTime() - issuedAt.getTime()) / DAY;
  if (age < DEPLOY_CHECK_DAYS) return 'not_due';
  return age <= DEPLOY_CHECK_DAYS + DEPLOY_CHECK_GRACE_DAYS ? 'due' : 'missed';
}

/** Why a student cannot get an extension round, or null. */
export function extensionBlocker(bar: BarResult, labOver: boolean, hadOne: boolean): string | null {
  if (!labOver) return 'Extension rounds start after the last lab day.';
  if (bar.eligible) return 'This student already meets the bar.';
  if (hadOne) return 'Each student gets one extension round.';
  if (bar.conditions.find((k) => k.key === 'integrity')?.state === 'not_met') return 'A confirmed integrity case cannot be fixed by an extension.';
  if (bar.conditions.find((k) => k.key === 'attendance')?.state === 'not_met') return 'Attendance is final once the lab ends.';
  return null;
}

/**
 * Fellowship HQ phase 6 — partners and demand (FELLOWSHIP_PORTAL_PLAN.md §4.11).
 * Pure rules: the employer pipeline, Demo Day slots, interview requests and
 * outcome totals. Nothing here promises a job; outcomes are counted only when
 * the student confirms them, and public totals hide small numbers.
 */

export const EMPLOYER_STAGES = ['lead', 'contacted', 'interested', 'mou', 'active', 'repeat', 'lost'] as const;
export type EmployerStage = (typeof EMPLOYER_STAGES)[number];
export const STAGE_LABEL: Record<EmployerStage, string> = {
  lead: 'Lead',
  contacted: 'Contacted',
  interested: 'Interested',
  mou: 'MoU signed',
  active: 'Active hiring',
  repeat: 'Repeat hiring',
  lost: 'Lost',
};
export const isEmployerStage = (v: unknown): v is EmployerStage => typeof v === 'string' && (EMPLOYER_STAGES as readonly string[]).includes(v);

/** An employer with no activity for this long shows as stale and alerts its owner. */
export const EMPLOYER_STALE_DAYS = 14;

/**
 * Moving forward one step needs nothing; skipping steps, moving back or
 * marking lost needs a reason. Hiring stages need a verified recruiter
 * account (the existing recruiter verification), so unverified companies
 * never reach students.
 */
export function stageMoveError(from: EmployerStage, to: EmployerStage, verified: boolean, reason: string): string | null {
  if (from === to) return 'The employer is already at that stage.';
  const order = EMPLOYER_STAGES.indexOf.bind(EMPLOYER_STAGES);
  if ((to === 'active' || to === 'repeat' || to === 'mou') && !verified) return 'Link a verified recruiter account before moving to this stage.';
  const oneStep = to !== 'lost' && from !== 'lost' && order(to) === order(from) + 1;
  if (!oneStep && !reason.trim()) return to === 'lost' ? 'Say why the employer was lost.' : 'Skipping or going back a stage needs a reason.';
  return null;
}

export function isStale(lastActivity: Date, stage: EmployerStage, now = new Date()): boolean {
  if (stage === 'lost') return false;
  return now.getTime() - lastActivity.getTime() > EMPLOYER_STALE_DAYS * 86_400_000;
}

// ---------------------------------------------------------------------------
// Demo Day
// ---------------------------------------------------------------------------

export const DEMO_SLOT_MINUTES = 15;

export function demoSlots(startsAt: Date, count: number, minutes = DEMO_SLOT_MINUTES): Date[] {
  const n = Math.max(0, Math.min(200, Math.floor(count)));
  return Array.from({ length: n }, (_, i) => new Date(startsAt.getTime() + i * minutes * 60_000));
}

// ---------------------------------------------------------------------------
// Interviews: the student accepts before any contact detail is shared
// ---------------------------------------------------------------------------

export type InterviewStatus = 'requested' | 'accepted' | 'declined' | 'withdrawn' | 'done' | 'no_show';
const NEXT: Record<InterviewStatus, InterviewStatus[]> = {
  requested: ['accepted', 'declined', 'withdrawn'],
  accepted: ['done', 'no_show', 'withdrawn'],
  declined: [],
  withdrawn: [],
  done: [],
  no_show: [],
};
export function interviewMoveError(from: InterviewStatus, to: InterviewStatus, by: 'student' | 'staff'): string | null {
  if (!NEXT[from]?.includes(to)) return `An interview that is ${from} cannot become ${to}.`;
  if ((to === 'accepted' || to === 'declined') && by !== 'student') return 'Only the student can accept or decline.';
  if ((to === 'done' || to === 'no_show' || to === 'withdrawn') && by !== 'staff') return 'Only the partnerships team records this.';
  return null;
}
/** Contact details go to the employer only after the student says yes. */
export const contactShared = (s: InterviewStatus) => s === 'accepted' || s === 'done' || s === 'no_show';

// ---------------------------------------------------------------------------
// Outcomes
// ---------------------------------------------------------------------------

export const OUTCOME_KINDS = ['interview', 'offer', 'gig', 'joined'] as const;
export type OutcomeKind = (typeof OUTCOME_KINDS)[number];
export const isOutcomeKind = (v: unknown): v is OutcomeKind => typeof v === 'string' && (OUTCOME_KINDS as readonly string[]).includes(v);

/** Pay is recorded in bands only, never exact salaries. */
export const CTC_BANDS = ['under_3', '3_5', '5_8', '8_12', '12_plus'] as const;
export type CtcBand = (typeof CTC_BANDS)[number];
export const CTC_LABEL: Record<CtcBand, string> = { under_3: 'Under ₹3 LPA', '3_5': '₹3–5 LPA', '5_8': '₹5–8 LPA', '8_12': '₹8–12 LPA', '12_plus': '₹12 LPA and above' };

export interface OutcomeInput {
  kind: string;
  employer_name: string;
  ctc_band?: string | null;
  gig_value_inr?: number | null;
  occurred_on: string;
}

export function validateOutcome(o: OutcomeInput, today = new Date()): string | null {
  if (!isOutcomeKind(o.kind)) return 'Choose interview, offer, gig or joined.';
  if (String(o.employer_name || '').trim().length < 2) return 'Name the employer or client.';
  const d = new Date(`${String(o.occurred_on).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return 'Give the date it happened.';
  if (d.getTime() > today.getTime() + 86_400_000) return 'An outcome cannot be in the future.';
  if ((o.kind === 'offer' || o.kind === 'joined') && !(CTC_BANDS as readonly string[]).includes(String(o.ctc_band))) return 'Choose the pay band for an offer or a joining.';
  if (o.kind !== 'offer' && o.kind !== 'joined' && o.ctc_band) return 'Pay bands are only for offers and joinings.';
  if (o.kind === 'gig' && !(Number(o.gig_value_inr) > 0 && Number(o.gig_value_inr) <= 10_000_000)) return 'Give the gig value in rupees.';
  if (o.kind !== 'gig' && o.gig_value_inr) return 'A value is only for gigs.';
  return null;
}

/** Public totals hide any count under this. */
export const MIN_PUBLIC_COUNT = 5;

export interface OutcomeRow {
  enrol_id: string;
  kind: OutcomeKind;
  ctc_band: CtcBand | null;
  gig_value_inr: number | null;
  confirmed: boolean;
}

/**
 * Totals of confirmed outcomes: students (not events) per kind, pay bands for
 * joinings, gig value. For the public, counts below MIN_PUBLIC_COUNT become
 * null ("fewer than 5"), so no single student can be picked out.
 */
export function outcomeTotals(rows: OutcomeRow[], certified: number, forPublic: boolean) {
  const ok = rows.filter((r) => r.confirmed);
  const hide = (n: number) => (forPublic && n < MIN_PUBLIC_COUNT ? null : n);
  const students = (k: OutcomeKind) => new Set(ok.filter((r) => r.kind === k).map((r) => r.enrol_id)).size;
  const bands: Record<string, number | null> = {};
  for (const b of CTC_BANDS) bands[b] = hide(new Set(ok.filter((r) => r.kind === 'joined' && r.ctc_band === b).map((r) => r.enrol_id)).size);
  const gigs = ok.filter((r) => r.kind === 'gig');
  return {
    certified: hide(certified),
    interviewed: hide(students('interview')),
    offered: hide(students('offer')),
    joined: hide(students('joined')),
    gig_students: hide(students('gig')),
    gig_value_inr: forPublic && gigs.length < MIN_PUBLIC_COUNT ? null : gigs.reduce((a, r) => a + Number(r.gig_value_inr || 0), 0),
    joined_by_band: bands,
  };
}

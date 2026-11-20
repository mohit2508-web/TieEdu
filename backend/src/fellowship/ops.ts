/**
 * Fellowship HQ phase 8 — finance, people, support and reports
 * (FELLOWSHIP_PORTAL_PLAN.md §4.12–4.15, §8). Pure rules only.
 */

// ---------------------------------------------------------------------------
// Finance
// ---------------------------------------------------------------------------

export const INVOICE_KINDS = ['advance', 'milestone', 'outcome', 'other'] as const;
export type InvoiceKind = (typeof INVOICE_KINDS)[number];
export type InvoiceStatus = 'draft' | 'issued' | 'part_paid' | 'paid' | 'cancelled';

/** Invoice numbers run per financial year (April–March): TFI/2026-27/0001. */
export function financialYear(d: Date): string {
  const ist = new Date(d.getTime() + 330 * 60_000);
  const y = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}
export const invoiceNumber = (fy: string, seq: number) => `TFI/${fy}/${String(seq).padStart(4, '0')}`;

export function gstOf(amount: number, gstPct: number): number {
  return Math.round((amount * gstPct) / 100);
}

/** Paid, part paid or still issued, from the payments against the total. */
export function paymentStatus(total: number, paid: number, current: InvoiceStatus): InvoiceStatus {
  if (current === 'draft' || current === 'cancelled') return current;
  if (paid >= total) return 'paid';
  if (paid > 0) return 'part_paid';
  return 'issued';
}

export const AGEING_BUCKETS = ['current', '1_30', '31_60', '61_90', '90_plus'] as const;
export type AgeingBucket = (typeof AGEING_BUCKETS)[number];
export function ageingBucket(dueOn: string, today: string): AgeingBucket {
  const days = Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueOn}T00:00:00Z`)) / 86_400_000);
  if (days <= 0) return 'current';
  if (days <= 30) return '1_30';
  if (days <= 60) return '31_60';
  if (days <= 90) return '61_90';
  return '90_plus';
}
export const daysOverdue = (dueOn: string, today: string) => Math.max(0, Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueOn}T00:00:00Z`)) / 86_400_000));

/** Overdue reminders (plan §8): finance at 7 days, the College Advisor at 15. */
export const OVERDUE_FINANCE_DAYS = 7;
export const OVERDUE_ADVISOR_DAYS = 15;

/** What TiEEdu guarantees (the guarantee ladder): a miss earns the college a fee credit. */
export const GUARANTEE_ITEMS = {
  test: 'The entry test ran as scheduled for every registered student',
  track: 'Every student was given a track',
  hours: 'The planned lab hours were delivered',
  mentor_ratio: 'Mentors and TAs were present at the agreed ratio',
  grading: 'Milestones were graded and double-checked on time',
  certificate: 'Certificates were issued for every student who met the bar',
} as const;
export type GuaranteeItem = keyof typeof GUARANTEE_ITEMS;
export const isGuaranteeItem = (v: unknown): v is GuaranteeItem => typeof v === 'string' && Object.prototype.hasOwnProperty.call(GUARANTEE_ITEMS, v);

export function creditError(kind: string, amount: number, reason: string, item: string | null, refundable: number): string | null {
  if (kind !== 'credit' && kind !== 'refund') return 'Choose a credit note or a refund.';
  if (!(amount > 0)) return 'The amount must be more than zero.';
  if (reason.trim().length < 15) return 'Explain what happened in a full sentence; the programme head and the college read it.';
  if (kind === 'credit' && !isGuaranteeItem(item) && item !== 'goodwill') return 'Say which guarantee was missed (or "goodwill").';
  if (kind === 'refund' && amount > refundable) return `A refund cannot be more than what was paid and not yet refunded (₹${refundable.toLocaleString('en-IN')}).`;
  return null;
}

export const COST_KINDS = ['mentor', 'ta', 'llm', 'travel', 'venue', 'other'] as const;

/** Margin per college: invoiced (net of credits) minus costs. */
export function margin(x: { invoiced: number; credits: number; refunds: number; costs: number }) {
  const revenue = x.invoiced - x.credits - x.refunds;
  const m = revenue - x.costs;
  return { revenue_inr: revenue, costs_inr: x.costs, margin_inr: m, margin_pct: revenue > 0 ? Math.round((m / revenue) * 1000) / 10 : null };
}

// ---------------------------------------------------------------------------
// People: load and hiring
// ---------------------------------------------------------------------------

/** A mentor's comfortable load: 2 pods of 10 students and 25 open reviews. Over 110% is flagged. */
export const MENTOR_CAPACITY = { students: 20, open_reviews: 25 };
export const OVERLOAD_PCT = 110;
export function loadPct(students: number, openReviews: number): number {
  return Math.round(Math.max(students / MENTOR_CAPACITY.students, openReviews / MENTOR_CAPACITY.open_reviews) * 100);
}

export const HIRING_STAGES = ['applied', 'screened', 'trial', 'hired', 'rejected', 'withdrawn'] as const;
export type HiringStage = (typeof HIRING_STAGES)[number];
/** A trial lesson below this is not a hire. */
export const TRIAL_PASS = 70;

export function hiringMoveError(from: HiringStage, to: HiringStage, trialScore: number | null, reason: string): string | null {
  if (from === 'hired' || from === 'rejected' || from === 'withdrawn') return `This candidate is already ${from}.`;
  if (to === 'rejected' || to === 'withdrawn') return reason.trim().length < 5 ? 'Give the reason.' : null;
  const order: HiringStage[] = ['applied', 'screened', 'trial', 'hired'];
  if (order.indexOf(to) !== order.indexOf(from) + 1) return 'Move one stage at a time: applied → screened → trial lesson → hired.';
  if (to === 'hired' && (trialScore === null || trialScore < TRIAL_PASS)) return `Hire only after a trial lesson scored ${TRIAL_PASS} or more.`;
  return null;
}

export const TRAINING_KINDS = ['onboarding', 'facilitator_credential', 'calibration', 'other'] as const;

// ---------------------------------------------------------------------------
// Support desk
// ---------------------------------------------------------------------------

export const TICKET_CATEGORIES = ['account', 'registration', 'test', 'lab', 'milestones', 'agents', 'certificate', 'payment', 'other'] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];
export const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];

/** Levels: 0 campus (TA or mentor), 1 College Advisor, 2 HQ support, 3 central (programme head and product). */
export const LEVEL_LABEL = ['Campus', 'College Advisor', 'HQ support', 'Central'];

/**
 * When the next response is due (plan §4.14): same day on campus (by 20:00
 * IST; after 16:00 it rolls to noon the next day), 24 hours for the College
 * Advisor, 48 hours for HQ support and central. On a test day every ticket
 * from that college is due in 4 hours, and urgent tickets always are.
 */
export function slaDue(level: number, createdAt: Date, testDay: boolean, priority: Priority): Date {
  if (testDay || priority === 'urgent') return new Date(createdAt.getTime() + 4 * 3_600_000);
  if (level === 0) {
    const ist = new Date(createdAt.getTime() + 330 * 60_000);
    const h = ist.getUTCHours();
    const base = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - 330 * 60_000;
    return new Date(h < 16 ? base + 20 * 3_600_000 : base + 36 * 3_600_000);
  }
  return new Date(createdAt.getTime() + (level === 1 ? 24 : 48) * 3_600_000);
}

/** Ten tickets on the same issue in a week make a pattern alert to product. */
export const PATTERN_COUNT = 10;
export const PATTERN_DAYS = 7;
export const issueKey = (category: string, issue: string | null) => `${category}:${(issue || 'general').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`;

/** A macro body with {{name}} filled in. */
export const fillMacro = (body: string, name: string) => body.replace(/\{\{\s*name\s*\}\}/g, name.split(/\s+/)[0] || 'there');

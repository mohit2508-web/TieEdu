/**
 * Fellowship HQ phase 7 — selling to colleges (FELLOWSHIP_PORTAL_PLAN.md §4.2, §7.1).
 * Pure rules: the pipeline and its exit criteria, staleness, dedupe, the
 * pricing calculator and price floor, the standard MoU and its diff, email
 * sequences, and the student-campaign frequency cap.
 */

// ---------------------------------------------------------------------------
// Pipeline
// ---------------------------------------------------------------------------

export const SALES_STAGES = ['lead', 'contacted', 'qualified', 'demo', 'proposal', 'negotiation', 'mou_signed', 'onboarding', 'live', 'renewal', 'lost'] as const;
export type SalesStage = (typeof SALES_STAGES)[number];
export const isSalesStage = (v: unknown): v is SalesStage => typeof v === 'string' && (SALES_STAGES as readonly string[]).includes(v);

export const SALES_STAGE_LABEL: Record<SalesStage, string> = {
  lead: 'Lead',
  contacted: 'Contacted',
  qualified: 'Qualified',
  demo: 'Meeting / demo',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  mou_signed: 'MoU signed',
  onboarding: 'Onboarding',
  live: 'Live',
  renewal: 'Renewal / expansion',
  lost: 'Lost',
};

/** Probability used for the weighted forecast. */
export const STAGE_WEIGHT: Record<SalesStage, number> = { lead: 0.05, contacted: 0.1, qualified: 0.25, demo: 0.4, proposal: 0.55, negotiation: 0.7, mou_signed: 0.9, onboarding: 1, live: 1, renewal: 1, lost: 0 };

export const LOST_REASONS = ['price', 'timing', 'competitor', 'no_lab', 'not_a_fit', 'other'] as const;
export type LostReason = (typeof LOST_REASONS)[number];

/** What is known about a lead, for the exit criteria. */
export interface LeadFacts {
  has_decision_maker: boolean;
  /** A call, meeting, visit or demo was logged. */
  conversations: number;
  final_year_size: number | null;
  lab_seats: number | null;
  bandwidth_link_sent: boolean;
  budget_window: string;
  demo_held: boolean;
  case_study_shown: boolean;
  proposal: 'none' | 'draft' | 'pending' | 'approved' | 'sent';
  mou: 'none' | 'draft' | 'pending' | 'approved' | 'signed';
  programme_linked: boolean;
  programme_stage: string | null;
  outcome_report_shared: boolean;
}

/** The criteria to LEAVE a stage (all required), per plan §4.2. */
export function exitCriteria(stage: SalesStage, f: LeadFacts): Array<{ label: string; met: boolean }> {
  switch (stage) {
    case 'lead':
      return [{ label: 'A decision-maker is named among the contacts', met: f.has_decision_maker }];
    case 'contacted':
      return [{ label: 'A first real conversation is logged (call, meeting, visit or demo)', met: f.conversations > 0 }];
    case 'qualified':
      return [
        { label: 'Final-year batch size recorded', met: (f.final_year_size || 0) > 0 },
        { label: 'Lab seats recorded', met: (f.lab_seats || 0) > 0 },
        { label: 'Bandwidth test link sent', met: f.bandwidth_link_sent },
        { label: 'Budget window recorded', met: f.budget_window.trim().length > 0 },
        { label: 'Decision-maker identified', met: f.has_decision_maker },
      ];
    case 'demo':
      return [
        { label: 'Demo held and logged', met: f.demo_held },
        { label: 'GLA case study shown', met: f.case_study_shown },
      ];
    case 'proposal':
      return [{ label: 'A proposal is approved (or needed no approval) and sent', met: f.proposal === 'sent' }];
    case 'negotiation':
      return [{ label: 'The MoU is signed and the signed PDF uploaded', met: f.mou === 'signed' }];
    case 'mou_signed':
      return [{ label: 'Handed over: the college programme is created with its advisor', met: f.programme_linked }];
    case 'onboarding':
      return [{ label: 'The lab has started', met: f.programme_stage === 'lab' || f.programme_stage === 'completed' }];
    case 'live':
      return [{ label: 'The outcome report is shared with the college', met: f.outcome_report_shared }];
    default:
      return [];
  }
}

/**
 * Forward one stage at a time, only when the current stage's exit criteria
 * are all met. Going back needs a reason. Lost needs a reason category and a
 * note; a lost lead reopens to Lead with a reason.
 */
export function stageMoveError(from: SalesStage, to: SalesStage, f: LeadFacts, reason: string, lostReason?: string | null): string | null {
  if (from === to) return 'The lead is already at that stage.';
  const order = (s: SalesStage) => SALES_STAGES.indexOf(s);
  if (to === 'lost') {
    if (!lostReason || !(LOST_REASONS as readonly string[]).includes(lostReason)) return 'Choose why the lead was lost.';
    if (reason.trim().length < 5) return 'Add a short note on why it was lost.';
    return null;
  }
  if (from === 'lost') return to === 'lead' ? (reason.trim().length < 5 ? 'Say why the lead is being reopened.' : null) : 'A lost lead reopens as a Lead first.';
  if (order(to) < order(from)) return reason.trim().length < 5 ? 'Moving a lead back needs a reason.' : null;
  if (order(to) > order(from) + 1) return 'Move one stage at a time; each stage has its own checks.';
  const missing = exitCriteria(from, f).filter((k) => !k.met);
  if (missing.length) return `Not yet: ${missing.map((k) => k.label.toLowerCase()).join('; ')}.`;
  return null;
}

/** A lead is stale after 7 days without activity, or when its next step is missing or overdue. */
export const LEAD_STALE_DAYS = 7;
export function leadStale(lastActivity: Date, nextStepAt: Date | null, stage: SalesStage, now = new Date()): string | null {
  if (stage === 'lost' || stage === 'live' || stage === 'renewal') return null;
  if (!nextStepAt) return 'No next step';
  if (nextStepAt.getTime() < now.getTime() - 86_400_000) return 'Next step overdue';
  if (now.getTime() - lastActivity.getTime() > LEAD_STALE_DAYS * 86_400_000) return 'No activity for 7 days';
  return null;
}

/** Dedupe keys: the AISHE code, and the website's domain without "www.". */
export function normAishe(v: unknown): string | null {
  const s = String(v || '').trim().toUpperCase().replace(/\s+/g, '');
  return /^[CSU]-\d{3,6}$/.test(s) ? s : s ? s.slice(0, 20) : null;
}
export function domainOf(v: unknown): string | null {
  const s = String(v || '').trim().toLowerCase();
  if (!s) return null;
  try {
    const u = new URL(/^https?:\/\//.test(s) ? s : `https://${s}`);
    return u.hostname.replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Pricing calculator and price floor
// ---------------------------------------------------------------------------

export interface PricingSettings {
  /** List price per student, in rupees, before GST. */
  price_per_student_inr: number;
  /** Below this per-student price, the programme head must approve. */
  floor_per_student_inr: number;
  /** Delivery cost per student (mentors, TAs, AI, travel), for the margin. */
  cost_per_student_inr: number;
  gst_pct: number;
  /** Payment schedule; must add up to 100. */
  advance_pct: number;
  milestone_pct: number;
  outcome_pct: number;
}

/** Placeholders until the owner sets real numbers in HQ (plan §12 item 3). */
export const DEFAULT_PRICING: PricingSettings = {
  price_per_student_inr: 25000,
  floor_per_student_inr: 18000,
  cost_per_student_inr: 15000,
  gst_pct: 18,
  advance_pct: 30,
  milestone_pct: 50,
  outcome_pct: 20,
};

export function pricingError(p: PricingSettings): string | null {
  const nums = [p.price_per_student_inr, p.floor_per_student_inr, p.cost_per_student_inr, p.gst_pct, p.advance_pct, p.milestone_pct, p.outcome_pct];
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return 'Every number must be zero or more.';
  if (p.floor_per_student_inr > p.price_per_student_inr) return 'The floor cannot be above the list price.';
  if (p.floor_per_student_inr < p.cost_per_student_inr) return 'The floor must cover the delivery cost.';
  if (p.advance_pct + p.milestone_pct + p.outcome_pct !== 100) return 'The payment schedule must add up to 100.';
  if (p.gst_pct > 28) return 'GST looks wrong.';
  return null;
}

export interface QuoteInput {
  students: number;
  discount_pct: number;
}

export function quote(input: QuoteInput, p: PricingSettings) {
  const students = Math.floor(Number(input.students));
  const discount = Number(input.discount_pct);
  if (!(students >= 10 && students <= 20000)) throw new Error('Quote for 10 to 20,000 students.');
  if (!(discount >= 0 && discount <= 60)) throw new Error('A discount is between 0 and 60.');
  const per = Math.round(p.price_per_student_inr * (1 - discount / 100));
  const subtotal = per * students;
  const gst = Math.round((subtotal * p.gst_pct) / 100);
  const margin = per - p.cost_per_student_inr;
  const schedule = [
    { label: 'Advance on signing', pct: p.advance_pct, inr: Math.round((subtotal * p.advance_pct) / 100) },
    { label: 'On reaching the mid-lab milestone', pct: p.milestone_pct, inr: Math.round((subtotal * p.milestone_pct) / 100) },
    { label: 'After the outcome report', pct: p.outcome_pct, inr: 0 },
  ];
  schedule[2].inr = subtotal - schedule[0].inr - schedule[1].inr;
  const below_floor = per < p.floor_per_student_inr;
  return {
    students,
    discount_pct: discount,
    list_per_student_inr: p.price_per_student_inr,
    per_student_inr: per,
    subtotal_inr: subtotal,
    gst_inr: gst,
    total_inr: subtotal + gst,
    margin_per_student_inr: margin,
    margin_pct: per ? Math.round((margin / per) * 1000) / 10 : 0,
    schedule,
    below_floor,
    /** Who must approve: none, the sales manager (any discount), the programme head (below floor). */
    approval: below_floor ? ('programme_head' as const) : discount > 0 ? ('sales_manager' as const) : ('none' as const),
  };
}
export type Quote = ReturnType<typeof quote>;

export const inr = (n: number) => `Rs ${Math.round(n).toLocaleString('en-IN')}`;

// ---------------------------------------------------------------------------
// The standard MoU (draft until the owner's legal review: plan §12 item 5)
// ---------------------------------------------------------------------------

export interface Clause {
  id: string;
  title: string;
  text: string;
}

export const MOU_VERSION = 'std-2026-11-draft';

export const STANDARD_MOU: Clause[] = [
  { id: 'parties', title: 'Parties', text: 'This memorandum is between TiEEdu and {{college}} ("the College") for the TiEEdu Final Year Fellowship, cohort {{cohort}}.' },
  { id: 'scope', title: 'Scope', text: 'TiEEdu runs the entry assessment, maps each student to the Standard, Development or Forward Deployed Engineer track, delivers about 500 hours of track practice in the College lab, and certifies students who meet the published bar.' },
  { id: 'students', title: 'Students', text: 'Up to {{students}} final-year students may take part. Students register with their college roll number and give their own consent to how their data is used.' },
  { id: 'college', title: 'What the College provides', text: 'A lab with one working computer per student, a tested internet connection, a faculty coordinator, the final-year roll list, and time in the timetable for the lab blocks.' },
  { id: 'tieedu', title: 'What TiEEdu provides', text: 'The assessment and its question bank, mentors and teaching assistants at the agreed ratio, the practice briefs, the evaluation of every milestone and agent, certificates with a public verify page, and weekly reports to the College.' },
  { id: 'fees', title: 'Fees', text: 'The fee is {{per_student}} per student before GST, for {{students}} students: {{subtotal}} before GST. It is paid in three parts: {{schedule}}.' },
  { id: 'outcomes', title: 'Outcomes', text: 'Interviews, offers and joinings depend on each student and on employers. TiEEdu reports the real numbers, confirmed by the students themselves, and makes no promise of any job, placement or salary.' },
  { id: 'data', title: 'Data and privacy', text: 'Student data is handled under the Digital Personal Data Protection Act. Reports to the College show totals for the batch, not individual scores. Employers see a student only after the student opts in.' },
  { id: 'term', title: 'Term and ending', text: 'This memorandum runs from signing until the end of the cohort. Either party may end it with 30 days of written notice; fees for work already delivered remain payable.' },
  { id: 'disputes', title: 'Disputes', text: 'The parties will first try to settle any dispute by talking. If that fails, disputes go to the courts with jurisdiction over the College.' },
];

export interface MouFill {
  college: string;
  cohort: string;
  students: number;
  per_student_inr: number;
  subtotal_inr: number;
  schedule: Array<{ label: string; pct: number; inr: number }>;
}

export function fillClauses(clauses: Clause[], f: MouFill): Clause[] {
  const map: Record<string, string> = {
    college: f.college,
    cohort: f.cohort,
    students: f.students.toLocaleString('en-IN'),
    per_student: inr(f.per_student_inr),
    subtotal: inr(f.subtotal_inr),
    schedule: f.schedule.map((s) => `${s.label.toLowerCase()} (${s.pct}%, ${inr(s.inr)})`).join('; '),
  };
  return clauses.map((c) => ({ ...c, text: c.text.replace(/\{\{(\w+)\}\}/g, (_, k) => map[k] ?? `{{${k}}}`) }));
}

/** Clauses that differ from the filled standard: changed, removed or added. */
export function mouDiff(clauses: Clause[], standardFilled: Clause[]) {
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
  const std = new Map(standardFilled.map((c) => [c.id, c]));
  const changed = clauses.filter((c) => std.has(c.id) && norm(std.get(c.id)!.text) !== norm(c.text)).map((c) => c.id);
  const added = clauses.filter((c) => !std.has(c.id)).map((c) => c.id);
  const removed = standardFilled.filter((c) => !clauses.some((x) => x.id === c.id)).map((c) => c.id);
  return { changed, added, removed, standard: !changed.length && !added.length && !removed.length };
}

// ---------------------------------------------------------------------------
// Email sequences to college contacts
// ---------------------------------------------------------------------------

export const LAWFUL_BASES = ['consent', 'legitimate_interest'] as const;
export type LawfulBasis = (typeof LAWFUL_BASES)[number];

export interface SequenceStep {
  day: number;
  subject: string;
  body: string;
}

export function sequenceError(steps: SequenceStep[]): string | null {
  if (!Array.isArray(steps) || steps.length < 1 || steps.length > 6) return 'A sequence has 1 to 6 emails.';
  let last = -1;
  for (const [i, s] of steps.entries()) {
    if (!Number.isInteger(s.day) || s.day < 0 || s.day > 90) return `Email ${i + 1}: the day is 0 to 90.`;
    if (s.day <= last) return `Email ${i + 1}: each email must come on a later day than the one before.`;
    if (i > 0 && s.day - last < 2) return `Email ${i + 1}: leave at least 2 days between emails.`;
    last = s.day;
    if (String(s.subject || '').trim().length < 5 || s.subject.length > 80) return `Email ${i + 1}: the subject is 5 to 80 characters.`;
    if (String(s.body || '').trim().length < 30 || s.body.length > 4000) return `Email ${i + 1}: the body is 30 to 4,000 characters.`;
  }
  return null;
}

/** The whole text the claims checker sees for a sequence (one approval covers it). */
export const sequenceText = (steps: SequenceStep[]) => steps.map((s) => `${s.subject}\n${s.body}`).join('\n\n');

// ---------------------------------------------------------------------------
// Student campaigns
// ---------------------------------------------------------------------------

export const CAMPAIGN_AUDIENCES = ['not_registered', 'registered_no_slot', 'registered'] as const;
export type CampaignAudience = (typeof CAMPAIGN_AUDIENCES)[number];
/** Sends to more people than this need a second person (plan §7.1). */
export const BULK_THRESHOLD = 200;
export const CAP_PER_DAY = 1;
export const CAP_PER_WEEK = 4;

/** At most 1 campaign message per student per day and 4 per week. */
export function capAllows(previous: Date[], now = new Date()): boolean {
  const day = previous.filter((d) => now.getTime() - d.getTime() < 86_400_000).length;
  const week = previous.filter((d) => now.getTime() - d.getTime() < 7 * 86_400_000).length;
  return day < CAP_PER_DAY && week < CAP_PER_WEEK;
}

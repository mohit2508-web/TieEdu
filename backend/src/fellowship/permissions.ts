/**
 * Fellowship HQ — role and permission catalogue (FELLOWSHIP_PORTAL_PLAN.md §2).
 *
 * A third catalogue, separate from `lib/rbac.ts` (the /admin console) and
 * `placement/permissions.ts` (the /tpo portal), for the same reason those two
 * are separate: an HQ grant must never open /admin or /tpo, and an /admin or
 * /tpo grant must never open HQ. A test asserts the three never share a name.
 *
 * Only permissions for screens that EXIST are listed. A permission for a
 * module that is not built yet is something an owner could grant, believe is
 * real, and rely on; each later phase adds its own permissions with its code.
 *
 * Roles, by contrast, are the real job titles of the programme and are all
 * defined now, so grants made today keep their meaning as modules land.
 */

export type HqRole =
  | 'hq_owner'
  | 'fellowship_advisor'
  | 'college_advisor'
  | 'sales_manager'
  | 'sales_exec'
  | 'partnerships_manager'
  | 'assessment_lead'
  | 'item_writer'
  | 'item_reviewer'
  | 'content_lead'
  | 'content_editor'
  | 'track_lead'
  | 'mentor'
  | 'ta'
  | 'finance'
  | 'support_agent'
  | 'viewer';

export const HQ_ROLES: HqRole[] = [
  'hq_owner',
  'fellowship_advisor',
  'college_advisor',
  'sales_manager',
  'sales_exec',
  'partnerships_manager',
  'assessment_lead',
  'item_writer',
  'item_reviewer',
  'content_lead',
  'content_editor',
  'track_lead',
  'mentor',
  'ta',
  'finance',
  'support_agent',
  'viewer',
];

export const HQ_ROLE_LABELS: Record<HqRole, string> = {
  hq_owner: 'HQ owner',
  fellowship_advisor: 'Fellowship Advisor (programme head)',
  college_advisor: 'College Advisor',
  sales_manager: 'Sales manager',
  sales_exec: 'Sales executive',
  partnerships_manager: 'Partnerships manager',
  assessment_lead: 'Assessment lead',
  item_writer: 'Item writer',
  item_reviewer: 'Item reviewer',
  content_lead: 'Content lead',
  content_editor: 'Content editor',
  track_lead: 'Track lead',
  mentor: 'Mentor',
  ta: 'Teaching assistant',
  finance: 'Finance',
  support_agent: 'Support agent',
  viewer: 'Viewer (read-only)',
};

export const HQ_TRACKS = ['standard', 'development', 'fde'] as const;
export type HqTrack = (typeof HQ_TRACKS)[number];

export const HQ_WILDCARD = '*';

export const HQ_PERMISSION_GROUPS = {
  home: ['hq.home.read'],
  /** National dashboard: every college side by side. */
  dashboard: ['hq.dashboard.read'],
  /** Grants: who may open HQ, as what, for which colleges. */
  people: ['hq.people.read', 'hq.people.write'],
  audit: ['hq.audit.read'],
  /** Create and assign tasks to other people (anyone may update their own). */
  tasks: ['hq.tasks.write'],
  /**
   * Claims checker. `check` runs it; `approve` is the checker side of a
   * claims_override approval (a warned phrase someone wants to send anyway).
   */
  claims: ['hq.claims.check', 'hq.claims.approve'],
  /**
   * Phase 1: college programmes. `colleges.write` creates a programme and
   * names its advisor; `programme.manage` runs it day to day (checklist,
   * lab audit, roll list, slots); `enrol.read` sees student rows (names,
   * roll numbers); `enrol.verify` decides registrations that did not match.
   */
  colleges: ['hq.colleges.read', 'hq.colleges.write', 'hq.programme.manage', 'hq.enrol.read', 'hq.enrol.verify'],
  /**
   * Phase 2a: the entry-test bank. `items.write` drafts items (own only);
   * `items.review` blind-solves and language-checks other people's items;
   * `items.read` sees the whole bank with keys; `items.manage` retires items,
   * approves passages and edits blueprints; `assessment.approve` is the
   * checker who publishes a blueprint (two-person rule).
   */
  items: ['hq.items.write', 'hq.items.review', 'hq.items.read', 'hq.items.manage', 'hq.assessment.approve'],
  /**
   * Phase 2b: results. `results.manage` runs scoring, pilot statistics and
   * asks for release (the assessment lead); the programme head approves the
   * release with `hq.assessment.approve`. The test-day control room uses
   * `hq.programme.manage` (the College Advisor and campus staff).
   */
  results: ['hq.results.manage'],
  /**
   * Phase 3: the daily lab. `delivery.read` sees attendance, hours and pods
   * (mentors and TAs only their own pods); `delivery.manage` forms pods, runs
   * the check-in screen, sets holidays and corrects check-ins; `absence.approve`
   * decides absence requests; `remap.propose` proposes a track move and
   * `remap.approve` decides it (never the person who proposed it).
   */
  delivery: ['hq.delivery.read', 'hq.delivery.manage', 'hq.absence.approve', 'hq.remap.propose', 'hq.remap.approve'],
  /**
   * Phase 4: grading. `milestones.manage` sets milestones and briefs (track
   * leads, programme head); `grading.grade` signs grades and runs vivas for the
   * student's own pod (mentors) or as a second marker; `grading.moderate`
   * closes milestones, moderates big disagreements, releases grades, decides
   * appeals and integrity cases (track leads).
   */
  grading: ['hq.milestones.manage', 'hq.grading.grade', 'hq.grading.moderate'],
  /**
   * Phase 5: agent lab. `agents.manage` publishes test sets, calibrates the AI
   * judge, sets AI budgets and runs graded or regression evaluations;
   * `agents.review` scores client readiness and audits judge decisions.
   */
  agents: ['hq.agents.manage', 'hq.agents.review'],
  /**
   * Phase 6: certification. `certs.read` sees every student's bar status;
   * `certs.propose` proposes a batch and opens extension rounds (College
   * Advisor); `certs.revoke` asks for a revoke (track lead); `certs.sign` is
   * the checker who signs a batch or a revoke (programme head).
   */
  certs: ['hq.certs.read', 'hq.certs.propose', 'hq.certs.revoke', 'hq.certs.sign'],
  /**
   * Phase 6: demand. `demand.read` sees employers, Demo Days, interviews and
   * outcome totals; `demand.manage` runs the employer pipeline, Demo Days,
   * interview requests and the outcomes log (partnerships manager).
   */
  demand: ['hq.demand.read', 'hq.demand.manage'],
  /**
   * Phase 7: selling to colleges. `sales.read` sees the pipeline; `sales.write`
   * works own leads (sales executives see only their own); `sales.manage` sees
   * and assigns every lead and runs sequences; `sales.approve` is the checker
   * for discounted proposals (sales manager); `deal.approve` is the checker for
   * quotes below the price floor and non-standard MoU clauses (programme head);
   * `pricing.write` sets list price, floor and cost.
   */
  sales: ['hq.sales.read', 'hq.sales.write', 'hq.sales.manage', 'hq.sales.approve', 'hq.deal.approve', 'hq.pricing.write'],
  /**
   * Phase 7: student campaigns inside a signed college. `campaign.send` drafts
   * and sends; `campaign.approve` is the checker for sends to more than 200
   * people (sales manager or programme head).
   */
  campaigns: ['hq.campaign.send', 'hq.campaign.approve'],
  /**
   * Phase 8: finance. `finance.read` sees invoices, payments, costs and
   * margins; `finance.write` issues invoices, records payments and costs and
   * raises credits and refunds (finance); `finance.approve` is the checker for
   * credit notes and refunds (programme head).
   */
  finance: ['hq.finance.read', 'hq.finance.write', 'hq.finance.approve'],
  /** Phase 8: people. `team.read` sees mentor load and training; `team.write` runs hiring and records training. */
  team: ['hq.team.read', 'hq.team.write'],
  /** Phase 8: support desk. `support.work` answers tickets in scope; `support.manage` writes macros and reassigns. */
  support: ['hq.support.work', 'hq.support.manage'],
} as const;

export const ALL_HQ_PERMISSIONS: string[] = Object.values(HQ_PERMISSION_GROUPS).flat() as string[];

const BASE = ['hq.home.read', 'hq.claims.check'];

/** Role defaults. Grants add to these, never replace them. */
export const HQ_ROLE_PERMISSIONS: Record<HqRole, string[]> = {
  hq_owner: [HQ_WILDCARD],
  fellowship_advisor: [
    ...BASE,
    'hq.dashboard.read',
    'hq.people.read',
    'hq.people.write',
    'hq.audit.read',
    'hq.tasks.write',
    'hq.claims.approve',
    'hq.colleges.read',
    'hq.colleges.write',
    'hq.programme.manage',
    'hq.enrol.read',
    'hq.enrol.verify',
    'hq.items.read',
    'hq.assessment.approve',
    'hq.delivery.read', 'hq.delivery.manage', 'hq.absence.approve', 'hq.remap.propose', 'hq.remap.approve',
    'hq.milestones.manage',
    'hq.agents.manage',
    'hq.agents.review',
    'hq.certs.read', 'hq.certs.propose', 'hq.certs.revoke', 'hq.certs.sign',
    'hq.demand.read', 'hq.demand.manage',
    'hq.sales.read', 'hq.sales.write', 'hq.sales.manage', 'hq.deal.approve', 'hq.pricing.write',
    'hq.campaign.send', 'hq.campaign.approve',
    'hq.finance.read', 'hq.finance.approve', 'hq.team.read', 'hq.team.write', 'hq.support.work', 'hq.support.manage',
  ],
  college_advisor: [...BASE, 'hq.tasks.write', 'hq.colleges.read', 'hq.programme.manage', 'hq.enrol.read', 'hq.enrol.verify', 'hq.delivery.read', 'hq.delivery.manage', 'hq.absence.approve', 'hq.remap.propose', 'hq.certs.read', 'hq.certs.propose', 'hq.demand.read', 'hq.campaign.send', 'hq.team.read', 'hq.support.work'],
  sales_manager: [...BASE, 'hq.tasks.write', 'hq.claims.approve', 'hq.colleges.read', 'hq.sales.read', 'hq.sales.write', 'hq.sales.manage', 'hq.sales.approve', 'hq.campaign.approve'],
  sales_exec: [...BASE, 'hq.tasks.write', 'hq.sales.read', 'hq.sales.write'],
  partnerships_manager: [...BASE, 'hq.tasks.write', 'hq.colleges.read', 'hq.demand.read', 'hq.demand.manage'],
  assessment_lead: [...BASE, 'hq.tasks.write', 'hq.colleges.read', 'hq.items.write', 'hq.items.review', 'hq.items.read', 'hq.items.manage', 'hq.results.manage'],
  item_writer: [...BASE, 'hq.items.write'],
  item_reviewer: [...BASE, 'hq.items.review'],
  content_lead: [...BASE, 'hq.tasks.write', 'hq.claims.approve'],
  content_editor: [...BASE],
  track_lead: [...BASE, 'hq.tasks.write', 'hq.colleges.read', 'hq.delivery.read', 'hq.remap.propose', 'hq.remap.approve', 'hq.milestones.manage', 'hq.grading.grade', 'hq.grading.moderate', 'hq.agents.manage', 'hq.agents.review', 'hq.certs.read', 'hq.certs.revoke', 'hq.team.read'],
  mentor: [...BASE, 'hq.colleges.read', 'hq.delivery.read', 'hq.absence.approve', 'hq.remap.propose', 'hq.grading.grade', 'hq.agents.review', 'hq.support.work'],
  ta: [...BASE, 'hq.colleges.read', 'hq.delivery.read', 'hq.support.work'],
  finance: [...BASE, 'hq.tasks.write', 'hq.audit.read', 'hq.colleges.read', 'hq.finance.read', 'hq.finance.write'],
  support_agent: [...BASE, 'hq.tasks.write', 'hq.colleges.read', 'hq.support.work', 'hq.support.manage'],
  viewer: ['hq.home.read', 'hq.dashboard.read', 'hq.colleges.read'],
};

export const isHqRole = (v: unknown): v is HqRole => typeof v === 'string' && (HQ_ROLES as string[]).includes(v);
export const isHqTrack = (v: unknown): v is HqTrack => typeof v === 'string' && (HQ_TRACKS as readonly string[]).includes(v);
export const isHqPermission = (p: string): boolean => p === HQ_WILDCARD || ALL_HQ_PERMISSIONS.includes(p);

/** Guards are declared at module load, so a typo fails boot, not a request. */
export function assertKnownHqPermission(p: string): void {
  if (!isHqPermission(p)) throw new Error(`Unknown HQ permission: ${p}`);
}

export function expandHqGrant(grant: { role: HqRole; permissions?: string[] }): Set<string> {
  const out = new Set<string>(HQ_ROLE_PERMISSIONS[grant.role] || []);
  for (const p of grant.permissions || []) if (isHqPermission(p)) out.add(p);
  return out;
}

export function hqCan(perms: Set<string> | string[], permission: string): boolean {
  const set = perms instanceof Set ? perms : new Set(perms);
  return set.has(HQ_WILDCARD) || set.has(permission);
}

/**
 * Which roles an actor may hand out. Only the owner creates owners and
 * programme heads; a programme head staffs everything below. Nobody else
 * grants anything (they lack hq.people.write anyway; this is belt and braces).
 */
export function assignableHqRoles(actorRoles: HqRole[]): HqRole[] {
  if (actorRoles.includes('hq_owner')) return [...HQ_ROLES];
  if (actorRoles.includes('fellowship_advisor')) {
    return HQ_ROLES.filter((r) => r !== 'hq_owner' && r !== 'fellowship_advisor');
  }
  return [];
}

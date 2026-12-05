/**
 * TiEEdu Exam: staff roles and permissions (TIEEDU_EXAM_PORTAL_PLAN.md §3.3).
 *
 * A separate catalogue from tieedu.in's /admin, /tpo and Fellowship HQ. Every
 * permission starts with `ex.` so a test can prove the catalogues never share
 * a name: an /admin grant must never open the exam console, and the reverse.
 *
 * As in Fellowship HQ, only permissions for screens that EXIST are listed.
 * Roles are the real job titles of the exam team and are all defined now, so
 * grants made today keep their meaning as later phases add permissions.
 */

export type StaffRole =
  | 'super_admin'
  | 'ops_manager'
  | 'onboarding'
  | 'content_lead'
  | 'question_editor'
  | 'proctor_lead'
  | 'proctor'
  | 'invigilator'
  | 'marker'
  | 'integrity_reviewer'
  | 'support'
  | 'auditor'
  | 'finance';

export const STAFF_ROLES: StaffRole[] = [
  'super_admin',
  'ops_manager',
  'onboarding',
  'content_lead',
  'question_editor',
  'proctor_lead',
  'proctor',
  'invigilator',
  'marker',
  'integrity_reviewer',
  'support',
  'auditor',
  'finance',
];

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  super_admin: 'Exam Super Admin',
  ops_manager: 'Exam Ops Manager',
  onboarding: 'Org Onboarding / KYC',
  content_lead: 'Content Lead',
  question_editor: 'Question Editor',
  proctor_lead: 'Proctor Lead',
  proctor: 'Live Proctor',
  invigilator: 'Centre Invigilator',
  marker: 'Marker (written, file and audio answers)',
  integrity_reviewer: 'Integrity Reviewer',
  support: 'Candidate Support',
  auditor: 'Auditor (read-only)',
  finance: 'Finance',
};

export const EX_PERMISSIONS = [
  'ex.staff.view',
  'ex.staff.manage',
  'ex.org.view',
  'ex.org.manage',
  'ex.org.verify',
  'ex.access.view',
  'ex.access.request',
  'ex.access.approve',
  'ex.audit.view',
  'ex.task.view',
  'ex.task.manage',
  // E1 content engine
  'ex.item.view',
  'ex.item.write',
  'ex.item.review',
  'ex.bank.manage',
  'ex.assessment.view',
  'ex.assessment.write',
  'ex.assessment.publish',
  // E2 runner
  'ex.sitting.view',
  'ex.sitting.manage',
  // E3b drives
  'ex.drive.view',
  'ex.drive.approve',
  // E3c results
  'ex.results.release',
  // E4b control room: act on live attempts; decide terminations (second person)
  'ex.proctor.act',
  'ex.proctor.lead',
  // E4c integrity: review attempts; decide escalations and appeals (a third person)
  'ex.integrity.review',
  'ex.integrity.lead',
  // E5b test centres: set up centres and seats; check candidates in at the door
  'ex.centre.manage',
  'ex.centre.invigilate',
  // E6a: mark written, file and audio answers (blind, two markers)
  'ex.marking.mark',
  // E6b: trace a leaked question back to the paper it came from
  'ex.leak.trace',
  // E7a contests: create, publish, publish final results
  'ex.contest.manage',
] as const;
export type ExPermission = (typeof EX_PERMISSIONS)[number];

export const WILDCARD = '*';

export const ROLE_PERMISSIONS: Record<StaffRole, (ExPermission | typeof WILDCARD)[]> = {
  super_admin: [WILDCARD],
  ops_manager: [
    'ex.staff.view', 'ex.staff.manage', 'ex.org.view', 'ex.org.manage', 'ex.org.verify',
    'ex.access.view', 'ex.access.request', 'ex.access.approve', 'ex.audit.view', 'ex.task.view', 'ex.task.manage',
    'ex.item.view', 'ex.assessment.view', 'ex.assessment.publish', 'ex.sitting.view', 'ex.sitting.manage', 'ex.drive.view', 'ex.drive.approve', 'ex.results.release', 'ex.proctor.act', 'ex.proctor.lead', 'ex.integrity.review', 'ex.integrity.lead', 'ex.centre.manage', 'ex.centre.invigilate', 'ex.marking.mark', 'ex.leak.trace', 'ex.contest.manage',
  ],
  onboarding: ['ex.org.view', 'ex.org.manage', 'ex.org.verify', 'ex.access.request', 'ex.task.view', 'ex.task.manage'],
  content_lead: [
    'ex.org.view', 'ex.access.request', 'ex.task.view',
    'ex.item.view', 'ex.item.write', 'ex.item.review', 'ex.bank.manage', 'ex.assessment.view', 'ex.assessment.write', 'ex.assessment.publish', 'ex.sitting.view', 'ex.marking.mark',
  ],
  question_editor: ['ex.org.view', 'ex.access.request', 'ex.task.view', 'ex.item.view', 'ex.item.write', 'ex.item.review', 'ex.assessment.view', 'ex.assessment.write', 'ex.marking.mark'],
  proctor_lead: ['ex.org.view', 'ex.access.request', 'ex.task.view', 'ex.sitting.view', 'ex.sitting.manage', 'ex.drive.view', 'ex.proctor.act', 'ex.proctor.lead', 'ex.integrity.review', 'ex.integrity.lead', 'ex.centre.manage', 'ex.centre.invigilate', 'ex.leak.trace'],
  proctor: ['ex.task.view', 'ex.sitting.view', 'ex.proctor.act', 'ex.centre.invigilate'],
  invigilator: ['ex.task.view', 'ex.centre.invigilate'],
  marker: ['ex.task.view', 'ex.marking.mark'],
  integrity_reviewer: ['ex.task.view', 'ex.sitting.view', 'ex.integrity.review', 'ex.leak.trace'],
  support: ['ex.org.view', 'ex.task.view', 'ex.sitting.view', 'ex.drive.view'],
  auditor: ['ex.staff.view', 'ex.org.view', 'ex.access.view', 'ex.audit.view', 'ex.task.view', 'ex.item.view', 'ex.assessment.view', 'ex.sitting.view', 'ex.drive.view'],
  finance: ['ex.org.view', 'ex.task.view'],
};

/** Roles whose grant only takes effect after a second person approves (§5). */
export const ROLES_NEEDING_APPROVAL: StaffRole[] = ['super_admin', 'ops_manager', 'auditor'];

/** At most this many active super admins (§3.3). */
export const MAX_SUPER_ADMINS = 2;

export function permissionsFor(roles: StaffRole[]): Set<string> {
  const out = new Set<string>();
  for (const r of roles) for (const p of ROLE_PERMISSIONS[r] || []) out.add(p);
  if (out.has(WILDCARD)) return new Set([WILDCARD, ...EX_PERMISSIONS]);
  return out;
}

export const can = (perms: Set<string>, p: ExPermission) => perms.has(WILDCARD) || perms.has(p);

/** Which roles a person holding `roles` may hand out. */
export function assignableRoles(roles: StaffRole[]): StaffRole[] {
  if (roles.includes('super_admin')) return [...STAFF_ROLES];
  if (roles.includes('ops_manager')) return STAFF_ROLES.filter((r) => !ROLES_NEEDING_APPROVAL.includes(r));
  return [];
}

export const isStaffRole = (r: unknown): r is StaffRole => typeof r === 'string' && (STAFF_ROLES as string[]).includes(r);

/** Organisation types and the roles of an org's own people (§3.1, §3.2). */
export const ORG_TYPES = ['company', 'college', 'tieedu', 'contest_host'] as const;
export type OrgType = (typeof ORG_TYPES)[number];

export const ORG_MEMBER_ROLES = ['org_owner', 'recruiter', 'author', 'reviewer', 'org_proctor', 'org_viewer'] as const;
export type OrgMemberRole = (typeof ORG_MEMBER_ROLES)[number];

/** What a TiEEdu staff member may be given on one org's data (§5 access register). */
export const ACCESS_SCOPES = ['org_read', 'org_manage', 'question_bank', 'results'] as const;
export type AccessScope = (typeof ACCESS_SCOPES)[number];

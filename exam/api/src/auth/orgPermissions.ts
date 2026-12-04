import type { OrgMemberRole } from './permissions';

/**
 * What an organisation's own people can do in their workspace
 * (TIEEDU_EXAM_PORTAL_PLAN.md §3.2). A separate catalogue from the exam
 * team's `ex.*` permissions: an org login never opens the ops console.
 * Only permissions for screens that exist are listed; E3b/E3c add drives,
 * results and release.
 */
export const ORG_PERMISSIONS = ['org.view', 'org.page.edit', 'org.members.manage', 'org.agreement.accept', 'org.drive.view', 'org.drive.manage', 'org.results.view', 'org.results.manage', 'org.results.release'] as const;
export type OrgPermission = (typeof ORG_PERMISSIONS)[number];

export const ORG_ROLE_PERMISSIONS: Record<OrgMemberRole, OrgPermission[]> = {
  org_owner: ['org.view', 'org.page.edit', 'org.members.manage', 'org.agreement.accept', 'org.drive.view', 'org.drive.manage', 'org.results.view', 'org.results.manage', 'org.results.release'],
  recruiter: ['org.view', 'org.page.edit', 'org.drive.view', 'org.drive.manage', 'org.results.view', 'org.results.manage'],
  author: ['org.view', 'org.drive.view'],
  reviewer: ['org.view', 'org.drive.view'],
  org_proctor: ['org.view', 'org.drive.view'],
  org_viewer: ['org.view', 'org.drive.view', 'org.results.view'],
};

export const ORG_ROLE_LABELS: Record<OrgMemberRole, string> = {
  org_owner: 'Owner',
  recruiter: 'Recruiter / drive manager',
  author: 'Question author',
  reviewer: 'Question reviewer',
  org_proctor: 'Proctor',
  org_viewer: 'Viewer (read-only)',
};

export const MAX_ORG_OWNERS = 3;

export const orgCan = (role: OrgMemberRole, p: OrgPermission) => ORG_ROLE_PERMISSIONS[role]?.includes(p) ?? false;

import type { ExPermission, OrgMemberRole } from '../auth/permissions';
import type { OrgCtx } from './orgAuth';
import type { StaffCtx } from './context';

/**
 * TiEEdu Exam E8a: an organisation's own people (a college's training team, a
 * company's hiring team) use the shared console for THEIR OWN question bank,
 * assessments and internal exams.
 *
 * Their acting context is a StaffCtx with `orgScope` set. Every org check goes
 * through staffSeesOrg(), which then allows that one organisation only: never
 * TiEEdu's own records, never another organisation's. Only the routes in
 * ORG_CONSOLE_ROUTES accept an org sign-in at all (proctoring, integrity,
 * centres, contests, staff and audit screens stay TiEEdu-only).
 */
export const ORG_CONSOLE_PERMISSIONS: Record<OrgMemberRole, ExPermission[]> = {
  org_owner: ['ex.item.view', 'ex.item.write', 'ex.item.review', 'ex.bank.manage', 'ex.assessment.view', 'ex.assessment.write', 'ex.assessment.publish', 'ex.sitting.view', 'ex.sitting.manage'],
  author: ['ex.item.view', 'ex.item.write', 'ex.bank.manage', 'ex.assessment.view', 'ex.assessment.write'],
  reviewer: ['ex.item.view', 'ex.item.review', 'ex.assessment.view', 'ex.assessment.publish'],
  recruiter: ['ex.assessment.view', 'ex.sitting.view', 'ex.sitting.manage'],
  org_proctor: ['ex.sitting.view'],
  org_viewer: ['ex.assessment.view', 'ex.sitting.view'],
};

export function orgStaffCtx(o: OrgCtx): StaffCtx {
  return {
    staffId: o.memberId,
    email: o.email,
    roles: [],
    perms: new Set(ORG_CONSOLE_PERMISSIONS[o.role] ?? []),
    ip: o.ip,
    now: o.now,
    orgScope: o.orgId,
    actorType: 'org_member',
  };
}

/** Method + path patterns (under the API root) an org sign-in may use. */
const ORG_CONSOLE_ROUTES: [string, RegExp][] = [
  ['GET', /^\/console\/me$/],
  ['GET', /^\/ops\/content\/catalogue$/],
  ['GET', /^\/ops\/banks$/], ['POST', /^\/ops\/banks$/], ['PATCH', /^\/ops\/banks\/[^/]+$/],
  ['GET', /^\/ops\/banks\/[^/]+\/(items|passages)$/], ['POST', /^\/ops\/banks\/[^/]+\/(items|import|passages)$/], ['PATCH', /^\/ops\/banks\/[^/]+\/passages\/[^/]+$/],
  ['GET', /^\/ops\/items\/review-queue$/], ['GET', /^\/ops\/items\/[^/]+(\/review)?$/], ['PATCH', /^\/ops\/items\/[^/]+$/],
  ['POST', /^\/ops\/items\/[^/]+\/(submit|review|retire)$/],
  ['GET', /^\/ops\/assessments$/], ['POST', /^\/ops\/assessments$/], ['GET', /^\/ops\/assessments\/[^/]+$/], ['PATCH', /^\/ops\/assessments\/[^/]+$/],
  ['POST', /^\/ops\/assessments\/[^/]+\/(request-publish|withdraw|publish|reject)$/],
  ['GET', /^\/ops\/sittings$/], ['POST', /^\/ops\/sittings$/], ['GET', /^\/ops\/sittings\/[^/]+$/], ['GET', /^\/ops\/sittings\/[^/]+\/results\.csv$/],
  ['POST', /^\/ops\/sittings\/[^/]+\/candidates$/], ['DELETE', /^\/ops\/sittings\/[^/]+\/candidates\/[^/]+$/],
  ['POST', /^\/ops\/sittings\/[^/]+\/cancel$/], ['POST', /^\/ops\/sittings\/[^/]+\/extend-all$/],
  ['GET', /^\/ops\/sittings\/[^/]+\/seb$/], ['PUT', /^\/ops\/sittings\/[^/]+\/seb$/],
  ['POST', /^\/ops\/attempts\/[^/]+\/extend$/],
];

export const orgConsoleRoute = (method: string, path: string) => ORG_CONSOLE_ROUTES.some(([m, re]) => m === method && re.test(path));

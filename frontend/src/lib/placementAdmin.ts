/** Admin "College access" tab: colleges on tpo.tieedu.in and who can open them (backend: routes/placementAdmin.routes.ts). */

import { apiFetch, API_BASE_URL } from '@/lib/api';

const BASE = `${API_BASE_URL}/admin/placement`;

async function json<T>(r: Response): Promise<T & { error?: string; invite_required?: boolean }> {
  const b = await r.json().catch(() => null);
  if (!r.ok) {
    const e: any = new Error(b?.error || `Request failed (${r.status})`);
    e.status = r.status;
    e.inviteRequired = !!b?.invite_required;
    throw e;
  }
  return b;
}

/** Roles a college person can hold. Mirrors assignablePlacementRoles() + PLACEMENT_ROLE_LABELS on the backend. */
export const PLACEMENT_ROLES = [
  { id: 'tpo_head', label: 'Training & Placement Head' },
  { id: 'tpo_officer', label: 'T&P Officer' },
  { id: 'management', label: 'Management (VC / Dean)' },
  { id: 'hod', label: 'Department HoD' },
  { id: 'data_officer', label: 'Placement Data Officer' },
  { id: 'faculty_mentor', label: 'Faculty Mentor' },
  { id: 'master_trainer', label: 'Master Trainer' },
  { id: 'vendor_trainer', label: 'Vendor Trainer' },
] as const;
export type PlacementRoleId = (typeof PLACEMENT_ROLES)[number]['id'];
export const roleLabel = (id: string) => PLACEMENT_ROLES.find((r) => r.id === id)?.label || id;

export interface AdminCollege {
  college_id: string;
  slug: string;
  name: string;
  short_name: string | null;
  status: 'active' | 'archived';
  created_at: string;
}
export interface AdminGrant {
  access_id: string;
  user_id: string;
  email: string;
  name: string;
  placement_role: string;
  status: 'active' | 'invited' | 'disabled';
  created_at: string;
}
export interface AdminInvite {
  token: string;
  email: string;
  role: string;
  created_at: string;
  expires_at: string;
  used_at: string | null;
  usable: boolean;
}

/** The link a person opens to accept. On localhost the portal lives at /tpo; live it is tpo.tieedu.in. */
export function inviteLink(token: string): string {
  if (typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) {
    return `${window.location.origin}/tpo/invite/${token}`;
  }
  const portal = (process.env.NEXT_PUBLIC_TPO_URL || 'https://tpo.tieedu.in').replace(/\/+$/, '');
  return `${portal}/invite/${token}`;
}

export const placementOverview = () =>
  apiFetch(`${BASE}/overview`).then((r) => json<{ overview: { colleges: number; active_grants: number; pending_invites: number } }>(r)).then((b) => b.overview);

export const listColleges = (includeArchived = false) =>
  apiFetch(`${BASE}/colleges${includeArchived ? '?include_archived=1' : ''}`).then((r) => json<{ colleges: AdminCollege[] }>(r)).then((b) => b.colleges);

export const createCollege = (d: { name: string; short_name?: string }) =>
  apiFetch(`${BASE}/colleges`, { method: 'POST', body: JSON.stringify(d) }).then((r) => json<{ college: AdminCollege }>(r)).then((b) => b.college);

export const updateCollege = (id: string, d: { name?: string; short_name?: string; status?: 'active' | 'archived'; reason?: string }) =>
  apiFetch(`${BASE}/colleges/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(d) }).then((r) => json<{ college: AdminCollege }>(r)).then((b) => b.college);

export const listGrants = (collegeId: string) =>
  apiFetch(`${BASE}/colleges/${encodeURIComponent(collegeId)}/access`).then((r) => json<{ grants: AdminGrant[] }>(r)).then((b) => b.grants);

export const grantAccess = (collegeId: string, d: { email: string; role: PlacementRoleId }) =>
  apiFetch(`${BASE}/colleges/${encodeURIComponent(collegeId)}/access`, { method: 'POST', body: JSON.stringify(d) }).then((r) => json<{ grant: AdminGrant }>(r)).then((b) => b.grant);

export const updateGrant = (accessId: string, d: { role?: PlacementRoleId; status?: 'active' | 'disabled'; reason?: string }) =>
  apiFetch(`${BASE}/access/${encodeURIComponent(accessId)}`, { method: 'PATCH', body: JSON.stringify(d) }).then((r) => json<{ grant: AdminGrant }>(r)).then((b) => b.grant);

export const listInvites = (collegeId: string) =>
  apiFetch(`${BASE}/colleges/${encodeURIComponent(collegeId)}/invites`).then((r) => json<{ invites: AdminInvite[] }>(r)).then((b) => b.invites);

export const createInvite = (collegeId: string, d: { email: string; role: PlacementRoleId }) =>
  apiFetch(`${BASE}/colleges/${encodeURIComponent(collegeId)}/invites`, { method: 'POST', body: JSON.stringify(d) })
    .then((r) => json<{ invite: { token: string; email: string; role: string; expires_at: string } }>(r))
    .then((b) => b.invite);

export const revokeInvite = (token: string) =>
  apiFetch(`${BASE}/invites/${encodeURIComponent(token)}`, { method: 'DELETE' }).then((r) => json<{ status: string }>(r));

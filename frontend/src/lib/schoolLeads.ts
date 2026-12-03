/** /schools demo form + the admin "School leads" pipeline (SCHOOLS_LANDING_PAGE_PLAN.md §6). */

import { apiFetch, API_BASE_URL } from '@/lib/api';

const BASE = `${API_BASE_URL}/school-leads`;

async function json<T>(r: Response): Promise<T> {
  const b = await r.json().catch(() => null);
  if (!r.ok) throw new Error(b?.error || `Request failed (${r.status})`);
  return b as T;
}

export const LEAD_ROLES = [
  { id: 'principal', label: 'Principal' },
  { id: 'director', label: 'Director / Trustee / Owner' },
  { id: 'teacher', label: 'Teacher / Coordinator' },
  { id: 'parent', label: 'Parent' },
  { id: 'other', label: 'Other' },
] as const;
export const LEAD_BOARDS = [
  { id: 'cbse', label: 'CBSE' },
  { id: 'icse', label: 'ICSE' },
  { id: 'state', label: 'State board' },
  { id: 'ib', label: 'IB / Cambridge' },
  { id: 'other', label: 'Other' },
] as const;
export const LEAD_SIZES = [
  { id: 'under_300', label: 'Under 300 students' },
  { id: '300_800', label: '300–800 students' },
  { id: '800_1500', label: '800–1,500 students' },
  { id: 'over_1500', label: 'Over 1,500 students' },
] as const;
export const LEAD_INTERESTS = [
  { id: 'all', label: 'Everything' },
  { id: 'agent_lab', label: 'AI Lab for students' },
  { id: 'admissions', label: 'Growing admissions' },
  { id: 'school_website', label: 'A new school website' },
  { id: 'teacher_tools', label: 'Teacher tools' },
  { id: 'events', label: 'Events and certificates' },
] as const;
export const LEAD_TIMES = [
  { id: 'any', label: 'Any time' },
  { id: 'morning', label: 'Morning (9–12)' },
  { id: 'afternoon', label: 'Afternoon (12–4)' },
  { id: 'evening', label: 'Evening (4–7)' },
] as const;
export const LEAD_STATUSES = [
  { id: 'new', label: 'New' },
  { id: 'contacted', label: 'Contacted' },
  { id: 'demo_booked', label: 'Demo booked' },
  { id: 'pilot', label: 'Pilot' },
  { id: 'won', label: 'Won' },
  { id: 'lost', label: 'Lost' },
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number]['id'];

export interface LeadDraft {
  school: string;
  city: string;
  state: string;
  board: string;
  size: string;
  classes: string;
  interest: string;
  role: string;
  name: string;
  phone: string;
  email: string;
  time: string;
  message: string;
  source: string;
  consent: boolean;
  /** Hidden from people; a bot that fills it is quietly ignored. */
  website: string;
}

export interface SchoolLead extends Omit<LeadDraft, 'consent' | 'website'> {
  id: string;
  status: LeadStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export const sendSchoolLead = (d: LeadDraft) => fetch(BASE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }).then((r) => json<{ ok: true }>(r));
export const adminSchoolLeads = () => apiFetch(`${BASE}/admin`).then((r) => json<{ leads: SchoolLead[] }>(r)).then((b) => b.leads);
export const updateSchoolLead = (id: string, patch: { status?: LeadStatus; notes?: string }) =>
  apiFetch(`${BASE}/admin/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }).then((r) => json<{ lead: SchoolLead }>(r)).then((b) => b.lead);

export const labelOf = (list: readonly { id: string; label: string }[], id: string) => list.find((x) => x.id === id)?.label || id;

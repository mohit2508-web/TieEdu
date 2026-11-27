/**
 * Classrooms (AGENTIC_PLAYGROUND_PLAN.md §10.1, phase 4 part 1).
 * Children: a class session in this browser (token + first name), no account.
 * Teachers: the signed-in TiEEdu account.
 */

import { apiFetch, API_BASE_URL } from '@/lib/api';
import type { AgentSpec, Assignment, BWorkspace, LiveState, MissionProgress } from '@/lib/agentkit';

const KEY = 'tieedu.class.v1';
const BASE = `${API_BASE_URL}/classroom`;

export interface ClassSession {
  token: string;
  student_id: string;
  name: string;
  class_name: string;
}

export function readClassSession(): ClassSession | null {
  try {
    const raw = localStorage.getItem(KEY);
    const s = raw ? JSON.parse(raw) : null;
    return s && typeof s.token === 'string' && typeof s.student_id === 'string' ? s : null;
  } catch {
    return null;
  }
}
const SESSION_EVENT = 'tieedu-class-session';
export function saveClassSession(s: ClassSession | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage off: the session lasts for this page only */
  }
  try {
    window.dispatchEvent(new Event(SESSION_EVENT));
  } catch {
    /* no window */
  }
}
export const onClassSession = (fn: () => void) => {
  window.addEventListener(SESSION_EVENT, fn);
  return () => window.removeEventListener(SESSION_EVENT, fn);
};

export class ClassApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function json<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ClassApiError(res.status, body?.error || `Request failed (${res.status})`);
  return body as T;
}

// ---- children ----

const kid = (path: string, init: RequestInit = {}) => {
  const s = readClassSession();
  return fetch(`${BASE}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(s ? { 'x-class-token': s.token } : {}), ...(init.headers || {}) } });
};

export const lookupClass = (code: string) => kid('/join/lookup', { method: 'POST', body: JSON.stringify({ code }) }).then((r) => json<{ class_name: string; students: Array<{ student_id: string; name: string }> }>(r));

export async function joinClass(code: string, student_id: string, pictures: number[]) {
  const out = await kid('/join/login', { method: 'POST', body: JSON.stringify({ code, student_id, pictures }) }).then((r) => json<{ token: string; student: { student_id: string; name: string }; class_name: string }>(r));
  saveClassSession({ token: out.token, student_id: out.student.student_id, name: out.student.name, class_name: out.class_name });
  return out;
}

export interface ClassHome {
  student: { student_id: string; name: string };
  class: { name: string; grade: number; real_brain: boolean; live: LiveState | null; assignments: Assignment[] };
  stars: Record<string, number>;
}

/** Ends the session when the server no longer knows the child (removed, class deleted, token expired). */
async function kidJson<T>(res: Response): Promise<T> {
  if (res.status === 401 || res.status === 404) saveClassSession(null);
  return json<T>(res);
}

export const classHome = (atMission?: string) => kid(`/me${atMission ? `?at=${encodeURIComponent(atMission)}` : ''}`).then((r) => kidJson<ClassHome>(r));
export const classWork = (missionId: string) => kid(`/me/work/${encodeURIComponent(missionId)}`).then((r) => kidJson<{ work: BWorkspace | null }>(r).then((b) => b.work));
export const reportWork = (missionId: string, work: BWorkspace, hints: number) => kid('/me/runs', { method: 'POST', body: JSON.stringify({ mission_id: missionId, work, hints }) }).then((r) => kidJson<{ stars: null; best: number }>(r));
export const reportRun = (missionId: string, work: BWorkspace | null, spec: AgentSpec, hints: number) =>
  kid('/me/runs', { method: 'POST', body: JSON.stringify({ mission_id: missionId, run: true, spec, hints, ...(work ? { work } : {}) }) }).then((r) => kidJson<{ stars: number; best: number }>(r));

// ---- teachers ----

export interface ClassRow {
  class_id: string;
  code: string;
  name: string;
  grade: number;
  real_brain: boolean;
  live: LiveState | null;
  assignments: Assignment[];
  created_at: string;
  students?: number;
}
export interface ClassStudent {
  student_id: string;
  name: string;
  pictures: number[];
  locked: boolean;
  online: boolean;
  at_mission: string | null;
  last_seen: string | null;
  placement: { band: string; scores: Record<string, number>; at: string } | null;
}
export interface ClassView {
  class: ClassRow;
  students: ClassStudent[];
  progress: Array<MissionProgress & { student_id: string }>;
  missions: Array<{ id: string; title: string; band: string; sandbox: string }>;
}

const teach = (path: string, init: RequestInit = {}) => apiFetch(`${BASE}${path}`, init).then((r) => json<any>(r));

export const listClasses = (): Promise<ClassRow[]> => teach('/classes').then((b) => b.classes);
export const createClass = (name: string, grade: number): Promise<ClassRow> => teach('/classes', { method: 'POST', body: JSON.stringify({ name, grade }) }).then((b) => b.class);
export const getClassView = (id: string): Promise<ClassView> => teach(`/classes/${id}`);
export const patchClass = (id: string, patch: Partial<Pick<ClassRow, 'name' | 'grade' | 'real_brain' | 'live'>> & { assignments?: Array<{ mission_id: string; due: string | null }> }): Promise<ClassRow> =>
  teach(`/classes/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }).then((b) => b.class);
export const deleteClass = (id: string) => teach(`/classes/${id}`, { method: 'DELETE' });
export const addStudents = (id: string, names: string[]) => teach(`/classes/${id}/students`, { method: 'POST', body: JSON.stringify({ names }) }).then((b) => b.students);
export const patchStudent = (id: string, sid: string, patch: { name?: string; new_pictures?: boolean; unlock?: boolean }) => teach(`/classes/${id}/students/${sid}`, { method: 'PATCH', body: JSON.stringify(patch) }).then((b) => b.student);
export const removeStudent = (id: string, sid: string) => teach(`/classes/${id}/students/${sid}`, { method: 'DELETE' });

/** The placement test: the server scores the answers and keeps the band for the teacher. */
export const reportPlacement = (answers: Record<string, number>) =>
  kid('/me/placement', { method: 'POST', body: JSON.stringify({ answers }) }).then((r) => kidJson<{ placement: { band: string; scores: Record<string, number>; start: string } }>(r));

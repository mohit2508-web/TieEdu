/** Pro Studio projects and versions (backend routes/studio.routes.ts, phase 2.4). */

import { apiFetch, API_BASE_URL } from '@/lib/api';
import type { AgentSpec } from '@/lib/agentkit';

export interface StudioProject {
  project_id: string;
  lab_id: string;
  name: string;
  spec: AgentSpec;
  created_at: string;
  updated_at: string;
}

export interface StudioVersion {
  version_id: string;
  note: string;
  spec: AgentSpec;
  l1: boolean | null;
  l2: boolean | null;
  created_at: string;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(`${API_BASE_URL}/studio${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) } });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || `Request failed (${res.status})`);
  return body as T;
}

export const listProjects = (labId: string) => call<{ projects: StudioProject[] }>(`/projects?lab=${encodeURIComponent(labId)}`).then((r) => r.projects);
export const createProject = (labId: string, name: string, spec: AgentSpec) => call<{ project: StudioProject }>('/projects', { method: 'POST', body: JSON.stringify({ lab_id: labId, name, spec }) }).then((r) => r.project);
export const updateProject = (id: string, spec: AgentSpec) => call<{ project: StudioProject }>(`/projects/${id}`, { method: 'PUT', body: JSON.stringify({ spec }) }).then((r) => r.project);
export const listVersions = (id: string) => call<{ versions: StudioVersion[] }>(`/projects/${id}/versions`).then((r) => r.versions);
export const saveVersion = (id: string, note: string, flags: { l1?: boolean; l2?: boolean } = {}) =>
  call<{ version: StudioVersion }>(`/projects/${id}/versions`, { method: 'POST', body: JSON.stringify({ note, ...flags }) }).then((r) => r.version);
export const restoreVersion = (id: string, versionId: string) => call<{ project: StudioProject }>(`/projects/${id}/versions/${versionId}/restore`, { method: 'POST', body: '{}' }).then((r) => r.project);

/**
 * Pro Studio projects and versions (AGENTIC_PLAYGROUND_PLAN.md §11.3, phase 2.4).
 * A project is one learner's agent for one lab; a version is a saved copy
 * (by hand, or automatically when a level passes) that can be restored.
 *
 * Postgres when present; memory otherwise (and in tests).
 */

import crypto from 'crypto';
import { getPool, isDbReachable } from '../db/client';
import { getLab, validateSpec } from './kit';
import type { AgentSpec } from './kit';

export interface Project {
  project_id: string;
  user_id: string;
  lab_id: string;
  name: string;
  spec: AgentSpec;
  created_at: string;
  updated_at: string;
}

export interface Version {
  version_id: string;
  project_id: string;
  note: string;
  spec: AgentSpec;
  l1: boolean | null;
  l2: boolean | null;
  created_at: string;
}

export interface ProjectStore {
  list(userId: string, labId?: string): Promise<Project[]>;
  get(userId: string, id: string): Promise<Project | null>;
  create(p: Omit<Project, 'project_id' | 'created_at' | 'updated_at'>): Promise<Project>;
  update(userId: string, id: string, patch: { name?: string; spec?: AgentSpec }): Promise<Project | null>;
  remove(userId: string, id: string): Promise<boolean>;
  versions(projectId: string): Promise<Version[]>;
  addVersion(v: Omit<Version, 'version_id' | 'created_at'>): Promise<Version>;
  getVersion(projectId: string, versionId: string): Promise<Version | null>;
  countProjects(userId: string): Promise<number>;
}

export const LIMITS = { projectsPerUser: 30, versionsPerProject: 50, specBytes: 64_000, name: 80, note: 200 };

export class StudioProjectError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const now = () => new Date().toISOString();
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** A spec must be valid for its lab's sandbox, and small. */
export function checkProjectSpec(labId: string, raw: unknown): AgentSpec {
  const lab = getLab(labId);
  if (!lab) throw new StudioProjectError(400, 'Unknown lab.');
  if (JSON.stringify(raw ?? null).length > LIMITS.specBytes) throw new StudioProjectError(413, 'This agent is too large to save.');
  const v = validateSpec(raw, { sandboxTools: Object.keys(lab.sandbox.tools) });
  if (!v.ok || !v.spec) throw new StudioProjectError(400, `This agent has problems: ${v.errors.map((e) => e.message).join(' ')}`);
  if (v.spec.sandbox !== lab.sandbox.id) throw new StudioProjectError(400, 'This agent belongs to another lab.');
  return v.spec;
}

export class MemoryProjectStore implements ProjectStore {
  projects = new Map<string, Project>();
  vs = new Map<string, Version[]>();
  async list(userId: string, labId?: string) {
    return [...this.projects.values()].filter((p) => p.user_id === userId && (!labId || p.lab_id === labId)).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(clone);
  }
  async get(userId: string, id: string) {
    const p = this.projects.get(id);
    return p && p.user_id === userId ? clone(p) : null;
  }
  async create(p: Omit<Project, 'project_id' | 'created_at' | 'updated_at'>) {
    const t = now();
    const out = { ...clone(p), project_id: crypto.randomUUID(), created_at: t, updated_at: t };
    this.projects.set(out.project_id, out);
    return clone(out);
  }
  async update(userId: string, id: string, patch: { name?: string; spec?: AgentSpec }) {
    const p = this.projects.get(id);
    if (!p || p.user_id !== userId) return null;
    if (patch.name !== undefined) p.name = patch.name;
    if (patch.spec !== undefined) p.spec = clone(patch.spec);
    // Keep updated_at strictly increasing so "most recent" is stable within a millisecond.
    const t = now();
    p.updated_at = t > p.updated_at ? t : new Date(Date.parse(p.updated_at) + 1).toISOString();
    return clone(p);
  }
  async remove(userId: string, id: string) {
    const p = this.projects.get(id);
    if (!p || p.user_id !== userId) return false;
    this.projects.delete(id);
    this.vs.delete(id);
    return true;
  }
  async versions(projectId: string) {
    return clone(this.vs.get(projectId) || []).reverse();
  }
  async addVersion(v: Omit<Version, 'version_id' | 'created_at'>) {
    const out = { ...clone(v), version_id: crypto.randomUUID(), created_at: now() };
    const list = this.vs.get(v.project_id) || [];
    list.push(out);
    while (list.length > LIMITS.versionsPerProject) list.shift();
    this.vs.set(v.project_id, list);
    return clone(out);
  }
  async getVersion(projectId: string, versionId: string) {
    return clone((this.vs.get(projectId) || []).find((x) => x.version_id === versionId) || null);
  }
  async countProjects(userId: string) {
    return [...this.projects.values()].filter((p) => p.user_id === userId).length;
  }
}

const iso = (v: any) => (v instanceof Date ? v.toISOString() : String(v));
const row = (r: any): Project => ({ project_id: r.project_id, user_id: r.user_id, lab_id: r.lab_id, name: r.name, spec: r.spec, created_at: iso(r.created_at), updated_at: iso(r.updated_at) });
const vrow = (r: any): Version => ({ version_id: r.version_id, project_id: r.project_id, note: r.note, spec: r.spec, l1: r.l1, l2: r.l2, created_at: iso(r.created_at) });

export class PgProjectStore implements ProjectStore {
  private q = (text: string, params: any[] = []) => getPool().query(text, params);
  async list(userId: string, labId?: string) {
    const r = await this.q(`SELECT * FROM pg_studio_project WHERE user_id = $1 ${labId ? 'AND lab_id = $2' : ''} ORDER BY updated_at DESC LIMIT 100`, labId ? [userId, labId] : [userId]);
    return r.rows.map(row);
  }
  async get(userId: string, id: string) {
    const r = await this.q('SELECT * FROM pg_studio_project WHERE project_id = $1 AND user_id = $2', [id, userId]);
    return r.rows[0] ? row(r.rows[0]) : null;
  }
  async create(p: Omit<Project, 'project_id' | 'created_at' | 'updated_at'>) {
    const r = await this.q('INSERT INTO pg_studio_project (user_id, lab_id, name, spec) VALUES ($1,$2,$3,$4) RETURNING *', [p.user_id, p.lab_id, p.name, JSON.stringify(p.spec)]);
    return row(r.rows[0]);
  }
  async update(userId: string, id: string, patch: { name?: string; spec?: AgentSpec }) {
    const r = await this.q(
      'UPDATE pg_studio_project SET name = COALESCE($3, name), spec = COALESCE($4::jsonb, spec), updated_at = NOW() WHERE project_id = $1 AND user_id = $2 RETURNING *',
      [id, userId, patch.name ?? null, patch.spec ? JSON.stringify(patch.spec) : null],
    );
    return r.rows[0] ? row(r.rows[0]) : null;
  }
  async remove(userId: string, id: string) {
    const r = await this.q('DELETE FROM pg_studio_project WHERE project_id = $1 AND user_id = $2', [id, userId]);
    if (r.rowCount) await this.q('DELETE FROM pg_studio_version WHERE project_id = $1', [id]);
    return !!r.rowCount;
  }
  async versions(projectId: string) {
    const r = await this.q('SELECT * FROM pg_studio_version WHERE project_id = $1 ORDER BY created_at DESC LIMIT $2', [projectId, LIMITS.versionsPerProject]);
    return r.rows.map(vrow);
  }
  async addVersion(v: Omit<Version, 'version_id' | 'created_at'>) {
    const r = await this.q('INSERT INTO pg_studio_version (project_id, note, spec, l1, l2) VALUES ($1,$2,$3,$4,$5) RETURNING *', [v.project_id, v.note, JSON.stringify(v.spec), v.l1, v.l2]);
    await this.q(
      'DELETE FROM pg_studio_version WHERE project_id = $1 AND version_id NOT IN (SELECT version_id FROM pg_studio_version WHERE project_id = $1 ORDER BY created_at DESC LIMIT $2)',
      [v.project_id, LIMITS.versionsPerProject],
    );
    return vrow(r.rows[0]);
  }
  async getVersion(projectId: string, versionId: string) {
    const r = await this.q('SELECT * FROM pg_studio_version WHERE project_id = $1 AND version_id = $2', [projectId, versionId]);
    return r.rows[0] ? vrow(r.rows[0]) : null;
  }
  async countProjects(userId: string) {
    const r = await this.q('SELECT COUNT(*)::int AS n FROM pg_studio_project WHERE user_id = $1', [userId]);
    return Number(r.rows[0]?.n || 0);
  }
}

export async function runProjectMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_studio_project (
      project_id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      user_id    TEXT NOT NULL,
      lab_id     TEXT NOT NULL,
      name       TEXT NOT NULL,
      spec       JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
  await getPool().query('CREATE INDEX IF NOT EXISTS pg_studio_project_user ON pg_studio_project (user_id, lab_id, updated_at DESC)');
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_studio_version (
      version_id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      project_id TEXT NOT NULL,
      note       TEXT NOT NULL DEFAULT '',
      spec       JSONB NOT NULL,
      l1         BOOLEAN,
      l2         BOOLEAN,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
  await getPool().query('CREATE INDEX IF NOT EXISTS pg_studio_version_project ON pg_studio_version (project_id, created_at DESC)');
  return true;
}

let store: ProjectStore = new MemoryProjectStore();
export const projectStore = () => store;
export const setProjectStore = (s: ProjectStore) => (store = s);

// ---------------------------------------------------------------------------
// Actions used by the routes (store-agnostic, so tests run on memory)
// ---------------------------------------------------------------------------

const cleanName = (n: unknown, fallback: string) => String(n ?? '').trim().slice(0, LIMITS.name) || fallback;

export async function createProject(s: ProjectStore, userId: string, body: any): Promise<Project> {
  const labId = String(body?.lab_id || '');
  const spec = checkProjectSpec(labId, body?.spec);
  if ((await s.countProjects(userId)) >= LIMITS.projectsPerUser) throw new StudioProjectError(409, `You can keep up to ${LIMITS.projectsPerUser} projects. Delete one first.`);
  return s.create({ user_id: userId, lab_id: labId, name: cleanName(body?.name, spec.name), spec });
}

export async function updateProject(s: ProjectStore, userId: string, id: string, body: any): Promise<Project> {
  const p = await s.get(userId, id);
  if (!p) throw new StudioProjectError(404, 'Project not found.');
  const spec = body?.spec !== undefined ? checkProjectSpec(p.lab_id, body.spec) : undefined;
  const out = await s.update(userId, id, { ...(body?.name !== undefined ? { name: cleanName(body.name, p.name) } : {}), ...(spec ? { spec } : {}) });
  return out!;
}

export async function saveVersion(s: ProjectStore, userId: string, id: string, body: any): Promise<Version> {
  const p = await s.get(userId, id);
  if (!p) throw new StudioProjectError(404, 'Project not found.');
  const flag = (v: unknown) => (typeof v === 'boolean' ? v : null);
  return s.addVersion({ project_id: id, note: String(body?.note || '').trim().slice(0, LIMITS.note), spec: p.spec, l1: flag(body?.l1), l2: flag(body?.l2) });
}

export async function restoreVersion(s: ProjectStore, userId: string, id: string, versionId: string): Promise<Project> {
  const p = await s.get(userId, id);
  if (!p) throw new StudioProjectError(404, 'Project not found.');
  const v = await s.getVersion(id, versionId);
  if (!v) throw new StudioProjectError(404, 'Version not found.');
  // Keep what was there as a version too, so a restore can be undone.
  await s.addVersion({ project_id: id, note: 'Before restore', spec: p.spec, l1: null, l2: null });
  return (await s.update(userId, id, { spec: v.spec }))!;
}

export async function listVersions(s: ProjectStore, userId: string, id: string): Promise<Version[]> {
  if (!(await s.get(userId, id))) throw new StudioProjectError(404, 'Project not found.');
  return s.versions(id);
}

export async function runProjectBoot(): Promise<void> {
  if (await runProjectMigrations()) {
    setProjectStore(new PgProjectStore());
    console.log('✅ [Playground] Studio projects on Postgres.');
  } else console.log('💡 [Playground] No database: Studio projects are kept in memory until restart.');
}

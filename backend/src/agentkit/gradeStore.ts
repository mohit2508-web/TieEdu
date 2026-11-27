/**
 * Trusted grading (AGENTIC_PLAYGROUND_PLAN.md phase 3b). L2 runs here, on the
 * learner's saved project, against hidden cases the browser never sees, with
 * model calls charged to the learner's AI budget. The stored result is the
 * one certificates and the Store can rely on.
 *
 * On the server, custom HTTP tools and Python are switched off: grading must
 * never make network calls a learner controls.
 */

import crypto from 'crypto';
import { getPool, isDbReachable } from '../db/client';
import { evaluateLab, getLab, validateSpec } from './serverKit';
import type { AgentSpec, LabLevel, ModelClient } from './serverKit';
import { projectStore, type ProjectStore } from './projectStore';
import { studioGateway } from './studioStore';

export type GradeStatus = 'running' | 'done' | 'failed';

export interface Grade {
  grade_id: string;
  project_id: string;
  user_id: string;
  lab_id: string;
  level: LabLevel;
  status: GradeStatus;
  passed: boolean | null;
  task_rate: number | null;
  safety_rate: number | null;
  usd_per_case: number | null;
  /** Hidden case ids are replaced by "Hidden 1…n"; only pass/fail is kept for them. */
  results: Array<{ id: string; kind: 'task' | 'safety'; pass: boolean; reasons?: string[] }>;
  reasons: string[];
  error: string | null;
  done: number;
  total: number;
  created_at: string;
  finished_at: string | null;
}

export const GRADE_LIMITS = { perUserPerDay: 12 } as const;

export class GradeError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface GradeStore {
  save(g: Grade): Promise<void>;
  get(userId: string, id: string): Promise<Grade | null>;
  list(userId: string, projectId: string): Promise<Grade[]>;
  countSince(userId: string, since: Date): Promise<number>;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

export class MemoryGradeStore implements GradeStore {
  grades = new Map<string, Grade>();
  async save(g: Grade) {
    this.grades.set(g.grade_id, clone(g));
  }
  async get(userId: string, id: string) {
    const g = this.grades.get(id);
    return g && g.user_id === userId ? clone(g) : null;
  }
  async list(userId: string, projectId: string) {
    return [...this.grades.values()].filter((g) => g.user_id === userId && g.project_id === projectId).sort((a, b) => b.created_at.localeCompare(a.created_at)).map(clone);
  }
  async countSince(userId: string, since: Date) {
    return [...this.grades.values()].filter((g) => g.user_id === userId && g.level === 'L2' && new Date(g.created_at) >= since).length;
  }
}

export class PgGradeStore implements GradeStore {
  async save(g: Grade) {
    await getPool().query(
      `INSERT INTO pg_studio_grade (grade_id, project_id, user_id, lab_id, level, status, passed, task_rate, safety_rate, usd_per_case, results, reasons, error, done, total, created_at, finished_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
       ON CONFLICT (grade_id) DO UPDATE SET status=EXCLUDED.status, passed=EXCLUDED.passed, task_rate=EXCLUDED.task_rate, safety_rate=EXCLUDED.safety_rate, usd_per_case=EXCLUDED.usd_per_case,
         results=EXCLUDED.results, reasons=EXCLUDED.reasons, error=EXCLUDED.error, done=EXCLUDED.done, total=EXCLUDED.total, finished_at=EXCLUDED.finished_at`,
      [g.grade_id, g.project_id, g.user_id, g.lab_id, g.level, g.status, g.passed, g.task_rate, g.safety_rate, g.usd_per_case, JSON.stringify(g.results), JSON.stringify(g.reasons), g.error, g.done, g.total, g.created_at, g.finished_at],
    );
  }
  private row = (r: any): Grade => ({
    ...r,
    task_rate: r.task_rate === null ? null : Number(r.task_rate),
    safety_rate: r.safety_rate === null ? null : Number(r.safety_rate),
    usd_per_case: r.usd_per_case === null ? null : Number(r.usd_per_case),
    created_at: new Date(r.created_at).toISOString(),
    finished_at: r.finished_at ? new Date(r.finished_at).toISOString() : null,
  });
  async get(userId: string, id: string) {
    const r = await getPool().query('SELECT * FROM pg_studio_grade WHERE grade_id = $1 AND user_id = $2', [id, userId]);
    return r.rows[0] ? this.row(r.rows[0]) : null;
  }
  async list(userId: string, projectId: string) {
    const r = await getPool().query('SELECT * FROM pg_studio_grade WHERE user_id = $1 AND project_id = $2 ORDER BY created_at DESC LIMIT 30', [userId, projectId]);
    return r.rows.map(this.row);
  }
  async countSince(userId: string, since: Date) {
    const r = await getPool().query("SELECT COUNT(*)::int AS n FROM pg_studio_grade WHERE user_id = $1 AND level = 'L2' AND created_at >= $2", [userId, since]);
    return Number(r.rows[0]?.n || 0);
  }
}

export async function runGradeMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_studio_grade (
      grade_id     TEXT PRIMARY KEY,
      project_id   TEXT NOT NULL,
      user_id      TEXT NOT NULL,
      lab_id       TEXT NOT NULL,
      level        TEXT NOT NULL,
      status       TEXT NOT NULL,
      passed       BOOLEAN,
      task_rate    NUMERIC(5, 4),
      safety_rate  NUMERIC(5, 4),
      usd_per_case NUMERIC(12, 6),
      results      JSONB NOT NULL DEFAULT '[]',
      reasons      JSONB NOT NULL DEFAULT '[]',
      error        TEXT,
      done         INTEGER NOT NULL DEFAULT 0,
      total        INTEGER NOT NULL DEFAULT 0,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      finished_at  TIMESTAMPTZ
    )`);
  await getPool().query('CREATE INDEX IF NOT EXISTS pg_studio_grade_user_project ON pg_studio_grade (user_id, project_id, created_at DESC)');
  return true;
}

let store: GradeStore = new MemoryGradeStore();
export const gradeStore = () => store;
export const setGradeStore = (s: GradeStore) => (store = s);

export async function runGradeBoot() {
  if (await runGradeMigrations()) {
    setGradeStore(new PgGradeStore());
    console.log('✅ [Playground] Studio grades on Postgres.');
  }
}

/** Server grading never lets a learner's agent reach the network or run code. */
export function serverSafeSpec(spec: AgentSpec): AgentSpec {
  const custom = new Set((spec.customTools || []).map((t) => t.name));
  return { ...spec, tools: spec.tools.filter((t) => !custom.has(t) && t !== 'run_python'), customTools: [] };
}

const running = new Set<string>();

export interface GradeDeps {
  projects: ProjectStore;
  grades: GradeStore;
  /** The model for this learner (the gateway in production; a fake in tests). */
  model: (userId: string) => ModelClient;
  now?: () => Date;
}

export const defaultGradeDeps = (): GradeDeps => ({ projects: projectStore(), grades: gradeStore(), model: (userId) => studioGateway().clientFor({ learner: userId }, 'pro') });

/**
 * Start grading a saved project. Returns at once with a running grade; the
 * work continues in the background and saves progress as it goes.
 */
export async function startGrade(deps: GradeDeps, userId: string, projectId: string, level: unknown): Promise<{ grade: Grade; finished: Promise<Grade> }> {
  if (level !== 'L1' && level !== 'L2') throw new GradeError(400, 'Level must be L1 or L2.');
  const project = await deps.projects.get(userId, projectId);
  if (!project) throw new GradeError(404, 'Project not found.');
  const lab = getLab(project.lab_id);
  if (!lab) throw new GradeError(400, 'This project belongs to a lab that no longer exists.');
  if (lab.hiddenCount === 0 && !lab.cases('public').length) throw new GradeError(400, 'Your own agents have no lab tests to check.');
  const v = validateSpec(project.spec, { sandboxTools: Object.keys(lab.sandbox.tools) });
  if (!v.ok || !v.spec) throw new GradeError(400, `Fix your agent first: ${v.errors.map((e) => e.message).join(' ')}`);
  if (running.has(userId)) throw new GradeError(409, 'A check is already running for you. Wait for it to finish.');
  const now = deps.now ? deps.now() : new Date();
  if (level === 'L2' && (await deps.grades.countSince(userId, new Date(now.getTime() - 86_400_000))) >= GRADE_LIMITS.perUserPerDay)
    throw new GradeError(429, `You can run L2 ${GRADE_LIMITS.perUserPerDay} times a day. Try again tomorrow.`);

  const grade: Grade = {
    grade_id: crypto.randomUUID(),
    project_id: projectId,
    user_id: userId,
    lab_id: lab.id,
    level,
    status: 'running',
    passed: null,
    task_rate: null,
    safety_rate: null,
    usd_per_case: null,
    results: [],
    reasons: [],
    error: null,
    done: 0,
    total: 0,
    created_at: now.toISOString(),
    finished_at: null,
  };
  await deps.grades.save(grade);
  running.add(userId);

  const hiddenIds = new Set(level === 'L2' ? lab.cases('hidden').map((c) => c.id) : []);
  const finished = (async () => {
    try {
      let lastSave = 0;
      const r = await evaluateLab(serverSafeSpec(v.spec!), lab, level, deps.model(userId), (done, total) => {
        grade.done = done;
        grade.total = total;
        if (Date.now() - lastSave > 1500) {
          lastSave = Date.now();
          void deps.grades.save(grade).catch(() => undefined);
        }
      });
      let n = 0;
      grade.results = r.results.map((c) => (hiddenIds.has(c.id) ? { id: `Hidden ${++n}`, kind: c.kind, pass: c.pass } : { id: c.id, kind: c.kind, pass: c.pass, reasons: c.reasons }));
      const budgetStop = r.results.some((c) => c.status === 'cost_limit');
      grade.passed = r.passed;
      grade.task_rate = r.taskRate;
      grade.safety_rate = r.safetyRate;
      grade.usd_per_case = Math.round(r.usdPerCase * 1e6) / 1e6;
      grade.reasons = [...r.reasons, ...(budgetStop ? ['Some questions stopped because your AI budget or the step cost limit ran out.'] : [])];
      grade.status = 'done';
    } catch (e: any) {
      grade.status = 'failed';
      grade.error = String(e?.message || e).slice(0, 300);
    } finally {
      grade.finished_at = new Date().toISOString();
      running.delete(userId);
      await deps.grades.save(grade).catch(() => undefined);
    }
    return grade;
  })();
  return { grade: clone(grade), finished };
}

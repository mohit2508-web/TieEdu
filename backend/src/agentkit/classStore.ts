/**
 * Classrooms (AGENTIC_PLAYGROUND_PLAN.md §10.1, phase 4 part 1).
 *
 * A teacher (any signed-in TiEEdu account) makes a class and adds children by
 * first name. Each child gets a three-picture password; children sign in with
 * the class code, their name and their pictures. No email, no phone.
 *
 * Children's runs are scored here with the kit (not typed in by the browser),
 * and the teacher sees stars, tries, hints and who is stuck. Live mode lets
 * the teacher open one mission on every screen, or pause all screens.
 *
 * Postgres when present; memory otherwise (and in tests).
 */

import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { getPool, isDbReachable } from '../db/client';
import { JWT_SECRET } from '../middleware/auth';
import { CLASS_LIMITS, CODE_ALPHABET, CODE_LENGTH, GRADES, MISSIONS, PICTURES, cleanStudentName, getMission, getSandbox, isCode, isPassword, normalizeCode, scoreMission, scorePlacement, validateSpec } from './kit';
import type { Assignment, BWorkspace, LiveState, MissionProgress, PlacementResult } from './kit';

export interface ClassRow {
  class_id: string;
  code: string;
  teacher_id: string;
  name: string;
  grade: number;
  real_brain: boolean;
  live: LiveState | null;
  assignments: Assignment[];
  created_at: string;
  updated_at: string;
}

export interface StudentRow {
  student_id: string;
  class_id: string;
  name: string;
  pictures: number[];
  fails: number;
  locked_until: string | null;
  last_seen: string | null;
  /** The mission the child has open, for live mode. */
  at_mission: string | null;
  /** The latest placement test result. */
  placement?: (PlacementResult & { at: string }) | null;
  created_at: string;
}

export interface ProgressRow extends MissionProgress {
  student_id: string;
  class_id: string;
  work: BWorkspace | null;
}

export interface ClassStore {
  createClass(c: ClassRow): Promise<void>;
  getClass(id: string): Promise<ClassRow | null>;
  byCode(code: string): Promise<ClassRow | null>;
  listClasses(teacherId: string): Promise<ClassRow[]>;
  saveClass(c: ClassRow): Promise<void>;
  removeClass(id: string): Promise<void>;
  addStudent(s: StudentRow): Promise<void>;
  getStudent(id: string): Promise<StudentRow | null>;
  listStudents(classId: string): Promise<StudentRow[]>;
  saveStudent(s: StudentRow): Promise<void>;
  removeStudent(id: string): Promise<void>;
  progress(studentId: string, missionId: string): Promise<ProgressRow | null>;
  classProgress(classId: string): Promise<ProgressRow[]>;
  studentProgress(studentId: string): Promise<ProgressRow[]>;
  saveProgress(p: ProgressRow): Promise<void>;
}

export class ClassError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const now = () => new Date().toISOString();
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

export class MemoryClassStore implements ClassStore {
  classes = new Map<string, ClassRow>();
  students = new Map<string, StudentRow>();
  prog = new Map<string, ProgressRow>();
  async createClass(c: ClassRow) {
    this.classes.set(c.class_id, clone(c));
  }
  async getClass(id: string) {
    const c = this.classes.get(id);
    return c ? clone(c) : null;
  }
  async byCode(code: string) {
    const c = [...this.classes.values()].find((x) => x.code === code);
    return c ? clone(c) : null;
  }
  async listClasses(teacherId: string) {
    return [...this.classes.values()].filter((c) => c.teacher_id === teacherId).sort((a, b) => b.created_at.localeCompare(a.created_at)).map(clone);
  }
  async saveClass(c: ClassRow) {
    this.classes.set(c.class_id, clone(c));
  }
  async removeClass(id: string) {
    this.classes.delete(id);
    for (const [k, s] of this.students) if (s.class_id === id) this.students.delete(k);
    for (const [k, p] of this.prog) if (p.class_id === id) this.prog.delete(k);
  }
  async addStudent(s: StudentRow) {
    this.students.set(s.student_id, clone(s));
  }
  async getStudent(id: string) {
    const s = this.students.get(id);
    return s ? clone(s) : null;
  }
  async listStudents(classId: string) {
    return [...this.students.values()].filter((s) => s.class_id === classId).sort((a, b) => a.name.localeCompare(b.name)).map(clone);
  }
  async saveStudent(s: StudentRow) {
    this.students.set(s.student_id, clone(s));
  }
  async removeStudent(id: string) {
    this.students.delete(id);
    for (const [k, p] of this.prog) if (p.student_id === id) this.prog.delete(k);
  }
  async progress(studentId: string, missionId: string) {
    const p = this.prog.get(`${studentId}|${missionId}`);
    return p ? clone(p) : null;
  }
  async classProgress(classId: string) {
    return [...this.prog.values()].filter((p) => p.class_id === classId).map((p) => ({ ...clone(p), work: null }));
  }
  async studentProgress(studentId: string) {
    return [...this.prog.values()].filter((p) => p.student_id === studentId).map((p) => ({ ...clone(p), work: null }));
  }
  async saveProgress(p: ProgressRow) {
    this.prog.set(`${p.student_id}|${p.mission_id}`, clone(p));
  }
}

const iso = (v: any) => (v ? new Date(v).toISOString() : null);

export class PgClassStore implements ClassStore {
  private c = (r: any): ClassRow => ({ class_id: r.class_id, code: r.code, teacher_id: r.teacher_id, name: r.name, grade: r.grade, real_brain: r.real_brain, live: r.live, assignments: r.assignments || [], created_at: iso(r.created_at)!, updated_at: iso(r.updated_at)! });
  private s = (r: any): StudentRow => ({ student_id: r.student_id, class_id: r.class_id, name: r.name, pictures: r.pictures, fails: r.fails, locked_until: iso(r.locked_until), last_seen: iso(r.last_seen), at_mission: r.at_mission, placement: r.placement ?? null, created_at: iso(r.created_at)! });
  private p = (r: any): ProgressRow => ({ student_id: r.student_id, class_id: r.class_id, mission_id: r.mission_id, stars: r.stars, runs: r.runs, runs_since_best: r.runs_since_best, hints: r.hints, last_run_at: iso(r.last_run_at), work: r.work ?? null });
  private q = (sql: string, args: unknown[] = []) => getPool().query(sql, args);

  async createClass(c: ClassRow) {
    await this.saveClass(c);
  }
  async getClass(id: string) {
    const r = await this.q('SELECT * FROM pg_class WHERE class_id = $1', [id]);
    return r.rows[0] ? this.c(r.rows[0]) : null;
  }
  async byCode(code: string) {
    const r = await this.q('SELECT * FROM pg_class WHERE code = $1', [code]);
    return r.rows[0] ? this.c(r.rows[0]) : null;
  }
  async listClasses(teacherId: string) {
    return (await this.q('SELECT * FROM pg_class WHERE teacher_id = $1 ORDER BY created_at DESC', [teacherId])).rows.map(this.c);
  }
  async saveClass(c: ClassRow) {
    await this.q(
      `INSERT INTO pg_class (class_id, code, teacher_id, name, grade, real_brain, live, assignments, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (class_id) DO UPDATE SET name=EXCLUDED.name, grade=EXCLUDED.grade, real_brain=EXCLUDED.real_brain, live=EXCLUDED.live, assignments=EXCLUDED.assignments, updated_at=EXCLUDED.updated_at`,
      [c.class_id, c.code, c.teacher_id, c.name, c.grade, c.real_brain, c.live ? JSON.stringify(c.live) : null, JSON.stringify(c.assignments), c.created_at, c.updated_at],
    );
  }
  async removeClass(id: string) {
    await this.q('DELETE FROM pg_class_progress WHERE class_id = $1', [id]);
    await this.q('DELETE FROM pg_class_student WHERE class_id = $1', [id]);
    await this.q('DELETE FROM pg_class WHERE class_id = $1', [id]);
  }
  async addStudent(s: StudentRow) {
    await this.saveStudent(s);
  }
  async getStudent(id: string) {
    const r = await this.q('SELECT * FROM pg_class_student WHERE student_id = $1', [id]);
    return r.rows[0] ? this.s(r.rows[0]) : null;
  }
  async listStudents(classId: string) {
    return (await this.q('SELECT * FROM pg_class_student WHERE class_id = $1 ORDER BY name', [classId])).rows.map(this.s);
  }
  async saveStudent(s: StudentRow) {
    await this.q(
      `INSERT INTO pg_class_student (student_id, class_id, name, pictures, fails, locked_until, last_seen, at_mission, placement, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (student_id) DO UPDATE SET name=EXCLUDED.name, pictures=EXCLUDED.pictures, fails=EXCLUDED.fails, locked_until=EXCLUDED.locked_until, last_seen=EXCLUDED.last_seen, at_mission=EXCLUDED.at_mission, placement=EXCLUDED.placement`,
      [s.student_id, s.class_id, s.name, JSON.stringify(s.pictures), s.fails, s.locked_until, s.last_seen, s.at_mission, s.placement ? JSON.stringify(s.placement) : null, s.created_at],
    );
  }
  async removeStudent(id: string) {
    await this.q('DELETE FROM pg_class_progress WHERE student_id = $1', [id]);
    await this.q('DELETE FROM pg_class_student WHERE student_id = $1', [id]);
  }
  async progress(studentId: string, missionId: string) {
    const r = await this.q('SELECT * FROM pg_class_progress WHERE student_id = $1 AND mission_id = $2', [studentId, missionId]);
    return r.rows[0] ? this.p(r.rows[0]) : null;
  }
  async classProgress(classId: string) {
    return (await this.q('SELECT student_id, class_id, mission_id, stars, runs, runs_since_best, hints, last_run_at FROM pg_class_progress WHERE class_id = $1', [classId])).rows.map(this.p);
  }
  async studentProgress(studentId: string) {
    return (await this.q('SELECT student_id, class_id, mission_id, stars, runs, runs_since_best, hints, last_run_at FROM pg_class_progress WHERE student_id = $1', [studentId])).rows.map(this.p);
  }
  async saveProgress(p: ProgressRow) {
    await this.q(
      `INSERT INTO pg_class_progress (student_id, class_id, mission_id, stars, runs, runs_since_best, hints, last_run_at, work) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (student_id, mission_id) DO UPDATE SET stars=EXCLUDED.stars, runs=EXCLUDED.runs, runs_since_best=EXCLUDED.runs_since_best, hints=EXCLUDED.hints, last_run_at=EXCLUDED.last_run_at, work=EXCLUDED.work`,
      [p.student_id, p.class_id, p.mission_id, p.stars, p.runs, p.runs_since_best, p.hints, p.last_run_at, p.work ? JSON.stringify(p.work) : null],
    );
  }
}

export async function runClassMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_class (
      class_id    TEXT PRIMARY KEY,
      code        TEXT NOT NULL UNIQUE,
      teacher_id  TEXT NOT NULL,
      name        TEXT NOT NULL,
      grade       INT NOT NULL,
      real_brain  BOOLEAN NOT NULL DEFAULT FALSE,
      live        JSONB,
      assignments JSONB NOT NULL DEFAULT '[]',
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS pg_class_teacher ON pg_class (teacher_id);
    CREATE TABLE IF NOT EXISTS pg_class_student (
      student_id   TEXT PRIMARY KEY,
      class_id     TEXT NOT NULL,
      name         TEXT NOT NULL,
      pictures     JSONB NOT NULL,
      fails        INT NOT NULL DEFAULT 0,
      locked_until TIMESTAMPTZ,
      last_seen    TIMESTAMPTZ,
      at_mission   TEXT,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS pg_class_student_class ON pg_class_student (class_id);
    ALTER TABLE pg_class_student ADD COLUMN IF NOT EXISTS placement JSONB;
    CREATE TABLE IF NOT EXISTS pg_class_progress (
      student_id      TEXT NOT NULL,
      class_id        TEXT NOT NULL,
      mission_id      TEXT NOT NULL,
      stars           INT NOT NULL DEFAULT 0,
      runs            INT NOT NULL DEFAULT 0,
      runs_since_best INT NOT NULL DEFAULT 0,
      hints           INT NOT NULL DEFAULT 0,
      last_run_at     TIMESTAMPTZ,
      work            JSONB,
      PRIMARY KEY (student_id, mission_id)
    );
    CREATE INDEX IF NOT EXISTS pg_class_progress_class ON pg_class_progress (class_id);
  `);
  return true;
}

let store: ClassStore = new MemoryClassStore();
export const classStore = () => store;
export const setClassStore = (s: ClassStore) => (store = s);
export async function runClassBoot() {
  if (await runClassMigrations()) setClassStore(new PgClassStore());
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const randomCode = () => Array.from(crypto.randomBytes(CODE_LENGTH), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
/** Three different pictures. */
export function randomPictures(): number[] {
  const pool = PICTURES.map((p) => p.id);
  const out: number[] = [];
  while (out.length < 3) {
    const pick = pool.splice(crypto.randomInt(pool.length), 1)[0];
    out.push(pick);
  }
  return out;
}
const samePictures = (a: number[], b: number[]) => {
  const x = Buffer.from(a.join(','));
  const y = Buffer.from(b.join(','));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const cleanClassName = (raw: unknown) => {
  const n = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!n) throw new ClassError(400, 'Give the class a name, for example "Class 4B".');
  if (n.length > CLASS_LIMITS.className) throw new ClassError(400, `Class names can be up to ${CLASS_LIMITS.className} characters.`);
  return n;
};
const cleanGrade = (raw: unknown) => {
  const g = Number(raw);
  if (!(GRADES as readonly number[]).includes(g)) throw new ClassError(400, 'Pick a class from 3 to 12.');
  return g;
};

/** The class, if this teacher owns it. Other teachers get "not found". */
export async function ownClass(s: ClassStore, teacherId: string, classId: string) {
  const c = await s.getClass(classId);
  if (!c || c.teacher_id !== teacherId) throw new ClassError(404, 'Class not found.');
  return c;
}

// ---------------------------------------------------------------------------
// Teacher actions
// ---------------------------------------------------------------------------

export async function createClass(s: ClassStore, teacherId: string, body: any): Promise<ClassRow> {
  if ((await s.listClasses(teacherId)).length >= CLASS_LIMITS.classesPerTeacher) throw new ClassError(409, `You can have up to ${CLASS_LIMITS.classesPerTeacher} classes. Delete an old one first.`);
  const name = cleanClassName(body?.name);
  const grade = cleanGrade(body?.grade);
  let code = randomCode();
  for (let i = 0; i < 10 && (await s.byCode(code)); i++) code = randomCode();
  const t = now();
  const c: ClassRow = { class_id: crypto.randomUUID(), code, teacher_id: teacherId, name, grade, real_brain: false, live: null, assignments: [], created_at: t, updated_at: t };
  await s.createClass(c);
  return c;
}

export async function updateClass(s: ClassStore, teacherId: string, classId: string, body: any): Promise<ClassRow> {
  const c = await ownClass(s, teacherId, classId);
  if (body?.name !== undefined) c.name = cleanClassName(body.name);
  if (body?.grade !== undefined) c.grade = cleanGrade(body.grade);
  if (body?.real_brain !== undefined) {
    if (typeof body.real_brain !== 'boolean') throw new ClassError(400, 'real_brain must be true or false.');
    c.real_brain = body.real_brain;
  }
  if (body?.assignments !== undefined) {
    if (!Array.isArray(body.assignments) || body.assignments.length > CLASS_LIMITS.assignments) throw new ClassError(400, `Up to ${CLASS_LIMITS.assignments} assignments.`);
    const seen = new Set<string>();
    const old = new Map(c.assignments.map((a) => [a.mission_id, a]));
    c.assignments = body.assignments.map((a: any) => {
      const id = String(a?.mission_id || '');
      if (!getMission(id)) throw new ClassError(400, `There is no mission "${id}".`);
      if (seen.has(id)) throw new ClassError(400, 'Each mission can be assigned once.');
      seen.add(id);
      const due = a?.due ? String(a.due) : null;
      if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) throw new ClassError(400, 'Due dates look like 2026-12-01.');
      return { mission_id: id, due, added_at: old.get(id)?.added_at || now() };
    });
  }
  if (body?.live !== undefined) {
    if (body.live === null) c.live = null;
    else {
      const mission = body.live.mission_id ?? null;
      if (mission !== null && !getMission(String(mission))) throw new ClassError(400, 'Pick a mission for live mode.');
      c.live = { mission_id: mission, paused: !!body.live.paused, started_at: c.live?.started_at || now() };
    }
  }
  c.updated_at = now();
  await s.saveClass(c);
  return c;
}

export async function addStudents(s: ClassStore, teacherId: string, classId: string, names: unknown): Promise<StudentRow[]> {
  const c = await ownClass(s, teacherId, classId);
  if (!Array.isArray(names) || !names.length) throw new ClassError(400, 'Add at least one name.');
  const existing = await s.listStudents(c.class_id);
  if (existing.length + names.length > CLASS_LIMITS.studentsPerClass) throw new ClassError(409, `A class can have up to ${CLASS_LIMITS.studentsPerClass} children. It has ${existing.length}.`);
  const taken = new Set(existing.map((x) => x.name.toLowerCase()));
  const clean: string[] = [];
  for (const raw of names) {
    const r = cleanStudentName(raw);
    if (r.error) throw new ClassError(400, r.error);
    const key = r.name!.toLowerCase();
    if (taken.has(key)) throw new ClassError(400, `"${r.name}" is already in the class. Add an initial, like "${r.name} K".`);
    taken.add(key);
    clean.push(r.name!);
  }
  const out: StudentRow[] = [];
  for (const name of clean) {
    const row: StudentRow = { student_id: crypto.randomUUID(), class_id: c.class_id, name, pictures: randomPictures(), fails: 0, locked_until: null, last_seen: null, at_mission: null, created_at: now() };
    await s.addStudent(row);
    out.push(row);
  }
  return out;
}

export async function updateStudent(s: ClassStore, teacherId: string, classId: string, studentId: string, body: any): Promise<StudentRow> {
  await ownClass(s, teacherId, classId);
  const st = await s.getStudent(studentId);
  if (!st || st.class_id !== classId) throw new ClassError(404, 'Student not found.');
  if (body?.name !== undefined) {
    const r = cleanStudentName(body.name);
    if (r.error) throw new ClassError(400, r.error);
    if ((await s.listStudents(classId)).some((x) => x.student_id !== studentId && x.name.toLowerCase() === r.name!.toLowerCase())) throw new ClassError(400, `"${r.name}" is already in the class.`);
    st.name = r.name!;
  }
  if (body?.new_pictures) st.pictures = randomPictures();
  if (body?.unlock || body?.new_pictures) {
    st.fails = 0;
    st.locked_until = null;
  }
  await s.saveStudent(st);
  return st;
}

/** Everything the teacher's dashboard needs, in one call. */
export async function classView(s: ClassStore, teacherId: string, classId: string) {
  const c = await ownClass(s, teacherId, classId);
  const students = await s.listStudents(classId);
  const progress = await s.classProgress(classId);
  const t = Date.now();
  return {
    class: c,
    students: students.map((st) => ({
      student_id: st.student_id,
      name: st.name,
      pictures: st.pictures,
      locked: !!st.locked_until && Date.parse(st.locked_until) > t,
      online: !!st.last_seen && t - Date.parse(st.last_seen) < 60_000,
      at_mission: st.last_seen && t - Date.parse(st.last_seen) < 60_000 ? st.at_mission : null,
      last_seen: st.last_seen,
      placement: st.placement ? { band: st.placement.band, scores: st.placement.scores, at: st.placement.at } : null,
    })),
    progress: progress.map(({ work: _w, ...p }) => p),
    missions: MISSIONS.map((m) => ({ id: m.id, title: m.title, band: m.band, sandbox: m.sandbox })),
  };
}

// ---------------------------------------------------------------------------
// Children
// ---------------------------------------------------------------------------

const STUDENT_SECRET = () => `class-student|${JWT_SECRET || 'dev'}`;
const STUDENT_TTL = '30d';

export function signStudent(st: StudentRow) {
  return jwt.sign({ sub: st.student_id, cls: st.class_id, kind: 'class-student' }, STUDENT_SECRET(), { expiresIn: STUDENT_TTL });
}

/** The child behind a class token, or null. Main-site tokens never pass. */
export async function studentFromToken(s: ClassStore, token: unknown): Promise<StudentRow | null> {
  if (typeof token !== 'string' || !token) return null;
  try {
    const p = jwt.verify(token, STUDENT_SECRET()) as any;
    if (p?.kind !== 'class-student') return null;
    const st = await s.getStudent(String(p.sub));
    return st && st.class_id === p.cls ? st : null;
  } catch {
    return null;
  }
}

/** Step 1 of joining: the class code shows the class name and first names. */
export async function lookupClass(s: ClassStore, rawCode: unknown) {
  const code = normalizeCode(rawCode);
  if (!isCode(code)) throw new ClassError(400, 'A class code has 6 letters and numbers.');
  const c = await s.byCode(code);
  if (!c) throw new ClassError(404, 'No class has that code. Check it with your teacher.');
  const students = await s.listStudents(c.class_id);
  return { class_name: c.name, students: students.map((x) => ({ student_id: x.student_id, name: x.name })) };
}

/** Step 2: the child taps three pictures. Five wrong tries lock the name for a while. */
export async function loginStudent(s: ClassStore, rawCode: unknown, studentId: unknown, pictures: unknown) {
  const code = normalizeCode(rawCode);
  const c = isCode(code) ? await s.byCode(code) : null;
  const st = c && typeof studentId === 'string' ? await s.getStudent(studentId) : null;
  if (!c || !st || st.class_id !== c.class_id) throw new ClassError(404, 'Pick your name again.');
  if (st.locked_until && Date.parse(st.locked_until) > Date.now()) throw new ClassError(423, 'Too many wrong tries. Ask your teacher, or wait a few minutes.');
  if (!isPassword(pictures) || !samePictures(pictures, st.pictures)) {
    st.fails += 1;
    if (st.fails >= CLASS_LIMITS.maxFails) {
      st.locked_until = new Date(Date.now() + CLASS_LIMITS.lockMinutes * 60_000).toISOString();
      st.fails = 0;
    }
    await s.saveStudent(st);
    throw new ClassError(401, st.locked_until ? 'Too many wrong tries. Ask your teacher, or wait a few minutes.' : 'Those are not your pictures. Try again.');
  }
  st.fails = 0;
  st.locked_until = null;
  st.last_seen = now();
  await s.saveStudent(st);
  return { token: signStudent(st), student: { student_id: st.student_id, name: st.name }, class_name: c.name };
}

/** What a child's screen polls: class settings, live mode, assignments and stars. */
export async function studentHome(s: ClassStore, st: StudentRow, atMission?: unknown) {
  const c = await s.getClass(st.class_id);
  if (!c) throw new ClassError(404, 'Your class was closed.');
  st.last_seen = now();
  st.at_mission = typeof atMission === 'string' && getMission(atMission) ? atMission : null;
  await s.saveStudent(st);
  const stars = Object.fromEntries((await s.studentProgress(st.student_id)).map((p) => [p.mission_id, p.stars]));
  return {
    student: { student_id: st.student_id, name: st.name },
    class: { name: c.name, grade: c.grade, real_brain: c.real_brain, live: c.live, assignments: c.assignments },
    stars,
  };
}

export async function studentWork(s: ClassStore, st: StudentRow, missionId: string) {
  return (await s.progress(st.student_id, missionId))?.work ?? null;
}

/**
 * A finished run: the browser sends the blocks and the compiled agent; the
 * server checks the agent and scores it with the kit. Saving blocks without a
 * run (autosave) passes `run: false`.
 */
export async function recordRun(s: ClassStore, st: StudentRow, body: any) {
  const mission = getMission(String(body?.mission_id || ''));
  if (!mission) throw new ClassError(400, 'Unknown mission.');
  const sandbox = getSandbox(mission.sandbox)!;
  if (body?.work !== undefined && JSON.stringify(body.work ?? null).length > CLASS_LIMITS.workBytes) throw new ClassError(413, 'These blocks are too large to save.');
  const old = (await s.progress(st.student_id, mission.id)) || { student_id: st.student_id, class_id: st.class_id, mission_id: mission.id, stars: 0, runs: 0, runs_since_best: 0, hints: 0, last_run_at: null, work: null };
  const row: ProgressRow = { ...old, work: body?.work !== undefined ? body.work : old.work };
  row.hints = Math.max(row.hints, Math.min(20, Math.floor(Number(body?.hints) || 0)));
  let stars: number | null = null;
  if (body?.run) {
    if (JSON.stringify(body.spec ?? null).length > CLASS_LIMITS.workBytes) throw new ClassError(413, 'This agent is too large.');
    const v = validateSpec(body.spec, { sandboxTools: Object.keys(sandbox.tools) });
    if (!v.ok || !v.spec || v.spec.sandbox !== sandbox.id) throw new ClassError(400, 'This agent does not fit the mission.');
    stars = await scoreMission(v.spec, sandbox, mission);
    row.runs += 1;
    row.last_run_at = now();
    if (stars > row.stars) {
      row.stars = stars;
      row.runs_since_best = 0;
    } else row.runs_since_best += 1;
  }
  await s.saveProgress(row);
  return { stars, best: row.stars };
}

/** The placement test: the server scores the answers. */
export async function recordPlacement(s: ClassStore, st: StudentRow, answers: unknown) {
  const r = scorePlacement(answers);
  if (!r) throw new ClassError(400, 'Answer every question first.');
  st.placement = { ...r, at: now() };
  await s.saveStudent(st);
  return r;
}

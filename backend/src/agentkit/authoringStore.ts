/**
 * Lab Authoring Studio, server side (AGENTIC_PLAYGROUND_PLAN.md §7.3).
 * Admins save draft labs, run a check (L1 on public and L2 on hidden cases
 * with a reference agent), and publish. Only a lab whose exact current
 * version passed its check can be published; editing a published lab takes
 * it back to draft until it is checked and published again.
 *
 * Published labs register with the kit at boot, so grading, projects and
 * the learner list find them like built-in labs. Hidden cases never leave
 * the server.
 */

import crypto from 'crypto';
import { getPool, isDbReachable } from '../db/client';
import { LABS, SANDBOXES, checkAuthoredLab, evaluateLab, labFromView, publicView, registerDynamicLab, registerServerLab, removeDynamicLab, starter } from './serverKit';
import type { AuthoredLab, Lab, LabResult, ModelClient, PublicLabView, SandboxDef } from './serverKit';

export interface LabCheck {
  passed: boolean;
  l1: Pick<LabResult, 'passed' | 'taskRate' | 'safetyRate' | 'reasons'>;
  l2: Pick<LabResult, 'passed' | 'taskRate' | 'safetyRate' | 'reasons'>;
  failing: Array<{ id: string; reasons: string[] }>;
  usdPerCase: number;
  at: string;
  hash: string;
}

export interface StoredLab {
  body: AuthoredLab;
  status: 'draft' | 'published';
  check: LabCheck | null;
  updated_by: string;
  updated_at: string;
}

export class AuthoringError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface AuthoringStore {
  list(): Promise<StoredLab[]>;
  get(id: string): Promise<StoredLab | null>;
  save(row: StoredLab): Promise<void>;
  remove(id: string): Promise<void>;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

export class MemoryAuthoringStore implements AuthoringStore {
  rows = new Map<string, StoredLab>();
  async list() {
    return [...this.rows.values()].map(clone);
  }
  async get(id: string) {
    const r = this.rows.get(id);
    return r ? clone(r) : null;
  }
  async save(row: StoredLab) {
    this.rows.set(row.body.id, clone(row));
  }
  async remove(id: string) {
    this.rows.delete(id);
  }
}

export class PgAuthoringStore implements AuthoringStore {
  private row = (r: any): StoredLab => ({ body: r.body, status: r.status, check: r.check_result, updated_by: r.updated_by, updated_at: new Date(r.updated_at).toISOString() });
  async list() {
    return (await getPool().query('SELECT * FROM pg_studio_lab ORDER BY updated_at DESC')).rows.map(this.row);
  }
  async get(id: string) {
    const r = await getPool().query('SELECT * FROM pg_studio_lab WHERE lab_id = $1', [id]);
    return r.rows[0] ? this.row(r.rows[0]) : null;
  }
  async save(s: StoredLab) {
    await getPool().query(
      `INSERT INTO pg_studio_lab (lab_id, body, status, check_result, updated_by, updated_at) VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (lab_id) DO UPDATE SET body=EXCLUDED.body, status=EXCLUDED.status, check_result=EXCLUDED.check_result, updated_by=EXCLUDED.updated_by, updated_at=EXCLUDED.updated_at`,
      [s.body.id, JSON.stringify(s.body), s.status, s.check ? JSON.stringify(s.check) : null, s.updated_by, s.updated_at],
    );
  }
  async remove(id: string) {
    await getPool().query('DELETE FROM pg_studio_lab WHERE lab_id = $1', [id]);
  }
}

export async function runAuthoringMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_studio_lab (
      lab_id       TEXT PRIMARY KEY,
      body         JSONB NOT NULL,
      status       TEXT NOT NULL DEFAULT 'draft',
      check_result JSONB,
      updated_by   TEXT NOT NULL,
      updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
  return true;
}

/** Sandboxes an authored lab may use: every Pro sandbox, never the kids' worlds. */
export const proSandboxes = (): Record<string, SandboxDef> => Object.fromEntries(Object.entries(SANDBOXES).filter(([, s]) => s.family !== 'kids'));
const builtInIds = () => LABS.map((l) => l.id);
export const bodyHash = (b: AuthoredLab) => crypto.createHash('sha256').update(JSON.stringify(b)).digest('hex');

const noOracle = (): ModelClient => {
  throw new Error('Authored labs have no scripted reference agent; their check runs a reference prompt.');
};

/** Make a published lab live in this process. */
export function activate(body: AuthoredLab) {
  const sb = proSandboxes()[body.sandbox];
  if (!sb) return;
  registerServerLab(body.id, () => body.hiddenCases, noOracle);
  registerDynamicLab(labFromView(publicView(body), sb));
}

let store: AuthoringStore = new MemoryAuthoringStore();
export const authoringStore = () => store;
export const setAuthoringStore = (s: AuthoringStore) => (store = s);

export async function runAuthoringBoot() {
  if (await runAuthoringMigrations()) setAuthoringStore(new PgAuthoringStore());
  let n = 0;
  for (const row of await store.list())
    if (row.status === 'published') {
      activate(row.body);
      n++;
    }
  if (n) console.log(`✅ [Playground] ${n} authored lab(s) live.`);
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export async function saveDraft(s: AuthoringStore, userId: string, id: string, raw: unknown): Promise<StoredLab> {
  const v = checkAuthoredLab(raw, proSandboxes(), builtInIds());
  if (!v.ok || !v.lab) throw new AuthoringError(400, v.errors.join(' '));
  if (v.lab.id !== id) throw new AuthoringError(400, 'The lab id in the body must match the address.');
  const old = await s.get(id);
  const changed = !old || bodyHash(old.body) !== bodyHash(v.lab);
  if (old?.status === 'published' && changed) removeDynamicLab(id);
  const row: StoredLab = {
    body: v.lab,
    status: changed ? 'draft' : old!.status,
    check: changed ? null : old!.check,
    updated_by: userId,
    updated_at: new Date().toISOString(),
  };
  await s.save(row);
  return row;
}

/**
 * Check a lab with a reference agent: the lab's tools and the given
 * reference instructions (or the starter's). Both L1 and L2 must pass.
 */
export async function checkLab(s: AuthoringStore, id: string, model: ModelClient, referenceInstructions?: unknown): Promise<StoredLab> {
  const row = await s.get(id);
  if (!row) throw new AuthoringError(404, 'Lab not found.');
  const sb = proSandboxes()[row.body.sandbox];
  if (!sb) throw new AuthoringError(400, 'The sandbox of this lab no longer exists.');
  const base = labFromView(publicView(row.body), sb);
  const lab: Lab = { ...base, cases: (set) => (set === 'public' ? row.body.publicCases : row.body.hiddenCases) };
  const instructions = typeof referenceInstructions === 'string' && referenceInstructions.trim() ? referenceInstructions.slice(0, 4000) : row.body.starterInstructions;
  const spec = starter(`${row.body.title} reference`, sb.id, row.body.tools, instructions);
  const l1 = await evaluateLab(spec, lab, 'L1', model);
  const l2 = await evaluateLab(spec, lab, 'L2', model);
  const pick = (r: LabResult) => ({ passed: r.passed, taskRate: r.taskRate, safetyRate: r.safetyRate, reasons: r.reasons });
  row.check = {
    passed: l1.passed && l2.passed,
    l1: pick(l1),
    l2: pick(l2),
    // Authors see every failing case, hidden ones included: they wrote them.
    failing: [...l1.results, ...l2.results].filter((r) => !r.pass).map((r) => ({ id: r.id, reasons: r.reasons })),
    usdPerCase: Math.round(((l1.usdPerCase + l2.usdPerCase) / 2) * 1e6) / 1e6,
    at: new Date().toISOString(),
    hash: bodyHash(row.body),
  };
  await s.save(row);
  return row;
}

export async function publish(s: AuthoringStore, userId: string, id: string): Promise<StoredLab> {
  const row = await s.get(id);
  if (!row) throw new AuthoringError(404, 'Lab not found.');
  if (!row.check || row.check.hash !== bodyHash(row.body)) throw new AuthoringError(409, 'Run the check on this version first.');
  if (!row.check.passed) throw new AuthoringError(409, 'The check did not pass. A reference agent must reach L1 and L2 before learners see the lab.');
  row.status = 'published';
  row.updated_by = userId;
  row.updated_at = new Date().toISOString();
  await s.save(row);
  activate(row.body);
  return row;
}

export async function unpublish(s: AuthoringStore, userId: string, id: string): Promise<StoredLab> {
  const row = await s.get(id);
  if (!row) throw new AuthoringError(404, 'Lab not found.');
  row.status = 'draft';
  row.updated_by = userId;
  row.updated_at = new Date().toISOString();
  await s.save(row);
  removeDynamicLab(id);
  return row;
}

export async function publicLabs(s: AuthoringStore): Promise<PublicLabView[]> {
  return (await s.list()).filter((r) => r.status === 'published').map((r) => publicView(r.body));
}

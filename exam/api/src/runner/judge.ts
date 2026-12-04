import type { Db, Queryable } from '../db/db';
import { runSql } from '../content/sqlSandbox';
import { sqlResultsMatch, type ItemContent } from '../content/rules';
import { outputMatches } from './rules';

/**
 * Code and SQL judging (TIEEDU_EXAM_PORTAL_PLAN.md §9.1–9.3).
 *
 * Runs go through a database queue (ex_code_run) and a worker with a hard
 * concurrency limit, so a coding round can never take all of the CPU on the
 * shared Stage A server. Candidates' "run" requests (sample tests only) are
 * served before final grading, so the exam stays responsive.
 */

export type ExecStatus = 'ok' | 'compile_error' | 'runtime_error' | 'time_limit' | 'system_error';
export interface ExecResult { status: ExecStatus; stdout: string; stderr: string; ms: number }
export interface CodeExecutor {
  configured: boolean;
  execute(lang: string, code: string, stdin: string, timeLimitMs: number): Promise<ExecResult>;
}

const PISTON_LANG: Record<string, { language: string; file: string }> = {
  c: { language: 'c', file: 'main.c' },
  cpp: { language: 'c++', file: 'main.cpp' },
  java: { language: 'java', file: 'Main.java' },
  python: { language: 'python', file: 'main.py' },
  javascript: { language: 'javascript', file: 'main.js' },
};
const OUTPUT_CAP = 64 * 1024;
const cap = (s: unknown) => String(s ?? '').slice(0, OUTPUT_CAP);

/** Piston (the same runner the main site uses), configured by EXAM_PISTON_URL. */
export function pistonExecutor(url: string | undefined, apiKey?: string): CodeExecutor {
  const base = (url || '').replace(/\/+$/, '');
  return {
    configured: !!base,
    async execute(lang, code, stdin, timeLimitMs) {
      const t0 = Date.now();
      if (!base) return { status: 'system_error', stdout: '', stderr: 'The code runner is not configured yet.', ms: 0 };
      const p = PISTON_LANG[lang];
      if (!p) return { status: 'system_error', stdout: '', stderr: `Unsupported language ${lang}.`, ms: 0 };
      try {
        const res = await fetch(`${base}/execute`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...(apiKey ? { authorization: apiKey } : {}) },
          body: JSON.stringify({ language: p.language, version: '*', files: [{ name: p.file, content: code }], stdin, compile_timeout: 10_000, run_timeout: timeLimitMs, compile_memory_limit: -1, run_memory_limit: 256 * 1024 * 1024 }),
          signal: AbortSignal.timeout(timeLimitMs + 15_000),
        });
        const data = (await res.json()) as { compile?: { code: number | null; stderr?: string; output?: string }; run?: { code: number | null; signal?: string; status?: string; stdout?: string; stderr?: string; message?: string } };
        const ms = Date.now() - t0;
        const { compile, run } = data || {};
        if (compile && compile.code !== 0 && compile.code != null) return { status: 'compile_error', stdout: '', stderr: cap(compile.stderr || compile.output), ms };
        if (!run) return { status: 'system_error', stdout: '', stderr: 'No result from the runner.', ms };
        if (run.status === 'OL' || run.status === 'EL') return { status: 'runtime_error', stdout: cap(run.stdout), stderr: 'Output limit exceeded.', ms };
        if (run.status === 'TO' || run.signal === 'SIGKILL') return { status: 'time_limit', stdout: cap(run.stdout), stderr: cap(run.stderr), ms };
        if (run.code !== 0) return { status: 'runtime_error', stdout: cap(run.stdout), stderr: cap(run.stderr || `Exit code ${run.code}`), ms };
        return { status: 'ok', stdout: cap(run.stdout), stderr: cap(run.stderr), ms };
      } catch (e) {
        return { status: 'system_error', stdout: '', stderr: `The code runner did not answer: ${(e as Error).message}`, ms: Date.now() - t0 };
      }
    },
  };
}

export interface TestOutcome { pass: boolean; status: ExecStatus; ms: number; stdout?: string; stderr?: string; input?: string; expected?: string }

/** Runs tests one by one. A compile error or runner failure stops early (every test would fail the same way). */
export async function judgeCoding(exec: CodeExecutor, lang: string, code: string, tests: { input: string; output: string }[], timeLimitMs: number, showDetail: boolean): Promise<{ passed: number; total: number; outcomes: TestOutcome[]; systemError: boolean }> {
  const outcomes: TestOutcome[] = [];
  let systemError = false;
  for (const t of tests) {
    const r = await exec.execute(lang, code, t.input, timeLimitMs);
    const pass = r.status === 'ok' && outputMatches(r.stdout, t.output);
    outcomes.push(showDetail ? { pass, status: r.status, ms: r.ms, stdout: r.stdout.slice(0, 4000), stderr: r.stderr.slice(0, 4000), input: t.input, expected: t.output } : { pass, status: r.status, ms: r.ms });
    if (r.status === 'system_error') systemError = true;
    if (r.status === 'compile_error' || r.status === 'system_error') break;
  }
  return { passed: outcomes.filter((o) => o.pass).length, total: tests.length, outcomes, systemError };
}

// ---------------------------------------------------------------------------
// The queue
// ---------------------------------------------------------------------------

export interface RunRow {
  run_id: string;
  attempt_id: string;
  item_id: string;
  purpose: 'run' | 'grade';
  kind: 'coding' | 'sql';
  lang: string | null;
  code: string;
}

export type ContentLoader = (q: Queryable, attemptId: string, itemId: string) => Promise<ItemContent | null>;

/** Executes one claimed run and stores the result. */
export async function executeRun(db: Db, run: RunRow, exec: CodeExecutor, loadContent: ContentLoader): Promise<void> {
  const c = await loadContent(db, run.attempt_id, run.item_id);
  let result: Record<string, unknown>;
  let status: 'done' | 'error' = 'done';
  if (!c) {
    result = { error: 'Question not found.' };
    status = 'error';
  } else if (run.kind === 'coding' && c.coding) {
    const tests = run.purpose === 'run' ? c.coding.tests.filter((t) => t.sample) : c.coding.tests;
    const j = await judgeCoding(exec, run.lang || '', run.code, tests, c.coding.time_limit_ms, run.purpose === 'run');
    // A graded run never shows hidden tests to anyone but staff; the fraction is what scores.
    result = run.purpose === 'run' ? { passed: j.passed, total: j.total, tests: j.outcomes } : { passed: j.passed, total: j.total, fraction: j.total ? j.passed / j.total : 0, statuses: j.outcomes.map((o) => o.status) };
    if (j.systemError) status = 'error';
  } else if (run.kind === 'sql' && c.sql) {
    const r = await runSql(c.sql.setup, run.code);
    if (run.purpose === 'run') result = r.ok ? { columns: r.columns, rows: r.rows.slice(0, 50), total_rows: r.rows.length, ms: r.ms } : { error: r.error };
    else result = { fraction: r.ok && c.sql.expected && sqlResultsMatch(c.sql.expected, { columns: r.columns, rows: r.rows }, c.sql.order_matters) ? 1 : 0, error: r.ok ? undefined : r.error };
  } else {
    result = { error: 'This question cannot be run.' };
    status = 'error';
  }
  await db.query(`UPDATE ex_code_run SET status = $1, result = $2, finished_at = NOW() WHERE run_id = $3`, [status, JSON.stringify(result), run.run_id]);
}

/** Claims up to `n` queued runs: candidates' runs first, then grading, oldest first. */
export async function claimRuns(db: Db, n: number): Promise<RunRow[]> {
  if (n <= 0) return [];
  return (
    await db.query<RunRow>(
      `UPDATE ex_code_run SET status = 'running', started_at = NOW()
       WHERE run_id IN (
         SELECT run_id FROM ex_code_run WHERE status = 'queued'
         ORDER BY CASE purpose WHEN 'run' THEN 0 ELSE 1 END, created_at LIMIT $1 FOR UPDATE SKIP LOCKED
       ) RETURNING run_id, attempt_id, item_id, purpose, kind, lang, code`,
      [n]
    )
  ).rows;
}

/**
 * In-process worker for Stage A. `concurrency` is the most runs executing at
 * once (EXAM_JUDGE_CONCURRENCY, default 2). After a grading run finishes,
 * `onGraded` lets the attempt's score be finalised.
 */
export class JudgeWorker {
  private running = 0;
  private timer: NodeJS.Timeout | null = null;
  constructor(
    private db: Db,
    private exec: CodeExecutor,
    private loadContent: ContentLoader,
    private onGraded: (attemptId: string) => Promise<void>,
    private concurrency = 2
  ) {}

  start(intervalMs = 500) {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), intervalMs);
    this.timer.unref();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick(): Promise<number> {
    const runs = await claimRuns(this.db, this.concurrency - this.running);
    await Promise.all(
      runs.map(async (r) => {
        this.running++;
        try {
          await executeRun(this.db, r, this.exec, this.loadContent);
        } catch (e) {
          await this.db.query(`UPDATE ex_code_run SET status = 'error', result = $1, finished_at = NOW() WHERE run_id = $2`, [JSON.stringify({ error: (e as Error).message }), r.run_id]);
        } finally {
          this.running--;
        }
        if (r.purpose === 'grade') await this.onGraded(r.attempt_id).catch(() => {});
      })
    );
    return runs.length;
  }

  /** Runs until the queue is empty (tests and manual re-grading). */
  async drain(): Promise<void> {
    while ((await this.tick()) > 0) {
      /* keep going */
    }
  }
}

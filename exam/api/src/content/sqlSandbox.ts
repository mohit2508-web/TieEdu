import { Worker } from 'node:worker_threads';

/**
 * Runs SQL in a throw-away PostgreSQL (PGlite) inside a worker thread.
 * A slow or endless query cannot block the API: the worker is killed at the
 * time limit. Nothing here touches the exam database.
 *
 * E1 uses it to compute a SQL question's expected result from the reference
 * query. E2 will run candidates' queries the same way.
 */

export interface SqlRunResult {
  ok: boolean;
  columns: string[];
  rows: unknown[][];
  error?: string;
  ms: number;
}

const WORKER_CODE = `
const { parentPort, workerData } = require('node:worker_threads');
const { PGlite } = require(workerData.pglite);
(async () => {
  const db = new PGlite();
  try {
    await db.exec(workerData.setup);
  } catch (e) {
    parentPort.postMessage({ ok: false, stage: 'setup', error: String(e && e.message || e) });
    return;
  }
  try {
    const r = await db.query(workerData.query, [], { rowMode: 'array' });
    parentPort.postMessage({ ok: true, columns: r.fields.map((f) => f.name), rows: r.rows });
  } catch (e) {
    parentPort.postMessage({ ok: false, stage: 'query', error: String(e && e.message || e) });
  }
})();
`;

export const SQL_LIMITS = { timeoutMs: 8_000, maxRows: 500, maxSql: 20_000 };

/** One SELECT only: no statement separators after the query, no writes. */
export function sqlQueryProblem(query: string): string | null {
  const q = String(query || '').trim().replace(/;\s*$/, '');
  if (!q) return 'Write a query.';
  if (q.length > SQL_LIMITS.maxSql) return 'The query is too long.';
  if (!/^(select|with)\b/i.test(q)) return 'Only a SELECT (or WITH … SELECT) query is allowed.';
  if (/;/.test(q.replace(/'(?:[^']|'')*'/g, "''"))) return 'Run one query at a time (no ";" inside).';
  return null;
}

export function runSql(setup: string, query: string, timeoutMs = SQL_LIMITS.timeoutMs): Promise<SqlRunResult> {
  const started = Date.now();
  const problem = sqlQueryProblem(query);
  if (problem) return Promise.resolve({ ok: false, columns: [], rows: [], error: problem, ms: 0 });
  if (String(setup || '').length > SQL_LIMITS.maxSql * 5) return Promise.resolve({ ok: false, columns: [], rows: [], error: 'The set-up script is too long.', ms: 0 });
  return new Promise((resolve) => {
    const worker = new Worker(WORKER_CODE, {
      eval: true,
      workerData: { pglite: require.resolve('@electric-sql/pglite'), setup, query: String(query).trim().replace(/;\s*$/, '') },
      resourceLimits: { maxOldGenerationSizeMb: 256 },
    });
    let done = false;
    const finish = (r: Omit<SqlRunResult, 'ms'>) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      void worker.terminate();
      resolve({ ...r, ms: Date.now() - started });
    };
    const timer = setTimeout(() => finish({ ok: false, columns: [], rows: [], error: `The query took longer than ${Math.round(timeoutMs / 1000)} seconds.` }), timeoutMs);
    worker.on('message', (m: { ok: boolean; stage?: string; error?: string; columns?: string[]; rows?: unknown[][] }) => {
      if (!m.ok) return finish({ ok: false, columns: [], rows: [], error: `${m.stage === 'setup' ? 'Set-up failed' : 'Query failed'}: ${m.error}` });
      const rows = (m.rows || []).map((r) => r.map((c) => (typeof c === 'bigint' ? String(c) : c instanceof Date ? c.toISOString() : c)));
      if (rows.length > SQL_LIMITS.maxRows) return finish({ ok: false, columns: [], rows: [], error: `The query returns more than ${SQL_LIMITS.maxRows} rows.` });
      finish({ ok: true, columns: m.columns || [], rows });
    });
    worker.on('error', (e) => finish({ ok: false, columns: [], rows: [], error: `Sandbox error: ${e.message}` }));
    worker.on('exit', () => finish({ ok: false, columns: [], rows: [], error: 'The sandbox stopped unexpectedly.' }));
  });
}

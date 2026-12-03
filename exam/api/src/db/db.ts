import { Pool } from 'pg';

/**
 * The smallest database surface the exam API needs. Services take a `Db` (or a
 * `Queryable` inside a transaction), never a pg Pool, so the live tests can run
 * the real SQL against PGlite with no server.
 */
export interface Queryable {
  query<T = any>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

export interface Db extends Queryable {
  /** Runs `fn` in one transaction; rolls back if it throws. */
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  /** Runs a multi-statement SQL script with no parameters (migrations only). */
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

export function pgDb(opts: { connectionString: string; ssl: boolean; max?: number }): Db {
  const pool = new Pool({
    connectionString: opts.connectionString,
    ssl: opts.ssl ? { rejectUnauthorized: false } : false,
    max: opts.max ?? 20,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    keepAlive: true,
  });
  pool.on('error', (err) => console.error('[exam-db] idle client error:', err.message));
  return {
    query: (text, params) => pool.query(text, params as any[]) as any,
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const out = await fn({ query: (t, p) => client.query(t, p as any[]) as any });
        await client.query('COMMIT');
        return out;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    async exec(sql) {
      await pool.query(sql);
    },
    close: () => pool.end(),
  };
}

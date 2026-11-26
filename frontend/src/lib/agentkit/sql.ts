// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * SQL for data labs (plan §5.2 SQL). The kit stays free of engines: the host
 * plugs one in once (sql.js / SQLite-in-WASM in both the browser and Node, so
 * a query gives the same answer everywhere) and sandbox tools call it.
 *
 * Agents only read. `checkReadOnly` refuses anything but one SELECT/WITH
 * statement, and the database is an in-memory copy built from seed data, so
 * even a missed case could not touch real data.
 */

export interface Table {
  name: string;
  columns: Array<{ name: string; type: 'INTEGER' | 'REAL' | 'TEXT' }>;
  rows: unknown[][];
}

export interface SqlRows {
  columns: string[];
  rows: unknown[][];
}

export interface SqlDatabase {
  query(sql: string): SqlRows;
}

export type SqlFactory = (tables: Table[]) => SqlDatabase;

let factory: SqlFactory | null = null;

/** Called once by the host after its engine has loaded. */
export function setSqlFactory(f: SqlFactory | null) {
  factory = f;
  cache.clear();
}
export const hasSql = () => factory !== null;

const cache = new Map<string, SqlDatabase>();

/** One read-only database per data set (key), built on first use. */
export function databaseFor(key: string, tables: () => Table[]): SqlDatabase {
  if (!factory) throw new Error('The SQL engine is still loading. Try again in a moment.');
  let db = cache.get(key);
  if (!db) {
    db = factory(tables());
    cache.set(key, db);
  }
  return db;
}

const WRITE = /\b(insert|update|delete|drop|alter|create|replace|attach|detach|pragma|vacuum|reindex|truncate|grant|load_extension)\b/i;

export const MAX_ROWS = 50;

export function checkReadOnly(sql: string): string | null {
  const s = sql.trim().replace(/;\s*$/, '');
  if (!s) return 'Write a query first.';
  if (s.length > 4000) return 'That query is too long.';
  if (s.includes(';')) return 'Run one query at a time.';
  if (!/^(select|with)\b/i.test(s)) return 'Only SELECT queries are allowed. This data is read-only.';
  if (WRITE.test(s.replace(/'[^']*'/g, "''"))) return 'This data is read-only: the query tries to change it.';
  return null;
}

/** Build CREATE/INSERT statements for a table (used by the sql.js adapters). */
export function tableSql(t: Table): { create: string; insert: string } {
  const q = (n: string) => `"${n.replace(/"/g, '""')}"`;
  return {
    create: `CREATE TABLE ${q(t.name)} (${t.columns.map((c) => `${q(c.name)} ${c.type}`).join(', ')})`,
    insert: `INSERT INTO ${q(t.name)} VALUES (${t.columns.map(() => '?').join(', ')})`,
  };
}

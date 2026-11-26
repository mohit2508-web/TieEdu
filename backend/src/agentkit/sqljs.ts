/**
 * Plugs sql.js (SQLite in WebAssembly) into agent-kit on the server, so lab
 * grading and the CLI run the same SQL engine as the browser. In-memory only:
 * sql.js has no file system access.
 */

import { setSqlFactory, tableSql, type SqlDatabase, type Table } from './kit';

// sql.js ships no TypeScript types; this is the small part we use.
interface SqlJsStatement {
  run(params: unknown[]): void;
  free(): void;
}
interface SqlJsDatabase {
  run(sql: string): void;
  prepare(sql: string): SqlJsStatement;
  exec(sql: string): Array<{ columns: string[]; values: unknown[][] }>;
}
type SqlJs = { Database: new () => SqlJsDatabase };

let ready: Promise<void> | null = null;

export function sqlDatabase(SQL: SqlJs, tables: Table[]): SqlDatabase {
  const db = new SQL.Database();
  for (const t of tables) {
    const { create, insert } = tableSql(t);
    db.run(create);
    const st = db.prepare(insert);
    for (const r of t.rows) st.run(r);
    st.free();
  }
  return {
    query(sql: string) {
      const res = db.exec(sql);
      const last = res[res.length - 1];
      return last ? { columns: last.columns, rows: last.values } : { columns: [], rows: [] };
    },
  };
}

export function initSql(): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const initSqlJs = require('sql.js') as () => Promise<SqlJs>;
  ready ??= initSqlJs().then((SQL) => setSqlFactory((tables) => sqlDatabase(SQL, tables)));
  return ready;
}

import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { Db } from '../src/db/db';
import { migrate } from '../src/db/schema';
import { createApp } from '../src/http/app';
import { bootstrapSuperAdmin } from '../src/services/staff';
import { parseDataKey } from '../src/config';

/**
 * Local development WITHOUT a PostgreSQL server: the exam API on PGlite
 * (real Postgres compiled to WASM), data kept in exam/api/.dev-pglite.
 * Never use this in production; it has no IP allow-list and a fixed key.
 *
 *   npx ts-node --transpile-only scripts/dev-pglite.ts [--fresh]
 */
(async () => {
  const dir = path.resolve(__dirname, '../.dev-pglite');
  if (process.argv.includes('--fresh')) {
    const fs = await import('node:fs');
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const pg = new PGlite(dir);
  const db: Db = {
    query: (t, p) => pg.query(t, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (t, p) => tr.query(t, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  await migrate(db, (m) => console.log(`[dev] migrate: ${m}`));
  const webUrl = process.env.EXAM_WEB_URL || 'http://localhost:3100';
  try {
    const out = await bootstrapSuperAdmin(db, { email: process.env.DEV_ADMIN_EMAIL || 'owner@tieedu.test', name: 'Dev Owner' });
    console.log(`[dev] first super admin invite: ${webUrl}/ops/invite/${out.inviteToken}`);
  } catch {
    console.log('[dev] super admin already exists');
  }
  const app = createApp({ db, dataKey: parseDataKey('d'.repeat(64)), superAdminIps: [], cookieSecure: false, trustProxy: 1, webUrl });
  const port = Number(process.env.EXAM_PORT) || 5100;
  app.listen(port, '127.0.0.1', () => console.log(`[dev] exam API on http://127.0.0.1:${port} (PGlite at ${dir})`));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

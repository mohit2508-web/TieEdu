import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { Db } from '../src/db/db';
import { migrate } from '../src/db/schema';
import { createApp } from '../src/http/app';
import { localStore } from '../src/media/storage';
import { bootstrapSuperAdmin } from '../src/services/staff';
import { loadBridge, parseDataKey } from '../src/config';
import { createRunnerEngine } from '../src/runner/engine';
import { pistonExecutor } from '../src/runner/judge';
import { DEMO_CAND_PASSWORD, DEMO_ORG_OWNER, DEMO_OWNER2, seedDemo, seedDriveDemo, seedResultsDemo } from './demo-seed';

/**
 * Local development WITHOUT a PostgreSQL server: the exam API on PGlite
 * (real Postgres compiled to WASM), data kept in exam/api/.dev-pglite.
 * Never use this in production; it has no IP allow-list and a fixed key.
 *
 *   npx ts-node --transpile-only scripts/dev-pglite.ts [--fresh] [--demo]
 *
 * --demo adds a published demo test and six open exams (codes DEMO1, PRAC1, PROC1, LOCK1, WRIT1, TYPE1).
 * --drive-demo adds a verified Demo Company with a published assessment and a
 * signed-in-ready owner (fixed password + authenticator key, printed below).
 * --results-demo also adds a drive whose round-1 exam already happened
 * (12 candidates), results not yet computed, and a second owner to release.
 * Coding runs need EXAM_PISTON_URL; without it they report "not configured".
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
  const dataKey = parseDataKey('d'.repeat(64));
  if (process.argv.includes('--demo')) {
    const exists = (await db.query(`SELECT 1 FROM ex_sitting WHERE join_code = 'DEMO1'`)).rows.length;
    if (!exists) {
      await seedDemo(db, dataKey);
      console.log('[dev] demo exams ready: join codes DEMO1 (secure mode), PRAC1 (practice), PROC1 (proctored, L2), LOCK1 (Safe Exam Browser, L3), WRIT1 (written/file/audio, marked by people) and TYPE1 (typing test)');
    }
    for (const r of (await db.query<{ sitting_id: string; join_code: string }>(`SELECT sitting_id, join_code FROM ex_sitting WHERE join_code IN ('DEMO1','PRAC1')`)).rows) {
      console.log(`[dev] sitting ${r.join_code} = ${r.sitting_id}`);
    }
  }
  if (process.argv.includes('--contest-load')) {
    // A contest for scripts/loadtest.ts --contest load-cup, starting LOAD_START_MIN minutes from now.
    const { seedContestLoad } = await import('./demo-seed');
    const at = await seedContestLoad(db, dataKey, Number(process.env.LOAD_START_MIN) || 4);
    console.log(`[dev] contest load-cup starts ${at.toISOString()} (registration open now)`);
  }
  if (process.argv.includes('--drive-demo') || process.argv.includes('--results-demo')) {
    if (!(await db.query(`SELECT 1 FROM ex_org WHERE slug = 'demo-company'`)).rows.length) await seedDriveDemo(db, dataKey);
    console.log(`[dev] Demo Company owner: ${DEMO_ORG_OWNER.email} / ${DEMO_ORG_OWNER.password}, authenticator key ${DEMO_ORG_OWNER.totpSecret}`);
  }
  if (process.argv.includes('--college-demo')) {
    const { DEMO_COLLEGE, seedCollegeDemo } = await import('./demo-seed');
    if (!(await db.query(`SELECT 1 FROM ex_org WHERE slug = 'demo-college'`)).rows.length) await seedCollegeDemo(db, dataKey);
    console.log(`[dev] Demo College: owner ${DEMO_COLLEGE.owner.email} / ${DEMO_COLLEGE.owner.password} key ${DEMO_COLLEGE.owner.totpSecret}; reviewer ${DEMO_COLLEGE.reviewer.email} / ${DEMO_COLLEGE.reviewer.password} key ${DEMO_COLLEGE.reviewer.totpSecret}`);
  }
  if (process.argv.includes('--results-demo')) {
    if (!(await db.query(`SELECT 1 FROM ex_org_member WHERE email = $1`, [DEMO_OWNER2.email])).rows.length) await seedResultsDemo(db, dataKey);
    console.log(`[dev] results demo: second owner ${DEMO_OWNER2.email} / ${DEMO_OWNER2.password}, key ${DEMO_OWNER2.totpSecret}; candidates cand0..cand11@demo-cand.test / ${DEMO_CAND_PASSWORD}`);
  }
  // The tieedu.in bridge is on only when EXAM_TIEEDU_* are set (e.g. pointing at a local fake).
  const bridge = loadBridge(process.env);
  if (bridge) console.log(`[dev] tieedu.in bridge: ${bridge.baseUrl} as ${bridge.provider}`);
  // Proctoring pictures go to a local folder in development (never in production).
  const mediaDir = path.resolve(__dirname, '../.dev-media');
  const media = localStore(mediaDir, webUrl, dataKey);
  const engine = createRunnerEngine(db, dataKey, pistonExecutor(process.env.EXAM_PISTON_URL), 2, bridge, media);
  engine.start();
  // EXAM_RATE_LIMITS=off for load tests (hundreds of sign-ups from one machine).
  const app = createApp({ db, dataKey, superAdminIps: [], cookieSecure: false, trustProxy: 1, webUrl, engine, bridge, media, localMedia: { dir: mediaDir, secret: dataKey }, ...(process.env.EXAM_RATE_LIMITS === 'off' ? { rateLimiter: null } : {}) });
  const port = Number(process.env.EXAM_PORT) || 5100;
  app.listen(port, '127.0.0.1', () => console.log(`[dev] exam API on http://127.0.0.1:${port} (PGlite at ${dir})`));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

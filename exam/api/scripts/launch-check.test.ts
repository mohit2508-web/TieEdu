/**
 * TiEEdu Exam E9e: launch readiness rules (pure) and the facts gathered from
 * a real (PGlite) database.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

import type { Db } from '../src/db/db';
import { migrate } from '../src/db/schema';
import { evaluateLaunch, gatherLaunchFacts, type LaunchFacts } from '../src/services/launchCheck';

const ready: LaunchFacts = {
  production: true, webUrl: 'https://exam.tieedu.in', cookieSecure: true, superAdminIps: 1, trustProxy: 1, mediaS3: true, bridge: true, healthToken: true, pistonUrl: true, alertWebhook: true,
  migration: { applied: 19, latest: 19 }, superAdminsWith2fa: 2, activeStaffWithout2fa: 0, auditChainOk: true, tieeduOrg: true,
  verifiedCompanies: 1, verifiedColleges: 1, approvedQuestions: 40, publishedAssessments: 2, failedResults: 0,
};
const levels = (f: LaunchFacts) => evaluateLaunch(f).filter((c) => c.level !== 'ok').map((c) => `${c.level}:${c.area}`);

test('a ready server is GO with nothing to check', () => {
  assert.deepEqual(levels(ready), []);
});

test('what blocks launch, and what only warns', () => {
  assert.deepEqual(levels({ ...ready, production: false }), ['fail:server']);
  assert.deepEqual(levels({ ...ready, webUrl: 'http://exam.tieedu.in' }), ['fail:server']);
  assert.deepEqual(levels({ ...ready, superAdminsWith2fa: 1 }), ['fail:access'], 'one super admin is a single point of failure');
  assert.deepEqual(levels({ ...ready, auditChainOk: false }), ['fail:database']);
  assert.deepEqual(levels({ ...ready, migration: { applied: 18, latest: 19 } }), ['fail:database']);
  assert.deepEqual(levels({ ...ready, healthToken: false }), ['fail:operations']);
  assert.deepEqual(levels({ ...ready, mediaS3: false }), ['warn:features'], 'L2 needs it; L0/L1 exams can run');
  assert.deepEqual(levels({ ...ready, pistonUrl: false, bridge: false }), ['warn:features', 'warn:features']);
  assert.deepEqual(levels({ ...ready, verifiedColleges: 0 }), ['warn:pilot']);
  const c = evaluateLaunch({ ...ready, superAdminIps: 0 }).find((x) => x.level === 'fail')!;
  assert.match(c.fix || '', /EXAM_SUPER_ADMIN_IPS/, 'every problem says how to fix it');
});

test('facts from a real database (fresh install)', async () => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  await migrate(db);
  const f = await gatherLaunchFacts(db, { webUrl: 'http://localhost:3100', cookieSecure: false, superAdminIps: [], trustProxy: 0, mediaS3: null, bridge: null, healthToken: null }, {});
  assert.equal(f.migration.applied, f.migration.latest);
  assert.equal(f.tieeduOrg, true);
  assert.equal(f.auditChainOk, true);
  assert.equal(f.superAdminsWith2fa, 0);
  const fails = evaluateLaunch(f).filter((c) => c.level === 'fail').map((c) => c.text);
  assert.ok(fails.length >= 5, 'a dev install is clearly NO-GO');
  assert.ok(fails.some((t) => /super admin/.test(t)));
  await pg.close();
});

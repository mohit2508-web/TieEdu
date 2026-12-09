/**
 * The live demo seed (scripts/live-demo.ts) on a fresh PGlite database: it goes through the
 * normal two-person rules, refuses non-admins, and a second run only lists what exists.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

import type { Db } from '../src/db/db';
import { migrate } from '../src/db/schema';
import { verifyAuditChain } from '../src/audit/ledger';
import { runDemo } from './live-demo';

test('live demo: two admins, published test, on-demand + TRIAL1 exams, idempotent', async () => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  await migrate(db);
  await db.query(`INSERT INTO ex_staff (staff_id, email, name, status, totp_enabled) VALUES ('s-a','a@t.in','A','active',true), ('s-b','b@t.in','B','active',true), ('s-c','c@t.in','C','active',false)`);
  await db.query(`INSERT INTO ex_staff_role (staff_id, role, status) VALUES ('s-a','super_admin','active'), ('s-b','super_admin','active'), ('s-c','super_admin','active')`);
  const key = crypto.randomBytes(32);
  await assert.rejects(runDemo(db, key, 'a@t.in', 'c@t.in', () => {}), /two-factor/);
  const out: string[] = [];
  await runDemo(db, key, 'a@t.in', 'b@t.in', (s) => out.push(s));
  assert.match(out.join(' '), /code SECURE1/);
  assert.match(out.join(' '), /L2 \(camera\) is not created/);
  const rows = async () => (await db.query<{ on_demand: boolean; level: string; join_code: string | null }>(`SELECT on_demand, level, join_code FROM ex_sitting ORDER BY created_at`)).rows.map((r) => [r.on_demand, r.level, r.join_code]);
  assert.deepEqual(await rows(), [[true, 'L0', null], [false, 'L0', 'TRIAL1'], [false, 'L1', 'SECURE1'], [false, 'L3', 'LOCK1']]);
  const items = (await db.query<{ status: string }>(`SELECT status FROM ex_item`)).rows;
  assert.equal(items.length, 8);
  assert.ok(items.every((i) => i.status === 'approved'));
  // Again: nothing new. With object storage: only the L2 exam is added.
  const again: string[] = [];
  await runDemo(db, key, 'a@t.in', 'b@t.in', (x) => again.push(x));
  assert.match(again.join(' '), /already there/);
  assert.doesNotMatch(again.join(' '), /\(new\)/);
  assert.equal((await rows()).length, 4);
  await runDemo(db, key, 'a@t.in', 'b@t.in', () => {}, { camera: true });
  assert.deepEqual((await rows())[4], [false, 'L2', 'PROC1']);
  assert.equal((await db.query(`SELECT 1 FROM ex_item`)).rows.length, 8);
  const chain = await verifyAuditChain(db);
  assert.equal(chain.ok, true, 'audit chain still verifies');
  assert.ok(chain.count > 20, 'every step is in the audit log');
  await pg.close();
});

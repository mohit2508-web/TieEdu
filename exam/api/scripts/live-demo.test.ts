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
  const text = out.join('\n');
  assert.match(text, /exam code TRIAL1/);
  const s = (await db.query<{ on_demand: boolean; level: string; join_code: string | null; status: string }>(`SELECT on_demand, level, join_code, status FROM ex_sitting ORDER BY created_at`)).rows;
  assert.deepEqual(s.map((r) => [r.on_demand, r.level, r.join_code]), [[true, 'L0', null], [false, 'L0', 'TRIAL1']]);
  const items = (await db.query<{ status: string }>(`SELECT status FROM ex_item`)).rows;
  assert.equal(items.length, 8);
  assert.ok(items.every((i) => i.status === 'approved'));
  const again: string[] = [];
  await runDemo(db, key, 'a@t.in', 'b@t.in', (x) => again.push(x));
  assert.match(again.join('\n'), /already created[\s\S]*TRIAL1/);
  assert.equal((await db.query(`SELECT 1 FROM ex_sitting`)).rows.length, 2);
  const chain = await verifyAuditChain(db);
  assert.equal(chain.ok, true, 'audit chain still verifies');
  assert.ok(chain.count > 20, 'every step is in the audit log');
  await pg.close();
});

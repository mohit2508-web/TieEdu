/**
 * Admin "College access" tab (routes/placementAdmin.routes.ts): add a college,
 * give an existing account access, invite someone without an account, accept
 * the invite, change a role, turn access off, and keep non-admins out.
 *
 *   npx ts-node --transpile-only scripts/placement-admin.test.ts
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

const dbFile = path.join(os.tmpdir(), `pc-admin-${process.pid}.json`);
process.env.DB_FILE = dbFile;
process.env.JWT_SECRET = 'placement-admin-secret';
process.env.PLACEMENT_PORTAL_URL = 'https://tpo.tieedu.in';
fs.writeFileSync(
  dbFile,
  JSON.stringify({
    users: [
      { id: 'owner', email: 'owner@admin.test', name: 'Owner', role: 'admin', created_at: '2026-01-01T00:00:00Z' },
      { id: 'head', email: 'Head@College.test', name: 'Head', role: 'user', created_at: '2026-01-01T00:00:00Z' },
      { id: 'plain', email: 'plain@user.test', name: 'Plain', role: 'user', created_at: '2026-01-01T00:00:00Z' },
    ],
    staff: [{ id: 'staff-owner', user_id: 'owner', role: 'super_admin', status: 'active' }],
  })
);

/* eslint-disable import/first */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { PGlite } from '@electric-sql/pglite';

const pg = new PGlite();
const wrap = (r: any) => ({ rows: r.rows, rowCount: r.affectedRows ?? r.rows.length });
const run = async (t: string, p?: any[]) => wrap(await pg.query(t, p));
// eslint-disable-next-line @typescript-eslint/no-var-requires
const client = require('../src/db/client');
client.getPool = () => ({ query: run, connect: async () => ({ query: run, release: () => undefined }) });

import * as base from '../src/db/placementMigrate';
import { placementAdminRouter } from '../src/routes/placementAdmin.routes';
import { placementRouter } from '../src/routes/placement.routes';

let baseUrl = '';
const token = (sub: string, role = 'user') => jwt.sign({ sub, role }, process.env.JWT_SECRET!, { expiresIn: '1h' });
async function call(who: string | null, method: string, url: string, body?: any) {
  const h: Record<string, string> = { 'content-type': 'application/json' };
  if (who) h.authorization = `Bearer ${token(who, who === 'owner' ? 'admin' : 'user')}`;
  const r = await fetch(baseUrl + url, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  let json: any = null;
  try {
    json = await r.json();
  } catch {
    /* not json */
  }
  return { status: r.status, json };
}

let collegeId = '';

test('setup', async () => {
  for (const fn of [base.ensurePlacementCollegeTable, base.ensurePlacementAccessTable, base.ensurePlacementInviteTable, base.ensurePlacementAuditTable]) await fn();
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/admin/placement', placementAdminRouter);
  app.use('/api/placement', placementRouter);
  await new Promise<void>((resolve) => {
    const server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      resolve();
    });
    server.unref();
  });
});

test('non-admins cannot open the tab', async () => {
  assert.equal((await call(null, 'GET', '/api/admin/placement/colleges')).status, 401);
  assert.equal((await call('plain', 'GET', '/api/admin/placement/colleges')).status, 403);
  assert.equal((await call('head', 'POST', '/api/admin/placement/colleges', { name: 'Sneaky College' })).status, 403);
});

test('admin adds a college', async () => {
  const r = await call('owner', 'POST', '/api/admin/placement/colleges', { name: 'Test Engineering College', short_name: 'TEC' });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  collegeId = r.json.college.college_id;
  assert.equal(r.json.college.slug, 'test-engineering-college');
  const list = await call('owner', 'GET', '/api/admin/placement/colleges');
  assert.equal(list.json.colleges.length, 1);
});

test('existing account gets access at once, any email case', async () => {
  const r = await call('owner', 'POST', `/api/admin/placement/colleges/${collegeId}/access`, { email: 'head@college.test', role: 'tpo_head' });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const again = await call('owner', 'POST', `/api/admin/placement/colleges/${collegeId}/access`, { email: 'head@college.test', role: 'tpo_head' });
  assert.equal(again.status, 409);
  const bad = await call('owner', 'POST', `/api/admin/placement/colleges/${collegeId}/access`, { email: 'plain@user.test', role: 'super_admin' });
  assert.equal(bad.status, 400, 'super_admin must not be grantable from the tab');
});

test('no account: invite link, then accept creates the account and the grant', async () => {
  const miss = await call('owner', 'POST', `/api/admin/placement/colleges/${collegeId}/access`, { email: 'new.officer@college.test', role: 'tpo_officer' });
  assert.equal(miss.status, 404);
  assert.equal(miss.json.invite_required, true);

  const inv = await call('owner', 'POST', `/api/admin/placement/colleges/${collegeId}/invites`, { email: 'new.officer@college.test', role: 'tpo_officer' });
  assert.equal(inv.status, 201, JSON.stringify(inv.json));
  assert.match(inv.json.invite.invite_url, /^https:\/\/tpo\.tieedu\.in\/invite\//);
  const tok = inv.json.invite.token;

  const pending = await call('owner', 'GET', `/api/admin/placement/colleges/${collegeId}/invites`);
  assert.equal(pending.json.invites.filter((i: any) => i.usable).length, 1);

  const acc = await call(null, 'POST', `/api/placement/invites/${tok}/accept`, { name: 'New Officer', password: 'secret123' });
  assert.ok(acc.status < 300, JSON.stringify(acc.json));

  const grants = await call('owner', 'GET', `/api/admin/placement/colleges/${collegeId}/access`);
  const emails = grants.json.grants.map((g: any) => g.email).sort();
  assert.deepEqual(emails, ['head@college.test', 'new.officer@college.test']);

  const reuse = await call(null, 'POST', `/api/placement/invites/${tok}/accept`, { name: 'X Y', password: 'secret123' });
  assert.equal(reuse.status, 410, 'a used invite must not work twice');
});

test('cancel an unused invite', async () => {
  const inv = await call('owner', 'POST', `/api/admin/placement/colleges/${collegeId}/invites`, { email: 'hod@college.test', role: 'hod' });
  const del = await call('owner', 'DELETE', `/api/admin/placement/invites/${inv.json.invite.token}`);
  assert.equal(del.status, 200);
  const info = await call(null, 'POST', `/api/placement/invites/${inv.json.invite.token}/info`);
  assert.equal(info.status, 404);
});

test('change role, turn off, turn on again', async () => {
  const grants = await call('owner', 'GET', `/api/admin/placement/colleges/${collegeId}/access`);
  const g = grants.json.grants.find((x: any) => x.email === 'head@college.test');
  const role = await call('owner', 'PATCH', `/api/admin/placement/access/${g.access_id}`, { role: 'management' });
  assert.equal(role.json.grant.placement_role, 'management');
  const off = await call('owner', 'PATCH', `/api/admin/placement/access/${g.access_id}`, { status: 'disabled' });
  assert.equal(off.json.grant.status, 'disabled');
  const on = await call('owner', 'PATCH', `/api/admin/placement/access/${g.access_id}`, { status: 'active' });
  assert.equal(on.json.grant.status, 'active');
  const audit = await run(`SELECT field, new_value FROM placement_audit WHERE table_name = 'placement_access' AND record_id = $1 ORDER BY id`, [g.access_id]);
  assert.ok(audit.rows.length >= 3, 'every change is audited');
});

test('overview counts', async () => {
  const o = await call('owner', 'GET', '/api/admin/placement/overview');
  assert.deepEqual(o.json.overview, { colleges: 1, active_grants: 2, pending_invites: 0 });
});

test('cleanup', () => {
  try {
    fs.unlinkSync(dbFile);
  } catch {
    /* already gone */
  }
});

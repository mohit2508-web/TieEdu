/**
 * TiEEdu Exam E0: live checks. The real SQL runs on PGlite (in-process
 * PostgreSQL) and the real Express app is called over HTTP with cookies.
 * The clock is controlled so 2FA codes, expiry and escalation are exact.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';

import type { Db } from '../src/db/db';
import { migrate } from '../src/db/schema';
import { createApp } from '../src/http/app';
import { bootstrapSuperAdmin } from '../src/services/staff';
import { hasOrgAccess } from '../src/services/access';
import { sweep } from '../src/services/ops';
import { verifyAuditChain } from '../src/audit/ledger';
import { hotp, totpCounter } from '../src/lib/totp';
import { parseDataKey } from '../src/config';

function pgliteDb(pg: PGlite): Db {
  return {
    query: (t, p) => pg.query(t, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (t, p) => tr.query(t, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
}

let clock = new Date('2026-12-03T10:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const MIN = 60_000;
const DAY = 24 * 3600_000;

class Client {
  cookies = new Map<string, string>();
  constructor(private base: string) {}
  async call(method: string, path: string, body?: unknown, opts: { noHeader?: boolean } = {}) {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (!opts.noHeader) headers['x-exam-client'] = 'web';
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(`${this.base}/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const [k, ...v] = pair.split('=');
      const val = v.join('=');
      if (!val || /Expires=Thu, 01 Jan 1970/i.test(c)) this.cookies.delete(k);
      else this.cookies.set(k, val);
    }
    const json = (await res.json().catch(() => ({}))) as any;
    return { status: res.status, body: json };
  }
  get = (p: string) => this.call('GET', p);
  post = (p: string, b: unknown = {}) => this.call('POST', p, b);
  patch = (p: string, b: unknown = {}) => this.call('PATCH', p, b);
}

test('E0 end to end', async (t) => {
  const pg = new PGlite();
  const db = pgliteDb(pg);
  assert.deepEqual(await migrate(db), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  assert.deepEqual(await migrate(db), [], 'migrations are applied once');

  const dataKey = parseDataKey('c'.repeat(64));
  const app = createApp({ db, dataKey, superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test', now: () => clock });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => { server.close(); await pg.close(); });

  const secrets = new Map<string, string>();
  const PASSWORD = 'Steady-Harbour-Lamp-41';

  /** Accept invite → password → enrol 2FA. Returns a signed-in client. */
  async function onboard(email: string, inviteUrl: string) {
    const token = inviteUrl.split('/ops/invite/')[1];
    const c = new Client(base);
    assert.equal((await c.get(`/staff/invite/${token}`)).body.valid, true);
    assert.equal((await c.post(`/staff/invite/${token}`, { password: 'short' })).status, 400);
    assert.equal((await c.post(`/staff/invite/${token}`, { password: PASSWORD })).status, 200);
    assert.equal((await c.post(`/staff/invite/${token}`, { password: PASSWORD })).status, 400, 'invite works once');
    const login = await c.post('/staff/auth/login', { email, password: PASSWORD });
    assert.equal(login.body.stage, '2fa_enroll');
    assert.equal((await c.get('/staff/me')).status, 401, 'password alone is not a session');
    const enroll = await c.get('/staff/auth/enroll');
    secrets.set(email, enroll.body.secret);
    assert.match(enroll.body.otpauth, /^otpauth:\/\/totp\//);
    assert.equal((await c.post('/staff/auth/enroll', { code: '000000' })).status, 400);
    const ok = await c.post('/staff/auth/enroll', { code: hotp(enroll.body.secret, totpCounter(clock.getTime())) });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.recoveryCodes.length, 8);
    return { c, recovery: ok.body.recoveryCodes as string[] };
  }

  async function signIn(email: string) {
    advance(31_000); // a fresh 30 s step, so the code is never a replay
    const c = new Client(base);
    assert.equal((await c.post('/staff/auth/login', { email, password: PASSWORD })).body.stage, '2fa_verify');
    const v = await c.post('/staff/auth/verify', { code: hotp(secrets.get(email)!, totpCounter(clock.getTime())) });
    assert.equal(v.status, 200, JSON.stringify(v.body));
    return c;
  }

  // ---- bootstrap and the first super admin ------------------------------------
  const boot = await bootstrapSuperAdmin(db, { email: 'owner@tieedu.in', name: 'Owner' }, clock);
  await assert.rejects(bootstrapSuperAdmin(db, { email: 'two@tieedu.in', name: 'Two' }, clock), /already exists/);
  const { c: A, recovery: aRecovery } = await onboard('owner@tieedu.in', `http://exam.test/ops/invite/${boot.inviteToken}`);

  const me = await A.get('/staff/me');
  assert.equal(me.status, 200);
  assert.ok(me.body.permissions.includes('*'));

  await t.test('CSRF header is required for changes', async () => {
    const r = await A.call('POST', '/ops/orgs', { name: 'X', type: 'company' }, { noHeader: true });
    assert.equal(r.status, 403);
  });

  // ---- staff and roles --------------------------------------------------------
  const sum0 = await A.get('/ops/summary');
  assert.equal(sum0.body.warnings.length, 1, 'warns while only one super admin exists');

  const mk = async (by: Client, email: string, roles: string[]) => by.post('/ops/staff', { email, name: email.split('@')[0], roles });
  const bRes = await mk(A, 'ops@tieedu.in', ['ops_manager']);
  assert.equal(bRes.body.roles.ops_manager, 'active', 'single super admin: bootstrap pair');
  const cRes = await mk(A, 'kyc@tieedu.in', ['onboarding']);
  const dRes = await mk(A, 'proctor@tieedu.in', ['proctor']);
  const { c: B } = await onboard('ops@tieedu.in', bRes.body.inviteUrl);
  const { c: C } = await onboard('kyc@tieedu.in', cRes.body.inviteUrl);
  const { c: D } = await onboard('proctor@tieedu.in', dRes.body.inviteUrl);

  await t.test('ops manager cannot create super admins; proctor cannot create staff', async () => {
    assert.equal((await mk(B, 'x@tieedu.in', ['super_admin'])).status, 403);
    assert.equal((await mk(D, 'y@tieedu.in', ['proctor'])).status, 403);
    assert.equal((await mk(B, 'kyc@tieedu.in', ['proctor'])).status, 409, 'duplicate email');
  });

  const eRes = await mk(A, 'owner2@tieedu.in', ['super_admin']);
  assert.equal(eRes.body.roles.super_admin, 'active');
  const { c: E } = await onboard('owner2@tieedu.in', eRes.body.inviteUrl);
  assert.equal((await mk(A, 'owner3@tieedu.in', ['super_admin'])).status, 409, 'at most two super admins');
  assert.equal((await A.get('/ops/summary')).body.warnings.length, 0);

  await t.test('with two super admins, an approval-gated role needs the OTHER one', async () => {
    const staffList = (await A.get('/ops/staff')).body.staff as any[];
    const d = staffList.find((s) => s.email === 'proctor@tieedu.in');
    const g = await A.post(`/ops/staff/${d.staffId}/roles`, { role: 'auditor' });
    assert.equal(g.body.status, 'pending');
    assert.equal((await A.post(`/ops/staff/${d.staffId}/roles/auditor/approve`)).status, 403, 'maker cannot approve');
    assert.equal((await B.post(`/ops/staff/${d.staffId}/roles/auditor/approve`)).status, 403, 'ops manager cannot approve');
    const tasks = (await E.get('/ops/tasks')).body.tasks as any[];
    assert.ok(tasks.some((x) => x.kind === 'approve_role'));
    assert.equal((await E.post(`/ops/staff/${d.staffId}/roles/auditor/approve`)).body.status, 'active');
    assert.ok(!((await E.get('/ops/tasks')).body.tasks as any[]).some((x) => x.kind === 'approve_role'), 'task closed by the decision');
    assert.equal((await A.post(`/ops/staff/${d.staffId}/roles/auditor/revoke`)).body.status, 'revoked');
    assert.equal((await D.get('/staff/me')).status, 401, 'role change signs the person out');
  });

  // ---- organisations ----------------------------------------------------------
  const created = await C.post('/ops/orgs', { name: 'Acme Software Pvt Ltd', type: 'company', domain: 'https://www.acme.in/' });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  const orgId = created.body.org_id;
  assert.equal(created.body.domain, 'acme.in');
  assert.equal((await C.post('/ops/orgs', { name: 'Acme Software Pvt Ltd', type: 'company' })).status, 409, 'slug taken');
  assert.equal((await C.post('/ops/orgs', { name: 'Fake TiEEdu', type: 'tieedu' })).status, 400);

  await t.test('org verification: KYC first, then a different person decides', async () => {
    const early = await C.post(`/ops/orgs/${orgId}/submit`);
    assert.equal(early.status, 400);
    assert.match(early.body.error, /GSTIN or CIN/);
    await C.patch(`/ops/orgs/${orgId}`, { kyc: { owner_name: 'Asha', owner_email: 'asha@gmail.com', gstin: '09aaaca1234a1z5' } });
    assert.match((await C.post(`/ops/orgs/${orgId}/submit`)).body.error, /acme\.in|work email/);
    await C.patch(`/ops/orgs/${orgId}`, { kyc: { owner_name: 'Asha', owner_email: 'asha@acme.in', gstin: '09aaaca1234a1z5' } });
    const sub = await C.post(`/ops/orgs/${orgId}/submit`, { note: 'GST portal checked' });
    assert.equal(sub.body.status, 'pending_verification');
    assert.equal((await C.patch(`/ops/orgs/${orgId}`, { name: 'Changed' })).status, 409, 'locked while pending');
    assert.equal((await C.post(`/ops/orgs/${orgId}/verify`)).status, 403, 'maker cannot verify');
    assert.equal((await B.post(`/ops/orgs/${orgId}/reject`, { reason: '' })).status, 400, 'rejection needs a reason');
    const v = await B.post(`/ops/orgs/${orgId}/verify`);
    assert.equal(v.body.status, 'verified');
    assert.equal((await C.patch(`/ops/orgs/${orgId}`, { name: 'Changed' })).status, 409, 'verified KYC is frozen');
    const detail = await B.get(`/ops/orgs/${orgId}`);
    assert.deepEqual((detail.body.history as any[]).map((h) => h.action).slice(0, 3), ['org.verified', 'org.submitted', 'org.updated']);
  });

  await t.test('org members must use the company domain', async () => {
    assert.equal((await C.post(`/ops/orgs/${orgId}/members`, { email: 'hr@gmail.com', role: 'recruiter' })).status, 400);
    const m = await C.post(`/ops/orgs/${orgId}/members`, { email: 'hr@acme.in', name: 'HR', role: 'recruiter' });
    assert.ok(m.body.memberId);
    assert.equal((await C.post(`/ops/orgs/${orgId}/members`, { email: 'hr@acme.in', role: 'recruiter' })).status, 409);
  });

  await t.test('only the Ops Manager or a super admin suspends; TiEEdu org cannot be suspended', async () => {
    assert.equal((await C.post(`/ops/orgs/${orgId}/suspend`, { reason: 'Job-scam report' })).status, 403);
    assert.equal((await A.post('/ops/orgs/org-tieedu/suspend', { reason: 'testing it' })).status, 403);
  });

  // ---- access register --------------------------------------------------------
  const cId = ((await A.get('/ops/staff')).body.staff as any[]).find((s) => s.email === 'kyc@tieedu.in').staffId;

  await t.test('access grant: second person approves, then it expires on its own', async () => {
    assert.equal((await C.post('/ops/access', { orgId, scope: 'question_bank', reason: 'short' })).status, 400);
    const req = await C.post('/ops/access', { orgId, scope: 'question_bank', reason: 'Review Acme OA questions before publish', days: 7 });
    const grantId = req.body.grantId;
    assert.equal(await hasOrgAccess(db, cId, orgId, 'question_bank', clock), false, 'pending is not access');
    assert.equal((await C.post(`/ops/access/${grantId}/approve`)).status, 403);
    assert.equal((await B.post(`/ops/access/${grantId}/approve`)).body.status, 'active');
    const own = await C.get('/ops/access');
    assert.equal(own.status, 200, 'a requester without ex.access.view still sees their own requests');
    assert.deepEqual((own.body.grants as any[]).map((g) => g.grant_id), [grantId]);
    assert.equal((await D.get('/ops/access')).status, 401, 'D was signed out earlier');
    assert.equal(await hasOrgAccess(db, cId, orgId, 'question_bank', clock), true);
    const bId = ((await A.get('/ops/staff')).body.staff as any[]).find((s) => s.email === 'ops@tieedu.in').staffId;
    assert.equal(await hasOrgAccess(db, bId, orgId, 'question_bank', clock), false, 'even the ops manager needs a grant for questions');
    assert.equal(await hasOrgAccess(db, bId, orgId, 'org_read', clock), true);
    advance(8 * DAY);
    assert.deepEqual(await sweep(db, clock), { expiredGrants: 1, escalated: 0 });
    assert.equal(await hasOrgAccess(db, cId, orgId, 'question_bank', clock), false);
  });

  // Sessions idled out during the 8-day jump.
  assert.equal((await A.get('/staff/me')).status, 401, 'idle session ends');

  await t.test('late tasks escalate to the Ops Manager, then the super admin', async () => {
    const C2 = await signIn('kyc@tieedu.in');
    const o2 = await C2.post('/ops/orgs', { name: 'GLA University', type: 'college', domain: 'gla.ac.in', kyc: { owner_name: 'TPO', owner_email: 'tpo@gla.ac.in', aishe_code: 'U-0123' } });
    await C2.post(`/ops/orgs/${o2.body.org_id}/submit`);
    advance(25 * 3600_000);
    assert.equal((await sweep(db, clock)).escalated, 1);
    advance(24 * 3600_000);
    assert.equal((await sweep(db, clock)).escalated, 1);
    assert.equal((await sweep(db, clock)).escalated, 0, 'never twice');
    const A2 = await signIn('owner@tieedu.in');
    const mine = (await A2.get('/ops/tasks?mine=1')).body.tasks as any[];
    const task = mine.find((x) => x.ref_id === o2.body.org_id);
    assert.equal(task.owner_role, 'super_admin');
    assert.equal(task.overdue, true);
  });

  // ---- sign-in protection ------------------------------------------------------
  await t.test('2FA codes cannot be replayed; a recovery code works once', async () => {
    advance(31_000);
    const x = new Client(base);
    await x.post('/staff/auth/login', { email: 'owner@tieedu.in', password: PASSWORD });
    const code = hotp(secrets.get('owner@tieedu.in')!, totpCounter(clock.getTime()));
    assert.equal((await x.post('/staff/auth/verify', { code })).status, 200);
    const y = new Client(base);
    await y.post('/staff/auth/login', { email: 'owner@tieedu.in', password: PASSWORD });
    assert.equal((await y.post('/staff/auth/verify', { code })).status, 401, 'same code again');
    assert.equal((await y.post('/staff/auth/verify', { recoveryCode: aRecovery[0].toLowerCase() })).status, 200);
    const z = new Client(base);
    await z.post('/staff/auth/login', { email: 'owner@tieedu.in', password: PASSWORD });
    assert.equal((await z.post('/staff/auth/verify', { recoveryCode: aRecovery[0] })).status, 401, 'recovery code used up');
  });

  await t.test('five wrong passwords lock the account for 15 minutes', async () => {
    const x = new Client(base);
    for (let i = 0; i < 5; i++) assert.equal((await x.post('/staff/auth/login', { email: 'proctor@tieedu.in', password: 'Wrong-Password-000' })).status, 401);
    assert.equal((await x.post('/staff/auth/login', { email: 'proctor@tieedu.in', password: PASSWORD })).status, 429);
    advance(16 * MIN);
    assert.equal((await x.post('/staff/auth/login', { email: 'proctor@tieedu.in', password: PASSWORD })).status, 200);
  });

  await t.test('disabling ends sessions; the last super admin is protected', async () => {
    const D2 = await signIn('proctor@tieedu.in');
    assert.equal((await D2.get('/staff/me')).status, 200);
    const A3 = await signIn('owner@tieedu.in');
    const staffList = (await A3.get('/ops/staff')).body.staff as any[];
    const d = staffList.find((s) => s.email === 'proctor@tieedu.in');
    assert.equal((await A3.post(`/ops/staff/${d.staffId}/disable`)).body.status, 'disabled');
    assert.equal((await D2.get('/staff/me')).status, 401);
    const me3 = (await A3.get('/staff/me')).body.staff;
    assert.equal((await A3.post(`/ops/staff/${me3.staffId}/disable`)).status, 400, 'not yourself');
    assert.equal((await A3.post(`/ops/staff/${me3.staffId}/reset-2fa`)).status, 400, 'ask the other super admin');
    const e = staffList.find((s) => s.email === 'owner2@tieedu.in');
    assert.equal((await A3.post(`/ops/staff/${e.staffId}/reset-2fa`)).body.ok, true);
    advance(31_000);
    const again = new Client(base);
    assert.equal((await again.post('/staff/auth/login', { email: 'owner2@tieedu.in', password: PASSWORD })).body.stage, '2fa_enroll');
  });

  await t.test('super admin sign-in is blocked off the allowed network', async () => {
    const locked = createApp({ db, dataKey, superAdminIps: ['10.9.9.9'], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test', now: () => clock });
    const s2 = locked.listen(0, '127.0.0.1');
    await new Promise((r) => s2.once('listening', r));
    try {
      advance(31_000);
      const x = new Client(`http://127.0.0.1:${(s2.address() as AddressInfo).port}`);
      const r = await x.post('/staff/auth/login', { email: 'owner@tieedu.in', password: PASSWORD });
      assert.equal(r.status, 403);
      assert.equal((await x.post('/staff/auth/login', { email: 'ops@tieedu.in', password: PASSWORD })).status, 200, 'other roles are not IP-bound');
    } finally {
      s2.close();
    }
  });

  // ---- candidates -------------------------------------------------------------
  await t.test('candidate sign-up gives an Exam ID; staff and candidate realms are separate', async () => {
    const k = new Client(base);
    const s = await k.post('/candidate/auth/signup', { name: 'Riya Singh', email: 'Riya@Example.com', password: 'my-exam-pass-7', phone: '+91 98765 43210' });
    assert.equal(s.status, 200, JSON.stringify(s.body));
    assert.match(s.body.examId, /^TXM-/);
    assert.equal((await k.get('/candidate/me')).body.candidate.email, 'riya@example.com');
    assert.equal((await k.get('/staff/me')).status, 401, 'a candidate cookie is not a staff session');
    assert.equal((await new Client(base).post('/candidate/auth/signup', { name: 'R', email: 'riya@example.com', password: 'my-exam-pass-7' })).status, 400);
    assert.equal((await new Client(base).post('/candidate/auth/signup', { name: 'Riya', email: 'riya@example.com', password: 'my-exam-pass-7' })).status, 409);
    await k.post('/candidate/auth/logout');
    assert.equal((await k.get('/candidate/me')).status, 401);
    assert.equal((await k.post('/candidate/auth/login', { email: 'riya@example.com', password: 'my-exam-pass-7' })).status, 200);
  });

  // ---- audit chain --------------------------------------------------------------
  await t.test('audit log: complete, append-only, and tampering is detected', async () => {
    const report = await verifyAuditChain(db);
    assert.equal(report.ok, true, JSON.stringify(report));
    assert.ok(report.count > 30, `entries: ${report.count}`);
    await assert.rejects(db.query(`UPDATE ex_audit SET action = 'x' WHERE seq = 1`), /append-only/);
    await assert.rejects(db.query(`DELETE FROM ex_audit WHERE seq = 1`), /append-only/);
    // Someone with table-owner rights switches the trigger off and edits history:
    await db.exec(`ALTER TABLE ex_audit DISABLE TRIGGER ex_audit_no_update`);
    await db.query(`UPDATE ex_audit SET detail = '{"email":"someone@else.in"}' WHERE seq = 3`);
    const broken = await verifyAuditChain(db);
    assert.equal(broken.ok, false);
    assert.equal(broken.brokenAt, 3);
  });

  await t.test('health and unknown routes', async () => {
    assert.equal((await new Client(base).get('/health')).body.ok, true);
    assert.equal((await new Client(base).get('/nope')).status, 404);
  });
});

/**
 * TiEEdu Exam E3a: organisation sign-in, workspace, public pages, candidate
 * profile. Staff set-up through the services; org people and the public over HTTP.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';

import type { Db } from '../src/db/db';
import { migrate } from '../src/db/schema';
import { createApp } from '../src/http/app';
import { permissionsFor } from '../src/auth/permissions';
import type { StaffCtx } from '../src/services/context';
import * as orgs from '../src/services/orgs';
import * as orgWs from '../src/services/orgWorkspace';
import { AGREEMENT_HASH, AGREEMENT_VERSION } from '../src/content/agreement';
import { verifyAuditChain } from '../src/audit/ledger';
import { hotp, totpCounter } from '../src/lib/totp';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-12T09:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const KEY = parseDataKey('a1'.repeat(32));
const PASSWORD = 'Steady-Harbour-Lamp-41';

class Client {
  cookies = new Map<string, string>();
  constructor(private base: string) {}
  async call(method: string, path: string, body?: unknown) {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-exam-client': 'web' };
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(`${this.base}/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) { const [k, ...v] = c.split(';')[0].split('='); this.cookies.set(k, v.join('=')); }
    return { status: res.status, body: (await res.json().catch(() => ({}))) as any };
  }
  get = (p: string) => this.call('GET', p);
  post = (p: string, b: unknown = {}) => this.call('POST', p, b);
  put = (p: string, b: unknown = {}) => this.call('PUT', p, b);
  del = (p: string) => this.call('DELETE', p);
}

test('E3a organisation workspace and public pages', async (t) => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  assert.deepEqual(await migrate(db), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  const app = createApp({ db, dataKey: KEY, superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test', now: () => clock });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => { server.close(); await pg.close(); });

  const ctx = (id: string): StaffCtx => ({ staffId: id, email: `${id}@tieedu.in`, roles: ['super_admin'], perms: permissionsFor(['super_admin']), ip: null, now: clock });
  const acme = await orgs.createOrg(db, ctx('s-a'), { name: 'Acme Software', type: 'company', domain: 'acme.in', kyc: { owner_name: 'Asha', owner_email: 'asha@acme.in', cin: 'U72200UP2015PTC012345' } });
  await orgs.submitOrg(db, ctx('s-a'), acme.org_id, {});
  const { memberId: ownerId } = await orgs.addMember(db, ctx('s-a'), acme.org_id, { email: 'asha@acme.in', name: 'Asha Verma', role: 'org_owner' });

  async function join(inviteUrl: string, email: string) {
    const c = new Client(base);
    const token = inviteUrl.split('/org/invite/')[1];
    assert.equal((await c.get(`/org/invite/${token}`)).body.valid, true);
    assert.equal((await c.post(`/org/invite/${token}`, { password: 'short' })).status, 400);
    assert.equal((await c.post(`/org/invite/${token}`, { password: PASSWORD })).status, 200);
    advance(31_000);
    assert.equal((await c.post('/org/auth/login', { email, password: PASSWORD })).body.stage, '2fa_enroll');
    assert.equal((await c.get('/org/home')).status, 401, 'password alone is not a session');
    const { secret } = (await c.get('/org/auth/enroll')).body;
    assert.equal((await c.post('/org/auth/enroll', { code: hotp(secret, totpCounter(clock.getTime())) })).status, 200);
    return { c, secret };
  }

  const inv = await db.tx((q) => orgWs.staffInviteMember(q, 's-a', acme.org_id, ownerId!, 'http://exam.test', clock, null));
  const { c: owner, secret: ownerSecret } = await join(inv.inviteUrl, 'asha@acme.in');

  await t.test('workspace home shows what is left to do', async () => {
    const h = await owner.get('/org/home');
    assert.equal(h.status, 200);
    assert.equal(h.body.org.status, 'pending_verification');
    assert.equal(h.body.me.role, 'org_owner');
    assert.equal(h.body.nextSteps.length, 3);
  });

  await t.test('realms are separate: an org login is not a staff or candidate login', async () => {
    assert.equal((await owner.get('/staff/me')).status, 401);
    assert.equal((await owner.get('/candidate/me')).status, 401);
    assert.equal((await owner.get('/ops/orgs')).status, 401);
  });

  await t.test('page: no fee or guarantee wording; publish needs verification + agreement', async () => {
    assert.equal((await owner.put('/org/page', { tagline: 'Build with us', about: 'Pay the registration fee of 500 to apply.' })).status, 400);
    assert.equal((await owner.put('/org/page', { tagline: 'x', about: 'y', website: 'http://acme.in' })).status, 400, 'https only');
    const about = 'Acme builds payment software used by 2,000 shops across North India. Freshers join a 6-month programme before moving to product teams.';
    assert.equal((await owner.put('/org/page', { tagline: 'Payments software for small shops', about, website: 'https://acme.in', industry: 'Fintech', headquarters: 'Noida', locations: 'Noida, Pune', tech: ['Java', 'React'], roles: [{ title: 'Graduate engineer', location: 'Noida' }], faqs: [{ q: 'Is there a fee?', a: 'No. Applying is free.' }] })).status, 200);
    assert.equal((await owner.post('/org/page/publish')).status, 409, 'not verified yet');
    await orgs.decideOrg(db, ctx('s-b'), acme.org_id, true, {});
    assert.equal((await owner.post('/org/page/publish')).status, 409, 'agreement not accepted');
    const ag = await owner.get('/org/agreement');
    assert.equal(ag.body.version, AGREEMENT_VERSION);
    assert.equal((await owner.post('/org/agreement', { version: AGREEMENT_VERSION, hash: 'stale' })).status, 409, 'stale screen cannot accept');
    assert.equal((await owner.post('/org/agreement', { version: AGREEMENT_VERSION, hash: AGREEMENT_HASH })).status, 200);
    assert.equal((await owner.post('/org/page/publish')).body.status, 'published');
  });

  await t.test('the public directory and page need no sign-in', async () => {
    const anon = new Client(base);
    const dir = await anon.get('/public/orgs?type=company');
    assert.deepEqual(dir.body.orgs.map((o: any) => o.slug), ['acme-software']);
    const page = await anon.get('/public/orgs/acme-software');
    assert.equal(page.body.name, 'Acme Software');
    assert.equal(page.body.roles[0].title, 'Graduate engineer');
    assert.equal(page.body.password_hash, undefined);
    assert.equal((await anon.get('/public/orgs/tieedu')).status, 404, 'TiEEdu itself is not listed');
    assert.equal((await anon.get('/public/orgs?q=fintech')).body.orgs.length, 1);
  });

  let recruiter: Client;
  let recruiterId = '';
  await t.test('owner invites people: company domain only, one org per email, owner cap', async () => {
    assert.equal((await owner.post('/org/members', { email: 'ravi@gmail.com', role: 'recruiter' })).status, 400);
    const r = await owner.post('/org/members', { email: 'ravi@acme.in', name: 'Ravi', role: 'recruiter' });
    assert.equal(r.status, 200);
    recruiterId = r.body.memberId;
    assert.equal((await owner.post('/org/members', { email: 'ravi@acme.in', role: 'recruiter' })).status, 409);
    const other = await orgs.createOrg(db, ctx('s-a'), { name: 'Code Club', type: 'contest_host' });
    assert.ok(other.org_id);
    await assert.rejects(orgs.addMember(db, ctx('s-a'), other.org_id, { email: 'ravi@acme.in', role: 'recruiter' }), /another organisation/);
    ({ c: recruiter } = await join(r.body.inviteUrl, 'ravi@acme.in'));
  });

  await t.test('a recruiter edits the page but cannot manage people or accept terms', async () => {
    assert.equal((await recruiter.post('/org/members', { email: 'x@acme.in', role: 'org_viewer' })).status, 403);
    assert.equal((await recruiter.post('/org/agreement', { version: AGREEMENT_VERSION, hash: AGREEMENT_HASH })).status, 403);
    const p = (await recruiter.get('/org/page')).body.page;
    assert.equal((await recruiter.put('/org/page', { ...p, tagline: 'Payments software for every small shop' })).status, 200);
  });

  await t.test('removing a member ends their session at once', async () => {
    assert.equal((await owner.del(`/org/members/${recruiterId}`)).status, 200);
    assert.equal((await recruiter.get('/org/home')).status, 401);
    assert.equal((await owner.del(`/org/members/${ownerId}`)).status, 400, 'not yourself');
  });

  await t.test('the exam team can hide a page; the org cannot republish it', async () => {
    await db.tx((q) => orgWs.staffHidePage(q, 's-b', acme.org_id, true, 'Reported as misleading; checking', clock, null));
    assert.equal((await new Client(base).get('/public/orgs/acme-software')).status, 404);
    assert.equal((await owner.post('/org/page/publish')).status, 403);
    assert.match((await owner.get('/org/home')).body.page.hiddenReason, /misleading/);
    await db.tx((q) => orgWs.staffHidePage(q, 's-b', acme.org_id, false, '', clock, null));
    assert.equal((await owner.post('/org/page/publish')).body.status, 'published');
  });

  await t.test('a suspended organisation cannot sign in', async () => {
    await orgs.suspendOrg(db, { ...ctx('s-b'), roles: ['ops_manager'], perms: permissionsFor(['ops_manager']) }, acme.org_id, { reason: 'Fee charged to candidates' });
    assert.equal((await owner.get('/org/home')).status, 401, 'live session ends');
    advance(31_000);
    const c = new Client(base);
    assert.equal((await c.post('/org/auth/login', { email: 'asha@acme.in', password: PASSWORD })).status, 403);
    assert.equal((await new Client(base).get('/public/orgs/acme-software')).status, 404);
    void ownerSecret;
  });

  await t.test('candidate profile: checked values, saved, audited', async () => {
    const c = new Client(base);
    await c.post('/candidate/auth/signup', { name: 'Riya Singh', email: 'riya@x.in', password: 'exam-pass-123' });
    assert.equal((await c.put('/candidate/profile', { college: 'GLA University', cgpa: 11 })).status, 400);
    assert.equal((await c.put('/candidate/profile', { college: 'GLA University', batch_year: 1990 })).status, 400);
    assert.equal((await c.put('/candidate/profile', { college: 'GLA University', degree: 'B.Tech', branch: 'CSE', batch_year: 2027, cgpa: '7.8', backlogs: 0, city: 'Mathura' })).status, 200);
    const p = await c.get('/candidate/profile');
    assert.equal(p.body.profile.cgpa, 7.8);
    assert.equal(p.body.profile.verified, false);
  });

  await t.test('audit chain intact', async () => {
    assert.equal((await verifyAuditChain(db)).ok, true);
    const acts = (await db.query<{ action: string }>('SELECT DISTINCT action FROM ex_audit')).rows.map((r) => r.action);
    for (const a of ['org.member_login_invited', 'org_member.invite_accepted', 'org_member.2fa_enrolled', 'org.agreement_accepted', 'org.page_published', 'org.page_hidden', 'org.member_invited', 'org.member_removed', 'candidate.profile_saved']) assert.ok(acts.includes(a), a);
  });
});

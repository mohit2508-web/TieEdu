/**
 * TiEEdu Exam E8a: a college runs its own internal exam from its own question
 * bank (plan §13 E8). The college's people use the shared console, but they see
 * ONLY their own organisation: never TiEEdu's library or another organisation.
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
import * as content from '../src/services/content';
import * as assessments from '../src/services/assessments';
import * as sittings from '../src/services/sittings';
import { AGREEMENT_HASH, AGREEMENT_VERSION } from '../src/content/agreement';
import { verifyAuditChain } from '../src/audit/ledger';
import { hotp, totpCounter } from '../src/lib/totp';
import { decryptFromBrowserFormat } from '../src/lib/crypto';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-14T09:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const MIN = 60_000;
const KEY = parseDataKey('c3'.repeat(32));
const PASSWORD = 'Steady-Harbour-Lamp-41';

class Client {
  cookies = new Map<string, string>();
  constructor(private base: string) {}
  async call(method: string, path: string, body?: unknown) {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-exam-client': 'web' };
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(`${this.base}/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) { const [k, ...v] = c.split(';')[0].split('='); this.cookies.set(k, v.join('=')); }
    const text = await res.text();
    let parsed: any = {};
    try { parsed = JSON.parse(text); } catch { parsed = { text }; }
    return { status: res.status, body: parsed };
  }
  get = (p: string) => this.call('GET', p);
  post = (p: string, b: unknown = {}) => this.call('POST', p, b);
  patch = (p: string, b: unknown = {}) => this.call('PATCH', p, b);
  del = (p: string) => this.call('DELETE', p);
}

const mcq = (stem: string) => ({ kind: 'mcq_single', topic: 'dbms', difficulty: 'easy', content: { stem, options: ['first', 'second', 'third', 'fourth'], answer: ['B'], explanation: 'The second option is the right one, as worked out in class.' } });

test('E8a: a college runs its own internal exam, and sees nothing else', async (t) => {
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

  // ---- TiEEdu's own content, and another organisation's ----
  const ctx = (id: string, roles: any[] = ['super_admin']): StaffCtx => ({ staffId: id, email: `${id}@tieedu.in`, roles, perms: permissionsFor(roles), ip: null, now: clock });
  await db.query(`INSERT INTO ex_staff (staff_id, email, name, status) VALUES ('s-a','s-a@tieedu.in','Staff A','active'), ('s-b','s-b@tieedu.in','Staff B','active')`);
  const lib = await content.createBank(db, ctx('s-a'), { name: 'Aptitude library', codePrefix: 'APT', topics: [{ label: 'DBMS' }], isLibrary: true });
  const libItem = await content.createItem(db, ctx('s-a'), lib.bankId, mcq('TiEEdu library secret question: which normal form removes partial dependency?'), KEY);
  const tieAssess = await assessments.createAssessment(db, ctx('s-a'), { title: 'TiEEdu internal mock' });

  const acme = await orgs.createOrg(db, ctx('s-a'), { name: 'Acme Software', type: 'company', domain: 'acme.in', kyc: { owner_name: 'Asha', owner_email: 'asha@acme.in', cin: 'U72200UP2015PTC012345' } });
  await orgs.submitOrg(db, ctx('s-a'), acme.org_id, {});
  await orgs.decideOrg(db, ctx('s-b'), acme.org_id, true, {});

  const gla = await orgs.createOrg(db, ctx('s-a'), { name: 'GLA University', type: 'college', domain: 'gla.ac.in', kyc: { owner_name: 'TPO', owner_email: 'tpo@gla.ac.in', aishe_code: 'U-0123' } });

  // Acme's own bank and exam (made by Acme's owner through the same console).
  const people: Record<string, Client> = {};
  async function member(orgId: string, email: string, name: string, role: string) {
    const { memberId } = await orgs.addMember(db, ctx('s-a'), orgId, { email, name, role });
    const inv = await db.tx((q) => orgWs.staffInviteMember(q, 's-a', orgId, memberId!, 'http://exam.test', clock, null));
    const c = new Client(base);
    assert.equal((await c.post(`/org/invite/${inv.inviteUrl.split('/org/invite/')[1]}`, { password: PASSWORD })).status, 200);
    await c.post('/org/auth/login', { email, password: PASSWORD });
    const { secret } = (await c.get('/org/auth/enroll')).body;
    assert.equal((await c.post('/org/auth/enroll', { code: hotp(secret, totpCounter(clock.getTime())) })).status, 200);
    people[email] = c;
    return { c, memberId: memberId! };
  }
  const asha = (await member(acme.org_id, 'asha@acme.in', 'Asha', 'org_owner')).c;
  const acmeBank = (await asha.post('/ops/banks', { name: 'Acme OA', codePrefix: 'ACM', topics: [{ label: 'DBMS' }] })).body.bankId;
  const acmeItem = (await asha.post(`/ops/banks/${acmeBank}/items`, mcq('Acme private question: which isolation level stops dirty reads?'))).body.itemId;
  assert.ok(acmeBank && acmeItem);

  const owner = (await member(gla.org_id, 'tpo@gla.ac.in', 'Training Head', 'org_owner')).c;
  const author = (await member(gla.org_id, 'author@gla.ac.in', 'Prof Author', 'author')).c;
  const reviewer = (await member(gla.org_id, 'review@gla.ac.in', 'Prof Reviewer', 'reviewer')).c;
  const viewer = (await member(gla.org_id, 'view@gla.ac.in', 'Dean Viewer', 'org_viewer')).c;

  let bankId = '';
  const items: string[] = [];
  let assessmentId = '';
  let sittingId = '';

  await t.test('the console knows it is an organisation sign-in', async () => {
    assert.equal((await owner.get('/staff/me')).status, 401, 'the staff realm stays separate');
    const me = await owner.get('/console/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.org.name, 'GLA University');
    assert.equal(me.body.org.role, 'org_owner');
    assert.ok(me.body.permissions.includes('ex.assessment.publish'));
    assert.ok(!me.body.permissions.includes('ex.org.manage'));
    assert.deepEqual(me.body.assignableRoles, []);
    assert.ok(!(await viewer.get('/console/me')).body.permissions.includes('ex.item.view'));
  });

  await t.test('TiEEdu-only screens refuse an organisation sign-in', async () => {
    for (const p of ['/ops/staff', '/ops/orgs', '/ops/access', '/ops/audit', '/ops/tasks', '/ops/summary', '/ops/catalogue', '/ops/contests', '/ops/centres', '/ops/integrity', '/ops/marking']) {
      assert.equal((await owner.get(p)).status, 401, p);
    }
    assert.equal((await owner.post('/ops/orgs', { name: 'Sneaky', type: 'company' })).status, 401);
    assert.equal((await owner.post('/ops/access', { orgId: acme.org_id, scope: 'question_bank', reason: 'peek', days: 1 })).status, 401);
    assert.equal((await new Client(base).get('/ops/banks')).status, 401, 'no sign-in at all');
  });

  await t.test('an organisation sees only its own banks and questions', async () => {
    assert.deepEqual((await owner.get('/ops/banks')).body.banks, [], 'not the TiEEdu library, not Acme');
    assert.equal((await owner.get(`/ops/banks/${lib.bankId}/items`)).status, 403);
    assert.equal((await owner.get(`/ops/items/${libItem.itemId}`)).status, 403, 'library questions are never shown raw');
    assert.equal((await owner.get(`/ops/banks/${acmeBank}/items`)).status, 403);
    assert.equal((await owner.get(`/ops/items/${acmeItem}`)).status, 403);
    assert.equal((await owner.patch(`/ops/items/${acmeItem}`, mcq('Overwritten by another organisation, which must fail.'))).status, 403);
    assert.equal((await owner.post(`/ops/banks/${acmeBank}/items`, mcq('Planted into another organisation, which must fail.'))).status, 403);
    assert.equal((await owner.get(`/ops/assessments/${tieAssess.assessmentId}`)).status, 403);
    assert.deepEqual((await owner.get('/ops/assessments')).body.assessments, []);
    // And Acme does not see GLA, nor the library.
    assert.deepEqual((await asha.get('/ops/banks')).body.banks.map((b: any) => b.name), ['Acme OA']);
  });

  await t.test('a bank is always created in the own organisation; no library banks', async () => {
    assert.equal((await viewer.post('/ops/banks', { name: 'Viewer bank', codePrefix: 'VWR', topics: [{ label: 'DBMS' }] })).status, 403);
    assert.equal((await author.post('/ops/banks', { name: 'Fake library', codePrefix: 'LIBX', topics: [{ label: 'DBMS' }], isLibrary: true })).status, 400);
    const b = await author.post('/ops/banks', { orgId: acme.org_id, name: 'CSE internal tests', codePrefix: 'GLA', topics: [{ label: 'DBMS' }] });
    assert.equal(b.status, 200);
    bankId = b.body.bankId;
    const row = (await db.query<{ org_id: string; created_by: string }>('SELECT org_id, created_by FROM ex_bank WHERE bank_id = $1', [bankId])).rows[0];
    assert.equal(row.org_id, gla.org_id, 'the orgId in the request is ignored');
    assert.deepEqual((await owner.get('/ops/banks')).body.banks.map((b: any) => b.name), ['CSE internal tests']);
  });

  await t.test('questions: the author cannot approve their own; the reviewer can', async () => {
    for (let i = 0; i < 3; i++) {
      const it = await author.post(`/ops/banks/${bankId}/items`, mcq(`GLA DBMS question ${i}: which key uniquely identifies a row in table number ${i}?`));
      assert.equal(it.status, 200, JSON.stringify(it.body));
      items.push(it.body.itemId);
      assert.equal((await author.post(`/ops/items/${it.body.itemId}/submit`, {})).status, 200);
    }
    assert.equal((await author.get('/ops/items/review-queue')).status, 403, 'authors do not review');
    const queue = await reviewer.get('/ops/items/review-queue');
    assert.equal(queue.body.items.length, 3, 'only GLA questions in the queue');
    assert.equal(queue.body.items[0].author_name, 'Prof Author', 'names of organisation members show');
    for (const id of items) assert.equal((await reviewer.post(`/ops/items/${id}/review`, { decision: 'approve', blindAnswer: ['B'] })).status, 200);
    const one = await owner.get(`/ops/items/${items[0]}`);
    assert.equal(one.status, 200);
  });

  await t.test('an assessment needs a verified college and two people to publish', async () => {
    assert.equal((await author.post('/ops/assessments', { title: 'DBMS internal test 1' })).status, 400, 'not verified yet');
    await orgs.submitOrg(db, ctx('s-a'), gla.org_id, {});
    await orgs.decideOrg(db, ctx('s-b'), gla.org_id, true, {});
    const a = await author.post('/ops/assessments', { orgId: 'org-tieedu', title: 'DBMS internal test 1' });
    assert.equal(a.status, 200);
    assessmentId = a.body.assessmentId;
    assert.equal((await db.query<{ org_id: string }>('SELECT org_id FROM ex_assessment WHERE assessment_id = $1', [assessmentId])).rows[0].org_id, gla.org_id);
    const spec = { variety: 'fixed', sections: [{ key: 'a', title: 'DBMS', minutes: 20, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'dbms', difficulty: 'easy', count: 3 }] }] };
    assert.equal((await author.patch(`/ops/assessments/${assessmentId}`, { spec })).status, 200);
    // Not someone else's bank in the blueprint.
    const bad = await author.patch(`/ops/assessments/${assessmentId}`, { spec: { ...spec, sections: [{ ...spec.sections[0], slots: [{ bank_id: acmeBank, topic: 'dbms', difficulty: 'easy', count: 1 }] }] } });
    const ev = await author.get(`/ops/assessments/${assessmentId}`);
    assert.equal(bad.status, 200, 'drafts may be incomplete');
    assert.ok(ev.body.checks.errors.length > 0, 'another org bank is not usable');
    assert.ok(!ev.body.banks.some((b: any) => b.bank_id === acmeBank), 'and is not offered');
    await author.patch(`/ops/assessments/${assessmentId}`, { spec });
    assert.equal((await author.post(`/ops/assessments/${assessmentId}/request-publish`, {})).status, 200);
    assert.equal((await author.post(`/ops/assessments/${assessmentId}/publish`, {})).status, 403, 'authors cannot publish');
    assert.equal((await reviewer.post(`/ops/assessments/${assessmentId}/publish`, {})).status, 200);
  });

  await t.test('an exam needs the agreement; no test centres', async () => {
    const opens = new Date(clock.getTime() + 60 * MIN);
    const body = { assessmentId, title: 'CSE 3rd year DBMS internal', opensAt: opens.toISOString(), closesAt: new Date(opens.getTime() + 60 * MIN).toISOString(), level: 'L1' };
    assert.equal((await owner.post('/ops/sittings', body)).status, 409, 'agreement first');
    await owner.post('/org/agreement', { version: AGREEMENT_VERSION, hash: AGREEMENT_HASH });
    assert.equal((await owner.post('/ops/sittings', { ...body, level: 'L4', centreId: 'x' })).status, 400);
    assert.equal((await viewer.post('/ops/sittings', body)).status, 403);
    assert.equal((await owner.post('/ops/sittings', { ...body, assessmentId: tieAssess.assessmentId })).status, 403, "not TiEEdu's assessment");
    const s = await owner.post('/ops/sittings', body);
    assert.equal(s.status, 200, JSON.stringify(s.body));
    sittingId = s.body.sittingId;
    assert.deepEqual((await asha.get('/ops/sittings')).body.sittings, [], 'Acme does not see it');
    assert.equal((await asha.get(`/ops/sittings/${sittingId}`)).status, 403);
    assert.equal((await asha.get(`/ops/sittings/${sittingId}/results.csv`)).status, 403);
    assert.equal((await owner.post(`/ops/sittings/${sittingId}/regrade`)).status, 401, 'regrade is TiEEdu-only');
  });

  const riya = new Client(base);
  let attemptId = '';
  await t.test('the class list: existing accounts join, new emails are kept as invites', async () => {
    await riya.post('/candidate/auth/signup', { name: 'Riya Singh', email: 'riya@gla.ac.in', password: 'my-exam-pass-7' });
    const add = await owner.post(`/ops/sittings/${sittingId}/candidates`, { identifiers: 'riya@gla.ac.in, aman@gla.ac.in, NOTANID', inviteUnknown: true });
    assert.equal(add.status, 200);
    assert.equal(add.body.added, 1);
    assert.deepEqual(add.body.invited, ['aman@gla.ac.in']);
    assert.deepEqual(add.body.notFound, ['NOTANID']);
    assert.deepEqual((await owner.get(`/ops/sittings/${sittingId}`)).body.invites.map((i: any) => i.email), ['aman@gla.ac.in']);
    const aman = new Client(base);
    assert.equal((await aman.post('/candidate/auth/signup', { name: 'Aman Verma', email: 'Aman@GLA.ac.in', password: 'my-exam-pass-8' })).status, 200);
    assert.deepEqual((await aman.get('/candidate/sittings')).body.sittings.map((s: any) => s.title), ['CSE 3rd year DBMS internal']);
    const g = (await owner.get(`/ops/sittings/${sittingId}`)).body;
    assert.equal(g.roster.length, 2);
    assert.deepEqual(g.invites, []);
    // Without the flag, unknown emails are only reported (TiEEdu behaviour unchanged).
    const plain = await owner.post(`/ops/sittings/${sittingId}/candidates`, { identifiers: 'zoya@gla.ac.in' });
    assert.deepEqual(plain.body.notFound, ['zoya@gla.ac.in']);
    assert.deepEqual(plain.body.invited, []);
  });

  await t.test('the student takes the exam; the college gets the results', async () => {
    // Staff and org sessions sign out after 30 idle minutes: the college keeps its console open.
    const pass = async (minutes: number) => {
      for (let m = 0; m < minutes; m += 10) { advance(10 * MIN); await owner.get('/console/me'); await asha.get('/console/me'); }
    };
    await pass(30);
    const o = await riya.post(`/candidate/sittings/${sittingId}/open`);
    assert.equal(o.status, 200, JSON.stringify(o.body));
    attemptId = o.body.attemptId;
    const pre = await riya.get(`/candidate/attempts/${attemptId}/paper`);
    await pass(30);
    const st = await riya.post(`/candidate/attempts/${attemptId}/start`, { client: { fullscreen: true } });
    assert.equal(st.status, 200, JSON.stringify(st.body));
    const paper = JSON.parse(decryptFromBrowserFormat(pre.body.blob, Buffer.from(st.body.key, 'base64')));
    const its = paper.sections.flatMap((s: any) => s.items);
    assert.equal(its.length, 3);
    await riya.post(`/candidate/attempts/${attemptId}/answers`, { answers: its.map((it: any, i: number) => ({ itemId: it.item_id, response: [i < 2 ? 'B' : 'C'], seq: 1 })) });
    // The college gives a student extra time (their own exam only).
    const ext = await owner.post(`/ops/attempts/${attemptId}/extend`, { minutes: 5, reason: 'Power cut in lab 3' });
    assert.equal(ext.status, 200, JSON.stringify(ext.body));
    assert.equal((await asha.post(`/ops/attempts/${attemptId}/extend`, { minutes: 5, reason: 'Not my exam' })).status, 403);
    assert.equal((await riya.post(`/candidate/attempts/${attemptId}/submit`)).status, 200);
    const csv = await owner.get(`/ops/sittings/${sittingId}/results.csv`);
    assert.equal(csv.status, 200);
    assert.match(csv.body.text, /Riya Singh/);
    const r = (await owner.get(`/ops/sittings/${sittingId}`)).body.roster.find((x: any) => x.name === 'Riya Singh');
    assert.equal(Number(r.score), 2);
  });

  await t.test('every action is in the audit log under the member, and the chain holds', async () => {
    const rows = (await db.query<{ action: string; actor_type: string }>(`SELECT action, actor_type FROM ex_audit WHERE action IN ('bank.created','item.reviewed','assessment.published','sitting.created','sitting.candidates_added','attempt.time_extended')`)).rows;
    const byAction = new Map(rows.map((r) => [r.action, r.actor_type]));
    assert.equal(byAction.get('sitting.created'), 'org_member');
    assert.equal(byAction.get('sitting.candidates_added'), 'org_member');
    assert.equal((await verifyAuditChain(db)).ok, true);
  });

  await t.test('a suspended organisation is locked out at once', async () => {
    await orgs.suspendOrg(db, ctx('s-a'), gla.org_id, { reason: 'Contract ended' });
    assert.equal((await owner.get('/ops/banks')).status, 401);
    assert.equal((await owner.get('/console/me')).status, 401);
  });

  await t.test('TiEEdu staff still work as before (access register for organisations)', async () => {
    const banks = await content.listBanks(db, ctx('s-b', ['question_editor']));
    assert.deepEqual(banks.map((b: any) => b.name), ['Aptitude library'], 'no grant, no organisation banks');
    await assert.rejects(sittings.getSitting(db, ctx('s-b', ['proctor_lead']), sittingId), /access/);
  });
});

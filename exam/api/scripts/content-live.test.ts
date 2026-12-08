/**
 * TiEEdu Exam E1: live checks for banks, questions, review, import and
 * assessments: real SQL on PGlite, real Express app over HTTP.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';

import type { Db } from '../src/db/db';
import { migrate } from '../src/db/schema';
import { createApp } from '../src/http/app';
import { bootstrapSuperAdmin } from '../src/services/staff';
import { getPublishedVersion } from '../src/services/assessments';
import { verifyAuditChain } from '../src/audit/ledger';
import { hotp, totpCounter } from '../src/lib/totp';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-04T09:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };

class Client {
  cookies = new Map<string, string>();
  constructor(private base: string) {}
  async call(method: string, path: string, body?: unknown) {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-exam-client': 'web' };
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(`${this.base}/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) {
      const [k, ...v] = c.split(';')[0].split('=');
      this.cookies.set(k, v.join('='));
    }
    return { status: res.status, body: (await res.json().catch(() => ({}))) as any };
  }
  get = (p: string) => this.call('GET', p);
  post = (p: string, b: unknown = {}) => this.call('POST', p, b);
  patch = (p: string, b: unknown = {}) => this.call('PATCH', p, b);
}

const mcq = (stem: string, answer = 'B', topic = 'quant', difficulty = 'easy') => ({
  kind: 'mcq_single',
  topic,
  difficulty,
  content: {
    stem,
    options: ['10', '20', '30', '40'],
    answer: [answer],
    explanation: 'Worked out step by step: the right option follows from the numbers given.',
  },
});

test('E1 content engine end to end', async (t) => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  assert.deepEqual(await migrate(db), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  const app = createApp({ db, dataKey: parseDataKey('e'.repeat(64)), superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test', now: () => clock });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => { server.close(); await pg.close(); });

  const PASSWORD = 'Steady-Harbour-Lamp-41';
  async function onboard(email: string, token: string) {
    const c = new Client(base);
    await c.post(`/staff/invite/${token}`, { password: PASSWORD });
    advance(31_000);
    await c.post('/staff/auth/login', { email, password: PASSWORD });
    const { secret } = (await c.get('/staff/auth/enroll')).body;
    assert.equal((await c.post('/staff/auth/enroll', { code: hotp(secret, totpCounter(clock.getTime())) })).status, 200);
    return c;
  }
  const boot = await bootstrapSuperAdmin(db, { email: 'owner@tieedu.in', name: 'Owner' }, clock);
  const A = await onboard('owner@tieedu.in', boot.inviteToken);
  const mk = async (email: string, roles: string[]) => {
    const r = await A.post('/ops/staff', { email, name: email.split('@')[0], roles });
    return onboard(email, r.body.inviteUrl.split('/ops/invite/')[1]);
  };
  const B = await mk('lead@tieedu.in', ['content_lead']);
  const C = await mk('editor@tieedu.in', ['question_editor']);
  const O = await mk('ops@tieedu.in', ['ops_manager']);

  // A verified company, Acme (maker A, checker O).
  const acme = (await A.post('/ops/orgs', { name: 'Acme Software', type: 'company', domain: 'acme.in', kyc: { owner_name: 'Asha', owner_email: 'asha@acme.in', cin: 'U72200UP2015PTC012345' } })).body.org_id;
  await A.post(`/ops/orgs/${acme}/submit`);
  assert.equal((await O.post(`/ops/orgs/${acme}/verify`)).body.status, 'verified');

  // ---- banks ----------------------------------------------------------------------
  const topics = [{ key: 'quant', label: 'Quantitative' }, { key: 'logical', label: 'Logical reasoning' }, { key: 'reading', label: 'Reading' }, { key: 'sql', label: 'SQL' }];
  assert.equal((await C.post('/ops/banks', { name: 'Aptitude library', codePrefix: 'APT', topics })).status, 403, 'editors cannot create banks');
  const apt = (await B.post('/ops/banks', { name: 'Aptitude library', codePrefix: 'APT', topics, isLibrary: true })).body.bankId;
  assert.ok(apt);
  assert.equal((await B.post('/ops/banks', { name: 'Another', codePrefix: 'APT', topics })).status, 409, 'prefix taken');
  assert.equal((await B.post('/ops/banks', { orgId: acme, name: 'Acme OA', codePrefix: 'ACM', topics, isLibrary: true })).status, 400, 'only TiEEdu banks are library banks');

  await t.test("a company's bank needs a question-bank grant, even for a super admin", async () => {
    assert.equal((await B.post('/ops/banks', { orgId: acme, name: 'Acme OA', codePrefix: 'ACM', topics })).status, 403);
    const g = await B.post('/ops/access', { orgId: acme, scope: 'question_bank', reason: 'Build the Acme OA question bank', days: 14 });
    await O.post(`/ops/access/${g.body.grantId}/approve`);
    const acm = await B.post('/ops/banks', { orgId: acme, name: 'Acme OA', codePrefix: 'ACM', topics });
    assert.equal(acm.status, 200);
    const seenByA = (await A.get('/ops/banks')).body.banks as any[];
    assert.ok(!seenByA.some((b) => b.code_prefix === 'ACM'), 'super admin without a grant does not see it');
    assert.equal((await A.get(`/ops/banks/${acm.body.bankId}/items`)).status, 403);
  });

  // ---- questions and review ----------------------------------------------------------
  let firstId = '';
  await t.test('write → checks → submit → blind review → approve', async () => {
    const draft = await C.post(`/ops/banks/${apt}/items`, { ...mcq('Short?'), content: { ...mcq('Short?').content, explanation: 'x' } });
    assert.equal(draft.status, 200);
    assert.equal(draft.body.code, 'APT-0001');
    assert.ok(draft.body.checks.errors.length >= 2, 'too short + no explanation');
    firstId = draft.body.itemId;
    assert.equal((await C.post(`/ops/items/${firstId}/submit`)).status, 400);
    const fixed = await C.patch(`/ops/items/${firstId}`, mcq('A shop sells 4 pens for 80 rupees. What does one pen cost in rupees?'));
    assert.deepEqual(fixed.body.checks.errors, []);
    assert.equal(fixed.body.version, 1, 'unsubmitted own draft is overwritten, not versioned');
    assert.equal((await C.post(`/ops/items/${firstId}/submit`)).body.status, 'in_review');
    assert.equal((await C.patch(`/ops/items/${firstId}`, mcq('A shop sells 4 pens for 80 rupees. What does one pen cost?'))).status, 409, 'locked in review');
    assert.equal((await C.get(`/ops/items/${firstId}/review`)).status, 403, 'author cannot review');
    const blind = await B.get(`/ops/items/${firstId}/review`);
    assert.equal(blind.body.blind, true);
    assert.equal(blind.body.content.answer, null, 'key hidden');
    assert.equal(blind.body.content.explanation, '');
    assert.equal((await B.post(`/ops/items/${firstId}/review`, { decision: 'approve' })).status, 400, 'must solve first');
    const wrong = await B.post(`/ops/items/${firstId}/review`, { decision: 'approve', blindAnswer: ['C'] });
    assert.equal(wrong.status, 400);
    assert.match(wrong.body.error, /does not match the key/);
    const ok = await B.post(`/ops/items/${firstId}/review`, { decision: 'approve', blindAnswer: ['B'] });
    assert.equal(ok.body.status, 'approved');
    assert.deepEqual(ok.body.answer, ['B'], 'key revealed after deciding');
  });

  await t.test('editing an approved question starts version 2 and keeps v1 usable', async () => {
    const e = await C.patch(`/ops/items/${firstId}`, mcq('A shop sells 4 pens for 80 rupees. What is the price of one pen in rupees?'));
    assert.equal(e.body.version, 2);
    const g = await C.get(`/ops/items/${firstId}`);
    assert.equal(g.body.item.status, 'draft');
    assert.equal(g.body.item.approved_version, 1);
    assert.equal(g.body.versions.length, 2);
  });

  await t.test('questions are encrypted at rest', async () => {
    const raw = (await db.query<{ content_enc: string }>(`SELECT content_enc FROM ex_item_version WHERE item_id = $1`, [firstId])).rows;
    for (const r of raw) {
      assert.ok(!r.content_enc.includes('pens'), 'no plain question text in the database');
      assert.match(r.content_enc, /^v1\./);
    }
  });

  await t.test('near-duplicates must be confirmed', async () => {
    const d = await C.post(`/ops/banks/${apt}/items`, mcq('A shop sells 4 pens for 80 rupees. What is the price of one pen in rupees?'));
    assert.ok(d.body.checks.duplicates.length >= 1);
    const s = await C.post(`/ops/items/${d.body.itemId}/submit`);
    assert.equal(s.status, 409);
    assert.match(s.body.error, /APT-0001/);
    assert.equal((await C.post(`/ops/items/${d.body.itemId}/submit`, { confirmNotDuplicate: true })).body.status, 'in_review');
    assert.equal((await B.post(`/ops/items/${d.body.itemId}/review`, { decision: 'return', comment: 'x' })).status, 400, 'return needs a real comment');
    assert.equal((await B.post(`/ops/items/${d.body.itemId}/review`, { decision: 'return', comment: 'Duplicate of APT-0001; change the numbers.' })).body.status, 'returned');
  });

  await t.test('SQL questions: the reference runs in the sandbox and becomes the key', async () => {
    const sqlItem = {
      kind: 'sql', topic: 'sql', difficulty: 'medium',
      content: {
        stem: 'List each department with the number of employees in it, as columns dept and n.',
        sql: { setup: "CREATE TABLE emp (id INT, dept TEXT); INSERT INTO emp VALUES (1,'eng'),(2,'eng'),(3,'ops');", reference: 'SELECT dept, COUNT(*) AS n FROM emp GROUP BY dept', order_matters: false },
        explanation: 'GROUP BY dept groups the rows; COUNT(*) counts each group.',
      },
    };
    const r = await C.post(`/ops/banks/${apt}/items`, sqlItem);
    assert.equal(r.body.sqlError, null);
    assert.deepEqual(r.body.checks.errors, []);
    const got = await C.get(`/ops/items/${r.body.itemId}`);
    assert.deepEqual(got.body.content.sql.expected.columns, ['dept', 'n']);
    const broken = await C.post(`/ops/banks/${apt}/items`, { ...sqlItem, content: { ...sqlItem.content, sql: { ...sqlItem.content.sql, reference: 'SELECT nope FROM emp' } } });
    assert.match(broken.body.sqlError, /Query failed/);
    assert.ok(broken.body.checks.errors.some((e: string) => /has not run successfully/.test(e)));
  });

  // ---- import + bulk review -------------------------------------------------------------
  const quantStems = Array.from({ length: 12 }, (_, i) => `A worker earns ${100 + i * 7} rupees a day for ${3 + i} days. How much in total, in rupees? (set ${i})`);
  await t.test('import creates drafts and reports bad rows', async () => {
    const rows = [...quantStems.map((s) => mcq(s)), { kind: 'mcq_single', topic: 'astrology', stem: 'Which star sign is the best for exams at all?' }];
    const r = await C.post(`/ops/banks/${apt}/import`, { rows });
    assert.equal(r.body.created, 12);
    assert.equal(r.body.problems.length, 1);
    assert.match(r.body.problems[0].error, /Unknown topic/);
    const items = (await C.get(`/ops/banks/${apt}/items?status=draft`)).body.items as any[];
    for (const it of items.filter((x) => /worker earns/.test(x.excerpt))) {
      assert.equal((await C.post(`/ops/items/${it.item_id}/submit`)).status, 200);
      assert.equal((await B.post(`/ops/items/${it.item_id}/review`, { decision: 'approve', blindAnswer: ['B'] })).body.status, 'approved');
    }
    assert.equal((await B.get('/ops/items/review-queue')).body.items.length, 0);
  });

  // ---- assessments ----------------------------------------------------------------------
  let aid = '';
  const goodSpec = { variety: 'randomised', sections: [{ key: 'apt', title: 'Aptitude', minutes: 20, marks: { correct: 2, wrong: -0.5 }, slots: [{ bank_id: apt, topic: 'quant', difficulty: 'easy', count: 4 }] }] };
  await t.test('blueprint checks, then maker ≠ checker publishing freezes a version', async () => {
    aid = (await C.post('/ops/assessments', { title: 'TiEEdu aptitude mock 1' })).body.assessmentId;
    assert.equal((await C.patch(`/ops/assessments/${aid}`, { spec: { ...goodSpec, sections: [{ ...goodSpec.sections[0], slots: [{ ...goodSpec.sections[0].slots[0], count: 6 }] }] } })).status, 200);
    const short = await C.get(`/ops/assessments/${aid}`);
    assert.ok(short.body.checks.errors.some((e: string) => /Not enough approved questions/.test(e)), '13 approved < 6 × 3');
    assert.equal((await C.post(`/ops/assessments/${aid}/request-publish`)).status, 400);
    await C.patch(`/ops/assessments/${aid}`, { spec: goodSpec });
    const ok = await C.get(`/ops/assessments/${aid}`);
    assert.deepEqual(ok.body.checks.errors, []);
    assert.equal(ok.body.checks.coverage[0].eligible, 13);
    assert.equal(ok.body.checks.totals.maxMarks, 8);
    assert.ok(ok.body.checks.preview.within_3pct);
    assert.equal((await C.post(`/ops/assessments/${aid}/request-publish`)).body.status, 'pending_publish');
    assert.equal((await C.patch(`/ops/assessments/${aid}`, { title: 'x x x' })).status, 409, 'locked while waiting');
    assert.equal((await C.post(`/ops/assessments/${aid}/publish`)).status, 403, 'editors cannot publish');
    assert.equal((await O.get('/ops/tasks')).body.tasks.filter((x: any) => x.kind === 'publish_assessment').length, 1);
    const pub = await O.post(`/ops/assessments/${aid}/publish`);
    assert.equal(pub.body.version, 1);
    const v = await getPublishedVersion(db, aid, 1);
    assert.equal(v!.pool.length, 13);
    assert.ok(v!.pool.every((p) => p.version >= 1));
    assert.equal(v!.pool.find((p) => p.item_id === firstId)!.version, 1, 'pins the APPROVED version, not the newer draft');
  });

  await t.test('the person who last edited cannot be the publisher', async () => {
    await B.patch(`/ops/assessments/${aid}`, { title: 'TiEEdu aptitude mock 1 (v2)' });
    await C.post(`/ops/assessments/${aid}/request-publish`);
    assert.equal((await B.post(`/ops/assessments/${aid}/publish`)).status, 403);
    assert.equal((await O.post(`/ops/assessments/${aid}/reject`, { note: 'Title only, no need' })).body.status, 'draft');
  });

  await t.test('retired questions leave the pool; retiring needs the bank manager', async () => {
    const items = (await B.get(`/ops/banks/${apt}/items?status=approved`)).body.items as any[];
    assert.equal((await C.post(`/ops/items/${items[0].item_id}/retire`, { reason: 'Leaked online' })).status, 403);
    assert.equal((await B.post(`/ops/items/${items[0].item_id}/retire`, { reason: 'Leaked online' })).body.status, 'retired');
    const after = await C.get(`/ops/assessments/${aid}`);
    assert.equal(after.body.checks.coverage[0].eligible, 12);
  });

  await t.test("a company's blueprint may use TiEEdu library banks but not another org's bank", async () => {
    const acmeAssessment = await B.post('/ops/assessments', { orgId: acme, title: 'Acme OA 2027' });
    const id = acmeAssessment.body.assessmentId;
    await B.patch(`/ops/assessments/${id}`, { spec: goodSpec });
    assert.deepEqual((await B.get(`/ops/assessments/${id}`)).body.checks.errors, []);
    const acmBank = ((await B.get('/ops/banks')).body.banks as any[]).find((b) => b.code_prefix === 'ACM');
    const tieeduAssessment = (await C.post('/ops/assessments', { title: 'Uses Acme bank?' })).body.assessmentId;
    await C.patch(`/ops/assessments/${tieeduAssessment}`, { spec: { ...goodSpec, sections: [{ ...goodSpec.sections[0], slots: [{ ...goodSpec.sections[0].slots[0], bank_id: acmBank.bank_id }] }] } });
    assert.ok((await C.get(`/ops/assessments/${tieeduAssessment}`)).body.checks.errors.some((e: string) => /cannot use/.test(e)));
    assert.equal((await A.get(`/ops/assessments/${id}`)).status, 403, 'confidential without a grant');
  });

  await t.test('audit chain intact after all of it', async () => {
    const r = await verifyAuditChain(db);
    assert.equal(r.ok, true, JSON.stringify(r));
    const actions = (await db.query<{ action: string }>(`SELECT DISTINCT action FROM ex_audit`)).rows.map((r) => r.action);
    for (const a of ['bank.created', 'item.created', 'item.submitted', 'item.approved', 'item.returned', 'item.imported', 'item.retired', 'assessment.published', 'assessment.publish_rejected']) {
      assert.ok(actions.includes(a), `audited: ${a}`);
    }
  });
});

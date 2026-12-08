/**
 * TiEEdu Exam E9c (DPDP Act 2023): download my data, delete my account, and
 * the retention schedule, on the live app.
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
import * as content from '../src/services/content';
import * as assessments from '../src/services/assessments';
import * as sittings from '../src/services/sittings';
import * as privacy from '../src/services/privacy';
import { verifyAuditChain } from '../src/audit/ledger';
import { decryptFromBrowserFormat, newId } from '../src/lib/crypto';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-08T09:00:00.000Z');
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const KEY = parseDataKey('c9'.repeat(32));
const STEM = 'Privacy question: which option is the right one here?';

test('E9c: my data, delete my account, retention', async (t) => {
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
  const call = async (method: string, path: string, body?: unknown, cookie?: string) => {
    const res = await fetch(`${base}/v1${path}`, { method, headers: { 'content-type': 'application/json', 'x-exam-client': 'web', ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, disposition: res.headers.get('content-disposition'), cookie: res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '), body: (await res.json().catch(() => ({}))) as any };
  };

  const ctx = (id: string): StaffCtx => ({ staffId: id, email: `${id}@t.in`, roles: ['super_admin'], perms: permissionsFor(['super_admin']), ip: null, now: clock });
  const { bankId } = await content.createBank(db, ctx('s-a'), { name: 'Privacy bank', codePrefix: 'PRV', topics: [{ label: 'Quant' }] });
  const it = await content.createItem(db, ctx('s-a'), bankId, { kind: 'mcq_single', topic: 'quant', difficulty: 'easy', content: { stem: STEM, options: ['a', 'b', 'c', 'd'], answer: ['B'], explanation: 'The second one as explained.' } }, KEY);
  await content.submitItem(db, ctx('s-a'), it.itemId, {}, KEY);
  await content.reviewItem(db, ctx('s-b'), it.itemId, { decision: 'approve', blindAnswer: ['B'] }, KEY);
  const { assessmentId } = await assessments.createAssessment(db, ctx('s-a'), { title: 'Privacy test' });
  await assessments.updateAssessment(db, ctx('s-a'), assessmentId, { spec: { variety: 'fixed', sections: [{ key: 'q', title: 'Q', minutes: 20, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 1 }] }] } });
  await assessments.requestPublish(db, ctx('s-a'), assessmentId, {});
  await assessments.decidePublish(db, ctx('s-b'), assessmentId, true, {});
  const iso = (m: number) => new Date(clock.getTime() + m * MIN).toISOString();
  const past = await sittings.createSitting(db, { ...ctx('s-a'), now: new Date(clock.getTime() - MIN) }, { assessmentId, title: 'Taken exam', mode: 'window', level: 'L0', opensAt: iso(-1), closesAt: iso(30 * 24 * 60) });
  const future = await sittings.createSitting(db, ctx('s-a'), { assessmentId, title: 'Next month exam', mode: 'scheduled', level: 'L0', opensAt: iso(30 * 24 * 60), closesAt: iso(30 * 24 * 60 + 60) });

  const riya = await call('POST', '/candidate/auth/signup', { name: 'Riya Singh', email: 'riya@example.com', password: 'Quiet-Lantern-Path-82', phone: '+919876543210' });
  await call('PUT', '/candidate/profile', { college: 'GLA University', degree: 'B.Tech', branch: 'CSE', batch_year: 2027, cgpa: 8.1, backlogs: 0, city: 'Mathura' }, riya.cookie);
  await sittings.addCandidates(db, ctx('s-a'), past.sittingId, { identifiers: 'riya@example.com' });
  await sittings.addCandidates(db, ctx('s-a'), future.sittingId, { identifiers: 'riya@example.com' });
  const o = await call('POST', `/candidate/sittings/${past.sittingId}/open`, {}, riya.cookie);
  const attemptId = o.body.attemptId;
  const pre = await call('GET', `/candidate/attempts/${attemptId}/paper`, undefined, riya.cookie);
  const st = await call('POST', `/candidate/attempts/${attemptId}/start`, { client: {} }, riya.cookie);
  const item = JSON.parse(decryptFromBrowserFormat(pre.body.blob, Buffer.from(st.body.key, 'base64'))).sections[0].items[0];
  await call('POST', `/candidate/attempts/${attemptId}/answers`, { answers: [{ itemId: item.item_id, response: ['B'], seq: 1 }] }, riya.cookie);
  // A picture from a proctored exam (dev store: just the row).
  await db.query(`INSERT INTO ex_media (media_id, attempt_id, kind, object_key, content_type, bytes, status, created_at) VALUES ($1,$2,'snapshot','att/x/snap1.jpg','image/jpeg',2048,'uploaded',$3)`, [newId(), attemptId, clock]);

  await t.test('delete is refused while an exam is running', async () => {
    const b = await call('GET', '/candidate/account/delete', undefined, riya.cookie);
    assert.match(b.body.blockers.join(' '), /middle of an exam/);
    const r = await call('POST', '/candidate/account/delete', { confirm: 'DELETE', password: 'Quiet-Lantern-Path-82' }, riya.cookie);
    assert.equal(r.status, 409);
  });

  await t.test('download my data: everything about me, my answers, never the questions or keys', async () => {
    await call('POST', `/candidate/attempts/${attemptId}/submit`, {}, riya.cookie);
    const r = await call('GET', '/candidate/my-data', undefined, riya.cookie);
    assert.equal(r.status, 200);
    assert.match(r.disposition || '', /attachment; filename="tieedu-exam-my-data-/);
    const d = r.body;
    assert.equal(d.account.email, 'riya@example.com');
    assert.equal(d.account.phone, '+919876543210');
    assert.equal(d.profile.college, 'GLA University');
    assert.equal(d.exams.length, 1);
    assert.deepEqual(d.exams[0].answers[0].response, ['B']);
    assert.equal(d.exams[0].pictures.length, 1);
    assert.ok(d.signIns.length >= 1);
    assert.ok(d.retention.picturesDays === 90);
    const all = JSON.stringify(d);
    assert.ok(!all.includes(STEM), 'no question text');
    assert.ok(!all.includes('"answer"'), 'no answer keys');
    assert.ok(!all.includes('scrypt$') && !all.includes('password_hash'), 'no password hash');
  });

  await t.test('delete my account: checks, then the person is gone and anonymous scores stay', async () => {
    assert.equal((await call('POST', '/candidate/account/delete', { password: 'Quiet-Lantern-Path-82' }, riya.cookie)).status, 400, 'type DELETE');
    assert.equal((await call('POST', '/candidate/account/delete', { confirm: 'DELETE', password: 'wrong-password-123' }, riya.cookie)).status, 403);
    const r = await call('POST', '/candidate/account/delete', { confirm: 'delete', password: 'Quiet-Lantern-Path-82' }, riya.cookie);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.rostersLeft, 1, 'off next month’s exam');
    assert.equal((await call('GET', '/candidate/me', undefined, riya.cookie)).status, 401, 'signed out everywhere');
    assert.equal((await call('POST', '/candidate/auth/login', { email: 'riya@example.com', password: 'Quiet-Lantern-Path-82' })).status, 401);
    const c = (await db.query<any>(`SELECT name, email, phone, status, tieedu_user_id FROM ex_candidate WHERE exam_id = (SELECT exam_id FROM ex_candidate WHERE status = 'deleted' LIMIT 1)`)).rows[0];
    assert.equal(c.name, 'Deleted candidate');
    assert.match(c.email, /@deleted\.invalid$/);
    assert.equal(c.phone, null);
    assert.equal((await db.query(`SELECT 1 FROM ex_candidate_profile`)).rows.length, 0);
    const a = (await db.query<any>(`SELECT score, client FROM ex_attempt WHERE attempt_id = $1`, [attemptId])).rows[0];
    assert.equal(Number(a.score), 1, 'the score stays (anonymous)');
    assert.deepEqual(typeof a.client === 'string' ? JSON.parse(a.client) : a.client, {}, 'device details gone');
    assert.equal((await db.query(`SELECT 1 FROM ex_sitting_candidate WHERE sitting_id = $1`, [future.sittingId])).rows.length, 0);
    // Pictures: removed by the background job (no storage here: marked deleted).
    assert.equal(await privacy.purgeErasedMedia(db, null, clock), 1);
    assert.equal((await db.query<any>(`SELECT status FROM ex_media WHERE attempt_id = $1`, [attemptId])).rows[0].status, 'deleted');
    assert.equal((await db.query<any>(`SELECT COUNT(*)::INT AS n FROM ex_audit WHERE action = 'candidate.erased'`)).rows[0].n, 1);
    assert.equal((await verifyAuditChain(db)).ok, true, 'the audit chain is intact');
    // The same email can start fresh.
    assert.equal((await call('POST', '/candidate/auth/signup', { name: 'Riya Singh', email: 'riya@example.com', password: 'Quiet-Lantern-Path-82' })).status, 200);
  });

  await t.test('retention: after 3 years only the score is left; inactive accounts are anonymised', async () => {
    const aman = await call('POST', '/candidate/auth/signup', { name: 'Aman Old', email: 'aman@example.com', password: 'Quiet-Lantern-Path-82' });
    assert.equal(aman.status, 200);
    clock = new Date(clock.getTime() + 3 * 365 * DAY + 2 * DAY);
    const r = await privacy.retentionSweep(db, null, clock);
    assert.equal(r.attemptsStripped, 1);
    assert.ok(r.accountsAnonymised >= 2, 'Aman and the fresh Riya: no sign-in or exam for 3 years');
    const a = (await db.query<any>(`SELECT score, paper_blob, stripped_at FROM ex_attempt WHERE attempt_id = $1`, [attemptId])).rows[0];
    assert.equal(Number(a.score), 1);
    assert.equal(a.paper_blob, '');
    assert.ok(a.stripped_at);
    assert.equal((await db.query(`SELECT 1 FROM ex_answer WHERE attempt_id = $1`, [attemptId])).rows.length, 0);
    assert.equal((await db.query(`SELECT 1 FROM ex_login_attempt`)).rows.length, 0, 'old sign-in records gone');
    assert.equal((await privacy.retentionSweep(db, null, clock)).attemptsStripped, 0, 'idempotent');
    assert.equal((await verifyAuditChain(db)).ok, true);
  });
});

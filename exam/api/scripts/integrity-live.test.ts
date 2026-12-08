/**
 * TiEEdu Exam E4c: live checks for integrity after the exam: rating when the
 * sitting closes, the review queue with two-person rules, the candidate's
 * view, one appeal decided by a third person, and picture retention.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';

import type { Db } from '../src/db/db';
import { migrate } from '../src/db/schema';
import { createApp } from '../src/http/app';
import { permissionsFor, type StaffRole } from '../src/auth/permissions';
import type { StaffCtx } from '../src/services/context';
import * as content from '../src/services/content';
import * as assessments from '../src/services/assessments';
import * as sittings from '../src/services/sittings';
import * as integrity from '../src/services/integrity';
import { createRunnerEngine } from '../src/runner/engine';
import type { MediaStore } from '../src/media/storage';
import { verifyAuditChain } from '../src/audit/ledger';
import { decryptFromBrowserFormat } from '../src/lib/crypto';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-10T08:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const KEY = parseDataKey('c'.repeat(64));

class Client {
  cookies = new Map<string, string>();
  constructor(private base: string) {}
  async call(method: string, p: string, body?: unknown) {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-exam-client': 'web' };
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(`${this.base}/v1${p}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) { const [k, ...v] = c.split(';')[0].split('='); this.cookies.set(k, v.join('=')); }
    return { status: res.status, body: (await res.json().catch(() => ({}))) as any };
  }
  get = (p: string) => this.call('GET', p);
  post = (p: string, b: unknown = {}) => this.call('POST', p, b);
}

test('E4c integrity, review, appeal and retention end to end', async (t) => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  assert.deepEqual(await migrate(db), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  const removed: string[] = [];
  const store: MediaStore = { kind: 'local', presignPut: () => { throw new Error('unused'); }, presignGet: (k) => `http://media.test/${k}`, remove: async (k) => { removed.push(k); } };
  const engine = createRunnerEngine(db, KEY, { configured: false, execute: async () => ({ status: 'ok', stdout: '', stderr: '', ms: 0 }) }, 1, null, store);
  const app = createApp({ db, dataKey: KEY, superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test', now: () => clock, engine, media: store });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => { server.close(); await pg.close(); });

  const ctx = (id: string, roles: StaffRole[] = ['super_admin']): StaffCtx => ({ staffId: id, email: `${id}@tieedu.in`, roles, perms: permissionsFor(roles), ip: null, now: clock });
  const rev = (id: string) => ctx(id, ['integrity_reviewer']);
  const lead = (id: string) => ctx(id, ['proctor_lead']);

  const { bankId } = await content.createBank(db, ctx('a'), { name: 'Int bank', codePrefix: 'INT', topics: [{ label: 'Quant' }] });
  for (let i = 0; i < 6; i++) {
    const r = await content.createItem(db, ctx('a'), bankId, { kind: 'mcq_single', topic: 'quant', difficulty: 'easy', content: { stem: `Ratio ${i}: share ${100 + i * 10} in the ratio 2:3. Which option gives the larger part?`, options: ['w', 'right', 'x', 'y'], answer: ['B'], explanation: 'The second option is right, as worked out above.' } }, KEY);
    await content.submitItem(db, ctx('a'), r.itemId, { confirmNotDuplicate: true }, KEY);
    await content.reviewItem(db, ctx('b'), r.itemId, { decision: 'approve', blindAnswer: ['B'], comment: 'Checked the working and the answer by hand.' }, KEY);
  }
  const { assessmentId } = await assessments.createAssessment(db, ctx('a'), { title: 'Integrity mock' });
  await assessments.updateAssessment(db, ctx('a'), assessmentId, { spec: { variety: 'fixed', shuffle_options: false, sections: [{ key: 'q', title: 'Quant', minutes: 30, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 6 }] }] } });
  await assessments.requestPublish(db, ctx('a'), assessmentId, {});
  await assessments.decidePublish(db, ctx('b'), assessmentId, true, {});

  const people: Record<string, { c: Client; examId: string; attempt: string }> = {};
  for (const [k, name] of [['G', 'Gita Green'], ['A', 'Arun Amber'], ['R', 'Ravi Red'], ['X', 'Xena Red']]) {
    const c = new Client(base);
    const r = await c.post('/candidate/auth/signup', { name, email: `${k.toLowerCase()}@int.in`, password: 'exam-pass-123' });
    people[k] = { c, examId: r.body.examId, attempt: '' };
  }
  const opens = new Date(clock.getTime() + 20 * MIN);
  const { sittingId } = await sittings.createSitting(db, ctx('a'), { assessmentId, title: 'Integrity mock, 10 Dec', mode: 'scheduled', level: 'L1', opensAt: opens.toISOString(), closesAt: new Date(opens.getTime() + 40 * MIN).toISOString(), strikeLimit: 3 });
  await sittings.addCandidates(db, ctx('a'), sittingId, { identifiers: Object.values(people).map((p) => p.examId).join(', ') });
  advance(21 * MIN);
  const answersFor: Record<string, string[]> = { G: ['B', 'B', 'B', 'B', 'A', 'A'], A: ['B', 'B', 'C', 'B', 'A', 'B'], R: ['A', 'C', 'B', 'B', 'D', 'B'], X: ['C', 'B', 'D', 'A', 'B', 'B'] };
  for (const [k, p] of Object.entries(people)) {
    p.attempt = (await p.c.post(`/candidate/sittings/${sittingId}/open`)).body.attemptId;
    const st = await p.c.post(`/candidate/attempts/${p.attempt}/start`, { client: { fullscreen: true } });
    const pre = await p.c.get(`/candidate/attempts/${p.attempt}/paper`);
    const paper = JSON.parse(decryptFromBrowserFormat(pre.body.blob, Buffer.from(st.body.key, 'base64')));
    const items = paper.sections.flatMap((s: any) => s.items);
    await p.c.post(`/candidate/attempts/${p.attempt}/answers`, { answers: items.map((it: any, i: number) => ({ itemId: it.item_id, response: [answersFor[k][i]], seq: 1 })) });
  }
  // What happened during the exam:
  for (let i = 0; i < 2; i++) { await people.A.c.post(`/candidate/attempts/${people.A.attempt}/events`, { events: [{ type: 'focus_lost' }] }); advance(3000); }
  await people.R.c.post(`/candidate/attempts/${people.R.attempt}/events`, { events: [{ type: 'phone_detected' }, { type: 'phone_detected' }] });
  await people.X.c.post(`/candidate/attempts/${people.X.attempt}/events`, { events: [{ type: 'multiple_faces' }, { type: 'multiple_faces' }] });
  advance(20 * MIN);
  for (const p of Object.values(people)) assert.equal((await p.c.post(`/candidate/attempts/${p.attempt}/submit`)).status, 200);
  for (const p of Object.values(people)) {
    for (const kind of ['selfie', 'snapshot']) await db.query(`INSERT INTO ex_media (media_id, attempt_id, kind, object_key, content_type, bytes, status, created_at) VALUES ($1,$2,$3,$4,'image/jpeg',1000,'uploaded',$5)`, [`${p.attempt}-${kind}`, p.attempt, kind, `att/${p.attempt}/${kind}/1.jpg`, clock]);
  }

  await t.test('ratings appear only after the sitting closes, with readable reasons', async () => {
    const h0 = await engine.housekeeping(clock);
    assert.deepEqual({ rated: h0.rated, deleted: h0.deleted }, { rated: 0, deleted: 0 }, 'still open: wait for the whole cohort');
    advance(25 * MIN);
    const h1 = await engine.housekeeping(clock);
    assert.deepEqual({ rated: h1.rated, deleted: h1.deleted }, { rated: 1, deleted: 0 });
    const r = new Map((await db.query<{ attempt_id: string; rating: string; status: string }>('SELECT attempt_id, rating, status FROM ex_integrity')).rows.map((x) => [x.attempt_id, x]));
    assert.deepEqual([r.get(people.G.attempt)!.rating, r.get(people.G.attempt)!.status], ['green', 'clear']);
    assert.deepEqual([r.get(people.A.attempt)!.rating, r.get(people.A.attempt)!.status], ['amber', 'review']);
    assert.equal(r.get(people.R.attempt)!.rating, 'red');
    assert.equal(r.get(people.X.attempt)!.rating, 'red');
    assert.equal((await db.query(`SELECT 1 FROM ex_task WHERE kind = 'integrity_review' AND status = 'open'`)).rows.length, 3);
  });

  await t.test('the queue: reviewers only; red first; evidence viewing is audited', async () => {
    await assert.rejects(integrity.reviewQueue(db, ctx('f', ['finance']), {}), /role does not include/);
    const q = await integrity.reviewQueue(db, rev('r1'), {});
    assert.deepEqual(q.items.map((x) => x.rating), ['red', 'red', 'amber']);
    const d = await integrity.reviewDetail(db, rev('r1'), people.R.attempt);
    assert.ok(d.integrity.signals.some((s) => /phone/.test(s.label)));
    assert.equal((await db.query(`SELECT 1 FROM ex_audit WHERE action = 'integrity.evidence_viewed'`)).rows.length, 1);
  });

  await t.test('amber is cleared by one person; invalid needs two; a split goes to a lead who did not vote', async () => {
    assert.equal((await integrity.vote(db, rev('r1'), people.A.attempt, { vote: 'clear', note: 'Two short leaves; answers look normal.' })).outcome, 'cleared');
    await assert.rejects(integrity.vote(db, rev('r1'), people.R.attempt, { vote: 'invalid', note: 'Phone seen twice on camera.' }), /reason the candidate will see/);
    assert.equal((await integrity.vote(db, rev('r1'), people.R.attempt, { vote: 'invalid', note: 'Phone seen twice on camera.', candidateReason: 'A phone was seen in your hand twice during the exam.' })).outcome, 'needs_second');
    await assert.rejects(integrity.vote(db, rev('r1'), people.R.attempt, { vote: 'invalid', note: 'Voting again to push it.', candidateReason: 'A phone was seen in your hand twice.' }), /already reviewed/);
    assert.equal((await integrity.vote(db, rev('r2'), people.R.attempt, { vote: 'clear', note: 'Could be a calculator; unclear.' })).outcome, 'escalated');
    assert.equal((await db.query(`SELECT 1 FROM ex_task WHERE kind = 'integrity_escalated' AND ref_id = $1`, [people.R.attempt])).rows.length, 1);
    await assert.rejects(integrity.vote(db, rev('r3'), people.R.attempt, { vote: 'invalid', note: 'I think it was a phone.', candidateReason: 'A phone was seen in your hand twice.' }), /Proctor Lead decides/);
    assert.equal((await integrity.vote(db, lead('L1'), people.R.attempt, { vote: 'invalid', note: 'Zoomed pictures: it is a phone with a chat open.', candidateReason: 'A phone was seen in your hand twice during the exam.' })).outcome, 'invalid');
    assert.equal((await integrity.vote(db, rev('r1'), people.X.attempt, { vote: 'invalid', note: 'Second face beside the candidate.', candidateReason: 'Another person was seen next to you during the exam.' })).outcome, 'needs_second');
    assert.equal((await integrity.vote(db, rev('r2'), people.X.attempt, { vote: 'invalid', note: 'Agree, a second person whispering.', candidateReason: 'Another person was seen next to you during the exam.' })).outcome, 'invalid');
    assert.equal((await db.query(`SELECT 1 FROM ex_task WHERE kind IN ('integrity_review','integrity_escalated') AND status = 'open'`)).rows.length, 0, 'all review tasks closed');
  });

  await t.test('re-running the check never undoes a decision people made', async () => {
    await integrity.recompute(db, ctx('ops'), KEY, sittingId);
    const st = new Map((await db.query<{ attempt_id: string; status: string }>('SELECT attempt_id, status FROM ex_integrity')).rows.map((x) => [x.attempt_id, x.status]));
    assert.equal(st.get(people.A.attempt), 'cleared');
    assert.equal(st.get(people.R.attempt), 'invalid');
  });

  await t.test('the candidate sees a final "invalid" with its reason, never a review in progress', async () => {
    assert.equal((await people.G.c.get(`/candidate/attempts/${people.G.attempt}/receipt`)).body.integrity, null);
    assert.equal((await people.A.c.get(`/candidate/attempts/${people.A.attempt}/receipt`)).body.integrity, null);
    const r = (await people.R.c.get(`/candidate/attempts/${people.R.attempt}/receipt`)).body.integrity;
    assert.equal(r.status, 'invalid');
    assert.equal(r.reason, 'A phone was seen in your hand twice during the exam.');
    assert.equal(r.canAppeal, true);
  });

  await t.test('one appeal, decided by a person who did not review it', async () => {
    assert.equal((await people.R.c.post(`/candidate/attempts/${people.R.attempt}/appeal`, { body: 'short' })).status, 400);
    assert.equal((await people.G.c.post(`/candidate/attempts/${people.G.attempt}/appeal`, { body: 'I want to appeal even though nothing happened to me.' })).status, 409);
    const ok = await people.R.c.post(`/candidate/attempts/${people.R.attempt}/appeal`, { body: 'It was my calculator, allowed by the rules. I can show it on a video call.' });
    assert.equal(ok.status, 200);
    assert.equal((await people.R.c.post(`/candidate/attempts/${people.R.attempt}/appeal`, { body: 'Appealing a second time with more words here.' })).status, 409);
    const appealId = ok.body.appealId as string;
    await assert.rejects(integrity.decideAppeal(db, rev('r9'), appealId, { overturn: true, note: 'Looks fine to me.', message: 'Your appeal was accepted.' }), /role does not include/);
    await assert.rejects(integrity.decideAppeal(db, lead('L1'), appealId, { overturn: false, note: 'I stand by my decision.', message: 'Your appeal was not accepted.' }), /reviewed this attempt/);
    // Pictures stay while the appeal is open, even after 90 days.
    advance(91 * DAY);
    await engine.housekeeping(clock);
    assert.ok(!removed.some((k) => k.includes(people.R.attempt)), 'open appeal: pictures kept');
    assert.ok(removed.some((k) => k.includes(people.G.attempt)), 'others deleted after 90 days');
    // 91 days later the candidates sign in again (sessions last 7 days).
    for (const [k, p] of Object.entries(people)) assert.equal((await p.c.post('/candidate/auth/login', { email: `${k.toLowerCase()}@int.in`, password: 'exam-pass-123' })).status, 200);
    assert.equal((await integrity.decideAppeal(db, lead('L2'), appealId, { overturn: true, note: 'Video call: a basic calculator, allowed.', message: 'We checked your appeal: it was an allowed calculator. Your exam counts.' })).status, 'overturned');
    const r = (await people.R.c.get(`/candidate/attempts/${people.R.attempt}/receipt`)).body.integrity;
    assert.equal(r.status, 'cleared');
    assert.equal(r.appeal.status, 'overturned');
    assert.match(r.appeal.message, /allowed calculator/);
  });

  await t.test('appeals close after 14 days; pictures go 30 days after an appeal closes; deletions are logged', async () => {
    const x = (await people.X.c.get(`/candidate/attempts/${people.X.attempt}/receipt`)).body.integrity;
    assert.equal(x.canAppeal, false, '91 days later');
    assert.equal((await people.X.c.post(`/candidate/attempts/${people.X.attempt}/appeal`, { body: 'Too late, but I am trying to appeal anyway now.' })).status, 409);
    await engine.housekeeping(clock);
    assert.ok(!removed.some((k) => k.includes(people.R.attempt)), 'appeal just closed: kept 30 more days');
    advance(31 * DAY);
    await engine.housekeeping(clock);
    assert.ok(removed.some((k) => k.includes(people.R.attempt)));
    assert.equal(removed.length, 8, 'every picture, once');
    const left = (await db.query(`SELECT 1 FROM ex_media WHERE status <> 'deleted'`)).rows.length;
    assert.equal(left, 0);
    assert.ok((await db.query(`SELECT 1 FROM ex_audit WHERE action = 'retention.media_deleted'`)).rows.length >= 2);
    assert.ok((await verifyAuditChain(db)).ok);
  });
});

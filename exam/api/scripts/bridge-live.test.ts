/**
 * TiEEdu Exam E3d: SSO from tieedu.in and results back, against a fake
 * tieedu.in that checks signatures with its own code (as the real one does).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import crypto from 'node:crypto';
import express from 'express';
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
import * as bridgeSvc from '../src/services/bridge';
import * as integrity from '../src/services/integrity';
import { createRunnerEngine } from '../src/runner/engine';
import type { CodeExecutor } from '../src/runner/judge';
import { decryptFromBrowserFormat } from '../src/lib/crypto';
import { verifyAuditChain } from '../src/audit/ledger';
import { parseDataKey, type BridgeConfig } from '../src/config';

const KEY = parseDataKey('d4'.repeat(32));
const SECRETS = { introspect: 'intro-'.padEnd(40, 'x'), webhook: 'hook-'.padEnd(40, 'y') };
const noExec: CodeExecutor = { configured: false, execute: async () => ({ status: 'system_error', stdout: '', stderr: '', ms: 0 }) };

/** A stand-in for tieedu.in's bridge routes, verifying signatures independently. */
function fakeTieedu() {
  const tokens = new Map<string, Record<string, unknown>>();
  const used = new Set<string>();
  const events: Record<string, unknown>[] = [];
  const state = { failEvents: 0, badSignatures: 0 };
  const app = express();
  app.use(express.json({ verify: (req: any, _res, buf) => (req.rawBody = buf.toString('utf8')) }));
  const verify = (req: any, secret: string) => {
    const ts = req.get('x-bridge-timestamp');
    const sig = req.get('x-bridge-signature');
    if (req.get('x-bridge-provider') !== 'tieedu_exam' || !ts || !sig) return false;
    if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
    const expected = crypto.createHmac('sha256', secret).update(`${ts}.${req.rawBody}`).digest('hex');
    return expected.length === sig.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
  };
  app.post('/api/bridge/introspect', (req, res) => {
    if (!verify(req, SECRETS.introspect)) {
      state.badSignatures++;
      return res.status(401).json({ error: 'bad_signature' });
    }
    const t = String(req.body?.token || '');
    if (!tokens.has(t) || used.has(t)) return res.status(401).json({ error: 'invalid_token', message: 'Launch token is invalid, expired or already used.' });
    used.add(t);
    res.json({ ok: true, ...tokens.get(t) });
  });
  app.post('/api/bridge/events', (req, res) => {
    if (!verify(req, SECRETS.webhook)) {
      state.badSignatures++;
      return res.status(401).json({ error: 'bad_signature' });
    }
    if (state.failEvents > 0) {
      state.failEvents--;
      return res.status(503).json({ error: 'pg_unavailable' });
    }
    events.push(req.body);
    res.json({ ok: true });
  });
  return { app, tokens, events, state };
}

test('E3d: tieedu.in SSO and results back', async (t) => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  assert.deepEqual(await migrate(db), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  const fake = fakeTieedu();
  const fs = fake.app.listen(0, '127.0.0.1');
  await new Promise((r) => fs.once('listening', r));
  const cfg: BridgeConfig = { baseUrl: `http://127.0.0.1:${(fs.address() as AddressInfo).port}/api/bridge`, provider: 'tieedu_exam', introspectSecret: SECRETS.introspect, webhookSecret: SECRETS.webhook };
  const engine = createRunnerEngine(db, KEY, noExec, 2, cfg);
  const app = createApp({ db, dataKey: KEY, superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test', engine, bridge: cfg });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const off = createApp({ db, dataKey: KEY, superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test' });
  const offServer = off.listen(0, '127.0.0.1');
  await new Promise((r) => offServer.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => { server.close(); offServer.close(); fs.close(); await pg.close(); });

  const call = async (url: string, method: string, path: string, body?: unknown, cookie?: string) => {
    const res = await fetch(`${url}/v1${path}`, { method, headers: { 'content-type': 'application/json', 'x-exam-client': 'web', ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    return { status: res.status, body: (await res.json().catch(() => ({}))) as any, cookie: set };
  };

  // A TiEEdu exam (window, L0) that tieedu.in's mock drive points at.
  const ctx = (id: string): StaffCtx => ({ staffId: id, email: `${id}@t.in`, roles: ['super_admin'], perms: permissionsFor(['super_admin']), ip: null, now: new Date() });
  const { bankId } = await content.createBank(db, ctx('s-a'), { name: 'Mock bank', codePrefix: 'MOK', topics: [{ label: 'Quant' }] });
  for (let i = 0; i < 2; i++) {
    const it = await content.createItem(db, ctx('s-a'), bankId, { kind: 'mcq_single', topic: 'quant', difficulty: 'easy', content: { stem: `Mock question ${i}: which option is the right one here?`, options: ['a', 'b', 'c', 'd'], answer: ['B'], explanation: 'The second option is right as explained.' } }, KEY);
    await content.submitItem(db, ctx('s-a'), it.itemId, {}, KEY);
    await content.reviewItem(db, ctx('s-b'), it.itemId, { decision: 'approve', blindAnswer: ['B'] }, KEY);
  }
  const { assessmentId } = await assessments.createAssessment(db, ctx('s-a'), { title: 'TCS NQT mock (TiEEdu)' });
  await assessments.updateAssessment(db, ctx('s-a'), assessmentId, { spec: { variety: 'fixed', sections: [{ key: 'q', title: 'Quant', minutes: 10, marks: { correct: 5, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 2 }] }] } });
  await assessments.requestPublish(db, ctx('s-a'), assessmentId, {});
  await assessments.decidePublish(db, ctx('s-b'), assessmentId, true, {});
  const now = new Date();
  const { sittingId } = await sittings.createSitting(db, ctx('s-a'), { assessmentId, title: 'NQT mock drive', mode: 'window', level: 'L0', opensAt: new Date(now.getTime() - 60_000).toISOString(), closesAt: new Date(now.getTime() + 86400_000).toISOString() });

  const claim = (sub: string, email: string, extra: Record<string, unknown> = {}) => ({ sub, drive_id: 'mock-drive-1', test_id: 'test-1', provider_exam_id: sittingId, name: 'Riya Singh', email, return_url: 'https://tieedu.in/mock-drive/drives/mock-drive-1', ...extra });
  const token = () => crypto.randomBytes(32).toString('base64url');

  let cookie = '';
  let examId = '';
  await t.test('SSO: one click from tieedu.in, signed in and on the lobby', async () => {
    assert.equal((await call(base, 'POST', '/sso/tieedu', { token: 'bad' })).status, 400);
    assert.equal((await call(base, 'POST', '/sso/tieedu', { token: token() })).status, 401, 'tieedu.in does not know it');
    const tk = token();
    fake.tokens.set(tk, claim('user-riya', 'Riya@Example.com'));
    const r = await call(base, 'POST', '/sso/tieedu', { token: tk });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.redirect, `/exams/${sittingId}`);
    cookie = r.cookie;
    const me = await call(base, 'GET', '/candidate/me', undefined, cookie);
    assert.equal(me.body.candidate.email, 'riya@example.com');
    examId = me.body.candidate.examId;
    assert.match(examId, /^TXM-/);
    assert.equal((await call(base, 'GET', '/candidate/sittings', undefined, cookie)).body.sittings.length, 1, 'on the roster');
    assert.equal(fake.state.badSignatures, 0, 'tieedu.in accepted our signature');
    const replay = await call(base, 'POST', '/sso/tieedu', { token: tk });
    assert.equal(replay.status, 401, 'a launch link works once');
    assert.equal((await call(base, 'POST', '/candidate/auth/login', { email: 'riya@example.com', password: 'sso:tieedu' })).status, 401, 'no password login for an SSO-only account');
  });

  await t.test('the same tieedu.in user comes back to the same Exam ID', async () => {
    const tk = token();
    fake.tokens.set(tk, claim('user-riya', 'riya.new@example.com'));
    const r = await call(base, 'POST', '/sso/tieedu', { token: tk });
    assert.equal((await call(base, 'GET', '/candidate/me', undefined, r.cookie)).body.candidate.examId, examId);
  });

  await t.test('refusals: existing Exam account with the email, unknown exam, company exam, bridge off', async () => {
    await call(base, 'POST', '/candidate/auth/signup', { name: 'Ravi', email: 'ravi@example.com', password: 'exam-pass-123' });
    const tk = token();
    fake.tokens.set(tk, claim('user-ravi', 'ravi@example.com'));
    const clash = await call(base, 'POST', '/sso/tieedu', { token: tk });
    assert.equal(clash.status, 409);
    assert.match(clash.body.error, /already uses your email/);
    const tk2 = token();
    fake.tokens.set(tk2, claim('user-x', 'x@example.com', { provider_exam_id: 'nope' }));
    assert.equal((await call(base, 'POST', '/sso/tieedu', { token: tk2 })).status, 409);
    const offUrl = `http://127.0.0.1:${(offServer.address() as AddressInfo).port}`;
    assert.equal((await call(offUrl, 'POST', '/sso/tieedu', { token: token() })).status, 503);
  });

  await t.test('results go back to tieedu.in, signed, once each, with retries', async () => {
    const o = await call(base, 'POST', `/candidate/sittings/${sittingId}/open`, {}, cookie);
    const pre = await call(base, 'GET', `/candidate/attempts/${o.body.attemptId}/paper`, undefined, cookie);
    const st = await call(base, 'POST', `/candidate/attempts/${o.body.attemptId}/start`, { client: {} }, cookie);
    const paper = JSON.parse(decryptFromBrowserFormat(pre.body.blob, Buffer.from(st.body.key, 'base64')));
    const items = paper.sections.flatMap((s: any) => s.items);
    await call(base, 'POST', `/candidate/attempts/${o.body.attemptId}/answers`, { answers: [{ itemId: items[0].item_id, response: ['B'], seq: 1 }, { itemId: items[1].item_id, response: ['A'], seq: 1 }] }, cookie);
    fake.state.failEvents = 1; // tieedu.in is briefly down
    assert.deepEqual(await engine.flushBridge(new Date()), { sent: 0, failed: 1 });
    const pending = (await db.query<{ attempts: number; last_error: string }>(`SELECT attempts, last_error FROM ex_bridge_outbox WHERE event_type = 'attempt.started'`)).rows[0];
    assert.equal(Number(pending.attempts), 1);
    assert.match(pending.last_error, /503/);
    assert.deepEqual(await engine.flushBridge(new Date(Date.now() + 2 * 60_000)), { sent: 1, failed: 0 }, 'retried after the back-off');
    const sub = await call(base, 'POST', `/candidate/attempts/${o.body.attemptId}/submit`, {}, cookie);
    assert.equal(sub.status, 200);
    assert.deepEqual(await engine.flushBridge(new Date(Date.now() + 5 * 60_000)), { sent: 1, failed: 0 });
    assert.deepEqual(fake.events.map((e) => e.event_type), ['attempt.started', 'attempt.completed']);
    const done = fake.events[1];
    assert.equal(done.tieedu_user_id, 'user-riya');
    assert.equal(done.drive_id, 'mock-drive-1');
    assert.equal(done.test_id, 'test-1');
    assert.equal(done.provider_attempt_id, o.body.attemptId);
    assert.equal(done.score, 5);
    assert.equal(done.max_score, 10);
    assert.equal(done.percentage, 50);
    assert.equal(done.disqualified, false);
    assert.equal(fake.state.badSignatures, 0);
    assert.equal(await bridgeSvc.enqueueAttemptEvent(db, o.body.attemptId, 'attempt.completed', new Date()), false, 'never twice');
    const rec = await call(base, 'GET', `/candidate/attempts/${o.body.attemptId}/receipt`, undefined, cookie);
    assert.equal(rec.body.returnUrl, 'https://tieedu.in/mock-drive/drives/mock-drive-1', 'back-to-tieedu link');
  });

  await t.test('after 12 failed tries an event is marked failed; the exam team can retry', async () => {
    await db.query(`INSERT INTO ex_bridge_outbox (event_id, attempt_id, event_type, payload, attempts, next_attempt_at) VALUES ('ev-x', 'att-x', 'attempt.started', '{"event_id":"ev-x"}', 11, NOW() - INTERVAL '1 minute')`);
    fake.state.failEvents = 5;
    await engine.flushBridge(new Date());
    assert.equal((await db.query<{ status: string }>(`SELECT status FROM ex_bridge_outbox WHERE event_id = 'ev-x'`)).rows[0].status, 'failed');
    const status = await bridgeSvc.bridgeStatus(db, ctx('s-a'), cfg);
    assert.equal(status.configured, true);
    assert.equal(status.failed.length, 1);
    assert.equal(status.launches.length, 2);
    assert.equal((await bridgeSvc.retryFailed(db, ctx('s-a'), new Date())).requeued, 1);
  });

  await t.test('a candidate who did not come from tieedu.in sends nothing back', async () => {
    const before = (await db.query<{ n: string }>('SELECT COUNT(*)::INT AS n FROM ex_bridge_outbox')).rows[0].n;
    const login = await call(base, 'POST', '/candidate/auth/login', { email: 'ravi@example.com', password: 'exam-pass-123' });
    await sittings.addCandidates(db, ctx('s-a'), sittingId, { identifiers: 'ravi@example.com' });
    const o = await call(base, 'POST', `/candidate/sittings/${sittingId}/open`, {}, login.cookie);
    await call(base, 'POST', `/candidate/attempts/${o.body.attemptId}/start`, { client: {} }, login.cookie);
    await call(base, 'POST', `/candidate/attempts/${o.body.attemptId}/submit`, {}, login.cookie);
    assert.equal((await db.query<{ n: string }>('SELECT COUNT(*)::INT AS n FROM ex_bridge_outbox')).rows[0].n, before);
  });

  await t.test('E8b on demand: a skill test or mock gets a personal sitting per launch; retakes get new ones', async () => {
    const od = await sittings.createSitting(db, ctx('s-a'), { assessmentId, title: 'Python skill test', onDemand: true, level: 'L1', opensAt: new Date(Date.now() - 60_000).toISOString(), closesAt: new Date(Date.now() + 365 * 86400_000).toISOString() });
    await assert.rejects(sittings.createSitting(db, ctx('s-a'), { assessmentId, title: 'SEB on demand', onDemand: true, level: 'L3', opensAt: new Date(Date.now() - 60_000).toISOString(), closesAt: new Date(Date.now() + 86400_000).toISOString() }), /L0, L1 or L2/);
    await assert.rejects(sittings.addCandidates(db, ctx('s-a'), od.sittingId, { identifiers: 'ravi@example.com' }), /no roster/);
    const skillClaim = (sub: string, email: string) => claim(sub, email, { drive_id: '__skill_test__', test_id: 'skill-assess-py', provider_exam_id: od.sittingId, return_url: 'https://tieedu.in/skill-test/python' });
    const launch = async (sub: string, email: string) => {
      const tk = token();
      fake.tokens.set(tk, skillClaim(sub, email));
      return call(base, 'POST', '/sso/tieedu', { token: tk });
    };
    const first = await launch('user-asha', 'asha@example.com');
    assert.equal(first.status, 200, JSON.stringify(first.body));
    const personal1 = first.body.redirect.split('/').pop();
    assert.notEqual(personal1, od.sittingId, 'a personal sitting, not the template');
    const again = await launch('user-asha', 'asha@example.com');
    assert.equal(again.body.redirect, first.body.redirect, 'pressing Start again resumes the same one');
    const other = await launch('user-kabir', 'kabir@example.com');
    assert.notEqual(other.body.redirect, first.body.redirect, 'each student has their own');
    // Sit it.
    const o = await call(base, 'POST', `/candidate/sittings/${personal1}/open`, {}, first.cookie);
    const pre = await call(base, 'GET', `/candidate/attempts/${o.body.attemptId}/paper`, undefined, first.cookie);
    const st = await call(base, 'POST', `/candidate/attempts/${o.body.attemptId}/start`, { client: { fullscreen: true } }, first.cookie);
    assert.equal(st.status, 200, JSON.stringify(st.body));
    const items = JSON.parse(decryptFromBrowserFormat(pre.body.blob, Buffer.from(st.body.key, 'base64'))).sections.flatMap((s: any) => s.items);
    await call(base, 'POST', `/candidate/attempts/${o.body.attemptId}/answers`, { answers: items.map((it: any) => ({ itemId: it.item_id, response: ['B'], seq: 1 })) }, first.cookie);
    assert.equal((await call(base, 'POST', `/candidate/attempts/${o.body.attemptId}/submit`, {}, first.cookie)).status, 200);
    fake.events.length = 0;
    fake.state.failEvents = 0; // an earlier check left tieedu.in 'down'
    await engine.flushBridge(new Date()); // signatures carry the time: tieedu.in refuses stale ones
    const done = fake.events.find((e) => e.event_type === 'attempt.completed')!;
    assert.equal(done.drive_id, '__skill_test__', 'tieedu.in gets its own references back');
    assert.equal(done.test_id, 'skill-assess-py');
    assert.equal(done.percentage, 100);
    assert.ok(Array.isArray(done.sections) && (done.sections as any[])[0].correct === 2);
    // E8d: topic (domain) scores travel with the result.
    assert.deepEqual((done.topics as any[]).map((x) => [x.section, x.key, x.correct, x.total]), [['q', 'quant', 2, 2]]);
    // E8d: the integrity outcome follows once it is settled (clear by rule here).
    await integrity.recompute(db, ctx('s-a'), KEY, personal1);
    // 100% in a fraction of the time rates amber: nothing is sent while people review it.
    fake.events.length = 0;
    await engine.flushBridge(new Date());
    assert.equal(fake.events.filter((e) => e.event_type === 'attempt.reviewed').length, 0, 'held while under review');
    await integrity.vote(db, ctx('s-c'), o.body.attemptId, { vote: 'clear', note: 'Checked the answers and timeline; a strong, fast candidate.' });
    await engine.flushBridge(new Date());
    const reviewed = fake.events.find((e) => e.event_type === 'attempt.reviewed');
    assert.ok(reviewed, 'reviewed event sent once people decided');
    assert.equal(reviewed!.verdict, 'clear');
    assert.equal(reviewed!.drive_id, '__skill_test__');
    // A retake (tieedu.in decided to issue another launch) is a NEW personal sitting.
    const retake = await launch('user-asha', 'asha@example.com');
    assert.notEqual(retake.body.redirect, first.body.redirect);
    // A personal sitting is never a launch target itself.
    const tk = token();
    fake.tokens.set(tk, claim('user-asha', 'asha@example.com', { provider_exam_id: personal1 }));
    assert.equal((await call(base, 'POST', '/sso/tieedu', { token: tk })).status, 409);
    // The exam team sees one row for the test, with every student's attempt under it.
    const list = await sittings.listSittings(db, ctx('s-a'));
    assert.equal(list.filter((x: any) => x.title === 'Python skill test').length, 1);
    const row: any = list.find((x: any) => x.title === 'Python skill test');
    assert.equal(row.submitted, 1);
    const detail: any = await sittings.getSitting(db, ctx('s-a'), od.sittingId);
    assert.equal(detail.personal.length, 3);
    assert.equal(detail.personal.filter((p: any) => p.status === 'submitted').length, 1);
  });

  await t.test('audit chain intact', async () => {
    assert.equal((await verifyAuditChain(db)).ok, true);
    const acts = (await db.query<{ action: string }>('SELECT DISTINCT action FROM ex_audit')).rows.map((r) => r.action);
    for (const a of ['candidate.created_from_tieedu', 'candidate.sso_login', 'bridge.retry_failed']) assert.ok(acts.includes(a), a);
  });
});

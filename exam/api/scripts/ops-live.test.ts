/**
 * TiEEdu Exam E9b: operations. Deploy freeze, the detailed health check,
 * extra time for everyone after a problem on our side, alert rules, and the
 * monitor script run for real against a live API and a webhook.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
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
import { alertsFor, dueAlerts, freezeStatus } from '../src/services/opsHealth';
import { verifyAuditChain } from '../src/audit/ledger';
import { parseDataKey } from '../src/config';

const MIN = 60_000;
const KEY = parseDataKey('a7'.repeat(32));
const TOKEN = 'health-token-for-tests-0123456789';

test('alert rules (pure)', () => {
  const quiet = { ok: true, db: { ok: true, ms: 5 }, engine: { lastTickAt: new Date(), ageSec: 3 }, queues: { gradingQueued: 0, gradingErrors: 0, outboxPending: 0, outboxFailed: 0, scorePending: 0 }, live: { frozen: false, writing: 0, inLobby: 0, scheduled: [], reasons: [] } };
  assert.deepEqual(alertsFor({ health: quiet, cpuLoad1: 1, cpus: 4, memUsedPct: 50, diskFreePct: 40 }), []);
  const busy = { ...quiet, live: { ...quiet.live, frozen: true, writing: 120 } };
  const a = alertsFor({ health: busy, cpuLoad1: 3.6, cpus: 4, memUsedPct: 90, diskFreePct: 4 });
  assert.deepEqual(a.map((x) => [x.key, x.level]), [['cpu', 'critical'], ['ram', 'critical'], ['disk', 'critical']], 'during a live exam CPU and RAM are critical');
  assert.equal(alertsFor({ health: quiet, cpuLoad1: 3.6, cpus: 4, memUsedPct: 50, diskFreePct: 40 })[0].level, 'warning', 'no exam: a warning');
  assert.deepEqual(alertsFor({ health: null, cpuLoad1: 0, cpus: 4, memUsedPct: 10, diskFreePct: 50 }).map((x) => x.key), ['api_down']);
  assert.ok(alertsFor({ health: { ...quiet, engine: { lastTickAt: null, ageSec: 120 } }, cpuLoad1: 0, cpus: 4, memUsedPct: 10, diskFreePct: 50 }).some((x) => x.key === 'engine_stalled'));
  // Sent once, again after 30 minutes, and "cleared" when gone.
  const t0 = 1_000_000;
  const r1 = dueAlerts(a, {}, t0);
  assert.equal(r1.send.length, 3);
  const r2 = dueAlerts(a, r1.next, t0 + 5 * MIN);
  assert.equal(r2.send.length, 0, 'not repeated within 30 minutes');
  assert.equal(dueAlerts(a, r1.next, t0 + 31 * MIN).send.length, 3);
  assert.deepEqual(dueAlerts([], r1.next, t0 + MIN).cleared.sort(), ['cpu', 'disk', 'ram']);
});

test('live: freeze, deep health, extra time for everyone, the monitor script', async (t) => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  await migrate(db);
  const app = createApp({ db, dataKey: KEY, superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test', healthToken: TOKEN });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const noToken = createApp({ db, dataKey: KEY, superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test' });
  const server2 = noToken.listen(0, '127.0.0.1');
  await new Promise((r) => server2.once('listening', r));
  t.after(async () => { server.close(); server2.close(); await pg.close(); });
  const call = async (url: string, method: string, p: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(`${url}/v1${p}`, { method, headers: { 'content-type': 'application/json', 'x-exam-client': 'web', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, cookie: res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '), body: (await res.json().catch(() => ({}))) as any };
  };

  const ctx = (id: string): StaffCtx => ({ staffId: id, email: `${id}@t.in`, roles: ['super_admin'], perms: permissionsFor(['super_admin']), ip: null, now: new Date() });
  const { bankId } = await content.createBank(db, ctx('s-a'), { name: 'Ops bank', codePrefix: 'OPS', topics: [{ label: 'Quant' }] });
  const it = await content.createItem(db, ctx('s-a'), bankId, { kind: 'mcq_single', topic: 'quant', difficulty: 'easy', content: { stem: 'Ops question: which option is the right one here?', options: ['a', 'b', 'c', 'd'], answer: ['B'], explanation: 'The second one as explained.' } }, KEY);
  await content.submitItem(db, ctx('s-a'), it.itemId, {}, KEY);
  await content.reviewItem(db, ctx('s-b'), it.itemId, { decision: 'approve', blindAnswer: ['B'] }, KEY);
  const { assessmentId } = await assessments.createAssessment(db, ctx('s-a'), { title: 'Ops test' });
  await assessments.updateAssessment(db, ctx('s-a'), assessmentId, { spec: { variety: 'fixed', sections: [{ key: 'q', title: 'Q', minutes: 30, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 1 }] }] } });
  await assessments.requestPublish(db, ctx('s-a'), assessmentId, {});
  await assessments.decidePublish(db, ctx('s-b'), assessmentId, true, {});
  const now = Date.now();
  const iso = (m: number) => new Date(now + m * MIN).toISOString();

  await t.test('deploy freeze: open window with nobody in it is fine; a scheduled exam soon, or anyone writing, is not', async () => {
    assert.equal((await freezeStatus(db, new Date())).frozen, false, 'nothing at all');
    const win = await sittings.createSitting(db, ctx('s-a'), { assessmentId, title: 'Practice window', mode: 'window', level: 'L0', opensAt: iso(-1), closesAt: iso(7 * 24 * 60) });
    assert.equal((await freezeStatus(db, new Date())).frozen, false, 'an open window that nobody is in');
    const sch = await sittings.createSitting(db, ctx('s-a'), { assessmentId, title: 'Slot 1', mode: 'scheduled', level: 'L0', opensAt: iso(45), closesAt: iso(120) });
    const f = await freezeStatus(db, new Date());
    assert.equal(f.frozen, true);
    assert.match(f.reasons.join(' '), /"Slot 1" starts/);
    assert.equal((await freezeStatus(db, new Date(now + 200 * MIN))).scheduled.length, 0, 'after it ends');
    await sittings.cancelSitting(db, ctx('s-a'), sch.sittingId, { reason: 'Moved to next week for the lab' });
    // Someone writing in the window.
    const s = await call(base, 'POST', '/candidate/auth/signup', { name: 'Ops Candidate', email: 'ops@x.in', password: 'Quiet-Lantern-Path-82' });
    await sittings.addCandidates(db, ctx('s-a'), win.sittingId, { identifiers: 'ops@x.in' });
    const o = await call(base, 'POST', `/candidate/sittings/${win.sittingId}/open`, {}, { cookie: s.cookie });
    await call(base, 'POST', `/candidate/attempts/${o.body.attemptId}/start`, { client: {} }, { cookie: s.cookie });
    const w = await freezeStatus(db, new Date());
    assert.equal(w.writing, 1);
    assert.equal(w.frozen, true);
  });

  await t.test('deep health: only with the token; reports the engine, queues and live exams', async () => {
    assert.equal((await call(server2Url(), 'GET', '/health/deep', undefined, { 'x-health-token': TOKEN })).status, 404, 'not configured: no route');
    assert.equal((await call(base, 'GET', '/health/deep')).status, 404);
    assert.equal((await call(base, 'GET', '/health/deep', undefined, { 'x-health-token': TOKEN.replace(/.$/, 'x') })).status, 404);
    const h = await call(base, 'GET', '/health/deep', undefined, { 'x-health-token': TOKEN });
    assert.equal(h.status, 200);
    assert.equal(h.body.db.ok, true);
    assert.equal(h.body.live.writing, 1);
    assert.equal(typeof h.body.queues.outboxFailed, 'number');
    assert.equal((await call(base, 'GET', '/health')).body.ok, true, 'the plain check stays public and small');
  });
  function server2Url() {
    return `http://127.0.0.1:${(server2.address() as AddressInfo).port}`;
  }

  await t.test('a problem on our side: everyone writing gets the same extra time and a message', async () => {
    const win = (await db.query<{ sitting_id: string }>(`SELECT sitting_id FROM ex_sitting WHERE title = 'Practice window'`)).rows[0].sitting_id;
    const before = (await db.query<{ ends_at: Date }>(`SELECT ends_at FROM ex_attempt WHERE sitting_id = $1`, [win])).rows[0].ends_at;
    await assert.rejects(sittings.extendAll(db, ctx('s-a'), win, { minutes: 10, reason: 'short' }), /what went wrong/);
    const r = await sittings.extendAll(db, ctx('s-a'), win, { minutes: 10, reason: 'Server slow for 8 minutes at 10:40' });
    assert.equal(r.extended, 1);
    const after = (await db.query<{ ends_at: Date }>(`SELECT ends_at FROM ex_attempt WHERE sitting_id = $1`, [win])).rows[0].ends_at;
    assert.equal(new Date(after).getTime() - new Date(before).getTime(), 10 * MIN);
    const msg = (await db.query<{ body: string }>(`SELECT body FROM ex_proctor_message WHERE sitting_id = $1`, [win])).rows[0];
    assert.match(msg.body, /problem on our side.*10 extra minute/);
    assert.equal((await verifyAuditChain(db)).ok, true);
  });

  await t.test('the monitor script: reads the health check and posts alerts once', async () => {
    const got: string[] = [];
    const hook = http.createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => { got.push(JSON.parse(raw).text); res.end('ok'); });
    });
    hook.listen(0, '127.0.0.1');
    await new Promise((r) => hook.once('listening', r));
    t.after(() => hook.close());
    const state = path.join(os.tmpdir(), `exam-monitor-test-${process.pid}.json`);
    const run = (env: Record<string, string>) =>
      new Promise<{ code: number; out: string }>((resolve) => {
        execFile(process.execPath, [require.resolve('ts-node/dist/bin.js'), '--transpile-only', path.join(__dirname, 'monitor.ts')], { env: { ...process.env, ...env }, timeout: 60_000 }, (err, stdout) =>
          resolve({ code: err ? Number((err as any).code ?? 1) : 0, out: String(stdout) })
        );
      });
    const env = { EXAM_MONITOR_HOST: 'off', EXAM_MONITOR_URL: base, EXAM_HEALTH_TOKEN: TOKEN, EXAM_ALERT_WEBHOOK: `http://127.0.0.1:${(hook.address() as AddressInfo).port}/`, EXAM_MONITOR_STATE: state };
    // The engine is not running in this test app, so there is no heartbeat yet: healthy. A wrong token = "API not answering".
    const bad = await run({ ...env, EXAM_HEALTH_TOKEN: 'wrong-token-wrong-token-xx' });
    assert.equal(bad.code, 2, 'critical');
    assert.match(bad.out, /not answering its health check/);
    assert.equal(got.length, 1);
    assert.match(got[0], /🔴 TiEEdu Exam/);
    const again = await run({ ...env, EXAM_HEALTH_TOKEN: 'wrong-token-wrong-token-xx' });
    assert.equal(got.length, 1, 'not sent twice within 30 minutes');
    assert.match(again.out, /already sent/);
    const ok = await run(env);
    assert.match(ok.out, /cleared \(api_down\)/);
    assert.equal(got.length, 2);
    assert.match(got[1], /🟢/);
  });
});

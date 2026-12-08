/**
 * TiEEdu Exam E8d-1 (live): timed sections, late entry, topic scores and the
 * second scorer holding a result back when the two scorers disagree.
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
import { finalizeScore } from '../src/services/attempts';
import { createRunnerEngine } from '../src/runner/engine';
import type { CodeExecutor } from '../src/runner/judge';
import { decryptFromBrowserFormat } from '../src/lib/crypto';
import { verifyAuditChain } from '../src/audit/ledger';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-20T08:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const MIN = 60_000;
const KEY = parseDataKey('e5'.repeat(32));
const noExec: CodeExecutor = { configured: false, execute: async () => ({ status: 'system_error', stdout: '', stderr: '', ms: 0 }) };

test('E8d-1: timed sections, late entry, topic scores, second scorer', async (t) => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  assert.deepEqual(await migrate(db), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  const engine = createRunnerEngine(db, KEY, noExec, 2);
  const app = createApp({ db, dataKey: KEY, superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test', now: () => clock, engine });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => { server.close(); await pg.close(); });
  const call = async (method: string, path: string, body?: unknown, cookie?: string) => {
    const res = await fetch(`${base}/v1${path}`, { method, headers: { 'content-type': 'application/json', 'x-exam-client': 'web', ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    return { status: res.status, body: (await res.json().catch(() => ({}))) as any, cookie: set };
  };

  // A Fellowship-like paper: two timed sections, items in two topics.
  const ctx = (id: string): StaffCtx => ({ staffId: id, email: `${id}@t.in`, roles: ['super_admin'], perms: permissionsFor(['super_admin']), ip: null, now: clock });
  const { bankId } = await content.createBank(db, ctx('s-a'), { name: 'Entry bank', codePrefix: 'ENT', topics: [{ label: 'Web' }, { label: 'Python AI', key: 'python_ai' }] });
  for (const topic of ['web', 'python_ai']) for (let i = 0; i < 2; i++) {
    const it = await content.createItem(db, ctx('s-a'), bankId, { kind: 'mcq_single', topic, difficulty: 'easy', content: { stem: `Entry ${topic} question ${i}: which option is right here?`, options: ['a', 'b', 'c', 'd'], answer: ['B'], explanation: 'The second one, as worked out in class.' } }, KEY);
    await content.submitItem(db, ctx('s-a'), it.itemId, {}, KEY);
    await content.reviewItem(db, ctx('s-b'), it.itemId, { decision: 'approve', blindAnswer: ['B'] }, KEY);
  }
  const { assessmentId } = await assessments.createAssessment(db, ctx('s-a'), { title: 'Entry test (timed sections)' });
  await assessments.updateAssessment(db, ctx('s-a'), assessmentId, { spec: { variety: 'fixed', timed_sections: true, sections: [
    { key: 'B1', title: 'Web', minutes: 10, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'web', difficulty: 'easy', count: 2 }] },
    { key: 'B2', title: 'Python and AI', minutes: 10, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'python_ai', difficulty: 'easy', count: 2 }] },
  ] } });
  await assessments.requestPublish(db, ctx('s-a'), assessmentId, {});
  await assessments.decidePublish(db, ctx('s-b'), assessmentId, true, {});
  assert.equal((await assessments.getPublishedVersion(db, assessmentId, 1))?.spec.timed_sections, true);

  const opens = new Date(clock.getTime() + 60 * MIN);
  await assert.rejects(sittings.createSitting(db, ctx('s-a'), { assessmentId, title: 'Window late', mode: 'window', level: 'L0', lateEntryMinutes: 10, opensAt: opens.toISOString(), closesAt: new Date(opens.getTime() + 120 * MIN).toISOString() }), /scheduled/);
  const { sittingId } = await sittings.createSitting(db, ctx('s-a'), { assessmentId, title: 'Entry test slot 1', mode: 'scheduled', level: 'L0', lateEntryMinutes: 15, opensAt: opens.toISOString(), closesAt: new Date(opens.getTime() + 60 * MIN).toISOString() });

  const student = async (name: string, email: string) => {
    const s = await call('POST', '/candidate/auth/signup', { name, email, password: 'Quiet-Lantern-Path-82' });
    await sittings.addCandidates(db, ctx('s-a'), sittingId, { identifiers: email });
    return s.cookie;
  };
  const riya = await student('Riya Singh', 'riya@example.com');
  const late = await student('Late Lal', 'late@example.com');
  advance(45 * MIN);
  const o = await call('POST', `/candidate/sittings/${sittingId}/open`, {}, riya);
  const attemptId = o.body.attemptId;
  const pre = await call('GET', `/candidate/attempts/${attemptId}/paper`, undefined, riya);
  const lateOpen = await call('POST', `/candidate/sittings/${sittingId}/open`, {}, late);
  advance(15 * MIN); // the start
  const st = await call('POST', `/candidate/attempts/${attemptId}/start`, { client: {} }, riya);
  assert.equal(st.status, 200, JSON.stringify(st.body));
  const paper = JSON.parse(decryptFromBrowserFormat(pre.body.blob, Buffer.from(st.body.key, 'base64')));
  const s1 = paper.sections[0].items.map((i: any) => i.item_id);
  const s2 = paper.sections[1].items.map((i: any) => i.item_id);
  let seq = 1;
  const save = (ids: string[], resp = ['B']) => call('POST', `/candidate/attempts/${attemptId}/answers`, { answers: ids.map((id) => ({ itemId: id, response: resp, seq: seq++ })) }, riya);

  await t.test('only the current section can be answered', async () => {
    const state = await call('GET', `/candidate/attempts/${attemptId}/state`, undefined, riya);
    assert.equal(state.body.section.index, 0);
    assert.equal(new Date(state.body.section.endsAt).getTime(), clock.getTime() + 10 * MIN);
    assert.equal((await save([s1[0]])).status, 200);
    const early = await save([s2[0], s1[0]]);
    assert.equal(early.status, 200, 'the rest of the batch is saved');
    assert.deepEqual(early.body.locked, [s2[0]], 'not started yet: skipped');
    assert.equal(early.body.saved, 1);
  });

  await t.test('moving on early locks the finished section; the overall end comes forward', async () => {
    advance(4 * MIN);
    const nx = await call('POST', `/candidate/attempts/${attemptId}/next-section`, {}, riya);
    assert.equal(nx.status, 200, JSON.stringify(nx.body));
    assert.equal(nx.body.section.index, 1);
    assert.equal(nx.body.section.last, true);
    assert.equal(new Date(nx.body.endsAt).getTime(), clock.getTime() + 10 * MIN, 'started 4 min in; ends 10 min after moving on');
    advance(30_000);
    assert.deepEqual((await save([s1[1]])).body.locked, [s1[1]], 'section 1 is locked');
    const run = await call('POST', `/candidate/attempts/${attemptId}/runs`, { itemId: s1[1], code: 'x' }, riya);
    assert.equal(run.status, 400, 'runs: only coding (and the section check comes next)');
    assert.equal((await save(s2)).status, 200);
    assert.equal((await call('POST', `/candidate/attempts/${attemptId}/next-section`, {}, riya)).status, 409, 'no section after the last');
  });

  await t.test('extra time goes to the current section', async () => {
    assert.equal((await sittings.extendTime(db, ctx('s-a'), attemptId, { minutes: 5, reason: 'Power cut in lab 3, confirmed' })).extraMinutes, 5);
    const state = await call('GET', `/candidate/attempts/${attemptId}/state`, undefined, riya);
    assert.equal(new Date(state.body.section.endsAt).getTime(), new Date(state.body.endsAt).getTime());
    assert.equal(new Date(state.body.endsAt).getTime(), clock.getTime() - 30_000 + 15 * MIN);
  });

  await t.test('late entry closes 15 minutes after the start', async () => {
    advance(10 * MIN); // 14.5 min after the start
    // Late Lal opened the lobby on time but did not start; now it is 14.5 minutes in: allowed.
    // Move to 16 minutes: refused.
    advance(2 * MIN);
    const r = await call('POST', `/candidate/attempts/${lateOpen.body.attemptId}/start`, { client: {} }, late);
    assert.equal(r.status, 409);
    assert.match(r.body.error, /Late entry closed 15 minutes/);
  });

  await t.test('time runs out: submitted automatically; topic scores and the second scorer are stored', async () => {
    advance(10 * MIN);
    await engine.autoSubmit(clock);
    await engine.worker.drain();
    const a = (await db.query<{ status: string; score: string; rescore: string; score_status: string; topic_scores: any }>('SELECT status, score, rescore, score_status, topic_scores FROM ex_attempt WHERE attempt_id = $1', [attemptId])).rows[0];
    assert.equal(a.status, 'submitted');
    assert.equal(a.score_status, 'final');
    assert.equal(Number(a.score), 3, 's1[0] and both of section 2');
    assert.equal(Number(a.rescore), 3);
    const topics = typeof a.topic_scores === 'string' ? JSON.parse(a.topic_scores) : a.topic_scores;
    assert.deepEqual(topics.map((x: any) => [x.section, x.key, x.score, x.max]).sort(), [['B1', 'web', 1, 2], ['B2', 'python_ai', 2, 2]]);
  });

  await t.test('when the two scorers disagree, the result is held and a person is asked', async () => {
    await finalizeScore(db, attemptId, KEY, () => 99);
    const a = (await db.query<{ score_status: string }>('SELECT score_status FROM ex_attempt WHERE attempt_id = $1', [attemptId])).rows[0];
    assert.equal(a.score_status, 'pending');
    const tasks = (await db.query(`SELECT 1 FROM ex_task WHERE kind = 'score_mismatch' AND ref_id = $1 AND status = 'open'`, [attemptId])).rows;
    assert.equal(tasks.length, 1);
    await finalizeScore(db, attemptId, KEY, () => 98);
    assert.equal((await db.query(`SELECT 1 FROM ex_task WHERE kind = 'score_mismatch' AND ref_id = $1`, [attemptId])).rows.length, 1, 'one task, not one per re-run');
    await finalizeScore(db, attemptId, KEY);
    assert.equal((await db.query<{ score_status: string }>('SELECT score_status FROM ex_attempt WHERE attempt_id = $1', [attemptId])).rows[0].score_status, 'final', 'agreeing again makes it final');
  });

  await t.test('audit chain intact', async () => {
    assert.equal((await verifyAuditChain(db)).ok, true);
  });
});

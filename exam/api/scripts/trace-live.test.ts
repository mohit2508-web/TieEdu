/**
 * TiEEdu Exam E6b: live checks for the typing clock, writing history with
 * text jumps, and tracing a leaked question back to its paper.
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
import * as trace from '../src/services/trace';
import * as marking from '../src/services/marking';
import { createRunnerEngine } from '../src/runner/engine';
import { stripInvisible } from '../src/runner/trace';
import { decryptFromBrowserFormat } from '../src/lib/crypto';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-10T08:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const MIN = 60_000;
const KEY = parseDataKey('7'.repeat(64));
const PASSAGE = 'Good typing is steady rather than fast. Keep your eyes on the text, let your fingers find the keys, and fix mistakes as soon as you see them. Speed comes with practice.';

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

test('E6b typing clock, writing history, leak tracing', async (t) => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  assert.deepEqual(await migrate(db), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  const engine = createRunnerEngine(db, KEY, { configured: false, execute: async () => ({ status: 'ok', stdout: '', stderr: '', ms: 0 }) }, 1);
  const app = createApp({ db, dataKey: KEY, superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test', now: () => clock, engine });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => { server.close(); await pg.close(); });
  const ctx = (id: string, roles: StaffRole[] = ['super_admin']): StaffCtx => ({ staffId: id, email: `${id}@tieedu.in`, roles, perms: permissionsFor(roles), ip: null, now: clock });

  const { bankId } = await content.createBank(db, ctx('a'), { name: 'Trace bank', codePrefix: 'TRC', topics: [{ label: 'Quant' }, { label: 'Write' }, { label: 'Type' }] });
  const approve = async (input: Record<string, unknown>, blind: unknown) => {
    const r = await content.createItem(db, ctx('a'), bankId, input, KEY);
    assert.deepEqual(r.checks.errors, [], JSON.stringify(r.checks.errors));
    await content.submitItem(db, ctx('a'), r.itemId, { confirmNotDuplicate: true }, KEY);
    await content.reviewItem(db, ctx('b'), r.itemId, { decision: 'approve', blindAnswer: blind, comment: 'Checked by hand, fine to use.' }, KEY);
  };
  const towns = ['Agra', 'Pune', 'Surat', 'Indore', 'Bhopal', 'Nagpur'];
  for (let i = 0; i < 6; i++) await approve({ kind: 'mcq_single', topic: 'quant', difficulty: 'easy', content: { stem: `A bus leaves ${towns[i]} at 9 and covers ${120 + i * 30} km in 3 hours. What is its average speed in km per hour?`, options: [`${40 + i * 10} km/h`, `${45 + i * 10} km/h`, `${50 + i * 10} km/h`, `${55 + i * 10} km/h`], answer: ['A'], explanation: 'Distance divided by time gives the speed.' } }, ['A']);
  for (let i = 0; i < 3; i++) await approve({ kind: 'subjective', topic: 'write', difficulty: 'easy', content: { stem: `Describe a time you solved a problem at work or college (${i + 1}).`, marked: { rubric: 'Full marks: clear situation, action and result. Half: two of these. None: off topic.', word_limit: 300 }, explanation: 'Look for situation, action and result in the answer.' } }, null);
  for (let i = 0; i < 3; i++) await approve({ kind: 'typing', topic: 'type', difficulty: 'easy', content: { stem: `Type the passage below as fast and as accurately as you can (${i + 1}).`, typing: { passage: PASSAGE, seconds: 60, target_wpm: 40 }, explanation: 'Net speed counts only characters typed correctly.' } }, null);
  const { assessmentId } = await assessments.createAssessment(db, ctx('a'), { title: 'Trace mock' });
  await assessments.updateAssessment(db, ctx('a'), assessmentId, { spec: { variety: 'randomised', shuffle_options: true, sections: [
    { key: 'q', title: 'Quant', minutes: 10, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 2 }] },
    { key: 'w', title: 'Writing', minutes: 10, marks: { correct: 10, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'write', difficulty: 'easy', count: 1 }] },
    { key: 't', title: 'Typing', minutes: 5, marks: { correct: 5, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'type', difficulty: 'easy', count: 1 }] },
  ] } });
  await assessments.requestPublish(db, ctx('a'), assessmentId, {});
  assert.equal((await assessments.decidePublish(db, ctx('b'), assessmentId, true, {})).version, 1);

  const P: Record<string, { c: Client; examId: string; attempt: string; items: any[] }> = {};
  for (const k of ['A', 'B', 'C']) {
    const c = new Client(base);
    const r = await c.post('/candidate/auth/signup', { name: `Tracer ${k}`, email: `tr${k.toLowerCase()}@x.in`, password: 'exam-pass-123' });
    P[k] = { c, examId: r.body.examId, attempt: '', items: [] };
  }
  const opens = new Date(clock.getTime() + 20 * MIN);
  const { sittingId } = await sittings.createSitting(db, ctx('a'), { assessmentId, title: 'Trace mock, 10 Dec', mode: 'scheduled', level: 'L1', opensAt: opens.toISOString(), closesAt: new Date(opens.getTime() + 40 * MIN).toISOString() });
  await sittings.addCandidates(db, ctx('a'), sittingId, { identifiers: Object.values(P).map((p) => p.examId).join(', ') });
  advance(21 * MIN);
  for (const p of Object.values(P)) {
    p.attempt = (await p.c.post(`/candidate/sittings/${sittingId}/open`)).body.attemptId;
    const st = await p.c.post(`/candidate/attempts/${p.attempt}/start`, { client: { fullscreen: true } });
    const pre = await p.c.get(`/candidate/attempts/${p.attempt}/paper`);
    p.items = JSON.parse(decryptFromBrowserFormat(pre.body.blob, Buffer.from(st.body.key, 'base64'))).sections.flatMap((s: any) => s.items);
  }
  const it = (p: (typeof P)['A'], kind: string) => p.items.find((i: any) => i.kind === kind);
  let seq = 1;
  const save = (p: (typeof P)['A'], kind: string, response: unknown) => p.c.post(`/candidate/attempts/${p.attempt}/answers`, { answers: [{ itemId: it(p, kind).item_id, response, seq: seq++ }] });

  await t.test('typing: the passage is sent; the server keeps its own clock', async () => {
    assert.equal(it(P.A, 'typing').typing.passage, PASSAGE);
    assert.equal(it(P.A, 'typing').typing.seconds, 60);
    await save(P.A, 'typing', { typed: PASSAGE.slice(0, 30), ms: 6000, _first: '2020-01-01T00:00:00Z' });
    advance(20_000);
    // The browser claims 1 second for 100 characters (impossible); the server saw ~21 s.
    await save(P.A, 'typing', { typed: PASSAGE.slice(0, 100), ms: 1000 });
    const r = (await db.query<{ response: any }>('SELECT response FROM ex_answer WHERE attempt_id = $1 AND item_id = $2', [P.A.attempt, it(P.A, 'typing').item_id])).rows[0].response;
    assert.equal(r._first, new Date(clock.getTime() - 20_000).toISOString(), 'a _first sent by the browser is ignored');
    assert.equal(r._server_ms, 21_000);
  });

  await t.test('writing history: steady typing is kept as snapshots; a pasted block is flagged', async () => {
    // B writes steadily: ~40 characters every 5 seconds.
    let text = '';
    for (let i = 0; i < 6; i++) {
      text += 'I fixed a bug in our lab system quickly. ';
      await save(P.B, 'subjective', text);
      advance(5000);
    }
    // C types a sentence, then 600 characters appear 2 seconds later.
    await save(P.C, 'subjective', 'When our team project failed, ');
    advance(2000);
    await save(P.C, 'subjective', 'When our team project failed, ' + 'I organised the work, split the tasks by skill, set daily check-ins, and we delivered two days early with all tests passing. '.repeat(5));
    const ev = (await db.query<{ attempt_id: string; type: string; detail: any }>(`SELECT attempt_id, type, detail FROM ex_attempt_event WHERE type = 'text_jump'`)).rows;
    assert.deepEqual(ev.map((e) => e.attempt_id), [P.C.attempt], 'only the pasted block');
    assert.ok(ev[0].detail.added > 500);
    const hB = await trace.writingHistory(db, ctx('r', ['integrity_reviewer']), P.B.attempt);
    const sB = hB.items.find((x) => x.kind === 'subjective')!;
    assert.ok(sB.snapshots.length >= 3 && sB.snapshots.length <= 6, `thinned: ${sB.snapshots.length}`);
    assert.ok(sB.snapshots.every((s) => !s.jump));
    const hC = await trace.writingHistory(db, ctx('r', ['integrity_reviewer']), P.C.attempt);
    assert.ok(hC.items[0].snapshots.some((s) => s.jump && s.added > 500));
    await assert.rejects(trace.writingHistory(db, ctx('f', ['finance']), P.C.attempt), /role does not include/);
  });

  await t.test('after the exam the pasted block counts in the integrity rating', async () => {
    for (const p of Object.values(P)) await p.c.post(`/candidate/attempts/${p.attempt}/submit`);
    // Written answers are marked first (scores and the integrity check wait for that).
    for (const p of [P.B, P.C]) for (const m of ['m1', 'm2']) await marking.submitMark(db, ctx(m, ['marker']), { attemptId: p.attempt, itemId: it(p, 'subjective').item_id, points: 6 }, engine.onSubmitted);
    advance(60 * MIN); // past the close time: the integrity check runs on the whole cohort
    await engine.housekeeping(clock);
    const sig = (await db.query<{ signals: { code: string }[] }>('SELECT signals FROM ex_integrity WHERE attempt_id = $1', [P.C.attempt])).rows[0].signals;
    assert.ok(sig.some((s) => s.code === 'event:text_jump'));
  });

  await t.test('leak tracing: the invisible mark names the exact paper; without it, the option order narrows it down', async () => {
    const q = it(P.A, 'mcq_single');
    const leaked = `Forwarded from Exam Gang:\n${q.stem}\n${q.options.map((o: any, i: number) => `${'abcd'[i]}) ${o.text}`).join('\n')}\nans plz`;
    await assert.rejects(trace.traceLeak(db, ctx('e', ['question_editor']), KEY, { text: leaked }), /role does not include/);
    const r = await trace.traceLeak(db, ctx('r', ['integrity_reviewer']), KEY, { text: leaked });
    assert.deepEqual(r.byMark.map((h) => h.examId), [P.A.examId], 'exactly whose paper it was');
    // Someone retyped it (or took a photo and typed it out): the mark is gone.
    const retyped = stripInvisible(leaked).replace(/\s+/g, ' ');
    const r2 = await trace.traceLeak(db, ctx('r', ['integrity_reviewer']), KEY, { text: retyped });
    assert.deepEqual(r2.byMark, []);
    const qm = r2.byQuestion.find((x) => x.itemId === q.item_id)!;
    assert.ok(qm && qm.match >= 0.9);
    assert.equal(qm.order.length, 4);
    assert.ok(qm.attempts.some((h) => h.examId === P.A.examId), 'A is among the papers with that option order');
    assert.ok(qm.attempts.every((h) => h.how === 'option_order'));
    assert.ok((await db.query(`SELECT 1 FROM ex_audit WHERE action = 'leak.traced'`)).rows.length === 2);
    await assert.rejects(trace.traceLeak(db, ctx('r', ['integrity_reviewer']), KEY, { text: 'hi' }), /Paste the leaked text/);
  });
});

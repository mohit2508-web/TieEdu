/**
 * TiEEdu Exam E2: live checks for the exam runner. Staff set-up goes through
 * the services; everything a candidate does goes over real HTTP.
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
import { createRunnerEngine } from '../src/runner/engine';
import type { CodeExecutor } from '../src/runner/judge';
import { receiptHash } from '../src/runner/rules';
import { verifyAuditChain } from '../src/audit/ledger';
import { decryptFromBrowserFormat } from '../src/lib/crypto';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-10T08:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const MIN = 60_000;
const KEY = parseDataKey('f'.repeat(64));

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
}

/** Fake runner: "DOUBLE" prints twice the input; "BOOM" does not compile. */
const fakeExec: CodeExecutor = {
  configured: true,
  async execute(_lang, code, stdin) {
    if (code.includes('BOOM')) return { status: 'compile_error', stdout: '', stderr: 'syntax error', ms: 2 };
    if (code.includes('DOUBLE')) return { status: 'ok', stdout: `${Number(stdin) * 2}\n`, stderr: '', ms: 2 };
    return { status: 'ok', stdout: '0', stderr: '', ms: 2 };
  },
};

test('E2 runner end to end', async (t) => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  assert.deepEqual(await migrate(db), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  const engine = createRunnerEngine(db, KEY, fakeExec, 2);
  const app = createApp({ db, dataKey: KEY, superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test', now: () => clock, engine });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => { server.close(); await pg.close(); });

  // ---- staff set-up through the services -------------------------------------------
  const ctx = (id: string): StaffCtx => ({ staffId: id, email: `${id}@tieedu.in`, roles: ['super_admin'], perms: permissionsFor(['super_admin']), ip: null, now: clock });
  const A = () => ctx('staff-a');
  const B = () => ctx('staff-b');
  const { bankId } = await content.createBank(db, A(), { name: 'Mock bank', codePrefix: 'MOK', topics: [{ label: 'Quant' }, { label: 'Code' }, { label: 'Sql' }] });
  const approve = async (input: Record<string, any>, blind: unknown) => {
    const r = await content.createItem(db, A(), bankId, input, KEY);
    assert.deepEqual(r.checks.errors, [], JSON.stringify(r.checks.errors));
    await content.submitItem(db, A(), r.itemId, { confirmNotDuplicate: true }, KEY);
    await content.reviewItem(db, B(), r.itemId, { decision: 'approve', blindAnswer: blind, comment: 'Checked the tests and the expected output by hand.' }, KEY);
    return r.itemId;
  };
  const mcqIds: string[] = [];
  for (let i = 0; i < 4; i++) {
    mcqIds.push(await approve({ kind: 'mcq_single', topic: 'quant', difficulty: 'easy', content: { stem: `Shop ${i}: 4 pens cost ${80 + i * 4} rupees. Which option is right for question ${i}?`, options: ['w', 'right', 'x', 'y'], answer: ['B'], explanation: 'The second option is the right one, worked out above.' } }, ['B']));
  }
  const hidden = [5, 11, 0, 21, 100].map((n) => ({ input: String(n), output: String(n * 2), sample: false }));
  const codeId = await approve({ kind: 'coding', topic: 'code', difficulty: 'easy', content: { stem: 'Read an integer and print twice its value.', coding: { languages: ['python', 'cpp'], starter: { python: '# your code' }, reference: { lang: 'python', code: 'print(2*int(input()))' }, tests: [{ input: '3', output: '6', sample: true }, ...hidden], time_limit_ms: 2000 }, explanation: 'Read n, print 2 times n; nothing else is printed.' } }, null);
  const sqlId = await approve({ kind: 'sql', topic: 'sql', difficulty: 'easy', content: { stem: 'List each department with its employee count as dept and n.', sql: { setup: "CREATE TABLE emp (id INT, dept TEXT); INSERT INTO emp VALUES (1,'eng'),(2,'eng'),(3,'ops');", reference: 'SELECT dept, COUNT(*) AS n FROM emp GROUP BY dept', order_matters: false }, explanation: 'GROUP BY dept with COUNT(*) gives one row per department.' } }, null);

  const { assessmentId } = await assessments.createAssessment(db, A(), { title: 'Runner mock' });
  await assessments.updateAssessment(db, A(), assessmentId, {
    spec: {
      variety: 'fixed', shuffle_options: true, sections: [
        { key: 'apt', title: 'Aptitude', minutes: 20, marks: { correct: 4, wrong: -1 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 4 }] },
        { key: 'code', title: 'Coding', minutes: 30, marks: { correct: 20, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'code', difficulty: 'easy', count: 1 }, { bank_id: bankId, topic: 'sql', difficulty: 'easy', count: 1 }] },
      ],
    },
  });
  await assessments.requestPublish(db, A(), assessmentId, {});
  assert.equal((await assessments.decidePublish(db, B(), assessmentId, true, {})).version, 1);

  // ---- candidates ------------------------------------------------------------------------
  const signup = async (name: string, email: string) => {
    const c = new Client(base);
    const r = await c.post('/candidate/auth/signup', { name, email, password: 'exam-pass-123' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    return { c, examId: r.body.examId as string };
  };
  const R = await signup('Riya Singh', 'riya@x.in');
  const X = await signup('Xavier Outsider', 'xav@x.in');
  const J = await signup('Jaya Code', 'jaya@x.in');
  const T = await signup('=HYPERLINK("evil")', 'tim@x.in');
  const W = await signup('Wasim Late', 'wasim@x.in');

  const opens = new Date(clock.getTime() + 60 * MIN);
  const { sittingId } = await sittings.createSitting(db, A(), { assessmentId, title: 'Runner mock, 10 Dec', mode: 'scheduled', level: 'L1', opensAt: opens.toISOString(), closesAt: new Date(opens.getTime() + 60 * MIN).toISOString(), strikeLimit: 3, joinCode: 'MOCK1' });
  const added = await sittings.addCandidates(db, A(), sittingId, { identifiers: `${R.examId}, tim@x.in, ${W.examId}, nobody@x.in` });
  assert.equal(added.added, 3);
  assert.deepEqual(added.notFound, ['nobody@x.in']);

  let attemptId = '';
  let paper: any;
  await t.test('lobby: nothing before it opens; only the roster gets in', async () => {
    const list = await R.c.get('/candidate/sittings');
    assert.equal(list.body.sittings.length, 1);
    assert.equal(list.body.sittings[0].canEnter, false);
    assert.equal((await R.c.post(`/candidate/sittings/${sittingId}/open`)).status, 409, 'lobby not open yet');
    advance(31 * MIN);
    assert.equal((await X.c.post(`/candidate/sittings/${sittingId}/open`)).status, 403);
    const o = await R.c.post(`/candidate/sittings/${sittingId}/open`);
    assert.equal(o.body.status, 'lobby');
    attemptId = o.body.attemptId;
    assert.equal((await R.c.post(`/candidate/sittings/${sittingId}/open`)).body.attemptId, attemptId, 'opening twice returns the same attempt');
    assert.equal((await X.c.get(`/candidate/attempts/${attemptId}/paper`)).status, 404, "someone else's attempt is invisible");
  });

  await t.test('the paper downloads encrypted; the key is released only at the start', async () => {
    const pre = await R.c.get(`/candidate/attempts/${attemptId}/paper`);
    assert.equal(pre.status, 200);
    assert.ok(!pre.body.blob.includes('Shop 0'), 'no readable question text before the start');
    assert.equal((await R.c.post(`/candidate/attempts/${attemptId}/start`, { client: { fullscreen: true } })).status, 409, 'too early');
    advance(30 * MIN);
    assert.equal((await R.c.post(`/candidate/attempts/${attemptId}/start`, { client: { fullscreen: false } })).status, 409, 'L1 needs full screen');
    assert.equal((await R.c.post(`/candidate/attempts/${attemptId}/start`, { client: { fullscreen: true, extendedScreen: true } })).status, 409, 'L1 refuses a second screen');
    const st = await R.c.post(`/candidate/attempts/${attemptId}/start`, { client: { fullscreen: true } });
    assert.equal(st.status, 200);
    assert.equal(new Date(st.body.endsAt).getTime(), opens.getTime() + 50 * MIN, 'server timer = start + blueprint minutes');
    paper = JSON.parse(decryptFromBrowserFormat(pre.body.blob, Buffer.from(st.body.key, 'base64')));
    assert.equal(paper.sections.flatMap((s: any) => s.items).length, 6);
    assert.ok(!JSON.stringify(paper).includes('"answer"'));
    assert.ok(!JSON.stringify(paper).includes('print(2*int(input()))'), 'no reference code');
  });

  const item = (i: number) => paper.sections.flatMap((s: any) => s.items)[i];
  await t.test('saves are idempotent: an older save never overwrites a newer one', async () => {
    const q1 = item(0).item_id;
    assert.equal((await R.c.post(`/candidate/attempts/${attemptId}/answers`, { answers: [{ itemId: q1, response: ['B'], seq: 2 }] })).body.saved, 1);
    const old = await R.c.post(`/candidate/attempts/${attemptId}/answers`, { answers: [{ itemId: q1, response: ['C'], seq: 1 }] });
    assert.equal(old.body.saved, 0);
    assert.equal(old.body.ignored, 1);
    const s = await R.c.get(`/candidate/attempts/${attemptId}/state`);
    assert.deepEqual(s.body.answers.find((a: any) => a.itemId === q1).response, ['B']);
    assert.equal((await R.c.post(`/candidate/attempts/${attemptId}/answers`, { answers: [{ itemId: 'not-mine', response: 1, seq: 3 }] })).status, 400);
    assert.equal((await X.c.post(`/candidate/attempts/${attemptId}/answers`, { answers: [{ itemId: q1, response: ['A'], seq: 9 }] })).status, 404);
  });

  await t.test('strikes are counted on the server, once per leave', async () => {
    let r = await R.c.post(`/candidate/attempts/${attemptId}/events`, { events: [{ type: 'focus_lost' }, { type: 'fullscreen_exit' }, { type: 'copy' }] });
    assert.equal(r.body.strikes, 1, 'blur + fullscreen together = one strike; copy is only a flag');
    advance(3000);
    r = await R.c.post(`/candidate/attempts/${attemptId}/events`, { events: [{ type: 'multi_screen', detail: { screens: 2 } }] });
    assert.equal(r.body.strikes, 2);
    assert.equal(r.body.submitted, false);
  });

  await t.test('code runs: samples only, queued, rate-limited', async () => {
    const codeItem = paper.sections.flatMap((s: any) => s.items).find((i: any) => i.kind === 'coding');
    assert.equal(codeItem.coding.samples.length, 1);
    const run = await R.c.post(`/candidate/attempts/${attemptId}/runs`, { itemId: codeItem.item_id, lang: 'python', code: 'DOUBLE' });
    assert.equal(run.status, 200);
    assert.equal((await R.c.post(`/candidate/attempts/${attemptId}/runs`, { itemId: codeItem.item_id, lang: 'python', code: 'DOUBLE' })).status, 429, 'one run at a time');
    await engine.worker.drain();
    const res = await R.c.get(`/candidate/attempts/${attemptId}/runs/${run.body.runId}`);
    assert.equal(res.body.status, 'done');
    assert.equal(res.body.result.passed, 1);
    assert.equal(res.body.result.total, 1, 'hidden tests are never run for the candidate');
    assert.equal((await R.c.post(`/candidate/attempts/${attemptId}/runs`, { itemId: codeItem.item_id, lang: 'python', code: 'DOUBLE' })).status, 429, 'cool-down');
    advance(11_000);
    const sqlItem = paper.sections.flatMap((s: any) => s.items).find((i: any) => i.kind === 'sql');
    const sr = await R.c.post(`/candidate/attempts/${attemptId}/runs`, { itemId: sqlItem.item_id, code: 'SELECT dept FROM emp' });
    await engine.worker.drain();
    const sres = await R.c.get(`/candidate/attempts/${attemptId}/runs/${sr.body.runId}`);
    assert.deepEqual(sres.body.result.columns, ['dept']);
  });

  await t.test('resume after a crash returns the same key and keeps the timer', async () => {
    const again = await R.c.post(`/candidate/attempts/${attemptId}/start`, { client: {} });
    assert.equal(again.body.resumed, true);
    assert.equal(new Date(again.body.endsAt).getTime(), opens.getTime() + 50 * MIN);
  });

  let receipt = '';
  await t.test('submit: receipt, grading queue, final score', async () => {
    const items = paper.sections.flatMap((s: any) => s.items);
    const mcqs = items.filter((i: any) => i.kind === 'mcq_single');
    const codeItem = items.find((i: any) => i.kind === 'coding');
    const sqlItem = items.find((i: any) => i.kind === 'sql');
    const answers = [
      ...mcqs.slice(0, 3).map((i: any, k: number) => ({ itemId: i.item_id, response: k === 2 ? ['A'] : ['B'], seq: 10 })),
      { itemId: codeItem.item_id, response: { lang: 'python', code: 'DOUBLE' }, seq: 10 },
      { itemId: sqlItem.item_id, response: { query: 'SELECT dept, COUNT(*) AS n FROM emp GROUP BY dept ORDER BY dept' }, seq: 10 },
    ];
    assert.equal((await R.c.post(`/candidate/attempts/${attemptId}/answers`, { answers })).body.saved, 5);
    const sub = await R.c.post(`/candidate/attempts/${attemptId}/submit`);
    assert.equal(sub.status, 200);
    receipt = sub.body.receipt;
    assert.match(receipt, /^[0-9a-f]{64}$/);
    assert.equal((await R.c.post(`/candidate/attempts/${attemptId}/submit`)).body.already, true, 'double submit is harmless');
    assert.equal((await R.c.post(`/candidate/attempts/${attemptId}/answers`, { answers: [{ itemId: mcqs[3].item_id, response: ['B'], seq: 99 }] })).status, 409, 'locked after submit');
    const before = (await db.query<{ score_status: string }>('SELECT score_status FROM ex_attempt WHERE attempt_id = $1', [attemptId])).rows[0];
    assert.equal(before.score_status, 'pending', 'waiting for code/SQL grading');
    await engine.worker.drain();
    const after = (await db.query<{ score: string; max_score: string; score_status: string }>('SELECT score, max_score, score_status FROM ex_attempt WHERE attempt_id = $1', [attemptId])).rows[0];
    // Aptitude: 2 right (+8), 1 wrong (-1), 1 blank (0) = 7. Coding 20 + SQL 20 = 40.
    assert.equal(after.score_status, 'final');
    assert.equal(Number(after.score), 47);
    assert.equal(Number(after.max_score), 56);
    const rec = await R.c.get(`/candidate/attempts/${attemptId}/receipt`);
    assert.equal(rec.body.receipt, receipt);
    assert.equal(rec.body.answered, 5);
    assert.equal(rec.body.score, undefined, 'scores are released by the organisation, not shown here');
    const saved = (await db.query<{ item_id: string; response: unknown }>('SELECT item_id, response FROM ex_answer WHERE attempt_id = $1', [attemptId])).rows;
    const at = (await db.query<{ submitted_at: Date }>('SELECT submitted_at FROM ex_attempt WHERE attempt_id = $1', [attemptId])).rows[0];
    assert.equal(receiptHash(attemptId, new Date(at.submitted_at), saved), receipt, 'the receipt can be re-computed from the stored answers');
  });

  await t.test('join by code; three strikes submit the exam automatically', async () => {
    assert.equal((await J.c.post('/candidate/sittings/join', { code: 'nope1' })).status, 404);
    const j = await J.c.post('/candidate/sittings/join', { code: 'mock1' });
    assert.equal(j.body.sittingId, sittingId);
    const o = await J.c.post(`/candidate/sittings/${sittingId}/open`);
    await J.c.post(`/candidate/attempts/${o.body.attemptId}/start`, { client: { fullscreen: true } });
    for (let i = 0; i < 2; i++) {
      await J.c.post(`/candidate/attempts/${o.body.attemptId}/events`, { events: [{ type: 'focus_lost' }] });
      advance(2500);
    }
    const third = await J.c.post(`/candidate/attempts/${o.body.attemptId}/events`, { events: [{ type: 'focus_lost' }] });
    assert.equal(third.body.submitted, true);
    const s = await J.c.get(`/candidate/attempts/${o.body.attemptId}/state`);
    assert.equal(s.body.status, 'submitted');
    assert.equal(s.body.submitReason, 'strike_limit');
  });

  let wAttempt = '';
  await t.test('staff can give extra time (with a reason); time-up submits automatically', async () => {
    const t1 = await T.c.post(`/candidate/sittings/${sittingId}/open`);
    await T.c.post(`/candidate/attempts/${t1.body.attemptId}/start`, { client: { fullscreen: true } });
    const w1 = await W.c.post(`/candidate/sittings/${sittingId}/open`);
    wAttempt = w1.body.attemptId;
    await W.c.post(`/candidate/attempts/${wAttempt}/start`, { client: { fullscreen: true } });
    await assert.rejects(sittings.extendTime(db, A(), wAttempt, { minutes: 10, reason: 'short' }), /why/);
    const ext = await sittings.extendTime(db, A(), wAttempt, { minutes: 10, reason: 'Power cut at the candidate home, confirmed on call' });
    assert.equal(new Date(ext.endsAt!).getTime(), opens.getTime() + 60 * MIN);
    // Past T's end (+ grace), before W's extended end.
    clock = new Date(opens.getTime() + 51 * MIN);
    assert.equal(await engine.autoSubmit(clock), 1);
    const ts = await T.c.get(`/candidate/attempts/${t1.body.attemptId}/state`);
    assert.equal(ts.body.submitReason, 'time_up');
    assert.equal((await T.c.post(`/candidate/attempts/${t1.body.attemptId}/answers`, { answers: [{ itemId: item(0).item_id, response: ['B'], seq: 5 }] })).status, 409);
    assert.equal((await W.c.post(`/candidate/attempts/${wAttempt}/answers`, { answers: [{ itemId: item(0).item_id, response: ['B'], seq: 5 }] })).body.saved, 1, 'extended candidate still writing');
  });

  await t.test('staff view and CSV export (safe against spreadsheet formulas)', async () => {
    const view = await sittings.getSitting(db, A(), sittingId);
    const byExam = new Map(view.roster.map((r) => [r.examId, r]));
    assert.equal(byExam.get(R.examId)!.score, 47);
    assert.equal(byExam.get(R.examId)!.strikes, 2);
    assert.equal(byExam.get(W.examId)!.status, 'in_progress');
    assert.equal(byExam.get(W.examId)!.extraMinutes, 10);
    const csv = await sittings.resultsCsv(db, A(), sittingId);
    assert.ok(csv.csv.includes(R.examId));
    assert.ok(csv.csv.includes(`"'=HYPERLINK(""evil"")"`), 'formula neutralised');
    assert.ok(!/,=HYPERLINK/.test(csv.csv));
  });

  await t.test('window mode: a late start still gets the full time', async () => {
    const o2 = new Date(clock.getTime() + 31 * MIN);
    const { sittingId: s2 } = await sittings.createSitting(db, A(), { assessmentId, title: 'Window mock', mode: 'window', level: 'L0', opensAt: o2.toISOString(), closesAt: new Date(o2.getTime() + 300 * MIN).toISOString() });
    await sittings.addCandidates(db, A(), s2, { identifiers: X.examId });
    clock = new Date(o2.getTime() + 100 * MIN);
    const o = await X.c.post(`/candidate/sittings/${s2}/open`);
    const st = await X.c.post(`/candidate/attempts/${o.body.attemptId}/start`, { client: {} });
    assert.equal(new Date(st.body.endsAt).getTime(), clock.getTime() + 50 * MIN);
    const ev = await X.c.post(`/candidate/attempts/${o.body.attemptId}/events`, { events: [{ type: 'focus_lost' }] });
    assert.equal(ev.body.strikes, 0, 'L0 records but never strikes');
  });

  await t.test('audit chain intact', async () => {
    assert.equal((await verifyAuditChain(db)).ok, true);
    const acts = (await db.query<{ action: string }>('SELECT DISTINCT action FROM ex_audit')).rows.map((r) => r.action);
    for (const a of ['sitting.created', 'attempt.opened', 'attempt.started', 'attempt.submitted', 'attempt.time_extended', 'sitting.results_exported', 'sitting.joined_by_code']) assert.ok(acts.includes(a), a);
  });
});

/**
 * TiEEdu Exam E4b: live checks for the control room. Candidates over real
 * HTTP; staff through the services (their HTTP login needs 2FA).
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
import * as control from '../src/services/control';
import { createRunnerEngine } from '../src/runner/engine';
import { verifyAuditChain } from '../src/audit/ledger';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-10T08:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const MIN = 60_000;
const KEY = parseDataKey('d'.repeat(64));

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

test('E4b control room end to end', async (t) => {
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
  const proctor = () => ctx('proc-1', ['proctor']);
  const lead = () => ctx('lead-1', ['proctor_lead']);
  const editor = () => ctx('ed-1', ['question_editor']);

  const { bankId } = await content.createBank(db, ctx('a'), { name: 'Live bank', codePrefix: 'LIV', topics: [{ label: 'Quant' }] });
  for (let i = 0; i < 2; i++) {
    const r = await content.createItem(db, ctx('a'), bankId, { kind: 'mcq_single', topic: 'quant', difficulty: 'easy', content: { stem: `Pipe ${i}: a tank fills in ${4 + i} hours. Which option is right for this one?`, options: ['w', 'right', 'x', 'y'], answer: ['B'], explanation: 'The second option is right, as worked out above.' } }, KEY);
    await content.submitItem(db, ctx('a'), r.itemId, { confirmNotDuplicate: true }, KEY);
    await content.reviewItem(db, ctx('b'), r.itemId, { decision: 'approve', blindAnswer: ['B'], comment: 'Checked the working and the answer by hand.' }, KEY);
  }
  const { assessmentId } = await assessments.createAssessment(db, ctx('a'), { title: 'Live mock' });
  await assessments.updateAssessment(db, ctx('a'), assessmentId, { spec: { variety: 'fixed', shuffle_options: false, sections: [{ key: 'q', title: 'Quant', minutes: 30, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 2 }] }] } });
  await assessments.requestPublish(db, ctx('a'), assessmentId, {});
  await assessments.decidePublish(db, ctx('b'), assessmentId, true, {});

  const signup = async (name: string, email: string) => {
    const c = new Client(base);
    const r = await c.post('/candidate/auth/signup', { name, email, password: 'exam-pass-123' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    return { c, examId: r.body.examId as string, attempt: '', item: '' };
  };
  const P = await signup('Priya Watched', 'priya@x.in');
  const Q = await signup('Qasim Silent', 'qasim@x.in');
  const R = await signup('Rohan Held', 'rohan@x.in');
  const opens = new Date(clock.getTime() + 20 * MIN);
  const { sittingId } = await sittings.createSitting(db, ctx('a'), { assessmentId, title: 'Live mock, 10 Dec', mode: 'scheduled', level: 'L1', opensAt: opens.toISOString(), closesAt: new Date(opens.getTime() + 60 * MIN).toISOString(), strikeLimit: 3 });
  await sittings.addCandidates(db, ctx('a'), sittingId, { identifiers: `${P.examId}, ${Q.examId}, ${R.examId}` });
  advance(21 * MIN);
  for (const X of [P, Q, R]) {
    X.attempt = (await X.c.post(`/candidate/sittings/${sittingId}/open`)).body.attemptId;
    const st = await X.c.post(`/candidate/attempts/${X.attempt}/start`, { client: { fullscreen: true } });
    assert.equal(st.status, 200, JSON.stringify(st.body));
    X.item = (await db.query<{ item_id: string }>(`SELECT jsonb_path_query_first(paper::jsonb, '$.sections[0].items[0].item_id') #>> '{}' AS item_id FROM ex_attempt WHERE attempt_id = $1`, [X.attempt])).rows[0].item_id;
  }
  const room = () => control.controlRoom(db, ctx('watch', ['proctor']), null, sittingId);
  const card = async (X: { attempt: string }) => (await room()).candidates.find((c) => c.attemptId === X.attempt)!;

  await t.test('heartbeat: polling keeps a candidate online; silence shows as disconnected', async () => {
    for (const X of [P, R]) assert.equal((await X.c.get(`/candidate/attempts/${X.attempt}/live`)).status, 200);
    advance(25_000);
    for (const X of [P, R]) await X.c.get(`/candidate/attempts/${X.attempt}/live`);
    const r = await room();
    assert.equal(r.candidates.find((c) => c.attemptId === P.attempt)!.status, 'in_exam');
    assert.equal(r.candidates.find((c) => c.attemptId === Q.attempt)!.status, 'disconnected');
    assert.equal(r.counts.inExam, 2);
    assert.equal(r.counts.disconnected, 1);
    assert.equal(await room().then(() => db.query(`SELECT 1 FROM ex_audit WHERE action = 'control_room.viewed'`)).then((x) => x.rows.length), 1, 'opening the room is audited once, not on every refresh');
    await assert.rejects(control.controlRoom(db, ctx('nope', ['finance']), null, sittingId), /role does not include/);
  });

  await t.test('flags: most serious first; dismiss with permission; colour follows', async () => {
    await P.c.post(`/candidate/attempts/${P.attempt}/events`, { events: [{ type: 'copy' }, { type: 'multi_screen' }] });
    advance(3000);
    await P.c.post(`/candidate/attempts/${P.attempt}/events`, { events: [{ type: 'focus_lost' }] });
    let r = await room();
    assert.deepEqual(r.flags.map((f) => f.type), ['multi_screen', 'focus_lost'], 'copy (low) is not in the queue; high before medium');
    assert.equal(r.candidates.find((c) => c.attemptId === P.attempt)!.colour, 'red');
    const high = r.flags[0];
    await assert.rejects(control.dismissFlag(db, editor(), high.eventId, {}), /role does not include/);
    await control.dismissFlag(db, proctor(), high.eventId, { note: 'Laptop with a docked monitor, checked by message.' });
    r = await room();
    assert.deepEqual(r.flags.map((f) => f.type), ['focus_lost']);
    const p = r.candidates.find((c) => c.attemptId === P.attempt)!;
    assert.equal(p.colour, 'red', 'still one warning from the limit (2 of 3)');
    assert.equal(p.strikes, 2, 'dismissing a flag does not undo a strike');
  });

  await t.test('messages, warnings, broadcast and help', async () => {
    await control.proctorAct(db, proctor(), P.attempt, { action: 'message', body: 'Please keep your eyes on your own screen.' });
    await control.proctorAct(db, proctor(), P.attempt, { action: 'warn', body: 'Second screen seen again: next time the exam is paused.' });
    await control.broadcast(db, proctor(), sittingId, { body: 'Question 2: read "hours" as "full hours".' });
    const lv = (await P.c.get(`/candidate/attempts/${P.attempt}/live`)).body;
    assert.deepEqual(lv.messages.map((m: any) => m.kind), ['message', 'warning', 'broadcast']);
    const lvR = (await R.c.get(`/candidate/attempts/${R.attempt}/live`)).body;
    assert.deepEqual(lvR.messages.map((m: any) => m.kind), ['broadcast'], 'others only get the broadcast');
    const after = (await P.c.get(`/candidate/attempts/${P.attempt}/live?after=${encodeURIComponent(lv.messages[2].at)}`)).body;
    assert.equal(after.messages.length, 0, 'only new messages after the last one seen');
    assert.equal((await P.c.post(`/candidate/attempts/${P.attempt}/help`, { body: 'My mouse stopped working for a minute.' })).status, 200);
    assert.equal((await P.c.post(`/candidate/attempts/${P.attempt}/help`, { body: 'Hello?' })).status, 429);
    assert.equal((await Q.c.post(`/candidate/attempts/${P.attempt}/help`, { body: 'not mine' })).status, 404);
    const help = (await room()).help;
    assert.equal(help.length, 1);
    assert.equal(help[0].name, 'Priya Watched');
    assert.equal(help[0].answered, false);
    await assert.rejects(control.broadcast(db, editor(), sittingId, { body: 'Hello everyone there' }), /role does not include/);
  });

  await t.test('pause stops the clock and every write; resume gives the time back', async () => {
    await assert.rejects(control.proctorAct(db, proctor(), P.attempt, { action: 'pause', reason: 'short' }), /reason/);
    // Q and R keep going meanwhile: give them time so the long pause below does not end their exams.
    for (const X of [Q, R]) await sittings.extendTime(db, ctx('a'), X.attempt, { minutes: 60, reason: 'Test set-up: keep these exams open.' });
    await control.proctorAct(db, proctor(), P.attempt, { action: 'pause', reason: 'Two voices heard; checking the room.' });
    const endsBefore = new Date((await db.query<{ ends_at: Date }>('SELECT ends_at FROM ex_attempt WHERE attempt_id = $1', [P.attempt])).rows[0].ends_at);
    const save = await P.c.post(`/candidate/attempts/${P.attempt}/answers`, { answers: [{ itemId: P.item, response: ['B'], seq: 1 }] });
    assert.equal(save.status, 423);
    assert.equal((await P.c.post(`/candidate/attempts/${P.attempt}/events`, { events: [{ type: 'focus_lost' }] })).status, 423, 'no strikes while paused');
    assert.equal((await P.c.post(`/candidate/attempts/${P.attempt}/submit`)).status, 423);
    let lv = (await P.c.get(`/candidate/attempts/${P.attempt}/live`)).body;
    assert.equal(lv.paused.reason, 'Two voices heard; checking the room.');
    assert.equal(lv.paused.onHold, false);
    assert.equal((await card(P)).status, 'paused');
    // Way past the original end: a paused exam is not auto-submitted.
    advance(40 * MIN);
    await engine.autoSubmit(clock);
    assert.equal((await db.query<{ status: string }>('SELECT status FROM ex_attempt WHERE attempt_id = $1', [P.attempt])).rows[0].status, 'in_progress');
    lv = (await P.c.get(`/candidate/attempts/${P.attempt}/live`)).body;
    assert.ok(new Date(lv.endsAt).getTime() > clock.getTime(), 'the candidate sees the clock frozen');
    const res = await control.proctorAct(db, proctor(), P.attempt, { action: 'resume' });
    assert.equal(res.pausedMs, 40 * MIN + 0, 'exactly the paused time');
    assert.equal(new Date(res.endsAt as Date).getTime(), endsBefore.getTime() + 40 * MIN);
    assert.equal((await P.c.post(`/candidate/attempts/${P.attempt}/answers`, { answers: [{ itemId: P.item, response: ['B'], seq: 1 }] })).status, 200);
    lv = (await P.c.get(`/candidate/attempts/${P.attempt}/live`)).body;
    assert.equal(lv.paused, null);
    assert.match(lv.messages.at(-1).body, /added back/);
  });

  await t.test('terminate needs a second person: confirmed ends the exam as "terminated"', async () => {
    await control.proctorAct(db, ctx('sa-1'), Q.attempt, { action: 'terminate', reason: 'Another person answering, seen on camera twice.' });
    assert.equal((await card(Q)).status, 'on_hold');
    const lv = (await Q.c.get(`/candidate/attempts/${Q.attempt}/live`)).body;
    assert.equal(lv.paused.onHold, true);
    const hold = (await card(Q)).hold!;
    await assert.rejects(control.proctorAct(db, proctor(), Q.attempt, { action: 'resume' }), /Proctor Lead/);
    await assert.rejects(control.proctorAct(db, proctor(), Q.attempt, { action: 'terminate', reason: 'Again, asking a second time.' }), /already waiting/);
    await assert.rejects(control.decideTermination(db, proctor(), hold.actionId, { confirm: true, note: 'Seen it.' }, engine.onSubmitted), /role does not include/);
    await assert.rejects(control.decideTermination(db, ctx('sa-1'), hold.actionId, { confirm: true, note: 'Seen it.' }, engine.onSubmitted), /different person/);
    const task = (await db.query(`SELECT status FROM ex_task WHERE kind = 'termination_decide' AND ref_id = $1`, [hold.actionId])).rows[0] as { status: string };
    assert.equal(task.status, 'open');
    await control.decideTermination(db, lead(), hold.actionId, { confirm: true, note: 'Checked the pictures: a second person is answering.' }, engine.onSubmitted);
    const a = (await db.query<{ status: string; submit_reason: string; paused_at: Date | null }>('SELECT status, submit_reason, paused_at FROM ex_attempt WHERE attempt_id = $1', [Q.attempt])).rows[0];
    assert.deepEqual([a.status, a.submit_reason, a.paused_at], ['submitted', 'terminated', null]);
    assert.equal((await card(Q)).status, 'terminated');
    assert.equal((await db.query(`SELECT status FROM ex_task WHERE kind = 'termination_decide' AND ref_id = $1`, [hold.actionId])).rows[0].status, 'done');
    await assert.rejects(control.decideTermination(db, lead(), hold.actionId, { confirm: false, note: 'Changed my mind.' }, engine.onSubmitted), /already confirmed/);
  });

  await t.test('nobody decides in 10 minutes: the hold lapses, time is given back, the lead gets a task', async () => {
    await control.proctorAct(db, proctor(), R.attempt, { action: 'terminate', reason: 'Phone in hand, seen on the side camera.' });
    const hold = (await card(R)).hold!;
    const endsBefore = new Date((await db.query<{ ends_at: Date }>('SELECT ends_at FROM ex_attempt WHERE attempt_id = $1', [R.attempt])).rows[0].ends_at);
    advance(11 * MIN);
    await engine.autoSubmit(clock);
    const a = (await db.query<{ status: string; paused_at: Date | null; ends_at: Date }>('SELECT status, paused_at, ends_at FROM ex_attempt WHERE attempt_id = $1', [R.attempt])).rows[0];
    assert.equal(a.status, 'in_progress');
    assert.equal(a.paused_at, null);
    assert.equal(new Date(a.ends_at).getTime(), endsBefore.getTime() + 11 * MIN);
    assert.equal((await db.query(`SELECT 1 FROM ex_task WHERE kind = 'termination_lapsed' AND ref_id = $1 AND status = 'open'`, [R.attempt])).rows.length, 1);
    await assert.rejects(control.decideTermination(db, lead(), hold.actionId, { confirm: true, note: 'Too late now.' }, engine.onSubmitted), /already lapsed/);
    const lv = (await R.c.get(`/candidate/attempts/${R.attempt}/live`)).body;
    assert.equal(lv.paused, null);
    assert.match(lv.messages.at(-1).body, /continues/);
  });

  await t.test('timeline shows events, actions and messages; everything is in the audit chain', async () => {
    const tl = await control.attemptTimeline(db, proctor(), P.attempt);
    assert.deepEqual(tl.actions.map((x) => x.kind).sort(), ['pause', 'resume', 'warn']);
    assert.ok(tl.events.some((e) => e.type === 'multi_screen' && e.dismissed));
    assert.ok(tl.messages.some((m) => m.fromCandidate));
    const actions = (await db.query<{ action: string }>(`SELECT action FROM ex_audit WHERE action LIKE 'proctor.%'`)).rows.map((x) => x.action);
    for (const want of ['proctor.message', 'proctor.warn', 'proctor.broadcast', 'proctor.pause', 'proctor.resume', 'proctor.terminate', 'proctor.terminate_confirmed', 'proctor.terminate_lapsed', 'proctor.flag_dismissed']) assert.ok(actions.includes(want), want);
    assert.ok((await verifyAuditChain(db)).ok);
  });
});

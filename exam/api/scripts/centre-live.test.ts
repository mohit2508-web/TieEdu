/**
 * TiEEdu Exam E5b, the plan's done-when: a centre exam with 30 seats runs in
 * a college lab. Candidates over real HTTP (their lab address is set with
 * X-Forwarded-For, as Nginx would); staff and invigilators through the services.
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
import * as centre from '../src/services/centre';
import { createRunnerEngine } from '../src/runner/engine';
import { verifyAuditChain } from '../src/audit/ledger';
import { decryptFromBrowserFormat } from '../src/lib/crypto';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-10T08:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const MIN = 60_000;
const KEY = parseDataKey('9'.repeat(64));
const LAB = (n: number) => `103.21.4.${10 + n}`;

class Client {
  cookies = new Map<string, string>();
  ip = '49.36.1.1'; // a home address until they sit at a lab PC
  constructor(private base: string) {}
  async call(method: string, p: string, body?: unknown) {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-exam-client': 'web', 'x-forwarded-for': this.ip };
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(`${this.base}/v1${p}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) { const [k, ...v] = c.split(';')[0].split('='); this.cookies.set(k, v.join('=')); }
    return { status: res.status, body: (await res.json().catch(() => ({}))) as any };
  }
  get = (p: string) => this.call('GET', p);
  post = (p: string, b: unknown = {}) => this.call('POST', p, b);
}

test('E5b: a 30-seat centre exam in a college lab', async (t) => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  assert.deepEqual(await migrate(db), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  const engine = createRunnerEngine(db, KEY, { configured: false, execute: async () => ({ status: 'ok', stdout: '', stderr: '', ms: 0 }) }, 1);
  const app = createApp({ db, dataKey: KEY, superAdminIps: [], cookieSecure: false, trustProxy: 1, webUrl: 'http://exam.test', now: () => clock, engine });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => { server.close(); await pg.close(); });
  const ctx = (id: string, roles: StaffRole[] = ['super_admin']): StaffCtx => ({ staffId: id, email: `${id}@tieedu.in`, roles, perms: permissionsFor(roles), ip: null, now: clock });
  const ops = () => ctx('ops');
  const inv = () => ctx('inv-1', ['invigilator']);

  const { bankId } = await content.createBank(db, ctx('a'), { name: 'Lab bank', codePrefix: 'LAB', topics: [{ label: 'Quant' }] });
  for (let i = 0; i < 3; i++) {
    const r = await content.createItem(db, ctx('a'), bankId, { kind: 'mcq_single', topic: 'quant', difficulty: 'easy', content: { stem: `Interest ${i}: ${1000 + i * 100} at 10% for a year. Which option is the interest here?`, options: ['w', 'right', 'x', 'y'], answer: ['B'], explanation: 'The second option is right, as worked out above.' } }, KEY);
    await content.submitItem(db, ctx('a'), r.itemId, { confirmNotDuplicate: true }, KEY);
    await content.reviewItem(db, ctx('b'), r.itemId, { decision: 'approve', blindAnswer: ['B'], comment: 'Checked the working and the answer by hand.' }, KEY);
  }
  const { assessmentId } = await assessments.createAssessment(db, ctx('a'), { title: 'Lab mock' });
  await assessments.updateAssessment(db, ctx('a'), assessmentId, { spec: { variety: 'fixed', shuffle_options: false, sections: [{ key: 'q', title: 'Quant', minutes: 30, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 3 }] }] } });
  await assessments.requestPublish(db, ctx('a'), assessmentId, {});
  await assessments.decidePublish(db, ctx('b'), assessmentId, true, {});

  let centreId = '';
  await t.test('a centre: layout with broken PCs, the lab network; only the exam team sets it up', async () => {
    await assert.rejects(centre.createCentre(db, ops(), { name: 'Lab 3', city: 'Mathura', address: 'GLA University, Block C, Lab 3', rows: 5, cols: 7, networks: 'abc' }), /Not a network address/);
    await assert.rejects(centre.createCentre(db, ops(), { name: 'Lab 3', city: 'Mathura', address: 'GLA University, Block C, Lab 3', rows: 5, cols: 7, blocked: 'Z9' }), /not in the layout/);
    await assert.rejects(centre.createCentre(db, inv(), { name: 'Lab 3' }), /role does not include/);
    centreId = (await centre.createCentre(db, ops(), { name: 'GLA Lab 3', city: 'Mathura', address: 'GLA University, Block C, Lab 3, NH-2', rows: 5, cols: 7, blocked: 'A1, E7', networks: '103.21.4.0/24' })).centreId;
    const list = await centre.listCentres(db, ops());
    assert.equal(list.centres[0].seats, 33);
  });

  const people: { c: Client; examId: string; cid: string; attempt: string }[] = [];
  let sittingId = '';
  await t.test('an L4 exam needs a centre; seats: shuffled, one each, spacing respected', async () => {
    const opens = new Date(clock.getTime() + 60 * MIN);
    const base = { assessmentId, mode: 'scheduled', level: 'L4', opensAt: opens.toISOString(), closesAt: new Date(opens.getTime() + 45 * MIN).toISOString() };
    await assert.rejects(sittings.createSitting(db, ops(), { ...base, title: 'No centre' }), /Choose the test centre/);
    sittingId = (await sittings.createSitting(db, ops(), { ...base, title: 'Campus drive, Lab 3', centreId })).sittingId;
    const spaced = (await sittings.createSitting(db, ops(), { ...base, title: 'Spaced', centreId, seatSpacing: true })).sittingId;
    for (let i = 0; i < 30; i++) {
      const c = new Client(base_url());
      const r = await c.post('/candidate/auth/signup', { name: `Lab Candidate ${String(i + 1).padStart(2, '0')}`, email: `lab${i}@gla.test`, password: 'exam-pass-123' });
      people.push({ c, examId: r.body.examId, cid: '', attempt: '' });
    }
    for (const p of people) p.cid = (await db.query<{ candidate_id: string }>('SELECT candidate_id FROM ex_candidate WHERE exam_id = $1', [p.examId])).rows[0].candidate_id;
    const ids = people.map((p) => p.examId).join(', ');
    await sittings.addCandidates(db, ops(), sittingId, { identifiers: ids });
    await sittings.addCandidates(db, ops(), spaced, { identifiers: ids });
    await assert.rejects(centre.allocateSeats(db, ops(), spaced), /only 16 seats are free with spacing on/);
    await assert.rejects(centre.allocateSeats(db, inv(), sittingId), /role does not include/);
    const a = await centre.allocateSeats(db, ops(), sittingId);
    assert.deepEqual(a, { allocated: 30, total: 30, free: 3 });
    assert.equal((await centre.allocateSeats(db, ops(), sittingId)).allocated, 0, 'running it again changes nothing');
    const seats = (await db.query<{ seat: string }>('SELECT seat FROM ex_seat WHERE sitting_id = $1', [sittingId])).rows.map((r) => r.seat);
    assert.equal(new Set(seats).size, 30);
    assert.ok(!seats.includes('A1') && !seats.includes('E7'), 'broken PCs are not used');
  });
  function base_url() { return base; }

  await t.test('the candidate sees the centre, the seat and a door code; cannot start before check-in', async () => {
    advance(35 * MIN); // lobby open
    for (const p of people) p.attempt = (await p.c.post(`/candidate/sittings/${sittingId}/open`)).body.attemptId;
    const me = (await people[0].c.get(`/candidate/sittings/${sittingId}/centre`)).body;
    assert.equal(me.centre.name, 'GLA Lab 3');
    assert.match(me.seat, /^[A-E]\d$/);
    assert.match(me.code, /^[A-Z0-9]{8}$/);
    assert.equal(me.qr, `TIEEDU-CHECKIN:${me.code}`);
    assert.equal(me.checkedIn, false);
    advance(26 * MIN); // the exam has started
    people[0].c.ip = LAB(0);
    const st = await people[0].c.post(`/candidate/attempts/${people[0].attempt}/start`, { client: { fullscreen: true } });
    assert.equal(st.status, 409);
    assert.equal(st.body.code, 'not_checked_in');
  });

  const codeOf = async (p: (typeof people)[number]) => (await p.c.get(`/candidate/sittings/${sittingId}/centre`)).body.code as string;
  await t.test('at the door: scan (or type) the code, see the name, check the ID, let in', async () => {
    await assert.rejects(centre.lookupCode(db, inv(), sittingId, { code: 'ZZZZZZZZ' }), /not for this exam/);
    await assert.rejects(centre.lookupCode(db, ctx('ed', ['question_editor']), sittingId, { code: 'ZZZZZZZZ' }), /role does not include/);
    const code = await codeOf(people[0]);
    const card = await centre.lookupCode(db, inv(), sittingId, { code: `${code.slice(0, 4).toLowerCase()} ${code.slice(4)}` });
    assert.equal(card.name, 'Lab Candidate 01');
    assert.equal(card.checkedInAt, null);
    await assert.rejects(centre.checkIn(db, inv(), sittingId, card.candidateId, {}), /checked a photo ID/);
    assert.equal((await centre.checkIn(db, inv(), sittingId, card.candidateId, { idChecked: true })).already, false);
    assert.equal((await centre.checkIn(db, inv(), sittingId, card.candidateId, { idChecked: true })).already, true);
  });

  await t.test('only from the lab network: start and every answer', async () => {
    const p = people[0];
    p.c.ip = '49.36.1.1';
    const off = await p.c.post(`/candidate/attempts/${p.attempt}/start`, { client: { fullscreen: true } });
    assert.equal(off.status, 403);
    assert.equal(off.body.code, 'centre_network');
    p.c.ip = LAB(0);
    const st = await p.c.post(`/candidate/attempts/${p.attempt}/start`, { client: { fullscreen: true } });
    assert.equal(st.status, 200, JSON.stringify(st.body));
    const pre = await p.c.get(`/candidate/attempts/${p.attempt}/paper`);
    const item = JSON.parse(decryptFromBrowserFormat(pre.body.blob, Buffer.from(st.body.key, 'base64'))).sections[0].items[0].item_id;
    p.c.ip = '49.36.1.1';
    assert.equal((await p.c.post(`/candidate/attempts/${p.attempt}/answers`, { answers: [{ itemId: item, response: ['B'], seq: 1 }] })).status, 403, 'a phone hotspot or home Wi-Fi is refused');
    p.c.ip = LAB(0);
    assert.equal((await p.c.post(`/candidate/attempts/${p.attempt}/answers`, { answers: [{ itemId: item, response: ['B'], seq: 1 }] })).status, 200);
  });

  await t.test('the whole room: 27 more check in and sit, 1 absent, 1 refused at the door, a seat move, an incident', async () => {
    for (let i = 1; i < 28; i++) {
      const p = people[i];
      const card = await centre.lookupCode(db, inv(), sittingId, { code: await codeOf(p) });
      await centre.checkIn(db, inv(), sittingId, card.candidateId, { idChecked: true });
      p.c.ip = LAB(i);
      const st = await p.c.post(`/candidate/attempts/${p.attempt}/start`, { client: { fullscreen: true } });
      assert.equal(st.status, 200, `${i}: ${JSON.stringify(st.body)}`);
      const pre = await p.c.get(`/candidate/attempts/${p.attempt}/paper`);
      const items = JSON.parse(decryptFromBrowserFormat(pre.body.blob, Buffer.from(st.body.key, 'base64'))).sections[0].items;
      assert.equal((await p.c.post(`/candidate/attempts/${p.attempt}/answers`, { answers: items.map((it: any, k: number) => ({ itemId: it.item_id, response: [k <= i % 3 ? 'B' : 'A'], seq: 1 })) })).status, 200);
    }
    await centre.markAbsent(db, inv(), sittingId, people[28].cid);
    await assert.rejects(centre.refuseEntry(db, inv(), sittingId, people[29].cid, { reason: 'no' }), /why entry was refused/);
    await centre.refuseEntry(db, inv(), sittingId, people[29].cid, { reason: 'The ID card photo is of a different person.' });
    people[29].c.ip = LAB(29);
    assert.equal((await people[29].c.post(`/candidate/attempts/${people[29].attempt}/start`, { client: { fullscreen: true } })).body.code, 'not_checked_in');
    await assert.rejects(centre.moveSeat(db, inv(), sittingId, people[3].cid, { seat: 'A1', reason: 'PC froze' }), /not a usable seat/);
    const taken = (await db.query<{ seat: string }>('SELECT seat FROM ex_seat WHERE sitting_id = $1 AND candidate_id = $2', [sittingId, people[4].cid])).rows[0].seat;
    await assert.rejects(centre.moveSeat(db, inv(), sittingId, people[3].cid, { seat: taken, reason: 'PC froze' }), /taken/);
    const used = new Set((await db.query<{ seat: string }>('SELECT seat FROM ex_seat WHERE sitting_id = $1', [sittingId])).rows.map((r) => r.seat));
    const to = (await centre.centreView(db, inv(), sittingId)).centre.usable.find((s) => !used.has(s))!;
    assert.ok(to);
    assert.equal((await centre.moveSeat(db, inv(), sittingId, people[3].cid, { seat: to, reason: 'PC froze, moved to a spare PC' })).seat, to);
    assert.equal((await centre.incident(db, inv(), sittingId, people[5].cid, { note: 'Phone found under the keyboard at 10:20.' })).flagged, true);
    const v = await centre.centreView(db, inv(), sittingId);
    assert.deepEqual([v.counts.seated, v.counts.inExam, v.counts.absent, v.counts.expected], [30, 28, 1, 1]);
    assert.deepEqual(v.notes.map((n) => n.kind).sort(), ['absent', 'incident', 'refused', 'seat_move']);
  });

  await t.test('after the exam: everyone submitted; the incident is in the integrity review; the seat list prints', async () => {
    for (let i = 0; i < 28; i++) assert.equal((await people[i].c.post(`/candidate/attempts/${people[i].attempt}/submit`)).status, 200);
    advance(45 * MIN);
    await engine.housekeeping(clock);
    const r = (await db.query<{ rating: string; signals: { code: string }[] }>('SELECT rating, signals FROM ex_integrity WHERE attempt_id = $1', [people[5].attempt])).rows[0];
    assert.notEqual(r.rating, 'green');
    assert.ok(r.signals.some((s) => s.code === 'event:invigilator_incident'));
    const csv = await centre.seatsCsv(db, inv(), sittingId);
    const lines = csv.trim().split('\n');
    assert.equal(lines[0], 'seat,exam_id,name,door_code,checked_in');
    assert.equal(lines.length, 31);
    assert.equal(lines.filter((l) => l.endsWith(',yes')).length, 28);
    assert.ok((await verifyAuditChain(db)).ok);
  });
});

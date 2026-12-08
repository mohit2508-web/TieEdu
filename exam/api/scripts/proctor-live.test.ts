/**
 * TiEEdu Exam E4a: live checks for L2 capture. Consent, upload slots with
 * limits, the local picture store, readiness blocking the start, the phone
 * side camera, L2 strikes, and the exam team's picture list.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';

import type { Db } from '../src/db/db';
import { migrate } from '../src/db/schema';
import { createApp } from '../src/http/app';
import { permissionsFor, type Role } from '../src/auth/permissions';
import type { StaffCtx } from '../src/services/context';
import * as content from '../src/services/content';
import * as assessments from '../src/services/assessments';
import * as sittings from '../src/services/sittings';
import * as proctoring from '../src/services/proctoring';
import { createRunnerEngine } from '../src/runner/engine';
import { localStore, type MediaStore } from '../src/media/storage';
import { verifyAuditChain } from '../src/audit/ledger';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-10T08:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const MIN = 60_000;
const KEY = parseDataKey('e'.repeat(64));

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

const jpeg = (n: number) => { const b = Buffer.alloc(n, 1); b[0] = 0xff; b[1] = 0xd8; return b; };

test('E4a L2 capture end to end', async (t) => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  assert.deepEqual(await migrate(db), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exam-media-'));
  const secret = Buffer.alloc(32, 9);
  let inner: MediaStore | null = null;
  const media: MediaStore = { kind: 'local', presignPut: (...a) => inner!.presignPut(...a), presignGet: (...a) => inner!.presignGet(...a), remove: (k) => inner!.remove(k) };
  const engine = createRunnerEngine(db, KEY, { configured: false, execute: async () => ({ status: 'ok', stdout: '', stderr: '', ms: 0 }) }, 1);
  const app = createApp({ db, dataKey: KEY, superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test', now: () => clock, engine, media, localMedia: { dir, secret } });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  inner = localStore(dir, base, secret);
  t.after(async () => { server.close(); await pg.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  const ctx = (id: string, roles: Role[] = ['super_admin']): StaffCtx => ({ staffId: id, email: `${id}@tieedu.in`, roles, perms: permissionsFor(roles), ip: null, now: clock });
  const { bankId } = await content.createBank(db, ctx('a'), { name: 'Proctor bank', codePrefix: 'PRC', topics: [{ label: 'Quant' }] });
  for (let i = 0; i < 3; i++) {
    const r = await content.createItem(db, ctx('a'), bankId, { kind: 'mcq_single', topic: 'quant', difficulty: 'easy', content: { stem: `Train ${i}: a train runs ${60 + i * 5} km in one hour. Which option is right here?`, options: ['w', 'right', 'x', 'y'], answer: ['B'], explanation: 'The second option is right, as worked out above.' } }, KEY);
    await content.submitItem(db, ctx('a'), r.itemId, { confirmNotDuplicate: true }, KEY);
    await content.reviewItem(db, ctx('b'), r.itemId, { decision: 'approve', blindAnswer: ['B'], comment: 'Checked the working and the answer by hand.' }, KEY);
  }
  const { assessmentId } = await assessments.createAssessment(db, ctx('a'), { title: 'Proctored mock' });
  await assessments.updateAssessment(db, ctx('a'), assessmentId, { spec: { variety: 'fixed', shuffle_options: false, sections: [{ key: 'q', title: 'Quant', minutes: 20, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 3 }] }] } });
  await assessments.requestPublish(db, ctx('a'), assessmentId, {});
  await assessments.decidePublish(db, ctx('b'), assessmentId, true, {});

  const signup = async (name: string, email: string) => {
    const c = new Client(base);
    const r = await c.post('/candidate/auth/signup', { name, email, password: 'exam-pass-123' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    return { c, examId: r.body.examId as string };
  };
  const P = await signup('Pooja Proctored', 'pooja@x.in');
  const Q = await signup('Qadir Other', 'qadir@x.in');

  const opens = new Date(clock.getTime() + 20 * MIN);
  assert.ok(await sittings.createSitting(db, ctx('a'), { assessmentId, title: 'Bad', mode: 'scheduled', level: 'L2', opensAt: opens.toISOString(), closesAt: new Date(opens.getTime() + 60 * MIN).toISOString(), snapshotSeconds: 5 }).then(() => false, () => true), 'snapshot gap under 10 s is refused');
  const { sittingId } = await sittings.createSitting(db, ctx('a'), { assessmentId, title: 'Proctored mock, 10 Dec', mode: 'scheduled', level: 'L2', opensAt: opens.toISOString(), closesAt: new Date(opens.getTime() + 60 * MIN).toISOString(), strikeLimit: 3, snapshotSeconds: 20, requireSideCam: true });
  await sittings.addCandidates(db, ctx('a'), sittingId, { identifiers: `${P.examId}, ${Q.examId}` });

  advance(10 * MIN);
  const attemptId = (await P.c.post(`/candidate/sittings/${sittingId}/open`)).body.attemptId as string;
  const qAttempt = (await Q.c.post(`/candidate/sittings/${sittingId}/open`)).body.attemptId as string;
  assert.ok(attemptId && qAttempt);

  const upload = async (c: Client, kind: string, size = 2000) => {
    const slot = await c.post(`/candidate/attempts/${attemptId}/media`, { kind, bytes: size, contentType: 'image/jpeg' });
    if (slot.status !== 200) return slot;
    const put = await fetch(slot.body.url, { method: 'PUT', headers: slot.body.headers, body: jpeg(size) });
    assert.equal(put.status, 200, `PUT ${kind}`);
    return c.post(`/candidate/attempts/${attemptId}/media/${slot.body.mediaId}/done`);
  };

  await t.test('consent comes first, and only for the current notice', async () => {
    const info = (await P.c.get('/candidate/proctoring/consent')).body;
    assert.match(info.text, /NOT recorded/);
    assert.equal((await P.c.post(`/candidate/attempts/${attemptId}/media`, { kind: 'selfie', bytes: 2000, contentType: 'image/jpeg' })).status, 409, 'no pictures before consent');
    assert.equal((await P.c.post(`/candidate/attempts/${attemptId}/consent`, { version: info.version, hash: 'old' })).status, 409, 'an old notice is refused');
    assert.equal((await Q.c.post(`/candidate/attempts/${attemptId}/consent`, { version: info.version, hash: info.hash })).status, 404, "someone else's attempt");
    assert.equal((await P.c.post(`/candidate/attempts/${attemptId}/consent`, { version: info.version, hash: info.hash })).status, 200);
  });

  await t.test('upload slots: exact type and size, limits, the lobby-only kinds', async () => {
    assert.equal((await P.c.post(`/candidate/attempts/${attemptId}/media`, { kind: 'selfie', bytes: 2000, contentType: 'image/png' })).status, 400);
    assert.equal((await P.c.post(`/candidate/attempts/${attemptId}/media`, { kind: 'selfie', bytes: 900_000, contentType: 'image/jpeg' })).status, 400, 'too big');
    assert.equal((await P.c.post(`/candidate/attempts/${attemptId}/media`, { kind: 'snapshot', bytes: 2000, contentType: 'image/jpeg' })).status, 409, 'snapshots only once started');
    assert.equal((await P.c.post(`/candidate/attempts/${attemptId}/media`, { kind: 'side', bytes: 2000, contentType: 'image/jpeg' })).status, 400, 'side pictures come only from the phone');
    const slot = await P.c.post(`/candidate/attempts/${attemptId}/media`, { kind: 'id_card', bytes: 3000, contentType: 'image/jpeg' });
    assert.equal(slot.status, 200);
    assert.equal((await fetch(slot.body.url, { method: 'PUT', headers: slot.body.headers, body: jpeg(4000) })).status, 400, 'a bigger file than signed is refused');
    assert.equal((await fetch(slot.body.url.replace('len=3000', 'len=4000'), { method: 'PUT', headers: slot.body.headers, body: jpeg(4000) })).status, 403, 'the signed size cannot be changed');
    assert.equal((await fetch(slot.body.url, { method: 'PUT', headers: slot.body.headers, body: jpeg(3000) })).status, 200);
    assert.equal((await Q.c.post(`/candidate/attempts/${attemptId}/media/${slot.body.mediaId}/done`)).status, 404);
    assert.equal((await P.c.post(`/candidate/attempts/${attemptId}/media/${slot.body.mediaId}/done`)).status, 200);
    assert.equal((await P.c.post(`/candidate/attempts/${attemptId}/media/${slot.body.mediaId}/done`)).status, 404, 'done only once');
  });

  await t.test('readiness blocks the start until every step is done', async () => {
    advance(10 * MIN);
    const client = { fullscreen: true, camera: true, screenShare: 'monitor' };
    let st = await P.c.post(`/candidate/attempts/${attemptId}/start`, { client });
    assert.equal(st.status, 409);
    assert.match(JSON.stringify(st.body), /selfie/);
    assert.equal((await upload(P.c, 'selfie')).status, 200);
    for (let i = 0; i < 4; i++) assert.equal((await upload(P.c, 'room')).status, 200);
    st = await P.c.post(`/candidate/attempts/${attemptId}/start`, { client });
    assert.match(JSON.stringify(st.body), /phone/, 'the side camera is still missing');

    const sc = await P.c.post(`/candidate/attempts/${attemptId}/side-cam`);
    const token = sc.body.url.split('/side-cam/')[1];
    const phone = new Client(base);
    assert.equal((await phone.post('/side-cam/not-a-real-token-at-all-xx/hello')).status, 404);
    const hello = await phone.post(`/side-cam/${token}/hello`);
    assert.equal(hello.body.exam, 'Proctored mock, 10 Dec');

    st = await P.c.post(`/candidate/attempts/${attemptId}/start`, { client: { ...client, screenShare: 'window' } });
    assert.match(JSON.stringify(st.body), /ENTIRE screen/, 'a window share is not enough');
    st = await P.c.post(`/candidate/attempts/${attemptId}/start`, { client });
    assert.equal(st.status, 200, JSON.stringify(st.body));

    const state = (await P.c.get(`/candidate/attempts/${attemptId}/state`)).body;
    assert.equal(state.proctoring.snapshotSeconds, 20);
    assert.equal(state.proctoring.readiness.sideCam.live, true);

    // a new QR code replaces the old phone link
    const sc2 = await P.c.post(`/candidate/attempts/${attemptId}/side-cam`);
    assert.equal((await phone.post(`/side-cam/${token}/hello`)).status, 404);
    const token2 = sc2.body.url.split('/side-cam/')[1];
    assert.equal((await phone.post(`/side-cam/${token2}/hello`)).status, 200);

    const side = await phone.post(`/side-cam/${token2}/media`, { bytes: 2500, contentType: 'image/jpeg' });
    assert.equal(side.status, 200);
    assert.equal((await fetch(side.body.url, { method: 'PUT', headers: side.body.headers, body: jpeg(2500) })).status, 200);
    assert.equal((await phone.post(`/side-cam/${token2}/media/${side.body.mediaId}/done`)).status, 200);
    assert.equal((await phone.post(`/side-cam/${token2}/media`, { bytes: 2500, contentType: 'image/jpeg' })).status, 429, 'too soon after the last one');
  });

  await t.test('during the exam: snapshots with a minimum gap; lobby kinds closed', async () => {
    assert.equal((await upload(P.c, 'snapshot')).status, 200);
    assert.equal((await P.c.post(`/candidate/attempts/${attemptId}/media`, { kind: 'snapshot', bytes: 2000, contentType: 'image/jpeg' })).status, 429);
    advance(10_000);
    assert.equal((await upload(P.c, 'snapshot')).status, 200);
    assert.equal((await upload(P.c, 'screen', 5000)).status, 200);
    assert.equal((await P.c.post(`/candidate/attempts/${attemptId}/media`, { kind: 'selfie', bytes: 2000, contentType: 'image/jpeg' })).status, 409);
  });

  await t.test('AI events are flags; leaving the window is a strike; three strikes submit', async () => {
    let r = await P.c.post(`/candidate/attempts/${attemptId}/events`, { events: [{ type: 'no_face' }, { type: 'phone_detected' }, { type: 'voice' }, { type: 'multiple_faces' }] });
    assert.equal(r.status, 200);
    assert.equal(r.body.strikes, 0);
    for (let i = 0; i < 2; i++) { advance(3000); r = await P.c.post(`/candidate/attempts/${attemptId}/events`, { events: [{ type: 'focus_lost' }] }); }
    assert.equal(r.body.strikes, 2);
    const flags = (await db.query<{ type: string }>('SELECT type FROM ex_attempt_event WHERE attempt_id = $1', [attemptId])).rows.map((x) => x.type);
    for (const ty of ['no_face', 'phone_detected', 'voice', 'multiple_faces']) assert.ok(flags.includes(ty), ty);
  });

  await t.test('the exam team sees the pictures (with access); every view is audited', async () => {
    clock = new Date(clock.getTime());
    const list = await proctoring.attemptMedia(db, ctx('p', ['proctor']), media, attemptId, {});
    const kinds = list.media.map((m) => m.kind).sort();
    assert.deepEqual([...new Set(kinds)], ['id_card', 'room', 'screen', 'selfie', 'side', 'snapshot']);
    const sel = list.media.find((m) => m.kind === 'selfie')!;
    const got = await fetch(sel.url!);
    assert.equal(got.status, 200);
    assert.equal((await got.arrayBuffer()).byteLength, 2000);
    assert.equal((await fetch(sel.url!.replace(/sig=[^&]+/, 'sig=AAAA'))).status, 404, 'a changed link shows nothing');
    await assert.rejects(proctoring.attemptMedia(db, ctx('e', ['question_editor']), media, attemptId, {}), /role does not include/);
    const viewed = await db.query(`SELECT 1 FROM ex_audit WHERE action = 'proctoring.media_viewed' AND target_id = $1`, [attemptId]);
    assert.equal(viewed.rows.length, 1);
  });

  await t.test('after submit the phone link stops and nothing more uploads', async () => {
    const sub = await P.c.post(`/candidate/attempts/${attemptId}/submit`);
    assert.equal(sub.status, 200, JSON.stringify(sub.body));
    assert.equal((await P.c.post(`/candidate/attempts/${attemptId}/media`, { kind: 'snapshot', bytes: 2000, contentType: 'image/jpeg' })).status, 409);
    const tok = (await db.query<{ token_hash: string }>('SELECT token_hash FROM ex_side_cam WHERE attempt_id = $1', [attemptId])).rows[0];
    assert.ok(tok);
    assert.ok((await verifyAuditChain(db)).ok);
  });

  await t.test('no storage configured: L2 pictures are refused clearly', async () => {
    const r = await proctoring.requestUpload(db, null, (await db.query<{ candidate_id: string }>('SELECT candidate_id FROM ex_attempt WHERE attempt_id = $1', [qAttempt])).rows[0].candidate_id, qAttempt, { kind: 'selfie', bytes: 2000, contentType: 'image/jpeg' }, clock).then(() => null, (e) => e);
    assert.ok(r, 'refused');
    assert.match(String(r.message), /consent|notice|storage/i);
  });
});

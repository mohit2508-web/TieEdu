/**
 * TiEEdu Exam E5a: live checks for L3 (Safe Exam Browser). The "SEB" here is
 * a client that sends the same headers SEB sends; a real SEB check is listed
 * in the build log as still to do.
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
import * as seb from '../src/services/seb';
import { createRunnerEngine } from '../src/runner/engine';
import { buildSettings, configKey, keyHashFor } from '../src/seb/config';
import { decryptFromBrowserFormat } from '../src/lib/crypto';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-10T08:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const MIN = 60_000;
const KEY = parseDataKey('a'.repeat(64));
const WEB = 'http://exam.test';

class Client {
  cookies = new Map<string, string>();
  sebKey: string | null = null;
  token: string | null = null;
  constructor(private base: string) {}
  async call(method: string, p: string, body?: unknown, extra: Record<string, string> = {}) {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-exam-client': 'web', ...extra };
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    // Acting as SEB: hash of the public URL of this request + the Config Key.
    if (this.sebKey) headers['x-safeexambrowser-configkeyhash'] = keyHashFor(`${WEB}/v1${p}`, this.sebKey);
    if (this.token) headers['x-exam-seb'] = this.token;
    const res = await fetch(`${this.base}/v1${p}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) { const [k, ...v] = c.split(';')[0].split('='); this.cookies.set(k, v.join('=')); }
    const text = await res.text();
    let json: any = {};
    try { json = JSON.parse(text); } catch { json = { text }; }
    return { status: res.status, body: json, type: res.headers.get('content-type') || '' };
  }
  get = (p: string) => this.call('GET', p);
  post = (p: string, b: unknown = {}) => this.call('POST', p, b);
}

test('E5a Safe Exam Browser end to end', async (t) => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  assert.deepEqual(await migrate(db), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  const engine = createRunnerEngine(db, KEY, { configured: false, execute: async () => ({ status: 'ok', stdout: '', stderr: '', ms: 0 }) }, 1);
  const app = createApp({ db, dataKey: KEY, superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: WEB, now: () => clock, engine });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => { server.close(); await pg.close(); });
  const ctx = (id: string, roles: StaffRole[] = ['super_admin']): StaffCtx => ({ staffId: id, email: `${id}@tieedu.in`, roles, perms: permissionsFor(roles), ip: null, now: clock });

  const { bankId } = await content.createBank(db, ctx('a'), { name: 'SEB bank', codePrefix: 'SEB', topics: [{ label: 'Quant' }] });
  for (let i = 0; i < 2; i++) {
    const r = await content.createItem(db, ctx('a'), bankId, { kind: 'mcq_single', topic: 'quant', difficulty: 'easy', content: { stem: `Speed ${i}: ${40 + i * 10} km in one hour. Which option is the right speed here?`, options: ['w', 'right', 'x', 'y'], answer: ['B'], explanation: 'The second option is right, as worked out above.' } }, KEY);
    await content.submitItem(db, ctx('a'), r.itemId, { confirmNotDuplicate: true }, KEY);
    await content.reviewItem(db, ctx('b'), r.itemId, { decision: 'approve', blindAnswer: ['B'], comment: 'Checked the working and the answer by hand.' }, KEY);
  }
  const { assessmentId } = await assessments.createAssessment(db, ctx('a'), { title: 'SEB mock' });
  await assessments.updateAssessment(db, ctx('a'), assessmentId, { spec: { variety: 'fixed', shuffle_options: false, sections: [{ key: 'q', title: 'Quant', minutes: 30, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 2 }] }] } });
  await assessments.requestPublish(db, ctx('a'), assessmentId, {});
  await assessments.decidePublish(db, ctx('b'), assessmentId, true, {});

  const opens = new Date(clock.getTime() + 20 * MIN);
  const mk = (level: string, title: string) => sittings.createSitting(db, ctx('a'), { assessmentId, title, mode: 'scheduled', level, opensAt: opens.toISOString(), closesAt: new Date(opens.getTime() + 60 * MIN).toISOString() });
  const { sittingId } = await mk('L3', 'SEB mock, 10 Dec');
  const { sittingId: l1Sitting } = await mk('L1', 'Normal mock');
  const ck = configKey(buildSettings(WEB, sittingId));

  const signup = async (name: string, email: string) => {
    const c = new Client(base);
    const r = await c.post('/candidate/auth/signup', { name, email, password: 'exam-pass-123' });
    return { c, examId: r.body.examId as string, attempt: '' };
  };
  const S = await signup('Sana Locked', 'sana@x.in');
  const N = await signup('Neel Normal', 'neel@x.in');
  await sittings.addCandidates(db, ctx('a'), sittingId, { identifiers: `${S.examId}, ${N.examId}` });
  await sittings.addCandidates(db, ctx('a'), l1Sitting, { identifiers: N.examId });
  advance(21 * MIN);
  S.attempt = (await S.c.post(`/candidate/sittings/${sittingId}/open`)).body.attemptId;
  N.attempt = (await N.c.post(`/candidate/sittings/${sittingId}/open`)).body.attemptId;

  await t.test('the .seb file is served for L3 exams only', async () => {
    const f = await S.c.get(`/seb/${sittingId}/config.seb`);
    assert.equal(f.status, 200);
    assert.match(f.type, /application\/seb/);
    assert.match(f.body.text, /<key>startURL<\/key>/);
    assert.equal((await S.c.get(`/seb/${l1Sitting}/config.seb`)).status, 404);
  });

  await t.test('a normal browser cannot start, check says why; SEB with another config cannot either', async () => {
    const chk = (await N.c.post(`/seb/${sittingId}/check`)).body;
    assert.deepEqual([chk.required, chk.inSeb, chk.ok], [true, false, false]);
    assert.match(chk.launchUrl, /^seb:\/\/exam.test\/v1\/seb\//);
    const st = await N.c.post(`/candidate/attempts/${N.attempt}/start`, { client: {} });
    assert.equal(st.status, 409);
    assert.equal(st.body.code, 'seb_required');
    N.c.sebKey = 'f'.repeat(64);
    const wrong = await N.c.post(`/candidate/attempts/${N.attempt}/start`, { client: {} });
    assert.equal(wrong.status, 409);
    assert.match(wrong.body.error, /not with this exam/);
  });

  await t.test('SEB with the right config starts and gets a session token; full screen is not asked', async () => {
    S.c.sebKey = ck;
    assert.equal((await S.c.post(`/seb/${sittingId}/check`)).body.ok, true);
    const st = await S.c.post(`/candidate/attempts/${S.attempt}/start`, { client: { fullscreen: false } });
    assert.equal(st.status, 200, JSON.stringify(st.body));
    assert.match(st.body.sebToken, /^[A-Za-z0-9_-]{30,}$/);
    S.c.token = st.body.sebToken;
    const pre = await S.c.get(`/candidate/attempts/${S.attempt}/paper`);
    const paper = JSON.parse(decryptFromBrowserFormat(pre.body.blob, Buffer.from(st.body.key, 'base64')));
    const item = paper.sections[0].items[0].item_id;
    const sv = await S.c.post(`/candidate/attempts/${S.attempt}/answers`, { answers: [{ itemId: item, response: ['B'], seq: 1 }] });
    assert.equal(sv.status, 200, JSON.stringify(sv.body));
    (S as any).item = item;
  });

  await t.test('leaving SEB for a normal browser: no answers, no events, no submit, no resume', async () => {
    const tok = S.c.token;
    S.c.token = null;
    S.c.sebKey = null;
    const item = (S as any).item;
    assert.equal((await S.c.post(`/candidate/attempts/${S.attempt}/answers`, { answers: [{ itemId: item, response: ['A'], seq: 2 }] })).status, 423);
    assert.equal((await S.c.post(`/candidate/attempts/${S.attempt}/events`, { events: [{ type: 'copy' }] })).status, 423);
    assert.equal((await S.c.post(`/candidate/attempts/${S.attempt}/submit`)).status, 423);
    S.c.token = 'x'.repeat(32);
    assert.equal((await S.c.post(`/candidate/attempts/${S.attempt}/answers`, { answers: [{ itemId: item, response: ['A'], seq: 2 }] })).status, 423, 'a made-up token');
    S.c.token = null;
    assert.equal((await S.c.post(`/candidate/attempts/${S.attempt}/start`, { client: {} })).status, 409, 'resume in a normal browser is refused');
    // Back in SEB (for example after a reload): a new token, and the old one stops working.
    S.c.sebKey = ck;
    const again = await S.c.post(`/candidate/attempts/${S.attempt}/start`, { client: {} });
    assert.equal(again.body.resumed, true);
    S.c.token = tok;
    assert.equal((await S.c.post(`/candidate/attempts/${S.attempt}/answers`, { answers: [{ itemId: item, response: ['A'], seq: 3 }] })).status, 423, 'the old token was replaced');
    S.c.token = again.body.sebToken;
    assert.equal((await S.c.post(`/candidate/attempts/${S.attempt}/answers`, { answers: [{ itemId: item, response: ['A'], seq: 3 }] })).status, 200);
    assert.equal((await S.c.post(`/candidate/attempts/${S.attempt}/submit`)).status, 200);
  });

  await t.test('keys pasted from SEB are accepted; the JS API works as a second way', async () => {
    const pasted = 'ab'.repeat(32);
    await assert.rejects(seb.setExtraKeys(db, ctx('ops'), sittingId, { keys: 'not-a-key' }), /64-character/);
    await assert.rejects(seb.setExtraKeys(db, ctx('v', ['proctor']), sittingId, { keys: pasted }), /role does not include/);
    assert.deepEqual((await seb.setExtraKeys(db, ctx('ops'), sittingId, { keys: `${pasted}\n${pasted.toUpperCase()}` })).extraKeys, [pasted]);
    N.c.sebKey = pasted;
    assert.equal((await N.c.post(`/seb/${sittingId}/check`)).body.ok, true);
    N.c.sebKey = null;
    const pageUrl = `${WEB}/exams/${sittingId}`;
    const viaJs = await N.c.post(`/candidate/attempts/${N.attempt}/start`, { client: {}, seb: { pageUrl, configKey: keyHashFor(pageUrl, ck) } });
    assert.equal(viaJs.status, 200, JSON.stringify(viaJs.body));
    assert.ok(viaJs.body.sebToken);
    const info = await seb.staffInfo(db, ctx('ops'), WEB, sittingId);
    assert.equal(info.configKey, ck);
    assert.deepEqual(info.extraKeys, [pasted]);
  });

  await t.test('L1 exams are not affected', async () => {
    const a = (await N.c.post(`/candidate/sittings/${l1Sitting}/open`)).body.attemptId;
    const st = await N.c.post(`/candidate/attempts/${a}/start`, { client: { fullscreen: true } });
    assert.equal(st.status, 200);
    assert.equal(st.body.sebToken, null);
  });
});

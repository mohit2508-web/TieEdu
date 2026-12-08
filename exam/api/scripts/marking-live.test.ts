/**
 * TiEEdu Exam E6a: live checks for written, file and audio answers and
 * blind double marking. Candidates over real HTTP; staff through services.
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
import { permissionsFor, type StaffRole } from '../src/auth/permissions';
import type { StaffCtx } from '../src/services/context';
import * as content from '../src/services/content';
import * as assessments from '../src/services/assessments';
import * as sittings from '../src/services/sittings';
import * as marking from '../src/services/marking';
import { createRunnerEngine } from '../src/runner/engine';
import { localStore, type MediaStore } from '../src/media/storage';
import { verifyAuditChain } from '../src/audit/ledger';
import { decryptFromBrowserFormat } from '../src/lib/crypto';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-10T08:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const KEY = parseDataKey('8'.repeat(64));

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

test('E6a written, file and audio answers with double marking', async (t) => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  assert.deepEqual(await migrate(db), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exam-mark-'));
  const secret = Buffer.alloc(32, 3);
  let inner: MediaStore | null = null;
  const media: MediaStore = { kind: 'local', presignPut: (...a) => inner!.presignPut(...a), presignGet: (...a) => inner!.presignGet(...a), remove: async (k) => { removed.push(k); } };
  const removed: string[] = [];
  const engine = createRunnerEngine(db, KEY, { configured: false, execute: async () => ({ status: 'ok', stdout: '', stderr: '', ms: 0 }) }, 1, null, media);
  const app = createApp({ db, dataKey: KEY, superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test', now: () => clock, engine, media, localMedia: { dir, secret } });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  inner = localStore(dir, base, secret);
  t.after(async () => { server.close(); await pg.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const ctx = (id: string, roles: StaffRole[] = ['super_admin']): StaffCtx => ({ staffId: id, email: `${id}@tieedu.in`, roles, perms: permissionsFor(roles), ip: null, now: clock });
  const mk = (id: string) => ctx(id, ['marker']);

  const rubric = 'Full marks: names lookups, sorting and the cost on writes. Half: two of these. None: off topic.';
  const { bankId } = await content.createBank(db, ctx('a'), { name: 'Written bank', codePrefix: 'WRT', topics: [{ label: 'Db' }] });
  const add = async (kind: string, marked: Record<string, unknown>, stem: string) => {
    const r = await content.createItem(db, ctx('a'), bankId, { kind, topic: 'db', difficulty: 'medium', content: { stem, marked: { rubric, ...marked }, explanation: 'See the rubric: lookups, ordering and write cost are the three points.' } }, KEY);
    assert.deepEqual(r.checks.errors, [], JSON.stringify(r.checks.errors));
    await content.submitItem(db, ctx('a'), r.itemId, { confirmNotDuplicate: true }, KEY);
    await content.reviewItem(db, ctx('b'), r.itemId, { decision: 'approve', blindAnswer: null, comment: 'Rubric is clear and fair to mark.' }, KEY);
  };
  await add('subjective', { word_limit: 150 }, 'Explain why a database index speeds up reads, and what it costs.');
  await add('file', { file_types: ['pdf'] }, 'Draw the B-tree after inserting 5, 9, 2, 7 and upload it as a PDF.');
  await add('audio', { max_seconds: 60 }, 'In under a minute, explain an index to a non-technical manager.');
  const { assessmentId } = await assessments.createAssessment(db, ctx('a'), { title: 'Written mock' });
  await assessments.updateAssessment(db, ctx('a'), assessmentId, { spec: { variety: 'fixed', shuffle_options: false, sections: [{ key: 'w', title: 'Written', minutes: 30, marks: { correct: 10, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'db', difficulty: 'medium', count: 3 }] }] } });
  await assessments.requestPublish(db, ctx('a'), assessmentId, {});
  await assessments.decidePublish(db, ctx('b'), assessmentId, true, {});

  const P: Record<string, { c: Client; examId: string; attempt: string; items: any[] }> = {};
  for (const k of ['A', 'B']) {
    const c = new Client(base);
    const r = await c.post('/candidate/auth/signup', { name: `Writer ${k}`, email: `w${k.toLowerCase()}@x.in`, password: 'exam-pass-123' });
    P[k] = { c, examId: r.body.examId, attempt: '', items: [] };
  }
  const opens = new Date(clock.getTime() + 20 * MIN);
  const { sittingId } = await sittings.createSitting(db, ctx('a'), { assessmentId, title: 'Written mock, 10 Dec', mode: 'scheduled', level: 'L1', opensAt: opens.toISOString(), closesAt: new Date(opens.getTime() + 40 * MIN).toISOString() });
  await sittings.addCandidates(db, ctx('a'), sittingId, { identifiers: `${P.A.examId}, ${P.B.examId}` });
  advance(21 * MIN);
  for (const p of Object.values(P)) {
    p.attempt = (await p.c.post(`/candidate/sittings/${sittingId}/open`)).body.attemptId;
    const st = await p.c.post(`/candidate/attempts/${p.attempt}/start`, { client: { fullscreen: true } });
    const pre = await p.c.get(`/candidate/attempts/${p.attempt}/paper`);
    const paper = JSON.parse(decryptFromBrowserFormat(pre.body.blob, Buffer.from(st.body.key, 'base64')));
    p.items = paper.sections[0].items;
  }
  const item = (p: (typeof P)['A'], kind: string) => p.items.find((i: any) => i.kind === kind);

  await t.test('the paper tells candidates the limits but never the rubric', async () => {
    assert.equal(item(P.A, 'subjective').marked.word_limit, 150);
    assert.deepEqual(item(P.A, 'file').marked.file_types, ['pdf']);
    assert.equal(item(P.A, 'audio').marked.max_seconds, 60);
    assert.ok(!JSON.stringify(P.A.items).includes('Full marks'));
  });

  const upload = async (p: (typeof P)['A'], kind: string, contentType: string, bytes: number) => {
    const slot = await p.c.post(`/candidate/attempts/${p.attempt}/answer-file`, { itemId: item(p, kind).item_id, contentType, bytes, name: `my ${kind}.bin` });
    if (slot.status !== 200) return { status: slot.status, body: slot.body, mediaId: '' };
    const put = await fetch(slot.body.url, { method: 'PUT', headers: slot.body.headers, body: Buffer.alloc(bytes, 7) });
    assert.equal(put.status, 200);
    const done = await p.c.post(`/candidate/attempts/${p.attempt}/answer-file/${slot.body.mediaId}/done`);
    return { status: done.status, body: done.body, mediaId: slot.body.mediaId as string };
  };

  await t.test('uploads: only the allowed type and size, only for that question', async () => {
    assert.equal((await upload(P.A, 'file', 'image/png', 5000)).status, 400, 'this question takes PDF only');
    assert.equal((await upload(P.A, 'file', 'application/pdf', 20_000_000)).status, 400, 'too big');
    assert.equal((await upload(P.A, 'audio', 'application/pdf', 5000)).status, 400, 'a recording question takes audio');
    const bad = await P.A.c.post(`/candidate/attempts/${P.A.attempt}/answer-file`, { itemId: item(P.A, 'subjective').item_id, contentType: 'application/pdf', bytes: 5000 });
    assert.equal(bad.status, 400, 'not a file question');
    const f = await upload(P.A, 'file', 'application/pdf', 30_000);
    const a = await upload(P.A, 'audio', 'audio/webm', 40_000);
    assert.equal(f.status, 200);
    assert.equal(a.status, 200);
    // Pointing a file answer at someone else's (or no) upload is refused.
    const bFile = await upload(P.B, 'audio', 'audio/ogg', 20_000);
    assert.equal((await P.A.c.post(`/candidate/attempts/${P.A.attempt}/answers`, { answers: [{ itemId: item(P.A, 'audio').item_id, response: { mediaId: bFile.mediaId }, seq: 1 }] })).status, 400);
    const save = await P.A.c.post(`/candidate/attempts/${P.A.attempt}/answers`, { answers: [
      { itemId: item(P.A, 'subjective').item_id, response: 'An index keeps a sorted copy of a column so lookups do not scan every row; it costs extra work on every write.', seq: 2 },
      { itemId: item(P.A, 'file').item_id, response: { mediaId: f.mediaId, name: 'tree.pdf' }, seq: 2 },
      { itemId: item(P.A, 'audio').item_id, response: { mediaId: a.mediaId, name: 'answer.webm' }, seq: 2 },
    ] });
    assert.equal(save.status, 200, JSON.stringify(save.body));
    // B writes only the text and the recording; the file question stays blank.
    assert.equal((await P.B.c.post(`/candidate/attempts/${P.B.attempt}/answers`, { answers: [
      { itemId: item(P.B, 'subjective').item_id, response: 'It is faster.', seq: 1 },
      { itemId: item(P.B, 'audio').item_id, response: { mediaId: bFile.mediaId }, seq: 1 },
    ] })).status, 200);
  });

  await t.test('after submit the score waits for marking', async () => {
    for (const p of Object.values(P)) assert.equal((await p.c.post(`/candidate/attempts/${p.attempt}/submit`)).status, 200);
    const s = (await db.query<{ score_status: string }>('SELECT score_status FROM ex_attempt WHERE attempt_id = $1', [P.A.attempt])).rows[0];
    assert.equal(s.score_status, 'pending');
    const sum = await marking.markingSummary(db, mk('m1'));
    assert.deepEqual(sum.exams.map((e) => [e.waiting, e.forMe]), [[5, 5]], 'A: 3 answers, B: 2 (the blank file needs no marking)');
    await assert.rejects(marking.markingSummary(db, ctx('f', ['finance'])), /role does not include/);
  });

  await t.test('blind marking: no name, no other marks; never twice; a third marker when far apart', async () => {
    const next = await marking.nextToMark(db, mk('m1'), media, KEY, {});
    const task = next.task!;
    assert.equal(next.left, 5);
    assert.ok(!JSON.stringify(task).includes('Writer A') && !JSON.stringify(task).includes(P.A.examId), 'the marker does not see who wrote it');
    assert.match(task.code, /^[0-9A-F]{8}$/);
    assert.equal(task.rubric, rubric);
    assert.equal(task.maxPoints, 10);
    // Mark everything: m1 and m2 close on all answers except A's written one.
    const all: { attemptId: string; itemId: string }[] = [];
    for (;;) {
      const n = (await marking.nextToMark(db, mk('m1'), media, KEY, {})).task;
      if (!n) break;
      if (n.answer.file) {
        const got = await fetch(n.answer.file.url!);
        assert.equal(got.status, 200, 'the marker can open the file');
      }
      all.push({ attemptId: n.attemptId, itemId: n.itemId });
      await assert.rejects(marking.submitMark(db, mk('m1'), { attemptId: n.attemptId, itemId: n.itemId, points: 7.25 }, engine.onSubmitted), /steps of 0.5/);
      assert.equal((await marking.submitMark(db, mk('m1'), { attemptId: n.attemptId, itemId: n.itemId, points: 8 }, engine.onSubmitted)).state, 'needs_second');
    }
    assert.equal(all.length, 5);
    await assert.rejects(marking.submitMark(db, mk('m1'), { ...all[0], points: 9 }, engine.onSubmitted), /already marked/);
    const aWritten = all.find((x) => x.attemptId === P.A.attempt && x.itemId === item(P.A, 'subjective').item_id)!;
    for (const x of all) {
      const pts = x === aWritten ? 2 : 7;
      const r = await marking.submitMark(db, ctx('ed', ['question_editor']), { ...x, points: pts }, engine.onSubmitted);
      assert.equal(r.state, x === aWritten ? 'needs_third' : 'final');
    }
    await assert.rejects(marking.submitMark(db, mk('m3'), { ...aWritten, points: 7 }, engine.onSubmitted), /third marker, write a short reason/);
    assert.equal((await marking.submitMark(db, mk('m3'), { ...aWritten, points: 7, comment: 'Covers lookups and write cost clearly.' }, engine.onSubmitted)).state, 'final');
    assert.equal((await marking.nextToMark(db, mk('m4'), media, KEY, {})).task, null, 'nothing left');
  });

  await t.test('scores: final once all marking is done; a blank file is 0', async () => {
    const s = new Map((await db.query<{ attempt_id: string; score: string; max_score: string; score_status: string }>('SELECT attempt_id, score, max_score, score_status FROM ex_attempt WHERE attempt_id = ANY($1)', [[P.A.attempt, P.B.attempt]])).rows.map((r) => [r.attempt_id, r]));
    // A: written 8 & 2 & 7 → (8+7)/2 = 7.5; file (8+7)/2 = 7.5; audio 7.5 → 22.5
    assert.deepEqual([Number(s.get(P.A.attempt)!.score), Number(s.get(P.A.attempt)!.max_score), s.get(P.A.attempt)!.score_status], [22.5, 30, 'final']);
    // B: written 7.5, file blank 0, audio 7.5 → 15
    assert.deepEqual([Number(s.get(P.B.attempt)!.score), s.get(P.B.attempt)!.score_status], [15, 'final']);
  });

  await t.test('answer files are kept: the 90-day picture clean-up never touches them', async () => {
    advance(120 * DAY);
    await engine.housekeeping(clock);
    assert.ok(!removed.some((k) => k.includes('/answer/')));
    assert.equal((await db.query(`SELECT 1 FROM ex_media WHERE kind LIKE 'answer_%' AND status = 'deleted'`)).rows.length, 0);
    assert.ok((await verifyAuditChain(db)).ok);
  });
});

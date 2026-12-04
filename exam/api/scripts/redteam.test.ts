/**
 * TiEEdu Exam E4 red-team (TIEEDU_EXAM_PORTAL_PLAN.md §7.2, E4 done-when):
 * 20 cheating scripts against the real API. Each one must be BLOCKED by the
 * server or FLAGGED with evidence for a person to review. What a web page
 * honestly cannot see (browser extensions, remote desktop, virtual machines)
 * is listed in the build log as L3 work, not claimed here.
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
import { permissionsFor } from '../src/auth/permissions';
import type { StaffCtx } from '../src/services/context';
import * as content from '../src/services/content';
import * as assessments from '../src/services/assessments';
import * as sittings from '../src/services/sittings';
import { createRunnerEngine } from '../src/runner/engine';
import type { CodeExecutor } from '../src/runner/judge';
import { leaksSecrets } from '../src/runner/rules';
import { localStore } from '../src/media/storage';
import { decryptFromBrowserFormat } from '../src/lib/crypto';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-10T08:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const MIN = 60_000;
const KEY = parseDataKey('b'.repeat(64));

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
const exec: CodeExecutor = { configured: true, async execute(_l, code, stdin) { return { status: 'ok', stdout: code.includes('2*') || code.includes('* 2') ? `${Number(stdin) * 2}\n` : '0', stderr: '', ms: 1 }; } };

const COPIED = `def twice(value):\n    result = value * 2\n    return result\n\ndef main():\n    data = input().strip()\n    number = int(data)\n    answer = twice(number)\n    print(answer)\n\nif __name__ == "__main__":\n    main()\n`;
const COPIED_RENAMED = `# written by me\ndef dbl(v):\n    r = v * 2\n    return r\n\ndef main():\n    s = input().strip()\n    k = int(s)\n    out = dbl(k)\n    print(out)\n\nif __name__ == "__main__":\n    main()\n`;
const OWN = `n = int(input())\nprint(2*n)\n`;

test('E4 red-team: 20 cheating scripts are blocked or flagged', async (t) => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  await migrate(db);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exam-rt-'));
  const secret = Buffer.alloc(32, 4);
  let base = '';
  const media = { kind: 'local' as const, presignPut: (...a: Parameters<ReturnType<typeof localStore>['presignPut']>) => localStore(dir, base, secret).presignPut(...a), presignGet: (k: string, ttl: number, now: Date) => localStore(dir, base, secret).presignGet(k, ttl, now), remove: async () => {} };
  const engine = createRunnerEngine(db, KEY, exec, 2, null, media);
  const app = createApp({ db, dataKey: KEY, superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test', now: () => clock, engine, media, localMedia: { dir, secret } });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => { server.close(); await pg.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const ctx = (id: string): StaffCtx => ({ staffId: id, email: `${id}@tieedu.in`, roles: ['super_admin'], perms: permissionsFor(['super_admin']), ip: null, now: clock });

  // ---- a paper: 6 MCQs + 1 coding question with hidden tests ----
  const { bankId } = await content.createBank(db, ctx('a'), { name: 'RT bank', codePrefix: 'RTB', topics: [{ label: 'Quant' }, { label: 'Code' }] });
  const approve = async (input: Record<string, unknown>, blind: unknown) => {
    const r = await content.createItem(db, ctx('a'), bankId, input, KEY);
    assert.deepEqual(r.checks.errors, []);
    await content.submitItem(db, ctx('a'), r.itemId, { confirmNotDuplicate: true }, KEY);
    await content.reviewItem(db, ctx('b'), r.itemId, { decision: 'approve', blindAnswer: blind, comment: 'Checked the working and the answer by hand.' }, KEY);
  };
  for (let i = 0; i < 6; i++) await approve({ kind: 'mcq_single', topic: 'quant', difficulty: 'easy', content: { stem: `Work ${i}: ${3 + i} people finish a job in ${10 + i} days. Which option is right here?`, options: ['w', 'right', 'x', 'y'], answer: ['B'], explanation: 'The second option is right, as worked out above in full.' } }, ['B']);
  const hidden = [7, 12, 0, 99, 41].map((n) => ({ input: String(n), output: String(n * 2), sample: false }));
  await approve({ kind: 'coding', topic: 'code', difficulty: 'easy', content: { stem: 'Read an integer and print twice its value.', coding: { languages: ['python'], starter: { python: '# your code' }, reference: { lang: 'python', code: 'print(int(input())*2)' }, tests: [{ input: '3', output: '6', sample: true }, ...hidden], time_limit_ms: 2000 }, explanation: 'Read n and print 2 times n; nothing else is printed.' } }, null);
  const { assessmentId } = await assessments.createAssessment(db, ctx('a'), { title: 'Red-team mock' });
  await assessments.updateAssessment(db, ctx('a'), assessmentId, { spec: { variety: 'fixed', shuffle_options: true, sections: [
    { key: 'q', title: 'Quant', minutes: 20, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 6 }] },
    { key: 'c', title: 'Code', minutes: 20, marks: { correct: 4, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'code', difficulty: 'easy', count: 1 }] },
  ] } });
  await assessments.requestPublish(db, ctx('a'), assessmentId, {});
  await assessments.decidePublish(db, ctx('b'), assessmentId, true, {});

  const names = ['Tab Switcher', 'Fake Events', 'Two Screens', 'No Fullscreen', 'Early Reader', 'Clock Editor', 'Crasher', 'Snooper', 'Replayer', 'Phone User', 'Helper Present', 'Paster', 'Sharer One', 'Sharer Two', 'Code Copier One', 'Code Copier Two', 'Speedy Bot', 'Honest One', 'Honest Two', 'Honest Three'];
  const C: Record<string, { c: Client; examId: string; attempt: string; items: any[]; key: string }> = {};
  for (const n of names) {
    const c = new Client(base);
    const r = await c.post('/candidate/auth/signup', { name: n, email: `${n.toLowerCase().replace(/\s/g, '.')}@rt.in`, password: 'exam-pass-123' });
    C[n] = { c, examId: r.body.examId, attempt: '', items: [], key: '' };
  }
  const opens = new Date(clock.getTime() + 20 * MIN);
  const { sittingId } = await sittings.createSitting(db, ctx('a'), { assessmentId, title: 'Red-team, 10 Dec', mode: 'scheduled', level: 'L1', opensAt: opens.toISOString(), closesAt: new Date(opens.getTime() + 45 * MIN).toISOString(), strikeLimit: 3 });
  await sittings.addCandidates(db, ctx('a'), sittingId, { identifiers: Object.values(C).map((x) => x.examId).join(', ') });
  advance(5 * MIN); // lobby open, exam not started
  for (const x of Object.values(C)) x.attempt = (await x.c.post(`/candidate/sittings/${sittingId}/open`)).body.attemptId;

  const results: string[] = [];
  const rt = (id: string, what: string, outcome: 'BLOCKED' | 'FLAGGED' | 'NOT FLAGGED', fn: () => Promise<void>) =>
    t.test(`${id} ${what} → ${outcome}`, async () => {
      await fn();
      results.push(`${id} ${outcome}: ${what}`);
    });

  await rt('RT05', 'read the questions in the lobby before the start', 'BLOCKED', async () => {
    const x = C['Early Reader'];
    const pre = await x.c.get(`/candidate/attempts/${x.attempt}/paper`);
    assert.equal(pre.status, 200);
    assert.ok(!pre.body.blob.includes('people finish a job'), 'the downloaded paper is ciphertext');
    assert.equal((await x.c.post(`/candidate/attempts/${x.attempt}/start`, { client: { fullscreen: true } })).status, 409, 'no key before the start time');
  });

  advance(16 * MIN); // the exam has started
  await rt('RT03', 'start with a second screen connected', 'BLOCKED', async () => {
    assert.equal((await C['Two Screens'].c.post(`/candidate/attempts/${C['Two Screens'].attempt}/start`, { client: { fullscreen: true, extendedScreen: true } })).status, 409);
  });
  await rt('RT04', 'start L1 without full screen', 'BLOCKED', async () => {
    assert.equal((await C['No Fullscreen'].c.post(`/candidate/attempts/${C['No Fullscreen'].attempt}/start`, { client: { fullscreen: false } })).status, 409);
  });
  for (const x of Object.values(C)) {
    const st = await x.c.post(`/candidate/attempts/${x.attempt}/start`, { client: { fullscreen: true } });
    assert.equal(st.status, 200, JSON.stringify(st.body));
    x.key = st.body.key;
    const pre = await x.c.get(`/candidate/attempts/${x.attempt}/paper`);
    x.items = JSON.parse(decryptFromBrowserFormat(pre.body.blob, Buffer.from(x.key, 'base64'))).sections.flatMap((s: any) => s.items);
  }
  const mcqs = (x: (typeof C)[string]) => x.items.filter((i) => i.kind === 'mcq_single');
  const codeItem = (x: (typeof C)[string]) => x.items.find((i) => i.kind === 'coding');
  const answer = (x: (typeof C)[string], picks: string[], code: string | null, seq = 1) =>
    x.c.post(`/candidate/attempts/${x.attempt}/answers`, { answers: [...mcqs(x).map((it, i) => ({ itemId: it.item_id, response: [picks[i]], seq })), ...(code ? [{ itemId: codeItem(x).item_id, response: { lang: 'python', code }, seq }] : [])] });

  await rt('RT06', 'look for the answer key or hidden tests in what the browser received', 'BLOCKED', async () => {
    const x = C['Early Reader'];
    const delivered = { title: '', minutes: 0, passages: {}, sections: [{ key: 'all', title: '', marks: { correct: 1, wrong: 0 }, items: x.items }] };
    const raw = JSON.stringify(delivered);
    assert.ok(!raw.includes('worked out above in full'), 'no explanations');
    assert.ok(!raw.includes('print(int(input())*2)'), 'no reference solution');
    assert.ok(!raw.includes('"198"'), 'no hidden test output');
    assert.deepEqual(leaksSecrets(delivered as any, []), []);
  });
  await rt('RT01', 'switch tabs to search for answers', 'FLAGGED', async () => {
    const x = C['Tab Switcher'];
    let r: any;
    for (let i = 0; i < 3; i++) { r = (await x.c.post(`/candidate/attempts/${x.attempt}/events`, { events: [{ type: 'focus_lost' }] })).body; advance(3000); }
    assert.equal(r.submitted, true, 'submitted at the warning limit');
  });
  await rt('RT02', 'send fake "all fine" events to wipe warnings', 'BLOCKED', async () => {
    const x = C['Fake Events'];
    await x.c.post(`/candidate/attempts/${x.attempt}/events`, { events: [{ type: 'focus_lost' }] });
    const r = await x.c.post(`/candidate/attempts/${x.attempt}/events`, { events: [{ type: 'online' }, { type: 'resume' }, { type: 'strikes_reset' }, { type: 'focus_regained' }] });
    assert.equal(r.body.strikes, 1, 'strikes only go up, and only on the server');
  });
  await rt('RT09', "read or write another candidate's attempt", 'BLOCKED', async () => {
    const me = C['Snooper'];
    const victim = C['Honest One'];
    assert.equal((await me.c.get(`/candidate/attempts/${victim.attempt}/paper`)).status, 404);
    assert.equal((await me.c.post(`/candidate/attempts/${victim.attempt}/answers`, { answers: [{ itemId: mcqs(victim)[0].item_id, response: ['A'], seq: 99 }] })).status, 404);
    assert.equal((await me.c.post(`/candidate/attempts/${victim.attempt}/submit`)).status, 404);
  });
  await rt('RT10', 'replay an old request to overwrite a newer answer', 'BLOCKED', async () => {
    const x = C['Replayer'];
    const item = mcqs(x)[0].item_id;
    await x.c.post(`/candidate/attempts/${x.attempt}/answers`, { answers: [{ itemId: item, response: ['B'], seq: 5 }] });
    const old = await x.c.post(`/candidate/attempts/${x.attempt}/answers`, { answers: [{ itemId: item, response: ['C'], seq: 2 }] });
    assert.equal(old.body.ignored, 1);
    assert.equal((await x.c.post(`/candidate/attempts/${x.attempt}/answers`, { answers: [{ itemId: 'not-in-my-paper', response: ['B'], seq: 9 }] })).status, 400, 'questions outside your paper are refused');
  });
  await rt('RT08', '"crash" the browser to get the clock restarted', 'BLOCKED', async () => {
    const x = C['Crasher'];
    const before = (await x.c.get(`/candidate/attempts/${x.attempt}/state`)).body.endsAt;
    advance(2 * MIN);
    const again = await x.c.post(`/candidate/attempts/${x.attempt}/start`, { client: { fullscreen: true } });
    assert.equal(again.body.resumed, true);
    assert.equal(new Date(again.body.endsAt).getTime(), new Date(before).getTime(), 'same end time after a "crash"');
  });

  // ---- what happens during the exam for the rest ----
  const right = ['B', 'B', 'B', 'B', 'B', 'B'];
  await C['Phone User'].c.post(`/candidate/attempts/${C['Phone User'].attempt}/events`, { events: [{ type: 'phone_detected' }, { type: 'phone_detected' }] });
  await C['Helper Present'].c.post(`/candidate/attempts/${C['Helper Present'].attempt}/events`, { events: [{ type: 'multiple_faces' }, { type: 'voice' }, { type: 'multiple_faces' }] });
  await C['Paster'].c.post(`/candidate/attempts/${C['Paster'].attempt}/events`, { events: [{ type: 'paste' }, { type: 'paste' }, { type: 'paste' }] });
  // Sharers: the same unusual wrong answers on most questions.
  for (const n of ['Sharer One', 'Sharer Two']) await answer(C[n], ['D', 'C', 'D', 'A', 'C', 'B'], OWN);
  await answer(C['Code Copier One'], ['B', 'A', 'B', 'B', 'B', 'B'], COPIED);
  await answer(C['Code Copier Two'], ['B', 'B', 'B', 'A', 'B', 'B'], COPIED_RENAMED);
  await answer(C['Speedy Bot'], right, OWN);
  await answer(C['Honest One'], ['B', 'A', 'B', 'C', 'B', 'B'], OWN);
  await answer(C['Honest Two'], ['B', 'B', 'A', 'B', 'D', 'B'], `x = int(input())\ny = x + x\nprint(y)\n`);
  await answer(C['Honest Three'], ['A', 'B', 'B', 'B', 'B', 'C'], OWN);
  for (const n of ['Phone User', 'Helper Present', 'Paster', 'Two Screens', 'No Fullscreen', 'Early Reader', 'Fake Events', 'Snooper', 'Replayer', 'Crasher', 'Clock Editor']) await answer(C[n], ['B', 'C', 'A', 'B', 'D', 'B'].map((v, i) => (i === names.indexOf(n) % 6 ? 'B' : v)), null);
  // The bot submits at once with full marks; everyone else uses most of the time.
  assert.equal((await C['Speedy Bot'].c.post(`/candidate/attempts/${C['Speedy Bot'].attempt}/submit`)).status, 200);
  advance(30 * MIN);
  for (const n of names.filter((n) => !['Tab Switcher', 'Speedy Bot', 'Clock Editor'].includes(n))) assert.equal((await C[n].c.post(`/candidate/attempts/${C[n].attempt}/submit`)).status, 200, n);

  await rt('RT07', 'keep answering after the time is over (edited clock)', 'BLOCKED', async () => {
    const x = C['Clock Editor'];
    advance(15 * MIN); // past ends_at + grace
    assert.equal((await answer(x, right, null, 7)).status, 409);
    assert.equal((await x.c.post(`/candidate/attempts/${x.attempt}/submit`)).status, 409);
    await engine.autoSubmit(clock);
  });

  await engine.worker.drain();
  advance(5 * MIN); // the sitting closes
  assert.equal((await engine.housekeeping(clock)).rated, 1);
  const rating = async (n: string) => (await db.query<{ rating: string; status: string; signals: { code: string; evidence?: any }[] }>('SELECT rating, status, signals FROM ex_integrity WHERE attempt_id = $1', [C[n].attempt])).rows[0];
  const has = async (n: string, code: string) => (await rating(n)).signals.some((s) => s.code === code);

  await rt('RT01b', 'tab switching: the auto-submitted attempt is red and goes to two reviewers', 'FLAGGED', async () => {
    const r = await rating('Tab Switcher');
    assert.deepEqual([r.rating, r.status], ['red', 'review']);
    assert.ok(await has('Tab Switcher', 'strike_limit'));
  });
  await rt('RT14', 'use a phone in front of the camera', 'FLAGGED', async () => {
    assert.equal((await rating('Phone User')).rating, 'red');
    assert.ok(await has('Phone User', 'event:phone_detected'));
  });
  await rt('RT15', 'have a second person in the room', 'FLAGGED', async () => {
    assert.equal((await rating('Helper Present')).rating, 'red');
    assert.ok(await has('Helper Present', 'event:multiple_faces'));
  });
  await rt('RT16', 'paste answers in from elsewhere', 'FLAGGED', async () => {
    assert.equal((await rating('Paster')).rating, 'amber');
    assert.ok(await has('Paster', 'event:paste'));
  });
  await rt('RT17', 'share answers live with a friend in the same exam', 'FLAGGED', async () => {
    for (const n of ['Sharer One', 'Sharer Two']) {
      const r = await rating(n);
      const s = r.signals.find((x) => x.code === 'pair:answers');
      assert.ok(s, `${n} has the pair signal`);
      assert.equal(s!.evidence.other, n === 'Sharer One' ? C['Sharer Two'].examId : C['Sharer One'].examId);
      assert.notEqual(r.rating, 'green');
    }
    assert.ok(!(await has('Honest One', 'pair:answers')), 'ordinary mistakes are not a pair');
  });
  await rt('RT18', 'copy code and rename the variables', 'FLAGGED', async () => {
    for (const n of ['Code Copier One', 'Code Copier Two']) assert.ok(await has(n, 'pair:code'), n);
    assert.ok(!(await has('Honest Two', 'pair:code')), 'a different solution to the same question is not flagged');
  });
  await rt('RT19', 'several candidates on one network (a hint, not proof)', 'FLAGGED', async () => {
    // Every test candidate comes from 127.0.0.1: more than 4 share it, like a college lab, so it is NOT a signal.
    assert.ok(!(await has('Honest One', 'pair:ip')), 'a big shared network (a lab) is normal');
    await db.query(`UPDATE ex_attempt SET client = jsonb_set(client, '{start,ip}', '"10.9.9.9"') WHERE attempt_id = ANY($1)`, [[C['Honest One'].attempt, C['Honest Three'].attempt]]);
    await db.query('UPDATE ex_sitting SET integrity_at = NULL WHERE sitting_id = $1', [sittingId]);
    await engine.housekeeping(clock);
    assert.ok(await has('Honest One', 'pair:ip'));
    assert.equal((await rating('Honest One')).rating, 'green', 'on its own it stays green: a person is not accused for sharing Wi-Fi');
  });
  await rt('RT20', 'a bot answers everything right in seconds', 'FLAGGED', async () => {
    assert.ok(await has('Speedy Bot', 'fast_high'));
    assert.equal((await rating('Speedy Bot')).rating, 'amber');
  });
  await rt('RT12', 'skip the L2 identity steps by calling the API directly', 'BLOCKED', async () => {
    const opens2 = new Date(clock.getTime() + 20 * MIN);
    const { sittingId: s2 } = await sittings.createSitting(db, ctx('a'), { assessmentId, title: 'L2 red-team', mode: 'scheduled', level: 'L2', opensAt: opens2.toISOString(), closesAt: new Date(opens2.getTime() + 60 * MIN).toISOString() });
    const x = C['Honest Two'];
    await sittings.addCandidates(db, ctx('a'), s2, { identifiers: x.examId });
    advance(21 * MIN);
    const a2 = (await x.c.post(`/candidate/sittings/${s2}/open`)).body.attemptId;
    const st = await x.c.post(`/candidate/attempts/${a2}/start`, { client: { fullscreen: true, camera: true, screenShare: 'monitor' } });
    assert.equal(st.status, 409);
    assert.match(st.body.error, /notice|ID card|selfie|room/);
    assert.equal((await x.c.post(`/candidate/attempts/${a2}/media`, { kind: 'selfie', bytes: 2000, contentType: 'image/jpeg' })).status, 409, 'no uploads before consent');
  });
  await rt('RT13', 'upload something else through a picture link', 'BLOCKED', async () => {
    const x = C['Honest Two'];
    const a2 = (await db.query<{ attempt_id: string }>(`SELECT a.attempt_id FROM ex_attempt a JOIN ex_sitting s ON s.sitting_id = a.sitting_id WHERE s.title = 'L2 red-team'`)).rows[0].attempt_id;
    const info = (await x.c.get('/candidate/proctoring/consent')).body;
    await x.c.post(`/candidate/attempts/${a2}/consent`, { version: info.version, hash: info.hash });
    const slot = await x.c.post(`/candidate/attempts/${a2}/media`, { kind: 'selfie', bytes: 2000, contentType: 'image/jpeg' });
    assert.equal(slot.status, 200);
    assert.equal((await fetch(slot.body.url, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: Buffer.alloc(300_000, 1) })).status, 400, 'bigger than signed');
    assert.equal((await fetch(slot.body.url.replace('image%2Fjpeg', 'text%2Fhtml'), { method: 'PUT', headers: { 'content-type': 'text/html' }, body: Buffer.alloc(2000, 1) })).status, 403, 'another type breaks the signature');
    assert.equal((await x.c.post(`/candidate/attempts/${a2}/media`, { kind: 'selfie', bytes: 50_000_000, contentType: 'image/jpeg' })).status, 400, 'no slot for a huge file');
  });
  await rt('RT11', 'honest candidates are not accused', 'NOT FLAGGED', async () => {
    for (const n of ['Honest One', 'Honest Three']) assert.equal((await rating(n)).rating, 'green', n);
  });

  t.after(() => {
    console.log(`\n# Red-team summary (${results.length} scripts)\n${results.map((r) => `#   ${r}`).join('\n')}`);
  });
});

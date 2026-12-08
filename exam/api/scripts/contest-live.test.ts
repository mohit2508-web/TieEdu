/** TiEEdu Exam E7a: live checks for a contest from creation to certificates. */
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
import * as contests from '../src/services/contests';
import * as integrity from '../src/services/integrity';
import { createRunnerEngine } from '../src/runner/engine';
import { decryptFromBrowserFormat } from '../src/lib/crypto';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-10T08:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); contests.clearBoardCache(); };
const MIN = 60_000;
const KEY = parseDataKey('5'.repeat(64));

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

test('E7a contest: registration, freeze, integrity gate, certificates', async (t) => {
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
  const ops = () => ctx('ops-m', ['ops_manager']);

  const { bankId } = await content.createBank(db, ctx('a'), { name: 'Contest bank', codePrefix: 'CON', topics: [{ label: 'Quiz' }, { label: 'Warm' }] });
  const add = async (topic: string, i: number) => {
    const r = await content.createItem(db, ctx('a'), bankId, { kind: 'mcq_single', topic, difficulty: 'easy', content: { stem: `${topic === 'quiz' ? 'Contest' : 'Practice'} question ${i}: which option is the right one to pick here?`, options: ['right', 'w', 'x', 'y'], answer: ['A'], explanation: 'The first option is the right one, as worked out.' } }, KEY);
    await content.submitItem(db, ctx('a'), r.itemId, { confirmNotDuplicate: true }, KEY);
    await content.reviewItem(db, ctx('b'), r.itemId, { decision: 'approve', blindAnswer: ['A'], comment: 'Checked by hand, fine to use.' }, KEY);
  };
  for (let i = 0; i < 4; i++) await add('quiz', i);
  for (let i = 0; i < 2; i++) await add('warm', i);
  const mkA = async (title: string, topic: string, count: number, minutes: number) => {
    const { assessmentId } = await assessments.createAssessment(db, ctx('a'), { title });
    await assessments.updateAssessment(db, ctx('a'), assessmentId, { spec: { variety: 'fixed', shuffle_options: false, sections: [{ key: 's', title: 'S', minutes, marks: { correct: 5, wrong: 0 }, slots: [{ bank_id: bankId, topic, difficulty: 'easy', count }] }] } });
    await assessments.requestPublish(db, ctx('a'), assessmentId, {});
    await assessments.decidePublish(db, ctx('b'), assessmentId, true, {});
    return assessmentId;
  };
  const quiz = await mkA('Contest quiz', 'quiz', 4, 20);
  const warm = await mkA('Warm-up', 'warm', 2, 5);

  const T = (m: number) => new Date(clock.getTime() + m * MIN).toISOString();
  let contestId = '';
  await t.test('the exam team creates and publishes a contest; drafts are not public', async () => {
    const base = { slug: 'aiq-mock-2027', title: 'AIQ Mock 2027', tagline: 'A national AI quiz', format: 'quiz', teamSize: 1, assessmentId: quiz, practiceAssessmentId: warm, level: 'L1', registrationOpensAt: T(5), registrationClosesAt: T(50), startsAt: T(60), freezeMinutes: 10, winners: 2, meritPercent: 25, sponsors: [{ name: 'Acme Labs', url: 'https://acme.example' }, { name: 'Sneaky', url: 'javascript:alert(1)' }] };
    await assert.rejects(contests.createContest(db, ops(), { ...base, slug: 'Bad Slug' }), /web address/);
    await assert.rejects(contests.createContest(db, ops(), { ...base, registrationClosesAt: T(70) }), /no later than the start/);
    await assert.rejects(contests.createContest(db, ctx('p', ['proctor']), base), /role does not include/);
    contestId = (await contests.createContest(db, ops(), base)).contestId;
    await assert.rejects(contests.createContest(db, ops(), base), /taken/);
    assert.equal((await new Client(base_()).get('/public/contests/aiq-mock-2027')).status, 404, 'a draft is not public');
    const p = await contests.publishContest(db, ops(), contestId);
    assert.ok(p.sittingId && p.practiceSittingId);
    const pub = (await new Client(base_()).get('/public/contests/aiq-mock-2027')).body.contest;
    assert.equal(pub.phase, 'upcoming');
    assert.deepEqual(pub.sponsors, [{ name: 'Acme Labs', url: 'https://acme.example' }, { name: 'Sneaky', url: null }], 'unsafe links are dropped');
    assert.equal((await new Client(base_()).get('/public/contests')).body.contests.length, 1);
  });
  function base_() { return base; }

  const people: { c: Client; examId: string; board: string; attempt: string }[] = [];
  await t.test('registration: window, consent, public name rules, one entry each', async () => {
    const c0 = new Client(base);
    await c0.post('/candidate/auth/signup', { name: 'Asha Verma', email: 'c0@x.in', password: 'exam-pass-123' });
    assert.equal((await c0.post('/candidate/contests/aiq-mock-2027/register', { boardName: 'Asha V', consent: true })).status, 409, 'not open yet');
    advance(6 * MIN);
    assert.equal((await c0.post('/candidate/contests/aiq-mock-2027/register', { boardName: 'Asha V' })).status, 400, 'consent needed');
    assert.equal((await c0.post('/candidate/contests/aiq-mock-2027/register', { boardName: 'asha@mail.com', consent: true })).status, 400);
    assert.equal((await c0.post('/candidate/contests/aiq-mock-2027/register', { boardName: 'Asha V', consent: true })).status, 200);
    assert.equal((await c0.post('/candidate/contests/aiq-mock-2027/register', { boardName: 'Asha Two', consent: true })).status, 409, 'once');
    people.push({ c: c0, examId: '', board: 'Asha V', attempt: '' });
    for (let i = 1; i < 10; i++) {
      const c = new Client(base);
      await c.post('/candidate/auth/signup', { name: `Player ${i} Kumar`, email: `c${i}@x.in`, password: 'exam-pass-123' });
      if (i === 1) assert.equal((await c.post('/candidate/contests/aiq-mock-2027/register', { boardName: 'ASHA v', consent: true })).status, 409, 'public names are unique (any case)');
      assert.equal((await c.post('/candidate/contests/aiq-mock-2027/register', { boardName: `Player ${i}`, consent: true })).status, 200);
      people.push({ c, examId: '', board: `Player ${i}`, attempt: '' });
    }
    const mine = (await people[0].c.get('/candidate/contests/aiq-mock-2027')).body.mine;
    assert.equal(mine.boardName, 'Asha V');
    assert.ok(mine.practiceSittingId);
    // The practice round is open before the contest.
    const pr = await people[0].c.post(`/candidate/sittings/${mine.practiceSittingId}/open`);
    assert.equal(pr.status, 200, JSON.stringify(pr.body));
  });

  await t.test('teams: create, join with the code, full teams refuse more', async () => {
    const id = (await contests.createContest(db, ops(), { slug: 'team-cup', title: 'Team Cup 2027', format: 'quiz', teamSize: 2, assessmentId: quiz, level: 'L0', registrationOpensAt: T(-1), registrationClosesAt: T(20), startsAt: T(30) })).contestId;
    await contests.publishContest(db, ops(), id);
    const [a, b, c] = people;
    assert.equal((await a.c.post('/candidate/contests/team-cup/register', { boardName: 'Asha V', consent: true })).status, 400, 'a team contest needs a team');
    const made = await a.c.post('/candidate/contests/team-cup/register', { boardName: 'Asha V', consent: true, createTeam: 'Bit Brigade' });
    assert.match(made.body.teamJoinCode, /^[0-9A-F]{8}$/);
    assert.equal((await b.c.post('/candidate/contests/team-cup/register', { boardName: 'Player 1', consent: true, joinCode: 'ZZZZZZZZ' })).status, 404);
    assert.equal((await b.c.post('/candidate/contests/team-cup/register', { boardName: 'Player 1', consent: true, joinCode: made.body.teamJoinCode.toLowerCase() })).status, 200);
    assert.equal((await c.c.post('/candidate/contests/team-cup/register', { boardName: 'Player 2', consent: true, joinCode: made.body.teamJoinCode })).status, 409, 'full');
    const mineB = (await b.c.get('/candidate/contests/team-cup')).body.mine;
    assert.deepEqual(mineB.team.members, ['Asha V', 'Player 1']);
    assert.equal(mineB.team.joinCode, null, 'only the captain sees the join code');
  });

  await t.test('the contest: live board, then frozen for the public; staff always see it live', async () => {
    advance(55 * MIN); // 1 minute after the start (60 minutes from creation)
    for (const [i, p] of people.entries()) {
      const sid = (await p.c.get('/candidate/contests/aiq-mock-2027')).body.mine.sittingId;
      p.attempt = (await p.c.post(`/candidate/sittings/${sid}/open`)).body.attemptId;
      const st = await p.c.post(`/candidate/attempts/${p.attempt}/start`, { client: { fullscreen: true } });
      assert.equal(st.status, 200, `${i}: ${JSON.stringify(st.body)}`);
      const pre = await p.c.get(`/candidate/attempts/${p.attempt}/paper`);
      const items = JSON.parse(decryptFromBrowserFormat(pre.body.blob, Buffer.from(st.body.key, 'base64'))).sections[0].items;
      const right = i % 5; // 0..4 right → 0..20 marks
      await p.c.post(`/candidate/attempts/${p.attempt}/answers`, { answers: items.map((it: any, k: number) => ({ itemId: it.item_id, response: [k < right ? 'A' : 'B'], seq: 1 })) });
    }
    // Early finishers (before the freeze at 10 minutes in): players 0..4.
    advance(5 * MIN);
    for (const p of people.slice(0, 5)) assert.equal((await p.c.post(`/candidate/attempts/${p.attempt}/submit`)).status, 200);
    let board = (await new Client(base).get('/public/contests/aiq-mock-2027/board')).body;
    assert.equal(board.frozen, false);
    assert.equal(board.rows.length, 5);
    assert.equal(board.rows[0].name, 'Player 4');
    // Player 9 leaves the window three times: submitted at the warning limit (red).
    for (let k = 0; k < 3; k++) { await people[9].c.post(`/candidate/attempts/${people[9].attempt}/events`, { events: [{ type: 'focus_lost' }] }); advance(3000); }
    advance(6 * MIN); // now past the freeze
    for (const p of people.slice(5, 9)) assert.equal((await p.c.post(`/candidate/attempts/${p.attempt}/submit`)).status, 200);
    board = (await new Client(base).get('/public/contests/aiq-mock-2027/board')).body;
    assert.equal(board.frozen, true);
    assert.equal(board.rows.length, 6, 'the public sees only what came before the freeze (incl. the early auto-submit)');
    const staff = await contests.staffContest(db, ops(), contestId);
    assert.equal(staff.live.length, 10, 'staff see everything');
    assert.equal(staff.contest.phase, 'live');
  });

  await t.test('final results wait for the integrity review; then ranks and certificates', async () => {
    await assert.rejects(contests.publishResults(db, ops(), KEY, contestId), /not finished yet/);
    advance(30 * MIN);
    await assert.rejects(contests.publishResults(db, ops(), KEY, contestId), /still in integrity review/);
    const cheat = people[9].attempt;
    const why = 'You left the contest window three times; the rules allow two.';
    await integrity.vote(db, ctx('r1', ['integrity_reviewer']), cheat, { vote: 'invalid', note: 'Three leaves in nine seconds.', candidateReason: why });
    await integrity.vote(db, ctx('r2', ['integrity_reviewer']), cheat, { vote: 'invalid', note: 'Agree: event log shows three leaves.', candidateReason: why });
    const res = await contests.publishResults(db, ops(), KEY, contestId);
    assert.deepEqual(res, { ranked: 9, certificates: 9 });
    const board = (await new Client(base).get('/public/contests/aiq-mock-2027/board')).body;
    assert.equal(board.final, true);
    assert.equal(board.frozen, false);
    assert.equal(board.rows.length, 9, 'the invalid attempt is not ranked');
    assert.ok(!board.rows.some((r: any) => r.name === 'Player 9'));
    const certs = (await people[4].c.get('/candidate/certificates')).body.certificates;
    assert.equal(certs[0].kind, 'winner');
    assert.equal(certs[0].name, 'Player 4 Kumar', 'the certificate carries the real name');
    const v = (await new Client(base).get(`/public/certificates/${certs[0].code}`)).body;
    assert.equal(v.valid, true);
    assert.equal(v.name, 'P••••• 4 K••••', 'the public check masks the real name');
    assert.equal(v.boardName, 'Player 4');
    assert.equal((await people[9].c.get('/candidate/certificates')).body.certificates.length, 0);
    assert.equal((await new Client(base).get('/public/certificates/C-NOPE')).status, 404);
    const mine = (await people[0].c.get('/candidate/contests/aiq-mock-2027')).body.mine;
    assert.equal(mine.certificate.kind, 'participation');
  });

  await t.test('E7b: share cards, the public integrity report, the sitemap', async () => {
    const pub = new Client(base);
    const certs = (await people[4].c.get('/candidate/certificates')).body.certificates;
    const card = (await pub.get(`/public/share/${certs[0].code}`)).body;
    assert.equal(card.boardName, 'Player 4');
    assert.equal(card.rank, 1);
    assert.equal(card.topPercent, 12, 'rank 1 of 9 is the top 12%');
    assert.ok(!JSON.stringify(card).includes('Kumar'), 'never the real name');
    assert.equal((await pub.get('/public/share/C-NOPE')).status, 404);
    const rep = (await pub.get('/public/contests/aiq-mock-2027/integrity')).body;
    assert.equal(rep.finished, '10');
    assert.equal(rep.invalid, 'fewer than 5', 'small numbers are not shown exactly');
    assert.equal(rep.reviewedByPeople, 'fewer than 5');
    assert.equal(rep.invalidShare, '10%');
    assert.equal((await pub.get('/public/contests/team-cup/integrity')).status, 404, 'only after final results');
    const sm = (await pub.get('/public/sitemap')).body;
    assert.deepEqual(sm.contests.map((x: any) => x.slug).sort(), ['aiq-mock-2027', 'team-cup']);
    await contests.createContest(db, ops(), { slug: 'secret-draft', title: 'Secret draft contest', format: 'quiz', assessmentId: quiz, registrationOpensAt: T(10), registrationClosesAt: T(20), startsAt: T(30) });
    assert.ok(!(await pub.get('/public/sitemap')).body.contests.some((x: any) => x.slug === 'secret-draft'), 'drafts are not listed');
  });
});

/**
 * TiEEdu Exam E3c: a 2-round drive end to end with 50 candidates (plan §13 E3
 * done-when): exam → results → shortlist → two-person release → round 2
 * (interview) → release → scorecards, report, CSV.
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
import * as orgs from '../src/services/orgs';
import * as orgWs from '../src/services/orgWorkspace';
import * as access from '../src/services/access';
import * as content from '../src/services/content';
import * as assessments from '../src/services/assessments';
import * as results from '../src/services/results';
import * as integrity from '../src/services/integrity';
import { createRunnerEngine } from '../src/runner/engine';
import type { CodeExecutor } from '../src/runner/judge';
import { AGREEMENT_HASH, AGREEMENT_VERSION } from '../src/content/agreement';
import { verifyAuditChain } from '../src/audit/ledger';
import { decryptFromBrowserFormat } from '../src/lib/crypto';
import { hotp, totpCounter } from '../src/lib/totp';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-15T08:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const MIN = 60_000;
const KEY = parseDataKey('c3'.repeat(32));
const PASSWORD = 'Steady-Harbour-Lamp-41';
const noExec: CodeExecutor = { configured: false, execute: async () => ({ status: 'system_error', stdout: '', stderr: 'none', ms: 0 }) };

class Client {
  cookies = new Map<string, string>();
  constructor(private base: string) {}
  async call(method: string, path: string, body?: unknown) {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-exam-client': 'web' };
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(`${this.base}/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) { const [k, ...v] = c.split(';')[0].split('='); this.cookies.set(k, v.join('=')); }
    const text = await res.text();
    let json: any = {};
    try { json = JSON.parse(text); } catch { json = { text }; }
    return { status: res.status, body: json };
  }
  get = (p: string) => this.call('GET', p);
  post = (p: string, b: unknown = {}) => this.call('POST', p, b);
  put = (p: string, b: unknown = {}) => this.call('PUT', p, b);
}

test('E3c: 2-round drive, 50 candidates, end to end', async (t) => {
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

  // ---- set-up: verified Acme, a 4-question assessment, owner + recruiter ----
  const ctx = (id: string, roles: any[] = ['super_admin']): StaffCtx => ({ staffId: id, email: `${id}@tieedu.in`, roles, perms: permissionsFor(roles), ip: null, now: clock });
  await db.query(`INSERT INTO ex_staff (staff_id, email, name, status) VALUES ('s-a','a@t.in','A','active'), ('s-b','b@t.in','B','active'), ('s-c','c@t.in','C','active')`);
  const acme = await orgs.createOrg(db, ctx('s-a'), { name: 'Acme Software', type: 'company', domain: 'acme.in', kyc: { owner_name: 'Asha', owner_email: 'asha@acme.in', cin: 'U72200UP2015PTC012345' } });
  await orgs.submitOrg(db, ctx('s-a'), acme.org_id, {});
  await orgs.decideOrg(db, ctx('s-b'), acme.org_id, true, {});
  for (const [who, by] of [['s-a', 's-b'], ['s-b', 's-c']]) {
    const g = await access.requestGrant(db, ctx('s-a'), { staffId: who, orgId: acme.org_id, scope: 'question_bank', reason: 'Build the Acme assessment', days: 30 });
    await access.decideGrant(db, ctx(by), g.grantId, true, {});
  }
  const { bankId } = await content.createBank(db, ctx('s-a'), { orgId: acme.org_id, name: 'Acme OA', codePrefix: 'ACM', topics: [{ label: 'Quant' }] });
  for (let i = 0; i < 4; i++) {
    const it = await content.createItem(db, ctx('s-a'), bankId, { kind: 'mcq_single', topic: 'quant', difficulty: 'easy', content: { stem: `Acme question number ${i}: which option is the right one?`, options: ['a', 'b', 'c', 'd'], answer: ['B'], explanation: 'The second option is right, worked out in the stem.' } }, KEY);
    await content.submitItem(db, ctx('s-a'), it.itemId, {}, KEY);
    await content.reviewItem(db, ctx('s-b'), it.itemId, { decision: 'approve', blindAnswer: ['B'] }, KEY);
  }
  const { assessmentId } = await assessments.createAssessment(db, ctx('s-a'), { orgId: acme.org_id, title: 'Acme OA 2027' });
  await assessments.updateAssessment(db, ctx('s-a'), assessmentId, { spec: { variety: 'fixed', sections: [{ key: 'apt', title: 'Aptitude', minutes: 20, marks: { correct: 5, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 4 }] }] } });
  await assessments.requestPublish(db, ctx('s-a'), assessmentId, {});
  await assessments.decidePublish(db, ctx('s-b'), assessmentId, true, {});

  const secrets = new Map<string, string>();
  async function joinOrg(inviteUrl: string, email: string) {
    const c = new Client(base);
    await c.post(`/org/invite/${inviteUrl.split('/org/invite/')[1]}`, { password: PASSWORD });
    await c.post('/org/auth/login', { email, password: PASSWORD });
    const { secret } = (await c.get('/org/auth/enroll')).body;
    secrets.set(email, secret);
    assert.equal((await c.post('/org/auth/enroll', { code: hotp(secret, totpCounter(clock.getTime())) })).status, 200);
    return c;
  }
  async function relogin(c: Client, email: string) {
    advance(31_000);
    await c.post('/org/auth/login', { email, password: PASSWORD });
    assert.equal((await c.post('/org/auth/verify', { code: hotp(secrets.get(email)!, totpCounter(clock.getTime())) })).status, 200);
  }
  const { memberId } = await orgs.addMember(db, ctx('s-a'), acme.org_id, { email: 'asha@acme.in', name: 'Asha', role: 'org_owner' });
  const owner = await joinOrg((await db.tx((q) => orgWs.staffInviteMember(q, 's-a', acme.org_id, memberId!, 'http://exam.test', clock, null))).inviteUrl, 'asha@acme.in');
  await owner.post('/org/agreement', { version: AGREEMENT_VERSION, hash: AGREEMENT_HASH });
  const recruiter = await joinOrg((await owner.post('/org/members', { email: 'ravi@acme.in', name: 'Ravi', role: 'recruiter' })).body.inviteUrl, 'ravi@acme.in');

  // ---- the drive: online assessment (L1) + interview ----
  const slotStart = new Date(clock.getTime() + 2 * 60 * MIN);
  const c = await recruiter.post('/org/drives', {
    title: 'Graduate engineer hiring 2027', role_title: 'Graduate engineer', location: 'Noida', capacity: 60,
    description: 'Graduate engineers join a six-month programme in Noida. Selection: an online assessment, then a technical interview with the team.',
    registration_opens_at: clock.toISOString(), registration_closes_at: new Date(clock.getTime() + 90 * MIN).toISOString(),
  });
  const driveId = c.body.driveId;
  const slug = c.body.slug;
  const round1 = (await recruiter.post(`/org/drives/${driveId}/rounds`, { kind: 'assessment', assessmentId, level: 'L1', title: 'Online assessment' })).body.roundId;
  const round2 = (await recruiter.post(`/org/drives/${driveId}/rounds`, { kind: 'interview', title: 'Technical interview' })).body.roundId;
  const slotId = (await recruiter.post(`/org/drives/${driveId}/rounds/${round1}/slots`, { startsAt: slotStart.toISOString(), capacity: 60 })).body.slotId;
  assert.equal((await recruiter.post(`/org/drives/${driveId}/launch`)).body.status, 'open');

  // ---- 50 candidates register and book ----
  const cands: { c: Client; examId: string; attemptId?: string }[] = [];
  for (let i = 0; i < 50; i++) {
    const cl = new Client(base);
    const s = await cl.post('/candidate/auth/signup', { name: `Candidate ${String(i).padStart(2, '0')}`, email: `c${i}@x.in`, password: 'exam-pass-123' });
    await cl.put('/candidate/profile', { college: i % 2 ? 'GLA University' : 'AKTU College', branch: 'CSE', batch_year: 2027, cgpa: 8 });
    assert.equal((await cl.post(`/candidate/drives/${slug}/register`, { consent: true })).status, 200);
    assert.equal((await cl.post(`/candidate/rounds/${round1}/book`, { slotId })).status, 200);
    cands.push({ c: cl, examId: s.body.examId });
  }
  const sittingId = (await db.query<{ sitting_id: string }>('SELECT sitting_id FROM ex_drive_slot WHERE slot_id = $1', [slotId])).rows[0].sitting_id;

  await t.test('the exam: 45 submit, 1 hits the warning limit, 1 runs out of time, 3 are absent', async () => {
    clock = new Date(slotStart.getTime() - 20 * MIN);
    for (const [i, x] of cands.entries()) {
      if (i >= 47) continue;
      x.attemptId = (await x.c.post(`/candidate/sittings/${sittingId}/open`)).body.attemptId;
    }
    clock = new Date(slotStart.getTime() + MIN);
    for (const [i, x] of cands.entries()) {
      if (!x.attemptId) continue;
      const pre = await x.c.get(`/candidate/attempts/${x.attemptId}/paper`);
      const st = await x.c.post(`/candidate/attempts/${x.attemptId}/start`, { client: { fullscreen: true } });
      assert.equal(st.status, 200, JSON.stringify(st.body));
      const paper = JSON.parse(decryptFromBrowserFormat(pre.body.blob, Buffer.from(st.body.key, 'base64')));
      const items = paper.sections.flatMap((s: any) => s.items);
      const right = i < 45 ? i % 5 : 2; // 0..4 right answers → 0..20 marks
      await x.c.post(`/candidate/attempts/${x.attemptId}/answers`, { answers: items.map((it: any, k: number) => ({ itemId: it.item_id, response: [k < right ? 'B' : 'A'], seq: 1 })) });
      if (i < 45) assert.equal((await x.c.post(`/candidate/attempts/${x.attemptId}/submit`)).status, 200);
      if (i === 45) {
        for (let k = 0; k < 3; k++) {
          await x.c.post(`/candidate/attempts/${x.attemptId}/events`, { events: [{ type: 'focus_lost' }] });
          advance(2500);
        }
      }
    }
    const t45 = (await db.query<{ submit_reason: string }>('SELECT submit_reason FROM ex_attempt WHERE attempt_id = $1', [cands[45].attemptId])).rows[0];
    assert.equal(t45.submit_reason, 'strike_limit');
  });

  await t.test('results wait until the slot closes and grading is done', async () => {
    await relogin(recruiter, 'ravi@acme.in');
    const early = await recruiter.post(`/org/rounds/${round1}/results/compute`);
    assert.equal(early.status, 409);
    assert.match(early.body.error, /not finished/);
    clock = new Date(slotStart.getTime() + 36 * MIN); // past closes_at (20 + 15 buffer)
    assert.equal(await engine.autoSubmit(clock), 1, 'candidate 46 is submitted at time-up');
    await relogin(recruiter, 'ravi@acme.in');
    const ok = await recruiter.post(`/org/rounds/${round1}/results/compute`);
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.deepEqual(ok.body, { people: 50, appeared: 47 });
  });

  await t.test('integrity (E4c): no release while reviews are open; reviewers decide; compute again', async () => {
    const open = (await db.query<{ attempt_id: string; rating: string }>(`SELECT attempt_id, rating FROM ex_integrity WHERE status = 'review'`)).rows;
    const redOnes = open.filter((x) => x.rating === 'red').map((x) => x.attempt_id);
    assert.deepEqual(redOnes, [cands[45].attemptId], 'the warning-limit attempt is red');
    // Full marks in seconds (this test submits instantly) is amber: a person looks.
    assert.ok(open.filter((x) => x.rating === 'amber').length >= 9);
    assert.equal((await recruiter.post(`/org/rounds/${round1}/results/propose`)).status, 409, 'no release while reviews are open');
    for (const [who, asker, by] of [['s-a', 's-b', 's-c'], ['s-b', 's-a', 's-c'], ['s-c', 's-a', 's-b']]) {
      const g = await access.requestGrant(db, ctx(asker), { staffId: who, orgId: acme.org_id, scope: 'org_manage', reason: 'Integrity review of the Acme drive', days: 30 });
      await access.decideGrant(db, ctx(by), g.grantId, true, {});
    }
    const rev = (id: string) => ctx(id, ['integrity_reviewer']);
    for (const a of open.filter((x) => x.rating === 'amber')) {
      assert.equal((await integrity.vote(db, rev('s-a'), a.attempt_id, { vote: 'clear', note: 'Checked the answers and events: nothing wrong.' })).outcome, 'cleared');
    }
    const why = 'You left the exam window three times, which the rules allow at most twice.';
    assert.equal((await integrity.vote(db, rev('s-a'), cands[45].attemptId, { vote: 'invalid', note: 'Three leaves in 8 seconds, strike limit reached.', candidateReason: why })).outcome, 'needs_second');
    assert.equal((await integrity.vote(db, rev('s-b'), cands[45].attemptId, { vote: 'invalid', note: 'Agree: the event log shows three leaves.', candidateReason: why })).outcome, 'invalid');
    assert.equal((await recruiter.post(`/org/rounds/${round1}/results/propose`)).status, 409, 'decisions changed: compute again first');
    assert.equal((await recruiter.post(`/org/rounds/${round1}/results/compute`)).status, 200);
  });

  let shortlisted: string[] = [];
  await t.test('rule: top 10 (ties all through), flagged and absent held back with reasons', async () => {
    assert.equal((await recruiter.put(`/org/rounds/${round1}/results/rule`, { rule: { type: 'top_n', value: 0 } })).status, 400);
    assert.equal((await recruiter.put(`/org/rounds/${round1}/results/rule`, { rule: { type: 'top_n', value: 10 }, showScores: true })).status, 200);
    const r = (await recruiter.get(`/org/rounds/${round1}/results`)).body;
    const by = (n: number) => r.rows.find((x: any) => x.examId === cands[n].examId);
    assert.equal(by(4).score, 20);
    assert.equal(by(4).rank, 1);
    assert.equal(by(4).decision, 'shortlisted');
    assert.equal(by(0).decision, 'rejected');
    assert.match(by(45).reason, /Marked invalid after an integrity review/);
    assert.equal(by(45).flagged, false);
    assert.equal(by(45).integrity, 'invalid');
    assert.match(by(48).reason, /Did not take the exam/);
    // 9 people scored 20 (i % 5 === 4 for i < 45) and 9 scored 15: top 10 takes all 9 tied at 20 plus all 9 tied at 15.
    shortlisted = r.rows.filter((x: any) => x.decision === 'shortlisted').map((x: any) => x.examId);
    assert.equal(shortlisted.length, 18);
    assert.equal(r.rows.find((x: any) => x.score === 20).percentile > 90, true);
  });

  await t.test('an override needs a reason and is shown to candidates without that reason', async () => {
    const cid = (await db.query<{ candidate_id: string }>('SELECT candidate_id FROM ex_candidate WHERE exam_id = $1', [cands[47].examId])).rows[0].candidate_id;
    assert.equal((await recruiter.post(`/org/rounds/${round1}/results/${cid}/override`, { override: 'include', reason: '' })).status, 400);
    assert.equal((await recruiter.post(`/org/rounds/${round1}/results/${cid}/override`, { override: 'include', reason: 'Hospitalised on the day; interview agreed' })).status, 200);
    shortlisted.push(cands[47].examId);
  });

  await t.test('two-person release: the proposer cannot release; changes after proposing are refused', async () => {
    assert.equal((await recruiter.post(`/org/rounds/${round1}/results/propose`)).body.status, 'pending_release');
    assert.equal((await recruiter.post(`/org/rounds/${round1}/results/release`)).status, 403, 'a recruiter cannot release at all');
    const cid0 = (await db.query<{ candidate_id: string }>('SELECT candidate_id FROM ex_candidate WHERE exam_id = $1', [cands[0].examId])).rows[0].candidate_id;
    assert.equal((await recruiter.post(`/org/rounds/${round1}/results/${cid0}/override`, { override: 'include', reason: 'Late change' })).status, 409, 'frozen while waiting');
    await relogin(owner, 'asha@acme.in');
    const rel = await owner.post(`/org/rounds/${round1}/results/release`);
    assert.equal(rel.status, 200, JSON.stringify(rel.body));
    assert.equal(rel.body.shortlisted, 19);
    assert.equal(rel.body.nextRoundOpened, true);
    assert.equal((await recruiter.put(`/org/rounds/${round1}/results/rule`, { rule: { type: 'cutoff', value: 0 } })).status, 409, 'released is final');
  });

  await t.test('candidates see their result; scorecards verify publicly with masking', async () => {
    const top = cands[4];
    const v = (await top.c.get(`/candidate/drives/${slug}`)).body;
    assert.equal(v.rounds[0].status, 'shortlisted');
    assert.equal(v.rounds[0].result.scores.score, 20);
    assert.equal(v.rounds[0].result.scores.max, 20);
    assert.equal(v.rounds[1].status, 'eligible', 'round 2 unlocked');
    const low = (await cands[0].c.get(`/candidate/drives/${slug}`)).body;
    assert.equal(low.rounds[0].status, 'rejected');
    assert.match(low.rounds[0].result.reason, /Not in the top 10/);
    assert.equal(low.rounds[1].status, 'locked');
    const inc = (await cands[47].c.get(`/candidate/drives/${slug}`)).body;
    assert.equal(inc.rounds[0].result.reason, 'Decided by the organisation.', "the organisation's private reason is not shown");
    const card = await new Client(base).get(`/public/scorecard/${v.rounds[0].result.code}`);
    assert.equal(card.body.decision, 'shortlisted');
    assert.equal(card.body.scores.score, 20);
    assert.ok(!card.body.name.includes('Candidate'));
    assert.equal((await new Client(base).get('/public/scorecard/NOPE1-NOPE2')).status, 404);
  });

  await t.test('round 2 interview: results entered, then released by the exam team', async () => {
    const comp = await owner.post(`/org/rounds/${round2}/results/compute`);
    assert.equal(comp.body.people, 19);
    const rows = (await owner.get(`/org/rounds/${round2}/results`)).body.rows;
    assert.equal((await owner.post(`/org/rounds/${round2}/results/propose`)).status, 400, 'every interview needs a result');
    for (const [k, row] of rows.entries()) {
      assert.equal((await owner.post(`/org/rounds/${round2}/results/${row.candidateId}/interview`, { result: k < 6 ? 'pass' : 'fail', note: 'Panel of two' })).status, 200);
    }
    assert.equal((await owner.post(`/org/rounds/${round2}/results/propose`)).body.shortlisted, 6);
    assert.equal((await owner.post(`/org/rounds/${round2}/results/release`)).status, 403, 'the proposer cannot release');
    const pend = await results.pendingReleases(db, ctx('s-c', ['ops_manager']));
    assert.equal(pend.length, 1);
    await assert.rejects(results.approveRelease(db, { kind: 'staff', ctx: ctx('s-c', ['proctor']) }, round2), /does not include ex.results.release/);
    const rel = await results.approveRelease(db, { kind: 'staff', ctx: ctx('s-c', ['ops_manager']) }, round2);
    assert.equal(rel.shortlisted, 6);
    assert.equal(rel.nextRoundOpened, false);
  });

  await t.test('report and CSV', async () => {
    const rep = (await owner.get(`/org/drives/${driveId}/report`)).body;
    assert.equal(rep.drive.registered, 50);
    assert.deepEqual(rep.rounds[0].funnel, { inRound: 50, booked: 50, appeared: 47, shortlisted: 19, rejected: 31 });
    assert.equal(rep.rounds[0].histogram.reduce((a: number, b: number) => a + b, 0), 47);
    assert.equal(rep.rounds[0].sectionAverages[0].title, 'Aptitude');
    assert.equal(rep.rounds[1].funnel.shortlisted, 6);
    assert.equal(rep.colleges.reduce((a: number, b: any) => a + b.registered, 0), 50);
    assert.equal(rep.colleges.reduce((a: number, b: any) => a + b.furthestShortlisted, 0), 6);
    const csv = await owner.get(`/org/rounds/${round1}/results.csv`);
    assert.equal(csv.status, 200);
    assert.ok(csv.body.text.includes(cands[4].examId));
    assert.ok(csv.body.text.split('\n')[0].includes('section_apt'));
  });

  await t.test('audit chain intact', async () => {
    assert.equal((await verifyAuditChain(db)).ok, true);
    const acts = (await db.query<{ action: string }>('SELECT DISTINCT action FROM ex_audit')).rows.map((r) => r.action);
    for (const a of ['results.computed', 'results.rule_set', 'results.override_set', 'results.release_proposed', 'results.released', 'results.interview_set', 'results.exported']) assert.ok(acts.includes(a), a);
  });
});

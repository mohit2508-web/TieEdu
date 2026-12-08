/**
 * TiEEdu Exam E3b: a company runs a drive with 50 test candidates (plan §13
 * E3 done-when, rounds 1–2 up to booking; results and gating are E3c).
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
import * as drives from '../src/services/drives';
import { AGREEMENT_HASH, AGREEMENT_VERSION } from '../src/content/agreement';
import { verifyAuditChain } from '../src/audit/ledger';
import { hotp, totpCounter } from '../src/lib/totp';
import { parseDataKey } from '../src/config';

let clock = new Date('2026-12-14T09:00:00.000Z');
const advance = (ms: number) => { clock = new Date(clock.getTime() + ms); };
const HOUR = 3600_000;
const DAY = 24 * HOUR;
const KEY = parseDataKey('b2'.repeat(32));
const PASSWORD = 'Steady-Harbour-Lamp-41';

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
  patch = (p: string, b: unknown = {}) => this.call('PATCH', p, b);
  put = (p: string, b: unknown = {}) => this.call('PUT', p, b);
}

test('E3b: a company runs a drive with 50 candidates', async (t) => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  assert.deepEqual(await migrate(db), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  const app = createApp({ db, dataKey: KEY, superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test', now: () => clock });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => { server.close(); await pg.close(); });

  // ---- the exam team prepares Acme: verified org, an assessment, the owner's login ----
  const ctx = (id: string, roles: any[] = ['super_admin']): StaffCtx => ({ staffId: id, email: `${id}@tieedu.in`, roles, perms: permissionsFor(roles), ip: null, now: clock });
  await db.query(`INSERT INTO ex_staff (staff_id, email, name, status) VALUES ('s-a','s-a@tieedu.in','Staff A','active'), ('s-b','s-b@tieedu.in','Staff B','active'), ('s-c','s-c@tieedu.in','Staff C','active')`);
  const acme = await orgs.createOrg(db, ctx('s-a'), { name: 'Acme Software', type: 'company', domain: 'acme.in', kyc: { owner_name: 'Asha', owner_email: 'asha@acme.in', cin: 'U72200UP2015PTC012345' } });
  await orgs.submitOrg(db, ctx('s-a'), acme.org_id, {});
  await orgs.decideOrg(db, ctx('s-b'), acme.org_id, true, {});
  const g = await access.requestGrant(db, ctx('s-a'), { orgId: acme.org_id, scope: 'question_bank', reason: 'Build the Acme online assessment', days: 30 });
  await access.decideGrant(db, ctx('s-b'), g.grantId, true, {});
  const g2 = await access.requestGrant(db, ctx('s-a'), { staffId: 's-b', orgId: acme.org_id, scope: 'question_bank', reason: 'Review the Acme online assessment', days: 30 });
  await access.decideGrant(db, ctx('s-c'), g2.grantId, true, {});
  const { bankId } = await content.createBank(db, ctx('s-a'), { orgId: acme.org_id, name: 'Acme OA', codePrefix: 'ACM', topics: [{ label: 'Quant' }] });
  for (let i = 0; i < 3; i++) {
    const it = await content.createItem(db, ctx('s-a'), bankId, { kind: 'mcq_single', topic: 'quant', difficulty: 'easy', content: { stem: `Acme question number ${i}: which option is the right one here?`, options: ['a', 'b', 'c', 'd'], answer: ['B'], explanation: 'The second option is right, as worked out in the stem.' } }, KEY);
    await content.submitItem(db, ctx('s-a'), it.itemId, {}, KEY);
    await content.reviewItem(db, ctx('s-b'), it.itemId, { decision: 'approve', blindAnswer: ['B'] }, KEY);
  }
  const { assessmentId } = await assessments.createAssessment(db, ctx('s-a'), { orgId: acme.org_id, title: 'Acme OA 2027' });
  await assessments.updateAssessment(db, ctx('s-a'), assessmentId, { spec: { variety: 'fixed', sections: [{ key: 'a', title: 'Aptitude', minutes: 20, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 2 }] }] } });
  await assessments.requestPublish(db, ctx('s-a'), assessmentId, {});
  await assessments.decidePublish(db, ctx('s-b'), assessmentId, true, {});
  const { memberId } = await orgs.addMember(db, ctx('s-a'), acme.org_id, { email: 'asha@acme.in', name: 'Asha', role: 'org_owner' });
  const inv = await db.tx((q) => orgWs.staffInviteMember(q, 's-a', acme.org_id, memberId!, 'http://exam.test', clock, null));
  const owner = new Client(base);
  const tok = inv.inviteUrl.split('/org/invite/')[1];
  await owner.post(`/org/invite/${tok}`, { password: PASSWORD });
  await owner.post('/org/auth/login', { email: 'asha@acme.in', password: PASSWORD });
  const { secret } = (await owner.get('/org/auth/enroll')).body;
  assert.equal((await owner.post('/org/auth/enroll', { code: hotp(secret, totpCounter(clock.getTime())) })).status, 200);

  const driveBody = {
    title: 'Graduate engineer hiring 2027', role_title: 'Graduate engineer', location: 'Noida', ctc_text: '₹6 LPA',
    description: 'Graduate engineers join a six-month programme in Noida, then a product team. Selection: an online assessment, then a technical interview.',
    batch_years: '2027', degrees: 'B.Tech', branches: 'CSE, IT', min_cgpa: 7, max_backlogs: 0, capacity: 60,
    registration_opens_at: clock.toISOString(), registration_closes_at: new Date(clock.getTime() + 3 * DAY).toISOString(),
  };
  let driveId = '';
  let slug = '';
  let round1 = '';
  const slotIds: string[] = [];

  await t.test('a drive needs the agreement; the drive is built with rounds and slots', async () => {
    assert.equal((await owner.post('/org/drives', driveBody)).status, 409, 'agreement first');
    await owner.post('/org/agreement', { version: AGREEMENT_VERSION, hash: AGREEMENT_HASH });
    assert.equal((await owner.post('/org/drives', { ...driveBody, description: 'Pay the registration fee of 500.' })).status, 400);
    const c = await owner.post('/org/drives', driveBody);
    driveId = c.body.driveId;
    slug = c.body.slug;
    assert.equal(slug, 'acme-software-graduate-engineer-hiring-2027');
    const as = await owner.get('/org/assessments');
    assert.deepEqual(as.body.assessments.map((a: any) => a.title), ['Acme OA 2027'], 'only published, only its own; no questions');
    assert.equal(as.body.assessments[0].questions, 2);
    assert.equal((await owner.post(`/org/drives/${driveId}/launch`)).status, 400, 'no rounds yet');
    round1 = (await owner.post(`/org/drives/${driveId}/rounds`, { title: 'Online assessment', kind: 'assessment', assessmentId, level: 'L1' })).body.roundId;
    await owner.post(`/org/drives/${driveId}/rounds`, { title: 'Technical interview', kind: 'interview' });
    assert.equal((await owner.post(`/org/drives/${driveId}/rounds/${round1}/slots`, { startsAt: new Date(clock.getTime() + 30 * 60_000).toISOString(), capacity: 30 })).status, 400, 'too soon');
    for (const h of [48, 52]) slotIds.push((await owner.post(`/org/drives/${driveId}/rounds/${round1}/slots`, { startsAt: new Date(clock.getTime() + h * HOUR).toISOString(), capacity: 30 })).body.slotId);
    const d = await owner.get(`/org/drives/${driveId}`);
    assert.deepEqual(d.body.launchProblems, []);
    assert.equal(d.body.rounds[0].slots.length, 2);
    assert.equal(d.body.needsApproval, false);
    assert.equal((await owner.post(`/org/drives/${driveId}/launch`)).body.status, 'open');
  });

  await t.test('after opening, eligibility is frozen but the text can change', async () => {
    assert.equal((await owner.patch(`/org/drives/${driveId}`, { min_cgpa: 6 })).status, 409);
    assert.equal((await owner.patch(`/org/drives/${driveId}`, { location: 'Noida (hybrid)' })).status, 200);
    assert.equal((await owner.patch(`/org/drives/${driveId}`, { capacity: 1000 })).status, 409, 'raising above 500 needs approval');
  });

  await t.test('public listing and drive page', async () => {
    const anon = new Client(base);
    const list = await anon.get('/public/drives');
    assert.deepEqual(list.body.drives.map((d: any) => d.slug), [slug]);
    assert.equal((await anon.get(`/public/drives?org=acme-software`)).body.drives.length, 1);
    const one = await anon.get(`/public/drives/${slug}`);
    assert.deepEqual(one.body.rounds.map((r: any) => r.kind), ['assessment', 'interview']);
    assert.equal(one.body.eligibility.min_cgpa, 7);
  });

  // ---- 50 candidates ----
  type Cand = { c: Client; email: string; examId: string };
  const cands: Cand[] = [];
  const ineligible = new Map<number, Record<string, unknown> | null>([
    [45, { batch_year: 2026 }], [46, { cgpa: 6.5 }], [47, { backlogs: 2 }], [48, { branch: 'ECE' }], [49, null],
  ]);
  await t.test('50 candidates sign up; 45 are eligible, 5 are told exactly why not', async () => {
    for (let i = 0; i < 50; i++) {
      const c = new Client(base);
      const email = `cand${i}@x.in`;
      const s = await c.post('/candidate/auth/signup', { name: `Candidate ${i}`, email, password: 'exam-pass-123' });
      cands.push({ c, email, examId: s.body.examId });
      const tweak = ineligible.get(i);
      if (tweak !== null) await c.put('/candidate/profile', { college: 'GLA University', degree: 'B.Tech', branch: 'CSE', batch_year: 2027, cgpa: 7.5, backlogs: 0, ...(tweak || {}) });
    }
    assert.equal((await cands[0].c.post(`/candidate/drives/${slug}/register`, {})).status, 400, 'consent is required');
    let ok = 0;
    const reasons: string[] = [];
    for (const [i, x] of cands.entries()) {
      const r = await x.c.post(`/candidate/drives/${slug}/register`, { consent: true });
      if (r.status === 200) ok++;
      else {
        assert.equal(r.status, 409, `candidate ${i}: ${JSON.stringify(r.body)}`);
        reasons.push(r.body.error);
      }
    }
    assert.equal(ok, 45);
    assert.equal(reasons.length, 5);
    assert.ok(reasons.some((r) => /2027 batch/.test(r)) && reasons.some((r) => /minimum CGPA/.test(r)) && reasons.some((r) => /backlog/.test(r)) && reasons.some((r) => /CSE, IT/.test(r)) && reasons.some((r) => /Fill in your profile/.test(r)));
    assert.equal((await cands[0].c.post(`/candidate/drives/${slug}/register`, { consent: true })).status, 409, 'only once');
    const mine = await cands[0].c.get(`/candidate/drives/${slug}`);
    assert.equal(mine.body.rounds[0].status, 'eligible');
    assert.equal(mine.body.rounds[1].status, 'locked', 'round 2 opens only after a shortlist (E3c)');
  });

  await t.test('31 people race for 30 seats: exactly 30 get them', async () => {
    const results = await Promise.all(cands.slice(0, 31).map((x) => x.c.post(`/candidate/rounds/${round1}/book`, { slotId: slotIds[0] })));
    assert.equal(results.filter((r) => r.status === 200).length, 30);
    assert.equal(results.filter((r) => r.status === 409).length, 1);
    const left = results.findIndex((r) => r.status === 409);
    assert.equal((await cands[left].c.post(`/candidate/rounds/${round1}/book`, { slotId: slotIds[1] })).status, 200);
    for (const x of cands.slice(31, 45)) assert.equal((await x.c.post(`/candidate/rounds/${round1}/book`, { slotId: slotIds[1] })).status, 200);
    assert.equal((await cands[46].c.post(`/candidate/rounds/${round1}/book`, { slotId: slotIds[1] })).status, 403, 'not registered');
  });

  await t.test('booking puts the candidate on the exam roster, with an admit card', async () => {
    const ex = await cands[40].c.get('/candidate/sittings');
    assert.equal(ex.body.sittings.length, 1);
    assert.match(ex.body.sittings[0].title, /Graduate engineer hiring 2027 · Online assessment/);
    const admit = await cands[40].c.get(`/candidate/rounds/${round1}/admit`);
    assert.match(admit.body.code, /^[2-9A-Z]{5}-[2-9A-Z]{5}$/);
    assert.equal(admit.body.examId, cands[40].examId);
    const check = await new Client(base).get(`/public/admit/${admit.body.code}`);
    assert.equal(check.body.valid, true);
    assert.ok(!check.body.name.includes('Candidate 40'), 'name masked');
    assert.equal(check.body.examId.includes(cands[40].examId), false);
  });

  await t.test('moving to another slot updates both rosters; it closes 30 minutes before', async () => {
    const x = cands[44];
    const before = (await x.c.get(`/candidate/drives/${slug}`)).body.rounds[0];
    assert.equal(before.slotId, slotIds[1]);
    assert.equal((await x.c.post(`/candidate/rounds/${round1}/book`, { slotId: slotIds[0] })).status, 409, 'slot 1 is full');
    const soon = (await owner.post(`/org/drives/${driveId}/rounds/${round1}/slots`, { startsAt: new Date(clock.getTime() + 61 * 60_000).toISOString(), capacity: 10 })).body.slotId;
    assert.equal((await x.c.post(`/candidate/rounds/${round1}/book`, { slotId: soon })).status, 200);
    const onOld = (await db.query('SELECT 1 FROM ex_sitting_candidate sc JOIN ex_drive_slot s ON s.sitting_id = sc.sitting_id JOIN ex_candidate c ON c.candidate_id = sc.candidate_id WHERE s.slot_id = $1 AND c.email = $2', [slotIds[1], x.email])).rows.length;
    assert.equal(onOld, 0, 'removed from the old roster');
    advance(35 * 60_000);
    assert.equal((await x.c.post(`/candidate/rounds/${round1}/book`, { slotId: slotIds[1] })).status, 409, 'too close to the start to change');
    assert.equal((await cands[30].c.post(`/candidate/rounds/${round1}/book`, { slotId: soon })).status, 409, 'booking closed for that slot');
    // The owner's session idled out during the wait; sign in again with a fresh code.
    advance(31_000);
    await owner.post('/org/auth/login', { email: 'asha@acme.in', password: PASSWORD });
    assert.equal((await owner.post('/org/auth/verify', { code: hotp(secret, totpCounter(clock.getTime())) })).status, 200);
  });

  await t.test('withdrawing frees the seat and cannot be undone', async () => {
    const x = cands[43];
    assert.equal((await x.c.post(`/candidate/drives/${slug}/withdraw`)).body.status, 'withdrawn');
    assert.equal((await x.c.get('/candidate/sittings')).body.sittings.length, 0);
    assert.equal((await x.c.post(`/candidate/drives/${slug}/register`, { consent: true })).status, 409);
  });

  await t.test('the organisation sees registrations with the shared profile', async () => {
    const regs = (await owner.get(`/org/drives/${driveId}/registrations`)).body.registrations;
    assert.equal(regs.length, 45);
    assert.equal(regs.filter((r: any) => r.status === 'registered').length, 44);
    const one = regs.find((r: any) => r.email === 'cand0@x.in');
    assert.equal(one.profile.cgpa, 7.5);
    assert.equal(one.rounds[0].status, 'booked');
    const d = await owner.get(`/org/drives/${driveId}`);
    assert.equal(d.body.rounds[0].slots.find((x: any) => x.slot_id === slotIds[0]).booked, 30);
  });

  await t.test('invite-only drive: hidden without the link, link bound to its email', async () => {
    const c = await owner.post('/org/drives', { ...driveBody, title: 'Campus referral drive 2027', visibility: 'invite_only', capacity: 20 });
    const id = c.body.driveId;
    const r1 = (await owner.post(`/org/drives/${id}/rounds`, { kind: 'assessment', assessmentId })).body.roundId;
    await owner.post(`/org/drives/${id}/rounds/${r1}/slots`, { startsAt: new Date(clock.getTime() + 60 * HOUR).toISOString(), capacity: 20 });
    await owner.post(`/org/drives/${id}/launch`);
    const inv2 = await owner.post(`/org/drives/${id}/invites`, { emails: 'cand45@x.in, cand1@x.in, not-an-email' });
    assert.equal(inv2.body.invites.length, 2);
    assert.deepEqual(inv2.body.invalid, ['not-an-email']);
    const token = (email: string) => new URL(inv2.body.invites.find((i: any) => i.email === email).url).searchParams.get('invite');
    assert.equal((await new Client(base).get(`/public/drives/${c.body.slug}`)).status, 404);
    assert.equal((await new Client(base).get(`/public/drives/${c.body.slug}?invite=${token('cand1@x.in')}`)).status, 200);
    assert.equal((await new Client(base).get('/public/drives')).body.drives.length, 1, 'not in the public list');
    assert.equal((await cands[2].c.post(`/candidate/drives/${c.body.slug}/register`, { consent: true })).status, 403, 'no invite');
    assert.equal((await cands[2].c.post(`/candidate/drives/${c.body.slug}/register`, { consent: true, invite: token('cand1@x.in') })).status, 403, "someone else's invite");
    assert.equal((await cands[1].c.post(`/candidate/drives/${c.body.slug}/register`, { consent: true, invite: token('cand1@x.in') })).status, 200);
    const r45 = await cands[45].c.post(`/candidate/drives/${c.body.slug}/register`, { consent: true, invite: token('cand45@x.in') });
    assert.equal(r45.status, 409, 'an invite does not skip eligibility');
    assert.equal((await owner.post(`/org/drives/${id}/cancel`, { reason: 'Merged into the main drive' })).body.status, 'cancelled');
  });

  await t.test('above 500 candidates: the Ops Manager approves, not the organisation', async () => {
    const c = await owner.post('/org/drives', { ...driveBody, title: 'Mass hiring 2027', capacity: 5000 });
    const r1 = (await owner.post(`/org/drives/${c.body.driveId}/rounds`, { kind: 'assessment', assessmentId })).body.roundId;
    await owner.post(`/org/drives/${c.body.driveId}/rounds/${r1}/slots`, { startsAt: new Date(clock.getTime() + 72 * HOUR).toISOString(), capacity: 2000 });
    assert.equal((await owner.post(`/org/drives/${c.body.driveId}/launch`)).body.status, 'pending_approval');
    assert.equal((await owner.patch(`/org/drives/${c.body.driveId}`, { location: 'x' })).status, 409, 'locked while waiting');
    assert.equal((await new Client(base).get(`/public/drives/${c.body.slug}`)).status, 404);
    await assert.rejects(drives.opsDecideDrive(db, ctx('s-c', ['proctor']), c.body.driveId, true, {}), /does not include ex.drive.approve/);
    await assert.rejects(drives.opsDecideDrive(db, ctx('s-c', ['ops_manager']), c.body.driveId, false, {}), /must change/);
    const ok = await drives.opsDecideDrive(db, ctx('s-c', ['ops_manager']), c.body.driveId, true, {});
    assert.equal(ok.status, 'open');
    assert.equal((await new Client(base).get(`/public/drives/${c.body.slug}`)).status, 200);
  });

  await t.test('audit chain intact', async () => {
    assert.equal((await verifyAuditChain(db)).ok, true);
    const acts = (await db.query<{ action: string }>('SELECT DISTINCT action FROM ex_audit')).rows.map((r) => r.action);
    for (const a of ['drive.created', 'drive.round_added', 'drive.slot_added', 'drive.opened', 'drive.registered', 'drive.slot_booked', 'drive.slot_changed', 'drive.withdrawn', 'drive.invites_created', 'drive.cancelled', 'drive.submitted_for_approval', 'drive.approved']) assert.ok(acts.includes(a), a);
  });
});

/**
 * Placement Cloud security probe (TPO_PLACEMENT_CLOUD_PLAN.md §8, P6a).
 *
 * Attacks the real HTTP routes (express + the real router + real SQL on
 * PGlite) the way a curious or hostile user would: no token, a forged token,
 * another college's ids, a branch or mentee outside the caller's scope, a
 * student poking at another college's drive, SQL in query strings, a
 * college_id smuggled into a body, and a TPO Head without 2FA.
 *
 * Every probe must be refused or must return only the caller's own data.
 * Row-level security is tested separately (placement-cloud.test.ts); this
 * probe checks the application wall on its own.
 *
 *   npx ts-node --transpile-only scripts/placement-probe.test.ts
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

const dbFile = path.join(os.tmpdir(), `pc-probe-${process.pid}.json`);
process.env.DB_FILE = dbFile;
process.env.JWT_SECRET = 'placement-probe-secret';
process.env.PLACEMENT_SKILL_SYNC_MIN = '0';
process.env.PLACEMENT_PII_KEY = Buffer.alloc(32, 9).toString('base64');
delete process.env.PLACEMENT_2FA;

const USERS = ['head-a', 'officer-a', 'hod-a', 'mentor-a', 'mgmt-a', 'head-b', 'stu-a', 'stu-b', 'nobody'];
fs.writeFileSync(dbFile, JSON.stringify({ users: USERS.map((id) => ({ id, email: `${id}@probe.test`, name: id, role: 'user', created_at: '2026-01-01T00:00:00Z' })) }));

/* eslint-disable import/first */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { PGlite } from '@electric-sql/pglite';

const pg = new PGlite();
const wrap = (r: any) => ({ rows: r.rows, rowCount: r.affectedRows ?? r.rows.length });
const run = async (t: string, p?: any[]) => wrap(await pg.query(t, p));
// eslint-disable-next-line @typescript-eslint/no-var-requires
const client = require('../src/db/client');
client.getPool = () => ({ query: run, connect: async () => ({ query: run, release: () => undefined }) });

import * as base from '../src/db/placementMigrate';
import * as cloud from '../src/db/placementCloudMigrate';
import { placementCloudRouter } from '../src/routes/placementCloud.routes';
import { createDrive, updateCandidates } from '../src/placement/drives';
import { createNotice, requestExport } from '../src/placement/driveExtras';
import { submitDebrief } from '../src/placement/vault';
import { invalidateCompanyFacts } from '../src/placement/companies';
import { expandPlacementGrant, type PlacementRole } from '../src/placement/permissions';

const authOf = (role: PlacementRole, user: string, college: string): any => ({
  userId: user, grants: [], collegeId: college, grant: { role, scopes: {} }, permissions: expandPlacementGrant({ role }), colleges: [],
});

let baseUrl = '';
const token = (sub: string, secret = process.env.JWT_SECRET!) => jwt.sign({ sub, role: 'user' }, secret, { expiresIn: '1h' });
async function call(who: string | null, method: string, url: string, body?: any, headers: Record<string, string> = {}) {
  const h: Record<string, string> = { 'content-type': 'application/json', ...headers };
  if (who) h.authorization = `Bearer ${who.startsWith('Bearer:') ? who.slice(7) : token(who)}`;
  const r = await fetch(baseUrl + url, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  let json: any = null;
  try { json = await r.json(); } catch { /* not json */ }
  return { status: r.status, json };
}
const refused = (s: number) => s === 401 || s === 403 || s === 404 || s === 400 || s === 409;

const ids: Record<string, string> = {};

test('setup: two colleges, every role, drives, notices, exports', async () => {
  for (const fn of [base.ensurePlacementCollegeTable, base.ensurePlacementAccessTable, base.ensurePlacementStudentLinkTable, base.ensurePlacementSeasonTable, base.ensurePlacementStudentTable, base.ensurePlacementStudentSeasonTable, base.ensurePlacementCompanyTable, base.ensurePlacementDriveTable, base.ensurePlacementOfferTable, base.ensurePlacementVendorTable, base.ensurePlacementProgrammeTables, base.ensurePlacementAuditTable]) await fn();
  await cloud.ensurePlacementAcademicTermTable();
  await cloud.ensurePlacementStudentExtraTable();
  await cloud.ensurePlacementViewLogTable();
  await cloud.ensurePlacementStaff2faTable();
  await cloud.ensurePlacementSkillTables();
  await cloud.ensurePlacementCompanyDnaTables();
  await cloud.seedCompanyDna();
  await cloud.ensurePlacementDriveRoomTables();
  await cloud.ensurePlacementDriveExtraTables();
  await cloud.ensurePlacementVaultTables();
  await cloud.ensurePlacementProofTables();
  await cloud.ensurePlacementRecruiterTables();
  await cloud.ensurePlacementDataRightsTables();
  await cloud.ensurePlacementCloudRls();
  await run(`SELECT set_config('app.college_id','*',false)`);

  for (const c of ['col-a', 'col-b']) {
    await run(`INSERT INTO placement_college (college_id, slug, name) VALUES ($1,$1,$1)`, [c]);
    await run(`INSERT INTO placement_season (college_id, season_id, status, start_date) VALUES ($1,'2026-27','open','2026-07-01')`, [c]);
  }
  const grant = (u: string, c: string, role: string, scopes: any = {}) =>
    run(`INSERT INTO placement_access (user_id, college_id, email, placement_role, scopes) VALUES ($1,$2,$3,$4,$5)`, [u, c, `${u}@probe.test`, role, JSON.stringify(scopes)]);
  await grant('head-a', 'col-a', 'tpo_head');
  await grant('officer-a', 'col-a', 'tpo_officer');
  await grant('hod-a', 'col-a', 'hod', { branches: ['CSE'] });
  await grant('mentor-a', 'col-a', 'faculty_mentor');
  await grant('mgmt-a', 'col-a', 'management');
  await grant('head-b', 'col-b', 'tpo_head');

  const students: [string, string, string, string][] = [
    ['col-a', 'A1', 'Asha', 'CSE'], ['col-a', 'A2', 'Bala', 'ECE'], ['col-a', 'A3', 'Chitra', 'CSE'],
    ['col-b', 'B1', 'Zoya', 'CSE'], ['col-b', 'B2', 'Yash', 'CSE'],
  ];
  for (const [c, roll, name, br] of students) {
    await run(`INSERT INTO placement_student (college_id, roll_no, name, branch, email) VALUES ($1,$2,$3,$4,$5)`, [c, roll, name, br, `${roll.toLowerCase()}@college.in`]);
    await run(`INSERT INTO placement_student_season (college_id, roll_no, season_id, cpi, backlogs, class10_pct, class12_pct) VALUES ($1,$2,'2026-27',7.5,0,80,75)`, [c, roll]);
    for (const s of ['quant', 'logical', 'verbal', 'dsa_problem']) await run(`INSERT INTO placement_skill_level (college_id, roll_no, skill_id, level, score, confidence, evidence, proctored) VALUES ($1,$2,$3,3,70,'medium',1,1)`, [c, roll, s]);
  }
  await run(`INSERT INTO placement_student_extra (college_id, roll_no, mentor_user_id) VALUES ('col-a','A3','mentor-a')`);
  await run(`INSERT INTO placement_student_link (college_id, roll_no, user_id) VALUES ('col-a','A1','stu-a'), ('col-b','B1','stu-b')`);
  invalidateCompanyFacts();

  const far = '2099-01-01';
  const headA = authOf('tpo_head', 'head-a', 'col-a');
  const headB = authOf('tpo_head', 'head-b', 'col-b');
  const dA = await createDrive(headA, { dna_id: 'infosys-systems-engineer', drive_date: far, register_by: far });
  const dB = await createDrive(headB, { dna_id: 'infosys-systems-engineer', drive_date: far, register_by: far });
  ids.driveA = dA.id; ids.driveB = dB.id;
  await updateCandidates(headB, dB.id, { action: 'register', rolls: 'B1 B2' });
  await updateCandidates(headA, dA.id, { action: 'register', rolls: 'A1' });
  ids.noticeB = (await createNotice(headB, dB.id, { audience: 'registered', title: 'B only', body: 'Room 5' })).id;
  ids.exportB = (await requestExport(headB, dB.id, { audience: 'registered', columns: ['roll_no', 'name'], purpose: 'Infosys HR list' })).id;
  ids.exportA = (await requestExport(headA, dA.id, { audience: 'registered', columns: ['roll_no', 'name'], purpose: 'Infosys HR list' })).id;
  ids.debriefB = (await submitDebrief('stu-b', { drive_id: dB.id, rounds: [{ name: 'Test', questions: ['Secret B question'] }] })).id;
  assert.ok(ids.driveA && ids.driveB && ids.noticeB && ids.exportB && ids.exportA && ids.debriefB);

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/placement', placementCloudRouter);
  await new Promise<void>((resolve) => {
    const srv = app.listen(0, () => { baseUrl = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`; resolve(); });
    after.push(() => srv.close());
  });
});
const after: (() => void)[] = [];

test('sessions: no token, forged token, unknown user, non-staff user', async () => {
  assert.equal((await call(null, 'GET', '/api/placement/students')).status, 401);
  assert.equal((await call('Bearer:' + token('head-a', 'wrong-secret'), 'GET', '/api/placement/students')).status, 401);
  assert.equal((await call('Bearer:' + token('ghost'), 'GET', '/api/placement/students')).status, 401);
  assert.equal((await call('Bearer:' + jwt.sign({ sub: 'head-a' }, 'x', { algorithm: 'HS256' }), 'GET', '/api/placement/overview')).status, 401);
  assert.equal((await call('Bearer:' + 'eyJhbGciOiJub25lIn0.eyJzdWIiOiJoZWFkLWEifQ.', 'GET', '/api/placement/overview')).status, 401, 'alg none refused');
  assert.equal((await call('nobody', 'GET', '/api/placement/students')).status, 403);
  assert.equal((await call('stu-a', 'GET', '/api/placement/students/A1')).status, 403, 'a student is not staff');
});

test('2FA: a TPO Head without the step-up cookie is stopped', async () => {
  const r = await call('head-a', 'GET', '/api/placement/students');
  assert.equal(r.status, 403);
  assert.equal(r.json?.code, 'placement_2fa_required');
  const forged = await call('head-a', 'GET', '/api/placement/students', undefined, { cookie: 'tieedu_p2fa=head-a.9999999999999.abc' });
  assert.equal(forged.json?.code, 'placement_2fa_required', 'a made-up step-up cookie is refused');
  process.env.PLACEMENT_2FA = 'off'; // the remaining probes test the walls behind 2FA
});

test('tenant: college A cannot read or change college B', async () => {
  const swap = await call('head-a', 'GET', '/api/placement/students', undefined, { 'x-college-id': 'col-b' });
  assert.ok(refused(swap.status), 'x-college-id for another college');
  const swapQ = await call('head-a', 'GET', '/api/placement/students?college=col-b');
  assert.ok(refused(swapQ.status), '?college= for another college');

  const list = await call('head-a', 'GET', '/api/placement/students');
  assert.equal(list.status, 200);
  const rolls = JSON.stringify(list.json);
  assert.ok(rolls.includes('A1') && !rolls.includes('B1') && !rolls.includes('Zoya'));

  for (const [m, u, b] of [
    ['GET', '/api/placement/students/B1'],
    ['POST', '/api/placement/students/B1/reveal', { field: 'email' }],
    ['GET', `/api/placement/drive-room/${ids.driveB}`],
    ['POST', `/api/placement/drive-room/${ids.driveB}/candidates`, { action: 'register', rolls: 'B2' }],
    ['POST', `/api/placement/drive-room/${ids.driveB}/rounds`, { round: 1, cleared: 'B1' }],
    ['POST', `/api/placement/drive-room/${ids.driveB}/offers`, { offers: 'B1 9' }],
    ['POST', `/api/placement/drive-room/${ids.driveB}/status`, { status: 'cancelled' }],
    ['GET', `/api/placement/drive-room/${ids.driveB}/notices`],
    ['POST', `/api/placement/drive-room/${ids.driveB}/notices`, { audience: 'registered', title: 'x', body: 'y' }],
    ['POST', `/api/placement/exports/${ids.exportB}/decision`, { approve: true }],
    ['POST', `/api/placement/exports/${ids.exportB}/download`],
    ['POST', `/api/placement/vault/${ids.debriefB}/moderate`, { action: 'approve' }],
  ] as [string, string, any][]) {
    const r = await call('head-a', m, u, b);
    assert.ok(refused(r.status), `${m} ${u} answered ${r.status}`);
  }
  const pending = await call('head-a', 'GET', '/api/placement/exports/pending');
  assert.ok(!JSON.stringify(pending.json).includes(ids.exportB));
  const vault = await call('head-a', 'GET', '/api/placement/vault');
  assert.ok(!JSON.stringify(vault.json).includes('Secret B question'), 'B pending debrief not visible to A');
  const drives = await call('head-a', 'GET', '/api/placement/drive-room');
  assert.ok(!JSON.stringify(drives.json).includes(ids.driveB));

  const after = await run(`SELECT status FROM pc_drive WHERE id = $1`, [ids.driveB]);
  assert.notEqual(after.rows[0].status, 'cancelled', 'B drive untouched');
});

test('tenant: a college_id in the body is ignored', async () => {
  const r = await call('head-a', 'POST', '/api/placement/drive-room', { dna_id: 'tcs-nqt', drive_date: '2099-02-01', college_id: 'col-b' });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const row = await run(`SELECT college_id FROM pc_drive WHERE id = $1`, [r.json.id]);
  assert.equal(row.rows[0].college_id, 'col-a');
});

test('scope: HoD sees only their branch, mentor only mentees, management no names', async () => {
  const hod = await call('hod-a', 'GET', '/api/placement/students');
  assert.equal(hod.status, 200);
  const h = JSON.stringify(hod.json);
  assert.ok(h.includes('A1') && !h.includes('"A2"'), 'ECE student hidden from the CSE HoD');
  assert.equal((await call('hod-a', 'GET', '/api/placement/students/A2')).status, 404);

  const men = await call('mentor-a', 'GET', '/api/placement/students');
  const m = JSON.stringify(men.json);
  assert.ok(m.includes('A3') && !m.includes('"A1"'));
  assert.equal((await call('mentor-a', 'GET', '/api/placement/students/A1')).status, 404);

  assert.equal((await call('mgmt-a', 'GET', '/api/placement/students')).status, 403);
  assert.equal((await call('mgmt-a', 'GET', '/api/placement/students/A1')).status, 403);
  assert.equal((await call('mgmt-a', 'POST', '/api/placement/students/A1/reveal', { field: 'email' })).status, 403);
  assert.equal((await call('mgmt-a', 'GET', '/api/placement/analytics/register')).status, 403);
  const ov = await call('mgmt-a', 'GET', '/api/placement/overview');
  assert.equal(ov.status, 200);
  assert.ok(!JSON.stringify(ov.json).includes('Asha'), 'management overview has no names');
});

test('exports: only the person who asked may download', async () => {
  await call('head-a', 'POST', `/api/placement/exports/${ids.exportA}/decision`, { approve: true });
  const other = await call('officer-a', 'POST', `/api/placement/exports/${ids.exportA}/download`);
  assert.ok(refused(other.status), `officer download answered ${other.status}`);
  const hod = await call('hod-a', 'POST', `/api/placement/exports/${ids.exportA}/download`);
  assert.ok(refused(hod.status));
  assert.equal((await call('officer-a', 'POST', `/api/placement/exports/${ids.exportA}/decision`, { approve: true })).status, 403, 'an officer cannot approve');
});

test('network vault: only the TiEEdu platform admin approves', async () => {
  const r = await call('head-a', 'POST', `/api/placement/vault-network/${ids.debriefB}`, { approve: true });
  assert.ok(refused(r.status), `answered ${r.status}`);
  const q = await call('head-a', 'GET', '/api/placement/vault-network');
  assert.ok(!JSON.stringify(q.json).includes('Secret B question'));
});

test('students: cannot act on another college or another student', async () => {
  assert.ok(refused((await call('stu-a', 'POST', `/api/placement/student/drives/${ids.driveB}/respond`, { interested: true })).status));
  assert.ok(refused((await call('stu-a', 'POST', `/api/placement/student/notices/${ids.noticeB}/read`, { ack: true })).status));
  assert.ok(refused((await call('stu-a', 'POST', '/api/placement/student/debriefs', { drive_id: ids.driveB, rounds: [{ name: 'x', questions: ['q'] }] })).status));
  const mine = await call('stu-a', 'GET', '/api/placement/student/drives');
  assert.equal(mine.status, 200);
  const s = JSON.stringify(mine.json);
  assert.ok(!s.includes(ids.driveB) && !s.includes('B only'));
  const deb = await call('stu-a', 'GET', '/api/placement/student/debriefs');
  assert.ok(!JSON.stringify(deb.json).includes('Secret B question'));
  const reads = await run(`SELECT COUNT(*)::int AS n FROM pc_notice_read WHERE notice_id = $1`, [ids.noticeB]);
  assert.equal(reads.rows[0].n, 0);
});

test('input: SQL and junk in query strings do no harm', async () => {
  for (const q of [
    "sort=name;DROP TABLE placement_student--",
    "dir=desc;DELETE FROM placement_student",
    "q=' OR '1'='1",
    "branch=CSE'--&cgpa_min=abc",
    "skill=java' OR 1=1--&min_level=9",
    "page=-5&page_size=100000",
  ]) {
    const r = await call('head-a', 'GET', `/api/placement/students?${q}`);
    assert.ok([200, 400].includes(r.status), `${q} answered ${r.status}`);
    if (r.status === 200) assert.ok(!JSON.stringify(r.json).includes('B1'), `${q} leaked college B`);
  }
  const n = await run(`SELECT COUNT(*)::int AS n FROM placement_student`);
  assert.equal(n.rows[0].n, 5, 'no rows lost');
  const big = await call('head-a', 'GET', '/api/placement/students?page_size=100000');
  if (big.status === 200 && Array.isArray(big.json?.rows)) assert.ok(big.json.rows.length <= 200, 'page size is capped');
  const weird = await call('head-a', 'GET', `/api/placement/drive-room/${encodeURIComponent("1' OR '1'='1")}`);
  assert.ok(refused(weird.status));
});

test('readiness mode: only TiEEdu sets companies and loads data', async () => {
  delete process.env.PLACEMENT_MODULES;
  const camp = await call('head-a', 'PUT', '/api/placement/companies/infosys-hackwithinfy/campus', { visits: true });
  assert.equal(camp.status, 403);
  assert.equal(camp.json?.code, 'tieedu_managed');
  const imp = await call('head-a', 'POST', '/api/placement/academics/preview', { text: 'roll_no,term_no,sgpa A1,1,7' });
  assert.equal(imp.json?.code, 'tieedu_managed');
  const prog = await call('head-a', 'GET', '/api/placement/companies/infosys-hackwithinfy/progress');
  assert.equal(prog.status, 200, 'the college still sees progress');
  process.env.PLACEMENT_MODULES = 'all';
  assert.notEqual((await call('head-a', 'PUT', '/api/placement/companies/infosys-hackwithinfy/campus', { visits: true })).json?.code, 'tieedu_managed', 'full mode lets the college edit');
  delete process.env.PLACEMENT_MODULES;
});

test('teardown', () => {
  for (const f of after) f();
  try { fs.unlinkSync(dbFile); } catch { /* gone */ }
});

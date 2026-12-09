/**
 * Placement Cloud data rights: a student's own data export, correction
 * requests, and Head-run anonymisation of batches past the retention period.
 * Real SQL (PGlite, real migrations).
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

const dbFile = path.join(os.tmpdir(), `pc-rights-${process.pid}.json`);
process.env.DB_FILE = dbFile;
fs.writeFileSync(dbFile, JSON.stringify({ users: ['old1', 'new1'].map((id) => ({ id, email: `${id}@x.test`, name: id, role: 'user' })) }));
process.env.PLACEMENT_PII_KEY = Buffer.alloc(32, 6).toString('base64');

/* eslint-disable import/first */
import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const pg = new PGlite();
const wrap = (r: any) => ({ rows: r.rows, rowCount: r.affectedRows ?? r.rows.length });
const run = async (t: string, p?: any[]) => wrap(await pg.query(t, p));
// eslint-disable-next-line @typescript-eslint/no-var-requires
const client = require('../src/db/client');
client.getPool = () => ({ query: run, connect: async () => ({ query: run, release: () => undefined }) });

import * as base from '../src/db/placementMigrate';
import * as cloud from '../src/db/placementCloudMigrate';
import { myPlacementData, requestCorrection, listCorrections, decideCorrection, retentionView, setRetention, anonymiseBatch } from '../src/placement/dataRights';
import { accreditationReport } from '../src/placement/analytics';
import { encryptPii } from '../src/placement/pii';
import { expandPlacementGrant, type PlacementRole } from '../src/placement/permissions';

const auth = (role: PlacementRole, scopes: any = {}, user = `u-${role}`): any => ({ userId: user, grants: [], collegeId: 'col-r', grant: { role, scopes }, permissions: expandPlacementGrant({ role }), colleges: [] });
const head = auth('tpo_head');

test('live: own data, corrections, retention', async () => {
  for (const fn of [base.ensurePlacementCollegeTable, base.ensurePlacementAccessTable, base.ensurePlacementStudentLinkTable, base.ensurePlacementSeasonTable, base.ensurePlacementStudentTable, base.ensurePlacementStudentSeasonTable, base.ensurePlacementCompanyTable, base.ensurePlacementDriveTable, base.ensurePlacementOfferTable, base.ensurePlacementVendorTable, base.ensurePlacementProgrammeTables, base.ensurePlacementAuditTable]) await fn();
  await cloud.ensurePlacementAcademicTermTable();
  await cloud.ensurePlacementStudentExtraTable();
  await cloud.ensurePlacementViewLogTable();
  await cloud.ensurePlacementSkillTables();
  await cloud.ensurePlacementCompanyDnaTables();
  await cloud.ensurePlacementDriveRoomTables();
  await cloud.ensurePlacementDriveExtraTables();
  await cloud.ensurePlacementVaultTables();
  await cloud.ensurePlacementProofTables();
  await cloud.ensurePlacementRecruiterTables();
  await cloud.ensurePlacementDataRightsTables();
  await cloud.ensurePlacementCloudRls();
  await run(`SELECT set_config('app.college_id','*',false)`);
  await run(`INSERT INTO placement_college (college_id, slug, name) VALUES ('col-r','col-r','Rights College')`);
  const co = (await run(`INSERT INTO placement_company (college_id, canonical_name) VALUES ('col-r','TCS') RETURNING company_id`)).rows[0].company_id;
  const add = async (roll: string, season: string, branch: string, offer: boolean) => {
    await run(`INSERT INTO placement_student (college_id, roll_no, name, branch, email, mobile) VALUES ('col-r',$1,$2,$3,$4,$5)`, [roll, `Name ${roll}`, branch, `${roll.toLowerCase()}@c.in`, encryptPii('9876500000')]);
    await run(`INSERT INTO placement_student_season (college_id, roll_no, season_id, cpi, backlogs) VALUES ('col-r',$1,$2,7.2,0)`, [roll, season]);
    await run(`INSERT INTO placement_academic_term (college_id, roll_no, term_no, sgpa, cgpa) VALUES ('col-r',$1,1,7.2,7.2)`, [roll]);
    await run(`INSERT INTO placement_skill_level (college_id, roll_no, skill_id, level, score, confidence, evidence, proctored) VALUES ('col-r',$1,'quant',3,70,'medium',1,1)`, [roll]);
    if (offer) await run(`INSERT INTO placement_offer (college_id, roll_no, season_id, company_id, ctc_lpa, verified_at) VALUES ('col-r',$1,$2,$3,3.6,NOW())`, [roll, season, co]);
  };
  await add('O1', '2019-20', 'CSE', true);
  await add('O2', '2019-20', 'ECE', true);
  await add('O3', '2019-20', 'CSE', false);
  await add('N1', '2026-27', 'CSE', false);
  await add('N2', '2026-27', 'ECE', true);
  await run(`INSERT INTO placement_student_link (college_id, roll_no, user_id) VALUES ('col-r','O1','old1'), ('col-r','N1','new1')`);
  await run(`INSERT INTO placement_view_log (college_id, user_id, roll_no, kind) VALUES ('col-r','u-x','N1','profile'), ('col-r','u-x','O1','profile')`);
  await run(`INSERT INTO placement_student_extra (college_id, roll_no, mentor_user_id) VALUES ('col-r','N2','u-mentor')`);

  // Own data.
  const mine: any = await myPlacementData('new1');
  assert.equal(mine.roll_no, 'N1');
  assert.equal(mine.data.placement_student[0].mobile, '9876500000', 'own phone decrypted for the student');
  assert.ok(!('college_id' in mine.data.placement_student[0]));
  assert.ok(mine.data.placement_academic_term && mine.data.placement_skill_level);
  assert.ok(!JSON.stringify(mine).includes('O1') && !JSON.stringify(mine).includes('N2'), 'nobody else in it');
  assert.equal(mine.viewed_by_staff[0].n, 1);
  await assert.rejects(myPlacementData('stranger'), /not linked/);

  // Corrections.
  await assert.rejects(requestCorrection('new1', { field: 'salary', requested: 'x' }), /Pick what is wrong/);
  const c1 = await requestCorrection('new1', { field: 'cgpa', requested: '7.6', note: 'Sem 4 revaluation' });
  for (let i = 0; i < 4; i++) await requestCorrection('new1', { field: 'other', requested: `fix ${i}` });
  await assert.rejects(requestCorrection('new1', { field: 'other', requested: 'one more' }), /5 requests/);
  const q: any = await listCorrections(head);
  assert.equal(q.requests.length, 5);
  assert.equal(q.requests[0].name, 'Name N1');
  assert.equal((await listCorrections(auth('hod', { branches: ['ECE'] }))).requests.length, 0, 'HoD sees own branch only');
  assert.equal((await listCorrections(auth('faculty_mentor', {}, 'u-mentor'))).requests.length, 0, 'mentor sees mentees only');
  await assert.rejects(listCorrections(auth('management')), /cannot see/);
  await assert.rejects(decideCorrection(head, c1.id, { status: 'rejected' }), /why/);
  assert.deepEqual(await decideCorrection(head, c1.id, { status: 'done', reply: 'Updated from the revaluation result' }), { status: 'done' });
  await assert.rejects(decideCorrection(head, c1.id, { status: 'done' }), /already answered/);
  assert.equal((await myPlacementData('new1')).corrections.find((x: any) => x.id === c1.id).status, 'done');

  // Retention.
  const before: any = await accreditationReport(head, '2019-20');
  await assert.rejects(anonymiseBatch(head, { season: '2019-20', confirm: '2019-20' }, new Date('2026-12-09')), /retention period first/);
  await assert.rejects(setRetention(head, { years: 0 }), /1 to 30/);
  await setRetention(head, { years: 3 });
  const rv: any = await retentionView(head, new Date('2026-12-09'));
  const old = rv.seasons.find((s: any) => s.season === '2019-20');
  assert.equal(old.students, 3);
  assert.equal(old.keep_until, 2023);
  assert.equal(old.due, true);
  assert.equal(rv.seasons.find((s: any) => s.season === '2026-27').due, false);
  await assert.rejects(anonymiseBatch(head, { season: '2019-20', confirm: '2019-2' }, new Date('2026-12-09')), /Type the season again/);
  await assert.rejects(anonymiseBatch(head, { season: '2026-27', confirm: '2026-27' }, new Date('2026-12-09')), /kept until 2030/);
  const an = await anonymiseBatch(head, { season: '2019-20', confirm: '2019-20' }, new Date('2026-12-09'));
  assert.equal(an.students, 3);

  for (const t of ['placement_student', 'placement_student_season', 'placement_academic_term', 'placement_skill_level', 'placement_offer', 'placement_student_link', 'placement_view_log']) {
    const r = await run(`SELECT COUNT(*)::int AS n FROM ${t} WHERE roll_no IN ('O1','O2','O3')`);
    assert.equal(r.rows[0].n, 0, `${t} still has old roll numbers`);
  }
  const names = await run(`SELECT DISTINCT name, email, mobile FROM placement_student WHERE roll_no LIKE 'ANON-%'`);
  assert.deepEqual(names.rows, [{ name: 'Former student', email: null, mobile: null }]);
  const links = await run(`SELECT COUNT(*)::int AS n FROM placement_student_link WHERE roll_no LIKE 'ANON-%'`);
  assert.equal(links.rows[0].n, 0, 'account links removed');
  const after: any = await accreditationReport(head, '2019-20');
  assert.equal(after.summary.placed, before.summary.placed, 'accreditation counts unchanged');
  assert.equal(after.summary.students, before.summary.students);
  await assert.rejects(myPlacementData('old1'), /not linked/);
  assert.equal((await myPlacementData('new1')).roll_no, 'N1', 'current batch untouched');
  const rv2: any = await retentionView(head, new Date('2026-12-09'));
  assert.equal(rv2.seasons.find((s: any) => s.season === '2019-20').anonymised, 3);
  assert.equal((await anonymiseBatch(head, { season: '2019-20', confirm: '2019-20' }, new Date('2026-12-09'))).students, 0, 'nothing left to anonymise');

  fs.unlinkSync(dbFile);
});

/**
 * Placement Cloud P4b: the student's side of a drive, notices with read
 * receipts, and Head-approved exports. Real SQL (PGlite, real migrations).
 */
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
import { createDrive, updateCandidates } from '../src/placement/drives';
import { csvCell, createNotice, listNotices, requestExport, decideExport, downloadExport, pendingExports, studentDrives, studentRespond, studentNotice, EXPORT_TTL_MS } from '../src/placement/driveExtras';
import { invalidateCompanyFacts } from '../src/placement/companies';
import { encryptPii } from '../src/placement/pii';
import { expandPlacementGrant, type PlacementRole } from '../src/placement/permissions';

const auth = (role: PlacementRole, user = `u-${role}`, perms?: string[]): any => ({
  userId: user, grants: [], collegeId: 'col-a', grant: { role, scopes: {} }, permissions: perms ? new Set(perms) : expandPlacementGrant({ role }), colleges: [],
});
const head = auth('tpo_head');
const officer = auth('tpo_officer');

test('csv cells are quoted and formula injection is neutralised', () => {
  assert.equal(csvCell('Asha'), '"Asha"');
  assert.equal(csvCell('a "b"'), '"a ""b"""');
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell('+91 98'), `"'+91 98"`);
  assert.equal(csvCell(null), '""');
});

test('live: student apply, notices with receipts, approved exports', async () => {
  for (const fn of [base.ensurePlacementCollegeTable, base.ensurePlacementAccessTable, base.ensurePlacementStudentLinkTable, base.ensurePlacementSeasonTable, base.ensurePlacementStudentTable, base.ensurePlacementStudentSeasonTable, base.ensurePlacementCompanyTable, base.ensurePlacementDriveTable, base.ensurePlacementOfferTable, base.ensurePlacementVendorTable, base.ensurePlacementProgrammeTables, base.ensurePlacementAuditTable]) await fn();
  await cloud.ensurePlacementAcademicTermTable();
  await cloud.ensurePlacementStudentExtraTable();
  await cloud.ensurePlacementViewLogTable();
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
  await run(`SELECT set_config('app.college_id','col-a',false)`);
  process.env.PLACEMENT_PII_KEY = Buffer.alloc(32, 5).toString('base64');

  const lv = { quant: 3, logical: 3, verbal: 2, dsa_problem: 2 };
  for (const [roll, name, cg] of [['S1', 'Asha', 7.5], ['S2', '=HYPERLINK("evil")', 7.0], ['S3', 'Chitra', 6.8]] as const) {
    await run(`INSERT INTO placement_student (college_id, roll_no, name, branch, mobile, email) VALUES ('col-a',$1,$2,'CSE',$3,$4)`, [roll, name, encryptPii('98765' + roll.slice(1).padStart(5, '0')), `${roll.toLowerCase()}@college.in`]);
    await run(`INSERT INTO placement_student_season (college_id, roll_no, season_id, cpi, backlogs, class10_pct, class12_pct) VALUES ('col-a',$1,'2026-27',$2,0,80,75)`, [roll, cg]);
    for (const [k, v] of Object.entries(lv)) await run(`INSERT INTO placement_skill_level (college_id, roll_no, skill_id, level, score, confidence, evidence, proctored) VALUES ('col-a',$1,$2,$3,70,'medium',1,1)`, [roll, k, v]);
  }
  const co = await run(`INSERT INTO placement_company (college_id, canonical_name) VALUES ('col-a','Wipro') RETURNING company_id`);
  await run(`INSERT INTO placement_offer (college_id, roll_no, season_id, company_id, ctc_lpa) VALUES ('col-a','S3','2026-27',$1,3.5)`, [co.rows[0].company_id]);
  await run(`INSERT INTO placement_student_link (college_id, roll_no, user_id) VALUES ('col-a','S1','stu1'),('col-a','S2','stu2'),('col-a','S3','stu3')`);
  await run(`INSERT INTO placement_access (user_id, college_id, email, name, placement_role, status) VALUES ('u-tpo_head','col-a','head@c.in','Head Person','tpo_head','active'),('u-tpo_officer','col-a','off@c.in','Officer Person','tpo_officer','active')`);
  invalidateCompanyFacts();

  const far = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);
  const d = await createDrive(head, { dna_id: 'infosys-systems-engineer', drive_date: far, register_by: far });

  // Student side
  const mine = await studentDrives('stu1');
  assert.equal(mine.linked, true);
  assert.equal(mine.drives.length, 1);
  const dr = mine.drives[0];
  assert.equal(dr.can_respond, true);
  assert.equal(dr.band, 'almost');
  assert.ok(dr.sprint.some((t: any) => t.skill === 'verbal' && t.href === '/skill-test/verbal-ability'), 'the sprint points at the right test');
  assert.deepEqual(await studentDrives('nobody'), { linked: false, drives: [] });
  assert.deepEqual(await studentRespond('stu1', d.id, true), { registration: 'registered' });
  await assert.rejects(studentRespond('stu3', d.id, true), /Already placed/, 'policy hold shows the reason to the student');
  await assert.rejects(studentRespond('stu1', 'other-drive', true), /not open to you/);
  await run(`UPDATE pc_drive SET register_by = '2020-01-01' WHERE id = $1`, [d.id]);
  await assert.rejects(studentRespond('stu2', d.id, true), /Registration closed on 2020-01-01/);
  await run(`UPDATE pc_drive SET register_by = $2 WHERE id = $1`, [d.id, far]);
  assert.equal((await studentRespond('stu2', d.id, false)).registration, 'declined');

  // Notices
  await assert.rejects(createNotice(officer, d.id, { audience: 'everyone', title: 'x', body: 'y' }), /Audience/);
  const n = await createNotice(officer, d.id, { audience: 'registered', title: 'Bring your ID', body: 'Report at 9:00 in Lab 3.' });
  assert.equal(n.recipients, 1);
  assert.equal((await studentDrives('stu1')).drives[0].notices.length, 1);
  assert.equal((await studentDrives('stu2')).drives[0].notices.length, 0, 'not registered → not in the audience');
  let ln = await listNotices(officer, d.id);
  assert.deepEqual([ln.notices[0].read, ln.notices[0].acked, ln.notices[0].not_read!.map((x: any) => x.roll_no)], [0, 0, ['S1']]);
  await studentNotice('stu1', n.id, false);
  ln = await listNotices(officer, d.id);
  assert.deepEqual([ln.notices[0].read, ln.notices[0].acked, ln.notices[0].not_acked!.length], [1, 0, 1]);
  await studentNotice('stu1', n.id, true);
  await studentNotice('stu1', n.id, false);
  assert.equal((await listNotices(officer, d.id)).notices[0].acked, 1, 'a later plain read never clears the acknowledgement');
  await assert.rejects(studentNotice('stu2', n.id, true), /Notice not found|not found/i, 'not your drive notice? still guarded by candidacy');

  // Exports
  await updateCandidates(head, d.id, { action: 'register', rolls: 'S2' });
  await assert.rejects(requestExport(officer, d.id, { audience: 'registered', columns: ['name'], purpose: 'x' }), /Say what the file is for/);
  const noPii = auth('tpo_officer', 'u-x', ['placement.drives.write', 'placement.drives.read']);
  await assert.rejects(requestExport(noPii, d.id, { audience: 'registered', columns: ['name', 'mobile'], purpose: 'Infosys HR list' }), /contact details/);
  const ex = await requestExport(officer, d.id, { audience: 'registered', columns: ['roll_no', 'name', 'cgpa', 'mobile', 'band'], purpose: 'Infosys HR list' });
  assert.equal(ex.status, 'pending');
  await assert.rejects(downloadExport(officer, ex.id), /Waiting for the TPO Head/);
  assert.equal((await pendingExports(head)).exports.length, 1);
  assert.deepEqual(await pendingExports(officer), { exports: [] });
  await assert.rejects(decideExport(officer, ex.id, true), /Only the TPO Head/);
  await decideExport(head, ex.id, true);
  await assert.rejects(decideExport(head, ex.id, true), /Already approved/);
  await assert.rejects(downloadExport(head, ex.id), /Only the person who asked/);
  const file = await downloadExport(officer, ex.id);
  assert.equal(file.rows, 2);
  assert.match(file.csv, /^# TiEEdu Placement Cloud export · Infosys/);
  assert.match(file.csv, /Requested by Officer Person, approved by Head Person/);
  assert.match(file.csv, /Confidential: for "Infosys HR list" only/);
  assert.ok(file.csv.includes(`"'=HYPERLINK(""evil"")"`), 'formula in a name is neutralised');
  assert.ok(file.csv.includes('"9876500001"'), 'mobile decrypted for an approved contact export');
  await assert.rejects(downloadExport(officer, ex.id, Date.now() + EXPORT_TTL_MS + 1000), /expired/);
  const own = await requestExport(head, d.id, { audience: 'eligible', columns: ['roll_no', 'name'], purpose: 'Head own list' });
  assert.equal(own.status, 'approved', "a Head's own request is approved at once");
  const logged = await run(`SELECT COUNT(*)::int AS n FROM placement_view_log WHERE kind = 'export'`);
  assert.equal(logged.rows[0].n, 1);
  const tpl = await run(`SELECT columns FROM pc_export_template WHERE company = 'Infosys'`);
  assert.deepEqual(tpl.rows[0].columns, ['roll_no', 'name'], 'the latest column choice is remembered for the company');
});

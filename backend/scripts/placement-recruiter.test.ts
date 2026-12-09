/**
 * Placement Cloud P6c: recruiter self-service on consenting students only,
 * interview slots, feedback, and TiEEdu pool drives. Real SQL (PGlite).
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

const dbFile = path.join(os.tmpdir(), `pc-recruiter-${process.pid}.json`);
process.env.DB_FILE = dbFile;
const users = ['ur', 'up', 'other', 'sa1', 'sa2', 'sa3'].map((id) => ({ id, email: `${id}@x.test`, name: id, role: 'user' }));
const recruiters = [
  { id: 'rec-ok', user_id: 'ur', company: 'Infosys', website: 'https://infosys.example', work_email: 'hr@infosys.example', status: 'approved', applied_at: '2026-01-01' },
  { id: 'rec-pending', user_id: 'up', company: 'Pending Co', website: 'https://p.example', work_email: 'a@p.example', status: 'pending', applied_at: '2026-01-01' },
];
fs.writeFileSync(dbFile, JSON.stringify({ users, recruiters }));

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
import { createDrive, updateCandidates } from '../src/placement/drives';
import { driveRecruiters, setDriveRecruiter, studentConsent, studentBookSlot, recruiterDrives, recruiterDrive, recruiterRound, recruiterOffers, recruiterSlots, recruiterFeedback } from '../src/placement/recruiterPortal';
import { createPool, listPools, poolInvites, respondPool, setPoolRecruiter } from '../src/placement/pools';
import { studentDrivesWithAsked } from '../src/placement/vault';
import { invalidateCompanyFacts } from '../src/placement/companies';
import { invalidateDbCache } from '../src/data/db';
import { expandPlacementGrant, type PlacementRole } from '../src/placement/permissions';

const auth = (role: PlacementRole, college: string): any => ({ userId: `u-${role}-${college}`, grants: [], collegeId: college, grant: { role, scopes: {} }, permissions: expandPlacementGrant({ role }), colleges: [] });
const headA = auth('tpo_head', 'col-a');
const headB = auth('tpo_head', 'col-b');
const admin: any = { userId: 'u-admin', grants: [], collegeId: 'col-a', grant: { role: 'super_admin', scopes: {} }, permissions: new Set(['*']), colleges: [] };

test('live: recruiter portal and pool drives', async () => {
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
  await run(`SELECT set_config('app.college_id','*',false)`);
  process.env.PLACEMENT_PII_KEY = Buffer.alloc(32, 4).toString('base64');

  for (const c of ['col-a', 'col-b']) {
    await run(`INSERT INTO placement_college (college_id, slug, name) VALUES ($1,$1,$2)`, [c, c === 'col-a' ? 'College A' : 'College B']);
    await run(`INSERT INTO placement_season (college_id, season_id, status) VALUES ($1,'2026-27','open')`, [c]);
    for (const [roll, name] of [['S1', 'Asha'], ['S2', 'Bala'], ['S3', 'Chitra']]) {
      await run(`INSERT INTO placement_student (college_id, roll_no, name, branch, email, mobile) VALUES ($1,$2,$3,'CSE',$4,'enc:v1:secret')`, [c, roll, name, `${roll.toLowerCase()}@${c}.in`]);
      await run(`INSERT INTO placement_student_season (college_id, roll_no, season_id, cpi, backlogs, class10_pct, class12_pct) VALUES ($1,$2,'2026-27',7.5,0,80,75)`, [c, roll]);
      for (const s of ['quant', 'logical', 'verbal', 'dsa_problem']) await run(`INSERT INTO placement_skill_level (college_id, roll_no, skill_id, level, score, confidence, evidence, proctored) VALUES ($1,$2,$3,3,70,'medium',1,1)`, [c, roll, s]);
    }
  }
  await run(`INSERT INTO placement_student_link (college_id, roll_no, user_id) VALUES ('col-a','S1','sa1'), ('col-a','S2','sa2'), ('col-a','S3','sa3')`);
  invalidateCompanyFacts();

  const far = '2099-01-01';
  const d = await createDrive(headA, { dna_id: 'infosys-systems-engineer', drive_date: far, register_by: far });
  await updateCandidates(headA, d.id, { action: 'register', rolls: 'S1 S2' });

  await assert.rejects(setDriveRecruiter(headA, d.id, { recruiter_id: 'rec-pending' }), /verified by TiEEdu/);
  await setDriveRecruiter(headA, d.id, { recruiter_id: 'rec-ok' });
  const dr: any = await driveRecruiters(headA, d.id);
  assert.equal(dr.assigned.length, 1);
  assert.deepEqual(dr.options.map((o: any) => o.id), ['rec-ok'], 'only verified recruiters offered');
  assert.deepEqual(dr.consent, { yes: 0, no: 0, waiting: 2 });

  // No consent yet: the recruiter sees nobody.
  assert.equal((await recruiterDrive('ur', d.id)).candidates.length, 0);
  await assert.rejects(recruiterDrive('other', d.id), /verified by TiEEdu/);
  await assert.rejects(recruiterDrive('up', d.id), /verified by TiEEdu/);

  await studentConsent('sa1', d.id, true);
  await studentConsent('sa2', d.id, false);
  await assert.rejects(studentConsent('sa3', d.id, true), /Apply for the drive first/);
  const view: any = await recruiterDrive('ur', d.id);
  assert.equal(view.candidates.length, 1);
  const c1 = view.candidates[0];
  assert.equal(c1.name, 'Asha');
  assert.equal(c1.email, 's1@col-a.in');
  assert.ok(!('mobile' in c1) && !JSON.stringify(view).includes('enc:v1'), 'no phone numbers');
  assert.ok(c1.skills.length >= 4);
  const logged = await run(`SELECT COUNT(*)::int AS n FROM placement_view_log WHERE user_id = 'recruiter:ur'`);
  assert.equal(logged.rows[0].n, 1, 'recruiter list view is logged');
  const mine: any = await recruiterDrives('ur');
  assert.equal(mine.drives.length, 1);
  assert.equal(mine.drives[0].candidates, 1);
  assert.equal(mine.drives[0].college, 'College A');

  // Slots.
  const start = new Date(Date.now() + 2 * 86400000).toISOString();
  await assert.rejects(recruiterSlots('ur', d.id, { starts_at: '2020-01-01T10:00:00Z' }), /past/);
  const sl: any = await recruiterSlots('ur', d.id, { starts_at: start, count: 2, minutes: 20, capacity: 1, place: 'Room 4' });
  assert.equal(sl.slots.length, 2);
  assert.deepEqual(await studentBookSlot('sa1', d.id, sl.slots[0].id), { slot_id: sl.slots[0].id });
  await assert.rejects(studentBookSlot('sa2', d.id, sl.slots[1].id), /Allow the company/);
  const sd: any = await studentDrivesWithAsked('sa1');
  const card = sd.drives.find((x: any) => x.id === d.id);
  assert.deepEqual(card.recruiter.companies, ['Infosys']);
  assert.equal(card.recruiter.share_consent, 'yes');
  assert.equal(card.recruiter.my_slot, sl.slots[0].id);

  // Results only for consenting students.
  const rr = await recruiterRound('ur', d.id, { round: 1, cleared: 'S1 S2', reject_rest: true });
  assert.deepEqual(rr, { cleared: 1, rejected: 0 });
  const s2 = await run(`SELECT outcome, round_reached FROM pc_drive_candidate WHERE college_id = 'col-a' AND drive_id = $1 AND roll_no = 'S2'`, [d.id]);
  assert.equal(s2.rows[0].outcome, 'pending', 'non-consenting student untouched');
  await assert.rejects(recruiterOffers('ur', d.id, { rolls: 'S2', ctc_lpa: 3.6 }), /are on your list/);
  await recruiterOffers('ur', d.id, { rolls: 'S1 S2', ctc_lpa: 3.6 });
  const off = await run(`SELECT roll_no, proof, verified_by FROM placement_offer WHERE college_id = 'col-a'`);
  assert.equal(off.rows.length, 1);
  assert.equal(off.rows[0].roll_no, 'S1');
  assert.match(off.rows[0].proof, /verified recruiter/);

  await assert.rejects(recruiterFeedback('ur', d.id, { rating: 9 }), /1 to 5/);
  const fb = await recruiterFeedback('ur', d.id, { rating: 4, gaps: ['dbms', 'bogus', 'dbms'], note: 'Good aptitude, weak SQL' });
  assert.deepEqual(fb.gaps, ['dbms']);
  const dr2: any = await driveRecruiters(headA, d.id);
  assert.equal(dr2.feedback[0].rating, 4);
  assert.equal(dr2.feedback[0].gaps[0].name.length > 0, true);

  // Another college cannot reach this drive's recruiter settings.
  await assert.rejects(driveRecruiters(headB, d.id), /Drive not found/);

  // Removal and suspension cut access.
  await setDriveRecruiter(headA, d.id, { recruiter_id: 'rec-ok', remove: true });
  await assert.rejects(recruiterDrive('ur', d.id), /Drive not found/);
  await setDriveRecruiter(headA, d.id, { recruiter_id: 'rec-ok' });
  const raw = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
  raw.recruiters[0].status = 'suspended';
  fs.writeFileSync(dbFile, JSON.stringify(raw));
  invalidateDbCache();
  await assert.rejects(recruiterDrives('ur'), /verified by TiEEdu/);
  raw.recruiters[0].status = 'approved';
  fs.writeFileSync(dbFile, JSON.stringify(raw));
  invalidateDbCache();

  // Pool drives.
  await assert.rejects(createPool(headA, { title: 'Pool', dna_id: 'tcs-nqt', drive_date: far, college_ids: ['col-a', 'col-b'] }), /platform admins/);
  await assert.rejects(createPool(admin, { title: 'Pool drive', dna_id: 'tcs-nqt', drive_date: far, college_ids: ['col-a'] }), /two colleges/);
  const pool = await createPool(admin, { title: 'TCS NQT pool, Mathura', dna_id: 'tcs-nqt', drive_date: far, register_by: far, college_ids: ['col-a', 'col-b'] });
  const inv: any = await poolInvites(headA);
  assert.equal(inv.invites.length, 1);
  assert.equal(inv.invites[0].status, 'invited');
  const joined = await respondPool(headA, pool.id, { join: true });
  assert.equal(joined.status, 'joined');
  const pd = await run(`SELECT pool_id, notes FROM pc_drive WHERE id = $1`, [joined.drive_id]);
  assert.equal(pd.rows[0].pool_id, pool.id);
  await assert.rejects(respondPool(headA, pool.id, { join: true }), /already joined/);
  assert.equal((await respondPool(headB, pool.id, { join: false })).status, 'declined');
  const set = await setPoolRecruiter(admin, pool.id, { recruiter_id: 'rec-ok' });
  assert.equal(set.drives, 1);
  const rd: any = await recruiterDrives('ur');
  assert.ok(rd.drives.some((x: any) => x.id === joined.drive_id && x.pool_id === pool.id));
  const lp: any = await listPools(admin);
  const row = lp.pools[0];
  assert.equal(row.colleges.length, 2);
  const a = row.colleges.find((c: any) => c.college_id === 'col-a');
  assert.equal(a.status, 'joined');
  assert.ok(a.eligible >= 1);
  assert.ok(!JSON.stringify(lp).includes('Asha'), 'TiEEdu sees totals, not students');
  await assert.rejects(listPools(headA), /platform admins/);

  fs.unlinkSync(dbFile);
});

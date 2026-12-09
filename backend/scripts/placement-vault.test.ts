/**
 * Placement Cloud P5b: Interview Vault. Redaction, student sharing, college
 * moderation, anonymous network sharing across colleges. Real SQL (PGlite).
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
import { redact, cleanRounds, submitDebrief, vaultForCollege, moderateDebrief, networkQueue, decideNetwork, companyAsked, studentDrivesWithAsked } from '../src/placement/vault';
import { createDrive, updateCandidates } from '../src/placement/drives';
import { invalidateCompanyFacts } from '../src/placement/companies';
import { expandPlacementGrant, type PlacementRole } from '../src/placement/permissions';

const auth = (role: PlacementRole, college = 'col-a'): any => ({
  userId: `u-${role}-${college}`, grants: [], collegeId: college, grant: { role, scopes: {} }, permissions: expandPlacementGrant({ role }), colleges: [],
});
const platform: any = { userId: 'tieedu', grants: [], collegeId: 'col-a', grant: { role: 'super_admin' }, permissions: new Set(['*']), colleges: [] };

test('redaction and round cleaning', () => {
  assert.equal(redact('mail me at ravi.k@gmail.com or 98765 43210'), 'mail me at [email removed] or [number removed]');
  assert.equal(redact('+91-9876543210 call'), '[number removed] call');
  assert.equal(redact('Explain OSI 7 layers'), 'Explain OSI 7 layers');
  const r = cleanRounds([{ name: 'Tech', questions: 'Reverse a list\n\nWhat is a deadlock?', difficulty: 4 }, { name: 'Empty', questions: [] }, { questions: ['x'], difficulty: 9 }]);
  assert.deepEqual(r.map((x) => [x.name, x.questions.length, x.difficulty]), [['Tech', 2, 4], ['Round', 1, null]]);
});

test('live: share, moderate, campus wall, anonymous network across colleges', async () => {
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

  for (const [col, roll, name, user] of [['col-a', 'A1', 'Asha', 'ua1'], ['col-a', 'A2', 'Bharat', 'ua2'], ['col-b', 'B1', 'Esha', 'ub1']]) {
    await run(`INSERT INTO placement_student (college_id, roll_no, name, branch) VALUES ($1,$2,$3,'CSE')`, [col, roll, name]);
    await run(`INSERT INTO placement_student_season (college_id, roll_no, season_id, cpi, backlogs, class10_pct, class12_pct) VALUES ($1,$2,'2026-27',7.5,0,80,75)`, [col, roll]);
    await run(`INSERT INTO placement_student_link (college_id, roll_no, user_id) VALUES ($1,$2,$3)`, [col, roll, user]);
  }
  invalidateCompanyFacts();
  const d = await createDrive(auth('tpo_head'), { dna_id: 'infosys-systems-engineer', drive_date: '2026-12-01' });
  await updateCandidates(auth('tpo_head'), d.id, { action: 'register', rolls: 'A1' });

  await assert.rejects(submitDebrief('ua2', { drive_id: d.id, rounds: [{ name: 'Test', questions: ['q'] }] }), /registered for/);
  await assert.rejects(submitDebrief('ua1', { drive_id: d.id, rounds: [] }), /at least one question/);
  const s1 = await submitDebrief('ua1', {
    drive_id: d.id,
    outcome: 'selected',
    share_name: true,
    rounds: [
      { name: 'Online test', questions: ['Pseudo-code on loops', 'Find the odd one out'], difficulty: 3 },
      { name: 'Technical', questions: ['What is normalization? call me 9876543210'], difficulty: 4 },
    ],
    tips: 'Revise DBMS. Mail ravi@x.com for notes',
  });
  const again = await submitDebrief('ua1', { drive_id: d.id, outcome: 'selected', share_name: true, rounds: [{ name: 'Online test', questions: ['Pseudo-code on loops', 'Find the odd one out'], difficulty: 3 }, { name: 'Technical', questions: ['What is normalization?'], difficulty: 4 }] });
  assert.deepEqual([again.id, again.updated], [s1.id, true], 'one debrief per drive, editable while pending');
  const s2 = await submitDebrief('ua2', { company: 'Infosys', rounds: [{ name: 'HR', questions: ['Why Infosys?'] }], network_ok: false });

  const v = await vaultForCollege(auth('tpo_head'));
  assert.equal(v.pending.length, 2);
  assert.ok(!JSON.stringify(v.pending).includes('ravi@x.com') && !JSON.stringify(v.pending).includes('9876543210'), 'contact details removed on save');
  await assert.rejects(moderateDebrief(auth('tpo_head'), s1.id, { action: 'publish' }), /approve or reject/);
  assert.deepEqual(await moderateDebrief(auth('tpo_head'), s1.id, { action: 'approve', nominate: true }), { status: 'campus', network: 'nominated' });
  assert.deepEqual(await moderateDebrief(auth('tpo_head'), s2.id, { action: 'approve', nominate: true }), { status: 'campus', network: 'none' }, 'the student said no to network sharing');
  await assert.rejects(moderateDebrief(auth('tpo_head'), s1.id, { action: 'approve' }), /Already moderated/);
  const wall = await vaultForCollege(auth('management'));
  assert.equal(wall.can_moderate, false);
  assert.deepEqual(wall.wall.map((w: any) => w.by).sort(), ['A senior', 'Asha'], 'names only when the student said yes');

  // College B: one debrief approved for the network, one not.
  const b1 = await submitDebrief('ub1', { company: 'Infosys', rounds: [{ name: 'Technical', questions: ['Explain polymorphism with an example'], difficulty: 3 }] });
  await moderateDebrief(auth('tpo_head', 'col-b'), b1.id, { action: 'approve', nominate: true });
  await assert.rejects(networkQueue(auth('tpo_head')), /platform admins only/);
  const queue = await networkQueue(platform);
  assert.equal(queue.queue.length, 2);
  assert.ok(!JSON.stringify(queue.queue).includes('Esha') && !('college_id' in queue.queue[0]), 'the network queue is anonymous');
  await decideNetwork(platform, b1.id, true);
  await assert.rejects(decideNetwork(platform, b1.id, true), /Not waiting/);

  const asked = await companyAsked(auth('tpo_head'), 'infosys-systems-engineer');
  const qs = asked.questions.map((x: any) => `${x.where}:${x.question}`);
  assert.ok(qs.includes('campus:Why Infosys?'));
  assert.ok(qs.includes('network:Explain polymorphism with an example'), 'an approved question from another campus, anonymous');
  assert.equal(asked.from_network, 1);
  const askedB = await companyAsked(auth('tpo_head', 'col-b'), 'infosys-systems-engineer');
  assert.ok(!askedB.questions.some((x: any) => x.where === 'network'), "college A's nominated debrief is not on the network until TiEEdu approves it");

  const sd = await studentDrivesWithAsked('ua1');
  assert.equal(sd.drives[0].my_debrief, 'campus');
  assert.ok(sd.drives[0].asked.questions.length >= 3);
});

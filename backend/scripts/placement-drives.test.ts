/**
 * Placement Cloud P4a: Drive Room. Policy rules (pure) and the full drive
 * flow on real SQL (PGlite, real migrations).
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

import { DEFAULT_POLICY, policyCheck, cleanPolicy, seasonOf } from '../src/placement/policy';
import * as base from '../src/db/placementMigrate';
import * as cloud from '../src/db/placementCloudMigrate';
import { createDrive, driveDetail, listDrives, recordOffers, recordRound, setPolicy, updateCandidates, parseRolls, setDriveStatus } from '../src/placement/drives';
import { invalidateCompanyFacts } from '../src/placement/companies';
import { expandPlacementGrant, type PlacementRole } from '../src/placement/permissions';

const never = Number.POSITIVE_INFINITY;

test('policy: one offer, one dream upgrade at 1.5x and 6 LPA+, no-show sits out one drive', () => {
  const p = DEFAULT_POLICY;
  assert.deepEqual(policyCheck(p, { offers: [], drives_since_no_show: never }, 3.6), { allowed: true, dream: false, reason: null });
  assert.match(policyCheck(p, { offers: [3.6], drives_since_no_show: never }, 4.5).reason!, /dream offer needs 6 LPA\+/);
  assert.deepEqual(policyCheck(p, { offers: [3.6], drives_since_no_show: never }, 6.5), { allowed: true, dream: true, reason: null });
  assert.match(policyCheck(p, { offers: [5], drives_since_no_show: never }, 7).reason!, /needs 7.5 LPA\+/, '1.5 x 5 = 7.5 beats the 6 LPA floor');
  assert.match(policyCheck(p, { offers: [3.6, 7], drives_since_no_show: never }, 20).reason!, /dream upgrades used \(1 of 1\)/);
  assert.match(policyCheck(p, { offers: [], drives_since_no_show: 0 }, 4).reason!, /sits out 1 drive/);
  assert.equal(policyCheck(p, { offers: [], drives_since_no_show: 1 }, 4).allowed, true, 'after sitting out one drive the student is back');
  assert.equal(policyCheck({ ...p, one_offer: false }, { offers: [3.6, 4], drives_since_no_show: never }, 3).allowed, true);
  assert.match(policyCheck(p, { offers: [3.6], drives_since_no_show: never }, null).reason!, /no CTC/);
  assert.deepEqual(cleanPolicy({ dream_factor: 0.5 }), { error: 'Policy value out of range 1–5' });
  assert.equal((cleanPolicy({ dream_upgrades: '2' }) as any).dream_upgrades, 2);
  assert.equal(seasonOf('2026-12-18'), '2026-27');
  assert.equal(seasonOf('2027-03-02'), '2026-27');
  assert.equal(seasonOf('2027-07-01'), '2027-28');
  assert.deepEqual(parseRolls('A1, A2\nA2  A3;;'), ['A1', 'A2', 'A3']);
});

const auth = (role: PlacementRole, scopes: Record<string, unknown> = {}): any => ({
  userId: `u-${role}`, grants: [], collegeId: 'col-a', grant: { role, scopes }, permissions: expandPlacementGrant({ role }), colleges: [],
});
const head = auth('tpo_head');

test('live: create, register, rounds, offers, policy on the next drive, no-show rule, sprint progress', async () => {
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

  const all = { quant: 3, logical: 3, verbal: 3, dsa_problem: 2, oop: 2, dbms: 2, java: 2, interview: 2 };
  const S: Array<[string, string, number, number, Record<string, number>]> = [
    ['R1', 'CSE', 8.0, 0, all],
    ['R2', 'CSE', 7.2, 0, { ...all, verbal: 2 }],
    ['R3', 'ECE', 6.5, 0, { quant: 2, logical: 2 }],
    ['R4', 'CSE', 5.5, 0, all],
    ['R5', 'CSE', 7.0, 0, all],
  ];
  for (const [roll, br, cg, bl, lv] of S) {
    await run(`INSERT INTO placement_student (college_id, roll_no, name, branch) VALUES ('col-a',$1,$1,$2)`, [roll, br]);
    await run(`INSERT INTO placement_student_season (college_id, roll_no, season_id, cpi, backlogs, class10_pct, class12_pct) VALUES ('col-a',$1,'2026-27',$2,$3,80,75)`, [roll, cg, bl]);
    for (const [k, v] of Object.entries(lv)) await run(`INSERT INTO placement_skill_level (college_id, roll_no, skill_id, level, score, confidence, evidence, proctored) VALUES ('col-a',$1,$2,$3,70,'medium',1,1)`, [roll, k, v]);
  }
  // R5 already holds a 3.6 LPA offer this season.
  const co = await run(`INSERT INTO placement_company (college_id, canonical_name) VALUES ('col-a','Wipro') RETURNING company_id`);
  await run(`INSERT INTO placement_offer (college_id, roll_no, season_id, company_id, ctc_lpa) VALUES ('col-a','R5','2026-27',$1,3.6)`, [co.rows[0].company_id]);
  invalidateCompanyFacts();

  await assert.rejects(createDrive(head, { dna_id: 'infosys-systems-engineer' }), /Drive date is required/);
  const d1 = await createDrive(head, { dna_id: 'infosys-systems-engineer', drive_date: '2026-12-18', sprint_days: 14 });
  assert.deepEqual([d1.eligible, d1.blocked, d1.season_id], [4, 1, '2026-27'], 'R4 (5.5 CGPA) is not eligible; R5 is blocked by the one-offer rule');
  const det = await driveDetail(head, d1.id);
  assert.equal(det.drive.company, 'Infosys');
  assert.ok(det.drive.rounds.length >= 2, 'rounds come from the company profile');
  assert.match(det.students!.find((s: any) => s.roll_no === 'R5').blocked_reason, /Already placed at 3.6 LPA/);

  const reg = await updateCandidates(head, d1.id, { action: 'register', rolls: 'R1 R2 R3 R5 R9' });
  assert.deepEqual([reg.updated, reg.skipped], [3, ['R5', 'R9']], 'blocked and unknown rolls are skipped');
  const forced = await updateCandidates(head, d1.id, { action: 'register', rolls: ['R5'], override: true });
  assert.equal(forced.updated, 1, 'the TPO can override, and it is audited');
  await updateCandidates(head, d1.id, { action: 'decline', rolls: ['R5'] });

  await assert.rejects(recordRound(head, d1.id, { round: 99, cleared: 'R1' }), /Round must be/);
  const r1 = await recordRound(head, d1.id, { round: 1, cleared: 'R1, R2', reject_rest: true });
  assert.deepEqual([r1.cleared, r1.rejected], [2, 1], 'R3 is out after round 1');
  const r1again = await recordRound(head, d1.id, { round: 1, cleared: 'R3' });
  assert.equal(r1again.cleared, 0, 'a rejected student cannot be moved on');

  const off = await recordOffers(head, d1.id, { rolls: 'R1 R3' });
  assert.deepEqual([off.offers, off.skipped], [1, ['R3']]);
  const offers = await run(`SELECT roll_no, ctc_lpa::float AS ctc FROM placement_offer WHERE college_id = 'col-a' AND roll_no = 'R1'`);
  assert.deepEqual(offers.rows, [{ roll_no: 'R1', ctc: 3.6 }], 'the offer lands in placement_offer at the drive CTC');
  assert.equal((await recordOffers(head, d1.id, { rolls: 'R1' })).offers, 0, 'no double offer');

  // R2 registered but did not turn up for a later drive → sits out the one after.
  const d2 = await createDrive(head, { company: 'Acme Labs', role: 'Developer', ctc_lpa: 5, drive_date: '2027-01-10', rounds: ['Test', 'Interview'] });
  assert.equal(d2.blocked, 2, 'R1 and R5 now hold offers; a 5 LPA drive is not a dream drive');
  await updateCandidates(head, d2.id, { action: 'register', rolls: 'R2' });
  await updateCandidates(head, d2.id, { action: 'absent', rolls: 'R2' });
  const d3 = await createDrive(head, { company: 'Beta Corp', role: 'Analyst', ctc_lpa: 9, drive_date: '2027-01-20' });
  const det3 = await driveDetail(head, d3.id);
  assert.match(det3.students!.find((s: any) => s.roll_no === 'R2').blocked_reason, /sits out 1 drive/);
  assert.equal(det3.students!.find((s: any) => s.roll_no === 'R1').blocked_reason, null, '9 LPA beats 1.5 x 3.6 and 6: a dream drive for R1');
  const d4 = await createDrive(head, { company: 'Gamma', role: 'Dev', ctc_lpa: 4, drive_date: '2027-01-25' });
  const det4 = await driveDetail(head, d4.id);
  assert.equal(det4.students!.find((s: any) => s.roll_no === 'R2').blocked_reason, null, 'after sitting out one drive R2 is back');

  // Policy change: no dream upgrades at all.
  await setPolicy(head, { dream_upgrades: 0 });
  const d5 = await createDrive(head, { company: 'Delta', role: 'Dev', ctc_lpa: 30, drive_date: '2027-02-01' });
  assert.match((await driveDetail(head, d5.id)).students!.find((s: any) => s.roll_no === 'R1').blocked_reason, /dream upgrades used \(0 of 0\)/);

  // Sprint: R2 (almost, verbal 2) reaches verbal 3 → counted as improved on drive 1.
  await run(`UPDATE placement_skill_level SET level = 3 WHERE college_id = 'col-a' AND roll_no = 'R2' AND skill_id = 'verbal'`);
  invalidateCompanyFacts();
  const after = await driveDetail(head, d1.id);
  assert.equal(after.sprint.improved, 1);
  assert.equal(after.pipeline.registered, 3);
  assert.deepEqual(after.pipeline.rounds.map((r: any) => r.cleared).slice(0, 1), [2]);
  assert.equal(after.pipeline.selected, 1);

  const hod = await driveDetail(auth('hod', { branches: ['ECE'] }), d1.id);
  assert.deepEqual(hod.students!.map((s: any) => s.roll_no), ['R3'], 'HoD sees own branch only');

  const list = await listDrives(head);
  assert.equal(list.drives.length, 5);
  assert.equal(list.drives.find((x: any) => x.id === d1.id).counts.selected, 1);
  await setDriveStatus(head, d5.id, 'cancelled');
  await assert.rejects(updateCandidates(head, d5.id, { action: 'register', rolls: 'R3' }), /cancelled/);
  const audit = await run(`SELECT COUNT(*)::int AS n FROM placement_audit WHERE table_name LIKE 'pc_%'`);
  assert.ok(audit.rows[0].n >= 12, 'every drive action is audited');
});

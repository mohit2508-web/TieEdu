/**
 * Placement Cloud P5a: accreditation numbers, the register, forecast with the
 * trust report, and early warning. Real SQL (PGlite, real migrations).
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
import { accreditationReport, accreditationCsv, placementRegister, forecast, riskList, MIN_GROUP } from '../src/placement/analytics';
import { invalidateCompanyFacts } from '../src/placement/companies';
import { expandPlacementGrant, type PlacementRole } from '../src/placement/permissions';

const auth = (role: PlacementRole, scopes: Record<string, unknown> = {}): any => ({
  userId: `u-${role}`, grants: [], collegeId: 'col-a', grant: { role, scopes }, permissions: expandPlacementGrant({ role }), colleges: [],
});

test('live: NAAC/NBA/NIRF/AISHE numbers, register, forecast + trust, early warning', async () => {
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

  await run(`INSERT INTO placement_season (college_id, season_id, status, start_date) VALUES ('col-a','2026-27','open','2026-07-01'),('col-a','2025-26','locked','2025-07-01'),('col-a','2024-25','locked','2024-07-01')`);
  const co = await run(`INSERT INTO placement_company (college_id, canonical_name) VALUES ('col-a','Infosys') RETURNING company_id`);
  const cid = co.rows[0].company_id;
  // 2026-27 cohort: 10 CSE + 2 ME (ME folds into "Other branches").
  const rolls: string[] = [];
  for (let i = 1; i <= 12; i++) {
    const roll = `R${i}`;
    rolls.push(roll);
    await run(`INSERT INTO placement_student (college_id, roll_no, name, branch, gender) VALUES ('col-a',$1,$1,$2,$3)`, [roll, i <= 10 ? 'CSE' : 'ME', i % 2 ? 'F' : 'M']);
    await run(`INSERT INTO placement_student_season (college_id, roll_no, season_id, cpi, backlogs, class10_pct, class12_pct) VALUES ('col-a',$1,'2026-27',$2,$3,80,75)`, [roll, i === 9 ? 5.4 : 7.2, i === 10 ? 2 : 0]);
  }
  for (const [roll, ctc] of [['R1', 3.6], ['R2', 4.5], ['R3', 7.0], ['R11', null]] as const) {
    await run(`INSERT INTO placement_offer (college_id, roll_no, season_id, company_id, ctc_lpa, offer_date) VALUES ('col-a',$1,'2026-27',$2,$3,'2026-11-10')`, [roll, cid, ctc]);
  }
  await run(`INSERT INTO placement_offer (college_id, roll_no, season_id, company_id, ctc_lpa) VALUES ('col-a','R1','2026-27',$1,6.5)`, [cid]); // a second (dream) offer
  await run(`INSERT INTO placement_student_extra (college_id, roll_no, opt_out) VALUES ('col-a','R4','higher_studies'),('col-a','R5','entrepreneurship')`);
  // previous seasons for NIRF
  await run(`INSERT INTO placement_student_season (college_id, roll_no, season_id, cpi) VALUES ('col-a','R1','2025-26',7),('col-a','R2','2025-26',7),('col-a','R3','2024-25',7)`);
  await run(`INSERT INTO placement_offer (college_id, roll_no, season_id, company_id, ctc_lpa) VALUES ('col-a','R2','2025-26',$1,4)`, [cid]);

  const rep: any = await accreditationReport(auth('management'));
  assert.equal(rep.season, '2026-27');
  assert.deepEqual([rep.summary.students, rep.summary.placed, rep.summary.offers, rep.summary.higher_studies, rep.summary.entrepreneurship], [12, 4, 5, 1, 1]);
  assert.equal(rep.summary.median_ctc, 6.5, 'median of each placed student’s best offer (4.5, 6.5, 7.0); unknown CTC left out');
  assert.equal(rep.summary.salary_known, 3);
  assert.equal(rep.nba.placement_index, 0.5, '(4 + 1 + 1) / 12');
  assert.deepEqual(rep.branches.map((b: any) => b.branch), ['CSE', 'Other branches'], `branches under ${MIN_GROUP} students are folded`);
  assert.deepEqual(rep.nirf.map((n: any) => [n.season, n.graduating, n.placed]), [['2026-27', 12, 4], ['2025-26', 2, 1], ['2024-25', 1, 0]]);
  assert.deepEqual(rep.aishe.placed_by_gender.map((g: any) => [g.gender, g.students, g.placed]), [['Female', 6, 3], ['Male', 6, 1], ['Not recorded', 0, 0]]);
  assert.equal(rep.recruiters[0].company, 'Infosys');
  const csv = await accreditationCsv(auth('management'), undefined, 'nba');
  assert.match(csv.csv, /"12","4","1","1","0.5"/);
  await assert.rejects(accreditationCsv(auth('management'), undefined, 'students'), /Table must be/);

  await assert.rejects(placementRegister(auth('management'), undefined, false), /lists students by name/);
  const reg: any = await placementRegister(auth('data_officer'), undefined, false);
  assert.equal(reg.rows.length, 5);
  const regFile: any = await placementRegister(auth('data_officer'), undefined, true);
  assert.match(regFile.csv, /Placement Register · season 2026-27 · 5 offers/);
  assert.match(regFile.csv, /"Not recorded"/, 'an offer without CTC says so');
  const logged = await run(`SELECT field FROM placement_view_log WHERE kind = 'export'`);
  assert.match(logged.rows[0].field, /^register:2026-27:5/);

  // Skill levels so bands exist; drive history for the trust report.
  for (const roll of ['R6', 'R7']) for (const [k, v] of Object.entries({ quant: 3, logical: 3, verbal: 3, dsa_problem: 2, oop: 2, dbms: 2, java: 2, interview: 2 })) {
    await run(`INSERT INTO placement_skill_level (college_id, roll_no, skill_id, level, score, confidence, evidence, proctored, last_at) VALUES ('col-a',$1,$2,$3,70,'medium',1,1,NOW())`, [roll, k, v]);
  }
  await run(`INSERT INTO placement_skill_level (college_id, roll_no, skill_id, level, score, confidence, evidence, proctored, last_at) VALUES ('col-a','R8','quant',2,50,'low',1,0,NOW() - INTERVAL '200 days')`);
  const d = await run(`INSERT INTO pc_drive (college_id, season_id, company, role, eligibility, created_by) VALUES ('col-a','2026-27','Old','Dev','{}'::jsonb,'x') RETURNING id`);
  for (let i = 0; i < 12; i++) {
    await run(`INSERT INTO pc_drive_candidate (college_id, drive_id, roll_no, band_at_start, registration, outcome) VALUES ('col-a',$1,$2,'ready','registered',$3)`, [d.rows[0].id, `H${i}`, i < 9 ? 'selected' : 'rejected']);
  }
  await run(`INSERT INTO pc_drive_candidate (college_id, drive_id, roll_no, band_at_start, registration, outcome) VALUES ('col-a',$1,'R12','building','registered','absent')`, [d.rows[0].id]);
  invalidateCompanyFacts();

  const fc: any = await forecast(auth('management'));
  assert.equal(fc.pool, 10, 'opted-out students are not in the pool');
  assert.equal(fc.placed_now, 4);
  const ready = fc.trust.find((t: any) => t.band === 'ready');
  assert.deepEqual([ready.decided, ready.selected, ready.rate, ready.used, ready.from_history], [12, 9, 75, 75, true], 'ready rate comes from this college’s own drives');
  assert.equal(fc.trust.find((t: any) => t.band === 'almost').from_history, false, 'too few decided → the prior is used');
  assert.ok(fc.range.low >= fc.placed_now && fc.range.high <= fc.pool && fc.range.low <= fc.expected && fc.expected <= fc.range.high);
  assert.equal(fc.unplaced_by_band.ready, 2, 'R6 and R7 are Ready for a mass recruiter');

  const rk: any = await riskList(auth('tpo_head'));
  const by = new Map(rk.students.map((s: any) => [s.roll_no, s]));
  assert.ok(!by.has('R1') && !by.has('R6'), 'placed and ready students are not flagged');
  assert.ok((by.get('R9') as any).reasons.some((r: string) => /CGPA 5.40/.test(r)));
  assert.ok((by.get('R10') as any).reasons.some((r: string) => /2 live backlogs/.test(r)));
  assert.ok((by.get('R8') as any).reasons.some((r: string) => /No test in the last 4 months/.test(r)));
  assert.ok((by.get('R12') as any).reasons.some((r: string) => /Missed 1 drive/.test(r)));
  assert.equal((by.get('R9') as any).level, 'high');
  assert.ok(rk.counts.high >= 1);
  assert.ok(rk.top_reasons.length > 0);
  assert.equal((await riskList(auth('management'))).students, null, 'management sees counts only');
  const hod: any = await riskList(auth('hod', { branches: ['ME'] }));
  assert.ok(hod.students.every((s: any) => s.branch === 'ME'));
});

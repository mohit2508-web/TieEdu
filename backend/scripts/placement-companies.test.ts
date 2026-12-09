/**
 * Placement Cloud P3: Company DNA + match engine. Pure rules, the seed, and
 * the college flow on real SQL (PGlite, real migrations).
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

import { COMPANY_DNA } from '../src/data/companyDna2026';
import { SKILL_BY_ID } from '../src/placement/skills';
import { branchFamily, checkEligibility, effectiveEligibility, matchStudent, requirementsOf, type StudentFacts } from '../src/placement/match';
import * as base from '../src/db/placementMigrate';
import * as cloud from '../src/db/placementCloudMigrate';
import { companyDetail, listCompanies, setCampusRules, studentCompanyMatches, invalidateCompanyFacts, cleanWhatIf } from '../src/placement/companies';
import { expandPlacementGrant, type PlacementRole } from '../src/placement/permissions';

const facts = (over: Partial<StudentFacts> = {}): StudentFacts => ({
  roll_no: 'R', branch: 'CSE', cgpa: 7.5, backlogs: 0, gap_years: 0, pct_10: 80, pct_12: 75, levels: {}, ...over,
});
const infosys = COMPANY_DNA.find((d) => d.id === 'infosys-systems-engineer')!;
const reqs = requirementsOf(infosys.requirements);

test('seed: 20 companies, unique ids, every requirement is a real skill or "lang", draft until reviewed', () => {
  assert.equal(COMPANY_DNA.length, 20);
  assert.equal(new Set(COMPANY_DNA.map((d) => d.id)).size, 20);
  for (const d of COMPANY_DNA) {
    assert.equal(d.status, 'draft', d.id);
    assert.ok(d.requirements.some(([, , , must]) => must), `${d.id} has a must-have`);
    for (const [skill, lvl, w] of d.requirements) {
      assert.ok(skill === 'lang' || SKILL_BY_ID.has(skill), `${d.id}: unknown skill ${skill}`);
      assert.ok(lvl >= 1 && lvl <= 5 && w >= 1 && w <= 3, `${d.id}: ${skill}`);
    }
    assert.equal(new Set(d.requirements.map(([s]) => s)).size, d.requirements.length, `${d.id} lists a skill twice`);
  }
});

test('branch families', () => {
  assert.equal(branchFamily('CSE'), 'cs');
  assert.equal(branchFamily('CSE-AI'), 'cs');
  assert.equal(branchFamily('IT'), 'cs');
  assert.equal(branchFamily('ECE'), 'circuit');
  assert.equal(branchFamily('EEE'), 'circuit');
  assert.equal(branchFamily('ME'), 'mech');
  assert.equal(branchFamily('Civil Engineering'), 'civil');
  assert.equal(branchFamily(null), null);
});

test('eligibility: hard rules fail, unknown facts never fail', () => {
  const e = infosys.eligibility;
  assert.deepEqual(checkEligibility(facts(), e), { ineligible: [], unknown: [] });
  assert.match(checkEligibility(facts({ cgpa: 5.9 }), e).ineligible[0], /CGPA 5.90 is below 6.0/);
  assert.match(checkEligibility(facts({ backlogs: 1 }), e).ineligible[0], /1 live backlog; allowed 0/);
  assert.match(checkEligibility(facts({ gap_years: 3 }), e).ineligible[0], /3-year gap; allowed 2/);
  assert.match(checkEligibility(facts({ pct_12: 55 }), e).ineligible[0], /12th 55% is below 60%/);
  assert.deepEqual(checkEligibility(facts({ pct_12: null, cgpa: null }), e).unknown, ['CGPA not on record', '12th % not on record']);
  const ibm = COMPANY_DNA.find((d) => d.id === 'ibm-associate-system-engineer')!.eligibility;
  assert.match(checkEligibility(facts({ branch: 'ME' }), ibm).ineligible[0], /ME is not among the branches/);
  assert.deepEqual(checkEligibility(facts({ branch: 'IT' }), ibm).ineligible, []);
});

test('bands: ready, almost (at most two must gaps of one level), building, not started, not eligible', () => {
  const all = { quant: 3, logical: 3, verbal: 3, dsa_problem: 2, oop: 2, dbms: 2, java: 2, interview: 2 };
  assert.equal(matchStudent(facts({ levels: all }), infosys.eligibility, reqs).band, 'ready');
  const almost = matchStudent(facts({ levels: { ...all, verbal: 2, quant: 2 } }), infosys.eligibility, reqs);
  assert.equal(almost.band, 'almost');
  assert.deepEqual(almost.gaps.map((g) => g.skill).sort(), ['quant', 'verbal']);
  assert.equal(matchStudent(facts({ levels: { ...all, verbal: 1 } }), infosys.eligibility, reqs).band, 'building', 'a two-level gap is not "almost"');
  assert.equal(matchStudent(facts({ levels: { ...all, verbal: 2, quant: 2, logical: 2 } }), infosys.eligibility, reqs).band, 'building', 'three must gaps');
  const none = matchStudent(facts(), infosys.eligibility, reqs);
  assert.deepEqual([none.band, none.fit], ['not_started', null]);
  assert.equal(matchStudent(facts({ cgpa: 5, levels: all }), infosys.eligibility, reqs).band, 'not_eligible');
  const lang = matchStudent(facts({ levels: { ...all, java: 1, python: 2 } }), infosys.eligibility, reqs);
  assert.equal(lang.band, 'ready', 'lang = best of C/C++/Java/Python');
  const premium = COMPANY_DNA.find((d) => d.id === 'infosys-dse-sp')!;
  assert.notEqual(matchStudent(facts({ levels: all }), premium.eligibility, requirementsOf(premium.requirements)).band, 'ready', 'mass-ready is not premium-ready');
});

test('campus cut-offs win field by field; what-if input is clamped', () => {
  const e = effectiveEligibility(infosys.eligibility, { min_cgpa: 7, max_live_backlogs: null });
  assert.equal(e.min_cgpa, 7);
  assert.equal(e.max_live_backlogs, 0, 'null override keeps the published rule');
  assert.deepEqual(cleanWhatIf({ min_cgpa: '6.5', max_backlogs: '1' }), { min_cgpa: 6.5, max_live_backlogs: 1 });
  assert.equal(cleanWhatIf({ min_cgpa: '42' }), null);
});

const auth = (role: PlacementRole, college = 'col-a', scopes: Record<string, unknown> = {}): any => ({
  userId: `u-${role}`, grants: [], collegeId: college, grant: { role, scopes }, permissions: expandPlacementGrant({ role }), colleges: [],
});

test('live: library counts, company detail, what-if delta, scope, campus rules, student matches', async () => {
  for (const fn of [base.ensurePlacementCollegeTable, base.ensurePlacementAccessTable, base.ensurePlacementStudentLinkTable, base.ensurePlacementSeasonTable, base.ensurePlacementStudentTable, base.ensurePlacementStudentSeasonTable, base.ensurePlacementCompanyTable, base.ensurePlacementDriveTable, base.ensurePlacementOfferTable, base.ensurePlacementVendorTable, base.ensurePlacementProgrammeTables, base.ensurePlacementAuditTable]) await fn();
  await cloud.ensurePlacementAcademicTermTable();
  await cloud.ensurePlacementStudentExtraTable();
  await cloud.ensurePlacementViewLogTable();
  await cloud.ensurePlacementSkillTables();
  await cloud.ensurePlacementCompanyDnaTables();
  await cloud.ensurePlacementDriveRoomTables();
  await cloud.ensurePlacementDriveExtraTables();
  await cloud.ensurePlacementVaultTables();
  assert.equal(await cloud.seedCompanyDna(), 20);
  await run(`UPDATE placement_company_dna SET edited_by = 'owner', programme = 'Edited' WHERE id = 'tcs-codevita'`);
  assert.equal(await cloud.seedCompanyDna(), 19, 'a row someone edited is not overwritten by the seed');
  await cloud.ensurePlacementProofTables();
  await cloud.ensurePlacementRecruiterTables();
  await cloud.ensurePlacementDataRightsTables();
  await cloud.ensurePlacementCloudRls();

  const S = [
    ['S1', 'CSE', 7.8, 0, { quant: 3, logical: 3, verbal: 3, dsa_problem: 2, oop: 2, dbms: 2, java: 2, interview: 2 }],
    ['S2', 'CSE', 6.6, 0, { quant: 3, logical: 3, verbal: 2, dsa_problem: 2 }],
    ['S3', 'ECE', 5.8, 0, { quant: 4, logical: 4, verbal: 4, dsa_problem: 3 }],
    ['S4', 'ME', 7.0, 1, { quant: 3 }],
    ['S5', 'CSE', 8.0, 0, {}],
  ] as const;
  for (const [roll, br, cg, bl, lv] of S) {
    await run(`INSERT INTO placement_student (college_id, roll_no, name, branch) VALUES ('col-a',$1,$1,$2)`, [roll, br]);
    await run(`INSERT INTO placement_student_season (college_id, roll_no, season_id, cpi, backlogs, class10_pct, class12_pct) VALUES ('col-a',$1,'2026-27',$2,$3,80,75)`, [roll, cg, bl]);
    for (const [skill, level] of Object.entries(lv)) {
      await run(`SELECT set_config('app.college_id','col-a',false)`);
      await run(`INSERT INTO placement_skill_level (college_id, roll_no, skill_id, level, score, confidence, evidence, proctored) VALUES ('col-a',$1,$2,$3,70,'medium',1,0)`, [roll, skill, level]);
    }
  }
  await run(`INSERT INTO placement_student (college_id, roll_no, name, branch) VALUES ('col-a','S6','Opted','CSE')`);
  await run(`INSERT INTO placement_student_season (college_id, roll_no, season_id, cpi, opted_out) VALUES ('col-a','S6','2026-27',9,'higher_studies')`);
  invalidateCompanyFacts();

  const lib = await listCompanies(auth('management'));
  assert.equal(lib.students, 5, 'opted-out students are not in the pool');
  const inf = lib.companies.find((c) => c.id === 'infosys-systems-engineer')!;
  assert.deepEqual(inf.counts, { ready: 1, almost: 1, building: 0, not_started: 1, not_eligible: 2 });

  const mgmt = await companyDetail(auth('management'), 'infosys-systems-engineer', null);
  assert.equal(mgmt.students, null, 'management sees counts, never names');
  const head = await companyDetail(auth('tpo_head'), 'infosys-systems-engineer', null);
  assert.deepEqual(head.students!.map((s: any) => [s.roll_no, s.band]), [['S1', 'ready'], ['S2', 'almost'], ['S5', 'not_started'], ['S3', 'not_eligible'], ['S4', 'not_eligible']]);
  assert.match(head.students![1].gaps[0].name, /Verbal/);
  assert.equal(head.not_eligible_reasons.length, 2);

  const wi = await companyDetail(auth('tpo_head'), 'infosys-systems-engineer', { min_cgpa: 5.5 });
  assert.equal(wi.what_if!.delta_eligible, 1, 'lowering the cut-off to 5.5 brings S3 in');
  assert.equal(wi.what_if!.delta_ready, 0, 'S3 has no OOP/DBMS/language level yet, so not Ready');
  assert.equal(wi.what_if!.counts.almost, 2, '…but Almost ready (fit 71%, no must-have gap)');
  assert.equal(wi.counts.ready, 1, 'counts stay the real ones; the what-if is separate');

  const hod = await companyDetail(auth('hod', 'col-a', { branches: ['ECE'] }), 'infosys-systems-engineer', null);
  assert.deepEqual(hod.students!.map((s: any) => s.roll_no), ['S3']);

  await assert.rejects(setCampusRules(auth('tpo_head'), 'infosys-systems-engineer', { min_cgpa: 11 }), /out of range/);
  await setCampusRules(auth('tpo_head'), 'infosys-systems-engineer', { visits: true, min_cgpa: 7, branches: ['cs', 'nonsense'] });
  invalidateCompanyFacts();
  const after = await companyDetail(auth('tpo_head'), 'infosys-systems-engineer', null);
  assert.equal(after.eligibility.min_cgpa, 7);
  assert.deepEqual(after.eligibility.branches, ['cs']);
  assert.equal(after.counts.ready, 1);
  assert.equal(after.students!.find((s: any) => s.roll_no === 'S2').band, 'not_eligible', 'campus cut-off 7.0 drops S2 (6.6)');
  const lib2 = await listCompanies(auth('tpo_head'));
  assert.equal(lib2.companies.find((c) => c.id === 'infosys-systems-engineer')!.visits, true);
  const otherCollege = await listCompanies(auth('tpo_head', 'col-b'));
  assert.equal(otherCollege.companies.find((c) => c.id === 'infosys-systems-engineer')!.visits, false, "campus rules are per college");

  const m = await studentCompanyMatches(auth('tpo_head'), 'S1');
  assert.equal(m[0].id, 'infosys-systems-engineer', 'a company that visits and where the student is Ready comes first');
  assert.equal(m[0].band, 'ready');
  await assert.rejects(companyDetail(auth('tpo_head'), 'no-such-company', null), /not found/);
});

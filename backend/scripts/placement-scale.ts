/**
 * Placement Cloud scale check (TPO_PLACEMENT_CLOUD_PLAN.md §10, P6a).
 *
 * Builds one college of N students (default 20,000) on PGlite with the real
 * migrations: 6 semester results each, ~8 verified skill levels each, some
 * offers, then times the screens a TPO opens most. PGlite is single-threaded
 * WASM, so a real PostgreSQL server is faster; if a screen is slow here it is
 * worth fixing, if it is fast here it will be fast in production.
 *
 *   npx ts-node --transpile-only scripts/placement-scale.ts [students]
 */
import { PGlite } from '@electric-sql/pglite';

const pg = new PGlite();
const wrap = (r: any) => ({ rows: r.rows, rowCount: r.affectedRows ?? r.rows.length });
const run = async (t: string, p?: any[]) => wrap(await pg.query(t, p));
// eslint-disable-next-line @typescript-eslint/no-var-requires
const client = require('../src/db/client');
client.getPool = () => ({ query: run, connect: async () => ({ query: run, release: () => undefined }) });

/* eslint-disable import/first */
import * as base from '../src/db/placementMigrate';
import * as cloud from '../src/db/placementCloudMigrate';
import { listStudents, cleanListQuery, getStudent360 } from '../src/placement/students';
import { listCompanies, companyDetail, invalidateCompanyFacts } from '../src/placement/companies';
import { createDrive, driveDetail } from '../src/placement/drives';
import { placementOverview } from '../src/placement/overview';
import { skillSummary } from '../src/placement/skillSummary';
import { forecast, riskList, accreditationReport } from '../src/placement/analytics';
import { expandPlacementGrant } from '../src/placement/permissions';

const N = Number(process.argv[2] || 20000);
const head: any = { userId: 'u-head', grants: [{ role: 'tpo_head' }], collegeId: 'col-s', grant: { role: 'tpo_head', scopes: {} }, permissions: expandPlacementGrant({ role: 'tpo_head' }), colleges: [] };
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const BR = ['CSE', 'CSE', 'CSE', 'IT', 'IT', 'CSE-AI', 'ECE', 'ME', 'CE', 'EEE'];
const SK = ['quant', 'logical', 'verbal', 'dsa_problem', 'oop', 'dbms', 'java', 'python', 'frontend', 'interview'];

async function time<T>(label: string, fn: () => Promise<T>, budgetMs: number): Promise<T> {
  const t0 = performance.now();
  const out = await fn();
  const ms = Math.round(performance.now() - t0);
  console.log(`${ms <= budgetMs ? 'OK  ' : 'SLOW'} ${label.padEnd(44)} ${String(ms).padStart(6)} ms  (budget ${budgetMs})`);
  results.push({ label, ms, budgetMs });
  return out;
}
const results: { label: string; ms: number; budgetMs: number }[] = [];

async function main() {
  const t0 = performance.now();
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
  await run(`INSERT INTO placement_season (college_id, season_id, status, start_date) VALUES ('col-s','2026-27','open','2026-07-01')`);
  const co = await run(`INSERT INTO placement_company (college_id, canonical_name) VALUES ('col-s','Infosys') RETURNING company_id`);

  const B = 2000;
  for (let i = 0; i < N; i += B) {
    const rolls: string[] = [], names: string[] = [], br: string[] = [], g: string[] = [], cg: number[] = [], bl: number[] = [];
    const tR: string[] = [], tN: number[] = [], tS: number[] = [], tC: number[] = [], tB: number[] = [];
    const lR: string[] = [], lS: string[] = [], lL: number[] = [];
    const oR: string[] = [], oC: number[] = [];
    for (let k = i; k < Math.min(N, i + B); k++) {
      const roll = `S${String(k).padStart(6, '0')}`;
      const a = rnd();
      rolls.push(roll); names.push(`Student ${k}`); br.push(BR[k % BR.length]); g.push(k % 2 ? 'F' : 'M');
      const c = Math.round((5.4 + a * 3.8) * 100) / 100; cg.push(c); bl.push(rnd() < 0.08 ? 1 : 0);
      for (let t = 1; t <= 6; t++) { tR.push(roll); tN.push(t); tS.push(Math.round((c + (rnd() - 0.5)) * 100) / 100); tC.push(c); tB.push(0); }
      for (const s of SK) if (rnd() < 0.8) { lR.push(roll); lS.push(s); lL.push(Math.max(0, Math.min(5, Math.round(a * 4 + (rnd() - 0.5) * 2)))); }
      if (rnd() < 0.25) { oR.push(roll); oC.push(3.5 + Math.round(rnd() * 40) / 10); }
    }
    await run(`INSERT INTO placement_student (college_id, roll_no, name, branch, gender) SELECT 'col-s', * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[])`, [rolls, names, br, g]);
    await run(`INSERT INTO placement_student_season (college_id, roll_no, season_id, cpi, backlogs, class10_pct, class12_pct) SELECT 'col-s', r, '2026-27', c, b, 80, 75 FROM unnest($1::text[], $2::float[], $3::int[]) AS t(r, c, b)`, [rolls, cg, bl]);
    await run(`INSERT INTO placement_academic_term (college_id, roll_no, term_no, sgpa, cgpa, backlogs_live) SELECT 'col-s', * FROM unnest($1::text[], $2::int[], $3::float[], $4::float[], $5::int[])`, [tR, tN, tS.map((x) => Math.max(0, Math.min(10, x))), tC, tB]);
    await run(`INSERT INTO placement_skill_level (college_id, roll_no, skill_id, level, score, confidence, evidence, proctored, last_at) SELECT 'col-s', r, s, l, 70, 'medium', 1, 1, NOW() FROM unnest($1::text[], $2::text[], $3::int[]) AS t(r, s, l)`, [lR, lS, lL]);
    if (oR.length) await run(`INSERT INTO placement_offer (college_id, roll_no, season_id, company_id, ctc_lpa, offer_date) SELECT 'col-s', r, '2026-27', $3, c, '2026-11-01' FROM unnest($1::text[], $2::float[]) AS t(r, c)`, [oR, oC, co.rows[0].company_id]);
  }
  await run(`ANALYZE`);
  console.log(`Built ${N.toLocaleString('en-IN')} students in ${Math.round((performance.now() - t0) / 1000)} s\n`);
  invalidateCompanyFacts();

  await time('Students list (first page, sort by name)', () => listStudents(head, cleanListQuery({})), 1500);
  await time('Students list (CGPA 7+, no backlog)', () => listStudents(head, cleanListQuery({ cgpa_min: '7', max_backlogs: '0' })), 1500);
  await time('Students list (Java level 3+, sort by level)', () => listStudents(head, cleanListQuery({ skill: 'java', min_level: '3', sort: 'skill', dir: 'desc' })), 1500);
  await time('Student 360', () => getStudent360(head, 'S000123'), 300);
  await time('Company library (cold: loads facts)', () => listCompanies(head), 6000);
  await time('Company detail / shortlist (warm cache)', () => companyDetail(head, 'infosys-systems-engineer', null), 300);
  await time('What-if cut-off 6.5 (warm cache)', () => companyDetail(head, 'infosys-systems-engineer', { min_cgpa: 6.5 }), 300);
  const d = await time('Create drive (match + policy for all)', () => createDrive(head, { dna_id: 'infosys-systems-engineer', drive_date: '2027-01-15' }), 8000);
  await time('Drive detail (pipeline + sprint)', () => driveDetail(head, d.id), 2000);
  await time('Command Center numbers', () => placementOverview(head), 3000);
  await time('Skills summary', () => skillSummary(head), 3000);
  await time('Forecast', () => forecast(head), 8000);
  await time('Early warning', () => riskList(head), 8000);
  await time('Accreditation sheets', () => accreditationReport(head), 5000);

  const slow = results.filter((r) => r.ms > r.budgetMs);
  console.log(`\n${slow.length ? `${slow.length} over budget` : 'All within budget'} at ${N.toLocaleString('en-IN')} students (PGlite).`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

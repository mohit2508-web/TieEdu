/**
 * The sales sample college (scripts/placementDemoTenant.ts): builds, every
 * main screen works on it, skill sync leaves it alone, and removal leaves
 * nothing behind. Real SQL on PGlite with the real migrations.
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
process.env.PLACEMENT_PII_KEY = Buffer.alloc(32, 3).toString('base64');

import * as base from '../src/db/placementMigrate';
import * as cloud from '../src/db/placementCloudMigrate';
import { seedSampleCollege, removeSampleCollege, checkSlug, grantSampleAccess } from './placementDemoTenant';
import { syncCollegeSkills } from '../src/placement/skillSync';
import { placementOverview } from '../src/placement/overview';
import { accreditationReport, forecast, riskList } from '../src/placement/analytics';
import { listCompanies, companyDetail } from '../src/placement/companies';
import { exportCollegeData } from '../src/placement/collegeData';
import { companyProgress } from '../src/placement/progress';
import { expandPlacementGrant } from '../src/placement/permissions';

test('slug guard', () => {
  assert.match(String(checkSlug('gla-university')), /sample-/);
  assert.match(String(checkSlug('sample-A')), /a-z/);
  assert.equal(checkSlug('sample-institute'), null);
});

test('sample college: build, screens, sync skip, removal', async () => {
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
  await run(`INSERT INTO placement_college (college_id, slug, name) VALUES ('real','real-college','Real')`);
  await run(`INSERT INTO placement_student (college_id, roll_no, name) VALUES ('real','R1','Kept')`);

  const r = await seedSampleCollege({ slug: 'sample-institute', name: 'Sample Institute of Technology', perBatch: 60 });
  assert.equal(r.students, 180);
  assert.equal(r.terms, 60 * (8 + 6 + 4));
  assert.ok(r.offers > 20, `offers ${r.offers}`);
  assert.ok(r.skill_levels > 300, `levels ${r.skill_levels}`);
  assert.ok(r.drive_id);
  await assert.rejects(seedSampleCollege({ slug: 'sample-institute', name: 'x', perBatch: 30 }), /already exists/);
  await assert.rejects(seedSampleCollege({ slug: 'gla-university', name: 'x', perBatch: 30 }), /sample-/);

  const emails = await run(`SELECT COUNT(*)::int AS n FROM placement_student WHERE college_id = $1 AND email NOT LIKE '%@students.example.org'`, [r.college_id]);
  assert.equal(emails.rows[0].n, 0, 'only reserved-domain emails');
  const phones = await run(`SELECT mobile FROM placement_student WHERE college_id = $1 LIMIT 1`, [r.college_id]);
  assert.ok(String(phones.rows[0].mobile).startsWith('enc:') || !/^\d/.test(String(phones.rows[0].mobile)), 'phones encrypted');

  const head: any = { userId: 'h', grants: [], collegeId: r.college_id, grant: { role: 'tpo_head', scopes: {} }, permissions: expandPlacementGrant({ role: 'tpo_head' }), colleges: [] };
  const ov: any = await placementOverview(head);
  assert.ok(ov);
  const acc: any = await accreditationReport(head);
  assert.ok(JSON.stringify(acc).includes('2025-26'), 'last year shows in the accreditation sheets');
  const fc: any = await forecast(head);
  assert.ok(fc);
  const risk: any = await riskList(head);
  assert.ok(risk);
  const lib: any = await listCompanies(head);
  assert.ok(JSON.stringify(lib).includes('accenture'));

  const before = await run(`SELECT COUNT(*)::int AS n FROM placement_skill_level WHERE college_id = $1`, [r.college_id]);
  const sync = await syncCollegeSkills(r.college_id, { db: { users: [], attempts: [], skills: [] } });
  assert.equal(sync.levels, 0);
  const afterSync = await run(`SELECT COUNT(*)::int AS n FROM placement_skill_level WHERE college_id = $1`, [r.college_id]);
  assert.equal(afterSync.rows[0].n, before.rows[0].n, 'sync left the sample levels alone');

  // Training progress: weeks of 3T tests, readiness rising over time.
  const prog: any = await companyProgress(head, 'infosys-hackwithinfy', 12);
  assert.ok(prog.started_at, 'progress has a start');
  assert.ok(prog.weeks.length >= 8 && prog.weeks.length <= 12, `weeks ${prog.weeks.length}`);
  const firstW = prog.weeks[0];
  const lastW = prog.weeks[prog.weeks.length - 1];
  assert.ok(lastW.tested > firstW.tested, 'more students tested by now');
  assert.ok(lastW.counts.ready + lastW.counts.almost >= firstW.counts.ready + firstW.counts.almost, 'readiness does not fall with training');
  assert.ok(prog.weeks.some((w: any) => w.tests > 0 && w.active_students > 0));
  assert.ok(prog.skills.every((k: any) => k.now >= k.start), 'every skill holds or improves');
  const sum = (c: any) => Object.values(c).reduce((a: number, b: any) => a + Number(b), 0);
  const det: any = await companyDetail(head, 'infosys-hackwithinfy', null);
  assert.equal(sum(lastW.counts), sum(det.counts), 'same students as the company page (opted-out excluded)');
  assert.deepEqual(lastW.counts, det.counts, 'this week matches today');
  const emptyProg: any = await companyProgress({ ...head, collegeId: 'real' }, 'infosys-hackwithinfy', 12);
  assert.equal(emptyProg.weeks.length, 0);

  // Owner access to the demo: existing account only, sample colleges only.
  const fakeDb = { users: [{ id: 'u-owner', email: 'owner@tieedu.test', name: 'Owner' }] };
  assert.deepEqual(await grantSampleAccess('sample-institute', 'Owner@TiEEdu.test', 'tpo_head', fakeDb), { status: 'created', email: 'owner@tieedu.test', role: 'tpo_head' });
  assert.equal((await grantSampleAccess('sample-institute', 'owner@tieedu.test', 'tpo_head', fakeDb)).status, 'exists');
  await assert.rejects(grantSampleAccess('sample-institute', 'nobody@tieedu.test', 'tpo_head', fakeDb), /No TiEEdu account/);
  await assert.rejects(grantSampleAccess('real-college', 'owner@tieedu.test', 'tpo_head', fakeDb), /sample-/);
  await assert.rejects(grantSampleAccess('sample-institute', 'owner@tieedu.test', 'student', fakeDb), /Unknown role/);
  const owner = await run(`SELECT placement_role, status FROM placement_access WHERE user_id = 'u-owner' AND college_id = $1`, [r.college_id]);
  assert.deepEqual(owner.rows, [{ placement_role: 'tpo_head', status: 'active' }]);

  // Offboarding export: every table, phones encrypted unless asked.
  const ex: any = await exportCollegeData(r.college_id);
  assert.equal(ex.counts.placement_student, 180);
  assert.ok(ex.counts.placement_offer > 0 && ex.counts.pc_drive === 1);
  assert.ok(String(ex.tables.placement_student[0].mobile).startsWith('enc:'));
  const plain: any = await exportCollegeData(r.college_id, { decrypt: true });
  assert.match(String(plain.tables.placement_student[0].mobile), /^00000\d{5}$/);
  assert.ok(!JSON.stringify(ex).includes('"Kept"'), 'export holds only this college');

  await assert.rejects(removeSampleCollege('real-college'), /sample-/);
  const del = await removeSampleCollege('sample-institute');
  assert.ok(del.removed && del.rows > 1000);
  const left = await run(
    `SELECT table_name FROM information_schema.columns WHERE column_name = 'college_id' AND table_schema = current_schema() AND (table_name LIKE 'placement%' OR table_name LIKE 'pc%')`
  );
  for (const t of left.rows) {
    const n = await run(`SELECT COUNT(*)::int AS n FROM ${t.table_name} WHERE college_id = $1`, [r.college_id]);
    assert.equal(n.rows[0].n, 0, `${t.table_name} still has rows`);
  }
  const kept = await run(`SELECT COUNT(*)::int AS n FROM placement_student WHERE college_id = 'real'`);
  assert.equal(kept.rows[0].n, 1, 'other colleges untouched');
  assert.deepEqual(await removeSampleCollege('sample-institute'), { removed: false, rows: 0 });
});

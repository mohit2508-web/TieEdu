/**
 * Placement Cloud P6b: offer proof, verified public stats, recruiter
 * brochure, training vendor ROI. Real SQL (PGlite, real migrations).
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
import { listOffers, verifyOffers, statsOverview, publishStats, publicStats, publicBadge, brochureData, saveProfile, PUBLIC_MIN } from '../src/placement/proof';
import { listTraining, createVendor, createProgramme, updateMembers, trainingRoi } from '../src/placement/vendors';
import { createDrive, updateCandidates, recordOffers } from '../src/placement/drives';
import { invalidateCompanyFacts } from '../src/placement/companies';
import { expandPlacementGrant, type PlacementRole } from '../src/placement/permissions';

const auth = (role: PlacementRole, scopes: any = {}): any => ({
  userId: `u-${role}`, grants: [], collegeId: 'col-p', grant: { role, scopes }, permissions: expandPlacementGrant({ role }),
  colleges: [{ college_id: 'col-p', name: 'Proof College', short_name: 'PC', slug: 'proof-college' }],
});
const head = auth('tpo_head');
const officer = auth('tpo_officer');
const mgmt = auth('management');

test('live: proof, published stats, brochure, vendor ROI', async () => {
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
  await run(`INSERT INTO placement_college (college_id, slug, name) VALUES ('col-p','proof-college','Proof College')`);
  await run(`INSERT INTO placement_season (college_id, season_id, status) VALUES ('col-p','2025-26','locked'), ('col-p','2026-27','open')`);
  const co = (await run(`INSERT INTO placement_company (college_id, canonical_name) VALUES ('col-p','Infosys') RETURNING company_id`)).rows[0].company_id;
  const co2 = (await run(`INSERT INTO placement_company (college_id, canonical_name) VALUES ('col-p','Zoho') RETURNING company_id`)).rows[0].company_id;

  // Past batch 2025-26: 40 students, 24 offers recorded, verify 20 of them.
  for (let i = 0; i < 40; i++) {
    const roll = `P${String(i).padStart(3, '0')}`;
    await run(`INSERT INTO placement_student (college_id, roll_no, name, branch) VALUES ('col-p',$1,$2,$3)`, [roll, `Past ${i}`, i < 36 ? 'CSE' : 'ME']);
    await run(`INSERT INTO placement_student_season (college_id, roll_no, season_id, cpi, backlogs) VALUES ('col-p',$1,'2025-26',$2,0)`, [roll, 6 + (i % 4)]);
    if (i < 24) await run(`INSERT INTO placement_offer (college_id, roll_no, season_id, company_id, ctc_lpa) VALUES ('col-p',$1,'2025-26',$2,$3)`, [roll, i < 3 ? co2 : co, i < 3 ? 8.4 : 3.6]);
  }
  await run(`INSERT INTO placement_student_extra (college_id, roll_no, opt_out) VALUES ('col-p','P039','higher_studies'), ('col-p','P038','higher_studies')`);

  const list = await listOffers(officer, { season: '2025-26' });
  assert.equal(list.total, 24);
  assert.equal(list.verified, 0);
  assert.ok(list.offers[0].name, 'officer sees names');
  await assert.rejects(verifyOffers(officer, { offer_ids: [list.offers[0].offer_id], proof: '' }), /Say what you checked/);
  const ids = list.offers.slice(0, 20).map((o: any) => o.offer_id);
  assert.deepEqual(await verifyOffers(officer, { offer_ids: ids, proof: 'Offer letter seen' }), { changed: 20 });
  assert.deepEqual(await verifyOffers(officer, { offer_ids: ids, proof: 'again' }), { changed: 0 }, 'already verified');

  const ov: any = await statsOverview(head, '2025-26');
  assert.equal(ov.live.students, 40);
  assert.equal(ov.live.opted_out, 2);
  assert.equal(ov.live.seeking, 38);
  assert.equal(ov.live.placed, 20, 'only verified offers count');
  assert.equal(ov.live.offers_recorded, 24);
  assert.equal(ov.live.offers_verified, 20);
  assert.equal(ov.live.rate, Math.round((20 / 38) * 1000) / 10);
  assert.ok(ov.live.branches.every((b: any) => b.seeking >= 5), 'small branches folded');
  assert.ok(ov.can_publish);
  assert.equal((await statsOverview(officer, '2025-26')).can_publish, false, 'officer cannot publish');

  await assert.rejects(publicStats('proof-college'), /Not found/, 'nothing public before publishing');
  const pub: any = await publishStats(head, { season: '2025-26' });
  assert.equal(pub.snapshot.placed, 20);
  // A later change does not move the published snapshot.
  await verifyOffers(officer, { offer_ids: [list.offers[20].offer_id], proof: 'Company mail' });
  const pubView: any = await publicStats('proof-college');
  assert.equal(pubView.seasons[0].placed, 20, 'frozen snapshot');
  assert.equal(pubView.college.name, 'Proof College');
  assert.ok(!JSON.stringify(pubView).includes('Past '), 'no names in public stats');
  await assert.rejects(publicStats("x' OR 1=1"), /Not found/);
  const svg = await publicBadge('proof-college');
  assert.ok(svg.startsWith('<svg') && svg.includes('20 of 38 students placed') && !svg.includes('<script'));
  await assert.rejects(publishStats(head, { season: '2026-27' }), /No batch recorded/);

  // Too small to publish.
  for (let i = 0; i < 10; i++) {
    await run(`INSERT INTO placement_student (college_id, roll_no, name, branch) VALUES ('col-p',$1,$2,'CSE')`, [`N${i}`, `Now ${i}`]);
    await run(`INSERT INTO placement_student_season (college_id, roll_no, season_id, cpi, backlogs) VALUES ('col-p',$1,'2026-27',$2,0)`, [`N${i}`, 6 + (i % 4)]);
  }
  await assert.rejects(publishStats(head, { season: '2026-27' }), new RegExp(`at least ${PUBLIC_MIN}`));
  assert.deepEqual(await publishStats(head, { season: '2025-26', unpublish: true }), { published: false });
  await assert.rejects(publicStats('proof-college'), /Not found/);

  // Drive Room offers are verified at entry.
  invalidateCompanyFacts();
  for (let i = 0; i < 10; i++) for (const s of ['quant', 'logical', 'verbal']) await run(`INSERT INTO placement_skill_level (college_id, roll_no, skill_id, level, score, confidence, evidence, proctored) VALUES ('col-p',$1,$2,3,70,'medium',1,1)`, [`N${i}`, s]);
  const d = await createDrive(head, { dna_id: 'infosys-systems-engineer', drive_date: '2099-01-01', register_by: '2099-01-01' });
  await updateCandidates(head, d.id, { action: 'register', rolls: 'N1 N2' });
  await recordOffers(head, d.id, { rolls: 'N1', ctc_lpa: 3.6 });
  const dv = await run(`SELECT verified_at, proof FROM placement_offer WHERE roll_no = 'N1'`);
  assert.ok(dv.rows[0].verified_at && /Drive Room/.test(dv.rows[0].proof));

  // Brochure: aggregates, last season's verified record, profile.
  await assert.rejects(saveProfile(head, { website: 'http://x' }), /https/);
  await saveProfile(head, { intro: 'NAAC A college', contact_name: 'Dr. TPO', contact_email: 'tpo@college.example', highlights: ['Hackathon winners', ''] });
  const br: any = await brochureData(head);
  assert.equal(br.batch.season, '2026-27');
  assert.equal(br.batch.students, 10);
  assert.equal(br.profile.contact_name, 'Dr. TPO');
  assert.deepEqual(br.profile.highlights, ['Hackathon winners']);
  assert.equal(br.record.season, '2025-26');
  assert.equal(br.record.placed, 21);
  assert.ok(br.recruiters.includes('Infosys') && !br.recruiters.includes('Zoho'), 'unverified-only recruiters stay out');
  assert.ok(br.skills.find((s: any) => s.domain === 'Aptitude')?.good === 10);
  assert.ok(!JSON.stringify(br).includes('Now 1'), 'brochure has no names');

  // Training vendors.
  await assert.rejects(createVendor(head, { name: 'XY Labs', fee: 'lots' }), /rupees/);
  const v = await createVendor(head, { name: 'SkillCo', fee: 400000 });
  const p = await createProgramme(head, { name: 'Super 20', vendor_id: v.vendor_id, season_id: '2025-26' });
  const m = await updateMembers(head, p.programme_id, { rolls: 'P000 P001 P002 P003 P004 P005 P024 P025 P026 P027 GHOST', date: '2025-08-01' });
  assert.equal(m.changed, 10);
  assert.deepEqual(m.not_found, ['GHOST']);
  // Scores before and after joining for 6 members.
  for (const r of ['P000', 'P001', 'P002', 'P003', 'P004', 'P005']) {
    await run(`INSERT INTO placement_skill_evidence (college_id, roll_no, ref, skill_id, attempt_id, test_slug, test_name, score_pct, source, held, taken_at) VALUES ('col-p',$1,$2,'quant',$2,'t','T',40,'exam',false,'2025-07-01')`, [r, `${r}-b`]);
    await run(`INSERT INTO placement_skill_evidence (college_id, roll_no, ref, skill_id, attempt_id, test_slug, test_name, score_pct, source, held, taken_at) VALUES ('col-p',$1,$2,'quant',$2,'t','T',70,'exam',false,'2025-10-01')`, [r, `${r}-a`]);
  }
  const roi: any = await trainingRoi(mgmt);
  const pr = roi.programmes[0];
  assert.equal(pr.skill.students, 6);
  assert.equal(pr.skill.change, 30);
  assert.equal(pr.placement.members, 10);
  assert.equal(pr.placement.members_placed, 6);
  assert.ok(pr.placement.bands.length === 4);
  const vc = roi.vendors[0];
  assert.equal(vc.per_member, 40000);
  assert.equal(vc.per_placed, Math.round(400000 / 6));

  const officerView: any = await listTraining(officer).catch((e) => e);
  assert.ok(officerView instanceof Error || officerView.vendors, 'officer path answers');
  const master = auth('master_trainer');
  const mv: any = await listTraining(master);
  assert.equal(mv.vendors[0].fee, null, 'trainers never see fees');
  assert.equal(mv.can_see_roi, false);
  const vt = auth('vendor_trainer', { vendor_id: 'other-vendor' });
  const vtv: any = await listTraining(vt);
  assert.equal(vtv.programmes.length, 0, 'vendor trainer sees only their own vendor');
  await assert.rejects(updateMembers(vt, p.programme_id, { rolls: 'P006' }), /Programme not found/);
});

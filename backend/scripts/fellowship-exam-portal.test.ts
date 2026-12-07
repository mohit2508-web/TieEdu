/**
 * Fellowship E8d-2: the entry test on TiEEdu Exam. The pure conversion
 * (Exam result → sections, domains, TRACK → track rule), then the whole HQ
 * flow on real SQL (PGlite standing in for PostgreSQL, the real migrations):
 * switch, slot exams, launch, claims, results, integrity, release, score card.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

// ---- PGlite in place of the PostgreSQL pool (module code calls getPool() at use time) ----
const pg = new PGlite();
const wrap = (r: any) => ({ rows: r.rows, rowCount: r.affectedRows ?? r.rows.length });
const run = async (t: string, p?: any[]) => wrap(await pg.query(t, p));
// eslint-disable-next-line @typescript-eslint/no-var-requires
const client = require('../src/db/client');
client.getPool = () => ({ query: run, connect: async () => ({ query: run, release: () => undefined }) });

import { GLA_WEIGHTS, cleanWeights, fellowScoreFromExam, trackFromSections, programmePortal } from '../src/fellowship/examPortal';
import * as portal from '../src/fellowship/examPortal';
import * as testStore from '../src/fellowship/testStore';
import { placeTrack, releaseChecks } from '../src/fellowship/scoring';
import * as migrate from '../src/db/fellowshipMigrate';
import { ensureDriveLaunchTable, ensureDriveProviderTable } from '../src/db/driveBridgeMigrate';
import { decideApproval } from '../src/fellowship/store';

const sec = (key: string, score: number, max: number) => ({ key, title: key, score, max, attempted: max, correct: score, total: max });
const top = (section: string, key: string, score: number, max: number) => ({ section, key, score, max, correct: score, total: max, attempted: max });

test('pure: an Exam result becomes the Fellowship score and the track rule applies', () => {
  const r = fellowScoreFromExam(
    [sec('A', 16, 20), sec('B1', 12, 15), sec('B2', 2.4, 3), sec('C', 14, 20), sec('extra', 1, 1)],
    [top('B1', 'web', 6, 8), top('B1', 'python_ai', 6, 7), top('B2', 'coding', 2.4, 3), top('A', 'quant', 16, 20)],
    GLA_WEIGHTS
  );
  assert.deepEqual(Object.keys(r.sections).sort(), ['A', 'B1', 'B2', 'C']);
  assert.equal(r.sections.A.pct, 80);
  assert.equal(r.sections.B2.pct, 80);
  assert.equal(r.track_score, 0.3 * 80 + 0.2 * 80 + 0.3 * 80 + 0.2 * 70);
  assert.deepEqual(Object.keys(r.domains).sort(), ['coding', 'python_ai', 'web'], 'domains only from B1/B2');
  assert.equal(r.domains.python_ai.pct, 85.71);
  assert.deepEqual(r.unknown_sections, ['extra']);
  assert.equal(trackFromSections(r.sections), r.track_score);
  assert.equal(placeTrack(r).track, 'fde');
  const weak = fellowScoreFromExam([sec('A', 10, 20), sec('B1', 7, 15), sec('B2', 1, 3), sec('C', 10, 20)], [top('B1', 'web', 3, 8), top('B2', 'coding', 1, 3)], GLA_WEIGHTS);
  assert.equal(placeTrack(weak).track, 'standard');
});

test('pure: weights must add up to 100; the switch is off by default; release waits for integrity', () => {
  assert.deepEqual(cleanWeights(undefined), GLA_WEIGHTS);
  assert.match(String(cleanWeights({ A: 50, B1: 20, B2: 30, C: 20 })), /add up to 100/);
  assert.equal(programmePortal({ exam_portal: null }), null);
  assert.equal(programmePortal({ exam_portal: { enabled: false } }), null);
  const base = { attempt_id: 'a', slot_id: 's', status: 'submitted', stored_track: 50, recomputed: 50, coding_pending: false };
  assert.match(releaseChecks([{ ...base, integrity_pending: true }]).blockers.join(' '), /integrity review/);
  assert.deepEqual(releaseChecks([{ ...base, integrity_pending: false }]).blockers, []);
});

test('live: the whole Fellowship flow on TiEEdu Exam', async (t) => {
  // The real migrations, on PGlite.
  await migrate.ensureFellowAccessTable();
  await migrate.ensureFellowAuditTable();
  await migrate.ensureFellowApprovalTable();
  await migrate.ensureFellowTaskTable();
  await migrate.ensureFellowAlertTable();
  await migrate.extendFellowTaskForSteps();
  await migrate.ensureFellowProgrammeTable();
  await migrate.ensureFellowEnrolmentTable();
  await migrate.ensureFellowSlotTables();
  await migrate.ensureFellowItemTables();
  await migrate.ensureFellowTestTables();
  await migrate.ensureFellowExamPortal();
  await ensureDriveProviderTable();
  await ensureDriveLaunchTable();

  await run(`INSERT INTO fellow_programme (programme_id, college_id, slug, cohort_label, advisor_id, created_by) VALUES ('p1','gla','gla-2027','GLA 2027','adv','hq')`);
  await run(`INSERT INTO fellow_slot (slot_id, programme_id, starts_at, room, capacity, created_by) VALUES ('slot-1','p1', NOW() + INTERVAL '1 day', 'Lab 3', 60, 'hq')`);
  const students = [['u1', 'GLA001', 'Riya Singh'], ['u2', 'GLA002', 'Aman Verma'], ['u3', 'GLA003', 'Kabir Das'], ['u4', 'GLA004', 'Absent Ali']];
  for (const [uid, roll, name] of students) {
    await run(`INSERT INTO fellow_enrolment (enrol_id, programme_id, roll_no, name, email, status, user_id, consent_version, consented_at, registered_at) VALUES ($1,'p1',$2,$3,$4,'registered',$5,'v1',NOW(),NOW())`, [`e-${uid}`, roll, name, `${uid}@gla.ac.in`, uid]);
    await run(`INSERT INTO fellow_booking (programme_id, slot_id, enrol_id) VALUES ('p1','slot-1',$1)`, [`e-${uid}`]);
  }
  await run(`INSERT INTO drive_provider (code, name, base_url, launch_url, secret_env_prefix) VALUES ('tieedu_exam','TiEEdu Exam','https://exam.tieedu.in','https://exam.tieedu.in/sso/tieedu','BRIDGE_TIEEDU_EXAM')`);

  const actor = (userId: string, perms: string[]): any => ({ userId, email: `${userId}@tieedu.in`, grants: [], roles: [], permissions: new Set(perms), collegeScope: null, tracks: null });
  const lead = actor('lead', ['hq.results.manage', 'hq.programme.manage', 'hq.colleges.read']);
  const head = actor('head', ['hq.assessment.approve', 'hq.results.manage', 'hq.colleges.read']);
  const user = (id: string): any => ({ id, email: `${id}@gla.ac.in`, name: id, role: 'student' });

  await t.test('the switch: off by default, then on; slots name their exam', async () => {
    assert.equal((await testStore.testStatus(user('u1'), 'gla-2027')).exam_portal, false);
    await assert.rejects(portal.setProgrammeExamPortal(lead, 'p1', { enabled: true, weights: { A: 40, B1: 20, B2: 30, C: 20 } }), /add up to 100/);
    await portal.setProgrammeExamPortal(lead, 'p1', { enabled: true });
    const st = await testStore.testStatus(user('u1'), 'gla-2027');
    assert.equal(st.state, 'waiting', 'no exam for the slot yet');
    await portal.setSlotSitting(lead, 'p1', 'slot-1', 'sitting-gla-slot1');
    assert.equal((await testStore.testStatus(user('u1'), 'gla-2027')).state, 'ready');
    await assert.rejects(testStore.startAttempt(user('u1'), 'gla-2027'), /runs on TiEEdu Exam/);
    await assert.rejects(testStore.startSlot(lead, 'p1', 'slot-1', testStore.ROOM_CHECKLIST), /invigilator starts the slot/);
    const room = await testStore.controlRoom(lead, 'p1', 'slot-1');
    assert.equal(room.slots[0].exam_control_room, 'https://exam.tieedu.in/ops/sittings/sitting-gla-slot1/live');
  });

  await t.test('launch: a one-time link and tieedu.in-signed claims for the slot', async () => {
    const out = await portal.launchExam(user('u1'), 'gla-2027', 'https://tieedu.in');
    assert.match(out.launch_url, /^https:\/\/exam\.tieedu\.in\/sso\/tieedu\?lt=/);
    const l = (await run(`SELECT * FROM drive_launch WHERE user_id='u1'`)).rows[0];
    assert.equal(l.drive_id, '__fellowship__');
    assert.equal(l.test_id, 'slot-1');
    assert.equal(l.provider_exam_id, 'sitting-gla-slot1');
    const claims = await portal.fellowshipClaims(l);
    assert.equal(claims?.roll_no, 'GLA001');
    assert.equal(claims?.email, 'u1@gla.ac.in');
    await assert.rejects(portal.launchExam(user('nobody'), 'gla-2027', 'https://tieedu.in'), /Register/);
  });

  const full = { sections: [sec('A', 16, 20), sec('B1', 12, 15), sec('B2', 2.4, 3), sec('C', 14, 20)], topics: [top('B1', 'web', 6, 8), top('B1', 'python_ai', 6, 7), top('B2', 'coding', 2.4, 3)] };
  await t.test('results: started → in progress; completed → scored; release waits for the integrity verdict', async () => {
    assert.equal((await portal.applyFellowshipEvent('attempt.started', 'u1', 'slot-1', 'ex-1', { started_at: new Date().toISOString() })).status, 'processed');
    assert.equal((await testStore.testStatus(user('u1'), 'gla-2027')).state, 'in_progress', 'not submitted by the HQ clock');
    await assert.rejects(portal.setSlotSitting(lead, 'p1', 'slot-1', 'sitting-other'), /started/);
    const att = (await run(`SELECT attempt_id FROM fellow_attempt WHERE exam_attempt_id='ex-1'`)).rows[0].attempt_id;
    await assert.rejects(testStore.grantExtraTime(lead, 'p1', att, 5, 'Power cut'), /control room/);
    assert.match((await testStore.resultsSummary(lead, 'p1')).blockers.join(' '), /in progress/);

    await portal.applyFellowshipEvent('attempt.completed', 'u1', 'slot-1', 'ex-1', { ...full, submitted_at: new Date().toISOString(), violations: { warnings: 0, flagged: false, submit_reason: 'candidate' } });
    assert.equal((await portal.applyFellowshipEvent('attempt.completed', 'u1', 'slot-1', 'ex-1', { ...full })).status, 'processed', 'a repeat is harmless');
    const score = (await run(`SELECT track_score, domains FROM fellow_score WHERE attempt_id=$1`, [att])).rows[0];
    assert.equal(Number(score.track_score), 78);
    const summary = await testStore.resultsSummary(lead, 'p1');
    assert.match(summary.blockers.join(' '), /integrity review/);
    await portal.applyFellowshipEvent('attempt.reviewed', 'u1', 'slot-1', 'ex-1', { verdict: 'clear' });
  });

  await t.test('re-sits: a warning-limit submit, or an integrity verdict of invalid', async () => {
    await portal.applyFellowshipEvent('attempt.started', 'u2', 'slot-1', 'ex-2', {});
    await portal.applyFellowshipEvent('attempt.completed', 'u2', 'slot-1', 'ex-2', { ...full, violations: { warnings: 3, flagged: true, submit_reason: 'strike_limit' } });
    await portal.applyFellowshipEvent('attempt.reviewed', 'u2', 'slot-1', 'ex-2', { verdict: 'clear' });
    await portal.applyFellowshipEvent('attempt.started', 'u3', 'slot-1', 'ex-3', {});
    await portal.applyFellowshipEvent('attempt.completed', 'u3', 'slot-1', 'ex-3', { ...full, violations: { warnings: 0, flagged: false, submit_reason: 'candidate' } });
    await portal.applyFellowshipEvent('attempt.reviewed', 'u3', 'slot-1', 'ex-3', { verdict: 'invalid' });
    const rows = (await run(`SELECT exam_attempt_id, resit_required, integrity FROM fellow_attempt ORDER BY exam_attempt_id`)).rows;
    assert.deepEqual(rows.map((r: any) => [r.exam_attempt_id, r.resit_required, r.integrity]), [['ex-1', false, 'clear'], ['ex-2', true, 'clear'], ['ex-3', true, 'invalid']]);
    // An appeal on TiEEdu Exam clears ex-3 before release: the re-sit goes away.
    await portal.applyFellowshipEvent('attempt.review_changed', 'u3', 'slot-1', 'ex-3', { verdict: 'clear' });
    assert.equal((await run(`SELECT resit_required FROM fellow_attempt WHERE exam_attempt_id='ex-3'`)).rows[0].resit_required, false);
    await portal.applyFellowshipEvent('attempt.reviewed', 'u3', 'slot-1', 'ex-3', { verdict: 'invalid' });
    // A second live attempt for the same student is refused (void first for a re-sit).
    assert.equal((await portal.applyFellowshipEvent('attempt.started', 'u1', 'slot-1', 'ex-9', {})).status, 'failed');
  });

  await t.test('release: two people; tracks placed; absent and re-sit rules unchanged; score card', async () => {
    const summary = await testStore.resultsSummary(lead, 'p1');
    assert.deepEqual(summary.blockers, [], summary.blockers.join(' '));
    const { approval_id } = await testStore.requestRelease(lead, 'p1', 'Entry test done on TiEEdu Exam');
    await assert.rejects(decideApproval(lead, approval_id, 'approve', null), /./, 'not the person who asked');
    await decideApproval(head, approval_id, 'approve', 'Checked');
    const pl = new Map((await run(`SELECT enrol_id, track, basis, reasons FROM fellow_placement`)).rows.map((r: any) => [r.enrol_id, r]));
    assert.equal(pl.get('e-u1').track, 'fde');
    assert.equal(pl.get('e-u2').basis, 'resit_pending');
    assert.match(JSON.stringify(pl.get('e-u2').reasons), /3 secure-mode warnings/);
    assert.match(JSON.stringify(pl.get('e-u3').reasons), /integrity review found this attempt invalid/);
    assert.equal(pl.get('e-u4').basis, 'absent');
    const card = await testStore.myResult(user('u1'), 'gla-2027');
    assert.equal(card.track, 'fde');
    assert.equal(card.track_score, 78);
    assert.equal((card.domains as any).python_ai.pct, 85.71);
    // After release, a late result is refused and recorded.
    assert.equal((await portal.applyFellowshipEvent('attempt.completed', 'u1', 'slot-1', 'ex-1', full)).status, 'failed');
  });
});

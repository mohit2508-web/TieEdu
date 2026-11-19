/**
 * Fellowship HQ phase 1 — pure rule tests (FELLOWSHIP_PORTAL_PLAN.md §4.3, §4.4).
 * Checklist dates, gates, lab audit verdicts, roll-list parsing and diff, booking rules.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CHECKLIST,
  CONSENT_TEXT,
  bookingBlocker,
  canCreateSlots,
  diffRoll,
  evaluateLabAudit,
  parseRollList,
  stageGate,
  stepDueAt,
  stepTemplate,
  type StepState,
} from '../src/fellowship/programme';
import { checkClaims } from '../src/fellowship/claims';
import { ALL_HQ_PERMISSIONS, HQ_ROLE_PERMISSIONS, expandHqGrant, hqCan } from '../src/fellowship/permissions';

// ---------------------------------------------------------------------------
// Checklist and gates
// ---------------------------------------------------------------------------

test('checklist keys are unique and every step explains itself', () => {
  assert.equal(new Set(CHECKLIST.map((s) => s.key)).size, CHECKLIST.length);
  for (const s of CHECKLIST) assert.ok(s.help.length > 20, s.key);
});

test('due dates count back from the test date, end of day IST', () => {
  const mou = stepDueAt(stepTemplate('mou_signed')!, '2027-01-20', null)!;
  assert.equal(mou.toISOString(), '2026-12-09T18:29:00.000Z'); // 42 days before, 23:59 IST
  assert.equal(stepDueAt(stepTemplate('mentors_assigned')!, '2027-01-20', null), null); // lab date unknown
  assert.ok(stepDueAt(stepTemplate('mentors_assigned')!, '2027-01-20', '2027-02-08'));
});

test('slots need a passed lab audit and a roll list', () => {
  assert.deepEqual(canCreateSlots({}).missing, ['Lab audit passed', 'Roll list imported']);
  assert.ok(canCreateSlots({ lab_audit: true, roll_list: true }).ok);
});

test('stages move one step at a time and each step has its gate', () => {
  const all: StepState = Object.fromEntries(CHECKLIST.map((s) => [s.key, true]));
  assert.ok(!stageGate('setup', 'testing', all).ok, 'cannot skip');
  assert.ok(!stageGate('enrolment', 'setup', all).ok, 'cannot go back');
  assert.match(stageGate('setup', 'enrolment', {}).missing.join(), /MoU/);
  assert.ok(stageGate('setup', 'enrolment', { mou_signed: true, roll_list: true }).ok);
  const t = stageGate('enrolment', 'testing', { lab_audit: true, slots_published: true, staff_named: true });
  assert.ok(!t.ok);
  assert.deepEqual(t.missing, ['Load test passed at 1.5x slot size', 'Dry-run test with staff accounts']);
  assert.ok(!stageGate('testing', 'lab', { test_held: true, mentors_assigned: true }).ok, 'lab needs frozen content');
  assert.ok(stageGate('testing', 'lab', { test_held: true, mentors_assigned: true, content_frozen: true }).ok);
  assert.ok(stageGate('lab', 'cancelled', {}).ok);
  assert.ok(!stageGate('completed', 'cancelled', all).ok);
});

// ---------------------------------------------------------------------------
// Lab audit
// ---------------------------------------------------------------------------

test('a good lab passes and counts working machines, not seats', () => {
  const v = evaluateLabAudit({ rooms: [{ name: 'Lab A', seats: 60, working_machines: 58 }, { name: 'Lab B', seats: 60, working_machines: 60 }], bandwidth_mbps: 100, power_backup: true, invigilators: 4 });
  assert.ok(v.pass, v.reasons.join());
  assert.equal(v.usable_seats, 118);
});

test('every failing rule is named', () => {
  const v = evaluateLabAudit({ rooms: [{ name: 'Lab A', seats: 120, working_machines: 120 }], bandwidth_mbps: 30, power_backup: false, invigilators: 2 });
  assert.ok(!v.pass);
  assert.equal(v.reasons.length, 3);
  assert.match(v.reasons.join(' '), /60 Mbps/);
  assert.match(v.reasons.join(' '), /Power backup/);
  assert.match(v.reasons.join(' '), /4 invigilators/);
});

test('bad rooms fail clearly', () => {
  assert.ok(!evaluateLabAudit({ rooms: [], bandwidth_mbps: 100, power_backup: true, invigilators: 1 }).pass);
  const v = evaluateLabAudit({ rooms: [{ name: 'A', seats: 10, working_machines: 12 }, { name: 'a', seats: 10, working_machines: 10 }], bandwidth_mbps: 100, power_backup: true, invigilators: 1 });
  assert.match(v.reasons.join(' '), /unique/);
  assert.match(v.reasons.join(' '), /more working machines than seats/);
});

// ---------------------------------------------------------------------------
// Roll list
// ---------------------------------------------------------------------------

const CSV = [
  'Roll No,Name,Email,Course,Batch,Placed',
  '2115000101,Asha Verma,asha@gla.ac.in,B.Tech CSE,2027,N',
  '2115000102, Ravi  Kumar ,RAVI@gla.ac.in,b.tech cse,2027,Y',
  '2115000101,Duplicate,dup@gla.ac.in,B.Tech CSE,2027,N',
  ',No Roll,x@gla.ac.in,B.Tech CSE,2027,N',
  '2115000104,Bad Mail,not-an-email,B.Tech CSE,2027,',
  '2115000105,Other Branch,o@gla.ac.in,MBA,2027,',
  '2115000106,Same Mail,asha@gla.ac.in,B.Tech CSE,2027,',
  '',
].join('\n');

test('roll list: good rows parsed and normalised, every bad row reported', () => {
  const r = parseRollList(CSV, ['B.Tech CSE']);
  assert.deepEqual(r.rows.map((x) => x.roll_no), ['2115000101', '2115000102']);
  assert.equal(r.rows[1].name, 'Ravi Kumar');
  assert.equal(r.rows[1].email, 'ravi@gla.ac.in');
  assert.equal(r.rows[1].branch, 'B.TECH CSE');
  assert.equal(r.rows[1].placed, true);
  const problems = r.issues.map((i) => i.problem).join(' | ');
  assert.match(problems, /Duplicate roll number \(also on line 2\)/);
  assert.match(problems, /Roll number is missing/);
  assert.match(problems, /not a valid email/);
  assert.match(problems, /Branch "MBA"/);
  assert.match(problems, /Duplicate email/);
  assert.equal(r.issues.length, 5);
});

test('roll list: tab-separated GLA-style headers work, missing headers are refused', () => {
  const tsv = 'Roll No.\tName\tEmail\tCourse\n2115000201\tMeera\tm@gla.ac.in\tB.Tech ECE\n';
  const r = parseRollList(tsv, null);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].branch, 'B.TECH ECE');
  const bad = parseRollList('Student,Mail\nA,b@c.d\n', null);
  assert.equal(bad.rows.length, 0);
  assert.match(bad.issues[0].problem, /Roll No/);
});

test('roll diff: create, update, unchanged, missing; blanks never erase; registered emails are protected', () => {
  const existing = [
    { roll_no: 'A1', name: 'Old Name', email: 'a1@x.in', branch: 'CSE', batch: '2027', placed: null, registered: false },
    { roll_no: 'A2', name: 'Same', email: 'a2@x.in', branch: 'CSE', batch: '2027', placed: false, registered: false },
    { roll_no: 'A3', name: 'Registered', email: 'a3@x.in', branch: 'CSE', batch: '2027', placed: null, registered: true },
    { roll_no: 'A4', name: 'Gone', email: null, branch: 'CSE', batch: null, placed: null, registered: false },
  ];
  const d = diffRoll(existing, [
    { roll_no: 'A1', name: 'New Name', email: 'a1@x.in', branch: 'CSE', batch: null, placed: null },
    { roll_no: 'A2', name: 'Same', email: 'a2@x.in', branch: 'CSE', batch: '2027', placed: false },
    { roll_no: 'A3', name: 'Registered', email: 'changed@x.in', branch: 'CSE', batch: '2027', placed: null },
    { roll_no: 'A5', name: 'New', email: null, branch: 'CSE', batch: null, placed: null },
  ]);
  assert.deepEqual(d.create.map((r) => r.roll_no), ['A5']);
  assert.deepEqual(d.update, [{ roll_no: 'A1', changes: { name: { from: 'Old Name', to: 'New Name' } } }]);
  assert.equal(d.unchanged, 2);
  assert.deepEqual(d.missing, ['A4']);
  assert.equal(d.conflicts.length, 1);
  assert.equal(d.conflicts[0].roll_no, 'A3');
});

// ---------------------------------------------------------------------------
// Booking and consent
// ---------------------------------------------------------------------------

test('booking closes 24 hours before, and full or closed slots refuse', () => {
  const now = new Date('2027-01-10T10:00:00Z');
  const in2d = new Date(now.getTime() + 48 * 3_600_000);
  const in20h = new Date(now.getTime() + 20 * 3_600_000);
  assert.equal(bookingBlocker({ starts_at: in2d, status: 'open', capacity: 10, booked: 9 }, now), null);
  assert.match(bookingBlocker({ starts_at: in2d, status: 'open', capacity: 10, booked: 10 }, now)!, /full/);
  assert.match(bookingBlocker({ starts_at: in20h, status: 'open', capacity: 10, booked: 0 }, now)!, /24 hours/);
  assert.match(bookingBlocker({ starts_at: in2d, status: 'closed', capacity: 10, booked: 0 }, now)!, /not open/);
});

test('consent text passes the claims checker and says outcomes are not promised', () => {
  const r = checkClaims(CONSENT_TEXT.join(' '));
  assert.notEqual(r.status, 'blocked', JSON.stringify(r.blocked));
  assert.match(CONSENT_TEXT.join(' '), /does not promise a job/);
});

// ---------------------------------------------------------------------------
// Phase 1 permissions
// ---------------------------------------------------------------------------

test('phase 1 permissions: advisors run programmes, viewers only read, writers never see students', () => {
  for (const p of ['hq.colleges.read', 'hq.colleges.write', 'hq.programme.manage', 'hq.enrol.read', 'hq.enrol.verify']) assert.ok(ALL_HQ_PERMISSIONS.includes(p), p);
  const ca = expandHqGrant({ role: 'college_advisor' });
  assert.ok(hqCan(ca, 'hq.programme.manage') && hqCan(ca, 'hq.enrol.verify'));
  assert.ok(!hqCan(ca, 'hq.colleges.write'), 'only the programme head creates programmes');
  const viewer = expandHqGrant({ role: 'viewer' });
  assert.ok(hqCan(viewer, 'hq.colleges.read') && !hqCan(viewer, 'hq.enrol.read'));
  for (const r of ['item_writer', 'item_reviewer', 'content_editor', 'mentor', 'ta', 'sales_exec'] as const) {
    assert.ok(!HQ_ROLE_PERMISSIONS[r].includes('hq.enrol.read'), r);
  }
});

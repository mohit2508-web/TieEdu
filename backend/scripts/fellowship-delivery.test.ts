/**
 * Fellowship HQ phase 3 — delivery rule tests.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BAR,
  absenceStreak,
  attendancePct,
  barProgress,
  creditedHours,
  formPods,
  ipAllowed,
  istDay,
  labDays,
  lowRecentAttendance,
  qrToken,
  remapAllowed,
  verifyQr,
} from '../src/fellowship/delivery';
import { expandHqGrant, hqCan } from '../src/fellowship/permissions';

test('lab days are Monday to Saturday, minus holidays, never past the lab end', () => {
  // 2027-02-08 is a Monday.
  const d = labDays('2027-02-08', '2027-02-16', ['2027-02-10'], '2027-03-01');
  assert.deepEqual(d, ['2027-02-08', '2027-02-09', '2027-02-11', '2027-02-12', '2027-02-13', '2027-02-15', '2027-02-16']);
  assert.deepEqual(labDays(null, null, [], '2027-03-01'), []);
  assert.equal(labDays('2027-02-08', null, [], '2027-02-09').length, 2, 'until today when no end');
});

test('attendance excludes approved absences; streak stops at a present or excused day', () => {
  const days = ['d1', 'd2', 'd3', 'd4', 'd5'];
  assert.equal(attendancePct(days, new Set(['d1', 'd2', 'd3']), new Set()), 60);
  assert.equal(attendancePct(days, new Set(['d1', 'd2', 'd3']), new Set(['d4', 'd5'])), 100);
  assert.equal(attendancePct([], new Set(), new Set()), 100);
  assert.equal(absenceStreak(days, new Set(['d1', 'd2']), new Set(), 'd5'), 3);
  assert.equal(absenceStreak(days, new Set(['d1', 'd2']), new Set(['d4']), 'd5'), 1);
  assert.equal(absenceStreak(days, new Set(['d5']), new Set(), 'd5'), 0);
});

test('credited hours: capped at 5.5, half without a log, zero without check-out', () => {
  const t = (h: number) => new Date(Date.UTC(2027, 1, 8, h, 0));
  assert.equal(creditedHours(t(3), t(10), true), 5.5);
  assert.equal(creditedHours(t(3), t(7), true), 4);
  assert.equal(creditedHours(t(3), t(7), false), 2);
  assert.equal(creditedHours(t(3), null, true), 0);
  assert.equal(creditedHours(t(7), t(3), true), 0);
});

test('bar progress: 450 hours and 80% attendance, and whether 450 is still reachable', () => {
  assert.deepEqual([BAR.hours, BAR.attendance_pct], [450, 80]);
  const ok = barProgress(400, 90, 10);
  assert.ok(ok.on_track && ok.hours_reachable && ok.hours_left === 50);
  const lost = barProgress(100, 95, 20);
  assert.ok(!lost.hours_reachable && !lost.on_track, '20 days × 5.5 = 110 h cannot reach 450 from 100');
  assert.ok(!barProgress(400, 70, 10).on_track, 'attendance under 80');
});

test('pods: 10 or fewer per pod, within a track, strong and weak students spread across pods', () => {
  const students = Array.from({ length: 25 }, (_, i) => ({ enrol_id: `s${String(i).padStart(2, '0')}`, track: i < 23 ? 'standard' : 'fde', branch: i % 2 ? 'CSE' : 'ECE', score: 100 - i }));
  const pods = formPods(students);
  const std = pods.filter((p) => p.track === 'standard');
  assert.equal(std.length, 3);
  assert.ok(std.every((p) => p.members.length <= 10));
  assert.equal(std.reduce((a, p) => a + p.members.length, 0), 23);
  assert.deepEqual(pods.filter((p) => p.track === 'fde').map((p) => p.members.length), [2]);
  const score = new Map(students.map((s) => [s.enrol_id, s.score]));
  const means = std.map((p) => p.members.reduce((a, m) => a + score.get(m)!, 0) / p.members.length);
  assert.ok(Math.max(...means) - Math.min(...means) < 5, `pod averages close: ${means}`);
  assert.equal(new Set(pods.flatMap((p) => p.members)).size, 25, 'everyone exactly once');
});

test('QR codes: valid now and one minute later, not two; tied to the programme and the kind', () => {
  const now = new Date('2027-02-08T04:00:30Z');
  const tok = qrToken('secret', 'prog-1', 'in', now);
  assert.ok(verifyQr('secret', 'prog-1', tok, now).ok);
  assert.ok(verifyQr('secret', 'prog-1', tok, new Date(now.getTime() + 60_000)).ok);
  assert.match(verifyQr('secret', 'prog-1', tok, new Date(now.getTime() + 120_000)).reason!, /expired/);
  assert.match(verifyQr('secret', 'prog-2', tok, now).reason!, /not valid/);
  assert.equal(verifyQr('secret', 'prog-1', qrToken('secret', 'prog-1', 'out', now), now).kind, 'out');
  const forged = tok.replace(/^in\./, 'out.');
  assert.ok(!verifyQr('secret', 'prog-1', forged, now).ok, 'changing the kind breaks the signature');
  assert.match(verifyQr('secret', 'prog-1', 'hello', now).reason!, /not a Fellowship/);
  assert.match(verifyQr('secret', 'prog-1', qrToken('secret', 'prog-1', 'in', new Date(now.getTime() + 120_000)), now).reason!, /expired/, 'future codes refused');
});

test('lab network check', () => {
  assert.ok(ipAllowed('49.36.1.2', []));
  assert.ok(ipAllowed('10.20.4.5', ['10.20.']));
  assert.ok(ipAllowed('::ffff:10.20.4.5', ['10.20.']));
  assert.ok(!ipAllowed('49.36.1.2', ['10.20.', '172.16.']));
});

test('track moves: one step at a time', () => {
  assert.equal(remapAllowed('development', 'standard'), null);
  assert.match(remapAllowed('fde', 'standard')!, /one track/);
  assert.match(remapAllowed('standard', 'standard')!, /already/);
  assert.match(remapAllowed('x', 'standard')!, /Unknown/);
});

test('low recent attendance needs at least 6 lab days and under 60% over the last 12', () => {
  const days = Array.from({ length: 14 }, (_, i) => `2027-02-${String(i + 1).padStart(2, '0')}`);
  const present = new Set(days.slice(0, 8));
  const r = lowRecentAttendance(days, present, new Set(), '2027-02-14');
  assert.equal(r.low, true);
  assert.ok(r.pct < 60);
  assert.equal(lowRecentAttendance(days.slice(0, 4), new Set(), new Set(), '2027-02-04').low, false, 'too early to judge');
});

test('IST day boundary', () => {
  assert.equal(istDay(new Date('2027-02-08T18:29:00Z')), '2027-02-08');
  assert.equal(istDay(new Date('2027-02-08T18:31:00Z')), '2027-02-09');
});

test('phase 3 permissions: mentors approve absences and propose moves; only track leads approve moves; TAs read', () => {
  const mentor = expandHqGrant({ role: 'mentor' });
  const ta = expandHqGrant({ role: 'ta' });
  const lead = expandHqGrant({ role: 'track_lead' });
  const ca = expandHqGrant({ role: 'college_advisor' });
  assert.ok(hqCan(mentor, 'hq.absence.approve') && hqCan(mentor, 'hq.remap.propose') && !hqCan(mentor, 'hq.remap.approve') && !hqCan(mentor, 'hq.delivery.manage'));
  assert.ok(hqCan(ta, 'hq.delivery.read') && !hqCan(ta, 'hq.absence.approve'));
  assert.ok(hqCan(lead, 'hq.remap.approve'));
  assert.ok(hqCan(ca, 'hq.delivery.manage') && !hqCan(ca, 'hq.remap.approve'), 'the College Advisor cannot approve their own proposals');
});

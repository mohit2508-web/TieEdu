/**
 * Fellowship HQ phase 6 — certification and demand rule tests.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { BarInput, addMonths, batchPreview, checkBar, deployCheck, evidenceKey, extensionBlocker, gradeFor, layerState, renewBlocker, renewedUntil } from '../src/fellowship/certify';
import { contactShared, demoSlots, interviewMoveError, isStale, outcomeTotals, stageMoveError, validateOutcome } from '../src/fellowship/demand';
import { expandHqGrant, hqCan } from '../src/fellowship/permissions';
import { APPROVAL_KINDS } from '../src/fellowship/rules';

const agents = (score = 80, passed = true) => [
  { key: 'D1', title: 'Customer agent', score, passed, source: 'harness' as const },
  { key: 'D2', title: 'HR agent', score, passed, source: 'harness' as const },
  { key: 'D3', title: 'Tally agent', score, passed, source: 'mentor' as const },
];
const good = (o: Partial<BarInput> = {}): BarInput => ({
  track: 'development',
  attendance_pct: 90,
  hours: 470,
  milestones_total: 8,
  milestone_scores: [70, 72, 75, 68, 80, 74, 71, 78],
  capstone: { score: 75, title: 'Clinic booking agent', url: 'https://github.com/x/y' },
  final_viva: 15,
  integrity_confirmed: false,
  practical: { score: 72 },
  agents: agents(),
  lab_over: true,
  ...o,
});
const state = (r: ReturnType<typeof checkBar>, n: number) => r.conditions.find((k) => k.n === n)!.state;

test('the bar: all seven conditions met gives a certificate and a grade', () => {
  const r = checkBar(good());
  assert.equal(r.conditions.length, 7);
  assert.ok(r.eligible, JSON.stringify(r.failing));
  assert.equal(r.grade, 'merit');
  assert.equal(r.milestone_avg, 73.5);
});

test('each condition fails on its own', () => {
  assert.deepEqual(checkBar(good({ attendance_pct: 79 })).failing, [1]);
  assert.deepEqual(checkBar(good({ hours: 449.9 })).failing, [2]);
  assert.deepEqual(checkBar(good({ milestone_scores: [50, 50, 60, 60, 55, 60, 58, 60] })).failing, [3]);
  assert.deepEqual(checkBar(good({ capstone: { score: 64, title: 't', url: 'https://x' } })).failing, [4]);
  assert.deepEqual(checkBar(good({ final_viva: 11 })).failing, [5]);
  assert.deepEqual(checkBar(good({ integrity_confirmed: true })).failing, [6]);
  assert.deepEqual(checkBar(good({ practical: { score: 59 } })).failing, [7]);
  assert.deepEqual(checkBar(good({ agents: [...agents().slice(0, 2), { key: 'D3', title: 't', score: 60, passed: false, source: 'mentor' }] })).failing, [7]);
});

test('during the lab, unfinished conditions are pending, not failed', () => {
  const r = checkBar(good({ lab_over: false, hours: 200, attendance_pct: 70, milestone_scores: [70, 72], capstone: null, final_viva: null, practical: null, agents: agents(0, false).map((a) => ({ ...a, score: null, source: null })) }));
  assert.equal(r.eligible, false);
  assert.deepEqual(r.failing, []);
  for (const n of [1, 2, 3, 4, 5, 7]) assert.equal(state(r, n), 'pending', `condition ${n}`);
  assert.equal(state(r, 6), 'met');
});

test('a missing milestone counts and every milestone must be released', () => {
  assert.equal(state(checkBar(good({ milestone_scores: [70, 72, 75, 68, 80, 74, 71] })), 3), 'pending');
  assert.equal(checkBar(good({ milestone_scores: [70, 72, 75, 68, 80, 74, 71, 0] })).milestone_avg, 63.8);
  assert.equal(state(checkBar(good({ milestones_total: 0, milestone_scores: [] })), 3), 'pending');
});

test('grades: distinction needs every agent at 85+', () => {
  assert.equal(gradeFor(85, 85, agents(90)), 'distinction');
  assert.equal(gradeFor(85, 85, agents(84)), 'merit');
  assert.equal(gradeFor(69, 90, agents(90)), 'pass');
});

test('the evidence key changes when anything printed on the certificate changes', () => {
  const base = { track: 'development', grade: 'merit' as const, milestone_avg: 73.5, hours: 470.2, capstone: 75, agents: agents() };
  assert.equal(evidenceKey(base), evidenceKey({ ...base, hours: 470.9 }), 'fractions of an hour are not printed');
  assert.notEqual(evidenceKey(base), evidenceKey({ ...base, capstone: 76 }));
  assert.notEqual(evidenceKey(base), evidenceKey({ ...base, agents: agents(81) }));
});

test('batch preview: counts, per-student flags, college outlier', () => {
  const rows = [
    { enrol_id: 'a', track: 'development', grade: 'merit' as const, milestone_avg: 92, hours: 480, attendance_pct: 95, final_viva: 12 },
    { enrol_id: 'b', track: 'standard', grade: 'pass' as const, milestone_avg: 65, hours: 452, attendance_pct: 80.5, final_viva: 16 },
  ];
  const p = batchPreview(rows, 2, 50);
  assert.deepEqual(p.by_track, { development: 1, standard: 1 });
  assert.equal(p.flags.length, 2);
  assert.match(p.college_outlier!, /100%/);
  assert.equal(batchPreview(rows, 4, 55).college_outlier, null);
});

test('agent layer: 12 months, renewal window, evidence age', () => {
  const now = new Date('2027-06-01T00:00:00Z');
  const until = new Date('2027-07-01T00:00:00Z');
  assert.equal(layerState(new Date('2027-12-01T00:00:00Z'), now), 'valid');
  assert.equal(layerState(until, now), 'renewal_due');
  assert.equal(layerState(until, new Date('2027-07-02T00:00:00Z')), 'expired');
  assert.match(renewBlocker(new Date('2027-12-01T00:00:00Z'), [], now)!, /opens/);
  const fresh = [{ key: 'D1', at: new Date('2027-05-20T00:00:00Z') }, { key: 'D2', at: new Date('2027-05-01T00:00:00Z') }];
  assert.equal(renewBlocker(until, fresh, now), null);
  assert.match(renewBlocker(until, [...fresh, { key: 'D3', at: new Date('2027-01-01T00:00:00Z') }], now)!, /D3/);
  assert.equal(renewedUntil(until, now).toISOString(), addMonths(until, 12).toISOString(), 'early renewal extends from expiry');
  assert.equal(renewedUntil(until, new Date('2027-08-01T00:00:00Z')).toISOString(), '2028-08-01T00:00:00.000Z', 'late renewal extends from today');
});

test('90-day deployment check', () => {
  const issued = new Date('2027-01-01T00:00:00Z');
  const at = (d: string) => new Date(d);
  assert.equal(deployCheck(issued, [{ key: 'D1', at: null }], at('2027-02-01')), 'not_due');
  assert.equal(deployCheck(issued, [{ key: 'D1', at: null }], at('2027-04-15')), 'due');
  assert.equal(deployCheck(issued, [{ key: 'D1', at: null }], at('2027-06-01')), 'missed');
  assert.equal(deployCheck(issued, [{ key: 'D1', at: at('2027-03-25') }], at('2027-04-15')), 'passed');
  assert.equal(deployCheck(issued, [{ key: 'D1', at: at('2027-01-20') }], at('2027-04-15')), 'due', 'a pass before day 80 is not the 90-day check');
});

test('extension rounds: after the lab, once, not for integrity or attendance', () => {
  assert.match(extensionBlocker(checkBar(good({ capstone: null })), false, false)!, /after the last lab day/);
  assert.equal(extensionBlocker(checkBar(good({ capstone: null })), true, false), null);
  assert.match(extensionBlocker(checkBar(good({ capstone: null })), true, true)!, /one extension/);
  assert.match(extensionBlocker(checkBar(good({ integrity_confirmed: true })), true, false)!, /integrity/);
  assert.match(extensionBlocker(checkBar(good({ attendance_pct: 70 })), true, false)!, /Attendance/);
  assert.match(extensionBlocker(checkBar(good()), true, false)!, /already meets/);
});

test('employer pipeline: one step free, skipping needs a reason, hiring needs a verified recruiter', () => {
  assert.equal(stageMoveError('lead', 'contacted', false, ''), null);
  assert.match(stageMoveError('lead', 'interested', false, '')!, /reason/);
  assert.equal(stageMoveError('lead', 'interested', false, 'Met at a job fair'), null);
  assert.match(stageMoveError('interested', 'mou', false, '')!, /verified/);
  assert.equal(stageMoveError('interested', 'mou', true, ''), null);
  assert.match(stageMoveError('active', 'lost', true, '')!, /why/);
  assert.ok(isStale(new Date('2027-01-01'), 'lead', new Date('2027-01-20')));
  assert.ok(!isStale(new Date('2027-01-01'), 'lost', new Date('2027-03-20')));
});

test('interviews: only the student accepts; contact shared only after yes', () => {
  assert.match(interviewMoveError('requested', 'accepted', 'staff')!, /Only the student/);
  assert.equal(interviewMoveError('requested', 'accepted', 'student'), null);
  assert.match(interviewMoveError('declined', 'accepted', 'student')!, /cannot/);
  assert.match(interviewMoveError('accepted', 'done', 'student')!, /partnerships/);
  assert.equal(contactShared('requested'), false);
  assert.equal(contactShared('declined'), false);
  assert.equal(contactShared('accepted'), true);
  assert.equal(demoSlots(new Date('2027-03-01T04:30:00Z'), 3, 15)[2].toISOString(), '2027-03-01T05:00:00.000Z');
});

test('outcomes: bands not salaries, gigs need a value, nothing in the future', () => {
  const today = new Date('2027-05-01T00:00:00Z');
  assert.equal(validateOutcome({ kind: 'offer', employer_name: 'Acme', ctc_band: '5_8', occurred_on: '2027-04-20' }, today), null);
  assert.match(validateOutcome({ kind: 'offer', employer_name: 'Acme', occurred_on: '2027-04-20' }, today)!, /band/);
  assert.match(validateOutcome({ kind: 'gig', employer_name: 'Shop', occurred_on: '2027-04-20' }, today)!, /value/);
  assert.match(validateOutcome({ kind: 'interview', employer_name: 'Acme', ctc_band: '5_8', occurred_on: '2027-04-20' }, today)!, /only for offers/);
  assert.match(validateOutcome({ kind: 'joined', employer_name: 'Acme', ctc_band: '5_8', occurred_on: '2027-06-20' }, today)!, /future/);
  assert.match(validateOutcome({ kind: 'placed', employer_name: 'Acme', occurred_on: '2027-04-20' }, today)!, /Choose/);
});

test('outcome totals: confirmed only, students not events, small numbers hidden in public', () => {
  const rows = [
    ...['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ enrol_id: id, kind: 'interview' as const, ctc_band: null, gig_value_inr: null, confirmed: true })),
    { enrol_id: 'a', kind: 'interview' as const, ctc_band: null, gig_value_inr: null, confirmed: true },
    { enrol_id: 'a', kind: 'joined' as const, ctc_band: '5_8' as const, gig_value_inr: null, confirmed: true },
    { enrol_id: 'b', kind: 'joined' as const, ctc_band: '5_8' as const, gig_value_inr: null, confirmed: false },
    { enrol_id: 'c', kind: 'gig' as const, ctc_band: null, gig_value_inr: 20000, confirmed: true },
  ];
  const internal = outcomeTotals(rows, 30, false);
  assert.equal(internal.interviewed, 6, 'a student interviewed twice counts once');
  assert.equal(internal.joined, 1, 'an unconfirmed joining does not count');
  assert.equal(internal.gig_value_inr, 20000);
  const pub = outcomeTotals(rows, 30, true);
  assert.equal(pub.interviewed, 6);
  assert.equal(pub.joined, null);
  assert.equal(pub.joined_by_band['5_8'], null);
  assert.equal(pub.gig_value_inr, null);
  assert.equal(pub.certified, 30);
});

test('phase 6 permissions and two-person kinds', () => {
  const head = expandHqGrant({ role: 'fellowship_advisor' });
  const ca = expandHqGrant({ role: 'college_advisor' });
  const tl = expandHqGrant({ role: 'track_lead' });
  const pm = expandHqGrant({ role: 'partnerships_manager' });
  assert.ok(hqCan(head, 'hq.certs.sign') && hqCan(ca, 'hq.certs.propose') && !hqCan(ca, 'hq.certs.sign'));
  assert.ok(hqCan(tl, 'hq.certs.revoke') && !hqCan(tl, 'hq.certs.sign'));
  assert.ok(hqCan(pm, 'hq.demand.manage') && !hqCan(pm, 'hq.certs.read') && !hqCan(pm, 'hq.enrol.read'), 'partnerships sees no student rows');
  assert.equal(APPROVAL_KINDS.certificate_batch.checkerPermission, 'hq.certs.sign');
  assert.equal(APPROVAL_KINDS.certificate_revoke.checkerPermission, 'hq.certs.sign');
});

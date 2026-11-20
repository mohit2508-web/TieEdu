/**
 * Fellowship HQ phase 8 — finance, people, support rule tests.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { ageingBucket, creditError, daysOverdue, fillMacro, financialYear, gstOf, hiringMoveError, invoiceNumber, issueKey, loadPct, margin, paymentStatus, slaDue } from '../src/fellowship/ops';
import { toCsv } from '../src/fellowship/reportStore';
import { expandHqGrant, hqCan } from '../src/fellowship/permissions';
import { APPROVAL_KINDS } from '../src/fellowship/rules';

test('invoice numbers run per Indian financial year', () => {
  assert.equal(financialYear(new Date('2027-03-31T12:00:00Z')), '2026-27');
  assert.equal(financialYear(new Date('2027-03-31T19:00:00Z')), '2027-28', 'after midnight IST it is 1 April');
  assert.equal(financialYear(new Date('2026-11-20T00:00:00Z')), '2026-27');
  assert.equal(invoiceNumber('2026-27', 7), 'TFI/2026-27/0007');
  assert.equal(gstOf(3240000, 18), 583200);
});

test('payment status and ageing', () => {
  assert.equal(paymentStatus(1000, 0, 'issued'), 'issued');
  assert.equal(paymentStatus(1000, 400, 'issued'), 'part_paid');
  assert.equal(paymentStatus(1000, 1000, 'part_paid'), 'paid');
  assert.equal(paymentStatus(1000, 1000, 'draft'), 'draft');
  assert.equal(ageingBucket('2027-01-10', '2027-01-10'), 'current');
  assert.equal(ageingBucket('2027-01-10', '2027-01-25'), '1_30');
  assert.equal(ageingBucket('2027-01-10', '2027-03-01'), '31_60');
  assert.equal(ageingBucket('2027-01-10', '2027-05-01'), '90_plus');
  assert.equal(daysOverdue('2027-01-10', '2027-01-17'), 7);
  assert.equal(daysOverdue('2027-01-10', '2027-01-01'), 0);
});

test('credits need a missed guarantee and a reason; refunds cannot exceed what was paid', () => {
  assert.match(creditError('credit', 50000, 'short', 'hours', 0)!, /full sentence/);
  assert.match(creditError('credit', 50000, 'Two lab weeks were lost to a mentor shortage.', null, 0)!, /guarantee/);
  assert.equal(creditError('credit', 50000, 'Two lab weeks were lost to a mentor shortage.', 'mentor_ratio', 0), null);
  assert.match(creditError('refund', 50000, 'The college ended the MoU with notice.', null, 20000)!, /cannot be more/);
  assert.equal(creditError('refund', 20000, 'The college ended the MoU with notice.', null, 20000), null);
  assert.match(creditError('credit', 0, 'Two lab weeks were lost to a mentor shortage.', 'hours', 0)!, /more than zero/);
});

test('margin per college', () => {
  assert.deepEqual(margin({ invoiced: 1000000, credits: 50000, refunds: 0, costs: 600000 }), { revenue_inr: 950000, costs_inr: 600000, margin_inr: 350000, margin_pct: 36.8 });
  assert.equal(margin({ invoiced: 0, credits: 0, refunds: 0, costs: 1000 }).margin_pct, null);
});

test('mentor load and hiring', () => {
  assert.equal(loadPct(20, 0), 100);
  assert.equal(loadPct(10, 30), 120, 'reviews can be the binding limit');
  assert.match(hiringMoveError('applied', 'trial', null, '')!, /one stage/);
  assert.equal(hiringMoveError('applied', 'screened', null, ''), null);
  assert.match(hiringMoveError('trial', 'hired', 65, '')!, /70/);
  assert.equal(hiringMoveError('trial', 'hired', 78, ''), null);
  assert.match(hiringMoveError('screened', 'rejected', null, '')!, /reason/);
  assert.match(hiringMoveError('hired', 'rejected', null, 'x x x x x')!, /already/);
});

test('support response times: same day on campus, 24h advisor, 48h HQ, 4h on test days', () => {
  const morning = new Date('2027-01-11T04:30:00Z'); // 10:00 IST
  assert.equal(slaDue(0, morning, false, 'normal').toISOString(), '2027-01-11T14:30:00.000Z', 'by 20:00 IST the same day');
  const evening = new Date('2027-01-11T12:30:00Z'); // 18:00 IST
  assert.equal(slaDue(0, evening, false, 'normal').toISOString(), '2027-01-12T06:30:00.000Z', 'after 16:00 it is due at noon the next day');
  assert.equal(slaDue(1, morning, false, 'normal').getTime() - morning.getTime(), 24 * 3_600_000);
  assert.equal(slaDue(2, morning, false, 'normal').getTime() - morning.getTime(), 48 * 3_600_000);
  assert.equal(slaDue(0, morning, true, 'normal').getTime() - morning.getTime(), 4 * 3_600_000);
  assert.equal(slaDue(2, morning, false, 'urgent').getTime() - morning.getTime(), 4 * 3_600_000);
  assert.equal(issueKey('test', 'Paper did not load'), 'test:paper-did-not-load');
  assert.equal(issueKey('lab', null), 'lab:general');
  assert.equal(fillMacro('Hello {{name}}, it is fixed.', 'Riya Sharma'), 'Hello Riya, it is fixed.');
});

test('CSV export escapes quotes and neutralises spreadsheet formulas', () => {
  const csv = toCsv(['a', 'b'], [['=SUM(A1)', 'x, "y"'], ['-2', null]]);
  assert.equal(csv, `a,b\n'=SUM(A1),"x, ""y"""\n'-2,\n`);
});

test('phase 8 permissions and two-person kinds', () => {
  const fin = expandHqGrant({ role: 'finance' });
  const head = expandHqGrant({ role: 'fellowship_advisor' });
  assert.ok(hqCan(fin, 'hq.finance.write') && !hqCan(fin, 'hq.finance.approve'), 'finance raises, does not approve');
  assert.ok(hqCan(head, 'hq.finance.approve') && !hqCan(head, 'hq.finance.write'), 'the programme head approves, does not raise');
  assert.ok(!hqCan(fin, 'hq.grading.grade'), 'finance cannot touch anything academic');
  assert.ok(hqCan(expandHqGrant({ role: 'ta' }), 'hq.support.work') && !hqCan(expandHqGrant({ role: 'ta' }), 'hq.support.manage'));
  assert.ok(hqCan(expandHqGrant({ role: 'support_agent' }), 'hq.support.manage'));
  assert.equal(APPROVAL_KINDS.credit_note.checkerPermission, 'hq.finance.approve');
  assert.equal(APPROVAL_KINDS.refund.checkerPermission, 'hq.finance.approve');
});

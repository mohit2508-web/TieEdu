/**
 * Fellowship HQ phase 7 — sales CRM and campaign rule tests.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_PRICING,
  LeadFacts,
  STANDARD_MOU,
  capAllows,
  domainOf,
  exitCriteria,
  fillClauses,
  leadStale,
  mouDiff,
  normAishe,
  pricingError,
  quote,
  sequenceError,
  sequenceText,
  stageMoveError,
} from '../src/fellowship/sales';
import { checkClaims } from '../src/fellowship/claims';
import { expandHqGrant, hqCan } from '../src/fellowship/permissions';
import { APPROVAL_KINDS } from '../src/fellowship/rules';

const facts = (o: Partial<LeadFacts> = {}): LeadFacts => ({
  has_decision_maker: false,
  conversations: 0,
  final_year_size: null,
  lab_seats: null,
  bandwidth_link_sent: false,
  budget_window: '',
  demo_held: false,
  case_study_shown: false,
  proposal: 'none',
  mou: 'none',
  programme_linked: false,
  programme_stage: null,
  outcome_report_shared: false,
  ...o,
});

test('exit criteria per stage, as in the plan', () => {
  assert.equal(exitCriteria('lead', facts()).every((k) => !k.met), true);
  assert.equal(exitCriteria('lead', facts({ has_decision_maker: true }))[0].met, true);
  const q = exitCriteria('qualified', facts({ final_year_size: 600, lab_seats: 120, bandwidth_link_sent: true, budget_window: 'April', has_decision_maker: true }));
  assert.equal(q.length, 5);
  assert.ok(q.every((k) => k.met));
  assert.ok(!exitCriteria('demo', facts({ demo_held: true })).every((k) => k.met), 'the GLA case study must be shown');
});

test('stage moves: one step at a time, only when criteria are met; back and lost need reasons', () => {
  assert.match(stageMoveError('lead', 'contacted', facts(), '')!, /decision-maker/);
  assert.equal(stageMoveError('lead', 'contacted', facts({ has_decision_maker: true }), ''), null);
  assert.match(stageMoveError('lead', 'qualified', facts({ has_decision_maker: true }), '')!, /one stage/);
  assert.match(stageMoveError('contacted', 'lead', facts(), '')!, /reason/);
  assert.equal(stageMoveError('contacted', 'lead', facts(), 'Wrong contact; starting again'), null);
  assert.match(stageMoveError('demo', 'lost', facts(), 'Too costly')!, /why/);
  assert.equal(stageMoveError('demo', 'lost', facts(), 'Chose a cheaper vendor', 'price'), null);
  assert.match(stageMoveError('lost', 'qualified', facts(), 'Back in talks')!, /Lead first/);
  assert.equal(stageMoveError('lost', 'lead', facts(), 'New principal wants to talk'), null);
  assert.match(stageMoveError('negotiation', 'mou_signed', facts({ mou: 'approved' }), '')!, /signed/);
});

test('stale leads: no next step, overdue next step, or 7 days quiet', () => {
  const now = new Date('2027-01-20T00:00:00Z');
  assert.equal(leadStale(new Date('2027-01-19'), null, 'lead', now), 'No next step');
  assert.equal(leadStale(new Date('2027-01-19'), new Date('2027-01-10'), 'lead', now), 'Next step overdue');
  assert.equal(leadStale(new Date('2027-01-10'), new Date('2027-01-25'), 'demo', now), 'No activity for 7 days');
  assert.equal(leadStale(new Date('2027-01-19'), new Date('2027-01-25'), 'demo', now), null);
  assert.equal(leadStale(new Date('2026-01-01'), null, 'lost', now), null);
});

test('dedupe keys', () => {
  assert.equal(domainOf('https://www.GLA.ac.in/about'), 'gla.ac.in');
  assert.equal(domainOf('gla.ac.in'), 'gla.ac.in');
  assert.equal(domainOf(''), null);
  assert.equal(normAishe(' c-12345 '), 'C-12345');
});

test('pricing: list, discount, floor, GST, schedule, who approves', () => {
  const q = quote({ students: 600, discount_pct: 0 }, DEFAULT_PRICING);
  assert.equal(q.subtotal_inr, 600 * 25000);
  assert.equal(q.gst_inr, Math.round(600 * 25000 * 0.18));
  assert.equal(q.approval, 'none');
  assert.equal(q.schedule.reduce((a, s) => a + s.inr, 0), q.subtotal_inr, 'the schedule adds up exactly');
  assert.equal(quote({ students: 600, discount_pct: 10 }, DEFAULT_PRICING).approval, 'sales_manager');
  const low = quote({ students: 600, discount_pct: 30 }, DEFAULT_PRICING);
  assert.ok(low.below_floor && low.approval === 'programme_head', 'below the floor goes to the programme head');
  assert.throws(() => quote({ students: 5, discount_pct: 0 }, DEFAULT_PRICING));
  assert.throws(() => quote({ students: 100, discount_pct: 70 }, DEFAULT_PRICING));
  assert.equal(pricingError(DEFAULT_PRICING), null);
  assert.match(pricingError({ ...DEFAULT_PRICING, floor_per_student_inr: 10000 })!, /cost/);
  assert.match(pricingError({ ...DEFAULT_PRICING, advance_pct: 40 })!, /100/);
});

test('the standard MoU and the proposal wording pass the claims checker', () => {
  const q = quote({ students: 600, discount_pct: 0 }, DEFAULT_PRICING);
  const filled = fillClauses(STANDARD_MOU, { college: 'GLA University', cohort: 'Final year 2026-27', students: 600, per_student_inr: q.per_student_inr, subtotal_inr: q.subtotal_inr, schedule: q.schedule });
  for (const c of filled) {
    assert.ok(!/\{\{/.test(c.text), `clause ${c.id} is fully filled`);
    assert.equal(checkClaims(`${c.title}\n${c.text}`).status, 'clear', `clause ${c.id}: ${JSON.stringify(checkClaims(c.text))}`);
  }
  assert.equal(checkClaims('Interviews, offers and joinings depend on each student and on employers. TiEEdu reports the real numbers, confirmed by the students themselves, and makes no promise of any job, placement or salary.').status, 'clear');
});

test('MoU diff: changed, added and removed clauses are caught', () => {
  const std = fillClauses(STANDARD_MOU, { college: 'X', cohort: 'Y', students: 100, per_student_inr: 1, subtotal_inr: 100, schedule: [] });
  assert.ok(mouDiff(std, std).standard);
  assert.ok(mouDiff(std.map((c) => ({ ...c, text: `  ${c.text}  ` })), std).standard, 'whitespace is not a change');
  const changed = std.map((c) => (c.id === 'term' ? { ...c, text: 'Either party may end it with 7 days of notice.' } : c));
  assert.deepEqual(mouDiff(changed, std).changed, ['term']);
  assert.deepEqual(mouDiff([...std, { id: 'extra', title: 'Exclusivity', text: 'No other vendor.' }], std).added, ['extra']);
  assert.deepEqual(mouDiff(std.filter((c) => c.id !== 'disputes'), std).removed, ['disputes']);
});

test('sequences: 1 to 6 emails, increasing days with gaps, lengths', () => {
  const ok = [
    { day: 0, subject: 'The Final Year Fellowship', body: 'Hello {{name}}, a short note about how the Fellowship runs at {{college}}.' },
    { day: 4, subject: 'How GLA set it up', body: 'A one-page summary of the lab, the tracks and the weekly report the college receives.' },
  ];
  assert.equal(sequenceError(ok), null);
  assert.match(sequenceError([])!, /1 to 6/);
  assert.match(sequenceError([ok[0], { ...ok[1], day: 1 }])!, /2 days/);
  assert.match(sequenceError([ok[1], ok[0]])!, /later day/);
  assert.match(sequenceError([{ ...ok[0], body: 'short' }])!, /body/);
  assert.match(sequenceText(ok), /How GLA set it up/);
});

test('campaign frequency cap: 1 a day, 4 a week', () => {
  const now = new Date('2027-01-20T12:00:00Z');
  const h = (n: number) => new Date(now.getTime() - n * 3_600_000);
  assert.ok(capAllows([], now));
  assert.ok(!capAllows([h(5)], now), 'one already today');
  assert.ok(capAllows([h(30)], now));
  assert.ok(!capAllows([h(30), h(60), h(90), h(120)], now), 'four this week');
  assert.ok(capAllows([h(30), h(60), h(90), h(200)], now), 'the fourth was more than a week ago');
});

test('phase 7 permissions and two-person kinds', () => {
  const ex = expandHqGrant({ role: 'sales_exec' });
  const mgr = expandHqGrant({ role: 'sales_manager' });
  const head = expandHqGrant({ role: 'fellowship_advisor' });
  const ca = expandHqGrant({ role: 'college_advisor' });
  assert.ok(hqCan(ex, 'hq.sales.write') && !hqCan(ex, 'hq.sales.manage') && !hqCan(ex, 'hq.sales.approve'));
  assert.ok(hqCan(mgr, 'hq.sales.approve') && !hqCan(mgr, 'hq.deal.approve') && !hqCan(mgr, 'hq.pricing.write'));
  assert.ok(hqCan(head, 'hq.deal.approve') && hqCan(head, 'hq.pricing.write') && !hqCan(head, 'hq.sales.approve'), 'the programme head is not the discount checker');
  assert.ok(hqCan(ca, 'hq.campaign.send') && !hqCan(ca, 'hq.campaign.approve'));
  assert.equal(APPROVAL_KINDS.price_floor.checkerPermission, 'hq.deal.approve');
  assert.equal(APPROVAL_KINDS.proposal_discount.checkerPermission, 'hq.sales.approve');
  assert.equal(APPROVAL_KINDS.mou_clause.checkerPermission, 'hq.deal.approve');
  assert.equal(APPROVAL_KINDS.bulk_send.checkerPermission, 'hq.campaign.approve');
});

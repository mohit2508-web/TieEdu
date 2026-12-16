// ============================================================================
// AIQ outreach inside Campus Track: registrations dashboard, referral board,
// call list, call outcomes, sharing among callers and volunteer visits, on
// real SQL (PGlite).
//   npm run test:track-aiq
// ============================================================================
import { PGlite } from '@electric-sql/pglite';
import { setTrackDb } from '../src/track/db';
import { setAiqDb } from '../src/aiq/db';
import * as aiq from '../src/track/aiqOutreach';
import { addDays, istToday } from '../src/track/engine';

let pass = 0;
let fail = 0;
function check(name: string, actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) pass++;
  else { fail++; console.log(`FAIL ${name}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`); }
}

(async () => {
  const pg = new PGlite();
  const run = (text: string, params?: any[]) => pg.query(text, params) as any;
  setTrackDb(run);
  setAiqDb(run);
  await aiq.runAiqOutreachMigrations();

  const today = istToday();
  const at = (daysAgo: number) => new Date(new Date(`${addDays(today, -daysAgo)}T12:00:00+05:30`).getTime()).toISOString();
  const reg = async (id: string, name: string, inst: string, refBy: string | null, daysAgo: number, track = 'senior') => {
    await pg.query(
      `INSERT INTO aiq_registration (user_id, name, email, phone, track, grade, institution_name, state, city, ref_code, referred_by, created_at)
       VALUES ($1,$2,$3,$4,$5,'11',$6,'Rajasthan','Jaipur',$7,$8,$9)`,
      [id, name, `${id}@x.in`, `+9190000000${id.slice(-2)}`, track, inst, `R${id}`, refBy, at(daysAgo)],
    );
  };
  await reg('u01', 'Asha', 'DPS Jaipur', null, 10);
  await reg('u02', 'Bilal', 'DPS Jaipur', 'u01', 3);
  await reg('u03', 'Chetan', 'KV Ajmer', 'u01', 1);
  await reg('u04', 'Divya', 'GLA University', 'u01', 0, 'college');
  await reg('u05', 'Esha', 'GLA University', 'u02', 0, 'college');
  await reg('u06', 'Farhan', 'KV Ajmer', null, 20);

  const callers = [{ id: 'm_c1', name: 'Caller One' }, { id: 'm_c2', name: 'Caller Two' }];
  const ORG = 'org_aiq';

  // --- dashboard ------------------------------------------------------------
  let s = await aiq.summary(ORG, callers, today);
  check('total registrations', s.registrations.total, 6);
  check('today', s.registrations.today, 2);
  check('last 7 days', s.registrations.last7, 4);
  check('referred', s.registrations.referred, 4);
  check('daily has 14 days', s.registrations.daily.length, 14);
  check('top referrer', s.top_referrers.map((r) => [r.name, r.joined]), [['Asha', 3], ['Bilal', 1]]);
  check('top institution count', s.top_institutions[0].n, 2);
  check('by track', [s.registrations.by_track.senior, s.registrations.by_track.college], [4, 2]);

  // --- call list ------------------------------------------------------------
  const list = (view: aiq.LeadView, extra: Partial<Parameters<typeof aiq.listLeads>[1]> = {}) =>
    aiq.listLeads(ORG, { view, mineOnly: null, callerScope: null, search: '', track: '', state: '', limit: 50, offset: 0, callers, today, ...extra });
  let l = await list('todo');
  check('todo has everyone', l.total, 6);
  check('best referrer first', l.leads[0].name, 'Asha');
  check('search by institution', (await list('all', { search: 'gla' })).total, 2);

  // Caller One rings Asha: she agrees.
  await aiq.logCall(ORG, { reg_user_id: 'u01', caller: callers[0], outcome: 'agreed', notes: 'Will talk to her principal', follow_up_on: null });
  // Caller Two rings Bilal: no answer, then asks for a call back.
  await aiq.logCall(ORG, { reg_user_id: 'u02', caller: callers[1], outcome: 'no_answer', notes: '', follow_up_on: null });
  check('retry stays in todo', (await list('todo')).leads.some((x) => x.user_id === 'u02' && x.status === 'retry'), true);
  await aiq.logCall(ORG, { reg_user_id: 'u02', caller: callers[0], outcome: 'call_back', notes: '', follow_up_on: today });
  const bilal = (await aiq.leadRow(ORG, 'u02'))!;
  check('first caller keeps the person', bilal.assigned_to, 'm_c2');
  check('calls counted', bilal.calls, 2);
  check('follow-up view', (await list('follow_up')).leads.map((x) => x.name), ['Bilal']);
  await aiq.logCall(ORG, { reg_user_id: 'u06', caller: callers[0], outcome: 'do_not_call', notes: '', follow_up_on: null });
  check('do-not-call leaves todo', (await list('todo')).leads.some((x) => x.user_id === 'u06'), false);
  check('done view', (await list('done')).total, 1);

  // A caller sees the shared pool and their own, never another caller's.
  const c2view = await list('all', { callerScope: 'm_c2' });
  check('caller scope hides others', c2view.leads.map((x) => x.user_id).sort(), ['u02', 'u03', 'u04', 'u05']);
  check('mine only', (await list('all', { mineOnly: 'm_c1' })).leads.map((x) => x.user_id).sort(), ['u01', 'u06']);

  // --- share the rest equally -----------------------------------------------
  const n = await aiq.splitUnassigned(ORG, callers.map((c) => c.id));
  check('split assigns the 3 untaken', n, 3);
  const after = await list('all');
  check('nobody left untaken', after.leads.filter((x) => !x.assigned_to).length, 0);
  check('split again does nothing', await aiq.splitUnassigned(ORG, callers.map((c) => c.id)), 0);
  const c1 = after.leads.filter((x) => x.assigned_to === 'm_c1').length;
  const c2 = after.leads.filter((x) => x.assigned_to === 'm_c2').length;
  check('roughly equal', Math.abs(c1 - c2) <= 2, true);
  const released = await aiq.releaseCaller(ORG, 'm_c2');
  check('release hands open people back', released >= 1, true);
  check('released volunteer/closed untouched', (await aiq.leadRow(ORG, 'u06'))!.assigned_to, 'm_c1');

  // --- volunteers and visits --------------------------------------------------
  check('volunteers view', (await list('volunteers')).leads.map((x) => x.name), ['Asha']);
  const vid = await aiq.addVisit(ORG, 'u01', {
    inst_name: 'GLA University', inst_kind: 'college', city: 'Mathura', contact_name: 'TPO', contact_phone: '+919811111111',
    status: 'planned', visit_on: today, notes: '',
  }, 'm_c1');
  let visits = await aiq.listVisits(ORG);
  check('visit listed', visits.map((v) => [v.inst_name, v.volunteer_name]), [['GLA University', 'Asha']]);
  check('registrations from that place matched', visits[0].registrations, 2);
  await aiq.updateVisit(ORG, vid, { status: 'registering' });
  check('caller scope sees own volunteer visits', (await aiq.listVisits(ORG, { callerScope: 'm_c1' })).length, 1);
  check('other caller does not', (await aiq.listVisits(ORG, { callerScope: 'm_c2' })).length, 0);

  s = await aiq.summary(ORG, callers, today);
  check('funnel', [s.funnel.called, s.funnel.reached, s.funnel.volunteers, s.funnel.visits, s.funnel.visits_done, s.funnel.registering], [3, 2, 1, 1, 1, 1]);
  check('follow-ups due', s.funnel.follow_ups_due, 1);
  check('caller stats', s.callers.map((c) => [c.name, c.calls, c.agreed]), [['Caller One', 3, 1], ['Caller Two', 1, 0]]);
  check('referrer status shown', s.top_referrers[0].status, 'volunteer');

  const d = (await aiq.getLead(ORG, 'u01', callers))!;
  check('lead detail friends', d.friends.length, 3);
  check('lead detail calls', d.calls.length, 1);
  check('lead detail visits', d.visits.length, 1);

  const ex = await aiq.exportRows(ORG, callers);
  check('export has everyone touched', ex.length >= 3, true);

  await aiq.deleteVisit(ORG, vid);
  check('visit deleted', (await aiq.listVisits(ORG)).length, 0);

  // Another organisation sees none of this org's calls.
  const other = await aiq.summary('org_other', callers, today);
  check('org isolation', [other.funnel.called, other.callers[0].calls], [0, 0]);
  check('outcome guard', [aiq.isOutcome('agreed'), aiq.isOutcome('hack')], [true, false]);

  setTrackDb(null);
  setAiqDb(null);
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

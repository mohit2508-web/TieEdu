// ============================================================================
// AIQ India 2026 (AIQ_INDIA_2026_PLAN.md): dates, registration rules, paper
// building, scoring, ranking, and the whole student flow on real SQL (PGlite).
//   npm run test:aiq
// ============================================================================
import { PGlite } from '@electric-sql/pglite';
import {
  AIQ, AIQ_BANDS, MAX_SCORE, DEFAULT_SETTINGS, bandOf, lateAnswers, AiqSettings, Question, addDays, buildPaper, displayName, inviterFirstName, istDay, normalizePhone, phaseOf,
  rankTrack, readSettings, registrationOpen, scorePaper, streakOf, testStartOpen, validateQuestion, validateRegistration,
} from '../src/aiq/engine';
import { setAiqDb } from '../src/aiq/db';
import * as store from '../src/aiq/store';
import * as svc from '../src/aiq/service';
import { buildPartnerPosterPdf } from '../src/aiq/poster';
import * as warmup from '../src/aiq/warmup';
import * as live from '../src/aiq/live';
import { integrityFlags, readBanner, clampMinutes, perQuestionSeconds, FlagInput, trackStats, beatPercent } from '../src/aiq/engine';
import * as aiqEmails from '../src/aiq/emails';
import { owed } from '../src/aiq/coins';
import { streakWithFreeze, dailyCalendar, dueEmailKinds, warmupStatus, liveWarmup, WARMUP_ROUNDS } from '../src/aiq/engine';

let pass = 0;
let fail = 0;
function check(name: string, actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) pass++;
  else { fail++; console.log(`FAIL ${name}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`); }
}
const ok = (name: string, cond: boolean) => check(name, cond, true);
async function rejects(name: string, p: Promise<unknown>, status: number, code?: string) {
  try {
    await p;
    fail++;
    console.log(`FAIL ${name}: expected ${status}, it succeeded`);
  } catch (e: any) {
    check(`${name} status`, e?.status, status);
    if (code) check(`${name} code`, e?.code, code);
  }
}

const T = (s: string) => new Date(s).getTime();
const S = (o: Partial<AiqSettings> = {}): AiqSettings => ({ ...DEFAULT_SETTINGS, ...o });

// --- dates and phase --------------------------------------------------------
check('reg closed before 26 Nov', registrationOpen(S(), T('2026-11-25T23:59:00+05:30')), false);
check('reg open 26 Nov', registrationOpen(S(), T('2026-11-26T00:00:00+05:30')), true);
check('reg open on the day 12:59', registrationOpen(S(), T('2026-12-20T12:59:00+05:30')), true);
check('reg closed 13:00', registrationOpen(S(), T('2026-12-20T13:00:00+05:30')), false);
check('reg switch on', registrationOpen(S({ registration: 'on' }), T('2026-11-01T00:00:00Z')), true);
check('reg switch off', registrationOpen(S({ registration: 'off' }), T('2026-12-01T00:00:00Z')), false);
check('test not open 10:59', testStartOpen(S(), T('2026-12-20T10:59:00+05:30')), false);
check('test open 11:00', testStartOpen(S(), T('2026-12-20T11:00:00+05:30')), true);
check('last start 13:35', testStartOpen(S(), T('2026-12-20T13:35:00+05:30')), true);
check('no start 13:36', testStartOpen(S(), T('2026-12-20T13:36:00+05:30')), false);
check('phase before', phaseOf(S(), T('2026-11-20T00:00:00Z')), 'before');
check('phase registration', phaseOf(S(), T('2026-12-01T00:00:00Z')), 'registration');
check('phase test 13:50 (no new starts, still live)', phaseOf(S(), T('2026-12-20T13:50:00+05:30')), 'test_live');
check('phase scoring', phaseOf(S(), T('2026-12-20T14:00:00+05:30')), 'scoring');
check('phase results', phaseOf(S({ results_published: true }), T('2026-12-20T15:00:00+05:30')), 'results');
check('IST day rolls at 18:30 UTC', istDay(T('2026-11-25T18:30:00Z')), '2026-11-26');
check('settings defaults', readSettings({}), DEFAULT_SETTINGS);
check('settings read', readSettings({ settings: { aiq: { registration: 'on', test: 'x', results_published: true, dry_run_emails: [' A@B.in '] } } }),
  { registration: 'on', test: 'auto', results_published: true, dry_run_emails: ['a@b.in'], emails: 'off', extend_minutes: 0, starts_paused: false, banner: null });

// --- registration rules -----------------------------------------------------
check('phone +91', normalizePhone('+91 98765 43210'), '9876543210');
check('phone 0 prefix', normalizePhone('09876543210'), '9876543210');
check('phone landline-ish rejected', normalizePhone('1234567890'), null);
check('phone short', normalizePhone('98765'), null);
const base = { track: 'college', grade: '2nd year', phone: '9876543210', institution_name: 'GLA University', state: 'Uttar Pradesh', city: 'Mathura' };
ok('college valid', validateRegistration(base).ok);
check('bad grade for track', validateRegistration({ ...base, grade: 'Class 9' }), { ok: false, error: 'Please choose your class or year.' });
check('bad state', (validateRegistration({ ...base, state: 'Gotham' }) as any).error, 'Please choose your state.');
const junior = { ...base, track: 'junior', grade: 'Class 9' };
check('junior needs parent', (validateRegistration(junior) as any).error, "Please enter your parent's or guardian's name.");
check('junior needs consent', (validateRegistration({ ...junior, parent_name: 'Asha', parent_email: 'asha@x.in' }) as any).error,
  'A parent or guardian must agree before a school student can take part.');
ok('junior with parent ok', validateRegistration({ ...junior, parent_name: 'Asha', parent_email: 'asha@x.in', parent_consent: true }).ok);
const v = validateRegistration({ ...base, institution_code: ' gla-01 ', ref: 'aiq-abc', source: 'Insta Gram!', show_name: false }) as any;
check('codes cleaned', [v.value.institution_code, v.value.referred_by_code, v.value.source, v.value.show_name], ['GLA-01', 'AIQ-ABC', 'instagram', false]);
check('college ignores parent fields', [v.value.parent_name, v.value.parent_consent], ['', false]);

check('display minor', displayName('Riya Sharma', 'senior', true), 'Riya S.');
check('display adult', displayName('Arjun Kumar Verma', 'college', true), 'Arjun Kumar Verma');
check('display adult hidden', displayName('Arjun Verma', 'college', false), 'A. V.');
check('display empty', displayName('  ', 'college', true), 'AIQ player');
check('inviter adult', inviterFirstName('Arjun Kumar Verma', 'college', true), 'Arjun');
check('inviter adult hidden', inviterFirstName('Arjun Verma', 'college', false), null);
check('inviter minor never named', inviterFirstName('Riya Sharma', 'junior', true), null);
check('inviter minor senior', inviterFirstName('Riya Sharma', 'senior', true), null);
check('inviter strips markup', inviterFirstName('<b>Arjun</b> V', 'college', true), 'bArjunb');
check('inviter empty', inviterFirstName('  ', 'college', true), null);
check('band edges', [0, 72, 80, 112, 120, 152, 160, 184, 192, 200].map((x) => bandOf(x).id),
  ['explorer', 'explorer', 'builder', 'builder', 'thinker', 'thinker', 'pioneer', 'pioneer', 'visionary', 'visionary']);
check('band bad input', bandOf(NaN).id, 'explorer');
check('late answers: fill and change only', lateAnswers([1, null, 3], [1, 2, 0], [4, 4, 4]), [{ index: 2, choice: 3 }]);
check('late answers: wrong length', lateAnswers([1], [1, 2], [4, 4]), null);
check('late answers: bad option', lateAnswers([9, null], [null, null], [4, 4]), null);
check('late answers: missing', lateAnswers(undefined, [null], [4]), null);
ok('bands ascend', AIQ_BANDS.every((b, i) => i === 0 || b.min > AIQ_BANDS[i - 1].min));
ok('band mins are reachable scores', AIQ_BANDS.every((b) => b.min % AIQ.points_each === 0));

// --- questions, paper, score ------------------------------------------------
check('question needs answer index', (validateQuestion({ track: 'all', kind: 'test', text: 'What is AI?', options: ['a', 'b'], answer: 2 }) as any).error,
  'answer must be the index of the right option');
check('daily needs day', (validateQuestion({ track: 'all', kind: 'daily', text: 'What is AI?', options: ['a', 'b'], answer: 0 }) as any).error,
  'a daily question needs day as YYYY-MM-DD');
check('duplicate options', (validateQuestion({ track: 'all', kind: 'test', text: 'What is AI?', options: ['a', 'A'], answer: 0 }) as any).error,
  'options must be different');

const TOPICS = ['basics', 'daily_life', 'prompting', 'ethics', 'news'];
// --- Phase 2: streak freeze, calendar, warm-up windows, email windows, coins --
process.env.EMAIL_DISABLED = '1';
check('freeze: plain run', streakWithFreeze(['2026-12-01', '2026-12-02', '2026-12-03'], '2026-12-03'), { streak: 3, frozen: [] });
check('freeze: today not answered yet', streakWithFreeze(['2026-12-01', '2026-12-02'], '2026-12-03').streak, 2);
check('freeze: one miss forgiven', streakWithFreeze(['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05'], '2026-12-05'), { streak: 4, frozen: ['2026-12-03'] });
check('freeze: two misses in a row break it', streakWithFreeze(['2026-12-01', '2026-12-04', '2026-12-05'], '2026-12-05'), { streak: 2, frozen: [] });
check('freeze: second miss in the same week breaks it',
  streakWithFreeze(['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-06'], '2026-12-06'), { streak: 3, frozen: ['2026-12-04'] });
check('freeze: a week apart both forgiven',
  streakWithFreeze(['2026-11-26', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-06'], '2026-12-06'),
  { streak: 9, frozen: ['2026-12-05', '2026-11-27'] });
check('freeze: misses 6 days apart, only the later one forgiven',
  streakWithFreeze(['2026-11-27', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05'], '2026-12-05'),
  { streak: 6, frozen: ['2026-12-04'] });
check('freeze: nothing answered', streakWithFreeze([], '2026-12-06'), { streak: 0, frozen: [] });
{
  const cal = dailyCalendar([{ day: '2026-11-26', correct: true }, { day: '2026-11-28', correct: false }], '2026-11-29', ['2026-11-27']);
  check('calendar length', cal.length, 24);
  check('calendar states', cal.slice(0, 5).map((c) => c.state), ['right', 'frozen', 'wrong', 'today', 'upcoming']);
}
check('warm-up live', liveWarmup(T('2026-11-29T19:30:00+05:30'))?.id, 'w1');
check('warm-up none at 21:00', liveWarmup(T('2026-11-29T21:00:00+05:30')), null);
check('warm-up statuses', WARMUP_ROUNDS.map((r) => warmupStatus(r, T('2026-12-06T20:00:00+05:30'))), ['closed', 'live', 'upcoming']);
check('emails off sends nothing', dueEmailKinds(S(), T('2026-12-19T19:00:00+05:30')), []);
check('emails on: d-1 evening', dueEmailKinds(S({ emails: 'on' }), T('2026-12-19T19:00:00+05:30')), ['welcome', 'parent', 'd1']);
check('emails on: 10:50 on the day', dueEmailKinds(S({ emails: 'on' }), T('2026-12-20T10:50:00+05:30')), ['welcome', 'parent', 't15']);
check('emails on: results after publish', dueEmailKinds(S({ emails: 'on', results_published: true }), T('2026-12-20T16:00:00+05:30')), ['results', 'results_parent']);
check('settings read emails', [readSettings({ settings: { aiq: { emails: 'on' } } }).emails, readSettings({}).emails], ['on', 'off']);
{
  const o = owed({
    days: new Map([['a', ['2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']], ['b', ['2026-11-26', '2026-11-28']]]),
    warmups: [{ user_id: 'a', round: 'w1' }],
    tests: [{ user_id: 'c', referred_by: 'a' }, { user_id: 'd', referred_by: null }],
    ambassadors: [{ user_id: 'a' }],
  });
  check('coins owed keys', o.map((x) => x.key), ['aiq:streak7:a', 'aiq:warmup:w1:a', 'aiq:test:c', 'aiq:friend:c', 'aiq:test:d', 'aiq:ambassador:a']);
  check('friend coins go to the referrer', o.find((x) => x.rule === 'aiq_friend')!.user_id, 'a');
}
{
  const tok = aiqEmails.optOutToken('u1');
  check('opt-out token', [aiqEmails.checkOptOutToken('u1', tok), aiqEmails.checkOptOutToken('u2', tok), aiqEmails.checkOptOutToken('u1', 'x')], [true, false, false]);
  const copies = aiqEmails.EMAIL_KINDS.map((k) => aiqEmails.emailCopy(k, { name: '', parent_name: '' }));
  ok('email copy has no undefined', copies.every((c) => !/undefined|null/.test(c.subject + c.body) && c.url.startsWith('/')));
  check('parent subject names the child', aiqEmails.emailCopy('parent', { name: 'Riya Sharma', parent_name: 'Asha' }).subject, 'Riya registered for AIQ India 2026');
}

// --- Phase 3: war-room controls, integrity flags, live numbers ---------------
check('extend: last start moves', [testStartOpen(S(), T('2026-12-20T13:45:00+05:30')), testStartOpen(S({ extend_minutes: 15 }), T('2026-12-20T13:45:00+05:30'))], [false, true]);
check('extend: test still live at 14:10', [phaseOf(S(), T('2026-12-20T14:10:00+05:30')), phaseOf(S({ extend_minutes: 15 }), T('2026-12-20T14:10:00+05:30'))], ['scoring', 'test_live']);
check('extend clamps', [clampMinutes(90, 60), clampMinutes(-5, 60), clampMinutes('x', 60)], [60, 0, 0]);
check('banner read', [readBanner({ text: '  Server busy,   answers are safe ' , level: 'warn' }), readBanner({ text: ' ' }), readBanner(null)],
  [{ text: 'Server busy, answers are safe', level: 'warn' }, null, null]);
check('per-question seconds', [perQuestionSeconds(25 * 60_000, 25), perQuestionSeconds(35 * 60_000, 25)], [60, 84]);
{
  const key: Record<string, number> = {};
  const qs = Array.from({ length: 25 }, (_, i) => `q${i}`);
  qs.forEach((q) => { key[q] = 0; });
  const paper = (wrongFrom: number, wrongTo: number, pick = 1): Record<string, number | null> =>
    Object.fromEntries(qs.map((q, i) => [q, i >= wrongFrom && i < wrongTo ? pick : 0]));
  const row = (u: string, group: string, start: string, choices: Record<string, number | null>, extra: Partial<FlagInput> = {}): FlagInput => {
    const correct = qs.filter((q) => choices[q] === key[q]).length;
    return { user_id: u, group, started_at: start, correct, total: 25, time_ms: 20 * 60_000, tab_switches: 0, choices, key, ...extra };
  };
  const f = integrityFlags([
    row('a', 'gla|college', '2026-12-20T05:40:00.000Z', paper(0, 5)),
    row('b', 'gla|college', '2026-12-20T05:41:30.000Z', paper(0, 5)),
    row('c', 'gla|college', '2026-12-20T05:50:00.000Z', paper(0, 5)),
    row('d', 'dps|college', '2026-12-20T05:40:10.000Z', paper(0, 5)),
    row('e', 'gla|college', '2026-12-20T05:41:00.000Z', paper(0, 0)),
    row('f', 'x|college', '2026-12-20T06:00:00.000Z', paper(0, 0), { time_ms: 3 * 60_000 }),
    row('g', 'y|college', '2026-12-20T06:00:00.000Z', paper(0, 3), { tab_switches: 6 }),
  ]);
  check('flags: close pair with the same wrong answers', [f.has('a'), f.has('b')], [true, true]);
  check('flags: same wrong answers but started later', f.has('c'), false);
  check('flags: other institution not compared', f.has('d'), false);
  check('flags: matching only right answers is fine', f.has('e'), false);
  ok('flags: fast perfect', /perfect score/.test((f.get('f') || []).join()));
  ok('flags: tab switches', /left the test page 6 times/.test((f.get('g') || []).join()));
}
{
  live.__resetLive();
  const n0 = T('2026-12-20T10:30:00+05:30');
  live.ping('a', n0); live.ping('b', n0 + 10_000);
  check('lobby count', [live.presentCount(n0 + 20_000), live.presentCount(n0 + 80_000)], [2, 1]);
  live.recordSave(true, n0); live.recordSave(true, n0); live.recordSave(false, n0);
  check('save stats', live.saveStats(n0 + 1000), { ok: 2, fail: 1, fail_rate: 33.3 });
  live.recordError('/x', 'boom'); live.recordError('/y', 'boom'); live.recordError('/z', 'other');
  check('top error', live.topError(), { message: 'boom', count: 2 });
}

const mkQ = (i: number, track: any = 'all', kind: any = 'test'): Question => ({
  id: `q${i}`, track, kind, topic: TOPICS[i % 5], text: `Question ${i}?`, options: [`A${i}`, `B${i}`, `C${i}`, `D${i}`],
  answer: i % 4, explanation: `because ${i}`, image_url: '', day: null, active: true,
});
// --- Phase 4: results-day numbers --------------------------------------------
{
  const qa = mkQ(0); const qb = mkQ(1);
  const byId = new Map([[qa.id, qa], [qb.id, qb]]);
  const st = trackStats([
    { track: 'college', state: 'Kerala', score: 200, question_ids: ['q0', 'q1'], option_orders: [[0, 1, 2, 3], [0, 1, 2, 3]], answers: [qa.answer, qb.answer] },
    { track: 'college', state: 'Goa', score: 80, question_ids: ['q0', 'q1'], option_orders: [[0, 1, 2, 3], [3, 2, 1, 0]], answers: [qa.answer, null] },
    { track: 'junior', state: 'Goa', score: 0, question_ids: ['q0'], option_orders: [[0, 1, 2, 3]], answers: [2] },
  ], byId);
  check('stats: counts and average', [st.college.n, st.college.avg_score, st.junior.n, st.senior.n], [2, 140, 1, 0]);
  check('stats: topics undo the shuffle', st.college.topics, { [qa.topic]: { correct: 2, total: 2 }, [qb.topic]: { correct: 1, total: 2 } });
  check('stats: bands and states', [st.college.bands, st.college.states], [{ visionary: 1, builder: 1 }, { Kerala: 1, Goa: 1 }]);
  check('beat percent', [beatPercent(1, 11), beatPercent(11, 11), beatPercent(6, 11), beatPercent(1, 1), beatPercent(null, 5)], [100, 0, 50, null, null]);
}

const pool = Array.from({ length: 60 }, (_, i) => mkQ(i));
const p1 = buildPaper(pool, 'seed-1', 25);
const p2 = buildPaper(pool, 'seed-1', 25);
check('paper deterministic', p1, p2);
check('paper size', p1.question_ids.length, 25);
check('paper unique', new Set(p1.question_ids).size, 25);
const topicCount: Record<string, number> = {};
p1.question_ids.forEach((id) => { const t = pool.find((q) => q.id === id)!.topic; topicCount[t] = (topicCount[t] || 0) + 1; });
check('topics evenly spread', Object.values(topicCount).sort(), [5, 5, 5, 5, 5]);
ok('orders are permutations', p1.option_orders.every((o) => [...o].sort().join() === '0,1,2,3'));
ok('different seed, different paper', JSON.stringify(buildPaper(pool, 'seed-2', 25)) !== JSON.stringify(p1));
const byId = new Map(pool.map((q) => [q.id, q]));
const allRight = p1.question_ids.map((id, i) => p1.option_orders[i].indexOf(byId.get(id)!.answer));
const sAll = scorePaper(p1, allRight, byId);
check('all right', [sAll.correct, sAll.score, sAll.correct_last10], [25, MAX_SCORE, 10]);
const half = allRight.map((c, i) => (i < 15 ? c : null));
check('first 15 right, rest skipped', [scorePaper(p1, half, byId).score, scorePaper(p1, half, byId).correct_last10], [120, 0]);
const wrong = allRight.map((c) => (c + 1) % 4);
check('all wrong', scorePaper(p1, wrong, byId).score, 0);

// --- ranking ----------------------------------------------------------------
const rr = (user_id: string, score: number, time_ms: number, state = 'Delhi', inst = 'i1', last = 5) =>
  ({ user_id, score, time_ms, correct_last10: last, state, institution_key: inst });
const ranks = rankTrack([
  rr('a', 200, 900_000), rr('b', 200, 800_000), rr('c', 192, 500_000, 'Goa', 'i2'), rr('d', 192, 500_000, 'Goa', 'i2'), rr('e', 100, 100_000, 'Goa', 'i1'),
]);
check('faster wins a tie', [ranks.get('b')!.rank_national, ranks.get('a')!.rank_national], [1, 2]);
check('identical share a rank', [ranks.get('c')!.rank_national, ranks.get('d')!.rank_national, ranks.get('e')!.rank_national], [3, 3, 5]);
check('state rank', [ranks.get('c')!.rank_state, ranks.get('e')!.rank_state], [1, 3]);
check('institution rank', [ranks.get('a')!.rank_institution, ranks.get('e')!.rank_institution], [2, 3]);
check('badges for 5', [ranks.get('b')!.badge, ranks.get('a')!.badge], ['elite', 'certified']);
check('percentile top', ranks.get('b')!.percentile, 100);
const big = rankTrack(Array.from({ length: 200 }, (_, i) => rr(`u${i}`, 200 - i, 1000)));
check('top 1% of 200 elite', [big.get('u1')!.badge, big.get('u2')!.badge, big.get('u19')!.badge, big.get('u20')!.badge], ['elite', 'star', 'star', 'certified']);
check('last-10 breaks a full tie', rankTrack([rr('x', 100, 1000, 'D', 'i', 3), rr('y', 100, 1000, 'D', 'i', 7)]).get('y')!.rank_national, 1);

check('streak today', streakOf(['2026-12-01', '2026-12-02', '2026-12-03'], '2026-12-03'), 3);
check('streak from yesterday', streakOf(['2026-12-01', '2026-12-02'], '2026-12-03'), 2);
check('streak broken', streakOf(['2026-12-01'], '2026-12-03'), 0);
check('addDays across month', addDays('2026-11-30', 1), '2026-12-01');

// --- the whole flow on PGlite -------------------------------------------------
async function flow() {
  const pg = new PGlite();
  setAiqDb((text, params) => pg.query(text, params) as any);
  const db: any = {
    users: [
      { id: 'u1', name: 'Arjun Verma', email: 'arjun@x.in' },
      { id: 'u2', name: 'Meera Iyer', email: 'meera@x.in' },
      { id: 'u3', name: 'Staff Tester', email: 'staff@tieedu.in' },
      { id: 'u4', name: 'Late Larry', email: 'larry@x.in' },
      { id: 'u5', name: 'Riya Sharma', email: 'riya@x.in' },
    ],
  };
  const regOn = S({ registration: 'on' });
  const now0 = T('2026-12-01T10:00:00+05:30');

  await rejects('register while closed', svc.register(db, S({ registration: 'off' }), 'u1', base, now0), 403);
  await store.upsertInstitution({ code: 'GLA', name: 'GLA University', kind: 'university', city: 'Mathura', state: 'Uttar Pradesh', contact_name: '', contact_email: '' }, new Date(now0).toISOString());
  const r1 = await svc.register(db, regOn, 'u1', { ...base, institution_code: 'gla' }, now0);
  check('registered with code', [r1.institution_code, r1.name, r1.email, r1.phone], ['GLA', 'Arjun Verma', 'arjun@x.in', '9876543210']);
  ok('ref code shape', /^AIQ-[A-Z2-9]{6}$/.test(r1.ref_code));
  await rejects('register twice', svc.register(db, regOn, 'u1', base, now0), 409, 'already');
  await rejects('same phone, other user', svc.register(db, regOn, 'u2', base, now0), 409, 'phone');
  const r2 = await svc.register(db, regOn, 'u2', { ...base, institution_name: 'gla   UNIVERSITY', phone: '9123456780', institution_code: 'NOPE', ref: r1.ref_code }, now0);
  check('unknown code falls back to name match, referral kept', [r2.institution_code, r2.referred_by], ['GLA', 'u1']);
  const r3 = await svc.register(db, regOn, 'u3', { ...base, institution_name: 'Delhi Public School', phone: '9000000003' }, now0);
  check('unknown name stays unlinked', r3.institution_code, null);
  await svc.register(db, regOn, 'u4', { ...base, phone: '9000000004', institution_code: 'GLA' }, now0);
  const r5 = await svc.register(db, regOn, 'u5', { ...junior, phone: '9000000005', parent_name: 'Asha', parent_email: 'asha@x.in', parent_consent: true }, now0);
  check('junior parent stored', [r5.track, r5.parent_consent, r5.parent_email], ['junior', true, 'asha@x.in']);
  check('counts', await store.registrationCounts(), { total: 5, by_track: { junior: 1, senior: 0, college: 4 } });
  check('referral stats', await store.referralStats('u1'), { joined: 1, tested: 0 });
  { const st = await store.stateCounts(); check('state counts total', st.reduce((n, r) => n + r.registrations, 0), 5); ok('state counts sorted', st.every((r, i) => i === 0 || st[i - 1].registrations >= r.registrations)); }
  check('institution board', (await store.institutionBoard(10, 2)).map((r) => [r.name, r.registrations]), [['GLA University', 4]]);
  {
    const st = await store.institutionStats('GLA');
    check('partner stats total and rank', [st.total, st.rank, st.tested], [4, 1, 0]);
    check('partner stats grades add up', st.by_grade.reduce((n, g) => n + g.registrations, 0), st.total);
    check('partner stats unknown code', (await store.institutionStats('NOPE')).rank, null);
    await store.upsertInstitution({ code: 'DPS', name: 'DPS Mathura', kind: 'school', city: 'Mathura', state: 'Uttar Pradesh', contact_name: 'Ms Rao', contact_email: 'tpo@dps.in' }, new Date(now0).toISOString());
    check('partner by contact', (await store.institutionsByContact(' TPO@dps.in ')).map((i) => i.code), ['DPS']);
    check('partner by empty contact', (await store.institutionsByContact('')).length, 0);
    const poster = await buildPartnerPosterPdf({ code: 'DPS', name: 'Delhi Public School, Mathura Refinery Nagar – Senior Wing', link: 'https://tieedu.in/aiq?inst=DPS' });
    ok('poster is a pdf', poster.subarray(0, 5).toString() === '%PDF-' && poster.length > 5000);
    if (process.env.AIQ_POSTER_OUT) require('fs').writeFileSync(process.env.AIQ_POSTER_OUT, poster);
  }
  const meU2 = await svc.me(regOn, 'u2', 'https://tieedu.in', now0);
  check('me link', (meU2 as any).referral.link.startsWith('https://tieedu.in/aiq?ref=AIQ-'), true);
  ok('early bird', (meU2 as any).badges.includes('early_bird'));
  check('me unregistered', (await svc.me(regOn, 'nobody', 'x', now0)).registered, false);

  // Questions
  const isoNow = new Date(now0).toISOString();
  await store.insertQuestions(Array.from({ length: 40 }, (_, i) => ({ ...mkQ(i, i < 30 ? 'college' : 'all') })).map(({ id, active, ...q }) => q), isoNow);
  await store.insertQuestions(Array.from({ length: 12 }, (_, i) => ({ ...mkQ(100 + i, 'all', 'practice') })).map(({ id, active, ...q }) => q), isoNow);
  await store.insertQuestions([{ track: 'all', kind: 'daily', topic: 'basics', text: 'Daily one?', options: ['x', 'y', 'z'], answer: 1, explanation: 'y it is', image_url: '', day: '2026-12-01' }], isoNow);

  // Daily
  const d0 = await svc.daily('u1', now0);
  check('daily available', [d0.available, (d0 as any).answered], [true, null]);
  await rejects('daily bad choice', svc.answerDaily('u1', 7, now0), 400);
  const d1 = await svc.answerDaily('u1', 2, now0);
  check('daily wrong answer revealed', [(d1 as any).answered.choice, (d1 as any).answered.correct, (d1 as any).answered.correct_index], [2, false, 1]);
  const d2 = await svc.answerDaily('u1', 1, now0);
  check('first daily answer sticks', (d2 as any).answered.choice, 2);
  { const dm = ((await svc.me(regOn, 'u1', 'x', now0)) as any).daily; check('streak 1', [dm.streak, dm.answered, dm.correct, dm.calendar.length], [1, 1, 0, 24]); }
  check('daily stats hidden under 20 answers', (await svc.daily('u1', now0) as any).stats, null);
  check('daily share path', (await svc.daily('u1', now0) as any).share_path, '/aiq/q/2026-12-01?t=college');
  check('daily stats store', await store.dailyStats('2026-12-01', (d0 as any).question.id), { answered: 1, correct: 0 });
  { const pd = await svc.publicDaily('2026-12-01', 'college', now0); check('public daily', [pd.question.text, 'answer' in pd.question, pd.stats], ['Daily one?', false, null]); }
  check('public check', await svc.checkPublicDaily('2026-12-01', 'college', 1, now0), { correct: true, correct_index: 1, explanation: 'y it is' });
  await rejects('public daily future day', svc.publicDaily('2026-12-02', 'college', now0), 404);
  await rejects('public daily bad day', svc.publicDaily('../etc', 'college', now0), 404);
  await rejects('public check bad choice', svc.checkPublicDaily('2026-12-01', 'college', 9, now0), 400);
  check('no daily before launch', (await svc.daily('u1', T('2026-11-20T10:00:00+05:30'))).available, false);
  await rejects('daily needs registration', svc.daily('nobody', now0), 403, 'not_registered');

  // Practice
  const pp = await svc.practicePaper('u1', now0);
  check('practice size', pp.items.length, 10);
  const ppAnswers = pp.items.map((it: any) => ({ id: it.id, order: it.order, choice: 0 }));
  const ps = await svc.scorePractice('u1', { items: ppAnswers });
  check('practice scored all', ps.total, 10);

  // Test: closed before the window
  const before = T('2026-12-20T10:00:00+05:30');
  await rejects('test before window', svc.startAttempt(S(), 'u1', before), 403, 'closed');
  // Dry run for staff only
  const dry = S({ dry_run_emails: ['staff@tieedu.in'] });
  const dv = await svc.startAttempt(dry, 'u3', before);
  check('dry run attempt', [dv.dry_run, dv.questions.length], [true, 25]);
  ok('dry runner can start', ((await svc.me(dry, 'u3', 'x', before)) as any).can_start);

  // Real window
  const t0 = T('2026-12-20T11:05:00+05:30');
  const v1 = await svc.startAttempt(S(), 'u1', t0);
  check('paper served', [v1.status, v1.questions.length, v1.answers.length], ['open', 25, 25]);
  ok('no answers leak', v1.questions.every((q: any) => !('answer' in q) && !('explanation' in q)));
  const again = await svc.startAttempt(S(), 'u1', t0 + 60_000);
  check('resume same paper', again.questions.map((q: any) => q.id), v1.questions.map((q: any) => q.id));
  // Answer everything right using the shown order.
  const att = (await store.getAttempt('u1'))!;
  const qmap = await store.questionsByIds(att.question_ids);
  for (let i = 0; i < 25; i++) {
    const right = att.option_orders[i].indexOf(qmap.get(att.question_ids[i])!.answer);
    await svc.answer('u1', { index: i, choice: i < 20 ? right : (right + 1) % 4 }, t0 + 120_000 + i * 1000);
  }
  await svc.answer('u1', { index: 24, choice: null }, t0 + 200_000);
  await rejects('bad index', svc.answer('u1', { index: 25, choice: 0 }, t0 + 200_000), 400);
  await rejects('bad option', svc.answer('u1', { index: 0, choice: 4 }, t0 + 200_000), 400);
  check('tab switches', [(await svc.tabSwitch('u1')).tab_switches, (await svc.tabSwitch('u1')).tab_switches, (await svc.tabSwitch('u1')).warning], [1, 2, true]);
  const sub = await svc.submit('u1', t0 + 600_000);
  check('submitted', [sub.status, sub.answered], ['submitted', 24]);
  const done = (await store.getAttempt('u1'))!;
  check('score 20 right = 160', [done.score, done.correct, done.time_ms], [160, 20, 600_000]);
  await rejects('answer after submit', svc.answer('u1', { index: 0, choice: 0 }, t0 + 610_000), 409, 'submitted');
  await rejects('second start', svc.startAttempt(S(), 'u1', t0 + 620_000), 409, 'submitted');
  await rejects('result before publish', svc.result(S(), 'u1', t0 + 620_000), 403, 'not_published');

  // u2 answers 2 right, fast. u4 runs out of time.
  await svc.startAttempt(S(), 'u2', t0);
  const a2 = (await store.getAttempt('u2'))!;
  const q2 = await store.questionsByIds(a2.question_ids);
  const right2 = (i: number) => a2.option_orders[i].indexOf(q2.get(a2.question_ids[i])!.answer);
  await svc.answer('u2', { index: 0, choice: right2(0) }, t0 + 10_000);
  // The second answer's own save never arrived; it rides on the submit. The list's null for
  // question 1 must not clear the stored answer.
  const sent2: (number | null)[] = a2.question_ids.map(() => null);
  sent2[1] = right2(1);
  await svc.submit('u2', t0 + 60_000, sent2);
  check('answer sent with submit is kept', [(await store.getAttempt('u2'))!.correct, (await store.getAttempt('u2'))!.answers.slice(0, 2)], [2, [right2(0), right2(1)]]);
  await rejects('starts paused', svc.startAttempt(S({ starts_paused: true }), 'u4', t0), 503, 'paused');
  check('extra time granted', (await svc.setExtraTime('u4', 10)).extra_minutes, 10);
  check('extra time capped', (await svc.setExtraTime('u2', 99)).extra_minutes, 30);
  check('extra time list', (await store.extraTimeList()).map((r: any) => [r.user_id, r.extra_minutes]).sort(), [['u2', 30], ['u4', 10]]);
  const v4 = await svc.startAttempt(S(), 'u4', t0);
  check('extra time: 35 minutes, 84 s a question', [new Date(v4.deadline_at).getTime() - t0, v4.per_question_seconds], [35 * 60_000, 84]);
  {
    const lc = await store.liveCounts(new Date(t0 + 60_000).toISOString());
    check('war room counts', [lc.open_now, lc.started, lc.submitted], [1, 3, 2]);
    ok('war room per minute', lc.starts_per_minute.reduce((n, m) => n + m.n, 0) === 3);
  }
  check('help request', await svc.askHelp('u4', { category: 'disconnected', message: 'My internet dropped for a minute' }, t0 + 120_000), { ok: true });
  await rejects('help needs a message', svc.askHelp('u4', { category: 'other', message: 'hi' }, t0), 400);
  check('help inbox', (await store.listHelp('open')).map((h: any) => [h.user_id, h.category, h.attempt]), [['u4', 'disconnected', 'open']]);
  ok('help closed', await store.closeHelp((await store.listHelp('open'))[0].id));
  check('public info moves with extension', svc.publicInfo(S({ extend_minutes: 15, banner: { text: 'Hi', level: 'info' } }), 5).dates.last_start,
    new Date(T('2026-12-20T13:50:00+05:30')).toISOString());
  await rejects('answer after deadline', svc.answer('u4', { index: 0, choice: 0 }, t0 + 36 * 60_000), 409, 'submitted');
  check('auto-submitted at deadline', [(await store.getAttempt('u4'))!.status, (await store.getAttempt('u4'))!.time_ms], ['submitted', 35 * 60_000]);
  // u5 (junior) starts and abandons; compute closes it.
  const pool5 = await svc.startAttempt(S(), 'u5', t0).catch((e) => e);
  check('junior bank too small', pool5?.code, 'no_bank');

  const computed = await svc.computeResults(T('2026-12-20T14:01:00+05:30'));
  check('ranked college only real attempts', computed.ranked, { junior: 0, senior: 0, college: 3 });
  {
    const ir = await svc.runIntegrity();
    check('integrity checked', ir.checked, 3);
    check('integrity list matches', (await store.flaggedList()).length, ir.flagged);
    await store.writeFlags(new Map([['u4', ['test reason']]]));
    check('flag written', (await store.flaggedList()).map((r: any) => [r.user_id, r.flag_reasons]), [['u4', 'test reason']]);
    ok('flag cleared', await store.clearFlag('u4'));
    check('flag gone', (await store.flaggedList()).length, 0);
  }
  const pub = S({ results_published: true });
  const res1 = await svc.result(pub, 'u1', T('2026-12-20T15:30:00+05:30'));
  check('u1 result', [res1.score, res1.rank_national, res1.rank_institution, res1.review.length], [160, 1, 1, 25]);
  ok('review has explanations', res1.review.every((r: any) => typeof r.explanation === 'string' && r.correct_index >= 0));
  check('topics add up', Object.values(res1.topics).reduce((s: number, t: any) => s + t.total, 0), 25);
  const res4 = await svc.result(pub, 'u4', T('2026-12-20T15:30:00+05:30'));
  check('u4 last, third at GLA', [res4.rank_national, res4.rank_institution, res4.score], [3, 3, 0]);
  const b = await svc.board(pub, { track: 'college' });
  check('board names', b.rows.map((r: any) => [r.rank, r.name]), [[1, 'Arjun Verma'], [2, 'Meera Iyer'], [3, 'Late Larry']]);
  const bi = await svc.board(pub, { track: 'college', scope: 'institution', filter: 'gla' });
  check('institution board', bi.rows.map((r: any) => r.name), ['Arjun Verma', 'Meera Iyer', 'Late Larry']);
  await rejects('board before publish', svc.board(S(), { track: 'college' }), 403);
  const meDone = (await svc.me(pub, 'u1', 'x', T('2026-12-20T15:30:00+05:30'))) as any;
  check('me result', [meDone.attempt.result.score, meDone.attempt.result.rank_national, meDone.badges.includes('elite')], [160, 1, true]);
  check('dry run kept out of ranks', (await store.getAttempt('u3'))!.rank_national, null);
  check('dry runs wiped', await store.deleteDryRuns(), 1);
  ok('award set', await store.setAward('u1', 'champion'));
  check('finalists', (await store.topOfTrack('college', 2)).map((r: any) => r.user_id), ['u1', 'u2']);

  // --- Phase 4: stats, report, public page, Hall of Fame ------------------------
  {
    const st = await store.readTrackStats('college');
    check('track stats stored', [st.n, st.states['Uttar Pradesh']], [3, 3]);
    const pubS = S({ results_published: true });
    const r1 = (await svc.result(pubS, 'u1', T('2026-12-20T15:30:00+05:30'))) as any;
    ok('report has national topics', r1.national && r1.national.students === 3 && Object.keys(r1.national.topics).length > 0);
    check('report state beat', r1.state_beat, 100);
    check('report not public yet', [r1.result_public, r1.public_path.startsWith('/aiq/r/AIQ-')], [false, true]);
    const code1 = (await store.getRegistration('u1'))!.ref_code;
    await rejects('public result needs opt-in', svc.publicResult(pubS, code1), 404);
    await store.updateRegistration('u1', { result_public: true });
    await rejects('public result needs published results', svc.publicResult(S(), code1), 404);
    const pr = await svc.publicResult(pubS, code1.toLowerCase());
    check('public result', [pr.name, pr.score, pr.band, pr.rank_national, 'email' in pr], ['Arjun Verma', 160, 'pioneer', 1, false]);
    await rejects('public result unknown code', svc.publicResult(pubS, 'AIQ-NOPE'), 404);
    const hof = await svc.hallOfFame(pubS);
    const col = hof.tracks.find((t: any) => t.track === 'college')!;
    check('hall of fame awards', col.awards.map((a: any) => [a.award, a.name]), [['champion', 'Arjun Verma']]);
    check('hall of fame top 10', col.top10.map((r: any) => r.rank), [1, 2, 3]);
    check('hall of fame state topper', col.state_toppers.map((r: any) => [r.state, r.name]), [['Uttar Pradesh', 'Arjun Verma']]);
    check('campuses need 30 tested', hof.campuses, []);
    check('campus board with a low bar', (await store.topCampuses(1, 5)).map((c) => [c.name, c.tested]), [['GLA University', 3]]);
    await rejects('hall of fame before results', svc.hallOfFame(S()), 403);
    check('top 1% list', (await store.eliteList()).map((r: any) => r.user_id), ['u1']);
    check('parent result targets need a test', (await store.emailTargets('results_parent', 10)).length, 0);
  }
  const list = await store.listRegistrations({ limit: 10, offset: 0, q: 'gla' });
  check('admin search', list.total, 4);

  // --- Phase 2: warm-ups -----------------------------------------------------
  await store.insertQuestions(Array.from({ length: 12 }, (_, i) => ({ ...mkQ(200 + i, 'all', 'warmup') })).map(({ id, active, ...q }) => q), isoNow);
  const w19 = T('2026-11-29T19:30:00+05:30');
  await rejects('warm-up closed on a weekday', warmup.start(S(), 'u1', T('2026-11-30T19:30:00+05:30')), 403, 'closed');
  const ws = await warmup.start(S(), 'u1', w19);
  check('warm-up started', [ws.round, ws.questions.length, ws.status, ws.dry_run], ['w1', 10, 'open', false]);
  check('warm-up same on restart', (await warmup.start(S(), 'u1', w19 + 1000)).questions.map((q: any) => q.id), ws.questions.map((q: any) => q.id));
  const wq = await store.questionsByIds(ws.questions.map((q: any) => q.id));
  const wa = await store.getWarmup('u1', 'w1');
  for (let i = 0; i < 10; i++) {
    const right = wa!.option_orders[i].indexOf(wq.get(wa!.question_ids[i])!.answer);
    await warmup.answer('u1', { round: 'w1', index: i, choice: i < 7 ? right : (right + 1) % 4 }, w19 + 5000);
  }
  await rejects('warm-up bad round', warmup.answer('u1', { round: 'zz', index: 0, choice: 0 }, w19), 404);
  const wsub = await warmup.submit('u1', 'w1', w19 + 60_000);
  check('warm-up scored', [wsub.status, wsub.result!.correct, wsub.result!.score, wsub.result!.max_score, wsub.result!.rank], ['submitted', 7, 70, 100, { rank: 1, of: 1 }]);
  check('warm-up review hidden while live', wsub.review, null);
  await rejects('warm-up once', warmup.start(S(), 'u1', w19 + 120_000), 409, 'submitted');
  // u2 starts late: the attempt ends with the round, then the board closes it.
  await warmup.start(S(), 'u2', T('2026-11-29T20:55:00+05:30'));
  check('late start ends with the round', (await store.getWarmup('u2', 'w1'))!.deadline_at, new Date('2026-11-29T21:00:00+05:30').toISOString());
  const wb = await warmup.board('w1', 'college', T('2026-11-29T21:10:00+05:30'));
  check('warm-up board', wb.rows.map((r: any) => [r.rank, r.name, r.correct]), [[1, 'Arjun Verma', 7], [2, 'Meera Iyer', 0]]);
  const wAfter = await warmup.get('u1', 'w1', T('2026-11-29T21:10:00+05:30'));
  ok('warm-up review after close', Array.isArray(wAfter.review) && wAfter.review!.length === 10 && wAfter.review!.every((r: any) => r.correct_index >= 0));
  const ov = await warmup.overview(S(), 'u1', T('2026-11-30T10:00:00+05:30'));
  check('warm-up overview', ov.rounds.map((r: any) => [r.id, r.status, r.mine?.correct ?? null]), [['w1', 'closed', 7], ['w2', 'upcoming', null], ['w3', 'upcoming', null]]);
  ok('warm-up topper badge', ((await svc.me(S(), 'u1', 'x', T('2026-11-30T10:00:00+05:30'))) as any).badges.includes('warmup_topper'));
  const dryEmail = (await store.getRegistration('u4'))!.email;
  const wdry = await warmup.start(S({ dry_run_emails: [dryEmail] }), 'u4', T('2026-11-30T10:00:00+05:30'));
  check('staff dry-run warm-up', [wdry.round, wdry.dry_run], ['w2', true]);
  check('dry-run warm-ups wiped', await store.deleteDryRunWarmups(), 1);
  check('warm-up finishers', (await store.warmupFinishers()).map((w) => w.user_id).sort(), ['u1', 'u2']);
  {
    // u4 plays w2: the answers ride on the submit (saves lost on the way).
    const s4 = T('2026-12-06T19:10:00+05:30');
    await warmup.start(S(), 'u4', s4);
    const w4 = (await store.getWarmup('u4', 'w2'))!;
    const q4 = await store.questionsByIds(w4.question_ids);
    const sent = w4.question_ids.map((id, i) => w4.option_orders[i].indexOf(q4.get(id)!.answer));
    check('warm-up answers sent with submit', (await warmup.submit('u4', 'w2', s4 + 60_000, sent)).result!.correct, 10);
    // u5 plays w2 but submits long after the deadline: the list is ignored.
    await warmup.start(S(), 'u5', s4);
    const w5 = (await store.getWarmup('u5', 'w2'))!;
    const q5 = await store.questionsByIds(w5.question_ids);
    const late5 = w5.question_ids.map((id, i) => w5.option_orders[i].indexOf(q5.get(id)!.answer));
    check('too-late answers ignored', (await warmup.submit('u5', 'w2', s4 + 11 * 60_000, late5)).result!.correct, 0);
  }

  // --- Phase 2: ambassadors ----------------------------------------------------
  const amb = await svc.ambassadorStatus('u1');
  check('ambassador friends', [amb.friends, amb.needed, amb.can_apply, amb.application], [1, 10, false, null]);
  await rejects('ambassador needs 10 friends', svc.applyAmbassador('u1', {}), 403, 'not_enough');
  await store.applyAmbassador('u1', 12, 'I run the AI club', isoNow);
  ok('ambassador approved', await store.decideAmbassador('u1', 'approved', isoNow));
  check('ambassador board', (await svc.ambassadorBoard()).rows.map((r: any) => [r.rank, r.name, r.friends]), [[1, 'Arjun Verma', 1]]);
  ok('ambassador badge', ((await svc.me(S(), 'u1', 'x', now0)) as any).badges.includes('ambassador'));

  // --- Phase 2: reminder emails ------------------------------------------------
  check('parent targets', (await store.emailTargets('parent', 10)).map((t) => t.user_id), ['u5']);
  const wel = await store.emailTargets('welcome', 10);
  check('welcome targets', wel.length, 5);
  await store.logEmails([{ user_id: 'u1', kind: 'welcome', status: 'sent' }], isoNow);
  check('logged not sent twice', (await store.emailTargets('welcome', 10)).map((t) => t.user_id).includes('u1'), false);
  ok('opt out', await store.setEmailOptOut('u2', true));
  check('opted out skips reminders', (await store.emailTargets('d1', 10)).map((t) => t.user_id).includes('u2'), false);
  check('opted out still gets results', (await store.emailTargets('results', 10)).map((t) => t.user_id).includes('u2'), true);
  check('since filter', (await store.emailTargets('welcome', 10, { since: '2099-01-01' })).length, 0);
  check('email counts', (await store.emailCounts()).welcome, { sent: 1 });
  check('emails off: nothing sent', await aiqEmails.sendDueEmails(S(), T('2026-12-19T19:00:00+05:30')), {});
  const offRun = await aiqEmails.sendDueEmails(S({ emails: 'on' }), T('2026-12-19T19:00:00+05:30'));
  check('mailer off: nothing sent, error kept', [offRun, !!aiqEmails.lastEmailRun()?.error], [{}, true]);
  await pg.close();
  setAiqDb(null);
}

flow()
  .catch((e) => { fail++; console.log('FAIL flow threw', e); })
  .finally(() => {
    console.log(`aiq: ${pass} passed, ${fail} failed`);
    if (fail) process.exit(1);
  });

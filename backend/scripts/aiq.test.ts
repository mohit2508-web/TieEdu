// ============================================================================
// AIQ India 2026 (AIQ_INDIA_2026_PLAN.md): dates, registration rules, paper
// building, scoring, ranking, and the whole student flow on real SQL (PGlite).
//   npm run test:aiq
// ============================================================================
import { PGlite } from '@electric-sql/pglite';
import {
  AIQ, AIQ_BANDS, MAX_SCORE, DEFAULT_SETTINGS, bandOf, AiqSettings, Question, addDays, buildPaper, displayName, inviterFirstName, istDay, normalizePhone, phaseOf,
  rankTrack, readSettings, registrationOpen, scorePaper, streakOf, testStartOpen, validateQuestion, validateRegistration,
} from '../src/aiq/engine';
import { setAiqDb } from '../src/aiq/db';
import * as store from '../src/aiq/store';
import * as svc from '../src/aiq/service';
import { buildPartnerPosterPdf } from '../src/aiq/poster';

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
  { registration: 'on', test: 'auto', results_published: true, dry_run_emails: ['a@b.in'] });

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
const mkQ = (i: number, track: any = 'all', kind: any = 'test'): Question => ({
  id: `q${i}`, track, kind, topic: TOPICS[i % 5], text: `Question ${i}?`, options: [`A${i}`, `B${i}`, `C${i}`, `D${i}`],
  answer: i % 4, explanation: `because ${i}`, image_url: '', day: null, active: true,
});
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
  check('streak 1', ((await svc.me(regOn, 'u1', 'x', now0)) as any).daily, { streak: 1, answered: 1, correct: 0 });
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
  for (let i = 0; i < 2; i++) await svc.answer('u2', { index: i, choice: a2.option_orders[i].indexOf(q2.get(a2.question_ids[i])!.answer) }, t0 + 10_000);
  await svc.submit('u2', t0 + 60_000);
  await svc.startAttempt(S(), 'u4', t0);
  await rejects('answer after deadline', svc.answer('u4', { index: 0, choice: 0 }, t0 + 26 * 60_000), 409, 'submitted');
  check('auto-submitted at deadline', [(await store.getAttempt('u4'))!.status, (await store.getAttempt('u4'))!.time_ms], ['submitted', 25 * 60_000]);
  // u5 (junior) starts and abandons; compute closes it.
  const pool5 = await svc.startAttempt(S(), 'u5', t0).catch((e) => e);
  check('junior bank too small', pool5?.code, 'no_bank');

  const computed = await svc.computeResults(T('2026-12-20T14:01:00+05:30'));
  check('ranked college only real attempts', computed.ranked, { junior: 0, senior: 0, college: 3 });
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
  const list = await store.listRegistrations({ limit: 10, offset: 0, q: 'gla' });
  check('admin search', list.total, 4);
  await pg.close();
  setAiqDb(null);
}

flow()
  .catch((e) => { fail++; console.log('FAIL flow threw', e); })
  .finally(() => {
    console.log(`aiq: ${pass} passed, ${fail} failed`);
    if (fail) process.exit(1);
  });

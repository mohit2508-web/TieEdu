// ============================================================================
// Company Readiness Programme (prep.tieedu.in) — HACKWITHINFY_CAMPUS_PLAN.md §16–§19.
// Pure rules + the full flow on real SQL (PGlite): programmes, syllabus,
// roster, separate login, entitlements, add-ons, tests, readiness, pricing,
// purchases and anti-theft.
//   npm run test:pp
// ============================================================================
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-for-pp-portal-0123456789abcdef';
/* eslint-disable @typescript-eslint/no-var-requires */
const { PGlite } = require('@electric-sql/pglite');
const jwt = require('jsonwebtoken');
const E = require('../src/pp/engine');
const { setPpDb } = require('../src/pp/db');
const S = require('../src/pp/service');
const A = require('../src/pp/auth');
const { seedPpProgrammes } = require('../src/pp/seed');
const { ppClaims } = require('../src/pp/bridge');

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
    fail++; console.log(`FAIL ${name}: did not throw`);
  } catch (e: any) {
    check(`${name} status`, e?.status, status);
    if (code) check(`${name} code`, e?.code, code);
  }
}

// --- pure rules ---------------------------------------------------------------
{
  const cfg = E.templateConfig('coding_contest');
  check('tier for 75', E.tierFor(cfg, 75), 'A');
  check('tier for 30', E.tierFor(cfg, 30), 'B');
  check('tier for 5', E.tierFor(cfg, 5), 'C');
  check('tier with no diagnostic', E.tierFor(cfg, null), 'C');
  check('week before start', E.currentWeek('2027-01-10', '2027-01-09'), -1);
  check('week 0', E.currentWeek('2027-01-10', '2027-01-16'), 0);
  check('week 1', E.currentWeek('2027-01-10', '2027-01-17'), 1);

  const bad = E.cleanConfig({ ...cfg, readiness: { ...cfg.readiness, parts: [{ key: 'tests', weight: 50 }] } });
  ok('weights must add to 100', 'errors' in bad && bad.errors.some((x: string) => x.includes('100')));
  const noZero = E.cleanConfig({ ...cfg, tiers: [{ key: 'A', label: 'A', min_pct: 50 }] });
  ok('lowest tier starts at 0', 'errors' in noZero);
  ok('template config is valid', 'value' in E.cleanConfig(cfg));

  const base = { results: [], quizzesReleased: 0, quizzesPassed: 0, problemsReleased: 0, problemsDone: 0, activeDays: [], today: '2027-01-21', daysInProgramme: 10 };
  check('no mock → no score', E.computeReadiness(cfg, base).score, null);
  // tests: best 2 of last 3 = (80+70)/2 = 75; mastery 2/4 = 50; practice 5/10 = 50; consistency 11 days window, 11 active = 100
  const days = Array.from({ length: 11 }, (_, k) => new Date(Date.parse('2027-01-21T00:00:00Z') - k * 86400000).toISOString().slice(0, 10));
  const r = E.computeReadiness(cfg, { ...base, results: [{ kind: 'weekly', pct: 40, at: '1' }, { kind: 'weekly', pct: 80, at: '2' }, { kind: 'quiz', pct: 10, at: '3' }, { kind: 'mock', pct: 70, at: '4' }], quizzesReleased: 4, quizzesPassed: 2, problemsReleased: 10, problemsDone: 5, activeDays: days });
  // (75*45 + 50*25 + 100*15 + 50*15) / 100 = 33.75+12.5+15+7.5 = 68.75 → 69
  check('readiness score', r.score, 69);
  check('readiness band', r.band?.key, 'mid');
  check('next best part', r.next?.key, 'mastery');

  const plan = { id: 'p', kind: 'plan', audience: 'university', price_paise: 200000, min_seats: 100, volume: [{ min: 300, price_paise: 150000 }, { min: 600, price_paise: 120000 }] };
  check('seat price base', E.seatPrice(plan, 120), 200000);
  check('seat price step 300', E.seatPrice(plan, 450), 150000);
  check('seat price step 600', E.seatPrice(plan, 700), 120000);
  ok('min seats enforced', !!E.quote(plan, [], 50).error);
  const addon = { id: 'a', kind: 'addon', audience: 'university', price_paise: 50000, min_seats: 0, volume: [] };
  check('quote total', E.quote(plan, [addon], 300).total_paise, 300 * 150000 + 300 * 50000);

  const marked = E.markText('One. Two. Three. Four. Five. Six. Seven. Eight. Nine.', 'acc1', 'sec');
  check('hidden mark round trip', E.readMark(marked), E.markFor('acc1', 'sec'));
  check('mark is invisible text', marked.replace(/[​‌]/g, ''), 'One. Two. Three. Four. Five. Six. Seven. Eight. Nine.');
  check('watermark stable', E.watermarkCode('s', 'a', 'i', '2027-01-01'), E.watermarkCode('s', 'a', 'i', '2027-01-01'));
  ok('watermark differs per account', E.watermarkCode('s', 'a', 'i', 'd') !== E.watermarkCode('s', 'b', 'i', 'd'));

  const roster = E.parseRoster('Name,Email,Roll No,Branch\n"Rao, Asha",ASHA@x.in,21CS1,CSE\nBad,not-an-email,2,IT\nAsha Again,asha@x.in,3,IT\n');
  check('roster rows', roster.rows.length, 1);
  check('roster quoted name', roster.rows[0].name, 'Rao, Asha');
  check('roster email lowercased', roster.rows[0].email, 'asha@x.in');
  check('roster errors', roster.errors.length, 2);

  check('alerts quiet', E.alertsFor({ lastActiveDay: '2027-01-20', today: '2027-01-21', missedLastMock: false, scoreDrop: 0, registeredExt: true, registrationDue: null }).length, 0);
  check('alerts all', E.alertsFor({ lastActiveDay: null, today: '2027-02-01', missedLastMock: true, scoreDrop: 20, registeredExt: false, registrationDue: '2027-02-06' }).length, 4);
}

// --- full flow on PGlite -----------------------------------------------------------
async function flow() {
  const pg = new PGlite();
  setPpDb((text: string, params: any[]) => pg.query(text, params));

  check('seed creates programme', await seedPpProgrammes(), 1);
  check('seed is idempotent', await seedPpProgrammes(), 0);
  const hwi = await S.getProgramme('hackwithinfy-2027');
  check('seeded as draft', hwi.status, 'draft');
  check('seeded plans are off', (await S.listPlans(hwi.id)).filter((p: any) => p.active).length, 0);
  await rejects('draft not public', S.publicProgramme('hackwithinfy-2027'), 404);

  // A second company, same engine (§19).
  const tcs = await S.createProgramme('t', { slug: 'tcs-nqt-2027', company: 'TCS', name: 'TCS NQT 2027', template: 'aptitude_mass' });
  check('second programme template', tcs.config.weeks, 8);
  await rejects('duplicate slug', S.createProgramme('t', { slug: 'tcs-nqt-2027', company: 'TCS', name: 'x' }), 409);

  // Content: problem with hidden tests, a quiz, a tier-only lesson, a future week, an interview item.
  const prob = await S.upsertItem('t', { kind: 'problem', title: 'Two sums', body_md: 'Read the input. Sort it. Use two pointers. Count pairs. Print the count. Watch overflow. Test edge cases. Submit early. Then improve.', data: { statement: 's', samples: [{ in: '1', out: '1' }], hidden_tests: [{ in: 'x', out: 'y' }], solution: 'secret' } });
  const quiz = await S.upsertItem('t', { kind: 'quiz', title: 'Greedy check', data: { questions: [{ q: '1+1', options: ['1', '2'], answer: 1 }, { q: '2+2', options: ['4', '5'], answer: 0 }] } });
  const tierA = await S.upsertItem('t', { kind: 'lesson', title: 'Segment trees', body_md: 'Hard.' });
  const future = await S.upsertItem('t', { kind: 'lesson', title: 'Week five secret', body_md: 'Later.' });
  const iv = await S.upsertItem('t', { kind: 'lesson', title: 'Explain your solution', body_md: 'Talk.' });
  await rejects('bad quiz rejected', S.upsertItem('t', { kind: 'quiz', title: 'x', data: { questions: [{ q: 'a', options: ['1'], answer: 3 }] } }), 400);
  const existing = (await S.getSyllabus(hwi.id)).map((s: any) => ({ item_id: s.item_id, week: s.week, tier: s.tier, role: s.role, position: s.position }));
  await S.setSyllabus('t', hwi.id, [
    ...existing,
    { item_id: prob.id, week: 1 }, { item_id: quiz.id, week: 1 }, { item_id: tierA.id, week: 1, tier: 'A' }, { item_id: future.id, week: 5 },
    { item_id: iv.id, week: 0, addon: 'interview' },
  ]);
  await rejects('unknown tier rejected', S.setSyllabus('t', hwi.id, [{ item_id: prob.id, tier: 'Z' }]), 400);

  // College cohort that started 8 days ago → week 1.
  const today = E.istToday();
  const start = new Date(Date.parse(today + 'T00:00:00Z') - 8 * 86400000).toISOString().slice(0, 10);
  const end = new Date(Date.parse(today + 'T00:00:00Z') + 90 * 86400000).toISOString().slice(0, 10);
  const cohort = await S.createCohort('t', { programme_id: hwi.id, kind: 'college', college_id: 'col-gla', name: 'GLA · 2028', starts_on: start, ends_on: end, seats: 3, addons: ['interview'] });
  const imp = await S.importRoster('t', cohort.id, 'name,email,roll\nAsha,asha@x.in,R1\nBhanu,bhanu@x.in,R2\n');
  check('roster imported', [imp.added, imp.created, imp.invites.length], [2, 2, 2]);
  await rejects('seat limit', S.importRoster('t', cohort.id, 'name,email\nC,c@x.in\nD,d@x.in\n'), 400);

  // Separate login (§17.1).
  const asha = (await pg.query(`SELECT id FROM pp_account WHERE email='asha@x.in'`)).rows[0].id;
  const noPw = await A.login('asha@x.in', 'whatever1', 'Chrome/1 Windows', '1.1.1.1');
  check('login before password', noPw.code, 'no_password');
  await rejects('bad invite', S.setPasswordWithInvite('nope', 'abcd1234'), 400);
  await S.setPasswordWithInvite(imp.invites.find((x: any) => x.email === 'asha@x.in').link_token, 'secret123');
  await rejects('invite single use', S.setPasswordWithInvite(imp.invites.find((x: any) => x.email === 'asha@x.in').link_token, 'secret123'), 400);
  check('wrong password', (await A.login('asha@x.in', 'wrong1234', 'ua', null)).status, 401);
  const l1 = await A.login('ASHA@x.in', 'secret123', 'Chrome/1 Windows', null);
  ok('login 1', l1.ok);
  ok('login 2', (await A.login('asha@x.in', 'secret123', 'Safari/1 iPhone', null)).ok);
  const l3 = await A.login('asha@x.in', 'secret123', 'Firefox/1 Linux', null);
  check('third device refused', [l3.status, l3.code, l3.sessions?.length], [409, 'device_limit', 2]);
  const l1sid = jwt.decode(l1.token).sid;
  ok('replace a device', (await A.login('asha@x.in', 'secret123', 'Firefox/1 Linux', null, l3.sessions.find((x: any) => x.id !== l1sid).id)).ok);

  // Token checks: a tieedu.in token is refused; a prep token verifies.
  const mkRes = () => { const r: any = { code: 0, body: null, status(c: number) { r.code = c; return r; }, json(b: any) { r.body = b; return r; }, clearCookie() {} }; return r; };
  const mainToken = jwt.sign({ sub: asha, role: 'student' }, process.env.JWT_SECRET);
  let res = mkRes();
  let nexted = false;
  await A.requirePp({ cookies: { pp_session: mainToken } } as any, res, () => { nexted = true; });
  check('tieedu.in token refused', [res.code, nexted], [401, false]);
  res = mkRes();
  const req: any = { cookies: { pp_session: l1.token } };
  await A.requirePp(req, res, () => { nexted = true; });
  check('prep token accepted', [nexted, req.pp?.account.email], [true, 'asha@x.in']);
  ok('prep token is not a tieedu.in token', (() => { try { jwt.verify(l1.token, process.env.JWT_SECRET); return false; } catch { return true; } })());

  // Student context + Train (§16.2).
  const ctx = await S.studentCtx(asha, 'hackwithinfy-2027');
  check('week from cohort start', ctx.week, 1);
  check('college gives core only', ctx.addons, ['core']);
  const train = await S.trainView(ctx);
  const titles = train.weeks.flatMap((w: any) => w.items.map((i: any) => i.title));
  ok('week 1 problem visible', titles.includes('Two sums'));
  ok('tier A lesson hidden from untiered', !titles.includes('Segment trees'));
  ok('future week titles hidden', !titles.includes('Week five secret'));
  check('future week shows count only', train.weeks.find((w: any) => w.week === 5)?.total, 1);
  ok('interview item not in Train', !titles.includes('Explain your solution'));
  await rejects('future item closed', S.openItem(ctx, future.id, { name: 'Asha', roll_no: 'R1', email: 'asha@x.in' }), 404);

  const opened = await S.openItem(ctx, prob.id, { name: 'Asha', roll_no: 'R1', email: 'asha@x.in' });
  ok('hidden tests never sent', opened.data.hidden_tests === undefined);
  ok('solution hidden before attempt', opened.data.solution === undefined);
  check('watermark carries roll', opened.watermark.roll, 'R1');
  check('body carries hidden mark', E.readMark(opened.body_md), E.markFor(asha, A.ppMarkSecret()));
  const qz = await S.openItem(ctx, quiz.id, { name: 'Asha', roll_no: 'R1', email: 'asha@x.in' });
  ok('quiz answers hidden', qz.data.questions.every((x: any) => x.answer === undefined));
  check('quiz scored', (await S.markItem(ctx, quiz.id, { answers: [1, 1] })).score, 50);
  check('quiz best score kept', (await S.markItem(ctx, quiz.id, { answers: [1, 0] })).score, 100);
  await S.markItem(ctx, prob.id, {});
  ok('solution after attempt', (await S.openItem(ctx, prob.id, { name: 'Asha', roll_no: 'R1', email: 'a' })).data.solution === 'secret');

  // Interview Sprint add-on: college bought it, given to qualifiers only (D23).
  check('interview locked', (await S.sectionView(ctx, 'interview')).locked, true);
  await S.grantAddon('t', cohort.id, [asha], 'interview');
  const ctx2 = await S.studentCtx(asha, 'hackwithinfy-2027');
  const sec = await S.sectionView(ctx2, 'interview');
  check('interview unlocked', [sec.locked, sec.items.map((i: any) => i.title)], [false, ['Explain your solution']]);

  // Tests on TiEEdu Exam (§16.4): diagnostic sets the tier; results idempotent.
  const diag = await S.createTest('t', { programme_id: hwi.id, title: 'Diagnostic', kind: 'diagnostic', exam_ref: 'EXAMREF0001' });
  const wk = await S.createTest('t', { programme_id: hwi.id, title: 'Week 1 mock', kind: 'weekly', week: 1, exam_ref: 'EXAMREF0002' });
  const ivTest = await S.createTest('t', { programme_id: hwi.id, title: 'Mock interview', kind: 'interview' });
  await rejects('bad exam ref', S.createTest('t', { programme_id: hwi.id, title: 'x', exam_ref: 'bad ref!' }), 400);
  check('prepare launch ok', (await S.prepareLaunch(ctx, diag.id)).id, diag.id);
  check('diagnostic result', (await S.recordResult(asha, diag.id, { score: 7, max_score: 10, pct: null })).status, 'processed');
  check('duplicate result ignored', (await S.recordResult(asha, diag.id, { score: 1, max_score: 10, pct: null })).duplicate, true);
  await rejects('test taken once', S.prepareLaunch(ctx, diag.id), 409);
  const ctx3 = await S.studentCtx(asha, 'hackwithinfy-2027');
  check('diagnostic set tier A', ctx3.tier, 'A');
  ok('tier A lesson now visible', (await S.trainView(ctx3)).weeks.flatMap((w: any) => w.items.map((i: any) => i.title)).includes('Segment trees'));
  await S.recordResult(asha, wk.id, { score: null, max_score: null, pct: 80 });
  const track = await S.trackView(ctx3);
  ok('readiness after a mock', typeof track.readiness.score === 'number');
  check('no-exam test cannot launch', (await S.testsView(ctx3)).find((t: any) => t.id === ivTest.id).on_exam_portal, false);

  // Bridge claims use "pp:" ids.
  const claims = await ppClaims({ user_id: `pp:${asha}`, test_id: wk.id, provider_exam_id: 'EXAMREF0002', return_url: '' });
  check('bridge claims', [claims?.email, claims?.drive_id], ['asha@x.in', S.PP_DRIVE]);
  check('bridge refuses non-prep ids', await ppClaims({ user_id: asha, test_id: wk.id, provider_exam_id: '', return_url: '' }), null);

  // TPO / Network view.
  const prog = await S.cohortProgress(cohort.id);
  check('cohort students', prog.totals.students, 2);
  ok('bhanu needs attention', prog.students.find((s: any) => s.email === 'bhanu@x.in').alerts.length > 0);
  check('band counts add up', prog.bands.reduce((n: number, b: any) => n + b.count, 0), prog.totals.scored);

  // Redesign additions: week titles, position/next, rank, target, result parts, profile + photo.
  {
    const tr = await S.trainView(ctx3);
    check('week title shown', tr.weeks.find((w: any) => w.week === 1)?.title, 'Complexity, arrays, prefix sums and hashing');
    ok('locked week has an opening date', !!tr.weeks.find((w: any) => w.week === 5)?.opens_on);
    ok('open totals', tr.total >= tr.done && tr.total > 0);
    const op = await S.openItem(ctx3, prob.id, { name: 'Asha', roll_no: 'R1', email: 'a' });
    check('position in week', [op.position.index > 0, op.position.total >= 2], [true, true]);
    ok('next item given', op.next === null || typeof op.next.title === 'string');
    const rk = await S.batchRank(ctx3);
    check('rank of asha', [rk?.rank, rk?.total], [1, 2]);
    const trk = await S.trackView(ctx3);
    ok('target band computed', trk.target === null || (typeof trk.target.band === 'string' && typeof trk.target.min === 'number'));
    const td = await S.todayView(ctx3);
    check('today week title', td.week_title, 'Complexity, arrays, prefix sums and hashing');
    check('today last mock', td.last_mock, 80);
    // Parts from exam sections
    const t2 = await S.createTest('t', { programme_id: hwi.id, title: 'Parts mock', kind: 'mock', exam_ref: 'EXAMREF0009' });
    await S.recordResult(asha, t2.id, { score: 150, max_score: 300, pct: null, sections: [{ title: 'P1', score: 100, max: 100 }, { title: 'P2', score: 50, max: 100 }, { title: 'P3', score: 0, max: 100 }] });
    const tv = (await S.testsView(ctx3)).find((t: any) => t.id === t2.id);
    check('result parts', tv.result.parts.map((x: any) => x.state), ['full', 'partial', 'none']);
    // Profile
    const pr = await S.updateProfile(asha, { phone: '98765 43210', linkedin: 'https://www.linkedin.com/in/asha', github: '', code_lang: 'Java' });
    check('profile saved', [pr.phone, pr.linkedin, pr.code_lang], ['98765 43210', 'linkedin.com/in/asha', 'Java']);
    await rejects('wrong linkedin host', S.updateProfile(asha, { linkedin: 'evil.com/x' }), 400);
    // Photo
    const png = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).toString('base64');
    await S.setPhoto(asha, png);
    const ph = await S.photoOf(asha);
    check('photo stored', [ph?.type, ph?.body[1]], ['image/png', 0x50]);
    await rejects('svg refused', S.setPhoto(asha, 'data:image/svg+xml;base64,PHN2Zz4='), 400);
    await rejects('too large refused', S.setPhoto(asha, 'data:image/jpeg;base64,' + 'A'.repeat(500_000)), 400);
    check('college may see photo', await S.accountInCollege(asha, 'col-gla'), true);
    check('other college may not', await S.accountInCollege(asha, 'col-other'), false);
    await S.removePhoto(asha);
    check('photo removed', await S.photoOf(asha), null);
  }

  // Removal ends access at once (§17.2).
  const bhanu = (await pg.query(`SELECT id FROM pp_account WHERE email='bhanu@x.in'`)).rows[0].id;
  ok('bhanu has access', !!(await S.studentCtx(bhanu, 'hackwithinfy-2027')));
  await S.removeMember('t', cohort.id, bhanu);
  await rejects('removed student loses access', S.studentCtx(bhanu, 'hackwithinfy-2027'), 403, 'no_access');
  await S.updateCohort('t', cohort.id, { status: 'paused' });
  await rejects('paused contract stops access', S.studentCtx(asha, 'hackwithinfy-2027'), 403, 'no_access');
  await S.updateCohort('t', cohort.id, { status: 'active' });

  // Pricing + individual purchase (§17.3, §18).
  const plans = await S.listPlans(hwi.id);
  const selfPaced = plans.find((p: any) => p.audience === 'individual' && p.key === 'self-paced');
  const ivAddon = plans.find((p: any) => p.audience === 'individual' && p.key === 'interview');
  await S.upsertPlan('t', hwi.id, { ...selfPaced, price_paise: 99900, active: true }, selfPaced.id);
  await S.upsertPlan('t', hwi.id, { ...ivAddon, price_paise: 49900, active: true }, ivAddon.id);
  const hybrid = plans.find((p: any) => p.key === 'hybrid');
  await S.upsertPlan('t', hwi.id, { ...hybrid, price_paise: 250000, active: true, public_price: false }, hybrid.id);
  await S.updateProgramme('t', hwi.id, { status: 'published' });
  const pub = await S.publicProgramme('hackwithinfy-2027');
  check('university price hidden', pub.plans.find((p: any) => p.key === 'hybrid').price_paise, null);
  check('individual price shown', pub.plans.find((p: any) => p.key === 'self-paced').price_paise, 99900);
  await rejects('college student told to ask TPO', S.startPurchase('hackwithinfy-2027', { name: 'Asha', email: 'asha@x.in', plan_id: selfPaced.id }), 409, 'college_covers');
  await rejects('university plan not sold online', S.startPurchase('hackwithinfy-2027', { name: 'X', email: 'x@y.in', plan_id: hybrid.id }), 400);
  const pu = await S.startPurchase('hackwithinfy-2027', { name: 'Chetan', email: 'chetan@y.in', plan_id: selfPaced.id, addon_ids: [ivAddon.id] });
  check('quote with add-on', pu.amount_paise, 99900 + 49900);
  const ful = await S.fulfilPurchase(pu.purchase_id, 'pay_1');
  ok('buyer gets set-password token', typeof ful.invite === 'string');
  check('fulfil idempotent', (await S.fulfilPurchase(pu.purchase_id, 'pay_1')).already, true);
  const chetanCtx = await S.studentCtx(ful.account_id, 'hackwithinfy-2027');
  check('buyer rights', chetanCtx.addons.sort(), ['core', 'interview']);
  check('buyer in TiEEdu Direct', chetanCtx.cohort?.kind, 'direct');

  // "Interview Sprint only" buyer sees the sprint, not the main content.
  const only = await S.startPurchase('hackwithinfy-2027', { name: 'Divya', email: 'divya@y.in', plan_id: ivAddon.id });
  const f2 = await S.fulfilPurchase(only.purchase_id, 'pay_2');
  const dctx = await S.studentCtx(f2.account_id, 'hackwithinfy-2027');
  check('sprint-only rights', dctx.addons, ['interview']);
  check('sprint-only: no Train content', (await S.trainView(dctx)).weeks.length, 0);
  check('sprint-only: sprint open', (await S.sectionView(dctx, 'interview')).locked, false);
  await rejects('sprint-only: core test locked', S.prepareLaunch(dctx, wk.id), 403, 'addon');

  // Turnout counts only this batch, and a buyer who joined after the mock did not "miss" it.
  await pg.query(`UPDATE pp_test SET closes_at=$2 WHERE id=$1`, [wk.id, new Date(Date.now() - 3600_000).toISOString()]);
  const directId = chetanCtx.cohort.id;
  const dprog = await S.cohortProgress(directId);
  ok('turnout is per batch (≤ 100%)', dprog.totals.last_mock_turnout === null || dprog.totals.last_mock_turnout <= 100);
  ok('late joiner did not miss the mock', !dprog.students[0].alerts.includes('Missed the last mock'));

  const ov = await S.networkOverview();
  check('network sees purchases', [ov.individual.count, ov.individual.revenue_paise], [2, 99900 + 49900 + 49900]);
  check('network sees colleges', ov.colleges, 1);
  check('purchase list shows add-on', (await S.listPurchases({})).find((p: any) => p.email === 'chetan@y.in').addons, ['Interview Sprint']);

  // Leads.
  const lead = await S.createLead({ college: 'ABC Institute', contact_name: 'Dr X', email: 'tpo@abc.in', students: 400 });
  check('lead stage', (await S.updateLead('t', lead.id, { stage: 'demo' })).stage, 'demo');

  // Anti-theft: scraping guard + leak tracer.
  const code = opened.watermark.code;
  const traced = await S.traceLeak({ code });
  check('trace by watermark code', traced.matches[0]?.email, 'asha@x.in');
  const textTrace = await S.traceLeak({ text: E.markText('A. B. C. D. E. F. G. H. I.', asha, A.ppMarkSecret()) });
  ok('trace by hidden text mark', textTrace.matches.some((m: any) => m.email === 'asha@x.in'));
  for (let i = 0; i < E.SCRAPE_LIMIT; i++) await pg.query(`INSERT INTO pp_view (id, account_id, item_id, wm, at) VALUES ($1,$2,$3,'X',$4)`, [`v${i}`, asha, prob.id, new Date().toISOString()]);
  await rejects('scraping slowed', S.openItem(ctx3, prob.id, { name: 'A', roll_no: '', email: '' }), 429, 'slow_down');
  check('scraping flagged', (await S.listFlags()).filter((f: any) => f.kind === 'scraping').length, 1);

  // Copy a season (§19.3).
  const next = await S.copyProgramme('t', hwi.id, { slug: 'hackwithinfy-2028', name: 'HackWithInfy 2028' });
  check('copy keeps syllabus', (await S.getSyllabus(next.id)).length, (await S.getSyllabus(hwi.id)).length);
  check('copy blanks dates', next.config.dates.every((d: any) => d.date === ''), true);
  check('copy is draft', next.status, 'draft');
  check('copy keeps plans', (await S.listPlans(next.id)).length, plans.length);

  // HTTP: cookie login, /me routes, public page, no tieedu.in token, logout.
  {
    const express = require('express');
    const cookieParser = require('cookie-parser');
    const { ppRouter } = require('../src/routes/pp.routes');
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/pp', ppRouter);
    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}/api/pp`;
    try {
      const r0 = await fetch(`${base}/me/hackwithinfy-2027/today`);
      check('http: no cookie → 401', r0.status, 401);
      const r1 = await fetch(`${base}/me/hackwithinfy-2027/today`, { headers: { cookie: `pp_session=${mainToken}` } });
      check('http: tieedu.in token → 401', r1.status, 401);
      const pub = await fetch(`${base}/public/programmes/hackwithinfy-2027`);
      check('http: public page', pub.status, 200);
      const lead = await fetch(`${base}/public/leads`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ college: 'X', contact_name: 'Y', email: 'bad' }) });
      check('http: bad lead 400', lead.status, 400);
      // Chetan bought; set his password via the purchase invite, then sign in over HTTP.
      await S.setPasswordWithInvite(ful.invite, 'chetan123');
      const login = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'Chrome/1 Android' }, body: JSON.stringify({ email: 'chetan@y.in', password: 'chetan123' }) });
      check('http: login 200', login.status, 200);
      const setCookie = login.headers.get('set-cookie') || '';
      ok('http: cookie is httpOnly + scoped', /HttpOnly/i.test(setCookie) && /Path=\/api\/pp/i.test(setCookie));
      const cookie = setCookie.split(';')[0];
      const today = await fetch(`${base}/me/hackwithinfy-2027/today`, { headers: { cookie } });
      const tj = await today.json();
      check('http: today', [today.status, tj.programme?.slug], [200, 'hackwithinfy-2027']);
      const other = await fetch(`${base}/me/tcs-nqt-2027/today`, { headers: { cookie } });
      check('http: not bought → 403', other.status, 403);
      const adminTry = await fetch(`${base}/admin/overview`, { headers: { cookie } });
      ok('http: prep cookie is not admin', adminTry.status === 401 || adminTry.status === 403);
      const out = await fetch(`${base}/auth/logout`, { method: 'POST', headers: { cookie } });
      check('http: logout', out.status, 200);
      const after = await fetch(`${base}/me/hackwithinfy-2027/today`, { headers: { cookie } });
      check('http: session ended after logout', after.status, 401);
    } finally {
      server.close();
    }
  }

  // Disabling an account ends its sessions.
  await S.setAccountStatus('t', asha, 'disabled');
  res = mkRes();
  nexted = false;
  await A.requirePp({ cookies: { pp_session: l1.token } } as any, res, () => { nexted = true; });
  check('disabled account signed out', [res.code, nexted], [401, false]);
}

flow()
  .catch((e) => { fail++; console.error(e); })
  .finally(() => {
    console.log(`pp: ${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  });

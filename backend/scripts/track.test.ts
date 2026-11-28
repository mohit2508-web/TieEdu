// ============================================================================
// Campus Track (CAMPUS_TRACK_PLAN.md): readiness numbers, behind reasons,
// trainer flags, roster import, the scope lock allow-list, CSV escaping and
// PDFs that open. Pure — no database.
//   npm run test:track
// ============================================================================
import { PDFDocument } from 'pdf-lib';
import {
  AttRow, ScoreRow, Snapshot, buildIndex, buildOverview, computeReadiness, DEFAULT_THRESHOLDS, DEFAULT_WEIGHTS, studentMetrics,
  validateWeights, bandFor, addDays, istToday,
} from '../src/track/engine';
import { attStatus, normalizePhone, parseAttendance, parseCsv, parseDay, parseMarks, parseRoster, toCsv } from '../src/track/importer';
import { isAllowedForTrack } from '../src/middleware/trackAuth';
import { overviewPdf, studentPdf, studentsCsv, attendanceCsv, marksCsv } from '../src/track/reports';

let pass = 0;
let fail = 0;
function check(name: string, actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) pass++;
  else { fail++; console.log(`FAIL ${name}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`); }
}
const ok = (name: string, cond: boolean) => check(name, cond, true);

// --- readiness --------------------------------------------------------------
const att = (date: string, status: AttRow['status'], attentiveness: number | null = null): AttRow =>
  ({ date, status, attentiveness, reason_code: '', reason_text: '', session_id: `s-${date}` });
const sc = (date: string, kind: ScoreRow['kind'], pct: number, attempted = true): ScoreRow =>
  ({ date, kind, pct, attempted, attentiveness: null, test_id: `t-${date}-${kind}`, title: `${kind} ${date}` });

{
  const r = computeReadiness([], [], DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS, '2026-11-21');
  check('no data -> not started', [r.score, r.band], [null, 'not_started']);
}
{
  // Attendance only: 3 present + 1 late of 4 = 87.5%; consistency 4/4 = 100.
  // Weights 20 + 10 → (87.5*20 + 100*10) / 30 = 91.67 → 92
  const A = [att('2026-11-18', 'present'), att('2026-11-19', 'present'), att('2026-11-20', 'late'), att('2026-11-21', 'present')];
  const r = computeReadiness(A, [], DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS, '2026-11-21');
  check('attendance part', r.parts.attendance.value, 88);
  check('consistency part', r.parts.consistency.value, 100);
  check('weights shared when parts missing', r.score, 92);
  check('band ready', r.band, 'ready');
}
{
  // Full mix. weekly: [50, 70] both within last 4 → (50*1.5 + 70*1.5)/3 = 60
  // daily: [80, absent→0] → 40 ; attendance 1 present 1 absent → 50
  // attentiveness ratings [3,5] → mean 4 → 75 ; consistency: days 18(abs),19(present), 20 weekly, 21 weekly, 19 daily, 20 daily absent
  const A = [att('2026-11-18', 'absent', 3), att('2026-11-19', 'present', 5)];
  const S = [sc('2026-11-19', 'daily', 80), sc('2026-11-20', 'daily', 0, false), sc('2026-11-20', 'weekly', 50), sc('2026-11-21', 'mock', 70)];
  const r = computeReadiness(A, S, DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS, '2026-11-21');
  check('weekly part', r.parts.weekly.value, 60);
  check('daily part', r.parts.daily.value, 40);
  check('attendance 50', r.parts.attendance.value, 50);
  check('attentiveness 75', r.parts.attentiveness.value, 75);
  // expected days: 18, 19, 20, 21 → active: 19, 20 (weekly attempted), 21 → 3/4 = 75
  check('consistency 75', r.parts.consistency.value, 75);
  // (60*40 + 40*20 + 50*20 + 75*10 + 75*10)/100 = (2400+800+1000+750+750)/100 = 57
  check('full score', r.score, 57);
  check('band on track', r.band, 'on_track');
  // As of the 19th, only the first two days count.
  const early = computeReadiness(A, S, DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS, '2026-11-19');
  check('as-of date filters rows', early.parts.weekly.value, null);
}
{
  const A = [att('2026-11-15', 'present'), att('2026-11-16', 'absent'), att('2026-11-17', 'excused'), att('2026-11-18', 'absent'), att('2026-11-19', 'absent')];
  const r = computeReadiness(A, [], DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS, '2026-11-21');
  // consistency 1/4 = 25, minus 15 for 3 trailing absences (excused skipped) = 10
  check('absence streak penalty', r.parts.consistency.value, 10);
}
check('band edges', [bandFor(70), bandFor(69), bandFor(50), bandFor(49)], ['ready', 'on_track', 'on_track', 'at_risk']);
check('weights must total 100', validateWeights({ weekly: 40, daily: 20, attendance: 20, attentiveness: 10, consistency: 5 }).ok, false);
check('weights valid', validateWeights({ weekly: 50, daily: 10, attendance: 20, attentiveness: 10, consistency: 10 }).ok, true);
check('weights whole numbers', validateWeights({ weekly: 40.5, daily: 19.5, attendance: 20, attentiveness: 10, consistency: 10 }).ok, false);
check('addDays', [addDays('2026-11-30', 1), addDays('2026-03-01', -1)], ['2026-12-01', '2026-02-28']);
check('IST day rolls at 18:30 UTC', istToday(new Date('2026-11-20T18:45:00Z')), '2026-11-21');

// --- snapshot fixture ------------------------------------------------------
const T = '2026-11-21';
const base = { org_id: 'o1' };
const member = (id: string, role: any, name: string, extra: any = {}) => ({
  ...base, id, user_id: `u-${id}`, role, name, email: `${id}@x.in`, phone: '+919876543210', roll_no: '', branch: 'CSE', section: 'A', year: '2027',
  parent1_name: '', parent1_relation: '', parent1_phone: '', parent2_name: '', parent2_relation: '', parent2_phone: '',
  status: 'active', invite_sent_at: null, activated_at: null, created_at: '2026-11-01T00:00:00Z', ...extra,
});
const snap: Snapshot = {
  org: { id: 'o1', slug: 'gla', name: 'GLA University', short_name: 'GLA', type: 'college', logo_url: '', theme_color: '#1F6F5C', labels: {}, status: 'active' },
  programmes: [{ ...base, id: 'p1', name: 'Placement Prep 2027', starts_on: '2026-11-01', ends_on: '2027-03-31', weights: {}, thresholds: {}, status: 'active' }],
  members: [
    member('h1', 'head', 'Head One'),
    member('t1', 'trainer', 'Trainer A'),
    member('t2', 'trainer', 'Trainer B'),
    member('s1', 'student', 'Asha', { roll_no: '101' }),
    member('s2', 'student', 'Bharat', { roll_no: '102' }),
    member('s3', 'student', 'Chirag', { roll_no: '201' }),
    member('s4', 'student', 'Inactive', { status: 'inactive' }),
  ],
  batches: [
    { ...base, id: 'bA', programme_id: 'p1', name: 'Batch A', status: 'active', created_at: '' },
    { ...base, id: 'bB', programme_id: 'p1', name: 'Batch B', status: 'active', created_at: '' },
  ],
  trainers: [
    { ...base, id: 'x1', batch_id: 'bA', member_id: 't2', from_at: '2026-11-01', to_at: '2026-11-05' },
    { ...base, id: 'x2', batch_id: 'bA', member_id: 't1', from_at: '2026-11-05', to_at: null },
    { ...base, id: 'x3', batch_id: 'bB', member_id: 't2', from_at: '2026-11-01', to_at: null },
  ],
  students: [
    { ...base, id: 'y1', batch_id: 'bA', member_id: 's1', from_at: '2026-11-01', to_at: null },
    { ...base, id: 'y2', batch_id: 'bA', member_id: 's2', from_at: '2026-11-01', to_at: null },
    { ...base, id: 'y3', batch_id: 'bA', member_id: 's3', from_at: '2026-11-01', to_at: '2026-11-10' },
    { ...base, id: 'y4', batch_id: 'bB', member_id: 's3', from_at: '2026-11-10', to_at: null },
    { ...base, id: 'y5', batch_id: 'bB', member_id: 's4', from_at: '2026-11-01', to_at: null },
  ],
  sessions: [
    ...['2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21'].map((d, i) => ({ ...base, id: `sa${i}`, batch_id: 'bA', date: d, topic: `Topic ${i}`, created_by: 't1', created_at: d })),
    { ...base, id: 'sb0', batch_id: 'bB', date: '2026-11-12', topic: 'Old', created_by: 't2', created_at: '' },
    { ...base, id: 'sb1', batch_id: 'bB', date: '2026-11-20', topic: 'Unmarked', created_by: 't2', created_at: '' },
  ],
  attendance: [
    // Asha: always present. Bharat: absent the last 3.
    ...[0, 1, 2, 3, 4].map((i) => ({ ...base, session_id: `sa${i}`, member_id: 's1', status: 'present' as const, attentiveness: 4, reason_code: '', reason_text: '', marked_by: 't1', marked_at: '' })),
    ...[0, 1].map((i) => ({ ...base, session_id: `sa${i}`, member_id: 's2', status: 'present' as const, attentiveness: 2, reason_code: '', reason_text: '', marked_by: 't1', marked_at: '' })),
    ...[2, 3, 4].map((i) => ({ ...base, session_id: `sa${i}`, member_id: 's2', status: 'absent' as const, attentiveness: null, reason_code: 'sick', reason_text: '', marked_by: 't1', marked_at: '' })),
    { ...base, session_id: 'sb0', member_id: 's3', status: 'present' as const, attentiveness: null, reason_code: '', reason_text: '', marked_by: 't2', marked_at: '' },
  ],
  tests: [
    { ...base, id: 'w1', programme_id: 'p1', batch_id: null, kind: 'weekly', title: 'Weekly 1', company_tag: '', date: '2026-11-15', max_marks: 50, pass_pct: 40, created_by: 'h1', created_at: '' },
    { ...base, id: 'd1', programme_id: 'p1', batch_id: 'bA', kind: 'daily', title: 'Daily 1', company_tag: '', date: '2026-11-20', max_marks: 10, pass_pct: 40, created_by: 't1', created_at: '' },
  ],
  scores: [
    { ...base, test_id: 'w1', member_id: 's1', marks: 45, attempted: true, attentiveness: null, entered_by: 'h1', entered_at: '' },
    { ...base, test_id: 'w1', member_id: 's2', marks: 10, attempted: true, attentiveness: null, entered_by: 'h1', entered_at: '' },
    { ...base, test_id: 'd1', member_id: 's1', marks: 9, attempted: true, attentiveness: null, entered_by: 't1', entered_at: '' },
    { ...base, test_id: 'd1', member_id: 's2', marks: null, attempted: false, attentiveness: null, entered_by: 't1', entered_at: '' },
  ],
  calls: [
    { ...base, id: 'c1', student_id: 's2', caller_id: 't1', spoke_to: 'father', started_at: '2026-11-10T05:00:00Z', duration_min: 4, outcome: 'connected', reason_code: 'absence', notes: 'Unwell', follow_up_on: '2026-11-15', follow_up_done_at: null, visible_to_student: true, status: 'done', updated_at: '' },
  ],
  notes: [],
};

const idx = buildIndex(snap);
check('current batch follows history', idx.studentBatch.get('s3'), 'bB');
check('inactive student dropped', idx.studentBatch.has('s4'), false);
check('current trainer of batch A', idx.batchTrainer.get('bA'), 't1');

const asha = studentMetrics(idx, 's1', T)!;
const bharat = studentMetrics(idx, 's2', T)!;
check('asha attendance', asha.attendance_pct, 100);
check('asha not behind', asha.behind.length, 0);
check('bharat attendance', bharat.attendance_pct, 40);
check('bharat reasons', bharat.behind.map((r) => r.code).sort(), ['absent_streak', 'low_attendance', 'low_test', 'not_called'].sort());
check('bharat band', bharat.band, 'at_risk');
check('bharat follow-up', bharat.follow_up_on, '2026-11-15');
check('bharat trainer', bharat.trainer_name, 'Trainer A');

const ov = buildOverview(idx, T, null);
check('overview students (active, placed)', ov.kpis.students, 3);
check('overview behind', ov.kpis.behind, 1);
check('batch rows', ov.batches.map((b) => [b.name, b.students, b.trainer_name]), [['Batch A', 2, 'Trainer A'], ['Batch B', 1, 'Trainer B']]);
check('trend starts at first data day', ov.readiness_trend.dates[0], '2026-11-12');
check('trend ends today', ov.readiness_trend.dates[ov.readiness_trend.dates.length - 1], T);
check('heatmap 14 days', ov.heatmap.dates.length, 14);
const tB = ov.trainers.find((t) => t.id === 't2')!;
ok('trainer not blamed for attendance or marks (the head uploads them)', !tB.behind.some((x) => /without attendance|No class logged|Marks missing/.test(x)));
ok('unmarked session still counted for the head', tB.unmarked_sessions > 0);
const tA = ov.trainers.find((t) => t.id === 't1')!;
check('trainer A follow-ups overdue', tA.follow_ups_overdue, 1);
check('trainer A at-risk not called', tA.at_risk_not_called, 1);

const scoped = buildOverview(idx, T, ['bB']);
check('trainer scope hides other batch', scoped.students.map((s) => s.id), ['s3']);
check('trainer scope trainers', scoped.trainers.map((t) => t.id), ['t2']);

// --- importer ----------------------------------------------------------------
check('csv quotes', parseCsv('a,b\n"x, y","say ""hi"""\n'), [['a', 'b'], ['x, y', 'say "hi"']]);
check('tsv detected', parseCsv('a\tb\nx, y\tz\n'), [['a', 'b'], ['x, y', 'z']]);
check('phones', ['98765 43210', '+91-9876543210', '09876543210', '12345', ''].map(normalizePhone), ['+919876543210', '+919876543210', '+919876543210', null, '']);
{
  const csv = 'Student Name,Email ID,Mobile,Roll No,Batch,Father Name,Father Mobile,Mother Mobile\n'
    + 'Asha Rani,ASHA@gla.ac.in,9876543210,101,Batch A,Ram,9812345678,\n'
    + 'Bad,not-an-email,,,Batch A,,,\n'
    + 'Asha Again,asha@gla.ac.in,,,Batch B,,,\n'
    + 'No Phone,np@gla.ac.in,123,102,Batch A,,,9898989898\n';
  const r = parseRoster('students', csv);
  check('roster valid rows', r.rows.map((x) => x.email), ['asha@gla.ac.in', 'np@gla.ac.in']);
  check('roster errors', r.errors.map((e) => e.line), [3, 4]);
  check('father relation implied', [r.rows[0].parent1_relation, r.rows[0].parent1_phone], ['Father', '+919812345678']);
  check('mother columns are not imported', [r.rows[1].parent2_relation, r.rows[1].parent2_phone], ['', '']);
  ok('bad phone is a warning', r.warnings.some((w) => w.line === 5));
  check('batch parsed', r.rows[0].batches, ['Batch A']);
}
check('trainer with two batches', parseRoster('trainers', 'name,email,batch\nT One,t@x.in,Batch A | Batch B\n').rows[0].batches, ['Batch A', 'Batch B']);
check('viewer head', parseRoster('heads', 'name,email,role\nVee Viewer,v@x.in,viewer\n').rows[0].role, 'viewer');
check('missing headers', parseRoster('students', 'foo,bar\n1,2\n').errors.length, 1);
{
  const m = parseMarks('roll no,marks\n101,45\n102,AB\n103,99\n', 50);
  check('marks parsed', m.rows.map((r) => [r.key, r.marks, r.attempted]), [['101', 45, true], ['102', null, false]]);
  check('marks over max is an error', m.errors.map((e) => e.line), [4]);
}
check('csv formula guard', toCsv(['a'], [['=cmd()'], ['-5'], ['@x']]).split('\r\n').slice(1, 4), ["'=cmd()", '-5', "'@x"]);
ok('csv has BOM', toCsv(['a'], []).startsWith('﻿'));

// --- scope lock --------------------------------------------------------------
check('lock allows', ['/api/track/me', '/api/track', '/api/auth/login', '/api/auth/refresh', '/api/auth/reset', '/api/devices'].map(isAllowedForTrack), [true, true, true, true, true, true]);
check('lock blocks', ['/api/tracks', '/api/companies', '/api/auth/signup', '/api/admin/users', '/api/me', '/api/courses'].map(isAllowedForTrack), [false, false, false, false, false, false]);

// --- reports -------------------------------------------------------------------
(async () => {
  const csv = studentsCsv(ov.students);
  ok('students csv has every student', ['Asha', 'Bharat', 'Chirag'].every((n) => csv.includes(n)));
  ok('attendance register codes', attendanceCsv(idx, ['bA']).includes('P,P,A,A,A') || attendanceCsv(idx, ['bA']).includes('Bharat,102,Batch A,P,P,A,A,A'));
  ok('marks matrix AB', marksCsv(idx, ['bA']).includes('AB'));
  const pdf = await overviewPdf(idx, ov, { heading: 'Programme report', scope: 'All batches', generatedBy: 'Head One' });
  const doc = await PDFDocument.load(pdf);
  ok('programme pdf opens', doc.getPageCount() >= 2);
  const sp = await studentPdf(idx, 's2', T, { staffCopy: false, generatedBy: 'x' });
  ok('student pdf opens', (await PDFDocument.load(sp!)).getPageCount() >= 1);

  // A bigger cohort: 500 students x 60 sessions stays fast enough for a request.
  const big: Snapshot = JSON.parse(JSON.stringify(snap));
  big.students = [];
  big.members = big.members.filter((m: any) => m.role !== 'student');
  big.sessions = [];
  big.attendance = [];
  big.scores = [];
  big.tests = [];
  const batches = ['bA', 'bB'];
  for (let i = 0; i < 500; i++) {
    big.members.push(member(`st${i}`, 'student', `Student ${i}`, { roll_no: String(1000 + i) }) as any);
    big.students.push({ ...base, id: `as${i}`, batch_id: batches[i % 2], member_id: `st${i}`, from_at: '', to_at: null });
  }
  for (let d = 0; d < 60; d++) {
    const date = addDays('2026-09-23', d);
    for (const b of batches) {
      const sid = `ss${b}${d}`;
      big.sessions.push({ ...base, id: sid, batch_id: b, date, topic: '', created_by: 't1', created_at: '' });
      for (let i = 0; i < 500; i++) if (batches[i % 2] === b) big.attendance.push({ ...base, session_id: sid, member_id: `st${i}`, status: (i + d) % 5 ? 'present' : 'absent', attentiveness: 3, reason_code: '', reason_text: '', marked_by: 't1', marked_at: '' });
    }
    if (d % 3 === 0) {
      const tid = `tt${d}`;
      big.tests.push({ ...base, id: tid, programme_id: 'p1', batch_id: null, kind: d % 9 ? 'daily' : 'weekly', title: `T${d}`, company_tag: '', date, max_marks: 20, pass_pct: 40, created_by: 'h1', created_at: '' });
      for (let i = 0; i < 500; i++) big.scores.push({ ...base, test_id: tid, member_id: `st${i}`, marks: (i * 7 + d) % 21, attempted: true, attentiveness: null, entered_by: 't1', entered_at: '' });
    }
  }
  const t0 = Date.now();
  const bigOv = buildOverview(buildIndex(big), T, null);
  const ms = Date.now() - t0;
  check('big cohort counted', bigOv.kpis.students, 500);
  ok(`500 students overview under 4s (took ${ms} ms)`, ms < 4000);
  console.log(`  overview for 500 students x 60 days: ${ms} ms`);

  // Attendance upload parser (programme head)
  check('dates, day first', ['21-11-2026', '21/11/26', '2026-11-21', '21 Nov 2026', '21-Nov-26', '31-02-2026', 'roll_no'].map(parseDay), ['2026-11-21', '2026-11-21', '2026-11-21', '2026-11-21', '2026-11-21', null, null]);
  check('status words', ['P', 'a', 'Late', 'leave', 'OD', '1', '0', '', 'x'].map(attStatus), ['present', 'absent', 'late', 'excused', 'excused', 'present', 'absent', '', null]);
  {
    const one = parseAttendance('roll_no,name,status\n101,Asha,P\n102,Ravi,A\n103,Meena,?\n', '2026-11-21');
    check('one-day layout', [one.layout, one.rows.map((r) => `${r.key}:${r.date}:${r.status}`), one.errors.map((e) => e.line)], ['day', ['101:2026-11-21:present', '102:2026-11-21:absent'], [4]]);
    check('one-day layout needs a date', parseAttendance('roll_no,status\n101,P\n', null).errors.length, 1);
    const long = parseAttendance('Roll No,Date,Status,Remarks\n101,20-11-2026,P,\n101,21-11-2026,A,fever\n', null);
    check('long layout with reason', [long.layout, long.rows.map((r) => `${r.date}:${r.status}:${r.reason}`)], ['long', ['2026-11-20:present:', '2026-11-21:absent:fever']]);
    const reg = parseAttendance('roll_no,name,20-11-2026,21-11-2026\n101,Asha,P,A\n102,Ravi,,L\n', null);
    check('register layout', [reg.layout, reg.rows.map((r) => `${r.key}:${r.date}:${r.status}`)], ['register', ['101:2026-11-20:present', '101:2026-11-21:absent', '102:2026-11-21:late']]);
    check('email key lower-cased', parseAttendance('email,status\nASHA@x.in,P\n', '2026-11-21').rows[0].key, 'asha@x.in');
    check('no key column', parseAttendance('name,status\nAsha,P\n', '2026-11-21').errors.length, 1);
  }

  console.log(`\nCampus Track: ${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });

// Cryptography and Network Security course — content gate (CNS_EXAM_COURSE_PLAN.md).
//
//   npm run test:cns
//
// Fails on: structural errors, a lesson that breaks the 8-section template,
// a thin quiz or module test, a broken past-paper box, and — the owner's rule —
// any university name in anything a student can see.
import { getCnsCourse } from '../src/data/cnsCourse';
import { PYQ_STATS } from '../src/data/cnsCourse/pyqAnalysis';
import { TOPIC_LESSONS } from '../src/data/cnsCourse/helpers';
import { GUESS_PAPERS, repeatShare } from '../src/data/cnsCourse/guessPapers';
import { isLinkedInPostUrl, linkedInAddToProfileUrl } from '../src/lib/linkedinShare';
import { buildCertificatePdf } from '../src/lib/certificate';
import { buildPassport } from '../src/lib/passport';
import { validateCourseModules, validateCourseAssessment } from './course-validate';

const course = getCnsCourse();
const errs: string[] = [];
const fail = (m: string) => errs.push(m);

errs.push(...validateCourseModules('cns', course.modules));
errs.push(...validateCourseAssessment('cns', course as any));

if (!course.is_free || course.price_inr !== 0) fail('course must be free');
if (course.title !== 'Cryptography and Network Security') fail('title must be the plain subject name');

for (const m of course.modules) {
  const bank = m.test?.bank || [];
  if (bank.length < 15) fail(`${m.id}: module test bank has ${bank.length} (< 15)`);
  for (const q of bank) {
    if (q.options.length !== 4) fail(`${q.id}: needs 4 options`);
    if (new Set(q.options).size !== q.options.length) fail(`${q.id}: duplicate options`);
  }
  for (const l of m.lessons) {
    const qsEarly = l.quiz?.questions || [];
    if (m.id === 'cns-m20') { if (qsEarly.length < 5) fail(`${l.id}: quick check < 5`); continue; }
    const types = l.blocks.map((b) => b.block_type);
    const count = (t: string) => types.filter((x) => x === t).length;
    if (types[0] !== 'objective') fail(`${l.id}: must open with "In 30 seconds"`);
    if (types[1] !== 'diagram') fail(`${l.id}: second block must be the diagram`);
    if (count('exam_angle') !== 3) fail(`${l.id}: needs 2, 5 and 10-mark answers`);
    if (count('mistakes') !== 1 || count('summary') !== 1) fail(`${l.id}: needs traps and a revision card`);
    const pyq = l.blocks.filter((b) => b.block_type === 'callout' && String((b.payload as any).title).startsWith('In past papers'));
    if (pyq.length === 0) fail(`${l.id}: no past-paper box`);
    const vids = l.blocks.filter((b) => b.block_type === 'video_link');
    if (!vids.length) fail(`${l.id}: no video link`);
    for (const v of vids) if (!/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/.test(String((v.payload as any).url))) fail(`${l.id}: bad video url`);
    if (l.video) fail(`${l.id}: lesson.video would force a 90% watch — use video_link`);
    const qs = l.quiz?.questions || [];
    if (qs.length < 5) fail(`${l.id}: quick check has ${qs.length} questions (< 5)`);
    for (const q of qs) {
      if (q.options.length !== 4) fail(`${q.id}: needs 4 options`);
      if (q.correct_index < 0 || q.correct_index >= q.options.length) fail(`${q.id}: bad answer index`);
    }
  }
}

// Answer positions must not cluster (placeOptions shuffles by id).
const all = course.modules.flatMap((m) => [...(m.test?.bank || []), ...m.lessons.flatMap((l) => l.quiz?.questions || [])]);
const pos = [0, 0, 0, 0];
all.forEach((q) => pos[q.correct_index]++);
if (Math.max(...pos) > all.length * 0.4) fail(`answer positions are clustered: ${pos.join('/')}`);

// Owner's rule: no university is ever named in student-facing content.
const UNIS = [
  'UPES', 'Petroleum', 'Mesra', 'Birla', 'JSS', 'IARE', 'Aeronautical', 'Sairam', 'Anna University', 'Somaiya',
  'AKTU', 'Kalam', 'Dewan', 'Bharati', 'St\.? Anne', 'Meerut', 'Valliammai', 'Jamia', 'GTU', 'RGPV', 'MAKAUT', 'JNTU',
  'VTU', 'SPPU', 'Mumbai University', 'University of',
];
const text = JSON.stringify(course);
for (const u of UNIS) if (new RegExp(`\\b${u}\\b`, 'i').test(text)) fail(`university name found in course content: ${u}`);

// The analysis must stay anonymous and consistent, and every topic must be taught somewhere.
for (const s of PYQ_STATS) {
  if (!(TOPIC_LESSONS.get(s.topic) || []).length) fail(`pyq topic "${s.topic}" is not linked to any lesson`);
  if (s.papers > s.of) fail(`pyq ${s.topic}: papers > of`);
  if (Math.abs((100 * s.papers) / s.of - s.pct) > 0.5) fail(`pyq ${s.topic}: pct mismatch`);
}

// Guess papers: pattern, valid lesson links, and the ≥ 60% repeat-topic rule.
const lessonIds = new Set(course.modules.flatMap((m) => m.lessons.map((l) => l.id)));
for (const p of GUESS_PAPERS) {
  if (p.a.length !== 10 || p.b.length !== 8 || p.c.length !== 7) fail(`${p.id}: pattern must be 10/8/7`);
  if (p.a.some((q) => q.m !== 2) || p.b.some((q) => q.m !== 5) || p.c.some((q) => q.m !== 10)) fail(`${p.id}: wrong marks`);
  for (const q of [...p.a, ...p.b, ...p.c]) if (!lessonIds.has(q.ref)) fail(`${p.id}: unknown lesson ${q.ref}`);
  const share = repeatShare(p);
  if (share.pct < 60) fail(`${p.id}: only ${share.pct}% of marks from repeat topics`);
  console.log(`cns: ${p.id} repeat-topic share ${share.pct}%`);
}

// LinkedIn step: config present, URL rule correct.
if (!course.linkedin_share?.required) fail('linkedin_share.required must be on');
if (!course.certificate_style?.title.includes('Exam Readiness')) fail('certificate_style missing');
const good = ['https://www.linkedin.com/posts/jane-doe_cryptography-activity-7260000000000000000-abcd', 'https://www.linkedin.com/feed/update/urn:li:activity:7260000000000000000/', 'https://in.linkedin.com/posts/x_y'];
const bad = ['http://www.linkedin.com/posts/x', 'https://linkedin.com.evil.com/posts/x', 'https://www.linkedin.com/in/jane', 'https://www.linkedin.com/company/tieedu/', 'not a url', ''];
for (const u of good) if (!isLinkedInPostUrl(u)) fail(`should accept ${u}`);
for (const u of bad) if (isLinkedInPostUrl(u)) fail(`should reject ${u}`);
const add = linkedInAddToProfileUrl({ name: 'X', organizationName: 'TiEEdu', issuedAt: '2026-11-18T00:00:00Z', certUrl: 'https://t/verify/A', certId: 'A' });
if (!add.startsWith('https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME') || !add.includes('issueMonth=11')) fail('add-to-profile url');

// Profile badge: hidden until the LinkedIn post link is saved, then "Exam Ready".
{
  const base = { serial: 'S1', user_id: 'u1', course_id: course.id, course_title: course.title, issued_at: '2026-11-18T00:00:00Z', status: 'active' };
  const view = (cert: any) => buildPassport({ courses: [course], certificates: [cert] }, { id: 'u1', name: 'T', passport: { handle: 't' } }).certificates[0];
  if (view(base)?.badge) fail('badge must wait for the LinkedIn post');
  if (view({ ...base, linkedin_post_url: 'https://www.linkedin.com/posts/x_y' })?.badge !== 'Exam Ready') fail('badge missing after LinkedIn post');
}

async function pdfCheck() {
  const cert: any = { serial: 'TIEEDU-2026-TESTCNS1', user_id: 'u', course_id: course.id, course_title: course.title, recipient_name: 'Test Learner', recipient_email: 't@x', issued_at: '2026-11-18T00:00:00Z', xp_at_issue: 0, lessons_completed: 74, lessons_required: 74, signature: '', signing_key_id: '', status: 'active', revoked_reason: '', revoked_at: null, score_percent: 82 };
  const pdf = await buildCertificatePdf(cert, course);
  if (!pdf || pdf.length < 2000) fail('certificate PDF did not build');
}

const lessons = course.modules.reduce((n, m) => n + m.lessons.length, 0);
console.log(`cns: ${course.modules.length} modules, ${lessons} lessons, ${all.length} questions, final bank ${course.exam?.bank.length}, answer positions ${pos.join('/')}`);
pdfCheck().then(() => finish());
function finish() {
if (errs.length) {
  console.error(errs.map((e) => '  ✗ ' + e).join('\n'));
  console.error(`cns: ${errs.length} problem(s)`);
  process.exit(1);
}
console.log('cns: all checks passed');
}

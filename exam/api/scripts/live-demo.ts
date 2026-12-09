import { loadConfig } from '../src/config';
import { pgDb, type Db } from '../src/db/db';
import { permissionsFor } from '../src/auth/permissions';
import type { StaffCtx } from '../src/services/context';
import type { StaffRole } from '../src/auth/permissions';
import * as content from '../src/services/content';
import * as assessments from '../src/services/assessments';
import * as sittings from '../src/services/sittings';

/**
 * npm run live:demo -- --author <super admin email> --reviewer <other super admin email>
 *
 * A small DEMO test on the real server, to try TiEEdu Exam end to end (also from tieedu.in).
 * It goes through the normal rules (questions written by one admin and blind-solved and
 * approved by the other; publish requested by one and approved by the other), so the
 * audit log shows every step, with a note that this script did it. Everything is named
 * "DEMO" so it is never mistaken for a real test. Safe to run again: it only adds what is missing.
 *
 * Creates: a bank (prefix DEMOX) with 8 easy questions, the assessment "DEMO: TiEEdu Exam trial"
 * (5 questions, 10 minutes), and exams to try each level (codes open 14 days):
 *   - L0 on demand (90 days): link it to a tieedu.in skill test (its exam id is printed);
 *   - TRIAL1 (L0, nothing watched), SECURE1 (L1 secure mode), LOCK1 (L3 Safe Exam Browser);
 *   - PROC1 (L2 camera) only when object storage is set (EXAM_MEDIA_S3_*).
 */
const NOTE = 'DEMO content created by scripts/live-demo.ts on the server at the owner\'s request (not a real test).';

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? String(process.argv[i + 1] || '').trim().toLowerCase() : '';
};

export async function runDemo(db: Db, key: Buffer, author: string, reviewer: string, log: (s: string) => void = console.log, opts: { camera?: boolean } = {}) {
  const now = new Date();
  const ctxFor = async (email: string): Promise<StaffCtx> => {
    const s = (await db.query<{ staff_id: string; email: string; status: string; totp_enabled: boolean }>('SELECT staff_id, email, status, totp_enabled FROM ex_staff WHERE lower(email) = $1', [email])).rows[0];
    if (!s || s.status !== 'active' || !s.totp_enabled) throw new Error(`${email} is not an active staff member with two-factor.`);
    const roles = (await db.query<{ role: StaffRole }>(`SELECT role FROM ex_staff_role WHERE staff_id = $1 AND status = 'active'`, [s.staff_id])).rows.map((r) => r.role);
    if (!roles.includes('super_admin')) throw new Error(`${email} is not a super admin.`);
    return { staffId: s.staff_id, email: s.email, roles, perms: permissionsFor(roles), ip: null, now };
  };
  const A = await ctxFor(author);
  const B = await ctxFor(reviewer);

  // 1. Questions and the published assessment (once).
  let assessmentId = (await db.query<{ assessment_id: string }>(`SELECT assessment_id FROM ex_assessment WHERE title = 'DEMO: TiEEdu Exam trial' AND latest_version IS NOT NULL`)).rows[0]?.assessment_id;
  if (!assessmentId) {
    if ((await db.query(`SELECT 1 FROM ex_bank WHERE code_prefix = 'DEMOX'`)).rows.length) throw new Error('A DEMOX bank exists but its assessment was not published. Finish it in the console (Assessments).');
    const { bankId } = await content.createBank(db, A, {
      name: 'DEMO: TiEEdu Exam trial questions', codePrefix: 'DEMOX',
      description: NOTE, topics: [{ label: 'Aptitude' }, { label: 'Computers' }],
    });
    const qs: Array<[string, string, string[], string]> = [
      ['aptitude', 'A shop sells 4 pens for 80 rupees. What does one pen cost in rupees?', ['10', '20', '30', '40'], 'B'],
      ['aptitude', 'A train covers 120 km in 2 hours. What is its average speed in km/h?', ['40', '60', '80', '120'], 'B'],
      ['aptitude', 'What is 15% of 200?', ['15', '30', '45', '20'], 'B'],
      ['aptitude', 'Which number comes next: 2, 6, 12, 20, 30, ?', ['40', '42', '44', '36'], 'B'],
      ['computers', 'Which of these is an operating system?', ['Python', 'Linux', 'HTML', 'Excel'], 'B'],
      ['computers', 'What does CPU stand for?', ['Central Processing Unit', 'Computer Personal Unit', 'Central Program Utility', 'Core Power Unit'], 'A'],
      ['computers', 'How many bits are in one byte?', ['4', '8', '16', '32'], 'B'],
      ['computers', 'Which data structure works as "first in, first out"?', ['Stack', 'Queue', 'Tree', 'Graph'], 'B'],
    ];
    for (const [topic, stem, options, ans] of qs) {
      const r = await content.createItem(db, A, bankId, { kind: 'mcq_single', topic, difficulty: 'easy', content: { stem, options, answer: [ans], explanation: 'Demo question: the correct option follows directly from the question.' } }, key);
      await content.submitItem(db, A, r.itemId, { confirmNotDuplicate: true }, key);
      await content.reviewItem(db, B, r.itemId, { decision: 'approve', blindAnswer: [ans], comment: NOTE }, key);
    }
    log('   8 questions written, blind-solved and approved');
    assessmentId = (await assessments.createAssessment(db, A, { title: 'DEMO: TiEEdu Exam trial', description: NOTE })).assessmentId;
    await assessments.updateAssessment(db, A, assessmentId, {
      spec: {
        variety: 'fixed', shuffle_options: true,
        sections: [{ key: 'trial', title: 'Trial', minutes: 10, marks: { correct: 4, wrong: -1 },
          slots: [{ bank_id: bankId, topic: 'aptitude', difficulty: 'easy', count: 3 }, { bank_id: bankId, topic: 'computers', difficulty: 'easy', count: 2 }] }],
      },
    });
    await assessments.requestPublish(db, A, assessmentId, { note: NOTE });
    await assessments.decidePublish(db, B, assessmentId, true, { note: NOTE });
    log('   assessment published (5 questions, 10 minutes, +4 / -1)');
  } else {
    log('   questions and assessment already there');
  }

  // 2. The exams: each is created only if it does not exist yet.
  const opens = new Date(now.getTime() + 60_000).toISOString();
  const days = (n: number) => new Date(now.getTime() + n * 86400_000).toISOString();
  const exams: Array<{ code: string | null; level: 'L0' | 'L1' | 'L2' | 'L3'; title: string; what: string; input: Record<string, unknown> }> = [
    { code: null, level: 'L0', title: 'DEMO: trial test (from tieedu.in)', what: 'for a tieedu.in skill test (on demand, 90 days): tieedu.in admin → skill test → TiEEdu Exam → paste the id', input: { onDemand: true, closesAt: days(90) } },
    { code: 'TRIAL1', level: 'L0', title: 'DEMO: practice, no checks (TRIAL1)', what: 'plain exam, nothing watched', input: { mode: 'window', closesAt: days(14) } },
    { code: 'SECURE1', level: 'L1', title: 'DEMO: secure mode (SECURE1)', what: 'full screen, tab/window switches, copy/paste, second screen; 3 strikes', input: { mode: 'window', closesAt: days(14), strikeLimit: 3 } },
    { code: 'LOCK1', level: 'L3', title: 'DEMO: Safe Exam Browser (LOCK1)', what: 'needs the Safe Exam Browser app on Windows or Mac', input: { mode: 'window', closesAt: days(14) } },
  ];
  if (opts.camera) exams.push({ code: 'PROC1', level: 'L2', title: 'DEMO: camera proctored (PROC1)', what: 'camera, mic, screen share, ID + selfie, face/phone checks, pictures for review', input: { mode: 'window', closesAt: days(14), snapshotSeconds: 15 } });
  log('');
  for (const e of exams) {
    const found = (await db.query<{ sitting_id: string }>(
      e.code ? `SELECT sitting_id FROM ex_sitting WHERE join_code = $1 AND template_id IS NULL` : `SELECT sitting_id FROM ex_sitting WHERE title = $1 AND on_demand AND template_id IS NULL`,
      [e.code || e.title]
    )).rows[0];
    const id = found ? found.sitting_id : (await sittings.createSitting(db, A, { assessmentId, title: e.title, level: e.level, opensAt: opens, ...e.input, ...(e.code ? { joinCode: e.code } : {}) })).sittingId;
    log(`   ${e.level} ${e.code ? `code ${e.code.padEnd(8)}` : 'on demand    '} exam id ${id}${found ? '' : '  (new)'}\n        ${e.what}`);
  }
  if (!opts.camera) log('\n   L2 (camera) is not created: it needs object storage for the pictures (EXAM_MEDIA_S3_*). Run again after setting it.');
  log('\nCandidates: https://exam.tieedu.in → sign up → enter the exam code. New exams open in 1 minute.');
  log('Staff: Ops console → Exams → the exam → Live view (during) and Integrity review (after).');
}

if (require.main === module) (async () => {
  const author = arg('author');
  const reviewer = arg('reviewer');
  if (!author || !reviewer || author === reviewer) {
    throw new Error('Usage: npm run live:demo -- --author <super admin email> --reviewer <a DIFFERENT super admin email>');
  }
  const c = loadConfig();
  const db = pgDb({ connectionString: c.databaseUrl, ssl: c.databaseSsl, max: 2 });
  try {
    await runDemo(db, c.dataKey, author, reviewer, console.log, { camera: !!c.mediaS3 });
  } finally {
    await db.close();
  }
})().catch((e) => {
  console.error(`STOPPED: ${e?.message || e}`);
  process.exit(1);
});

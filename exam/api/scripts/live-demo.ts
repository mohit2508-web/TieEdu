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
 * "DEMO" so it is never mistaken for a real test. Run once; a second run only lists what exists.
 *
 * Creates: a bank (prefix DEMOX) with 8 easy questions, the assessment "DEMO: TiEEdu Exam trial"
 * (5 questions, 10 minutes), and two L0 exams:
 *   - on demand, open 90 days: link it to a tieedu.in skill test (its exam id is printed);
 *   - a window exam with the code TRIAL1, open 14 days: try it directly on exam.tieedu.in.
 */
const NOTE = 'DEMO content created by scripts/live-demo.ts on the server at the owner\'s request (not a real test).';

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? String(process.argv[i + 1] || '').trim().toLowerCase() : '';
};

export async function runDemo(db: Db, key: Buffer, author: string, reviewer: string, log: (s: string) => void = console.log) {
  {
    const existing = (await db.query<{ bank_id: string }>(`SELECT bank_id FROM ex_bank WHERE code_prefix = 'DEMOX'`)).rows[0];
    if (existing) {
      log('The demo was already created. Its exams:');
      const s = await db.query<{ sitting_id: string; title: string; join_code: string | null; on_demand: boolean; closes_at: Date }>(
        `SELECT s.sitting_id, s.title, s.join_code, s.on_demand, s.closes_at FROM ex_sitting s JOIN ex_assessment a ON a.assessment_id = s.assessment_id
          WHERE a.title LIKE 'DEMO:%' AND s.template_id IS NULL ORDER BY s.created_at`
      );
      for (const r of s.rows) log(`   ${r.title}: exam id ${r.sitting_id}${r.join_code ? `, code ${r.join_code}` : ''}, open until ${r.closes_at.toISOString().slice(0, 10)}`);
      return;
    }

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

    const { assessmentId } = await assessments.createAssessment(db, A, { title: 'DEMO: TiEEdu Exam trial', description: NOTE });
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

    const opens = new Date(now.getTime() + 60_000).toISOString();
    const od = await sittings.createSitting(db, A, { assessmentId, title: 'DEMO: trial test (from tieedu.in)', onDemand: true, level: 'L0', opensAt: opens, closesAt: new Date(now.getTime() + 90 * 86400_000).toISOString() });
    const win = await sittings.createSitting(db, A, { assessmentId, title: 'DEMO: trial test (code TRIAL1)', mode: 'window', level: 'L0', opensAt: opens, closesAt: new Date(now.getTime() + 14 * 86400_000).toISOString(), joinCode: 'TRIAL1' });

    log('\nDemo ready (opens in 1 minute):');
    log(`   For tieedu.in (on demand, 90 days): exam id ${od.sittingId}`);
    log('      → tieedu.in admin: a skill test → TiEEdu Exam → paste this id → save.');
    log(`   Direct try (14 days): exam id ${win.sittingId}, exam code TRIAL1`);
    log('      → https://exam.tieedu.in : sign up as a candidate, enter the code TRIAL1.');
  }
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
    await runDemo(db, c.dataKey, author, reviewer);
  } finally {
    await db.close();
  }
})().catch((e) => {
  console.error(`STOPPED: ${e?.message || e}`);
  process.exit(1);
});

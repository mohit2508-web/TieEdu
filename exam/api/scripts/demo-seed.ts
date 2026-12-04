import type { Db } from '../src/db/db';
import { permissionsFor } from '../src/auth/permissions';
import type { StaffCtx } from '../src/services/context';
import * as content from '../src/services/content';
import * as assessments from '../src/services/assessments';
import * as sittings from '../src/services/sittings';

/**
 * DEV ONLY: a small published test and two open exams with join codes, so the
 * candidate runner can be tried (and load-tested) without building content
 * by hand. Never run against a real database.
 *
 *   DEMO1: L1 secure mode, 15 minutes, open for a day
 *   PRAC1: L0 practice, 15 minutes, open for a day
 */
export async function seedDemo(db: Db, key: Buffer, now = new Date()) {
  const ctx = (id: string): StaffCtx => ({ staffId: id, email: `${id}@dev`, roles: ['super_admin'], perms: permissionsFor(['super_admin']), ip: null, now });
  const A = ctx('dev-author');
  const B = ctx('dev-reviewer');
  const { bankId } = await content.createBank(db, A, { name: 'Demo bank (dev)', codePrefix: 'DEMO', topics: [{ label: 'Quant' }, { label: 'Code' }, { label: 'Sql' }] });
  const add = async (input: Record<string, unknown>, blind: unknown) => {
    const r = await content.createItem(db, A, bankId, input, key);
    await content.submitItem(db, A, r.itemId, { confirmNotDuplicate: true }, key);
    await content.reviewItem(db, B, r.itemId, { decision: 'approve', blindAnswer: blind, comment: 'Dev seed: checked by the seed script.' }, key);
  };
  const qs: Array<[string, string[], string]> = [
    ['A shop sells 4 pens for 80 rupees. What does one pen cost in rupees?', ['10', '20', '30', '40'], 'B'],
    ['A train covers 120 km in 2 hours. What is its average speed in km/h?', ['40', '60', '80', '120'], 'B'],
    ['What is 15% of 200?', ['15', '30', '45', '20'], 'B'],
    ['If 3 workers finish a job in 12 days, how many days do 6 workers need (same pace)?', ['24', '6', '4', '9'], 'B'],
    ['Which number comes next: 2, 6, 12, 20, 30, ?', ['40', '42', '44', '36'], 'B'],
    ['A rectangle is 8 m by 5 m. What is its area in square metres?', ['13', '40', '26', '80'], 'B'],
  ];
  for (const [stem, options, ans] of qs) {
    await add({ kind: 'mcq_single', topic: 'quant', difficulty: 'easy', content: { stem, options, answer: [ans], explanation: 'Worked out from the numbers given in the question.' } }, [ans]);
  }
  await add(
    {
      kind: 'coding', topic: 'code', difficulty: 'easy',
      content: {
        stem: 'Read one integer n from input and print 2 × n.',
        coding: {
          languages: ['python', 'cpp', 'java', 'c', 'javascript'],
          starter: { python: 'n = int(input())\n# print the answer\n', cpp: '#include <iostream>\nint main() {\n  long long n; std::cin >> n;\n  // print the answer\n}\n' },
          reference: { lang: 'python', code: 'print(2 * int(input()))' },
          tests: [{ input: '3', output: '6', sample: true }, ...[0, 7, 21, 100, 99999].map((n) => ({ input: String(n), output: String(2 * n), sample: false }))],
          time_limit_ms: 2000,
        },
        explanation: 'Read n and print 2n with nothing else on the line.',
      },
    },
    null
  );
  await add(
    {
      kind: 'sql', topic: 'sql', difficulty: 'easy',
      content: {
        stem: 'Table emp(id, name, dept). List each dept with its number of employees, as columns dept and n.',
        sql: { setup: "CREATE TABLE emp (id INT, name TEXT, dept TEXT); INSERT INTO emp VALUES (1,'Asha','eng'),(2,'Ravi','eng'),(3,'Meera','ops');", reference: 'SELECT dept, COUNT(*) AS n FROM emp GROUP BY dept', order_matters: false },
        explanation: 'GROUP BY dept with COUNT(*) gives one row per department.',
      },
    },
    null
  );
  const { assessmentId } = await assessments.createAssessment(db, A, { title: 'Demo test (dev)' });
  await assessments.updateAssessment(db, A, assessmentId, {
    spec: {
      // Fixed: one coding and one SQL question exist; randomised would need 3 of each.
      variety: 'fixed', shuffle_options: true,
      sections: [
        { key: 'apt', title: 'Aptitude', minutes: 8, marks: { correct: 4, wrong: -1 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 2 }] },
        { key: 'code', title: 'Coding and SQL', minutes: 7, marks: { correct: 10, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'code', difficulty: 'easy', count: 1 }, { bank_id: bankId, topic: 'sql', difficulty: 'easy', count: 1 }] },
      ],
    },
  });
  await assessments.requestPublish(db, A, assessmentId, {});
  await assessments.decidePublish(db, B, assessmentId, true, {});
  const opens = new Date(now.getTime() - 60_000).toISOString();
  const closes = new Date(now.getTime() + 24 * 3600_000).toISOString();
  await sittings.createSitting(db, { ...A, now: new Date(now.getTime() - 60_000) }, { assessmentId, title: 'Demo exam (secure mode)', mode: 'window', level: 'L1', opensAt: opens, closesAt: closes, joinCode: 'DEMO1' });
  await sittings.createSitting(db, { ...A, now: new Date(now.getTime() - 60_000) }, { assessmentId, title: 'Practice exam', mode: 'window', level: 'L0', opensAt: opens, closesAt: closes, joinCode: 'PRAC1' });
  return { assessmentId };
}

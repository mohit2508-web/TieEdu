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
  await sittings.createSitting(db, { ...A, now: new Date(now.getTime() - 60_000) }, { assessmentId, title: 'Demo proctored exam', mode: 'window', level: 'L2', opensAt: opens, closesAt: closes, joinCode: 'PROC1', snapshotSeconds: 15, requireSideCam: true });
  await sittings.createSitting(db, { ...A, now: new Date(now.getTime() - 60_000) }, { assessmentId, title: 'Demo Safe Exam Browser exam', mode: 'window', level: 'L3', opensAt: opens, closesAt: closes, joinCode: 'LOCK1' });

  // E6a: a written / file / audio test marked by people (code WRIT1).
  const w = await content.createBank(db, A, { name: 'Demo written bank (dev)', codePrefix: 'DWR', topics: [{ label: 'Written' }] });
  const rubric = 'Full marks: names lookups, sorted order and the extra cost on writes. Half: two of these. None: off topic.';
  for (const [kind, marked, stem] of [
    ['subjective', { word_limit: 150 }, 'In your own words, explain why a database index makes reads faster, and what it costs.'],
    ['file', { file_types: ['pdf', 'image'] }, 'Draw the B-tree after inserting 5, 9, 2 and 7, and upload it (PDF or a photo).'],
    ['audio', { max_seconds: 60 }, 'In under a minute, explain what an index is to a manager who does not write code.'],
  ] as const) {
    const r = await content.createItem(db, A, w.bankId, { kind, topic: 'written', difficulty: 'medium', content: { stem, marked: { rubric, ...marked }, explanation: 'The rubric lists the three points: lookups, ordering and the write cost.' } }, key);
    await content.submitItem(db, A, r.itemId, { confirmNotDuplicate: true }, key);
    await content.reviewItem(db, B, r.itemId, { decision: 'approve', blindAnswer: null, comment: 'Dev seed: rubric checked by the seed script.' }, key);
  }
  const wa = await assessments.createAssessment(db, A, { title: 'Demo written test (dev)' });
  await assessments.updateAssessment(db, A, wa.assessmentId, { spec: { variety: 'fixed', shuffle_options: false, sections: [{ key: 'w', title: 'Written', minutes: 15, marks: { correct: 10, wrong: 0 }, slots: [{ bank_id: w.bankId, topic: 'written', difficulty: 'medium', count: 3 }] }] } });
  await assessments.requestPublish(db, A, wa.assessmentId, {});
  await assessments.decidePublish(db, B, wa.assessmentId, true, {});
  await sittings.createSitting(db, { ...A, now: new Date(now.getTime() - 60_000) }, { assessmentId: wa.assessmentId, title: 'Demo written exam', mode: 'window', level: 'L0', opensAt: opens, closesAt: closes, joinCode: 'WRIT1' });

  // E6b: a typing test (code TYPE1).
  const tb = await content.createBank(db, A, { name: 'Demo typing bank (dev)', codePrefix: 'DTY', topics: [{ label: 'Typing' }] });
  const tr = await content.createItem(db, A, tb.bankId, { kind: 'typing', topic: 'typing', difficulty: 'easy', content: { stem: 'Type the passage below as fast and as accurately as you can.', typing: { passage: 'Good typing is steady rather than fast. Keep your eyes on the text, let your fingers find the keys, and fix mistakes as soon as you see them. With practice, speed comes on its own, and accuracy stays.', seconds: 60, target_wpm: 35 }, explanation: 'Net speed counts only the characters typed correctly.' } }, key);
  await content.submitItem(db, A, tr.itemId, { confirmNotDuplicate: true }, key);
  await content.reviewItem(db, B, tr.itemId, { decision: 'approve', blindAnswer: null, comment: 'Dev seed: passage checked by the seed script.' }, key);
  const ta = await assessments.createAssessment(db, A, { title: 'Demo typing test (dev)' });
  await assessments.updateAssessment(db, A, ta.assessmentId, { spec: { variety: 'fixed', shuffle_options: false, sections: [{ key: 't', title: 'Typing', minutes: 3, marks: { correct: 10, wrong: 0 }, slots: [{ bank_id: tb.bankId, topic: 'typing', difficulty: 'easy', count: 1 }] }] } });
  await assessments.requestPublish(db, A, ta.assessmentId, {});
  await assessments.decidePublish(db, B, ta.assessmentId, true, {});
  await sittings.createSitting(db, { ...A, now: new Date(now.getTime() - 60_000) }, { assessmentId: ta.assessmentId, title: 'Demo typing test', mode: 'window', level: 'L0', opensAt: opens, closesAt: closes, joinCode: 'TYPE1' });

  // E8d: timed sections (code SECT1): each section has its own clock; no going back. Section 1 is short on purpose.
  const sa = await assessments.createAssessment(db, A, { title: 'Demo timed-sections test (dev)' });
  await assessments.updateAssessment(db, A, sa.assessmentId, { spec: { variety: 'fixed', shuffle_options: false, timed_sections: true, sections: [
    { key: 'p1', title: 'Part 1', minutes: 1, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 2 }] },
    { key: 'p2', title: 'Part 2', minutes: 2, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 2 }] },
  ] } });
  await assessments.requestPublish(db, A, sa.assessmentId, {});
  await assessments.decidePublish(db, B, sa.assessmentId, true, {});
  await sittings.createSitting(db, { ...A, now: new Date(now.getTime() - 60_000) }, { assessmentId: sa.assessmentId, title: 'Demo timed sections', mode: 'window', level: 'L0', opensAt: opens, closesAt: closes, joinCode: 'SECT1' });

  // E7a (dev only): a finished contest with a winner certificate, to look at the certificate pages.
  // Sign in as champ@demo-cand.test with the demo candidate password; certificate code C-DEMOCHAMP1.
  const candsSvc = await import('../src/services/candidates');
  const champ = await candsSvc.signup(db, { name: 'Champa Demo Rao', email: 'champ@demo-cand.test', password: DEMO_CAND_PASSWORD }, '127.0.0.1', null, now);
  const champId = (await db.query<{ candidate_id: string }>('SELECT candidate_id FROM ex_candidate WHERE exam_id = $1', [champ.examId])).rows[0].candidate_id;
  const past = (h: number) => new Date(now.getTime() - h * 3600_000);
  await db.query(
    `INSERT INTO ex_contest (contest_id, org_id, slug, title, tagline, format, team_size, assessment_id, level, registration_opens_at, registration_closes_at, starts_at, status, results_published_at, created_by, created_at, updated_at, sitting_id)
     VALUES ('demo-contest-past', 'org-tieedu', 'demo-cup-2026', 'Demo Cup 2026 (dev)', 'A finished demo contest', 'quiz', 1, $1, 'L1', $2, $3, $4, 'final', $5, 'dev', $2, $5, (SELECT sitting_id FROM ex_sitting WHERE join_code = 'DEMO1'))`,
    [assessmentId, past(72), past(30), past(26), past(2)]
  );
  await db.query(`INSERT INTO ex_contest_entry (contest_id, candidate_id, board_name, consent_at, registered_at) VALUES ('demo-contest-past', $1, 'Champa R', $2, $2)`, [champId, past(48)]);
  await db.query(`INSERT INTO ex_certificate (code, contest_id, candidate_id, kind, rank, score, of_total, issued_at) VALUES ('C-DEMOCHAMP1', 'demo-contest-past', $1, 'winner', 1, 28, 120, $2)`, [champId, past(2)]);
  return { assessmentId };
}

/**
 * DEV ONLY: a verified "Demo Company" with a published assessment, the
 * agreement accepted, and an owner who can sign in at /org/login with a
 * FIXED password and FIXED authenticator secret (printed by dev-pglite).
 */
export const DEMO_ORG_OWNER = { email: 'owner@democo.test', password: 'Demo-Owner-Pass-1', totpSecret: 'JBSWY3DPEHPK3PXPJBSWY3DP' };

export async function seedDriveDemo(db: Db, key: Buffer, now = new Date()) {
  const { encrypt } = await import('../src/lib/crypto');
  const { hashPassword } = await import('../src/lib/password');
  const orgs = await import('../src/services/orgs');
  const access = await import('../src/services/access');
  const { AGREEMENT_HASH, AGREEMENT_VERSION } = await import('../src/content/agreement');
  await db.query(`INSERT INTO ex_staff (staff_id, email, name, status) VALUES ('dev-a','dev-a@dev','Dev A','active'), ('dev-b','dev-b@dev','Dev B','active'), ('dev-c','dev-c@dev','Dev C','active') ON CONFLICT DO NOTHING`);
  const ctx = (id: string): StaffCtx => ({ staffId: id, email: `${id}@dev`, roles: ['super_admin'], perms: permissionsFor(['super_admin']), ip: null, now });
  const org = await orgs.createOrg(db, ctx('dev-a'), { name: 'Demo Company', type: 'company', domain: 'democo.test', kyc: { owner_name: 'Demo Owner', owner_email: DEMO_ORG_OWNER.email, cin: 'U72200UP2015PTC012345' } });
  // democo.test is not a real TLD for isDomain(), so verify directly (dev only).
  await db.query(`UPDATE ex_org SET status = 'verified', verified_by = 'dev-b', verified_at = $1 WHERE org_id = $2`, [now, org.org_id]);
  for (const [who, by] of [['dev-a', 'dev-b'], ['dev-b', 'dev-c']]) {
    const g = await access.requestGrant(db, ctx('dev-a'), { staffId: who, orgId: org.org_id, scope: 'question_bank', reason: 'Dev seed: build the demo company test', days: 90 });
    await access.decideGrant(db, ctx(by), g.grantId, true, {});
  }
  const { bankId } = await content.createBank(db, ctx('dev-a'), { orgId: org.org_id, name: 'Demo Company OA', codePrefix: 'DCO', topics: [{ label: 'Quant' }] });
  for (let i = 0; i < 4; i++) {
    const it = await content.createItem(db, ctx('dev-a'), bankId, { kind: 'mcq_single', topic: 'quant', difficulty: 'easy', content: { stem: `Demo Company question ${i + 1}: 12 × ${i + 2} equals which number?`, options: ['1', String(12 * (i + 2)), '3', '4'], answer: ['B'], explanation: 'Multiply the two numbers to get the second option.' } }, key);
    await content.submitItem(db, ctx('dev-a'), it.itemId, {}, key);
    await content.reviewItem(db, ctx('dev-b'), it.itemId, { decision: 'approve', blindAnswer: ['B'] }, key);
  }
  const { assessmentId } = await assessments.createAssessment(db, ctx('dev-a'), { orgId: org.org_id, title: 'Demo Company online assessment' });
  await assessments.updateAssessment(db, ctx('dev-a'), assessmentId, { spec: { variety: 'fixed', sections: [{ key: 'q', title: 'Aptitude', minutes: 10, marks: { correct: 1, wrong: 0 }, slots: [{ bank_id: bankId, topic: 'quant', difficulty: 'easy', count: 3 }] }] } });
  await assessments.requestPublish(db, ctx('dev-a'), assessmentId, {});
  await assessments.decidePublish(db, ctx('dev-b'), assessmentId, true, {});
  const memberId = 'dev-org-owner';
  await db.query(
    `INSERT INTO ex_org_member (member_id, org_id, email, name, role, status, password_hash, totp_secret_enc, totp_enabled, added_by, created_at) VALUES ($1,$2,$3,'Demo Owner','org_owner','active',$4,$5,TRUE,'dev',$6)`,
    [memberId, org.org_id, DEMO_ORG_OWNER.email, await hashPassword(DEMO_ORG_OWNER.password), encrypt(DEMO_ORG_OWNER.totpSecret, key), now]
  );
  await db.query('INSERT INTO ex_org_agreement (org_id, version, text_hash, accepted_by, accepted_at) VALUES ($1,$2,$3,$4,$5)', [org.org_id, AGREEMENT_VERSION, AGREEMENT_HASH, memberId, now]);
  return { orgId: org.org_id, assessmentId };
}

/**
 * DEV ONLY (needs seedDriveDemo first): a second Demo Company owner, and a
 * drive whose round-1 exam already happened (12 candidates, past times),
 * with results not yet computed. Candidates sign in as cand<N>@demo-cand.test.
 */
export const DEMO_OWNER2 = { email: 'owner2@democo.test', password: 'Demo-Owner-Pass-2', totpSecret: 'KRSXG5CTMVRXEZLUKRSXG5CT' };
export const DEMO_CAND_PASSWORD = 'demo-cand-pass-1';

export async function seedResultsDemo(db: Db, key: Buffer, now = new Date()) {
  const { encrypt, decryptFromBrowserFormat } = await import('../src/lib/crypto');
  const { hashPassword } = await import('../src/lib/password');
  const drives = await import('../src/services/drives');
  const dc = await import('../src/services/driveCandidate');
  const cands = await import('../src/services/candidates');
  const att = await import('../src/services/attempts');
  const { ORG_ROLE_PERMISSIONS } = await import('../src/auth/orgPermissions');
  const org = (await db.query<{ org_id: string }>(`SELECT org_id FROM ex_org WHERE slug = 'demo-company'`)).rows[0];
  const assessment = (await db.query<{ assessment_id: string }>('SELECT assessment_id FROM ex_assessment WHERE org_id = $1', [org.org_id])).rows[0];
  await db.query(
    `INSERT INTO ex_org_member (member_id, org_id, email, name, role, status, password_hash, totp_secret_enc, totp_enabled, added_by, created_at) VALUES ('dev-org-owner2',$1,$2,'Second Owner','org_owner','active',$3,$4,TRUE,'dev',$5)`,
    [org.org_id, DEMO_OWNER2.email, await hashPassword(DEMO_OWNER2.password), encrypt(DEMO_OWNER2.totpSecret, key), now]
  );
  const T0 = new Date(now.getTime() - 4 * 3600_000);
  const at = (min: number) => new Date(T0.getTime() + min * 60_000);
  const octx = (when: Date) => ({ memberId: 'dev-org-owner', orgId: org.org_id, orgName: 'Demo Company', orgType: 'company', orgStatus: 'verified', email: 'owner@democo.test', name: 'Demo Owner', role: 'org_owner' as const, perms: new Set(ORG_ROLE_PERMISSIONS.org_owner), ip: null, now: when });
  const d = await drives.createDrive(db, octx(T0), {
    title: 'Campus hiring (results demo)', role_title: 'Graduate engineer', location: 'Noida', capacity: 100,
    description: 'Demo drive whose online assessment has already taken place, so its results can be computed, shortlisted and released.',
    registration_opens_at: T0.toISOString(), registration_closes_at: at(60).toISOString(),
  });
  const r1 = await drives.addRound(db, octx(T0), d.driveId, { kind: 'assessment', assessmentId: assessment.assessment_id, level: 'L0', title: 'Online assessment' });
  await drives.addRound(db, octx(T0), d.driveId, { kind: 'interview', title: 'Technical interview' });
  const slot = await drives.addSlot(db, octx(T0), d.driveId, r1.roundId, { startsAt: at(90).toISOString(), capacity: 100 });
  await drives.launchDrive(db, octx(T0), d.driveId);
  for (let i = 0; i < 12; i++) {
    const s = await cands.signup(db, { name: `Demo Candidate ${String(i + 1).padStart(2, '0')}`, email: `cand${i}@demo-cand.test`, password: DEMO_CAND_PASSWORD }, '127.0.0.1', null, at(5));
    const cid = (await db.query<{ candidate_id: string }>('SELECT candidate_id FROM ex_candidate WHERE exam_id = $1', [s.examId])).rows[0].candidate_id;
    await cands.saveProfile(db, { subject_id: cid } as any, { college: i % 2 ? 'GLA University' : 'AKTU College', degree: 'B.Tech', branch: 'CSE', batch_year: 2027, cgpa: 8 }, null, at(6));
    await dc.register(db, cid, d.slug, { consent: true }, at(10), null);
    await dc.bookSlot(db, cid, r1.roundId, slot.slotId, at(15), null);
    if (i >= 10) continue; // two are absent
    const o = await att.openAttempt(db, cid, slot.sittingId, key, at(70), null, null);
    const st = await att.start(db, cid, o.attemptId, {}, key, at(91), null);
    const a = (await db.query<{ paper_blob: string }>('SELECT paper_blob FROM ex_attempt WHERE attempt_id = $1', [o.attemptId])).rows[0];
    const paper = JSON.parse(decryptFromBrowserFormat(a.paper_blob, Buffer.from(st.key, 'base64')));
    const items = paper.sections.flatMap((x: { items: { item_id: string }[] }) => x.items);
    const right = i % 4; // 0..3 of 3 questions
    await att.saveAnswers(db, cid, o.attemptId, items.map((it: { item_id: string }, k: number) => ({ itemId: it.item_id, response: [k < right ? 'B' : 'A'], seq: 1 })), at(95));
    await att.submit(db, cid, o.attemptId, at(97), null, (id) => att.finalizeScore(db, id, key));
  }
  return { driveId: d.driveId, slug: d.slug };
}

/** Dev only: a contest on the demo test for the contest load test (registration open now). */
export async function seedContestLoad(db: Db, key: Buffer, startInMinutes: number, now = new Date()) {
  void key;
  const contests = await import('../src/services/contests');
  const ctx = (id: string): StaffCtx => ({ staffId: id, email: `${id}@dev`, roles: ['super_admin'], perms: permissionsFor(['super_admin']), ip: null, now });
  const a = (await db.query<{ assessment_id: string }>(`SELECT assessment_id FROM ex_assessment WHERE title = 'Demo test (dev)'`)).rows[0];
  if (!a) throw new Error('Run with --demo too.');
  const startsAt = new Date(Math.ceil((now.getTime() + startInMinutes * 60_000) / 60_000) * 60_000);
  const { contestId } = await contests.createContest(db, ctx('dev-contest'), { slug: 'load-cup', title: 'Load Cup (dev)', format: 'quiz', teamSize: 1, assessmentId: a.assessment_id, level: 'L1', registrationOpensAt: new Date(now.getTime() - 60_000).toISOString(), registrationClosesAt: startsAt.toISOString(), startsAt: startsAt.toISOString(), freezeMinutes: 5 });
  await contests.publishContest(db, ctx('dev-contest'), contestId);
  return startsAt;
}

/**
 * DEV ONLY (E8a): Demo College runs its own internal exams. A verified college
 * with the agreement accepted, an owner and a reviewer (FIXED passwords and
 * authenticator keys), and no questions yet: the browser check builds them.
 */
export const DEMO_COLLEGE = {
  owner: { email: 'tpo@democollege.test', password: 'Demo-College-Pass-1', totpSecret: 'GEZDGNBVGY3TQOJQGEZDGNBV' },
  reviewer: { email: 'hod@democollege.test', password: 'Demo-College-Pass-2', totpSecret: 'MFRGGZDFMZTWQ2LKMFRGGZDF' },
};
export async function seedCollegeDemo(db: Db, key: Buffer) {
  const now = new Date();
  const { encrypt } = await import('../src/lib/crypto');
  const { hashPassword } = await import('../src/lib/password');
  const orgs = await import('../src/services/orgs');
  const { AGREEMENT_HASH, AGREEMENT_VERSION } = await import('../src/content/agreement');
  await db.query(`INSERT INTO ex_staff (staff_id, email, name, status) VALUES ('dev-a','dev-a@dev','Dev A','active') ON CONFLICT DO NOTHING`);
  const ctx: StaffCtx = { staffId: 'dev-a', email: 'dev-a@dev', roles: ['super_admin'], perms: permissionsFor(['super_admin']), ip: null, now };
  const org = await orgs.createOrg(db, ctx, { name: 'Demo College', type: 'college', domain: 'democollege.test', kyc: { owner_name: 'Training Head', owner_email: DEMO_COLLEGE.owner.email, aishe_code: 'C-00001' } });
  await db.query(`UPDATE ex_org SET status = 'verified', verified_by = 'dev-a', verified_at = $1 WHERE org_id = $2`, [now, org.org_id]);
  const add = async (id: string, who: { email: string; password: string; totpSecret: string }, name: string, role: string) =>
    db.query(
      `INSERT INTO ex_org_member (member_id, org_id, email, name, role, status, password_hash, totp_secret_enc, totp_enabled, added_by, created_at) VALUES ($1,$2,$3,$4,$5,'active',$6,$7,TRUE,'dev',$8)`,
      [id, org.org_id, who.email, name, role, await hashPassword(who.password), encrypt(who.totpSecret, key), now]
    );
  await add('dev-college-owner', DEMO_COLLEGE.owner, 'Training Head', 'org_owner');
  await add('dev-college-hod', DEMO_COLLEGE.reviewer, 'HOD Computer Science', 'reviewer');
  await db.query('INSERT INTO ex_org_agreement (org_id, version, text_hash, accepted_by, accepted_at) VALUES ($1,$2,$3,$4,$5)', [org.org_id, AGREEMENT_VERSION, AGREEMENT_HASH, 'dev-college-owner', now]);
  return { orgId: org.org_id };
}

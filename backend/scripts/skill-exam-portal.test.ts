/**
 * E8b: skill tests and company mocks on TiEEdu Exam. Pure tests on an
 * in-memory store (no database): the per-test switch, and that a result from
 * TiEEdu Exam gives the same outcome (certificate, coins, weak-topic plan) as
 * the in-house runner, exactly once.
 */
import assert from 'node:assert/strict';
import { cleanExamPortal, examPortalOf, recordPortalResult } from '../src/lib/skillExamPortal';
import { settleOutcome } from '../src/lib/skillOutcome';

let pass = 0;
let fail = 0;
function t(name: string, fn: () => void) {
  try {
    fn();
    pass++;
  } catch (e: any) {
    fail++;
    console.log(`FAIL ${name}: ${e.message}`);
  }
}

const assessment = (extra: Record<string, unknown> = {}) => ({
  id: 'asm-1', skillId: 'sk-1', title: 'TCS NQT mock', durationMinutes: 60, passingScore: 60, maxRetakes: 3,
  certificateThresholds: { pass: 60, proficient: 75, advanced: 85, expert: 90 }, ...extra,
});
const store = () => ({
  assessments: [assessment({ examPortal: { enabled: true, providerExamId: 'sitting-abcdef12', providerCode: 'tieedu_exam' } })],
  skills: [{ id: 'sk-1', slug: 'tcs-nqt-mock', name: 'TCS NQT Mock', company_slug: 'tcs', status: 'active' }],
  users: [{ id: 'u-1', name: 'Riya Singh', email: 'riya@example.com' }],
  attempts: [] as any[],
  skillCertificates: [] as any[],
  recommendations: [] as any[],
});
const result = (extra: Record<string, unknown> = {}) => ({
  userId: 'u-1', assessmentId: 'asm-1', providerAttemptId: 'ex-att-1',
  startedAt: '2026-12-07T10:00:00.000Z', submittedAt: '2026-12-07T10:40:00.000Z',
  score: 40, maxScore: 50, percentage: 80,
  sections: [
    { key: 'quant', title: 'Quantitative', score: 30, max: 30, attempted: 6, correct: 6, total: 6 },
    { key: 'verbal', title: 'Verbal', score: 10, max: 20, attempted: 4, correct: 2, total: 4 },
  ],
  violations: { warnings: 1, flagged: false, submit_reason: 'candidate' },
  ...extra,
});

t('the switch is off unless enabled with an exam id', () => {
  assert.equal(examPortalOf(assessment() as any), null);
  assert.equal(examPortalOf(assessment({ examPortal: { enabled: false, providerExamId: 'sitting-abcdef12' } }) as any), null);
  assert.equal(examPortalOf(assessment({ examPortal: { enabled: true, providerExamId: '' } }) as any), null);
  assert.deepEqual(examPortalOf(assessment({ examPortal: { enabled: true, providerExamId: 'sitting-abcdef12' } }) as any), { enabled: true, providerExamId: 'sitting-abcdef12', providerCode: 'tieedu_exam' });
});

t('admin input is checked', () => {
  assert.ok('error' in cleanExamPortal({ enabled: true, providerExamId: 'x' }));
  assert.ok('error' in cleanExamPortal({ enabled: true, providerExamId: 'sitting-abcdef12', providerCode: 'Bad Code!' }));
  assert.deepEqual(cleanExamPortal({ enabled: true, providerExamId: ' sitting-abcdef12 ' }), { value: { enabled: true, providerExamId: 'sitting-abcdef12', providerCode: 'tieedu_exam' } });
  assert.deepEqual(cleanExamPortal({ enabled: false }), { value: null });
  const off = cleanExamPortal({ enabled: false, providerExamId: 'sitting-abcdef12' });
  assert.ok('value' in off && off.value?.enabled === false, 'turning it off keeps the id for later');
});

t('a TiEEdu Exam result becomes a normal submitted attempt with a certificate', () => {
  const db = store();
  const out = recordPortalResult(db, result());
  assert.ok(!('error' in out));
  if ('error' in out) return;
  assert.equal(out.created, true);
  const a: any = out.attempt;
  assert.equal(a.status, 'submitted');
  assert.equal(a.score, 80);
  assert.equal(a.passFail, 'pass');
  assert.equal(a.skillLevel, 'advanced');
  assert.equal(a.totalQuestions, 10);
  assert.equal(a.correctAnswers, 8);
  assert.equal(a.incorrectAnswers, 2);
  assert.equal(a.unanswered, 0);
  assert.equal(a.totalTimeSpentSec, 40 * 60);
  assert.deepEqual(a.topicPerformance.map((x: any) => [x.topicName, x.percentage]), [['Quantitative', 100], ['Verbal', 50]]);
  assert.equal(a.examPortal.providerAttemptId, 'ex-att-1');
  assert.equal(out.certificate?.level, 'proficient');
  assert.equal(out.certificate?.studentName, 'Riya Singh');
  assert.equal(db.skillCertificates.length, 1);
  assert.equal(db.recommendations.length, 1, 'Verbal 50% is a weak topic');
  assert.deepEqual(out.weakTopics.map((w) => w.topicName), ['Verbal']);
  const coins = ((db as any).coin_ledger || []).map((e: any) => e.rule || e.kind || e.reason || e.type);
  assert.ok((db as any).coin_ledger?.length >= 2, `company mock: submit + 70% coins (${JSON.stringify(coins)})`);
});

t('the same result delivered twice is recorded once', () => {
  const db = store();
  recordPortalResult(db, result());
  const again = recordPortalResult(db, result());
  assert.ok(!('error' in again) && again.created === false);
  assert.equal(db.attempts.length, 1);
  assert.equal(db.skillCertificates.length, 1);
});

t('a retake is a new attempt', () => {
  const db = store();
  recordPortalResult(db, result());
  recordPortalResult(db, result({ providerAttemptId: 'ex-att-2', score: 50, percentage: 100 }));
  assert.equal(db.attempts.length, 2);
  assert.equal(db.skillCertificates.at(-1).level, 'expert');
});

t('same score → same outcome as the in-house runner', () => {
  const db1 = store();
  const viaPortal = recordPortalResult(db1, result());
  const db2 = store();
  const inHouse: any = { id: 'att-x', userId: 'u-1', assessmentId: 'asm-1', skillId: 'sk-1', score: 80, skillLevel: 'advanced', topicPerformance: [{ topicId: 't', topicName: 'Verbal', correct: 2, total: 4, percentage: 50 }] };
  db2.attempts.push(inHouse);
  const own = settleOutcome(db2, inHouse, db2.assessments[0] as any);
  assert.ok(!('error' in viaPortal));
  if ('error' in viaPortal) return;
  assert.equal(viaPortal.certificate?.level, own.certificate?.level);
  assert.equal(viaPortal.attempt.isEligibleForCertificate, inHouse.isEligibleForCertificate);
});

t('below the pass mark: no certificate; flagged attempts are kept for a person, not failed automatically', () => {
  const db = store();
  const out = recordPortalResult(db, result({ score: 20, percentage: 40, violations: { warnings: 3, flagged: true, submit_reason: 'strike_limit' } }));
  assert.ok(!('error' in out));
  if ('error' in out) return;
  assert.equal(out.certificate, null);
  assert.equal(out.attempt.passFail, 'fail');
  assert.equal((out.attempt as any).examPortal.flagged, true);
  assert.equal(out.attempt.tabSwitchCount, 3);
});

t('refusals: unknown test, no final score', () => {
  assert.ok('error' in recordPortalResult(store(), result({ assessmentId: 'nope' })));
  assert.ok('error' in recordPortalResult(store(), result({ score: null })));
  assert.ok('error' in recordPortalResult(store(), result({ maxScore: 0 })));
});

console.log(`skill-exam-portal: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);

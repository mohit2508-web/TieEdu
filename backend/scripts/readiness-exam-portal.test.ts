/**
 * E8c: a course readiness test sat on TiEEdu Exam. Pure tests on an in-memory
 * store: the switch, and that section results give exactly the in-house rules
 * (perfect module = tested out, warnings void credits, untestable modules never
 * count, credits written into progress, offer price), exactly once.
 */
import assert from 'node:assert/strict';
import { readinessPortalOf, recordPortalReadiness } from '../src/lib/readinessExamPortal';
import { currentOffer, readinessStateFor, submitReadiness, startReadiness } from '../src/lib/readiness';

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

const q = (id: string, topic: string) => ({ id, topic, prompt: `Question ${id}?`, options: ['a', 'b', 'c', 'd'], correct_index: 1, explanation: 'b.' });
const course = (portal: unknown = { enabled: true, providerExamId: 'sitting-aif-ready' }): any => ({
  id: 'c-aif', slug: 'ai-first', title: 'AI.FIRST', price_inr: 99, published: true,
  modules: [1, 2, 3, 4].map((n) => ({ id: `aif-m${n}`, title: `Module ${n}`, sort_order: n, lessons: [{ id: `l${n}a`, duration_minutes: 30 }, { id: `l${n}b`, duration_minutes: 30 }] })),
  readiness: {
    per_module: 2, duration_minutes: 30, retake_cooldown_hours: 24, max_attempts: 3, foundation_below_percent: 35,
    untestable_module_ids: ['aif-m4'],
    offer_tiers: [{ min_tested_out: 2, price_inr: 49 }],
    bank: ['aif-m1', 'aif-m2', 'aif-m3', 'aif-m4'].flatMap((m) => [q(`${m}-1`, m), q(`${m}-2`, m)]),
    examPortal: portal,
  },
});
const store = (c = course()) => ({ courses: [c], course_progress: { u1: { 'c-aif': { completed_lesson_ids: [] as string[], updated_at: '' } } } as any, course_readiness: undefined as any });
const sec = (key: string, correct: number, total: number) => ({ key, title: key, score: correct, max: total, attempted: total, correct, total });
const result = (extra: Record<string, unknown> = {}) => ({
  userId: 'u1', providerAttemptId: 'ex-1', startedAt: '2026-12-07T10:00:00.000Z', submittedAt: '2026-12-07T10:25:00.000Z',
  sections: [sec('aif-m1', 2, 2), sec('aif-m2', 2, 2), sec('aif-m3', 1, 2), sec('aif-m4', 2, 2)],
  violations: { warnings: 0, flagged: false },
  ...extra,
});

t('switch: off unless enabled with an exam id', () => {
  assert.equal(readinessPortalOf(course(null)), null);
  assert.equal(readinessPortalOf(course({ enabled: false, providerExamId: 'sitting-aif-ready' })), null);
  assert.equal(readinessPortalOf(course())?.providerExamId, 'sitting-aif-ready');
  assert.equal(readinessPortalOf({ id: 'x' } as any), null, 'a course without readiness');
});

t('perfect modules are tested out; untestable never; credits land in progress; offer opens', () => {
  const c = course();
  const db = store(c);
  const out = recordPortalReadiness(db, c, result());
  assert.ok(!('error' in out));
  if ('error' in out) return;
  assert.deepEqual(out.attempt.tested_out_module_ids.sort(), ['aif-m1', 'aif-m2']);
  assert.equal(out.attempt.score_percent, 88, '7 of 8');
  assert.equal(out.report.tested_out_count, 2);
  assert.equal(out.report.modules.find((m) => m.module_id === 'aif-m3')?.status, 'review');
  assert.deepEqual(db.course_progress.u1['c-aif'].completed_lesson_ids.sort(), ['l1a', 'l1b', 'l2a', 'l2b']);
  assert.equal(currentOffer(db, 'u1', c)?.price_inr, 49);
  assert.equal(readinessStateFor(db, 'u1', c)?.attempts_used, 1, 'counts towards the attempt limit');
});

t('two warnings (or a warning-limit submit) void the credits', () => {
  for (const v of [{ warnings: 2, flagged: false }, { warnings: 0, flagged: true }]) {
    const c = course();
    const db = store(c);
    const out = recordPortalReadiness(db, c, result({ violations: v }));
    assert.ok(!('error' in out));
    if ('error' in out) return;
    assert.equal(out.attempt.credits_voided, true);
    assert.deepEqual(out.attempt.tested_out_module_ids, []);
    assert.deepEqual(db.course_progress.u1['c-aif'].completed_lesson_ids, []);
    assert.equal(currentOffer(db, 'u1', c), null);
  }
});

t('a section whose key is not a module earns nothing and is kept for the admin', () => {
  const c = course();
  const db = store(c);
  const out = recordPortalReadiness(db, c, result({ sections: [sec('Module 1', 2, 2), sec('aif-m2', 2, 2)] }));
  assert.ok(!('error' in out));
  if ('error' in out) return;
  assert.deepEqual(out.attempt.tested_out_module_ids, ['aif-m2']);
  assert.deepEqual(out.attempt.exam_portal?.unmatched_sections, ['Module 1']);
});

t('the same result delivered twice is recorded once', () => {
  const c = course();
  const db = store(c);
  recordPortalReadiness(db, c, result());
  const again = recordPortalReadiness(db, c, result());
  assert.ok(!('error' in again) && again.created === false);
  assert.equal(db.course_readiness.u1['c-aif'].attempts.length, 1);
});

t('same answers → same credits as the in-house paper', () => {
  const c = course(null);
  const db = store(c);
  const start = startReadiness(db, 'u1', c);
  assert.ok(!('error' in start));
  if ('error' in start) return;
  // Right on m1, m2 and m4; one wrong on m3 (as in result()).
  const answers: Record<string, number> = {};
  for (const id of start.attempt.question_ids) answers[id] = id === 'aif-m3-2' ? 0 : 1;
  const own = submitReadiness(db, 'u1', c, start.attempt.id, answers, 0);
  assert.ok(!('error' in own));
  const c2 = course();
  const db2 = store(c2);
  const portal = recordPortalReadiness(db2, c2, result());
  if ('error' in own || 'error' in portal) return;
  assert.deepEqual(portal.attempt.tested_out_module_ids.sort(), own.report.modules.filter((m) => m.status === 'tested_out').map((m) => m.module_id).sort());
  assert.equal(portal.report.offer_price_inr, own.report.offer_price_inr);
});

t('refusals: no sections, no readiness test', () => {
  const c = course();
  assert.ok('error' in recordPortalReadiness(store(c), c, result({ sections: [] })));
  const none: any = { ...course(), readiness: undefined };
  assert.ok('error' in recordPortalReadiness(store(none), none, result()));
});

console.log(`readiness-exam-portal: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);

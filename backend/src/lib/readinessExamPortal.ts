import crypto from 'crypto';
import type { Course, ReadinessAttempt } from '../data/db';
import { orderedModules } from './courses';
import { applyReadinessCredits, readinessConfigOf, readinessRecord, READINESS_STRIKE_VOID, reportFor, testableModules, type ReadinessReport } from './readiness';
import { examPortalOf, type ExamPortalSetting } from './skillExamPortal';

/**
 * E8c (TIEEDU_EXAM_PORTAL_PLAN.md §12): a course's readiness test (AI.FIRST
 * today; any course with one) can be sat on TiEEdu Exam instead of the
 * in-house paper. Same pattern as skill tests (lib/skillExamPortal.ts):
 *
 * - switch per course (`course.readiness.examPortal`), OFF unless an admin
 *   turns it on; with it off nothing changes;
 * - Start keeps the attempt limit and cooldown, then issues a single-use bridge
 *   launch (drive_id = COURSE_READINESS_DRIVE, test_id = the course id);
 * - the result comes back per section. Each TiEEdu Exam section's KEY must be
 *   the module id it tests (e.g. "aif-m3"); the usual rules then apply
 *   unchanged: a module is tested out only on a perfect module score, and
 *   READINESS_STRIKE_VOID or more warnings (or a warning-limit submit) void
 *   the credits. Sections whose key is not a module are kept for the admin and
 *   never earn credits.
 */
export const COURSE_READINESS_DRIVE = '__course_readiness__';

export function readinessPortalOf(course: Course | null | undefined): ExamPortalSetting | null {
  return examPortalOf({ examPortal: course?.readiness?.examPortal } as any);
}

interface Section { key?: string; title?: string; correct?: number; total?: number }
export interface ReadinessPortalResult {
  userId: string;
  providerAttemptId: string;
  startedAt?: string | null;
  submittedAt?: string | null;
  sections?: Section[] | null;
  violations?: { warnings?: number; flagged?: boolean } | null;
}

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** Records a readiness result from TiEEdu Exam (mutates `db`; the caller saves). Idempotent per Exam attempt. */
export function recordPortalReadiness(db: any, course: Course, r: ReadinessPortalResult): { created: boolean; attempt: ReadinessAttempt; report: ReadinessReport } | { error: string } {
  const cfg = readinessConfigOf(course);
  if (!cfg) return { error: 'this course has no readiness test' };
  const rec = readinessRecord(db, r.userId, course.id, true)!;
  const existing = rec.attempts.find((a) => a.exam_portal?.provider_attempt_id === r.providerAttemptId);
  if (existing) return { created: false, attempt: existing, report: reportFor(course, cfg, existing) };
  const sections = Array.isArray(r.sections) ? r.sections.slice(0, 100) : [];
  if (!sections.length) return { error: 'result has no sections' };

  const modules = new Set(orderedModules(course).map((m) => m.id));
  const testable = new Set(testableModules(course, cfg).map((m) => m.id));
  const untestable = new Set(cfg.untestable_module_ids || []);
  const perModule: Record<string, { correct: number; total: number }> = {};
  const unmatched: string[] = [];
  let correct = 0;
  let total = 0;
  for (const s of sections) {
    const key = String(s.key || '');
    const c = Math.min(count(s.correct), count(s.total));
    const t = count(s.total);
    correct += c;
    total += t;
    if (!modules.has(key)) {
      unmatched.push(key || String(s.title || '?'));
      continue;
    }
    const cur = perModule[key] || { correct: 0, total: 0 };
    perModule[key] = { correct: cur.correct + c, total: cur.total + t };
  }

  const strikes = Math.max(0, Math.min(99, count(r.violations?.warnings)));
  const flagged = !!r.violations?.flagged;
  const voided = flagged || strikes >= READINESS_STRIKE_VOID;
  const now = new Date().toISOString();
  const attempt: ReadinessAttempt = {
    id: `rdy-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    started_at: r.startedAt || now,
    submitted_at: r.submittedAt || now,
    question_ids: [],
    graded: true,
    score_percent: total ? Math.round((correct / total) * 100) : 0,
    per_module: perModule,
    tested_out_module_ids: voided
      ? []
      : Object.entries(perModule)
          .filter(([m, s]) => testable.has(m) && !untestable.has(m) && s.total > 0 && s.correct === s.total)
          .map(([m]) => m),
    strikes,
    credits_voided: voided,
    exam_portal: { provider_attempt_id: r.providerAttemptId, unmatched_sections: unmatched, flagged },
  };
  rec.attempts.push(attempt);
  // A retake re-opens the path decision against the new result (as in-house).
  rec.path_choice = null;
  applyReadinessCredits(db, r.userId, course);
  return { created: true, attempt, report: reportFor(course, cfg, attempt) };
}

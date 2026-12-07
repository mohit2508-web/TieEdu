import type { Assessment, Attempt, Skill, SkillCertificate } from '../data/skillTestTypes';
import { newSkillId, scoreLevel, settleOutcome } from './skillOutcome';

/**
 * E8b (TIEEDU_EXAM_PORTAL_PLAN.md §12): a skill test or company mock can run on
 * TiEEdu Exam (exam.tieedu.in) instead of the in-house runner.
 *
 * - The switch is per assessment (`assessment.examPortal`), OFF unless an admin
 *   turns it on and names the on-demand exam on TiEEdu Exam. With it off,
 *   nothing changes.
 * - Start issues a bridge launch (the same signed, single-use launch tokens as
 *   mock drives) instead of opening the old runner. Launches for skill tests
 *   carry drive_id = SKILL_TEST_DRIVE and test_id = the assessment id, so the
 *   existing provenance rule (a result is believed only if TiEEdu issued a
 *   launch for that user and test) protects them too.
 * - The result comes back as `attempt.completed`; it becomes a normal submitted
 *   Attempt with the same certificate, coins and weak-topic plan as before
 *   (lib/skillOutcome). Exam sections stand in for topics.
 */
export const SKILL_TEST_DRIVE = '__skill_test__';
export const DEFAULT_PROVIDER_CODE = 'tieedu_exam';

export interface ExamPortalSetting {
  enabled: boolean;
  providerExamId: string;
  providerCode: string;
}

export function examPortalOf(a: Assessment | undefined | null): ExamPortalSetting | null {
  const p = (a as any)?.examPortal;
  if (!p || p.enabled !== true || typeof p.providerExamId !== 'string' || !p.providerExamId) return null;
  return { enabled: true, providerExamId: p.providerExamId, providerCode: typeof p.providerCode === 'string' && p.providerCode ? p.providerCode : DEFAULT_PROVIDER_CODE };
}

/** Admin input → a clean setting, or an error message. */
export function cleanExamPortal(raw: any): { value: ExamPortalSetting | null } | { error: string } {
  if (!raw || raw.enabled !== true) return { value: raw?.providerExamId ? { enabled: false, providerExamId: String(raw.providerExamId).trim(), providerCode: DEFAULT_PROVIDER_CODE } : null };
  const id = String(raw.providerExamId || '').trim();
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) return { error: 'Paste the on-demand exam id from TiEEdu Exam (Exams → the test → its id).' };
  const code = String(raw.providerCode || DEFAULT_PROVIDER_CODE).trim();
  if (!/^[a-z0-9_]{2,40}$/.test(code)) return { error: 'Provider code looks wrong.' };
  return { value: { enabled: true, providerExamId: id, providerCode: code } };
}

interface Section { key?: string; title?: string; score?: number; max?: number; attempted?: number; correct?: number; total?: number }
export interface PortalResult {
  userId: string;
  assessmentId: string;
  providerAttemptId: string;
  startedAt?: string | null;
  submittedAt?: string | null;
  score: number | null;
  maxScore: number | null;
  percentage: number | null;
  sections?: Section[] | null;
  violations?: { warnings?: number; flagged?: boolean; submit_reason?: string | null } | null;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/**
 * Records a result from TiEEdu Exam (mutates `db`; the caller saves).
 * Idempotent on the provider's attempt id: a repeated delivery returns the
 * attempt made the first time and issues nothing new.
 */
export function recordPortalResult(db: any, r: PortalResult): { created: boolean; attempt: Attempt; certificate: SkillCertificate | null; weakTopics: { topicName: string }[]; skillName: string } | { error: string } {
  const assessment: Assessment | undefined = (db.assessments || []).find((a: Assessment) => a.id === r.assessmentId);
  if (!assessment) return { error: 'unknown assessment' };
  const skill: Skill | undefined = (db.skills || []).find((s: Skill) => s.id === assessment.skillId);
  db.attempts = db.attempts || [];
  const existing = db.attempts.find((a: any) => a.examPortal?.providerAttemptId === r.providerAttemptId);
  if (existing) {
    const cert = (db.skillCertificates || []).find((c: SkillCertificate) => c.id === existing.certificateId) || null;
    return { created: false, attempt: existing, certificate: cert, weakTopics: [], skillName: skill?.name || 'Skill' };
  }
  if (r.score === null || r.maxScore === null || !(r.maxScore > 0)) return { error: 'result has no final score yet' };

  const pct = r.percentage !== null && Number.isFinite(r.percentage) ? r.percentage : (r.score / r.maxScore) * 100;
  const score = Math.max(0, Math.min(100, Math.round(pct)));
  const sections = Array.isArray(r.sections) ? r.sections.slice(0, 50) : [];
  const total = sections.reduce((n, s) => n + num(s.total), 0);
  const correct = sections.reduce((n, s) => n + num(s.correct), 0);
  const attempted = sections.reduce((n, s) => n + num(s.attempted), 0);
  const now = new Date().toISOString();
  const attempt: Attempt & { examPortal: Record<string, unknown> } = {
    id: newSkillId('att'),
    userId: r.userId,
    assessmentId: assessment.id,
    skillId: assessment.skillId,
    questionOrder: [],
    answers: [],
    status: 'submitted',
    startedAt: r.startedAt || now,
    submittedAt: r.submittedAt || now,
    timeLimitMinutes: assessment.durationMinutes,
    totalTimeSpentSec: r.startedAt && r.submittedAt ? Math.max(0, Math.round((Date.parse(r.submittedAt) - Date.parse(r.startedAt)) / 1000)) : 0,
    totalQuestions: total,
    correctAnswers: correct,
    incorrectAnswers: Math.max(0, attempted - correct),
    unanswered: Math.max(0, total - attempted),
    markedReviewCount: 0,
    score,
    percentage: score,
    passFail: score >= assessment.passingScore ? 'pass' : 'fail',
    skillLevel: scoreLevel(score),
    // Sections of the TiEEdu Exam paper stand in for topics.
    topicPerformance: sections.map((s, i) => ({
      topicId: `exam:${String(s.key || i).slice(0, 40)}`,
      topicName: String(s.title || `Section ${i + 1}`).slice(0, 120),
      correct: num(s.correct),
      total: num(s.total),
      percentage: num(s.max) > 0 ? Math.round((num(s.score) / num(s.max)) * 100) : 0,
    })),
    difficultyPerformance: { beginner: { correct: 0, total: 0, percentage: 0 }, intermediate: { correct: 0, total: 0, percentage: 0 }, advanced: { correct: 0, total: 0, percentage: 0 }, expert: { correct: 0, total: 0, percentage: 0 } },
    isEligibleForCertificate: false,
    tabSwitchCount: num(r.violations?.warnings),
    fullScreenExited: false,
    created_at: now,
    updated_at: now,
    examPortal: {
      providerAttemptId: r.providerAttemptId,
      score: r.score,
      maxScore: r.maxScore,
      // Kept for the admin: never acted on automatically (a person decides, plan §7.4).
      flagged: !!r.violations?.flagged,
      submitReason: r.violations?.submit_reason ?? null,
    },
  };
  db.attempts.push(attempt);
  const out = settleOutcome(db, attempt, assessment);
  return { created: true, attempt, certificate: out.certificate, weakTopics: out.weakTopics, skillName: skill?.name || 'Skill' };
}

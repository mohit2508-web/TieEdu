import crypto from 'crypto';
import type { Assessment, Attempt, Recommendation, Skill, SkillCertificate } from '../data/skillTestTypes';
import { grant, recordStudyDay, ruleOf } from './coins';

/**
 * What happens after a skill test (or company mock) is scored: the study day,
 * TiE Coins for company mocks, the certificate and the weak-topic
 * recommendation. Shared by the in-house runner (skill-test.routes submit) and
 * results that come back from TiEEdu Exam (E8b), so both give exactly the same
 * outcome for the same score.
 */

export function newSkillId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

export function scoreLevel(score: number): Attempt['skillLevel'] {
  if (score >= 90) return 'expert';
  if (score >= 75) return 'advanced';
  if (score >= 60) return 'intermediate';
  if (score >= 40) return 'developing';
  return 'beginner';
}

export function skillLevelLabel(level: string): string {
  const map: Record<string, string> = {
    beginner: 'Beginner', developing: 'Developing', intermediate: 'Intermediate',
    advanced: 'Advanced', expert: 'Expert',
  };
  return map[level] || level;
}

export function generateCertificateId(skillSlug: string): string {
  const year = new Date().getFullYear();
  const code = skillSlug.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
  return `TIE-${code}-${year}-${rand}`;
}

/**
 * Applies the outcome of a submitted, scored attempt to the store (mutates `db`;
 * the caller saves). `attempt.score` (0–100) and `attempt.topicPerformance`
 * must already be set.
 */
export function settleOutcome(db: any, attempt: Attempt, assessment: Assessment | undefined): { certificate: SkillCertificate | null; recommendation: Recommendation | null; weakTopics: { topicName: string }[] } {
  const score = attempt.score;
  // A submitted test is a study day (lib/streak) and, for a company mock, earns TiE Coins.
  recordStudyDay(db, attempt.userId);
  {
    const sk = (db.skills || []).find((s: Skill) => s.id === attempt.skillId) as (Skill & { company_slug?: string }) | undefined;
    if (sk?.company_slug) {
      grant(db, attempt.userId, 'mock_submit', `mock:${attempt.userId}:${sk.id}`, ruleOf(db, 'mock_submit').coins, `Submitted ${sk.name}`, sk.id);
      if (score >= 70) grant(db, attempt.userId, 'mock_70', `mock70:${attempt.userId}:${sk.id}`, ruleOf(db, 'mock_70').coins, `70%+ in ${sk.name}`, sk.id);
    }
  }

  // Certificate eligibility
  const certThresholds = assessment?.certificateThresholds || { pass: 60, proficient: 75, advanced: 85, expert: 90 };
  let certEligible = false;
  let certLevel: SkillCertificate['level'] | null = null;
  if (score >= certThresholds.expert) { certEligible = true; certLevel = 'expert'; }
  else if (score >= certThresholds.advanced) { certEligible = true; certLevel = 'advanced'; }
  else if (score >= certThresholds.proficient) { certEligible = true; certLevel = 'proficient'; }
  else if (score >= certThresholds.pass) { certEligible = true; certLevel = 'pass'; }

  attempt.isEligibleForCertificate = certEligible;

  // Generate certificate
  let certificate: SkillCertificate | null = null;
  if (certEligible && certLevel) {
    const skill = (db.skills || []).find((s: Skill) => s.id === attempt.skillId);
    const user = (db.users || []).find((u: any) => u.id === attempt.userId);
    const certId = generateCertificateId(skill?.slug || 'CERT');
    const certNum = (db.skillCertificates || []).length + 100001;

    certificate = {
      id: newSkillId('cert'),
      userId: attempt.userId,
      attemptId: attempt.id,
      assessmentId: attempt.assessmentId,
      skillId: attempt.skillId,
      certificateId: certId,
      certificateNumber: certNum,
      studentName: user?.name || 'Student',
      studentEmail: user?.email || '',
      skillName: skill?.name || 'Skill',
      skillSlug: skill?.slug || 'skill',
      score,
      level: certLevel,
      skillLevelText: skillLevelLabel(attempt.skillLevel),
      issueDate: new Date().toISOString(),
      status: 'valid',
      verificationUrl: `${process.env.SITE_URL || 'https://tieedu.in'}/skill-test/certificates/${certId}`,
      templateVersion: 'v1.0',
      issuedFrom: 'tieedu',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    db.skillCertificates = db.skillCertificates || [];
    db.skillCertificates.push(certificate);
    attempt.certificateId = certificate.id;
  }

  // Generate recommendations (weak topics < 70%)
  const weakTopics = attempt.topicPerformance.filter((t) => t.percentage < 70);
  const recommendation: Recommendation | null = weakTopics.length > 0 ? {
    id: newSkillId('rec'),
    userId: attempt.userId,
    attemptId: attempt.id,
    skillId: attempt.skillId,
    weakTopics: weakTopics.map((t) => ({
      topicId: t.topicId,
      topicName: t.topicName,
      percentage: t.percentage,
      priority: t.percentage < 50 ? 'high' : 'medium',
    })),
    recommendedCourses: weakTopics.map((t) => ({
      courseTitle: `${t.topicName} Improvement`,
      reason: `Your performance in ${t.topicName} was ${t.percentage}% — below recommended level.`,
      matchScore: 100 - t.percentage,
    })),
    nextSteps: [
      `Review ${weakTopics.map((t) => t.topicName).join(', ')} concepts`,
      'Attempt a practice assessment',
      'Retake this skill test after improvement',
    ],
    isViewed: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  } : null;
  if (recommendation) {
    db.recommendations = db.recommendations || [];
    db.recommendations.push(recommendation);
  }
  return { certificate, recommendation, weakTopics };
}

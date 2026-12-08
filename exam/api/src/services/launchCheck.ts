import type { Db } from '../db/db';
import type { ExamConfig } from '../config';
import { MIGRATIONS } from '../db/schema';
import { verifyAuditChain } from '../audit/ledger';

/**
 * TiEEdu Exam E9e: launch readiness (`npm run launch:check` on the server).
 * Go / no-go for the pilot and for general launch, from the server's own
 * settings and database, so nothing depends on someone remembering.
 *
 *   fail = do not run real exams until fixed
 *   warn = needed for some exams (proctored, coding, tieedu.in tests) or for the pilot
 */
export interface LaunchFacts {
  production: boolean;
  webUrl: string;
  cookieSecure: boolean;
  superAdminIps: number;
  trustProxy: number;
  mediaS3: boolean;
  bridge: boolean;
  healthToken: boolean;
  pistonUrl: boolean;
  alertWebhook: boolean;
  migration: { applied: number; latest: number };
  superAdminsWith2fa: number;
  activeStaffWithout2fa: number;
  auditChainOk: boolean;
  tieeduOrg: boolean;
  verifiedCompanies: number;
  verifiedColleges: number;
  approvedQuestions: number;
  publishedAssessments: number;
  failedResults: number;
}

export interface Check { level: 'ok' | 'warn' | 'fail'; area: string; text: string; fix?: string }

export function evaluateLaunch(f: LaunchFacts): Check[] {
  const out: Check[] = [];
  const add = (cond: boolean, bad: 'warn' | 'fail', area: string, ok: string, fix: string) =>
    out.push(cond ? { level: 'ok', area, text: ok } : { level: bad, area, text: ok, fix });

  add(f.production, 'fail', 'server', 'Runs with NODE_ENV=production', 'Start the API with NODE_ENV=production (strict settings, secure cookies).');
  add(f.webUrl.startsWith('https://'), 'fail', 'server', `Site address is https (${f.webUrl})`, 'Set EXAM_WEB_URL=https://exam.tieedu.in');
  add(f.cookieSecure, 'fail', 'server', 'Session cookies are secure-only', 'Production sets this; check NODE_ENV or EXAM_COOKIE_SECURE=1.');
  add(f.trustProxy >= 1, 'fail', 'server', 'Behind Nginx: client IPs are read correctly', 'Set EXAM_TRUST_PROXY=1 (one Nginx hop).');
  add(f.superAdminIps > 0, 'fail', 'access', 'Super admins limited to the office network', 'Set EXAM_SUPER_ADMIN_IPS.');
  add(f.migration.applied === f.migration.latest, 'fail', 'database', `Database at migration ${f.migration.applied} of ${f.migration.latest}`, 'Restart the API so it applies the pending migrations (after deploy:guard and a backup).');
  add(f.auditChainOk, 'fail', 'database', 'Audit log chain verifies', 'Stop and tell both super admins: the audit log was changed outside the app.');
  add(f.superAdminsWith2fa >= 2, 'fail', 'access', `${f.superAdminsWith2fa} super admin(s) with an authenticator app (need 2)`, 'Two different people, so the two-person rules can work and nobody is locked out.');
  add(f.activeStaffWithout2fa === 0, 'warn', 'access', `${f.activeStaffWithout2fa} active staff without an authenticator app`, 'They finish set-up at first sign-in; remove accounts nobody uses.');
  add(f.tieeduOrg, 'fail', 'database', "TiEEdu's own organisation exists", 'It is created by migration 2; restore it before running exams.');
  add(f.healthToken, 'fail', 'operations', 'Detailed health check configured (EXAM_HEALTH_TOKEN)', 'Set EXAM_HEALTH_TOKEN (24+ characters) for the monitor and deploy checks (exam/OPERATIONS.md).');
  add(f.alertWebhook, 'warn', 'operations', 'Alerts have somewhere to go (EXAM_ALERT_WEBHOOK)', 'Set EXAM_ALERT_WEBHOOK for the monitor and backup scripts, or nobody hears about a problem.');
  add(f.failedResults === 0, 'warn', 'operations', `${f.failedResults} result(s) failed to reach tieedu.in`, 'Ops → tieedu.in link → retry.');
  add(f.mediaS3, 'warn', 'features', 'Object storage for proctoring pictures (needed for L2 and file answers)', 'Set EXAM_MEDIA_S3_* (private bucket, CORS for exam.tieedu.in). Without it, do not schedule L2 exams.');
  add(f.pistonUrl, 'warn', 'features', 'Code runner configured (needed for coding questions)', 'Set EXAM_PISTON_URL (and EXAM_PISTON_KEY). Without it, coding answers are not graded.');
  add(f.bridge, 'warn', 'features', 'Linked with tieedu.in (skill tests, readiness, drives, Fellowship)', 'Set EXAM_TIEEDU_* on both sides (exam/README.md).');
  add(f.approvedQuestions >= 20 && f.publishedAssessments >= 1, 'warn', 'pilot', `${f.approvedQuestions} approved question(s), ${f.publishedAssessments} published assessment(s)`, 'The pilot needs at least one published assessment with reviewed questions.');
  add(f.verifiedCompanies >= 1 && f.verifiedColleges >= 1, 'warn', 'pilot', `${f.verifiedCompanies} verified company(ies), ${f.verifiedColleges} verified college(s)`, 'The pilot is one friendly company and one college (plan §13 E9).');
  return out;
}

export async function gatherLaunchFacts(db: Db, c: Pick<ExamConfig, 'webUrl' | 'cookieSecure' | 'superAdminIps' | 'trustProxy' | 'mediaS3' | 'bridge' | 'healthToken'>, env: NodeJS.ProcessEnv): Promise<LaunchFacts> {
  const n = async (sql: string) => Number((await db.query<{ n: string }>(sql)).rows[0].n);
  const applied = Number((await db.query<{ v: number | null }>('SELECT MAX(version) AS v FROM ex_schema_migration')).rows[0].v ?? 0);
  return {
    production: env.NODE_ENV === 'production',
    webUrl: c.webUrl,
    cookieSecure: c.cookieSecure,
    superAdminIps: c.superAdminIps.length,
    trustProxy: c.trustProxy,
    mediaS3: !!c.mediaS3,
    bridge: !!c.bridge,
    healthToken: !!c.healthToken,
    pistonUrl: !!(env.EXAM_PISTON_URL || '').trim(),
    alertWebhook: !!(env.EXAM_ALERT_WEBHOOK || '').trim(),
    migration: { applied, latest: Math.max(...MIGRATIONS.map((m) => m.version)) },
    superAdminsWith2fa: await n(`SELECT COUNT(DISTINCT s.staff_id)::INT AS n FROM ex_staff s JOIN ex_staff_role r ON r.staff_id = s.staff_id WHERE r.role = 'super_admin' AND r.status = 'active' AND s.status = 'active' AND s.totp_enabled = TRUE`),
    activeStaffWithout2fa: await n(`SELECT COUNT(*)::INT AS n FROM ex_staff WHERE status = 'active' AND totp_enabled = FALSE`),
    auditChainOk: (await verifyAuditChain(db)).ok,
    tieeduOrg: (await n(`SELECT COUNT(*)::INT AS n FROM ex_org WHERE org_id = 'org-tieedu'`)) === 1,
    verifiedCompanies: await n(`SELECT COUNT(*)::INT AS n FROM ex_org WHERE status = 'verified' AND type = 'company'`),
    verifiedColleges: await n(`SELECT COUNT(*)::INT AS n FROM ex_org WHERE status = 'verified' AND type = 'college'`),
    approvedQuestions: await n(`SELECT COUNT(*)::INT AS n FROM ex_item WHERE approved_version IS NOT NULL AND status <> 'retired'`),
    publishedAssessments: await n(`SELECT COUNT(*)::INT AS n FROM ex_assessment WHERE latest_version IS NOT NULL`),
    failedResults: await n(`SELECT COUNT(*)::INT AS n FROM ex_bridge_outbox WHERE status = 'failed'`),
  };
}

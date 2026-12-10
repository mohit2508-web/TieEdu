import { q } from './db';
import { PP_DRIVE } from './service';

/**
 * What tieedu.in's /api/bridge/introspect answers for a prep-portal launch.
 * Launch rows carry user_id = "pp:<account id>" so a prep account can never be
 * confused with a tieedu.in user on TiEEdu Exam (separate accounts, §17.1).
 */
export async function ppClaims(launch: { user_id: string; test_id: string; provider_exam_id: string; return_url: string }) {
  if (!String(launch.user_id).startsWith('pp:')) return null;
  const accountId = launch.user_id.slice(3);
  const r = await q(
    `SELECT t.id, t.title, t.closes_at, p.name AS programme, p.company, a.name, a.email, a.roll_no
       FROM pp_test t JOIN pp_programme p ON p.id=t.programme_id, pp_account a
      WHERE t.id=$1 AND a.id=$2`,
    [launch.test_id, accountId]
  );
  const x = r.rows[0];
  if (!x) return null;
  return {
    ok: true,
    sub: launch.user_id,
    drive_id: PP_DRIVE,
    test_id: x.id,
    provider_exam_id: launch.provider_exam_id,
    roll_no: x.roll_no || null,
    license_id: null,
    name: x.name || null,
    email: x.email || null,
    drive: { drive_id: PP_DRIVE, title: `${x.programme}: ${x.title}`, company_name: 'TiEEdu', ends_at: x.closes_at || null },
    attempt: { number: 1, max_attempts: 1 },
    window: { closes_at: x.closes_at || null, hard_close: !!x.closes_at },
    resume: false,
    return_url: launch.return_url || '',
    server_time: new Date().toISOString(),
  };
}

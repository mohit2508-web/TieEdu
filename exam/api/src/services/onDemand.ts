import crypto from 'node:crypto';
import type { Queryable } from '../db/db';
import { newId } from '../lib/crypto';
import { appendAudit } from '../audit/ledger';
import { HttpError } from './context';

/**
 * TiEEdu Exam E8b: on-demand sittings for tieedu.in skill tests and company
 * mocks (plan §12). The exam team makes ONE on-demand sitting per test; it is a
 * template, never sat directly. Each launch from tieedu.in gets a personal
 * sitting made from it:
 * - same assessment version, level and warning limit; a fresh paper seed, so a
 *   randomised blueprint gives a retake fresh questions;
 * - a window that opens now and stays open long enough to finish
 *   (duration + PERSONAL_GRACE_MIN), never past the template's own close;
 * - an unfinished personal sitting is reused, so pressing Start twice (or
 *   coming back after a dropped connection) resumes instead of starting over.
 * One attempt per sitting still holds everywhere else in the system; the
 * number of retakes is tieedu.in's rule (it decides whether to issue a launch).
 */
export const PERSONAL_GRACE_MIN = 120;
/** Levels that work on demand: SEB (L3) needs a config file made for one sitting in advance; L4 needs a centre and seats. */
export const ON_DEMAND_LEVELS = ['L0', 'L1', 'L2'] as const;

interface Template {
  sitting_id: string; org_id: string; assessment_id: string; version: number; title: string; level: string; strike_limit: number;
  duration_minutes: number; snapshot_seconds: number; require_side_cam: boolean; opens_at: Date; closes_at: Date; status: string;
}

/** The personal sitting for this candidate: an unfinished one, or a new one. */
export async function personalSitting(q: Queryable, templateId: string, candidateId: string, now: Date, ip: string | null): Promise<string> {
  const t = (await q.query<Template>('SELECT * FROM ex_sitting WHERE sitting_id = $1 AND on_demand = TRUE', [templateId])).rows[0];
  if (!t || t.status !== 'scheduled') throw new HttpError(409, 'This test is not available on TiEEdu Exam right now.', 'unknown_exam');
  if (new Date(t.opens_at) > now) throw new HttpError(409, 'This test is not open yet.', 'not_open');
  const minutesLeft = (new Date(t.closes_at).getTime() - now.getTime()) / 60_000;
  if (minutesLeft < t.duration_minutes) throw new HttpError(409, 'This test is closed on TiEEdu Exam.', 'closed');

  const open = (
    await q.query<{ sitting_id: string }>(
      `SELECT s.sitting_id FROM ex_sitting s
       JOIN ex_sitting_candidate sc ON sc.sitting_id = s.sitting_id AND sc.candidate_id = $2
       LEFT JOIN ex_attempt a ON a.sitting_id = s.sitting_id AND a.candidate_id = $2
       WHERE s.template_id = $1 AND s.status = 'scheduled' AND s.closes_at > $3
         AND (a.attempt_id IS NULL OR (a.status <> 'submitted' AND (a.ends_at IS NULL OR a.ends_at > $3)))
       ORDER BY s.created_at DESC LIMIT 1`,
      [templateId, candidateId, now]
    )
  ).rows[0];
  if (open) return open.sitting_id;

  const id = newId();
  const closes = new Date(Math.min(now.getTime() + (t.duration_minutes + PERSONAL_GRACE_MIN) * 60_000, new Date(t.closes_at).getTime()));
  await q.query(
    `INSERT INTO ex_sitting (sitting_id, org_id, assessment_id, version, title, mode, opens_at, closes_at, lobby_minutes, duration_minutes, level, strike_limit, join_code, seed, created_by, created_at, updated_at, snapshot_seconds, require_side_cam, template_id)
     VALUES ($1,$2,$3,$4,$5,'window',$6,$7,5,$8,$9,$10,NULL,$11,'tieedu_bridge',$6,$6,$12,$13,$14)`,
    [id, t.org_id, t.assessment_id, t.version, t.title, now, closes, t.duration_minutes, t.level, t.strike_limit, crypto.randomBytes(4).readUInt32BE(0), t.snapshot_seconds, t.require_side_cam, templateId]
  );
  await q.query(`INSERT INTO ex_sitting_candidate (sitting_id, candidate_id, added_by, created_at) VALUES ($1,$2,'tieedu_bridge',$3)`, [id, candidateId, now]);
  await appendAudit(q, { actor_type: 'system', actor_id: 'tieedu_bridge', action: 'sitting.personal_created', target_type: 'sitting', target_id: id, detail: { template_id: templateId, candidate_id: candidateId, closes_at: closes.toISOString() }, ip }, now);
  return id;
}

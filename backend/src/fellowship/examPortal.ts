import { getPool } from '../db/client';
import { User } from '../data/db';
import { HqAuthority, writeHqAudit } from './access';
import { HqError } from './store';
import { inCollegeScope } from './rules';
import { generateLaunchToken, getProviderByCode, LAUNCH_TOKEN_TTL_SECONDS, withQuery } from '../lib/bridge/core';
import { TRACK_RULE_VERSION } from './scoring';

/**
 * Fellowship E8d-2 (TIEEDU_EXAM_PORTAL_PLAN.md "E8d design", option A): the
 * entry test runs on TiEEdu Exam; HQ keeps the track rule, the two-person
 * release and the score cards.
 *
 * - Switch per programme (`fellow_programme.exam_portal`), off by default.
 *   Each test slot names its TiEEdu Exam sitting (L4 + Safe Exam Browser in the
 *   college lab): seats, door check-in, late entry and the control room are
 *   TiEEdu Exam's.
 * - "Start" issues a single-use bridge launch (drive_id = FELLOWSHIP_DRIVE,
 *   test_id = the slot id); the existing provenance rule applies.
 * - Results: the Exam paper's section keys are the Fellowship section codes
 *   (A, B1, B2, C) and its topic keys in B1/B2 are the domains (networking,
 *   web, python_ai, coding …). Each question is worth 1 mark with no negative
 *   marking (as in HQ scoring), so section % = score / max. TRACK uses the
 *   programme's weights (GLA: 30/20/30/20).
 * - Re-sit: a warning-limit submit, or an integrity verdict of "invalid"; an
 *   appeal that clears it removes the re-sit. Release waits for every verdict.
 */
export const FELLOWSHIP_DRIVE = '__fellowship__';
export const SECTION_CODES = ['A', 'B1', 'B2', 'C'] as const;
export const GLA_WEIGHTS: Record<string, number> = { A: 30, B1: 20, B2: 30, C: 20 };
const DEFAULT_PROVIDER = 'tieedu_exam';

export interface ProgrammePortal { enabled: boolean; weights: Record<string, number>; providerCode: string }

export function programmePortal(p: { exam_portal?: unknown } | null | undefined): ProgrammePortal | null {
  const raw = typeof p?.exam_portal === 'string' ? JSON.parse(p.exam_portal) : p?.exam_portal;
  if (!raw || (raw as any).enabled !== true) return null;
  const r = raw as any;
  return { enabled: true, weights: r.weights && typeof r.weights === 'object' ? r.weights : GLA_WEIGHTS, providerCode: typeof r.providerCode === 'string' && r.providerCode ? r.providerCode : DEFAULT_PROVIDER };
}

export function cleanWeights(raw: unknown): Record<string, number> | string {
  const w = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : GLA_WEIGHTS;
  const out: Record<string, number> = {};
  for (const k of SECTION_CODES) {
    const n = Number(w[k]);
    if (!Number.isFinite(n) || n < 0 || n > 100) return `The weight for section ${k} must be 0 to 100.`;
    out[k] = n;
  }
  const sum = Object.values(out).reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 100) > 1e-9) return `Section weights must add up to 100 (now ${sum}).`;
  return out;
}

// ---------------------------------------------------------------------------
// Pure: an Exam result → the Fellowship score (same shape as scoring.scoreAttempt)
// ---------------------------------------------------------------------------

interface ExamSection { key?: string; score?: number; max?: number }
interface ExamTopic { section?: string; key?: string; score?: number; max?: number }
const round2 = (x: number) => Math.round(x * 100) / 100;
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export function fellowScoreFromExam(sections: ExamSection[], topics: ExamTopic[], weights: Record<string, number>) {
  const out: { sections: Record<string, { score: number; max: number; pct: number; weight: number }>; domains: Record<string, { score: number; max: number; pct: number }>; track_score: number; unknown_sections: string[] } = {
    sections: {}, domains: {}, track_score: 0, unknown_sections: [],
  };
  let track = 0;
  for (const s of sections) {
    const code = String(s.key || '');
    if (!(SECTION_CODES as readonly string[]).includes(code)) {
      out.unknown_sections.push(code || '?');
      continue;
    }
    const score = Math.max(0, num(s.score));
    const max = num(s.max);
    const pct = max > 0 ? round2((100 * score) / max) : 0;
    const weight = weights[code] ?? 0;
    out.sections[code] = { score: round2(score), max, pct, weight };
    track += (weight * pct) / 100;
  }
  for (const t of topics) {
    if (t.section !== 'B1' && t.section !== 'B2') continue;
    const key = String(t.key || '');
    const d = (out.domains[key] ||= { score: 0, max: 0, pct: 0 });
    d.score += Math.max(0, num(t.score));
    d.max += num(t.max);
  }
  for (const d of Object.values(out.domains)) {
    d.pct = round2(d.max ? (100 * d.score) / d.max : 0);
    d.score = round2(d.score);
  }
  out.track_score = round2(track);
  return out;
}

/** The TRACK score again from stored sections (the HQ release's second check for Exam attempts). */
export const trackFromSections = (sections: Record<string, { pct: number; weight: number }> | null) =>
  sections ? round2(Object.values(sections).reduce((a, s) => a + (Number(s.weight) * Number(s.pct)) / 100, 0)) : null;

// ---------------------------------------------------------------------------
// HQ: the switch and the slots
// ---------------------------------------------------------------------------

type Q = { query: (text: string, params?: any[]) => Promise<any> };

async function programmeFor(c: Q, actor: HqAuthority, id: string) {
  const r = await c.query(`SELECT * FROM fellow_programme WHERE programme_id=$1`, [id]);
  if (!r.rows?.length || !inCollegeScope(actor, r.rows[0].college_id)) throw new HqError(404, 'Programme not found');
  return r.rows[0];
}

export async function setProgrammeExamPortal(actor: HqAuthority, id: string, input: { enabled?: unknown; weights?: unknown }) {
  const c = getPool();
  const p = await programmeFor(c, actor, id);
  if (p.results_released_at) throw new HqError(409, 'Results are released; the test setup is fixed.');
  const started = await c.query(`SELECT 1 FROM fellow_attempt WHERE programme_id=$1 AND status <> 'voided' LIMIT 1`, [id]);
  if (started.rows?.length) throw new HqError(409, 'Students have started the test; where it runs cannot change now.');
  const enabled = input.enabled === true;
  const weights = cleanWeights(input.weights);
  if (typeof weights === 'string') throw new HqError(400, weights);
  const value = enabled ? { enabled: true, weights, providerCode: DEFAULT_PROVIDER } : null;
  await c.query(`UPDATE fellow_programme SET exam_portal=$2, updated_at=NOW() WHERE programme_id=$1`, [id, value ? JSON.stringify(value) : null]);
  await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'programme.exam_portal', object_type: 'programme', object_id: id, college_id: p.college_id, before: { exam_portal: p.exam_portal ?? null }, after: { exam_portal: value } });
  return { exam_portal: value };
}

export async function setSlotSitting(actor: HqAuthority, id: string, slotId: string, sittingId: string) {
  const c = getPool();
  const p = await programmeFor(c, actor, id);
  const sid = String(sittingId || '').trim();
  if (sid && !/^[A-Za-z0-9_-]{8,64}$/.test(sid)) throw new HqError(400, 'Paste the exam id from TiEEdu Exam (Exams → the slot’s exam).');
  const s = await c.query(`SELECT * FROM fellow_slot WHERE slot_id=$1 AND programme_id=$2`, [slotId, id]);
  if (!s.rows?.length) throw new HqError(404, 'Slot not found');
  const used = await c.query(`SELECT 1 FROM fellow_attempt WHERE slot_id=$1 AND status <> 'voided' LIMIT 1`, [slotId]);
  if (used.rows?.length) throw new HqError(409, 'Students in this slot have started; its exam cannot change now.');
  await c.query(`UPDATE fellow_slot SET exam_sitting_id=$2 WHERE slot_id=$1`, [slotId, sid || null]);
  await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'slot.exam_sitting', object_type: 'programme', object_id: id, college_id: p.college_id, after: { slot_id: slotId, exam_sitting_id: sid || null } });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Student: launch
// ---------------------------------------------------------------------------

export async function launchExam(user: User, slug: string, origin: string) {
  const c = getPool();
  const pr = await c.query(`SELECT * FROM fellow_programme WHERE slug=$1`, [String(slug || '').toLowerCase()]);
  const p = pr.rows?.[0];
  if (!p) throw new HqError(404, 'Programme not found');
  const portal = programmePortal(p);
  if (!portal) throw new HqError(409, 'This test runs here, not on TiEEdu Exam.');
  const e = await c.query(`SELECT * FROM fellow_enrolment WHERE programme_id=$1 AND user_id=$2 AND status='registered'`, [p.programme_id, user.id]);
  const enrol = e.rows?.[0];
  if (!enrol) throw new HqError(403, 'Register for the programme first.');
  const done = await c.query(`SELECT status FROM fellow_attempt WHERE programme_id=$1 AND enrol_id=$2 AND status IN ('submitted','auto_submitted')`, [p.programme_id, enrol.enrol_id]);
  if (done.rows?.length) throw new HqError(409, 'You have already taken the test.');
  const b = await c.query(
    `SELECT s.* FROM fellow_booking k JOIN fellow_slot s ON s.slot_id=k.slot_id WHERE k.enrol_id=$1 AND k.status='booked' AND s.status <> 'cancelled'`,
    [enrol.enrol_id]
  );
  const slot = b.rows?.[0];
  if (!slot) throw new HqError(409, 'You have no test slot booked.');
  if (!slot.exam_sitting_id) throw new HqError(409, 'Your slot is not set up on TiEEdu Exam yet. Tell the invigilator.');
  const provider = await getProviderByCode(portal.providerCode);
  if (!provider || provider.status !== 'active') throw new HqError(503, 'TiEEdu Exam is not reachable right now. Tell the invigilator.');
  const { token, token_hash, token_jti } = generateLaunchToken();
  const expiresAt = new Date(Date.now() + LAUNCH_TOKEN_TTL_SECONDS * 1000);
  await c.query(
    `INSERT INTO drive_launch (token_hash, token_jti, drive_id, test_id, user_id, provider_id, provider_exam_id, return_url, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [token_hash, token_jti, FELLOWSHIP_DRIVE, slot.slot_id, user.id, provider.provider_id, slot.exam_sitting_id, `${origin}/fellowship/c/${encodeURIComponent(p.slug)}`, expiresAt]
  );
  await writeHqAudit({ actor_id: user.id, actor_email: user.email, action: 'test.launch_exam', object_type: 'programme', object_id: p.programme_id, college_id: p.college_id, after: { slot_id: slot.slot_id } });
  return { launch_url: withQuery(provider.launch_url, 'lt', token) };
}

/** What tieedu.in's introspect answers for a Fellowship launch. */
export async function fellowshipClaims(launch: { user_id: string; test_id: string; provider_exam_id: string; return_url: string }) {
  const c = getPool();
  const r = await c.query(
    `SELECT s.slot_id, p.programme_id, p.cohort_label, e.roll_no, e.name, e.email FROM fellow_slot s
       JOIN fellow_programme p ON p.programme_id=s.programme_id
       JOIN fellow_enrolment e ON e.programme_id=p.programme_id AND e.user_id=$2 AND e.status='registered'
      WHERE s.slot_id=$1`,
    [launch.test_id, launch.user_id]
  );
  const x = r.rows?.[0];
  if (!x) return null;
  return {
    ok: true,
    sub: launch.user_id,
    drive_id: FELLOWSHIP_DRIVE,
    test_id: x.slot_id,
    provider_exam_id: launch.provider_exam_id,
    roll_no: x.roll_no || null,
    license_id: null,
    name: x.name || null,
    email: x.email || null,
    drive: { drive_id: FELLOWSHIP_DRIVE, title: `Fellowship entry test (${x.cohort_label})`, company_name: 'TiEEdu', ends_at: null },
    attempt: { number: 1, max_attempts: 1 },
    window: { closes_at: null, hard_close: true },
    resume: false,
    return_url: launch.return_url || '',
    server_time: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Results from TiEEdu Exam
// ---------------------------------------------------------------------------

async function tx<T>(fn: (c: Q) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}

type EventResult = { status: 'processed' | 'unmatched' | 'ignored' | 'failed'; error?: string };

/** Applies one TiEEdu Exam event to the Fellowship tables. Idempotent per Exam attempt. */
export async function applyFellowshipEvent(type: string, userId: string, slotId: string, examAttemptId: string | null, body: any): Promise<EventResult> {
  if (!examAttemptId) return { status: 'unmatched', error: 'event without provider_attempt_id' };
  return tx(async (c) => {
    const sr = await c.query(
      `SELECT s.slot_id, p.programme_id, p.college_id, p.exam_portal, p.results_released_at, e.enrol_id FROM fellow_slot s
         JOIN fellow_programme p ON p.programme_id=s.programme_id
         JOIN fellow_enrolment e ON e.programme_id=p.programme_id AND e.user_id=$2
        WHERE s.slot_id=$1`,
      [slotId, userId]
    );
    const s = sr.rows?.[0];
    if (!s) return { status: 'unmatched', error: 'no slot/enrolment for this event' } as EventResult;
    const portal = programmePortal(s);
    let a = (await c.query(`SELECT * FROM fellow_attempt WHERE exam_attempt_id=$1 FOR UPDATE`, [examAttemptId])).rows?.[0];
    if (!a) {
      if (type === 'attempt.reviewed' || type === 'attempt.review_changed') return { status: 'unmatched', error: 'review for an unknown attempt' } as EventResult;
      const other = await c.query(`SELECT 1 FROM fellow_attempt WHERE programme_id=$1 AND enrol_id=$2 AND status <> 'voided'`, [s.programme_id, s.enrol_id]);
      if (other.rows?.length) return { status: 'failed', error: 'the student already has a live attempt; void it first for a re-sit' } as EventResult;
      a = (
        await c.query(
          `INSERT INTO fellow_attempt (programme_id, enrol_id, user_id, slot_id, blueprint_id, seed, paper, source, exam_attempt_id, started_at, section_started_at)
           VALUES ($1,$2,$3,$4,'tieedu-exam',0,'[]','exam',$5,COALESCE($6::timestamptz, NOW()),COALESCE($6::timestamptz, NOW())) RETURNING *`,
          [s.programme_id, s.enrol_id, userId, slotId, examAttemptId, body.started_at || null]
        )
      ).rows[0];
    }
    if (a.status === 'voided') return { status: 'ignored' } as EventResult;

    if (type === 'attempt.started') return { status: 'processed' } as EventResult;

    if (type === 'attempt.completed') {
      if (s.results_released_at) return { status: 'failed', error: 'results already released' } as EventResult;
      const sc = fellowScoreFromExam(Array.isArray(body.sections) ? body.sections : [], Array.isArray(body.topics) ? body.topics : [], portal?.weights ?? GLA_WEIGHTS);
      const flagged = !!body.violations?.flagged;
      const timeUp = body.violations?.submit_reason === 'time_up';
      await c.query(
        `UPDATE fellow_attempt SET status=$2, submitted_at=COALESCE($3::timestamptz, NOW()), exam_flagged=$4, resit_required=$4 OR COALESCE(integrity,'') = 'invalid', strikes=$5 WHERE attempt_id=$1`,
        [a.attempt_id, timeUp ? 'auto_submitted' : 'submitted', body.submitted_at || null, flagged, Math.max(0, Number(body.violations?.warnings) || 0)]
      );
      await c.query(
        `INSERT INTO fellow_score (attempt_id, programme_id, enrol_id, sections, domains, track_score) VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (attempt_id) DO UPDATE SET sections=EXCLUDED.sections, domains=EXCLUDED.domains, track_score=EXCLUDED.track_score, scored_at=NOW()`,
        [a.attempt_id, s.programme_id, s.enrol_id, JSON.stringify(sc.sections), JSON.stringify(sc.domains), sc.track_score]
      );
      if (sc.unknown_sections.length) {
        await c.query(`INSERT INTO fellow_incident (programme_id, slot_id, attempt_id, kind, note, by_id, by_email) VALUES ($1,$2,$3,'other',$4,'tieedu-exam','tieedu-exam')`, [
          s.programme_id, slotId, a.attempt_id, `TiEEdu Exam sections not in A/B1/B2/C were ignored: ${sc.unknown_sections.join(', ')}. Fix the paper's section keys.`,
        ]);
      }
      await writeHqAudit({ actor_id: 'tieedu-exam', actor_email: 'tieedu-exam', action: 'test.result_from_exam', object_type: 'attempt', object_id: a.attempt_id, college_id: s.college_id, after: { track_score: sc.track_score, flagged, rule_version: TRACK_RULE_VERSION } }, c);
      return { status: 'processed' } as EventResult;
    }

    if (type === 'attempt.reviewed' || type === 'attempt.review_changed') {
      const verdict = body.verdict === 'invalid' ? 'invalid' : body.verdict === 'clear' ? 'clear' : null;
      if (!verdict) return { status: 'failed', error: 'review without a verdict' } as EventResult;
      if (s.results_released_at && type === 'attempt.review_changed') {
        await c.query(`INSERT INTO fellow_incident (programme_id, slot_id, attempt_id, kind, note, by_id, by_email) VALUES ($1,$2,$3,'other',$4,'tieedu-exam','tieedu-exam')`, [
          s.programme_id, slotId, a.attempt_id, `An appeal on TiEEdu Exam changed the integrity decision to "${verdict}" after release. The programme head decides a late re-placement.`,
        ]);
      }
      await c.query(`UPDATE fellow_attempt SET integrity=$2, resit_required = exam_flagged OR $2 = 'invalid' WHERE attempt_id=$1`, [a.attempt_id, verdict]);
      await writeHqAudit({ actor_id: 'tieedu-exam', actor_email: 'tieedu-exam', action: 'test.integrity_from_exam', object_type: 'attempt', object_id: a.attempt_id, college_id: s.college_id, after: { verdict, changed: type === 'attempt.review_changed' } }, c);
      return { status: 'processed' } as EventResult;
    }
    return { status: 'ignored' } as EventResult;
  });
}

import type { Db, Queryable } from '../db/db';
import { appendAudit } from '../audit/ledger';
import { newId, randomToken, sha256 } from '../lib/crypto';
import type { MediaStore } from '../media/storage';
import { PROCTOR_CONSENT_HASH, PROCTOR_CONSENT_TEXT, PROCTOR_CONSENT_VERSION } from '../content/proctorConsent';
import { TIEEDU_ORG } from './content';
import { hasOrgAccess } from './access';
import { HttpError, bad, conflict, forbidden, notFound, requirePerm, type StaffCtx } from './context';

/**
 * L2 proctoring capture (TIEEDU_EXAM_PORTAL_PLAN.md §7.1, §7.2, §7.6):
 * consent, signed upload slots for pictures, the readiness checks before
 * start, and the phone side camera. The AI runs in the candidate's browser;
 * only events and small pictures reach us.
 */

export const MEDIA_KINDS = ['id_card', 'selfie', 'room', 'snapshot', 'screen', 'side'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

/** Biggest picture accepted per kind, and the shortest gap between two (seconds). */
export const MEDIA_LIMITS: Record<MediaKind, { maxBytes: number; minGapSeconds: number; maxCount: number }> = {
  id_card: { maxBytes: 600_000, minGapSeconds: 0, maxCount: 3 },
  selfie: { maxBytes: 400_000, minGapSeconds: 0, maxCount: 3 },
  room: { maxBytes: 400_000, minGapSeconds: 0, maxCount: 12 },
  snapshot: { maxBytes: 200_000, minGapSeconds: 8, maxCount: 2000 },
  screen: { maxBytes: 700_000, minGapSeconds: 15, maxCount: 2000 },
  side: { maxBytes: 300_000, minGapSeconds: 10, maxCount: 2000 },
};
export const ROOM_SCAN_MIN = 4;
export const SIDE_CAM_STALE_MS = 60_000;
export const UPLOAD_TTL_SECONDS = 120;

interface AttemptLite { attempt_id: string; candidate_id: string; sitting_id: string; status: string; level: string; require_side_cam: boolean; snapshot_seconds: number; org_id: string }

async function loadAttempt(q: Queryable, attemptId: string): Promise<AttemptLite | null> {
  return (await q.query<AttemptLite>(
    `SELECT a.attempt_id, a.candidate_id, a.sitting_id, a.status, s.level, s.require_side_cam, s.snapshot_seconds, s.org_id FROM ex_attempt a JOIN ex_sitting s ON s.sitting_id = a.sitting_id WHERE a.attempt_id = $1`, [attemptId]
  )).rows[0] || null;
}

async function ownL2(q: Queryable, candidateId: string, attemptId: string) {
  const a = await loadAttempt(q, attemptId);
  if (!a || a.candidate_id !== candidateId) throw notFound('Attempt not found.');
  if (a.level !== 'L2') throw bad('This exam is not camera-proctored.');
  if (a.status === 'submitted') throw new HttpError(409, 'This exam has been submitted.', 'submitted');
  return a;
}

export const consentInfo = () => ({ version: PROCTOR_CONSENT_VERSION, text: PROCTOR_CONSENT_TEXT, hash: PROCTOR_CONSENT_HASH });

export async function acceptConsent(db: Db, candidateId: string, attemptId: string, raw: { version?: unknown; hash?: unknown }, now: Date, ip: string | null) {
  if (raw.version !== PROCTOR_CONSENT_VERSION || raw.hash !== PROCTOR_CONSENT_HASH) throw conflict('The proctoring notice changed. Reload the page and read the current one.');
  return db.tx(async (q) => {
    const a = await ownL2(q, candidateId, attemptId);
    await q.query('INSERT INTO ex_proctor_consent (attempt_id, version, text_hash, accepted_at, ip) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (attempt_id) DO NOTHING', [a.attempt_id, PROCTOR_CONSENT_VERSION, PROCTOR_CONSENT_HASH, now, ip]);
    await appendAudit(q, { actor_type: 'candidate', actor_id: candidateId, action: 'proctoring.consent', target_type: 'attempt', target_id: attemptId, detail: { version: PROCTOR_CONSENT_VERSION, hash: PROCTOR_CONSENT_HASH }, ip }, now);
    return { ok: true };
  });
}

async function issueSlot(q: Queryable, store: MediaStore | null, a: AttemptLite, kind: MediaKind, raw: { bytes?: unknown; contentType?: unknown }, now: Date) {
  if (!store) throw new HttpError(503, 'Picture storage is not set up on this server, so camera-proctored exams cannot run yet.', 'no_storage');
  const bytes = Math.round(Number(raw.bytes));
  const contentType = raw.contentType === 'image/webp' ? 'image/webp' : raw.contentType === 'image/jpeg' ? 'image/jpeg' : null;
  const lim = MEDIA_LIMITS[kind];
  if (!contentType) throw bad('Pictures must be JPEG or WebP.');
  if (!Number.isInteger(bytes) || bytes < 100 || bytes > lim.maxBytes) throw bad(`A ${kind} picture must be under ${Math.round(lim.maxBytes / 1000)} KB.`);
  const last = (await q.query<{ n: string; last: Date | null }>('SELECT COUNT(*)::INT AS n, MAX(created_at) AS last FROM ex_media WHERE attempt_id = $1 AND kind = $2', [a.attempt_id, kind])).rows[0];
  if (Number(last.n) >= lim.maxCount) throw new HttpError(429, 'Too many pictures of this kind.');
  if (last.last && now.getTime() - new Date(last.last).getTime() < lim.minGapSeconds * 1000) throw new HttpError(429, 'Too soon after the last picture.');
  const ext = contentType === 'image/webp' ? 'webp' : 'jpg';
  const key = `att/${a.attempt_id}/${kind}/${now.getTime()}-${randomToken(6).replace(/[^a-z0-9]/gi, 'x')}.${ext}`;
  const mediaId = newId();
  await q.query('INSERT INTO ex_media (media_id, attempt_id, kind, object_key, content_type, bytes, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)', [mediaId, a.attempt_id, kind, key, contentType, bytes, now]);
  return { mediaId, ...store.presignPut(key, contentType, bytes, UPLOAD_TTL_SECONDS, now) };
}

/** Candidate asks to upload one picture. Before start: ID card, selfie, room; during: snapshot, screen. */
export async function requestUpload(db: Db, store: MediaStore | null, candidateId: string, attemptId: string, raw: { kind?: unknown; bytes?: unknown; contentType?: unknown }, now: Date) {
  const kind = raw.kind as MediaKind;
  if (!MEDIA_KINDS.includes(kind) || kind === 'side') throw bad('Unknown picture kind.');
  return db.tx(async (q) => {
    const a = await ownL2(q, candidateId, attemptId);
    const before = ['id_card', 'selfie', 'room'].includes(kind);
    if (before && a.status !== 'lobby') throw conflict('ID, selfie and room pictures are taken before the exam starts.');
    if (!before && a.status !== 'in_progress') throw conflict('The exam has not started.');
    if (!(await q.query('SELECT 1 FROM ex_proctor_consent WHERE attempt_id = $1', [attemptId])).rows.length) throw conflict('Accept the proctoring notice first.');
    return issueSlot(q, store, a, kind, raw, now);
  });
}

export async function markUploaded(db: Db, candidateId: string | null, attemptId: string, mediaId: string, now: Date) {
  const r = await db.query(
    `UPDATE ex_media m SET status = 'uploaded', uploaded_at = $1 FROM ex_attempt a WHERE m.media_id = $2 AND m.attempt_id = $3 AND a.attempt_id = m.attempt_id AND ($4::TEXT IS NULL OR a.candidate_id = $4) AND m.status = 'issued' RETURNING m.media_id`,
    [now, mediaId, attemptId, candidateId]
  );
  if (!r.rows.length) throw notFound('Upload not found.');
  return { ok: true };
}

export interface Readiness { consent: boolean; idCard: boolean; selfie: boolean; roomScans: number; sideCam: { required: boolean; paired: boolean; live: boolean; lastSeenAt: Date | null } }

export async function readiness(q: Queryable, attemptId: string, requireSideCam: boolean, now: Date): Promise<Readiness> {
  const c = (await q.query<{ kind: string; n: string }>(`SELECT kind, COUNT(*)::INT AS n FROM ex_media WHERE attempt_id = $1 AND status = 'uploaded' GROUP BY kind`, [attemptId])).rows;
  const n = (k: string) => Number(c.find((x) => x.kind === k)?.n ?? 0);
  const sc = (await q.query<{ paired_at: Date | null; last_seen_at: Date | null }>('SELECT paired_at, last_seen_at FROM ex_side_cam WHERE attempt_id = $1', [attemptId])).rows[0];
  const lastSeen = sc?.last_seen_at ? new Date(sc.last_seen_at) : null;
  return {
    consent: (await q.query('SELECT 1 FROM ex_proctor_consent WHERE attempt_id = $1', [attemptId])).rows.length > 0,
    idCard: n('id_card') > 0,
    selfie: n('selfie') > 0,
    roomScans: n('room'),
    sideCam: { required: requireSideCam, paired: !!sc?.paired_at, live: !!lastSeen && now.getTime() - lastSeen.getTime() < SIDE_CAM_STALE_MS, lastSeenAt: lastSeen },
  };
}

/** What must be true before an L2 exam starts; empty = ready. */
export function readinessProblems(r: Readiness, client: Record<string, unknown>): string[] {
  const p: string[] = [];
  if (!r.consent) p.push('Accept the proctoring notice.');
  if (!r.idCard) p.push('Take a picture of your ID card.');
  if (!r.selfie) p.push('Take a selfie.');
  if (r.roomScans < ROOM_SCAN_MIN) p.push('Scan your room with the camera.');
  if (client.camera !== true) p.push('Turn on your camera.');
  if (client.screenShare !== 'monitor') p.push('Share your ENTIRE screen (not a window or a tab).');
  if (r.sideCam.required && !r.sideCam.live) p.push('Connect your phone as the side camera (scan the QR code) and keep it on.');
  return p;
}

// ---------------------------------------------------------------------------
// Phone side camera
// ---------------------------------------------------------------------------

export async function createSideCam(db: Db, candidateId: string, attemptId: string, webUrl: string, now: Date) {
  return db.tx(async (q) => {
    const a = await ownL2(q, candidateId, attemptId);
    const token = randomToken(24);
    await q.query(
      `INSERT INTO ex_side_cam (attempt_id, token_hash, created_at) VALUES ($1,$2,$3) ON CONFLICT (attempt_id) DO UPDATE SET token_hash = EXCLUDED.token_hash, created_at = EXCLUDED.created_at, paired_at = NULL, last_seen_at = NULL`,
      [a.attempt_id, sha256(token), now]
    );
    return { url: `${webUrl}/side-cam/${token}` };
  });
}

async function sideCamAttempt(q: Queryable, token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) throw notFound('This link is not valid.');
  const r = (await q.query<{ attempt_id: string }>('SELECT attempt_id FROM ex_side_cam WHERE token_hash = $1', [sha256(token)])).rows[0];
  if (!r) throw notFound('This link was replaced or is not valid. Scan the QR code on your computer again.');
  const a = await loadAttempt(q, r.attempt_id);
  if (!a || a.status === 'submitted') throw new HttpError(409, 'The exam is over. You can close this page.', 'submitted');
  return a;
}

/** The phone opens the link: pairs, and from then on every call is a heartbeat. */
export async function sideCamHello(db: Db, token: string, userAgent: string | null, now: Date) {
  const a = await sideCamAttempt(db, token);
  await db.query('UPDATE ex_side_cam SET paired_at = COALESCE(paired_at, $1), last_seen_at = $1, user_agent = COALESCE(user_agent, $2) WHERE attempt_id = $3', [now, (userAgent || '').slice(0, 300), a.attempt_id]);
  const t = (await db.query<{ title: string }>('SELECT title FROM ex_sitting WHERE sitting_id = $1', [a.sitting_id])).rows[0];
  return { exam: t?.title ?? '', status: a.status, intervalSeconds: 20 };
}

export async function sideCamUpload(db: Db, store: MediaStore | null, token: string, raw: { bytes?: unknown; contentType?: unknown }, now: Date) {
  return db.tx(async (q) => {
    const a = await sideCamAttempt(q, token);
    await q.query('UPDATE ex_side_cam SET last_seen_at = $1 WHERE attempt_id = $2', [now, a.attempt_id]);
    return issueSlot(q, store, a, 'side', raw, now);
  });
}

export async function sideCamDone(db: Db, token: string, mediaId: string, now: Date) {
  const a = await sideCamAttempt(db, token);
  return markUploaded(db, null, a.attempt_id, mediaId, now);
}

// ---------------------------------------------------------------------------
// The exam team: pictures of an attempt
// ---------------------------------------------------------------------------

export async function attemptMedia(db: Db, ctx: StaffCtx, store: MediaStore | null, attemptId: string, f: { kind?: unknown; limit?: unknown }) {
  requirePerm(ctx, 'ex.sitting.view');
  const a = await loadAttempt(db, attemptId);
  if (!a) throw notFound('Attempt not found.');
  if (a.org_id !== TIEEDU_ORG && !(await hasOrgAccess(db, ctx.staffId, a.org_id, 'org_manage', ctx.now))) throw forbidden('Ask for access to this organisation first.');
  const params: unknown[] = [attemptId];
  let where = `attempt_id = $1 AND status = 'uploaded' AND kind NOT IN ('answer_file','answer_audio')`;
  if (typeof f.kind === 'string' && (MEDIA_KINDS as readonly string[]).includes(f.kind)) {
    params.push(f.kind);
    where += ` AND kind = $2`;
  }
  const limit = Math.min(500, Math.max(1, Number(f.limit) || 200));
  const rows = (await db.query<{ media_id: string; kind: string; object_key: string; created_at: Date }>(`SELECT media_id, kind, object_key, created_at FROM ex_media WHERE ${where} ORDER BY created_at DESC LIMIT ${limit}`, params)).rows;
  await db.tx((q) => appendAudit(q, { actor_type: 'staff', actor_id: ctx.staffId, action: 'proctoring.media_viewed', target_type: 'attempt', target_id: attemptId, detail: { count: rows.length, kind: f.kind || 'all' }, ip: ctx.ip }, ctx.now));
  return { media: rows.map((m) => ({ mediaId: m.media_id, kind: m.kind, at: m.created_at, url: store ? store.presignGet(m.object_key, 600, ctx.now) : null })) };
}

import crypto from 'node:crypto';
import type { Db, Queryable } from '../db/db';
import { randomToken, sha256 } from '../lib/crypto';
import { buildSettings, cleanKey, configKey, plistXml, sebLaunchUrl, verifySeb, SEB_DOWNLOAD_URL, type SebProof } from '../seb/config';
import { hasOrgAccess } from './access';
import { TIEEDU_ORG } from './content';
import { HttpError, audit, bad, forbidden, notFound, requirePerm, type StaffCtx } from './context';

/**
 * TiEEdu Exam E5a: Safe Exam Browser for L3 sittings (plan §7.5).
 * The config is public (it holds no secrets: only our start URL and rules);
 * what protects the exam is the key check when the paper key is released,
 * and a per-attempt token that only that SEB session holds afterwards.
 */

interface SittingSeb { sitting_id: string; level: string; status: string; org_id: string; seb_extra_keys: string[] | string }

async function loadSitting(q: Queryable, sittingId: string): Promise<SittingSeb> {
  const s = (await q.query<SittingSeb>(`SELECT sitting_id, CASE WHEN level = 'L4' AND centre_seb THEN 'L3' ELSE level END AS level, status, org_id, seb_extra_keys FROM ex_sitting WHERE sitting_id = $1`, [sittingId])).rows[0];
  if (!s) throw notFound('Exam not found.');
  return s;
}
const extra = (s: SittingSeb): string[] => (typeof s.seb_extra_keys === 'string' ? JSON.parse(s.seb_extra_keys) : s.seb_extra_keys) || [];

export const configUrlFor = (webUrl: string, sittingId: string) => `${new URL(webUrl).origin}/v1/seb/${sittingId}/config.seb`;
export const allowedKeys = (webUrl: string, s: SittingSeb) => [configKey(buildSettings(webUrl, s.sitting_id)), ...extra(s)];

/** The .seb file a candidate opens (or SEB loads through the sebs:// link). */
export async function configFile(db: Db, webUrl: string, sittingId: string) {
  const s = await loadSitting(db, sittingId);
  if (s.level !== 'L3' || s.status !== 'scheduled') throw notFound('This exam does not use Safe Exam Browser.');
  return plistXml(buildSettings(webUrl, sittingId));
}

/** For the system check and the lobby: is this browser SEB with the right config? */
export async function check(db: Db, webUrl: string, sittingId: string, proof: SebProof) {
  const s = await loadSitting(db, sittingId);
  if (s.level !== 'L3') return { required: false, inSeb: false, ok: true };
  const v = verifySeb(proof, allowedKeys(webUrl, s), new URL(webUrl).origin);
  return { required: true, inSeb: v.inSeb, ok: v.ok, via: v.via, configUrl: configUrlFor(webUrl, sittingId), launchUrl: sebLaunchUrl(configUrlFor(webUrl, sittingId)), downloadUrl: SEB_DOWNLOAD_URL };
}

/** Called by start(): for L3, check SEB and hand out the session token. */
export async function sebStart(q: Queryable, webUrl: string, sitting: { sitting_id: string }, attemptId: string, proof: SebProof | undefined) {
  const s = await loadSitting(q, sitting.sitting_id);
  const v = proof ? verifySeb(proof, allowedKeys(webUrl, s), new URL(webUrl).origin) : { ok: false, inSeb: false };
  if (!v.ok) {
    throw new HttpError(409, v.inSeb
      ? 'Safe Exam Browser is open, but not with this exam’s settings. Close it and open the exam again with the "Open in Safe Exam Browser" button.'
      : 'This exam can only be taken in Safe Exam Browser. Install it, then use the "Open in Safe Exam Browser" button in the lobby.', 'seb_required');
  }
  const token = randomToken(24);
  await q.query('UPDATE ex_attempt SET seb_token_hash = $1 WHERE attempt_id = $2', [sha256(token), attemptId]);
  return token;
}

/** Every write of an L3 attempt must come from the SEB session that started it. */
export async function sebGuard(q: Queryable, attemptId: string, token: string | undefined) {
  const r = (await q.query<{ level: string; centre_seb: boolean; seb_token_hash: string | null }>('SELECT s.level, s.centre_seb, a.seb_token_hash FROM ex_attempt a JOIN ex_sitting s ON s.sitting_id = a.sitting_id WHERE a.attempt_id = $1', [attemptId])).rows[0];
  if (!r || !(r.level === 'L3' || (r.level === 'L4' && r.centre_seb))) return;
  const want = r.seb_token_hash;
  const got = token ? sha256(token) : '';
  if (!want || got.length !== want.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want))) {
    throw new HttpError(423, 'This exam continues only in the Safe Exam Browser window it was started in.', 'seb_session');
  }
}

// ---- exam team ----
export async function staffInfo(db: Db, ctx: StaffCtx, webUrl: string, sittingId: string) {
  requirePerm(ctx, 'ex.sitting.view');
  const s = await loadSitting(db, sittingId);
  if (s.org_id !== TIEEDU_ORG && !(await hasOrgAccess(db, ctx.staffId, s.org_id, 'org_manage', ctx.now))) throw forbidden('Ask for access to this organisation first.');
  if (s.level !== 'L3') throw bad('This exam does not use Safe Exam Browser (level L3).');
  return { configKey: configKey(buildSettings(webUrl, sittingId)), extraKeys: extra(s), configUrl: configUrlFor(webUrl, sittingId), launchUrl: sebLaunchUrl(configUrlFor(webUrl, sittingId)), downloadUrl: SEB_DOWNLOAD_URL };
}

export async function setExtraKeys(db: Db, ctx: StaffCtx, sittingId: string, raw: { keys?: unknown }) {
  requirePerm(ctx, 'ex.sitting.manage');
  const list = Array.isArray(raw.keys) ? raw.keys : typeof raw.keys === 'string' ? raw.keys.split(/[\s,]+/) : [];
  const keys = [...new Set(list.filter((k) => String(k).trim()).map(cleanKey))];
  if (keys.some((k) => k === null)) throw bad('Each key must be the 64-character code SEB shows (letters a–f and digits).');
  if (keys.length > 20) throw bad('At most 20 keys.');
  return db.tx(async (q) => {
    const s = await loadSitting(q, sittingId);
    if (s.org_id !== TIEEDU_ORG && !(await hasOrgAccess(q, ctx.staffId, s.org_id, 'org_manage', ctx.now))) throw forbidden('Ask for access to this organisation first.');
    await q.query('UPDATE ex_sitting SET seb_extra_keys = $1 WHERE sitting_id = $2', [JSON.stringify(keys), sittingId]);
    await audit(q, ctx, { action: 'sitting.seb_keys_set', target_type: 'sitting', target_id: sittingId, detail: { count: keys.length } });
    return { extraKeys: keys };
  });
}

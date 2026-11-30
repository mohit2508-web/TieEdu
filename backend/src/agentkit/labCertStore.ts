/**
 * Agent Lab band certificates (Maker first; plan §18, R4). Same trust model
 * as course and AIQ certificates (lib/certificate.ts): a stored row signed
 * with the site's Ed25519 key over the canonical payload, checked by the
 * public /verify/<serial> page. Rows live in pg_al_cert.
 *
 * For a child (an under-18 band) the public verify page shows only the
 * first name and an initial; the PDF the learner downloads has the full name.
 */

import crypto from 'crypto';
import { getPool, isDbReachable } from '../db/client';
import { SignedCertificateFields, signCertificate, verificationUrlFor, verifySignedFields } from '../lib/certificate';
import { buildAgentLabCertificatePdf } from './labCertPdf';
import { MAKER_CERT, MAKER_CHECK, XP_RULES, cleanCertName, isMinorBand, publicName, scoreMakerCheck } from './kit';
import { LabDeps, LabError, afterAward, canShare } from './labStore';

export const LAB_SERIAL_PREFIX = 'TLAB-';
export const isLabSerial = (s: string) => String(s || '').trim().toUpperCase().startsWith(LAB_SERIAL_PREFIX);
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newSerial = () => LAB_SERIAL_PREFIX + Array.from({ length: 8 }, () => ALPHA[crypto.randomInt(0, ALPHA.length)]).join('');

export interface LabCert {
  serial: string;
  user_id: string;
  band: 'maker';
  recipient_name: string;
  minor: boolean;
  missions: number;
  check_score: number;
  checked_at: string;
  issued_at: string;
  signature: string;
  signing_key_id: string;
  status: 'active' | 'revoked';
  revoked_reason: string;
  revoked_at: string | null;
}

export interface LabCertStore {
  bySerial(serial: string): Promise<LabCert | null>;
  forUser(uid: string, band: string): Promise<LabCert | null>;
  insert(c: LabCert): Promise<boolean>;
}
export class MemoryLabCertStore implements LabCertStore {
  rows = new Map<string, LabCert>();
  async bySerial(serial: string) {
    return this.rows.get(serial) || null;
  }
  async forUser(uid: string, band: string) {
    return [...this.rows.values()].find((c) => c.user_id === uid && c.band === band) || null;
  }
  async insert(c: LabCert) {
    if (await this.forUser(c.user_id, c.band)) return false;
    this.rows.set(c.serial, { ...c });
    return true;
  }
}
const iso = (v: any) => (v ? new Date(v).toISOString() : null);
export class PgLabCertStore implements LabCertStore {
  private q = (sql: string, args: unknown[] = []) => getPool().query(sql, args);
  private row = (r: any): LabCert => ({ ...r, checked_at: iso(r.checked_at)!, issued_at: iso(r.issued_at)!, revoked_at: iso(r.revoked_at) });
  async bySerial(serial: string) {
    const r = await this.q('SELECT * FROM pg_al_cert WHERE serial = $1', [serial]);
    return r.rows[0] ? this.row(r.rows[0]) : null;
  }
  async forUser(uid: string, band: string) {
    const r = await this.q('SELECT * FROM pg_al_cert WHERE user_id = $1 AND band = $2', [uid, band]);
    return r.rows[0] ? this.row(r.rows[0]) : null;
  }
  async insert(c: LabCert) {
    const r = await this.q(
      `INSERT INTO pg_al_cert (serial, user_id, band, recipient_name, minor, missions, check_score, checked_at, issued_at, signature, signing_key_id, status, revoked_reason, revoked_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT DO NOTHING`,
      [c.serial, c.user_id, c.band, c.recipient_name, c.minor, c.missions, c.check_score, c.checked_at, c.issued_at, c.signature, c.signing_key_id, c.status, c.revoked_reason, c.revoked_at]
    );
    return (r.rowCount || 0) > 0;
  }
}
export async function runLabCertMigrations(): Promise<boolean> {
  if (!(await isDbReachable())) return false;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pg_al_cert (
      serial TEXT PRIMARY KEY, user_id TEXT NOT NULL, band TEXT NOT NULL, recipient_name TEXT NOT NULL, minor BOOLEAN NOT NULL,
      missions INT NOT NULL, check_score INT NOT NULL, checked_at TIMESTAMPTZ NOT NULL, issued_at TIMESTAMPTZ NOT NULL,
      signature TEXT NOT NULL, signing_key_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', revoked_reason TEXT NOT NULL DEFAULT '', revoked_at TIMESTAMPTZ
    );
    CREATE UNIQUE INDEX IF NOT EXISTS pg_al_cert_user_band ON pg_al_cert (user_id, band);
  `);
  return true;
}
let store: LabCertStore = new MemoryLabCertStore();
export const labCertStore = () => store;
export const setLabCertStore = (s: LabCertStore) => (store = s);
export async function runLabCertBoot() {
  if (await runLabCertMigrations()) setLabCertStore(new PgLabCertStore());
}

// ---------------------------------------------------------------- signing
export function signedFieldsOfLab(c: Omit<LabCert, 'signature' | 'signing_key_id' | 'status' | 'revoked_reason' | 'revoked_at'>): SignedCertificateFields {
  return {
    serial: c.serial,
    user_id: c.user_id,
    recipient_email: '',
    recipient_name: c.recipient_name,
    course_id: MAKER_CERT.courseId,
    course_title: `TiEEdu Agent Lab - ${MAKER_CERT.title}`,
    issued_at: c.issued_at,
    lessons_completed: c.missions,
    lessons_required: MAKER_CERT.missions.length,
    xp_at_issue: c.check_score,
    tier: c.band,
    score_percent: Math.round((c.check_score / MAKER_CHECK.length) * 100),
    skills: [...MAKER_CERT.skills],
    project_title: null,
    project_url: null,
    exam_passed_at: c.checked_at,
  };
}
const labSignatureValid = (c: LabCert) => verifySignedFields(signedFieldsOfLab(c), c.signature, c.signing_key_id);

// ---------------------------------------------------------------- logic
export interface CertDeps {
  lab: LabDeps;
  certs: LabCertStore;
}

/** Where the learner stands: missions, Test Bench, Maker Check, and the certificate if issued. */
export async function makerCertStatus(d: CertDeps, uid: string) {
  const progress = await d.lab.store.progressList(uid);
  const stars = new Map(progress.map((p) => [p.mission_id, p.stars]));
  const done = MAKER_CERT.missions.filter((id) => (stars.get(id) || 0) >= 3);
  const bench = (await d.lab.store.xpRows(uid, 'bench:')).some((r) => MAKER_CERT.missions.includes(r.key.slice('bench:'.length)));
  const check = (await d.lab.store.xpRows(uid, 'cert-check:maker')).length > 0;
  const c = await d.certs.forUser(uid, 'maker');
  return {
    missions: { done: done.length, total: MAKER_CERT.missions.length, missing: MAKER_CERT.missions.filter((id) => !done.includes(id)) },
    bench,
    check,
    ready: done.length === MAKER_CERT.missions.length && bench && check,
    certificate: c ? { serial: c.serial, name: c.recipient_name, issued_at: c.issued_at, verify_url: verificationUrlFor(c.serial) } : null,
  };
}

/** The Maker Check: scored here; a pass is kept (and pays XP) once. */
export async function takeMakerCheck(d: CertDeps, uid: string, body: any) {
  const r = scoreMakerCheck(body?.answers);
  let xp = 0;
  if (r.passed && (await d.lab.store.addXp('cert-check:maker', uid, XP_RULES.makerCheck, 'cert-check'))) xp = XP_RULES.makerCheck;
  return { score: r.score, total: r.total, passed: r.passed, right: r.right, xp_gained: xp, ...(await afterAward(d.lab, uid)) };
}

/** Issues the signed certificate once, when everything is done. */
export async function issueMakerCert(d: CertDeps, uid: string, body: any, at = Date.now()) {
  const old = await d.certs.forUser(uid, 'maker');
  if (old) return { certificate: { serial: old.serial, name: old.recipient_name, issued_at: old.issued_at, verify_url: verificationUrlFor(old.serial) }, xp_gained: 0 };
  const p = await d.lab.store.getProfile(uid);
  if (!p?.display_name || !p.band) throw new LabError(400, 'Make your Lab Passport first.');
  if (!canShare(p)) throw new LabError(403, 'A grown-up says yes first. Open your Passport to send them a link.');
  const s = await makerCertStatus(d, uid);
  if (!s.ready) throw new LabError(409, 'Finish every step first: all missions with 3 stars, the Test Bench and the Maker Check.');
  const n = cleanCertName(body?.name);
  if (!n.name) throw new LabError(400, n.error || 'Write your name.');
  const base = {
    serial: newSerial(),
    user_id: uid,
    band: 'maker' as const,
    recipient_name: n.name,
    minor: isMinorBand(p.band),
    missions: s.missions.done,
    check_score: MAKER_CERT.checkPass,
    checked_at: new Date(at).toISOString(),
    issued_at: new Date(at).toISOString(),
  };
  const signed = signCertificate(signedFieldsOfLab(base));
  const c: LabCert = { ...base, signature: signed.signature, signing_key_id: signed.keyId, status: 'active', revoked_reason: '', revoked_at: null };
  if (!(await d.certs.insert(c))) return issueMakerCert(d, uid, body, at);
  let xp = 0;
  if (await d.lab.store.addXp('cert:maker', uid, XP_RULES.makerCert, 'cert')) xp = XP_RULES.makerCert;
  await afterAward(d.lab, uid);
  return { certificate: { serial: c.serial, name: c.recipient_name, issued_at: c.issued_at, verify_url: verificationUrlFor(c.serial) }, xp_gained: xp };
}

/** The public verify answer, in the same shape as course and AIQ certificates. */
export async function verifyLabSerial(certs: LabCertStore, serialInput: string): Promise<{ status: number; body: any }> {
  const serial = String(serialInput || '').trim().toUpperCase();
  const c = isLabSerial(serial) ? await certs.bySerial(serial) : null;
  if (!c) {
    return {
      status: 404,
      body: { status: 'not_found', found: false, check: { signature_valid: false, record_exists: false, status: 'unknown', revoked_reason: '', revoked_at: null, signing_key_id: '' }, message: 'No certificate exists on TiEEdu with this serial. It was never issued here, or it has a typo.' },
    };
  }
  let signatureValid = false;
  try {
    signatureValid = labSignatureValid(c);
  } catch {
    signatureValid = false;
  }
  const revoked = c.status === 'revoked';
  const valid = signatureValid && !revoked;
  return {
    status: 200,
    body: {
      status: valid ? 'genuine' : revoked ? 'revoked' : 'invalid',
      found: true,
      valid,
      kind: 'agentlab',
      check: { signature_valid: signatureValid, record_exists: true, status: revoked ? 'revoked' : 'active', revoked_reason: c.revoked_reason, revoked_at: c.revoked_at, signing_key_id: c.signing_key_id },
      certificate: {
        serial: c.serial,
        recipient_name: publicName(c.recipient_name, c.minor),
        course_title: `TiEEdu Agent Lab - ${MAKER_CERT.title}`,
        issued_at: c.issued_at,
        lessons_completed: c.missions,
        lessons_required: MAKER_CERT.missions.length,
        xp_at_issue: c.check_score,
        verification_url: verificationUrlFor(c.serial),
      },
      details: [
        { label: 'Award', value: `${MAKER_CERT.title} (class 9 to 12)` },
        { label: 'Built', value: `School Help Desk: ${c.missions} of ${MAKER_CERT.missions.length} missions with 3 stars` },
        { label: 'Tested', value: 'Wrote and passed its own Test Bench' },
        { label: 'Maker Check', value: `Passed (${MAKER_CERT.checkPass} or more of ${MAKER_CHECK.length})` },
        { label: 'Skills', value: MAKER_CERT.skills.join(', ') },
      ],
      explanation: !signatureValid
        ? 'The stored record does not match the signature made over it. This certificate was tampered with or fabricated.'
        : revoked
          ? `Issued by TiEEdu but no longer current: ${c.revoked_reason || 'revoked'}`
          : 'This certificate was issued by TiEEdu and the record matches its signature.',
    },
  };
}

// ---------------------------------------------------------------- PDF
/** The certificate as a PDF, from the stored row (design in labCertPdf.ts). */
export async function buildLabCertPdf(c: LabCert): Promise<Buffer> {
  const sigB64 = process.env.CERT_FOUNDER_SIGNATURE_PNG_B64 || '';
  return buildAgentLabCertificatePdf({
    serial: c.serial,
    name: c.recipient_name,
    issuedAt: c.issued_at,
    verifyUrl: verificationUrlFor(c.serial),
    bandLine: 'MAKER BAND',
    gradeLine: 'CLASS 9 TO 12',
    title: 'MAKER CERTIFICATE',
    body: 'built a knowledge agent for a school help desk that answers from documents and shows its sources, says “I could not find that” when it does not know, refuses orders hidden in documents, keeps private details private and calls a person when it should. They tested it with their own test cases and passed the Maker Check of the TiEEdu Agent Lab.',
    signaturePng: sigB64 ? Buffer.from(sigB64, 'base64') : null,
  });
}

export async function myMakerCertPdf(d: CertDeps, uid: string) {
  const c = await d.certs.forUser(uid, 'maker');
  if (!c) throw new LabError(404, 'No certificate yet.');
  return { pdf: await buildLabCertPdf(c), filename: `TiEEdu-Maker-Certificate-${c.serial}.pdf` };
}

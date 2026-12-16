// ============================================================================
// CERTIFICATES — real, signed, verifiable PDF documents.
//
// What makes one of these genuine, rather than a picture of a certificate:
//
//  1. It is only ever issued by POST /api/courses/:slug/certificate, and that
//     handler re-derives completion from the learner's stored progress. A
//     client cannot ask for a certificate it has not earned.
//  2. It is a persisted row, not a number generated on the fly. The serial is
//     unique and stored, so a given serial always resolves to the same record.
//  3. It carries an Ed25519 signature over its own canonical fields, made with
//     a PRIVATE key that never leaves this process. Verification needs only the
//     matching PUBLIC key, which is not secret and is published by
//     GET /api/courses/verify/key.
//
//     This is the whole reason for signing asymmetrically rather than with an
//     HMAC. Under HMAC the same shared secret both signs and verifies, so anyone
//     who could read it could forge a certificate AND forge the "genuine" answer
//     to a verifier. Asymmetric signing collapses that to a single capability:
//     reading the public key lets you check a certificate and nothing else.
//  4. Every certificate records the id of the key that signed it, and the
//     verifier holds a set of trusted public keys — the active one plus any
//     retired ones. That is what makes rotation survivable: swapping the private
//     key stops new forgeries without invalidating a single certificate a
//     learner has already printed.
//  5. The PDF is generated here, on the server, from the stored record. What
//     the learner downloads is exactly what the verifier reads back.
//  6. Revocation is a status change on the stored row, so a revoked certificate
//     stops verifying immediately — a PDF sitting in someone's inbox cannot help
//     them, because verification never trusts the PDF.
// ============================================================================

import crypto from 'crypto';
import QRCode from 'qrcode';
import { PDFDocument, rgb, degrees } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {
  LITERATA_600_TTF_B64,
  MUKTA_400_TTF_B64,
  MUKTA_600_TTF_B64,
  POPPINS_600_TTF_B64,
  POPPINS_700_TTF_B64,
  DANCING_700_TTF_B64,
} from './certificateFonts';
import { AUTHOR_SIGNATURE_PNG_B64 } from './certificateSignatures';
import dotenv from 'dotenv';
import { Certificate, CertTier, Course, User } from '../data/db';
import { orderedLessons } from './courses';

// This module reads its key material and the public site URL at import time, and
// it has to do that *after* the .env is loaded. `server.ts` cannot arrange it:
// ES imports are evaluated before the importing module's body runs, so the
// `dotenv.config()` on the next line of server.ts happens strictly later than
// this file's top-level `readKeyMaterial()`. It used to work only by luck -
// `middleware/auth.ts` also calls dotenv.config(), and the route files happen to
// import auth before they import this module, so the environment happened to be
// populated in time. Reorder one import, or require this module from a script
// that has not loaded .env, and the key silently reads as empty: signing then
// throws a bare "Failed to read private key" and every issue endpoint answers
// 503 "Certificates are temporarily unavailable" on an install whose .env is
// perfectly correct. The same applies to NEXT_PUBLIC_SITE_URL below.
//
// Loading here makes the order irrelevant, which is the same fix auth.ts needed
// for JWT_SECRET. dotenv never overrides a variable that is already set, so this
// cannot override a real environment - it only fills in what is absent.
dotenv.config();

// ---------------------------------------------------------------------------
// Keys
// ---------------------------------------------------------------------------

/**
 * Keys are Ed25519, loaded from base64 DER so a private key can live on one
 * line of an env file. A PEM would need real newlines, which every dotenv
 * parser and hosting dashboard mangles differently — a truncated key is a
 * server that will not start, and the fix is not obvious from the error.
 *
 * `CERT_SIGNING_PRIVATE_KEY_FILE` is checked first and preferred: a secret
 * manager that mounts a file (Docker/Kubernetes secrets, systemd
 * LoadCredential) can then hand over the key without it ever appearing in the
 * process environment, where it is visible to anything that can read /proc.
 */

/**
 * A bare DER buffer is ambiguous — the same bytes could be PKCS#8, SEC1 or
 * SPKI — so node will not guess and throws a bare "unsupported" DECODER error.
 * The type and format are always stated explicitly.
 */
function privateKeyFromDer(der: Buffer): crypto.KeyObject {
  return crypto.createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
}

function publicKeyFromDer(der: Buffer): crypto.KeyObject {
  return crypto.createPublicKey({ key: der, format: 'der', type: 'spki' });
}

function readKeyMaterial(): { privateKeyB64: string; publicKeyB64: string } {
  const file = (process.env.CERT_SIGNING_PRIVATE_KEY_FILE || '').trim();
  if (file) {
    try {
      // Imported lazily: a deployment that only ever verifies never needs fs.
      const fs = require('fs') as typeof import('fs');
      // PEM is self-describing, so the file form needs no type/format hint.
      const key = crypto.createPrivateKey(fs.readFileSync(file, 'utf8'));
      return {
        privateKeyB64: key.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
        publicKeyB64: crypto
          .createPublicKey(key)
          .export({ type: 'spki', format: 'der' })
          .toString('base64'),
      };
    } catch (e: any) {
      throw configError(
        `Certificate signing key could not be read from CERT_SIGNING_PRIVATE_KEY_FILE: ${e?.message || e}`
      );
    }
  }

  const privateKeyB64 = (process.env.CERT_SIGNING_PRIVATE_KEY || '').trim();
  if (!privateKeyB64) return { privateKeyB64: '', publicKeyB64: '' };

  // The public half is always derived from the private half, never configured
  // separately. An operator-supplied public key is a trap: if it does not match
  // the private key, signing still succeeds and every certificate issued is
  // silently unverifiable — the worst possible failure, because it looks fine
  // until someone holds the PDF. There is also nothing to gain, since the
  // public key is a pure function of the private one.
  let publicKeyB64 = '';
  try {
    publicKeyB64 = crypto
      .createPublicKey(privateKeyFromDer(Buffer.from(privateKeyB64, 'base64')))
      .export({ type: 'spki', format: 'der' })
      .toString('base64');
  } catch (e: any) {
    throw configError(
      `CERT_SIGNING_PRIVATE_KEY is not a valid Ed25519 PKCS#8 key (base64 DER): ${e?.message || e}`
    );
  }
  return { privateKeyB64, publicKeyB64 };
}

const KEYS = readKeyMaterial();

/** Active signing key. Empty when unconfigured, which `assertSigningConfigured` treats as fatal. */
export const CERT_SIGNING_PRIVATE_KEY = KEYS.privateKeyB64;
export const CERT_SIGNING_PUBLIC_KEY = KEYS.publicKeyB64;

/**
 * Key id = fingerprint of the public key, truncated to 64 bits.
 *
 * Derived rather than hand-written so it can never drift out of sync with the
 * key it names — the classic failure being a certificate pointing at key "v2"
 * while "v2" is actually some other key, which silently breaks verification.
 * 64 bits is far past any realistic collision count for a handful of keys.
 */
function fingerprintKey(publicKeyB64: string): string {
  return crypto.createHash('sha256').update(Buffer.from(publicKeyB64, 'base64')).digest('hex').slice(0, 16);
}

export const ACTIVE_KEY_ID = KEYS.publicKeyB64 ? fingerprintKey(KEYS.publicKeyB64) : '';

/**
 * Public keys this deployment will accept signatures from: the active key plus
 * any retired ones, so a rotation does not retroactively void old certificates.
 *
 * `CERT_RETIRED_PUBLIC_KEYS` is `keyid:base64spki` pairs, comma-separated.
 */
function trustedKeys(): Map<string, string> {
  const map = new Map<string, string>();
  if (KEYS.publicKeyB64 && ACTIVE_KEY_ID) map.set(ACTIVE_KEY_ID, KEYS.publicKeyB64);
  const raw = (process.env.CERT_RETIRED_PUBLIC_KEYS || '').trim();
  if (raw) {
    for (const pair of raw.split(',')) {
      const entry = pair.trim();
      if (!entry) continue;
      const idx = entry.indexOf(':');
      if (idx <= 0) continue;
      const id = entry.slice(0, idx).trim();
      const key = entry.slice(idx + 1).trim();
      if (!id || !key) continue;
      // The id is recomputed rather than trusted, so a typo in the env cannot
      // register a key under an id its fingerprint does not match.
      map.set(fingerprintKey(key), key);
    }
  }
  return map;
}

/**
 * Operational misconfiguration: a 503 carrying the fix.
 *
 * `expose: true` tells the API error handler this text is safe to hand to the
 * caller — it names a variable and a remedy, never a key. See server.ts.
 */
function configError(message: string): Error {
  return Object.assign(new Error(message), { status: 503, expose: true });
}

/**
 * Refuses to issue a certificate that nobody can ever verify.
 *
 * A certificate signed with a missing key is not a signed certificate, and in
 * production an unconfigured key is a hard failure rather than a silent
 * downgrade — otherwise the first person to find out is a graduate whose
 * certificate does not verify.
 */
export function assertSigningConfigured(): void {
  if (ACTIVE_KEY_ID && CERT_SIGNING_PRIVATE_KEY) return;
  // `test` keeps the old lenient behaviour: suites run without a key to assert
  // that a signature check fails closed, which needs no key rather than a throw.
  if (process.env.NODE_ENV === 'test') return;
  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line no-console
    console.warn(
      '[certificates] CERT_SIGNING_PRIVATE_KEY is unset - no keypair loaded. ' +
        'Certificates cannot be signed or verified until it is set.'
    );
  }
  // Thrown in every environment, not just production. Previously a missing key in
  // development only warned and then fell through to `crypto.sign`, which threw
  // a bare "Failed to read private key" with no mention of the variable to set -
  // so an operator staring at a 503 had nothing to act on. Signing without a key
  // is wrong everywhere; how loudly we refuse is a separate question.
  throw configError(
    'Certificate signing is not configured. Generate an Ed25519 keypair and set ' +
      'CERT_SIGNING_PRIVATE_KEY (base64 PKCS#8 DER) before issuing or verifying certificates. ' +
      'Keep the public half too - it is what verifiers check against.'
  );
}

/**
 * The public key half, for publication.
 *
 * Safe to expose unauthenticated: it is the point of asymmetric signing. A
 * verifier that trusts this value can check certificates without trusting — or
 * even reaching — this server.
 */
export function publicKeyBundle(): { key_id: string; public_key: string; algorithm: string } | null {
  if (!ACTIVE_KEY_ID || !CERT_SIGNING_PUBLIC_KEY) return null;
  return { key_id: ACTIVE_KEY_ID, public_key: CERT_SIGNING_PUBLIC_KEY, algorithm: 'ed25519' };
}


/**
 * Public base used to build the verification link printed on the PDF.
 *
 * This value is baked into every certificate a student keeps forever: it is the
 * QR code on the PDF and the URL their employer scans. An unset value therefore
 * does not fail loudly on its own — it produces a certificate that looks
 * perfect and is permanently unverifiable, because the QR points at
 * `http://localhost:3000/verify/<serial>`. `assertSiteUrlConfigured` turns that
 * silent, permanent failure into a startup-time error instead.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

/** True when the site URL is still a local dev address, i.e. unusable in public. */
export function siteUrlIsLocalhost(): boolean {
  try {
    const host = new URL(SITE_URL).hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '0.0.0.0';
  } catch {
    // An unparseable URL is worse than a localhost one — there is nothing to fix
    // it with on a printed certificate.
    return true;
  }
}

/**
 * Refuses to issue a certificate that nobody can ever verify.
 *
 * Called wherever `signCertificate` is, so the failure happens at issue time —
 * while there is still a human watching — rather than the first time a graduate
 * tries to use the certificate.
 */
export function assertSiteUrlConfigured(): void {
  if (!siteUrlIsLocalhost()) return;
  if (process.env.NODE_ENV === 'production') {
    // 503 + `expose` for the same reason as `assertSigningConfigured`.
    throw Object.assign(
      new Error(
        'Certificate verification URL is not configured. Set NEXT_PUBLIC_SITE_URL to the public ' +
          'origin (e.g. https://tieedu.in) before issuing certificates in production — otherwise ' +
          'every PDF printed will carry a QR code that cannot be scanned by anyone.'
      ),
      { status: 503, expose: true }
    );
  }
  if (process.env.NODE_ENV === 'test') return;
  // eslint-disable-next-line no-console
  console.warn(
    `[certificates] NEXT_PUBLIC_SITE_URL is unset — verification links will point at ${SITE_URL}. ` +
      'Set it to the public origin before issuing anything a real person will keep.'
  );
}

export function verificationUrlFor(serial: string): string {
  return `${SITE_URL}/verify/${encodeURIComponent(serial)}`;
}

/**
 * Bumped whenever the signed field set or the signing algorithm changes, so old
 * signatures are never mistaken for current ones.
 *
 * v3 is the move from HMAC-SHA256 to Ed25519. The payload is byte-identical in
 * shape, but the signature is a completely different construction, so a v2
 * record could never be validated by a v3 verifier even by accident. There were
 * no certificates in circulation at this bump, so nothing needed reissuing.
 *
 * v4 adds the tiered-certificate fields (tier, score, skills, project, exam
 * date) to the signed set. Verification stays backward compatible: it tries the
 * v4 payload first and the v3 payload after, so a certificate issued before the
 * bump keeps verifying against its own signature without a reissue queue.
 */
export const SIGNING_VERSION = 4;

/** The exact set of fields covered by the signature. Nothing else is protected. */
export interface SignedCertificateFieldsV3 {
  serial: string;
  user_id: string;
  recipient_email: string;
  recipient_name: string;
  course_id: string;
  /** Frozen at issue time — the live course title may be edited later. */
  course_title: string;
  issued_at: string;
  lessons_completed: number;
  lessons_required: number;
  xp_at_issue: number;
}

/**
 * The current (v4) field set. The tier fields are optional on the INPUT so a
 * caller that predates them still compiles and signs a valid v4 payload (the
 * normaliser fills the defaults); `signedFieldsOf` always returns them.
 */
export interface SignedCertificateFields extends SignedCertificateFieldsV3 {
  tier?: CertTier | string;
  /** Final-exam percentage, or null when the course has no exam yet. */
  score_percent?: number | null;
  /** Frozen skills/outcomes shown on the certificate. */
  skills?: string[];
  project_title?: string | null;
  project_url?: string | null;
  exam_passed_at?: string | null;
}

/**
 * Canonical form of the signed fields. Field order is fixed and separators are
 * unambiguous, so the same record always produces the same signature.
 *
 * Everything the verifier or the PDF shows the outside world must appear here.
 * `status` and `revoked_*` are deliberately excluded: revocation has to be
 * able to change without re-signing, and it is enforced by the stored row
 * rather than by the signature.
 */
function canonicalPayloadV3(c: SignedCertificateFieldsV3): string {
  return [
    'v3',
    c.serial,
    c.user_id,
    c.recipient_email,
    c.recipient_name,
    c.course_id,
    c.course_title,
    c.issued_at,
    String(c.lessons_completed),
    String(c.lessons_required),
    String(c.xp_at_issue),
  ].join('|');
}

/**
 * v4 payload. Skills are encoded as a count followed by each item, so a skill
 * that happens to contain the `|` separator cannot make two different field sets
 * produce the same string.
 */
function canonicalPayloadV4(c: SignedCertificateFields): string {
  const skills = (c.skills || [])
    .map((s) => String(s).replace(/[|\r\n]/g, ' ').trim())
    .filter(Boolean);
  return [
    'v4',
    ...canonicalPayloadV3(c).split('|').slice(1),
    c.tier || 'foundation',
    c.score_percent === null || c.score_percent === undefined ? '' : String(Math.round(c.score_percent)),
    String(skills.length),
    ...skills,
    c.project_title || '',
    c.project_url || '',
    c.exam_passed_at || '',
  ].join('|');
}

/**
 * Signs the canonical payload with the active PRIVATE key.
 *
 * Returns the signature and the id of the key that produced it; the id is
 * stored alongside the certificate so a later rotation knows which public key
 * has to check it.
 */
export function signCertificate(fields: SignedCertificateFields): { signature: string; keyId: string } {
  assertSigningConfigured();
  assertSiteUrlConfigured();
  const signature = crypto.sign(
    null,
    Buffer.from(canonicalPayloadV4(fields), 'utf8'),
    privateKeyFromDer(Buffer.from(CERT_SIGNING_PRIVATE_KEY, 'base64'))
  );
  return { signature: signature.toString('base64'), keyId: ACTIVE_KEY_ID };
}

/**
 * Checks a signature against whichever trusted public key signed it.
 *
 * Ed25519 verification is constant-time inside node, so there is no
 * `timingSafeEqual` here — that is the right tool for comparing two secrets you
 * already hold, not for an asymmetric check whose comparison work node does.
 */
function verifySignature(fields: SignedCertificateFields, signatureB64: string, keyId: string): boolean {
  const keys = trustedKeys();
  const candidates: string[] = [];
  if (keyId && keys.has(keyId)) candidates.push(keys.get(keyId)!);
  // A certificate with no recorded key id (or one this build has never heard
  // of) is still checked against every trusted key, so a record is never
  // reported as forged just because it was signed under a rotated key.
  if (candidates.length === 0) candidates.push(...keys.values());
  if (candidates.length === 0) return false;

  let sig: Buffer;
  try {
    sig = Buffer.from(signatureB64, 'base64');
  } catch {
    return false;
  }
  if (sig.length !== 64) return false;

  // Try the current payload first, then the v3 payload, so a certificate issued
  // before the v4 bump still verifies against the signature it actually carries.
  // Trying both is safe: a payload only validates if it was signed by a trusted
  // key, and the two payload shapes cannot collide (v3 never carries a tier).
  const payloads = [canonicalPayloadV4(fields), canonicalPayloadV3(fields)];
  return candidates.some((pub) => {
    const key = publicKeyFromDer(Buffer.from(pub, 'base64'));
    return payloads.some((payload) => {
      try {
        return crypto.verify(null, Buffer.from(payload, 'utf8'), key, sig);
      } catch {
        return false;
      }
    });
  });
}

/**
 * The same check for a record kept outside db.certificates (AIQ India stores
 * its certificates in PostgreSQL but signs them with this key and payload).
 */
export function verifySignedFields(fields: SignedCertificateFields, signatureB64: string, keyId: string): boolean {
  return verifySignature(fields, signatureB64, keyId);
}

export interface SignatureCheck {
  signature_valid: boolean;
  record_exists: boolean;
  status: 'active' | 'revoked' | 'unknown';
  revoked_reason: string;
  revoked_at: string | null;
  /** Which public key must be used to check this certificate. */
  signing_key_id: string;
}

/**
 * Full authenticity check for a serial. Both halves matter:
 *  - `record_exists` proves the serial was really issued by us.
 *  - `signature_valid` proves the stored record has not been edited, because
 *    editing any signed field invalidates the signature.
 * A verifier must report BOTH; reporting only the record would let a forged
 * row pass.
 */
export function verifyCertificate(db: any, serialInput: string): {
  found: boolean;
  check: SignatureCheck;
  certificate: Certificate | null;
  course: Course | null;
  recipient: { name: string; college: string | null } | null;
} {
  const serial = (serialInput || '').trim().toUpperCase();
  const certificate: Certificate | undefined = (db.certificates || []).find(
    (c: Certificate) => c.serial === serial
  );

  if (!certificate) {
    return {
      found: false,
      check: {
        signature_valid: false,
        record_exists: false,
        status: 'unknown',
        revoked_reason: '',
        revoked_at: null,
        signing_key_id: '',
      },
      certificate: null,
      course: null,
      recipient: null,
    };
  }

  assertSigningConfigured();

  const fields = signedFieldsOf(certificate);
  const signatureValid = verifySignature(fields, certificate.signature || '', certificate.signing_key_id || '');

  const course = (db.courses || []).find((c: Course) => c.id === certificate.course_id) || null;
  const user: User | undefined = (db.users || []).find((u: User) => u.id === certificate.user_id);

  return {
    found: true,
    check: {
      signature_valid: signatureValid,
      record_exists: true,
      status: certificate.status === 'revoked' ? 'revoked' : 'active',
      revoked_reason: certificate.revoked_reason || '',
      revoked_at: certificate.revoked_at || null,
      signing_key_id: certificate.signing_key_id || '',
    },
    certificate,
    course,
    recipient: {
      name: certificate.recipient_name,
      college: user?.college || null,
    },
  };
}

/**
 * The signed projection of a stored record.
 *
 * One definition, used by the signer and the verifier, so the two cannot drift
 * into disagreeing about what is covered — which would make every freshly
 * issued certificate fail its own signature check.
 */
export function signedFieldsOf(c: Certificate): SignedCertificateFields {
  return {
    serial: c.serial,
    user_id: c.user_id,
    recipient_email: c.recipient_email,
    recipient_name: c.recipient_name,
    course_id: c.course_id,
    course_title: c.course_title,
    issued_at: c.issued_at,
    lessons_completed: c.lessons_completed,
    lessons_required: c.lessons_required,
    xp_at_issue: c.xp_at_issue,
    tier: c.tier || 'foundation',
    score_percent: c.score_percent ?? null,
    skills: c.skills || [],
    project_title: c.project_title ?? null,
    project_url: c.project_url ?? null,
    exam_passed_at: c.exam_passed_at ?? null,
  };
}

/**
 * The tier/score/skills block a certificate is issued with, derived on the
 * server from the course record — never from the request body.
 *
 * The tier is the author's explicit `course.certificate_tier` when set, else a
 * fallback derived from the level. Score, skills, project and exam date are
 * populated by the assessment engine once a course has an exam; until then they
 * are empty, which the normaliser in `canonicalPayloadV4` signs as blanks.
 */
export function certificateDimensionsFor(course: Course | null, over: {
  score_percent?: number | null;
  project_title?: string | null;
  project_url?: string | null;
  exam_passed_at?: string | null;
} = {}) {
  const explicit = course?.certificate_tier;
  const level = String(course?.level || '');
  const tier: CertTier =
    explicit || (level === 'advanced' ? 'premium' : level === 'intermediate' ? 'professional' : 'foundation');
  return {
    tier,
    score_percent: over.score_percent ?? null,
    skills: (course?.outcomes || []).slice(0, 6),
    project_title: over.project_title ?? null,
    project_url: over.project_url ?? null,
    exam_passed_at: over.exam_passed_at ?? null,
  };
}

// ---------------------------------------------------------------------------
// PDF rendering
// ---------------------------------------------------------------------------

/**
 * pdf-lib's standard fonts are WinAnsi-encoded, so anything outside Latin-1
 * (curly quotes, em dashes, rupee signs) throws. The same normalisation the
 * module-PDF watermarker uses, kept in one place.
 */
function ascii(str: string): string {
  if (!str) return '';
  return str
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2022\u25CF\u25AA]/g, '|')
    .replace(/[\u20B9]/g, 'INR ')
    .replace(/[\u00A0]/g, ' ')
    .replace(/[^\x20-\x7E]/g, '');
}

/** Greedy wrap on word boundaries, so long course titles never run off the page. */
function wrap(text: string, font: any, size: number, maxWidth: number): string[] {
  const words = ascii(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      // A single word longer than the line gets hard-split rather than overflowing.
      if (font.widthOfTextAtSize(word, size) > maxWidth) {
        let chunk = '';
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        line = chunk;
      } else {
        line = word;
      }
    }
  }
  if (line) lines.push(line);
  return lines;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
}

/** One person who signs the certificate: name and role, e.g. "Course author". */
export interface CertificateSigner {
  name: string;
  role: string;
  /** Instructor id: draws that author's stored signature above the line, if any. */
  id?: string;
  /** The issuing organisation: its name is drawn as a handwritten mark above the line. */
  organisation?: boolean;
}

const hex = (h: string) => {
  const n = parseInt(h.replace('#', ''), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

/**
 * Build the certificate PDF: design B, "Modern credential" (chosen 2026-12-15).
 * A teal side panel carries the mark, the tier, a seal, the QR and the
 * credential ID; the white body carries the name, the course, hours / score /
 * date, short skills and the signatures. Fonts are the site's own (Poppins,
 * Literata, Mukta), embedded. Everything drawn comes from the stored record,
 * never from the request body.
 */
export async function buildCertificatePdf(
  certificate: Certificate,
  course: Course | null,
  opts: { signers?: CertificateSigner[] } = {}
): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const page = pdf.addPage([841.89, 595.28]); // A4 landscape, points
  const { width: W, height: H } = page.getSize();

  const font = (b64: string) => pdf.embedFont(Buffer.from(b64, 'base64'), { subset: true });
  const display = await font(POPPINS_600_TTF_B64);
  const displayBold = await font(POPPINS_700_TTF_B64);
  const nameFont = await font(LITERATA_600_TTF_B64);
  const body = await font(MUKTA_400_TTF_B64);
  const bodyBold = await font(MUKTA_600_TTF_B64);
  const script = await font(DANCING_700_TTF_B64);

  const TEAL = hex('#0B4F4A');
  const AMBER_SOFT = hex('#FFC861');
  const ON_TEAL = hex('#FFF8EE');
  const ON_TEAL_MUTED = hex('#A9CFC9');
  const INK = hex('#2A1E14');
  const BODY = hex('#54463A');
  const MUTED = hex('#6B5B4B');
  const LINE = hex('#E8DFD0');
  const GOLD = hex('#C9962E');
  const GOLD_LIGHT = hex('#E2B652');
  const GOLD_DARK = hex('#5A400C');

  const fellow = (certificate.tier as string) === 'fellowship';
  const style = fellow
    ? { header: 'Fellowship Certificate', title: 'TiEEdu Fellow', body: 'has met all seven conditions of the certification bar of the', closing: undefined as string | undefined, show_score: false }
    : course?.certificate_style;
  const tierLabel = fellow
    ? 'Fellowship Certificate'
    : certificate.tier === 'professional' || certificate.tier === 'premium'
      ? 'Professional Certificate'
      : 'Certificate of Completion';

  // --- Side panel -------------------------------------------------------
  const P = 255; // panel width
  page.drawRectangle({ x: 0, y: 0, width: P, height: H, color: TEAL });
  for (const [i, r] of [120, 158, 195, 232].entries()) {
    page.drawCircle({ x: 225, y: H - 90, size: r, borderColor: ON_TEAL, borderWidth: 0.6, borderOpacity: 0.07 - i * 0.012 });
  }
  page.drawRectangle({ x: P, y: 0, width: W - P, height: H, color: rgb(1, 1, 1) });
  // The panel's rings must not spill onto the white body.
  page.drawText('TiEEdu', { x: 30, y: H - 39 - 26, size: 26, font: displayBold, color: ON_TEAL });
  page.drawText(ascii(tierLabel), { x: 30, y: H - 104, size: 12.5, font: display, color: AMBER_SOFT });
  wrap(certificate.course_title, body, 11.5, P - 60).slice(0, 3).forEach((line, i) => {
    page.drawText(line, { x: 30, y: H - 122 - i * 15, size: 11.5, font: body, color: ON_TEAL_MUTED });
  });

  // Seal: a gold rosette with its words set around the ring.
  const sx = P / 2;
  const sy = H / 2 - 6;
  const points: string[] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const r = i % 2 === 0 ? 56 : 49.5;
    points.push(`${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`);
  }
  page.drawSvgPath(`M ${points.join(' L ')} Z`, { x: sx, y: sy, color: GOLD });
  page.drawCircle({ x: sx, y: sy, size: 44.8, color: GOLD_LIGHT });
  page.drawCircle({ x: sx, y: sy, size: 40, borderColor: GOLD_DARK, borderWidth: 0.8, borderOpacity: 0.6 });
  page.drawCircle({ x: sx, y: sy, size: 27, borderColor: GOLD_DARK, borderWidth: 0.6, borderOpacity: 0.6 });
  const ring = 'TIEEDU  ·  VERIFIED CREDENTIAL  ·  ';
  const ringSize = 6.6;
  const ringR = 31.5;
  const total = ring.split('').reduce((w, ch) => w + display.widthOfTextAtSize(ch, ringSize) + 0.9, 0);
  let angle = Math.PI / 2 + total / ringR / 2; // centred at the top, reading clockwise
  for (const ch of ring) {
    const cw = display.widthOfTextAtSize(ch, ringSize) + 0.9;
    const mid = angle - cw / ringR / 2;
    page.drawText(ch, {
      x: sx + ringR * Math.cos(mid) - (cw / 2) * Math.sin(mid),
      y: sy + ringR * Math.sin(mid) + (cw / 2) * Math.cos(mid) - ringSize * 0.35,
      size: ringSize,
      font: display,
      color: GOLD_DARK,
      rotate: degrees(((mid - Math.PI / 2) * 180) / Math.PI),
    });
    angle -= cw / ringR;
  }
  page.drawText('TiEEdu', { x: sx - nameFont.widthOfTextAtSize('TiEEdu', 12.5) / 2, y: sy + 1, size: 12.5, font: nameFont, color: GOLD_DARK });
  page.drawText('Verified', { x: sx - body.widthOfTextAtSize('Verified', 8) / 2, y: sy - 11, size: 8, font: body, color: GOLD_DARK });

  // QR and credential ID.
  const qrUrl = verificationUrlFor(certificate.serial);
  const qrSize = 69;
  const qrX = 30;
  const qrY = 33;
  page.drawRectangle({ x: qrX, y: qrY, width: qrSize, height: qrSize, color: rgb(1, 1, 1) });
  try {
    const png = await QRCode.toBuffer(qrUrl, { type: 'png', margin: 0, width: 320, errorCorrectionLevel: 'M', color: { dark: '#2A1E14', light: '#FFFFFF' } });
    const qr = await pdf.embedPng(png);
    page.drawImage(qr, { x: qrX + 4.5, y: qrY + 4.5, width: qrSize - 9, height: qrSize - 9 });
  } catch {
    // A missing QR must never block a real certificate download.
    page.drawText('QR', { x: qrX + 26, y: qrY + 29, size: 12, font: displayBold, color: MUTED });
  }
  page.drawText('Credential ID', { x: qrX + qrSize + 10, y: qrY + 50, size: 9, font: body, color: ON_TEAL_MUTED });
  page.drawText(ascii(certificate.serial), { x: qrX + qrSize + 10, y: qrY + 36, size: 8.6, font: display, color: ON_TEAL });
  page.drawText('Scan or visit', { x: qrX + qrSize + 10, y: qrY + 20, size: 9, font: body, color: ON_TEAL_MUTED });
  const host = ascii(qrUrl.replace(/^https?:\/\//, '').split('/')[0] + '/verify');
  page.drawText(host, { x: qrX + qrSize + 10, y: qrY + 8, size: 9, font: body, color: ON_TEAL_MUTED });

  // --- Body ---------------------------------------------------------------
  page.drawRectangle({ x: P + 16.5, y: 16.5, width: W - P - 33, height: H - 33, borderColor: LINE, borderWidth: 0.8 });
  const x0 = P + 52.5;
  const maxW = W - x0 - 52.5;
  let y = H - 92 - 13;

  page.drawText('This certifies that', { x: x0, y, size: 13.5, font: body, color: MUTED });

  const recipient = ascii(certificate.recipient_name) || 'TiEEdu Learner';
  let nameSize = 46;
  while (nameSize > 28 && nameFont.widthOfTextAtSize(recipient, nameSize) > maxW) nameSize -= 2;
  y -= nameSize + 6;
  page.drawText(recipient, { x: x0, y, size: nameSize, font: nameFont, color: TEAL });

  const summary =
    style?.body ||
    (certificate.lessons_completed >= certificate.lessons_required
      ? `successfully completed all ${certificate.lessons_required} lessons${typeof certificate.score_percent === 'number' ? ' and the final assessment' : ''} of the course`
      : `successfully completed ${certificate.lessons_completed} of ${certificate.lessons_required} lessons of the course`);
  y -= 10;
  for (const line of wrap(summary, body, 13.5, maxW).slice(0, 2)) {
    y -= 18;
    page.drawText(line, { x: x0, y, size: 13.5, font: body, color: BODY });
  }

  // The signed, frozen title, not the live one, so the PDF always matches the signature.
  y -= 8;
  for (const line of wrap(certificate.course_title, displayBold, 23, maxW).slice(0, 2)) {
    y -= 28;
    page.drawText(line, { x: x0, y, size: 23, font: displayBold, color: INK });
  }
  if (style?.closing) {
    y -= 20;
    page.drawText(ascii(style.closing), { x: x0, y, size: 13, font: bodyBold, color: TEAL });
  }

  // Facts row.
  const fromSkills = (label: string) => (certificate.skills || []).find((s) => s.startsWith(`${label}: `))?.slice(label.length + 2) || '-';
  const minutes = course ? orderedLessons(course).reduce((t: number, l: any) => t + (Number(l.duration_minutes) || 0), 0) : 0;
  const h = Math.round(minutes / 60);
  const hours = minutes >= 60 ? `${h} ${h === 1 ? 'hour' : 'hours'}` : minutes > 0 ? `${minutes} min` : null;
  const showScore = (!!style?.show_score || !style) && typeof certificate.score_percent === 'number';
  const stats: [string, string][] = fellow
    ? [
        [fromSkills('Grade'), 'grade'],
        [fromSkills('Practice hours'), 'practice hours'],
        [formatDate(certificate.issued_at), 'date of issue'],
      ]
    : ([
        hours ? [hours, 'of learning'] : [`${certificate.lessons_completed} lessons`, 'completed'],
        showScore ? [`${certificate.score_percent}%`, 'final assessment'] : null,
        [formatDate(certificate.issued_at), 'date of issue'],
      ].filter(Boolean) as [string, string][]);
  y -= 34;
  let sxCursor = x0;
  for (const [value, label] of stats) {
    const v = ascii(value);
    page.drawText(v, { x: sxCursor, y, size: 16, font: display, color: INK });
    page.drawText(ascii(label), { x: sxCursor, y: y - 14, size: 10.5, font: body, color: MUTED });
    sxCursor += Math.max(display.widthOfTextAtSize(v, 16), body.widthOfTextAtSize(label, 10.5)) + 30;
  }

  // Skills as chips, only when they are short labels (outcome sentences are not).
  const chips = (fellow ? [] : certificate.skills || []).map(ascii).filter((s) => s && s.length <= 32 && !s.includes(': ')).slice(0, 5);
  if (chips.length) {
    y -= 42;
    let cx = x0;
    for (const chip of chips) {
      const w = body.widthOfTextAtSize(chip, 10.5) + 20;
      if (cx + w > x0 + maxW) break;
      page.drawRectangle({ x: cx, y: y - 6, width: w, height: 20, borderColor: TEAL, borderWidth: 0.7, color: rgb(1, 1, 1) });
      page.drawText(chip, { x: cx + 10, y: y, size: 10.5, font: body, color: TEAL });
      cx += w + 6;
    }
  }

  // Signatures along the bottom.
  const sigImages: { b64: string; x: number; w: number }[] = [];
  const signers: CertificateSigner[] = (opts.signers && opts.signers.length ? opts.signers : [{ name: 'TiEEdu', role: 'Issuer', organisation: true }]).slice(0, 3);
  const colGap = 21;
  const colW = (maxW - colGap * 2) / 3;
  signers.forEach((sg, i) => {
    const lx = x0 + i * (colW + colGap);
    // The signature itself sits just above the line: an author's handwritten
    // signature when we hold one, or the organisation's name as a mark.
    const sigB64 = sg.id ? AUTHOR_SIGNATURE_PNG_B64[sg.id] : undefined;
    if (sigB64) {
      sigImages.push({ b64: sigB64, x: lx, w: colW });
    } else if (sg.organisation) {
      const size = 26;
      page.drawText(sg.name, { x: lx + 4, y: 110, size, font: script, color: TEAL });
    }
    page.drawLine({ start: { x: lx, y: 104 }, end: { x: lx + colW, y: 104 }, thickness: 0.8, color: INK });
    wrap(sg.name, display, 11, colW).slice(0, 2).forEach((line, k) => {
      page.drawText(line, { x: lx, y: 90 - k * 13, size: 11, font: display, color: INK });
    });
    page.drawText(ascii(sg.role), { x: lx, y: 62, size: 10, font: body, color: MUTED });
  });

  for (const si of sigImages) {
    const img = await pdf.embedPng(Buffer.from(si.b64, 'base64'));
    const h = 34;
    const w = Math.min(si.w - 8, (img.width / img.height) * h);
    page.drawImage(img, { x: si.x + 2, y: 106, width: w, height: (img.height / img.width) * w });
  }

  // --- Watermark when revoked -------------------------------------------
  if (certificate.status === 'revoked') {
    page.drawText('REVOKED', {
      x: (W - displayBold.widthOfTextAtSize('REVOKED', 64)) / 2,
      y: H / 2 - 22, size: 64, font: displayBold, color: rgb(0.757, 0.267, 0.176),
      opacity: 0.16, rotate: degrees(28),
    });
  }

  // --- PDF metadata -------------------------------------------------------
  pdf.setTitle(`TiEEdu Certificate ${certificate.serial}`);
  pdf.setSubject(`Course completion: ${ascii(certificate.course_title)}`);
  pdf.setAuthor('TiEEdu');
  pdf.setProducer('TiEEdu Certificate Service');
  pdf.setKeywords([certificate.serial, 'tieedu', 'certificate']);
  pdf.setCreationDate(new Date(certificate.issued_at));

  const bytes = await pdf.save();
  return Buffer.from(bytes);
}

/** Short, readable lesson count for the certificate body copy. */
export function describeCourseScope(course: Course | null, lessonsCompleted: number): string {
  const total = course ? orderedLessons(course).length : lessonsCompleted;
  return `${lessonsCompleted} of ${total} lessons`;
}

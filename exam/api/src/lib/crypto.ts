import crypto from 'node:crypto';

/** URL-safe random token (sessions, invites). 32 bytes = 256 bits. */
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

export const sha256 = (s: string) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

export const newId = () => crypto.randomUUID();

/** Constant-time string compare (equal length or false). */
export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

/** AES-256-GCM. Output: v1.<iv>.<tag>.<ciphertext>, all base64url. */
export function encrypt(plain: string, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
}

export function decrypt(box: string, key: Buffer): string {
  const [v, iv, tag, ct] = box.split('.');
  if (v !== 'v1' || !iv || !tag || ct === undefined) throw new Error('Unknown ciphertext format');
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8');
}

/**
 * JSON with object keys sorted at every level. Postgres JSONB does not keep key
 * order, so the audit hash is computed over this form, which survives a round
 * trip through the database unchanged.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
    .join(',')}}`;
}

/** Candidate Exam ID, e.g. TXM-7K3P9Q. No 0/O/1/I to avoid misreading on admit cards. */
const EXAM_ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export function newExamId(): string {
  const bytes = crypto.randomBytes(6);
  let s = '';
  for (const b of bytes) s += EXAM_ID_ALPHABET[b % EXAM_ID_ALPHABET.length];
  return `TXM-${s}`;
}

import crypto from 'crypto';

/**
 * Student contact details (plan §9.4): encrypted at rest when a key is set,
 * masked on every screen, revealed one field at a time with a log entry.
 *
 * Key: PLACEMENT_PII_KEY = 32 bytes as base64 or hex. Without it values are
 * stored and read as plain text (dev and existing data keep working); the
 * security overview says so, and scripts/placementEncryptPii.ts encrypts the
 * existing rows once the key is set.
 *
 * Format: "enc:v1:" + base64(iv[12] | tag[16] | ciphertext), AES-256-GCM.
 */

export const PII_PREFIX = 'enc:v1:';
export const PII_FIELDS = ['email', 'email_personal', 'mobile', 'father_mobile'] as const;
/**
 * Encrypted at rest. Emails stay plain because /api/placement/student/link
 * matches a signed-in student by email; they are still masked on screen and
 * every reveal is logged.
 */
export const PII_ENCRYPTED_FIELDS = ['mobile', 'father_mobile'] as const;
export type PiiField = (typeof PII_FIELDS)[number];

export const isPiiField = (v: unknown): v is PiiField => typeof v === 'string' && (PII_FIELDS as readonly string[]).includes(v);

export function piiKey(raw: string | undefined = process.env.PLACEMENT_PII_KEY): Buffer | null {
  if (!raw) return null;
  const s = raw.trim();
  const buf = /^[0-9a-fA-F]{64}$/.test(s) ? Buffer.from(s, 'hex') : Buffer.from(s, 'base64');
  return buf.length === 32 ? buf : null;
}

export const piiEncryptionOn = (): boolean => piiKey() !== null;

export function encryptPii(value: string | null | undefined, key: Buffer | null = piiKey()): string | null {
  if (value === null || value === undefined || value === '') return value ?? null;
  if (value.startsWith(PII_PREFIX) || !key) return value;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(value, 'utf8'), c.final()]);
  return PII_PREFIX + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}

/** Plain values pass through. An encrypted value without the key reads as null, never as ciphertext. */
export function decryptPii(value: string | null | undefined, key: Buffer | null = piiKey()): string | null {
  if (value === null || value === undefined) return null;
  if (!value.startsWith(PII_PREFIX)) return value;
  if (!key) return null;
  try {
    const buf = Buffer.from(value.slice(PII_PREFIX.length), 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function maskPhone(v: string | null | undefined): string | null {
  if (!v) return null;
  const digits = v.replace(/\D/g, '');
  if (digits.length < 6) return '•••';
  return `${digits.slice(0, 2)}${'•'.repeat(Math.max(3, digits.length - 5))}${digits.slice(-3)}`;
}

export function maskEmail(v: string | null | undefined): string | null {
  if (!v) return null;
  const at = v.lastIndexOf('@');
  if (at < 1) return '•••';
  const local = v.slice(0, at);
  const head = local[0];
  const tail = local.length > 2 ? local[local.length - 1] : '';
  return `${head}•••••${tail}${v.slice(at)}`;
}

/** Masked display for any contact field, from a stored (maybe encrypted) value. */
export function maskedPii(field: PiiField, stored: string | null | undefined): string | null {
  const plain = decryptPii(stored);
  if (stored && plain === null) return '•••••• (locked)';
  return field.includes('mobile') ? maskPhone(plain) : maskEmail(plain);
}

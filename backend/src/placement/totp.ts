/* Copied from exam/api/src/lib/totp.ts (RFC 6238). */
import crypto from 'node:crypto';

/**
 * TOTP (RFC 6238, SHA-1, 30 s, 6 digits): what Google Authenticator, Microsoft
 * Authenticator and 1Password all speak. Written here (about 50 lines) rather
 * than pulled in as a dependency, because staff 2FA is the front door of the
 * exam console and every line of it should be readable in one sitting.
 */

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.replace(/=+$/, '').replace(/\s+/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx < 0) throw new Error('Invalid base32');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export const newTotpSecret = () => base32Encode(crypto.randomBytes(20));

export const totpCounter = (nowMs: number, step = 30) => Math.floor(nowMs / 1000 / step);

export function hotp(secretB32: string, counter: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const mac = crypto.createHmac('sha1', base32Decode(secretB32)).update(msg).digest();
  const offset = mac[mac.length - 1] & 0xf;
  const code = (mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return code.toString().padStart(6, '0');
}

/**
 * Checks a code against the current step ±1 (clock drift). Returns the matched
 * counter so the caller can store it and refuse the same code twice (replay),
 * or null when the code is wrong or not newer than `lastCounter`.
 */
export function verifyTotp(secretB32: string, code: string, nowMs: number, lastCounter: number | null): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const now = totpCounter(nowMs);
  for (const c of [now - 1, now, now + 1]) {
    if (lastCounter !== null && c <= lastCounter) continue;
    const expected = hotp(secretB32, c);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(code))) return c;
  }
  return null;
}

export const otpauthUri = (secretB32: string, account: string, issuer = 'TiEEdu Placement Cloud') =>
  `otpauth://totp/${encodeURIComponent(`${issuer}:${account}`)}?secret=${secretB32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;

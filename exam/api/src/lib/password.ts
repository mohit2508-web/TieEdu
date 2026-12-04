import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

/**
 * Password hashing with scrypt (Node's built-in, memory-hard).
 *
 * Why not bcryptjs: it is pure JavaScript and runs on the main thread, so
 * 1,000 candidates signing in at the start of an exam would freeze every
 * other request (the E2 load test showed 12 s sign-ups and slow saves).
 * crypto.scrypt runs in libuv's thread pool and leaves the API responsive.
 *
 * Format: scrypt$N$r$p$saltB64$hashB64. bcrypt hashes ($2…) still verify.
 */
const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;

const scrypt = (pw: string, salt: Buffer, n: number, r: number, p: number) =>
  new Promise<Buffer>((resolve, reject) => crypto.scrypt(pw, salt, KEYLEN, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? reject(e) : resolve(k))));

export async function hashPassword(pw: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt, N, R, P);
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(pw: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) {
    // Spend the same time as a real check, so a wrong email is not faster than a wrong password.
    await scrypt(pw, DUMMY_SALT, N, R, P);
    return false;
  }
  if (stored.startsWith('$2')) return bcrypt.compare(pw, stored);
  const [alg, n, r, p, salt, hash] = stored.split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const want = Buffer.from(hash, 'base64');
  const got = await scrypt(pw, Buffer.from(salt, 'base64'), Number(n), Number(r), Number(p));
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

const DUMMY_SALT = crypto.randomBytes(16);

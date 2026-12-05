import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Where proctoring pictures go (TIEEDU_EXAM_PORTAL_PLAN.md §8.1, §9.1):
 * the browser uploads STRAIGHT to object storage with a short-lived signed
 * URL; the bytes never pass through the API. Each URL signs the exact
 * content type and length, so a candidate cannot upload anything bigger
 * or different from what was asked for.
 *
 * S3Store: any S3-compatible service (Contabo Object Storage), AWS SigV4
 * query signing, written out here instead of pulling in the AWS SDK.
 * LocalStore: a folder on disk, for development and tests only.
 */

export interface UploadSlot { url: string; method: 'PUT'; headers: Record<string, string>; expiresAt: Date }

export interface MediaStore {
  kind: 's3' | 'local';
  presignPut(key: string, contentType: string, bytes: number, ttlSeconds: number, now: Date): UploadSlot;
  presignGet(key: string, ttlSeconds: number, now: Date): string;
  remove(key: string): Promise<void>;
}

// ---------------------------------------------------------------------------
// S3-compatible (SigV4)
// ---------------------------------------------------------------------------

export interface S3Config { endpoint: string; region: string; bucket: string; accessKey: string; secretKey: string }

const hmac = (key: Buffer | string, data: string) => crypto.createHmac('sha256', key).update(data, 'utf8').digest();
const hex = (b: Buffer) => b.toString('hex');
const sha256hex = (s: string) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
/** RFC 3986 encoding as SigV4 wants it. */
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const encPath = (key: string) => key.split('/').map(enc).join('/');

export function s3Presign(cfg: S3Config, method: 'PUT' | 'GET' | 'DELETE', key: string, ttlSeconds: number, now: Date, signedHeaders: Record<string, string> = {}): string {
  const u = new URL(cfg.endpoint);
  const host = u.host;
  const amzDate = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const day = amzDate.slice(0, 8);
  const scope = `${day}/${cfg.region}/s3/aws4_request`;
  const headers: Record<string, string> = { host, ...Object.fromEntries(Object.entries(signedHeaders).map(([k, v]) => [k.toLowerCase(), v.trim()])) };
  const headerNames = Object.keys(headers).sort();
  // Path style (endpoint/bucket/key) when a bucket is given; virtual-host style (bucket in the host) when it is empty.
  const canonicalUri = `${u.pathname.replace(/\/+$/, '')}${cfg.bucket ? `/${enc(cfg.bucket)}` : ''}/${encPath(key)}`;
  const q: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${cfg.accessKey}/${scope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(ttlSeconds),
    'X-Amz-SignedHeaders': headerNames.join(';'),
  };
  const canonicalQuery = Object.keys(q).sort().map((k) => `${enc(k)}=${enc(q[k])}`).join('&');
  const canonicalHeaders = headerNames.map((h) => `${h}:${headers[h]}\n`).join('');
  const canonicalRequest = [method, canonicalUri, canonicalQuery, canonicalHeaders, headerNames.join(';'), 'UNSIGNED-PAYLOAD'].join('\n');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256hex(canonicalRequest)].join('\n');
  const kDate = hmac(`AWS4${cfg.secretKey}`, day);
  const kSigning = hmac(hmac(hmac(kDate, cfg.region), 's3'), 'aws4_request');
  const signature = hex(hmac(kSigning, stringToSign));
  return `${u.protocol}//${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export function s3Store(cfg: S3Config): MediaStore {
  return {
    kind: 's3',
    presignPut(key, contentType, bytes, ttl, now) {
      const headers = { 'content-type': contentType, 'content-length': String(bytes) };
      return { url: s3Presign(cfg, 'PUT', key, ttl, now, headers), method: 'PUT', headers: { 'content-type': contentType }, expiresAt: new Date(now.getTime() + ttl * 1000) };
    },
    presignGet: (key, ttl, now) => s3Presign(cfg, 'GET', key, ttl, now),
    async remove(key) {
      const res = await fetch(s3Presign(cfg, 'DELETE', key, 60, new Date()), { method: 'DELETE' });
      if (!res.ok && res.status !== 404) throw new Error(`Object storage refused the delete (${res.status}).`);
    },
  };
}

// ---------------------------------------------------------------------------
// Local folder (development and tests)
// ---------------------------------------------------------------------------

export function localStore(dir: string, apiBase: string, secret: Buffer): MediaStore {
  const sign = (method: string, key: string, exp: number, extra = '') => crypto.createHmac('sha256', secret).update(`${method}\n${key}\n${exp}\n${extra}`).digest('base64url');
  return {
    kind: 'local',
    presignPut(key, contentType, bytes, ttl, now) {
      const exp = Math.floor(now.getTime() / 1000) + ttl;
      const sig = sign('PUT', key, exp, `${contentType}\n${bytes}`);
      return { url: `${apiBase}/v1/media/local/${encodeURIComponent(key)}?exp=${exp}&len=${bytes}&ct=${encodeURIComponent(contentType)}&sig=${sig}`, method: 'PUT', headers: { 'content-type': contentType }, expiresAt: new Date(exp * 1000) };
    },
    presignGet(key, ttl, now) {
      const exp = Math.floor(now.getTime() / 1000) + ttl;
      return `${apiBase}/v1/media/local/${encodeURIComponent(key)}?exp=${exp}&sig=${sign('GET', key, exp)}`;
    },
    async remove(key) {
      fs.rmSync(path.join(dir, key), { force: true });
    },
  };
}

/** Express-side check for LocalStore URLs. Returns the file path, or an error text. */
export function verifyLocal(dir: string, secret: Buffer, method: 'PUT' | 'GET', key: string, q: Record<string, unknown>, nowMs: number): { file: string; contentType?: string; bytes?: number } | string {
  if (!/^[a-z0-9/_-]+\.(jpg|webp|png|pdf|webm|ogg|m4a)$/i.test(key) || key.includes('..')) return 'bad key';
  const exp = Number(q.exp);
  if (!Number.isFinite(exp) || exp * 1000 < nowMs) return 'expired';
  const extra = method === 'PUT' ? `${q.ct}\n${q.len}` : '';
  const expected = crypto.createHmac('sha256', secret).update(`${method}\n${key}\n${exp}\n${extra}`).digest('base64url');
  const sig = String(q.sig ?? '');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return 'bad signature';
  return { file: path.join(dir, key), contentType: method === 'PUT' ? String(q.ct) : undefined, bytes: method === 'PUT' ? Number(q.len) : undefined };
}

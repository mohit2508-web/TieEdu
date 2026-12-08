import dotenv from 'dotenv';

/**
 * TiEEdu Exam configuration (TIEEDU_EXAM_PORTAL_PLAN.md §8.1).
 *
 * The exam API reads ONLY `EXAM_*` variables. It never reads the main site's
 * DATABASE_URL or JWT_SECRET, so a leaked tieedu.in secret opens nothing here,
 * and the reverse. Every secret fails closed: there are no fallback strings.
 */

export interface ExamConfig {
  databaseUrl: string;
  databaseSsl: boolean;
  port: number;
  /** 32-byte key that encrypts TOTP secrets (and later question banks) at rest. */
  dataKey: Buffer;
  /** Super admins may only use the console from these IPs. Empty = no restriction (dev only). */
  superAdminIps: string[];
  cookieSecure: boolean;
  /** Express `trust proxy` value: 1 behind one Nginx hop. */
  trustProxy: number;
  /** Public URL of the exam web app, used to build invite links. */
  webUrl: string;
  /** tieedu.in bridge (E3d). Null = not configured: SSO answers 503 and no events are sent. */
  bridge: BridgeConfig | null;
  /** Object storage for proctoring pictures (E4). Null = not configured (dev uses a local folder; production cannot run L2). */
  mediaS3: { endpoint: string; region: string; bucket: string; accessKey: string; secretKey: string } | null;
  /** E9b: token for GET /v1/health/deep (the monitor and deploy checks). Null = that route does not exist. */
  healthToken: string | null;
}

export function loadMediaS3(env: NodeJS.ProcessEnv): ExamConfig['mediaS3'] {
  const endpoint = (env.EXAM_MEDIA_S3_ENDPOINT || '').trim().replace(/\/+$/, '');
  if (!endpoint) return null;
  const cfg = { endpoint, region: (env.EXAM_MEDIA_S3_REGION || 'default').trim(), bucket: (env.EXAM_MEDIA_S3_BUCKET || '').trim(), accessKey: (env.EXAM_MEDIA_S3_KEY || '').trim(), secretKey: (env.EXAM_MEDIA_S3_SECRET || '').trim() };
  if (!cfg.bucket || !cfg.accessKey || !cfg.secretKey) throw new ConfigError('EXAM_MEDIA_S3_ENDPOINT is set, so EXAM_MEDIA_S3_BUCKET, EXAM_MEDIA_S3_KEY and EXAM_MEDIA_S3_SECRET must be set too.');
  if (!endpoint.startsWith('https://') && env.NODE_ENV === 'production') throw new ConfigError('EXAM_MEDIA_S3_ENDPOINT must use https in production.');
  return cfg;
}

export interface BridgeConfig {
  /** e.g. https://tieedu.in/api/bridge */
  baseUrl: string;
  /** The provider code tieedu.in registered for TiEEdu Exam, e.g. "tieedu_exam". */
  provider: string;
  introspectSecret: string;
  webhookSecret: string;
}

export function loadBridge(env: NodeJS.ProcessEnv): BridgeConfig | null {
  const baseUrl = (env.EXAM_TIEEDU_BRIDGE_URL || '').trim().replace(/\/+$/, '');
  if (!baseUrl) return null;
  const provider = (env.EXAM_TIEEDU_PROVIDER_CODE || '').trim();
  const introspectSecret = (env.EXAM_TIEEDU_INTROSPECT_SECRET || '').trim();
  const webhookSecret = (env.EXAM_TIEEDU_WEBHOOK_SECRET || '').trim();
  if (!provider || introspectSecret.length < 32 || webhookSecret.length < 32) {
    throw new ConfigError('EXAM_TIEEDU_BRIDGE_URL is set, so EXAM_TIEEDU_PROVIDER_CODE and both secrets (32+ characters, different from each other) must be set too.');
  }
  if (introspectSecret === webhookSecret) throw new ConfigError('The introspect and webhook secrets must be different, so each can be rotated on its own.');
  if (env.NODE_ENV === 'production' && !baseUrl.startsWith('https://')) throw new ConfigError('EXAM_TIEEDU_BRIDGE_URL must use https in production.');
  return { baseUrl, provider, introspectSecret, webhookSecret };
}

export class ConfigError extends Error {}

export function parseDataKey(raw: string | undefined): Buffer {
  if (!raw) throw new ConfigError('EXAM_DATA_KEY is not set. Generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
  const key = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
  if (key.length !== 32) throw new ConfigError('EXAM_DATA_KEY must be 32 bytes (64 hex characters or base64).');
  return key;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ExamConfig {
  if (env === process.env) dotenv.config();
  const databaseUrl = env.EXAM_DATABASE_URL;
  if (!databaseUrl) throw new ConfigError('EXAM_DATABASE_URL is not set. TiEEdu Exam needs its own database (e.g. postgres://exam_app:…@localhost:5432/tieedu_exam).');
  // Separation guard: the exam portal must never share the main site's database.
  if (env.DATABASE_URL && env.DATABASE_URL.trim() === databaseUrl.trim()) {
    throw new ConfigError('EXAM_DATABASE_URL points at the same database as the main site (DATABASE_URL). Use the separate tieedu_exam database.');
  }
  const production = env.NODE_ENV === 'production';
  const superAdminIps = (env.EXAM_SUPER_ADMIN_IPS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (production && superAdminIps.length === 0) {
    throw new ConfigError('EXAM_SUPER_ADMIN_IPS must list the allowed IPs for super admins in production.');
  }
  return {
    databaseUrl,
    databaseSsl: !/^(0|false|off|disable)$/i.test((env.EXAM_DATABASE_SSL || '0').trim()),
    port: Number(env.EXAM_PORT) || 5100,
    dataKey: parseDataKey(env.EXAM_DATA_KEY),
    superAdminIps,
    cookieSecure: production || env.EXAM_COOKIE_SECURE === '1',
    trustProxy: Number(env.EXAM_TRUST_PROXY ?? 1),
    webUrl: (env.EXAM_WEB_URL || 'http://localhost:3100').replace(/\/+$/, ''),
    bridge: loadBridge(env),
    mediaS3: loadMediaS3(env),
    healthToken: loadHealthToken(env),
  };
}

export function loadHealthToken(env: NodeJS.ProcessEnv): string | null {
  const t = (env.EXAM_HEALTH_TOKEN || '').trim();
  if (!t) return null;
  if (t.length < 24) throw new ConfigError('EXAM_HEALTH_TOKEN must be at least 24 characters (it opens the detailed health check).');
  return t;
}

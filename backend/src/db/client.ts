import { Pool } from 'pg';
import dotenv from 'dotenv';
import { isPgWriteFrozen, isWriteSql, PgWriteFrozenError } from './writeFreeze';

dotenv.config();

// Fail closed. A credential baked into source is a credential that leaks with the
// repo, lands in every clone and every CI log, and cannot be rotated without a
// code change. There is deliberately no fallback string here.
//
// The Pool is built LAZILY rather than at module load. `store/index.ts:16`
// imports this file statically and `isDbReachable()` is how it decides to fall
// back to the local JSON store — so throwing here would break boot for every
// deployment that legitimately runs replica-less. An operator who meant to
// configure this gets a named error from the one call that needs it.
const connectionString = process.env.DATABASE_URL;

const MISSING_URL_MESSAGE =
  'DATABASE_URL is not set. The PostgreSQL/CockroachDB replica cannot be used. ' +
  'Set DATABASE_URL in backend/.env, or leave it unset — the replica is opt-in ' +
  '(ENABLE_PG_REPLICA=1) and the app runs on the local JSON store without it.';

let pool: Pool | null = null;
let poolError: string | null = null;

// A managed cluster (CockroachDB Cloud) needs TLS; a PostgreSQL on the same box
// listening on localhost has none, and forcing it fails every connection with
// "The server does not support SSL connections". DATABASE_SSL=0 turns it off;
// unset keeps the managed-cluster behaviour. Leave `sslmode` out of the URL
// when turning it off — a URL parameter overrides this option in node-postgres.
export function sslOption(value: string | undefined = process.env.DATABASE_SSL): false | { rejectUnauthorized: false } {
  return /^(0|false|off|disable)$/i.test((value || '').trim()) ? false : { rejectUnauthorized: false };
}

// Wraps a physical client's query so write SQL is refused while a cutover holds
// the write freeze (see db/writeFreeze.ts). pool.query() and pool.connect() both
// go through client.query, so guarding here covers transactions too. Handles the
// callback form, which pg-pool itself uses.
export function guardClientWrites(client: any): void {
  if (client.__freezeGuarded) return;
  client.__freezeGuarded = true;
  const original = client.query.bind(client);
  client.query = (config: any, values?: any, callback?: any) => {
    const text = typeof config === 'string' ? config : config?.text;
    if (isWriteSql(text) && isPgWriteFrozen()) {
      const err = new PgWriteFrozenError();
      const cb = typeof values === 'function' ? values : typeof callback === 'function' ? callback : config?.callback;
      if (cb) {
        process.nextTick(() => cb(err));
        return undefined;
      }
      return Promise.reject(err);
    }
    return original(config, values, callback);
  };
}

const getPoolInternal = (): Pool => {
  if (!connectionString) throw new Error(MISSING_URL_MESSAGE);
  if (!pool) {
    pool = new Pool({
      connectionString,
      ssl: sslOption(),
      // PG_POOL_MAX lets test day (AIQ load test, ops/loadtest/aiq) raise it without a code change.
      max: Math.min(100, Math.max(2, Number(process.env.PG_POOL_MAX) || 10)),
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 5000, // Fast 5-second connection check
      keepAlive: true
    });

    pool.on('connect', guardClientWrites);

    // The host is redacted deliberately: connection logs are routinely shipped to
    // aggregators, and a cluster hostname is an unguessable identifier for a live
    // database. Host prefix + port only, never user, password, or database name.
    const safeHost = (() => {
      try {
        const u = new URL(connectionString);
        return `${u.hostname.split('.')[0]}.…:${u.port || '5432'}`;
      } catch {
        return 'unknown-host';
      }
    })();

    pool.on('connect', () => {
      console.log(`⚡ [PostgreSQL] Connected to ${safeHost}`);
    });

    pool.on('error', () => {
      // Silent fallback handling
    });
  }
  return pool;
};

/** True only when a connection string is configured. Cheap, synchronous. */
export const isConfigured = (): boolean => Boolean(connectionString);

/**
 * The pool accessor. Throws a named error rather than silently handing back a
 * dead client. Call sites that can tolerate absence must call
 * `isDbReachable()` FIRST and only then take the pool — probing before binding
 * is what keeps a replica-less deployment on the JSON store instead of crashing.
 */
export function getPool(): Pool {
  return getPoolInternal();
}

export const query = (text: string, params?: any[]): Promise<any> => getPoolInternal().query(text, params);

// Fast honest reachability probe — used by storage.init() and migration boot.
// Returns false when the replica is simply not configured, which is the normal
// case, so callers need no special-case branch for it.
export async function isDbReachable(timeoutMs: number = 4000): Promise<boolean> {
  if (!connectionString) {
    poolError = MISSING_URL_MESSAGE;
    return false;
  }
  try {
    await Promise.race([
      getPoolInternal().query('SELECT 1'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('probe timeout')), timeoutMs)),
    ]);
    return true;
  } catch (err: any) {
    poolError = err?.message || String(err);
    return false;
  }
}

/** Why the last probe failed, for logging. Never contains a credential. */
export const lastPoolError = (): string | null => poolError;

/**
 * Coerce a count column to a real number.
 *
 * This is not defensive padding, it is a required fix. CockroachDB's `INT` is
 * `bigint`, and node-postgres returns `int8` as a *string* rather than a number so
 * that large values cannot lose precision in JavaScript. Passing that straight
 * through makes arithmetic corrupt itself: `"3" + 1` is `"31"`, so the second
 * install that declined the prompt reported 31 declines, and the accept rate the
 * dashboard showed was nonsense that still looked like a plausible number.
 *
 * It lives here, next to the pool, because it is a fact about the driver rather
 * than about any one table. It has now been needed by two migrations and would
 * have been a third silent corruption waiting to happen.
 */
export function toCount(v: unknown): number {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
}

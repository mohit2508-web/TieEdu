import { getPool } from '../db/client';

/**
 * AIQ India 2026 — database access (AIQ_INDIA_2026_PLAN.md).
 *
 * PostgreSQL only (`aiq_*`), the same contract as Campus Track's `trk_*`: no
 * JSON-store fallback, a plain 503 when the database is down. On test day
 * thousands of students autosave answers at once; each save here is one small
 * UPDATE instead of rewriting the whole JSON store. Tests swap the query
 * function for PGlite so the real SQL runs.
 */

export type AiqQuery = (text: string, params?: any[]) => Promise<{ rows: any[] }>;

let override: AiqQuery | null = null;

/** Tests only: route every AIQ query to another engine. */
export function setAiqDb(q: AiqQuery | null): void {
  override = q;
  migrated = null;
}

const raw: AiqQuery = (text, params = []) =>
  override ? override(text, params) : (getPool().query(text, params) as any);

export const AIQ_PG_ERROR = 'AIQ India is temporarily unavailable. Please try again in a minute.';

export function isAiqConnectionFailure(err: any): boolean {
  const msg = String(err?.message || '');
  const code = String(err?.code || '');
  return (
    /DATABASE_URL is not set|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|Connection terminated|timeout exceeded|getaddrinfo/i.test(msg) ||
    ['ECONNREFUSED', '57P01', '08006', '08001'].includes(code)
  );
}

const STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS aiq_registration (
    user_id          TEXT PRIMARY KEY,
    name             TEXT NOT NULL,
    email            TEXT NOT NULL,
    phone            TEXT NOT NULL UNIQUE,
    track            TEXT NOT NULL,
    grade            TEXT NOT NULL,
    institution_code TEXT,
    institution_name TEXT NOT NULL,
    state            TEXT NOT NULL,
    city             TEXT NOT NULL,
    ref_code         TEXT NOT NULL UNIQUE,
    referred_by      TEXT,
    source           TEXT NOT NULL DEFAULT 'direct',
    consent_contact  BOOLEAN NOT NULL DEFAULT FALSE,
    show_name        BOOLEAN NOT NULL DEFAULT TRUE,
    parent_name      TEXT NOT NULL DEFAULT '',
    parent_email     TEXT NOT NULL DEFAULT '',
    parent_consent   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at       TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS aiq_registration_track ON aiq_registration (track)`,
  `CREATE INDEX IF NOT EXISTS aiq_registration_inst ON aiq_registration (institution_code)`,
  `CREATE INDEX IF NOT EXISTS aiq_registration_ref ON aiq_registration (referred_by)`,
  `CREATE TABLE IF NOT EXISTS aiq_institution (
    code          TEXT PRIMARY KEY,
    name          TEXT NOT NULL,
    kind          TEXT NOT NULL DEFAULT 'college',
    city          TEXT NOT NULL DEFAULT '',
    state         TEXT NOT NULL DEFAULT '',
    contact_name  TEXT NOT NULL DEFAULT '',
    contact_email TEXT NOT NULL DEFAULT '',
    created_at    TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS aiq_question (
    id          TEXT PRIMARY KEY,
    track       TEXT NOT NULL,
    kind        TEXT NOT NULL,
    topic       TEXT NOT NULL DEFAULT 'basics',
    text        TEXT NOT NULL,
    options     JSONB NOT NULL,
    answer      INTEGER NOT NULL,
    explanation TEXT NOT NULL DEFAULT '',
    image_url   TEXT NOT NULL DEFAULT '',
    day         TEXT,
    active      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS aiq_question_kind ON aiq_question (kind, track)`,
  `CREATE TABLE IF NOT EXISTS aiq_daily_answer (
    user_id     TEXT NOT NULL,
    day         TEXT NOT NULL,
    question_id TEXT NOT NULL,
    choice      INTEGER NOT NULL,
    correct     BOOLEAN NOT NULL,
    at          TEXT NOT NULL,
    PRIMARY KEY (user_id, day)
  )`,
  `CREATE TABLE IF NOT EXISTS aiq_attempt (
    user_id          TEXT PRIMARY KEY,
    track            TEXT NOT NULL,
    dry_run          BOOLEAN NOT NULL DEFAULT FALSE,
    question_ids     JSONB NOT NULL,
    option_orders    JSONB NOT NULL,
    answers          JSONB NOT NULL,
    started_at       TEXT NOT NULL,
    deadline_at      TEXT NOT NULL,
    submitted_at     TEXT,
    status           TEXT NOT NULL DEFAULT 'open',
    score            INTEGER,
    correct          INTEGER,
    correct_last10   INTEGER,
    time_ms          BIGINT,
    tab_switches     INTEGER NOT NULL DEFAULT 0,
    flagged          BOOLEAN NOT NULL DEFAULT FALSE,
    rank_national    INTEGER,
    rank_state       INTEGER,
    rank_institution INTEGER,
    percentile       REAL,
    badge            TEXT,
    award            TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS aiq_attempt_track ON aiq_attempt (track, status)`,
  `CREATE TABLE IF NOT EXISTS aiq_certificate (
    serial           TEXT PRIMARY KEY,
    user_id          TEXT NOT NULL,
    kind             TEXT NOT NULL,
    title            TEXT NOT NULL,
    recipient_name   TEXT NOT NULL,
    recipient_email  TEXT NOT NULL,
    institution      TEXT NOT NULL,
    track            TEXT NOT NULL,
    score            INTEGER NOT NULL,
    correct          INTEGER NOT NULL,
    total            INTEGER NOT NULL,
    rank_national    INTEGER,
    percentile       REAL,
    tested_at        TEXT NOT NULL,
    issued_at        TEXT NOT NULL,
    signature        TEXT NOT NULL,
    signing_key_id   TEXT NOT NULL,
    status           TEXT NOT NULL DEFAULT 'active',
    revoked_reason   TEXT NOT NULL DEFAULT '',
    revoked_at       TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS aiq_certificate_user ON aiq_certificate (user_id, status)`,
  // Phase 2 (AIQ_NEXT_LEVEL_PLAN.md): warm-ups, reminder emails, ambassadors.
  `CREATE TABLE IF NOT EXISTS aiq_warmup_attempt (
    user_id       TEXT NOT NULL,
    round         TEXT NOT NULL,
    track         TEXT NOT NULL,
    dry_run       BOOLEAN NOT NULL DEFAULT FALSE,
    question_ids  JSONB NOT NULL,
    option_orders JSONB NOT NULL,
    answers       JSONB NOT NULL,
    started_at    TEXT NOT NULL,
    deadline_at   TEXT NOT NULL,
    submitted_at  TEXT,
    status        TEXT NOT NULL DEFAULT 'open',
    correct       INTEGER,
    score         INTEGER,
    time_ms       BIGINT,
    PRIMARY KEY (user_id, round)
  )`,
  `CREATE INDEX IF NOT EXISTS aiq_warmup_round ON aiq_warmup_attempt (round, track, status)`,
  `CREATE TABLE IF NOT EXISTS aiq_email_log (
    user_id TEXT NOT NULL,
    kind    TEXT NOT NULL,
    status  TEXT NOT NULL,
    at      TEXT NOT NULL,
    PRIMARY KEY (user_id, kind)
  )`,
  `CREATE TABLE IF NOT EXISTS aiq_ambassador (
    user_id     TEXT PRIMARY KEY,
    status      TEXT NOT NULL DEFAULT 'pending',
    friends     INTEGER NOT NULL DEFAULT 0,
    note        TEXT NOT NULL DEFAULT '',
    applied_at  TEXT NOT NULL,
    decided_at  TEXT
  )`,
  `ALTER TABLE aiq_registration ADD COLUMN IF NOT EXISTS email_opt_out BOOLEAN NOT NULL DEFAULT FALSE`,
  // Phase 3: extra time, integrity flag reasons, test-day help requests.
  `ALTER TABLE aiq_registration ADD COLUMN IF NOT EXISTS extra_minutes INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE aiq_attempt ADD COLUMN IF NOT EXISTS flag_reasons TEXT NOT NULL DEFAULT ''`,
  `CREATE TABLE IF NOT EXISTS aiq_help (
    id       TEXT PRIMARY KEY,
    user_id  TEXT NOT NULL,
    category TEXT NOT NULL,
    message  TEXT NOT NULL,
    status   TEXT NOT NULL DEFAULT 'open',
    at       TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS aiq_help_status ON aiq_help (status, at)`,
  // Phase 4: results-day aggregates and the opt-in public result page.
  `CREATE TABLE IF NOT EXISTS aiq_track_stats (
    track       TEXT PRIMARY KEY,
    stats       JSONB NOT NULL,
    computed_at TEXT NOT NULL
  )`,
  `ALTER TABLE aiq_registration ADD COLUMN IF NOT EXISTS result_public BOOLEAN NOT NULL DEFAULT FALSE`,
];

let migrated: Promise<void> | null = null;

/**
 * Local development without PostgreSQL: AIQ_PGLITE=1 keeps the aiq_* tables in
 * an in-process PGlite under data/aiq-pglite. Never used when DATABASE_URL is
 * set, and PGlite is a dev dependency, so production cannot reach this.
 */
export async function useLocalPgliteIfAsked(): Promise<boolean> {
  if (process.env.AIQ_PGLITE !== '1' || process.env.DATABASE_URL || override) return false;
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { PGlite } = require('@electric-sql/pglite');
  const path = require('path');
  const pg = new PGlite(path.join(__dirname, '..', '..', 'data', 'aiq-pglite'));
  setAiqDb((text, params) => pg.query(text, params));
  console.log('🧪 [AIQ] using local PGlite (AIQ_PGLITE=1)');
  return true;
}

/** Idempotent; safe on every boot. CockroachDB-compatible (no SERIAL, no extensions). */
export function runAiqMigrations(): Promise<void> {
  if (!migrated) {
    migrated = (async () => {
      for (const sql of STATEMENTS) await raw(sql);
    })().catch((err) => {
      migrated = null;
      throw err;
    });
  }
  return migrated;
}

/** Query that first makes sure the tables exist (heals a boot that ran while the database was down). */
export const aq: AiqQuery = async (text, params = []) => {
  await runAiqMigrations();
  return raw(text, params);
};

import { getPool } from '../db/client';

/**
 * Company Readiness Programme ("prep portal", prep.tieedu.in) — database access.
 * Plan: HACKWITHINFY_CAMPUS_PLAN.md §16–§19.
 *
 * Every table is PostgreSQL only (`pp_*`), the same contract as Campus Track
 * (`trk_*`): no JSON-store fallback, a plain 503 when the database is down.
 * The query function can be swapped in tests (an in-process PGlite), so the
 * checks exercise the real SQL.
 *
 * Nothing here is named after a company: HackWithInfy is just the first row
 * in pp_programme (§19).
 */

export type PpQuery = (text: string, params?: any[]) => Promise<{ rows: any[] }>;

let override: PpQuery | null = null;

/** Tests only: route every query to another engine. */
export function setPpDb(q: PpQuery | null): void {
  override = q;
  migrated = null;
}

export const pq: PpQuery = (text, params = []) => (override ? override(text, params) : (getPool().query(text, params) as any));

export const PP_DB_ERROR = 'The prep portal is temporarily unavailable (database not reachable). Please try again in a minute.';

export function isPpConnectionFailure(err: any): boolean {
  const msg = String(err?.message || '');
  const code = String(err?.code || '');
  return /DATABASE_URL is not set|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|Connection terminated|timeout exceeded|getaddrinfo/i.test(msg) || ['ECONNREFUSED', '57P01', '08006', '08001'].includes(code);
}

const STATEMENTS: string[] = [
  // A programme = one company hiring track for one season (§19.1). All shape is data.
  `CREATE TABLE IF NOT EXISTS pp_programme (
    id           TEXT PRIMARY KEY,
    slug         TEXT NOT NULL UNIQUE,
    company      TEXT NOT NULL,
    name         TEXT NOT NULL,
    tagline      TEXT NOT NULL DEFAULT '',
    status       TEXT NOT NULL DEFAULT 'draft',
    config       JSONB NOT NULL DEFAULT '{}',
    landing      JSONB NOT NULL DEFAULT '{}',
    disclaimer   TEXT NOT NULL DEFAULT '',
    copied_from  TEXT,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
  )`,
  // Shared content library (§19.4): lessons, problems, quizzes, videos.
  `CREATE TABLE IF NOT EXISTS pp_item (
    id          TEXT PRIMARY KEY,
    kind        TEXT NOT NULL,
    title       TEXT NOT NULL,
    body_md     TEXT NOT NULL DEFAULT '',
    video_url   TEXT NOT NULL DEFAULT '',
    data        JSONB NOT NULL DEFAULT '{}',
    skills      JSONB NOT NULL DEFAULT '[]',
    minutes     INT NOT NULL DEFAULT 0,
    locked_to   TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
  )`,
  // A programme's syllabus links to library items (no copies).
  `CREATE TABLE IF NOT EXISTS pp_syllabus (
    programme_id TEXT NOT NULL,
    item_id      TEXT NOT NULL,
    week         INT NOT NULL DEFAULT 0,
    tier         TEXT NOT NULL DEFAULT '*',
    role         TEXT NOT NULL DEFAULT '*',
    position     INT NOT NULL DEFAULT 0,
    addon        TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (programme_id, item_id)
  )`,
  `CREATE INDEX IF NOT EXISTS pp_syllabus_week ON pp_syllabus (programme_id, week, position)`,
  // Cohort = a college season contract, the TiEEdu Direct batch, or a demo.
  `CREATE TABLE IF NOT EXISTS pp_cohort (
    id            TEXT PRIMARY KEY,
    programme_id  TEXT NOT NULL,
    kind          TEXT NOT NULL,
    college_id    TEXT NOT NULL DEFAULT '',
    name          TEXT NOT NULL,
    starts_on     TEXT NOT NULL,
    ends_on       TEXT NOT NULL,
    seats         INT NOT NULL DEFAULT 0,
    plan_id       TEXT NOT NULL DEFAULT '',
    addons        JSONB NOT NULL DEFAULT '[]',
    addon_scope   TEXT NOT NULL DEFAULT 'qualifiers',
    fee_paise     BIGINT NOT NULL DEFAULT 0,
    paid_paise    BIGINT NOT NULL DEFAULT 0,
    target        JSONB NOT NULL DEFAULT '{}',
    status        TEXT NOT NULL DEFAULT 'active',
    created_at    TEXT NOT NULL
  )`,
  // Separate accounts: prep.tieedu.in has its own login (§17.1).
  `CREATE TABLE IF NOT EXISTS pp_account (
    id                 TEXT PRIMARY KEY,
    email              TEXT NOT NULL UNIQUE,
    name               TEXT NOT NULL,
    roll_no            TEXT NOT NULL DEFAULT '',
    branch             TEXT NOT NULL DEFAULT '',
    phone              TEXT NOT NULL DEFAULT '',
    college_id         TEXT NOT NULL DEFAULT '',
    password_hash      TEXT NOT NULL DEFAULT '',
    invite_hash        TEXT NOT NULL DEFAULT '',
    invite_expires     TEXT NOT NULL DEFAULT '',
    status             TEXT NOT NULL DEFAULT 'active',
    token_version      INT NOT NULL DEFAULT 0,
    terms_accepted_at  TEXT NOT NULL DEFAULT '',
    created_at         TEXT NOT NULL,
    last_login_at      TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS pp_member (
    cohort_id      TEXT NOT NULL,
    account_id     TEXT NOT NULL,
    programme_id   TEXT NOT NULL,
    tier           TEXT NOT NULL DEFAULT '',
    role_key       TEXT NOT NULL DEFAULT '',
    registered_ext TEXT NOT NULL DEFAULT '',
    joined_at      TEXT NOT NULL,
    removed_at     TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (cohort_id, account_id)
  )`,
  `CREATE INDEX IF NOT EXISTS pp_member_account ON pp_member (account_id)`,
  // Who may see a programme (§17.2). One row per source.
  `CREATE TABLE IF NOT EXISTS pp_entitlement (
    id            TEXT PRIMARY KEY,
    account_id    TEXT NOT NULL,
    programme_id  TEXT NOT NULL,
    source        TEXT NOT NULL,
    ref_id        TEXT NOT NULL DEFAULT '',
    addons        JSONB NOT NULL DEFAULT '[]',
    valid_from    TEXT NOT NULL,
    valid_until   TEXT NOT NULL,
    revoked_at    TEXT NOT NULL DEFAULT '',
    created_at    TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS pp_ent_account ON pp_entitlement (account_id, programme_id)`,
  `CREATE TABLE IF NOT EXISTS pp_session (
    id          TEXT PRIMARY KEY,
    account_id  TEXT NOT NULL,
    device      TEXT NOT NULL DEFAULT '',
    ip_hash     TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL,
    last_seen   TEXT NOT NULL,
    revoked_at  TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS pp_session_account ON pp_session (account_id)`,
  `CREATE TABLE IF NOT EXISTS pp_progress (
    account_id   TEXT NOT NULL,
    item_id      TEXT NOT NULL,
    programme_id TEXT NOT NULL,
    status       TEXT NOT NULL DEFAULT 'done',
    score        INT,
    at           TEXT NOT NULL,
    PRIMARY KEY (account_id, item_id)
  )`,
  // Tests run on exam.tieedu.in; this is the schedule + the link to the exam.
  `CREATE TABLE IF NOT EXISTS pp_test (
    id             TEXT PRIMARY KEY,
    programme_id   TEXT NOT NULL,
    cohort_id      TEXT NOT NULL DEFAULT '',
    title          TEXT NOT NULL,
    kind           TEXT NOT NULL,
    week           INT NOT NULL DEFAULT 0,
    exam_ref       TEXT NOT NULL DEFAULT '',
    provider_code  TEXT NOT NULL DEFAULT 'tieedu_exam',
    opens_at       TEXT NOT NULL DEFAULT '',
    closes_at      TEXT NOT NULL DEFAULT '',
    addon          TEXT NOT NULL DEFAULT '',
    created_at     TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS pp_result (
    test_id      TEXT NOT NULL,
    account_id   TEXT NOT NULL,
    provider_attempt_id TEXT NOT NULL DEFAULT '',
    score        DOUBLE PRECISION,
    max_score    DOUBLE PRECISION,
    pct          INT NOT NULL,
    flagged      BOOLEAN NOT NULL DEFAULT FALSE,
    source       TEXT NOT NULL DEFAULT 'exam',
    at           TEXT NOT NULL,
    PRIMARY KEY (test_id, account_id)
  )`,
  // Pricing (§18): plans and add-ons, set by the owner, never in code.
  `CREATE TABLE IF NOT EXISTS pp_plan (
    id             TEXT PRIMARY KEY,
    programme_id   TEXT NOT NULL,
    audience       TEXT NOT NULL,
    kind           TEXT NOT NULL DEFAULT 'plan',
    key            TEXT NOT NULL,
    name           TEXT NOT NULL,
    blurb          TEXT NOT NULL DEFAULT '',
    features       JSONB NOT NULL DEFAULT '[]',
    price_paise    BIGINT NOT NULL DEFAULT 0,
    validity_days  INT NOT NULL DEFAULT 0,
    min_seats      INT NOT NULL DEFAULT 0,
    volume         JSONB NOT NULL DEFAULT '[]',
    public_price   BOOLEAN NOT NULL DEFAULT TRUE,
    active         BOOLEAN NOT NULL DEFAULT TRUE,
    position       INT NOT NULL DEFAULT 0,
    updated_at     TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS pp_purchase (
    id              TEXT PRIMARY KEY,
    account_id      TEXT NOT NULL DEFAULT '',
    email           TEXT NOT NULL,
    name            TEXT NOT NULL DEFAULT '',
    phone           TEXT NOT NULL DEFAULT '',
    programme_id    TEXT NOT NULL,
    plan_id         TEXT NOT NULL,
    addon_ids       JSONB NOT NULL DEFAULT '[]',
    lines           JSONB NOT NULL DEFAULT '[]',
    amount_paise    BIGINT NOT NULL,
    gateway         TEXT NOT NULL DEFAULT 'razorpay',
    order_id        TEXT NOT NULL DEFAULT '',
    payment_id      TEXT NOT NULL DEFAULT '',
    status          TEXT NOT NULL DEFAULT 'created',
    created_at      TEXT NOT NULL,
    paid_at         TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS pp_lead (
    id            TEXT PRIMARY KEY,
    programme_id  TEXT NOT NULL DEFAULT '',
    college       TEXT NOT NULL,
    contact_name  TEXT NOT NULL,
    email         TEXT NOT NULL,
    phone         TEXT NOT NULL DEFAULT '',
    city          TEXT NOT NULL DEFAULT '',
    students      INT NOT NULL DEFAULT 0,
    message       TEXT NOT NULL DEFAULT '',
    stage         TEXT NOT NULL DEFAULT 'new',
    notes         TEXT NOT NULL DEFAULT '',
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
  )`,
  // Every content view, with its watermark code (§17.4 leak tracing + scraping).
  `CREATE TABLE IF NOT EXISTS pp_view (
    id          TEXT PRIMARY KEY,
    account_id  TEXT NOT NULL,
    item_id     TEXT NOT NULL,
    wm          TEXT NOT NULL,
    at          TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS pp_view_account ON pp_view (account_id, at)`,
  `CREATE INDEX IF NOT EXISTS pp_view_wm ON pp_view (wm)`,
  `CREATE TABLE IF NOT EXISTS pp_flag (
    id          TEXT PRIMARY KEY,
    account_id  TEXT NOT NULL,
    kind        TEXT NOT NULL,
    detail      JSONB NOT NULL DEFAULT '{}',
    at          TEXT NOT NULL,
    resolved_at TEXT NOT NULL DEFAULT '',
    resolved_by TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS pp_doubt (
    id          TEXT PRIMARY KEY,
    account_id  TEXT NOT NULL,
    programme_id TEXT NOT NULL,
    item_id     TEXT NOT NULL DEFAULT '',
    question    TEXT NOT NULL,
    answer      TEXT NOT NULL DEFAULT '',
    answered_by TEXT NOT NULL DEFAULT '',
    at          TEXT NOT NULL,
    answered_at TEXT NOT NULL DEFAULT ''
  )`,
  // Redesign (2026-12-10): student profile + photo, problem-wise test detail.
  `ALTER TABLE pp_account ADD COLUMN IF NOT EXISTS photo TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE pp_account ADD COLUMN IF NOT EXISTS photo_updated_at TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE pp_account ADD COLUMN IF NOT EXISTS linkedin TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE pp_account ADD COLUMN IF NOT EXISTS github TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE pp_account ADD COLUMN IF NOT EXISTS code_lang TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE pp_result ADD COLUMN IF NOT EXISTS detail JSONB NOT NULL DEFAULT '{}'`,
  `CREATE TABLE IF NOT EXISTS pp_audit (
    id         TEXT PRIMARY KEY,
    actor      TEXT NOT NULL,
    action     TEXT NOT NULL,
    entity     TEXT NOT NULL DEFAULT '',
    entity_id  TEXT NOT NULL DEFAULT '',
    detail     JSONB NOT NULL DEFAULT '{}',
    at         TEXT NOT NULL
  )`,
];

let migrated: Promise<void> | null = null;

/** Idempotent; safe on every boot. CockroachDB-compatible (no SERIAL, no extensions). */
export function runPpMigrations(): Promise<void> {
  if (!migrated) {
    migrated = (async () => {
      for (const sql of STATEMENTS) await pq(sql);
    })().catch((err) => {
      migrated = null;
      throw err;
    });
  }
  return migrated;
}

/** Query that first makes sure the pp_* tables exist (heals a slow boot). */
export const q: PpQuery = async (text, params = []) => {
  await runPpMigrations();
  return pq(text, params);
};

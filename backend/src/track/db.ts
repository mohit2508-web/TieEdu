import { getPool } from '../db/client';

/**
 * Campus Track — database access (CAMPUS_TRACK_PLAN.md §7).
 *
 * Every Campus Track table is PostgreSQL/CockroachDB only (`trk_*`), the same
 * contract as `school_*` and `placement_*`: no JSON-store fallback, a plain 503
 * when the database is down. The query function can be swapped in tests (an
 * in-process PGlite), so the live checks exercise the real SQL.
 */

export type TrackQuery = (text: string, params?: any[]) => Promise<{ rows: any[] }>;

let override: TrackQuery | null = null;

/** Tests only: route every Campus Track query to another engine. */
export function setTrackDb(q: TrackQuery | null): void {
  override = q;
}

export const tq: TrackQuery = (text, params = []) =>
  override ? override(text, params) : (getPool().query(text, params) as any);

export const TRACK_PG_ERROR =
  'Campus Track is temporarily unavailable (database not reachable). Please try again in a minute.';

export function isTrackConnectionFailure(err: any): boolean {
  const msg = String(err?.message || '');
  const code = String(err?.code || '');
  return (
    /DATABASE_URL is not set|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|Connection terminated|timeout exceeded|getaddrinfo/i.test(msg) ||
    code === 'ECONNREFUSED' ||
    code === '57P01' ||
    code === '08006' ||
    code === '08001'
  );
}

const STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS trk_org (
    id          TEXT PRIMARY KEY,
    slug        TEXT NOT NULL UNIQUE,
    name        TEXT NOT NULL,
    short_name  TEXT NOT NULL DEFAULT '',
    type        TEXT NOT NULL DEFAULT 'college',
    logo_url    TEXT NOT NULL DEFAULT '',
    theme_color TEXT NOT NULL DEFAULT '#1F6F5C',
    labels      JSONB NOT NULL DEFAULT '{}',
    status      TEXT NOT NULL DEFAULT 'active',
    created_at  TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS trk_programme (
    id          TEXT PRIMARY KEY,
    org_id      TEXT NOT NULL REFERENCES trk_org(id),
    name        TEXT NOT NULL,
    starts_on   TEXT NOT NULL DEFAULT '',
    ends_on     TEXT NOT NULL DEFAULT '',
    weights     JSONB NOT NULL DEFAULT '{}',
    thresholds  JSONB NOT NULL DEFAULT '{}',
    status      TEXT NOT NULL DEFAULT 'active',
    created_at  TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS trk_member (
    id               TEXT PRIMARY KEY,
    org_id           TEXT NOT NULL REFERENCES trk_org(id),
    user_id          TEXT NOT NULL,
    role             TEXT NOT NULL,
    name             TEXT NOT NULL,
    email            TEXT NOT NULL,
    phone            TEXT NOT NULL DEFAULT '',
    roll_no          TEXT NOT NULL DEFAULT '',
    branch           TEXT NOT NULL DEFAULT '',
    section          TEXT NOT NULL DEFAULT '',
    year             TEXT NOT NULL DEFAULT '',
    parent1_name     TEXT NOT NULL DEFAULT '',
    parent1_relation TEXT NOT NULL DEFAULT '',
    parent1_phone    TEXT NOT NULL DEFAULT '',
    parent2_name     TEXT NOT NULL DEFAULT '',
    parent2_relation TEXT NOT NULL DEFAULT '',
    parent2_phone    TEXT NOT NULL DEFAULT '',
    status           TEXT NOT NULL DEFAULT 'active',
    invite_sent_at   TEXT,
    activated_at     TEXT,
    created_at       TEXT NOT NULL,
    UNIQUE (org_id, email)
  )`,
  `CREATE INDEX IF NOT EXISTS trk_member_user ON trk_member (user_id)`,
  `CREATE TABLE IF NOT EXISTS trk_batch (
    id           TEXT PRIMARY KEY,
    org_id       TEXT NOT NULL REFERENCES trk_org(id),
    programme_id TEXT NOT NULL,
    name         TEXT NOT NULL,
    status       TEXT NOT NULL DEFAULT 'active',
    created_at   TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS trk_batch_trainer (
    id        TEXT PRIMARY KEY,
    org_id    TEXT NOT NULL,
    batch_id  TEXT NOT NULL,
    member_id TEXT NOT NULL,
    from_at   TEXT NOT NULL,
    to_at     TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS trk_batch_trainer_org ON trk_batch_trainer (org_id)`,
  `CREATE TABLE IF NOT EXISTS trk_batch_student (
    id        TEXT PRIMARY KEY,
    org_id    TEXT NOT NULL,
    batch_id  TEXT NOT NULL,
    member_id TEXT NOT NULL,
    from_at   TEXT NOT NULL,
    to_at     TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS trk_batch_student_org ON trk_batch_student (org_id)`,
  `CREATE TABLE IF NOT EXISTS trk_session (
    id         TEXT PRIMARY KEY,
    org_id     TEXT NOT NULL,
    batch_id   TEXT NOT NULL,
    date       TEXT NOT NULL,
    topic      TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS trk_session_org ON trk_session (org_id, date)`,
  `CREATE TABLE IF NOT EXISTS trk_attendance (
    org_id        TEXT NOT NULL,
    session_id    TEXT NOT NULL,
    member_id     TEXT NOT NULL,
    status        TEXT NOT NULL,
    attentiveness INT,
    reason_code   TEXT NOT NULL DEFAULT '',
    reason_text   TEXT NOT NULL DEFAULT '',
    marked_by     TEXT NOT NULL,
    marked_at     TEXT NOT NULL,
    PRIMARY KEY (session_id, member_id)
  )`,
  `CREATE INDEX IF NOT EXISTS trk_attendance_org ON trk_attendance (org_id)`,
  `CREATE TABLE IF NOT EXISTS trk_test (
    id           TEXT PRIMARY KEY,
    org_id       TEXT NOT NULL,
    programme_id TEXT NOT NULL,
    batch_id     TEXT,
    kind         TEXT NOT NULL,
    title        TEXT NOT NULL,
    company_tag  TEXT NOT NULL DEFAULT '',
    date         TEXT NOT NULL,
    max_marks    FLOAT8 NOT NULL,
    pass_pct     FLOAT8 NOT NULL DEFAULT 40,
    created_by   TEXT NOT NULL,
    created_at   TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS trk_test_org ON trk_test (org_id, date)`,
  `CREATE TABLE IF NOT EXISTS trk_score (
    org_id        TEXT NOT NULL,
    test_id       TEXT NOT NULL,
    member_id     TEXT NOT NULL,
    marks         FLOAT8,
    attempted     BOOLEAN NOT NULL DEFAULT TRUE,
    attentiveness INT,
    entered_by    TEXT NOT NULL,
    entered_at    TEXT NOT NULL,
    PRIMARY KEY (test_id, member_id)
  )`,
  `CREATE INDEX IF NOT EXISTS trk_score_org ON trk_score (org_id)`,
  `CREATE TABLE IF NOT EXISTS trk_call (
    id                 TEXT PRIMARY KEY,
    org_id             TEXT NOT NULL,
    student_id         TEXT NOT NULL,
    caller_id          TEXT NOT NULL,
    spoke_to           TEXT NOT NULL DEFAULT 'student',
    started_at         TEXT NOT NULL,
    duration_min       FLOAT8,
    outcome            TEXT NOT NULL DEFAULT '',
    reason_code        TEXT NOT NULL DEFAULT '',
    notes              TEXT NOT NULL DEFAULT '',
    follow_up_on       TEXT,
    follow_up_done_at  TEXT,
    visible_to_student BOOLEAN NOT NULL DEFAULT TRUE,
    status             TEXT NOT NULL DEFAULT 'pending_notes',
    updated_at         TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS trk_call_org ON trk_call (org_id)`,
  `CREATE TABLE IF NOT EXISTS trk_note (
    id                 TEXT PRIMARY KEY,
    org_id             TEXT NOT NULL,
    student_id         TEXT NOT NULL,
    author_id          TEXT NOT NULL,
    kind               TEXT NOT NULL DEFAULT 'general',
    text               TEXT NOT NULL,
    visible_to_student BOOLEAN NOT NULL DEFAULT FALSE,
    created_at         TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS trk_note_org ON trk_note (org_id)`,
  `CREATE TABLE IF NOT EXISTS trk_audit (
    id          TEXT PRIMARY KEY,
    org_id      TEXT NOT NULL,
    actor_user  TEXT NOT NULL,
    actor_name  TEXT NOT NULL DEFAULT '',
    action      TEXT NOT NULL,
    entity      TEXT NOT NULL DEFAULT '',
    entity_id   TEXT NOT NULL DEFAULT '',
    detail      JSONB NOT NULL DEFAULT '{}',
    at          TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS trk_audit_org ON trk_audit (org_id, at)`,
];

let migrated: Promise<void> | null = null;

/** Idempotent; safe on every boot. CockroachDB-compatible (no SERIAL, no extensions). */
export function runTrackMigrations(): Promise<void> {
  if (!migrated) {
    migrated = (async () => {
      for (const sql of STATEMENTS) await tq(sql);
    })().catch((err) => {
      migrated = null;
      throw err;
    });
  }
  return migrated;
}

/**
 * Query that first makes sure the trk_* tables exist. Boot runs the migration
 * too, but if the database was slow or unreachable at that moment the tables
 * would never be created and every request would fail; this heals that on the
 * first request instead. After the first success it is a resolved promise.
 */
export const tqReady: TrackQuery = async (text, params = []) => {
  await runTrackMigrations();
  return tq(text, params);
};

/** Tests only. */
export function __resetTrackMigrations(): void {
  migrated = null;
}

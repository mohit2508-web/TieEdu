import type { Db } from './db';
import { ACCESS_SCOPES, ORG_MEMBER_ROLES, ORG_TYPES, STAFF_ROLES } from '../auth/permissions';
import { ORG_STATUSES } from '../auth/rules';
import { GENESIS_HASH } from '../audit/ledger';

/**
 * TiEEdu Exam schema (TIEEDU_EXAM_PORTAL_PLAN.md §8.3), in its OWN database.
 *
 * Numbered migrations, each applied once and recorded in ex_schema_migration.
 * Ids are generated in the app (UUIDs), so the SQL runs unchanged on
 * PostgreSQL 16 in production and on PGlite in the tests.
 */

const list = (xs: readonly string[]) => xs.map((x) => `'${x}'`).join(',');

export interface Migration { version: number; name: string; sql: string }

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'e0_foundations',
    sql: `
CREATE TABLE ex_staff (
  staff_id           TEXT PRIMARY KEY,
  email              TEXT NOT NULL UNIQUE,
  name               TEXT NOT NULL,
  password_hash      TEXT,
  totp_secret_enc    TEXT,
  totp_enabled       BOOLEAN NOT NULL DEFAULT FALSE,
  totp_last_counter  BIGINT,
  recovery_codes     JSONB NOT NULL DEFAULT '[]',
  status             TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','disabled')),
  created_by         TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at      TIMESTAMPTZ
);

CREATE TABLE ex_staff_role (
  staff_id     TEXT NOT NULL REFERENCES ex_staff(staff_id),
  role         TEXT NOT NULL CHECK (role IN (${list(STAFF_ROLES)})),
  status       TEXT NOT NULL CHECK (status IN ('pending','active','rejected','revoked')),
  granted_by   TEXT,
  approved_by  TEXT,
  approved_at  TIMESTAMPTZ,
  revoked_by   TEXT,
  revoked_at   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (staff_id, role)
);

CREATE TABLE ex_staff_invite (
  token_hash  TEXT PRIMARY KEY,
  staff_id    TEXT NOT NULL REFERENCES ex_staff(staff_id),
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_by  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ex_session (
  session_hash  TEXT PRIMARY KEY,
  realm         TEXT NOT NULL CHECK (realm IN ('staff','candidate')),
  subject_id    TEXT NOT NULL,
  stage         TEXT NOT NULL CHECK (stage IN ('2fa_enroll','2fa_verify','full')),
  ip            TEXT,
  user_agent    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at    TIMESTAMPTZ NOT NULL,
  revoked_at    TIMESTAMPTZ
);
CREATE INDEX ex_session_subject_idx ON ex_session(realm, subject_id);

CREATE TABLE ex_login_attempt (
  attempt_id  TEXT PRIMARY KEY,
  realm       TEXT NOT NULL,
  email       TEXT NOT NULL,
  ip          TEXT NOT NULL,
  ok          BOOLEAN NOT NULL,
  at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ex_login_attempt_email_idx ON ex_login_attempt(realm, email, at);
CREATE INDEX ex_login_attempt_ip_idx ON ex_login_attempt(ip, at);

CREATE TABLE ex_candidate (
  candidate_id    TEXT PRIMARY KEY,
  exam_id         TEXT NOT NULL UNIQUE,
  email           TEXT NOT NULL UNIQUE,
  phone           TEXT,
  name            TEXT NOT NULL,
  password_hash   TEXT NOT NULL,
  tieedu_user_id  TEXT UNIQUE,
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at   TIMESTAMPTZ
);

CREATE TABLE ex_org (
  org_id         TEXT PRIMARY KEY,
  slug           TEXT NOT NULL UNIQUE,
  name           TEXT NOT NULL,
  type           TEXT NOT NULL CHECK (type IN (${list(ORG_TYPES)})),
  domain         TEXT,
  status         TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (${list(ORG_STATUSES)})),
  kyc            JSONB NOT NULL DEFAULT '{}',
  status_reason  TEXT,
  created_by     TEXT,
  submitted_by   TEXT,
  submitted_at   TIMESTAMPTZ,
  verified_by    TEXT,
  verified_at    TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ex_org_member (
  member_id   TEXT PRIMARY KEY,
  org_id      TEXT NOT NULL REFERENCES ex_org(org_id),
  email       TEXT NOT NULL,
  name        TEXT NOT NULL DEFAULT '',
  role        TEXT NOT NULL CHECK (role IN (${list(ORG_MEMBER_ROLES)})),
  status      TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','removed')),
  added_by    TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, email)
);

CREATE TABLE ex_access_grant (
  grant_id      TEXT PRIMARY KEY,
  staff_id      TEXT NOT NULL REFERENCES ex_staff(staff_id),
  org_id        TEXT NOT NULL REFERENCES ex_org(org_id),
  scope         TEXT NOT NULL CHECK (scope IN (${list(ACCESS_SCOPES)})),
  reason        TEXT NOT NULL,
  days          INT NOT NULL,
  status        TEXT NOT NULL CHECK (status IN ('pending','active','rejected','revoked','expired')),
  requested_by  TEXT NOT NULL,
  decided_by    TEXT,
  decided_at    TIMESTAMPTZ,
  starts_at     TIMESTAMPTZ,
  expires_at    TIMESTAMPTZ,
  revoked_by    TEXT,
  revoked_at    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ex_access_grant_staff_idx ON ex_access_grant(staff_id, status);

CREATE TABLE ex_task (
  task_id           TEXT PRIMARY KEY,
  kind              TEXT NOT NULL,
  title             TEXT NOT NULL,
  ref_type          TEXT,
  ref_id            TEXT,
  assignee_role     TEXT NOT NULL,
  due_at            TIMESTAMPTZ NOT NULL,
  escalation_level  INT NOT NULL DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','cancelled')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at         TIMESTAMPTZ,
  closed_by         TEXT
);
CREATE INDEX ex_task_open_idx ON ex_task(status, due_at);
CREATE INDEX ex_task_ref_idx ON ex_task(ref_type, ref_id);

-- Append-only, hash-chained audit log (§5). The head row serialises writers.
CREATE TABLE ex_audit_head (
  id    INT PRIMARY KEY CHECK (id = 1),
  seq   BIGINT NOT NULL,
  hash  TEXT NOT NULL
);
INSERT INTO ex_audit_head (id, seq, hash) VALUES (1, 0, '${GENESIS_HASH}');

CREATE TABLE ex_audit (
  seq          BIGINT PRIMARY KEY,
  at           TEXT NOT NULL,
  actor_type   TEXT NOT NULL,
  actor_id     TEXT,
  action       TEXT NOT NULL,
  target_type  TEXT,
  target_id    TEXT,
  detail       JSONB NOT NULL DEFAULT '{}',
  ip           TEXT,
  prev_hash    TEXT NOT NULL,
  hash         TEXT NOT NULL UNIQUE
);
CREATE INDEX ex_audit_target_idx ON ex_audit(target_type, target_id);
CREATE INDEX ex_audit_actor_idx ON ex_audit(actor_type, actor_id);

-- Nobody edits or deletes history, not even the app's own database user.
CREATE FUNCTION ex_audit_block_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ex_audit is append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER ex_audit_no_update BEFORE UPDATE OR DELETE ON ex_audit FOR EACH ROW EXECUTE FUNCTION ex_audit_block_change();
CREATE TRIGGER ex_audit_no_truncate BEFORE TRUNCATE ON ex_audit FOR EACH STATEMENT EXECUTE FUNCTION ex_audit_block_change();

-- TiEEdu itself is one organisation on its own portal (§3.1).
INSERT INTO ex_org (org_id, slug, name, type, status, created_by, verified_by, verified_at)
VALUES ('org-tieedu', 'tieedu', 'TiEEdu', 'tieedu', 'verified', 'system', 'system', NOW());
`,
  },
];

export async function migrate(db: Db, log: (m: string) => void = () => {}): Promise<number[]> {
  await db.exec(`CREATE TABLE IF NOT EXISTS ex_schema_migration (
    version INT PRIMARY KEY, name TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW());`);
  const done = new Set((await db.query<{ version: number }>('SELECT version FROM ex_schema_migration')).rows.map((r) => Number(r.version)));
  const applied: number[] = [];
  for (const m of MIGRATIONS) {
    if (done.has(m.version)) continue;
    log(`applying ${m.version} ${m.name}`);
    await db.exec(`BEGIN;\n${m.sql}\nINSERT INTO ex_schema_migration (version, name) VALUES (${m.version}, '${m.name}');\nCOMMIT;`);
    applied.push(m.version);
  }
  return applied;
}

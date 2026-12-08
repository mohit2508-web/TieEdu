import type { Db } from './db';
import { ACCESS_SCOPES, ORG_MEMBER_ROLES, ORG_TYPES, STAFF_ROLES } from '../auth/permissions';
import { ORG_STATUSES } from '../auth/rules';
import { GENESIS_HASH } from '../audit/ledger';
import { ITEM_KINDS } from '../content/rules';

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
  {
    version: 2,
    name: 'e1_content_engine',
    sql: `
-- A question bank belongs to one organisation. TiEEdu banks marked
-- is_library can be used by every organisation's blueprints (§4.4).
CREATE TABLE ex_bank (
  bank_id      TEXT PRIMARY KEY,
  org_id       TEXT NOT NULL REFERENCES ex_org(org_id),
  name         TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  code_prefix  TEXT NOT NULL UNIQUE,
  next_seq     INT NOT NULL DEFAULT 1,
  topics       JSONB NOT NULL DEFAULT '[]',
  is_library   BOOLEAN NOT NULL DEFAULT FALSE,
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_by   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ex_bank_org_idx ON ex_bank(org_id);

-- Reading passages; the text is encrypted like questions.
CREATE TABLE ex_passage (
  passage_id  TEXT PRIMARY KEY,
  bank_id     TEXT NOT NULL REFERENCES ex_bank(bank_id),
  title       TEXT NOT NULL,
  body_enc    TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','retired')),
  created_by  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- The working copy's searchable fields; the question itself lives in versions.
CREATE TABLE ex_item (
  item_id           TEXT PRIMARY KEY,
  bank_id           TEXT NOT NULL REFERENCES ex_bank(bank_id),
  code              TEXT NOT NULL UNIQUE,
  topic             TEXT NOT NULL,
  difficulty        TEXT NOT NULL CHECK (difficulty IN ('easy','medium','hard')),
  kind              TEXT NOT NULL CHECK (kind IN ('mcq_single','mcq_multi','numeric','fill','coding','sql')),
  passage_id        TEXT REFERENCES ex_passage(passage_id),
  status            TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','returned','approved','retired')),
  current_version   INT NOT NULL DEFAULT 1,
  approved_version  INT,
  author_id         TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ex_item_bank_idx ON ex_item(bank_id, status);

-- Every version is kept. A published assessment pins exact versions, so a
-- later edit never changes a paper that candidates already took.
CREATE TABLE ex_item_version (
  item_id       TEXT NOT NULL REFERENCES ex_item(item_id),
  version       INT NOT NULL,
  topic         TEXT NOT NULL,
  difficulty    TEXT NOT NULL,
  kind          TEXT NOT NULL,
  passage_id    TEXT,
  content_enc   TEXT NOT NULL,
  content_hash  TEXT NOT NULL,
  created_by    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  submitted_at  TIMESTAMPTZ,
  PRIMARY KEY (item_id, version)
);

CREATE TABLE ex_item_review (
  review_id     TEXT PRIMARY KEY,
  item_id       TEXT NOT NULL REFERENCES ex_item(item_id),
  version       INT NOT NULL,
  reviewer_id   TEXT NOT NULL,
  blind_answer  JSONB,
  blind_match   BOOLEAN,
  decision      TEXT NOT NULL CHECK (decision IN ('approve','return')),
  comment       TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ex_item_review_item_idx ON ex_item_review(item_id);

CREATE TABLE ex_assessment (
  assessment_id         TEXT PRIMARY KEY,
  org_id                TEXT NOT NULL REFERENCES ex_org(org_id),
  title                 TEXT NOT NULL,
  description           TEXT NOT NULL DEFAULT '',
  spec                  JSONB NOT NULL,
  status                TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending_publish','archived')),
  latest_version        INT,
  publish_requested_by  TEXT,
  publish_requested_at  TIMESTAMPTZ,
  publish_note          TEXT,
  created_by            TEXT,
  updated_by            TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ex_assessment_org_idx ON ex_assessment(org_id);

-- What E2 delivers: the blueprint plus the exact item versions in its pool.
CREATE TABLE ex_assessment_version (
  assessment_id  TEXT NOT NULL REFERENCES ex_assessment(assessment_id),
  version        INT NOT NULL,
  spec           JSONB NOT NULL,
  pool           JSONB NOT NULL,
  checks         JSONB NOT NULL,
  spec_hash      TEXT NOT NULL,
  requested_by   TEXT NOT NULL,
  approved_by    TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (assessment_id, version)
);

CREATE TABLE ex_item_stat (
  item_id         TEXT NOT NULL REFERENCES ex_item(item_id),
  version         INT NOT NULL,
  n               INT NOT NULL,
  p_value         NUMERIC,
  discrimination  NUMERIC,
  flags           JSONB NOT NULL DEFAULT '[]',
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (item_id, version)
);
`,
  },
  {
    version: 3,
    name: 'e2_runner',
    sql: `
-- One scheduled exam of one published assessment version (§4.5). E3 drives
-- create sittings per round; until then staff create them directly.
CREATE TABLE ex_sitting (
  sitting_id        TEXT PRIMARY KEY,
  org_id            TEXT NOT NULL REFERENCES ex_org(org_id),
  assessment_id     TEXT NOT NULL REFERENCES ex_assessment(assessment_id),
  version           INT NOT NULL,
  title             TEXT NOT NULL,
  mode              TEXT NOT NULL CHECK (mode IN ('scheduled','window')),
  opens_at          TIMESTAMPTZ NOT NULL,
  closes_at         TIMESTAMPTZ NOT NULL,
  lobby_minutes     INT NOT NULL DEFAULT 30,
  duration_minutes  INT NOT NULL,
  level             TEXT NOT NULL CHECK (level IN ('L0','L1')),
  strike_limit      INT NOT NULL DEFAULT 3,
  join_code         TEXT UNIQUE,
  seed              BIGINT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','cancelled')),
  created_by        TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ex_sitting_candidate (
  sitting_id    TEXT NOT NULL REFERENCES ex_sitting(sitting_id),
  candidate_id  TEXT NOT NULL REFERENCES ex_candidate(candidate_id),
  added_by      TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (sitting_id, candidate_id)
);
CREATE INDEX ex_sitting_candidate_cand_idx ON ex_sitting_candidate(candidate_id);

-- One candidate's attempt. The timer lives here (ends_at), never in the browser.
CREATE TABLE ex_attempt (
  attempt_id      TEXT PRIMARY KEY,
  sitting_id      TEXT NOT NULL REFERENCES ex_sitting(sitting_id),
  candidate_id    TEXT NOT NULL REFERENCES ex_candidate(candidate_id),
  seed            BIGINT NOT NULL,
  paper           JSONB NOT NULL,
  paper_blob      TEXT NOT NULL,
  paper_key_enc   TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby','in_progress','submitted')),
  submit_reason   TEXT CHECK (submit_reason IN ('candidate','time_up','strike_limit','staff')),
  started_at      TIMESTAMPTZ,
  ends_at         TIMESTAMPTZ,
  extra_minutes   INT NOT NULL DEFAULT 0,
  submitted_at    TIMESTAMPTZ,
  strikes         INT NOT NULL DEFAULT 0,
  last_strike_at  TIMESTAMPTZ,
  receipt_hash    TEXT,
  score           NUMERIC,
  max_score       NUMERIC,
  section_scores  JSONB,
  score_status    TEXT NOT NULL DEFAULT 'none' CHECK (score_status IN ('none','pending','final')),
  client          JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (sitting_id, candidate_id)
);
CREATE INDEX ex_attempt_live_idx ON ex_attempt(status, ends_at);

-- Latest answer per question; seq makes retries and out-of-order saves safe.
CREATE TABLE ex_answer (
  attempt_id  TEXT NOT NULL REFERENCES ex_attempt(attempt_id),
  item_id     TEXT NOT NULL,
  response    JSONB,
  marked      BOOLEAN NOT NULL DEFAULT FALSE,
  seq         BIGINT NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (attempt_id, item_id)
);

-- Integrity events from the browser (tab left, fullscreen left, second screen…).
CREATE TABLE ex_attempt_event (
  event_id    TEXT PRIMARY KEY,
  attempt_id  TEXT NOT NULL REFERENCES ex_attempt(attempt_id),
  type        TEXT NOT NULL,
  strike      BOOLEAN NOT NULL DEFAULT FALSE,
  detail      JSONB NOT NULL DEFAULT '{}',
  client_at   TIMESTAMPTZ,
  at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ex_attempt_event_attempt_idx ON ex_attempt_event(attempt_id, at);

-- Code and SQL runs: candidates' sample runs and the final grading, done by a queue.
CREATE TABLE ex_code_run (
  run_id      TEXT PRIMARY KEY,
  attempt_id  TEXT NOT NULL REFERENCES ex_attempt(attempt_id),
  item_id     TEXT NOT NULL,
  purpose     TEXT NOT NULL CHECK (purpose IN ('run','grade')),
  kind        TEXT NOT NULL CHECK (kind IN ('coding','sql')),
  lang        TEXT,
  code        TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','error')),
  result      JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at  TIMESTAMPTZ,
  finished_at TIMESTAMPTZ
);
CREATE INDEX ex_code_run_queue_idx ON ex_code_run(status, purpose, created_at);
CREATE INDEX ex_code_run_attempt_idx ON ex_code_run(attempt_id);
`,
  },
  {
    version: 4,
    name: 'e3a_org_workspace_pages',
    sql: `
-- Organisation people get their own sign-in (realm 'org'), with the same
-- mandatory two-factor as the exam team (§3.2). One email = one organisation.
ALTER TABLE ex_org_member ADD COLUMN password_hash TEXT;
ALTER TABLE ex_org_member ADD COLUMN totp_secret_enc TEXT;
ALTER TABLE ex_org_member ADD COLUMN totp_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE ex_org_member ADD COLUMN totp_last_counter BIGINT;
ALTER TABLE ex_org_member ADD COLUMN recovery_codes JSONB NOT NULL DEFAULT '[]';
ALTER TABLE ex_org_member ADD COLUMN last_login_at TIMESTAMPTZ;
CREATE UNIQUE INDEX ex_org_member_email_live_idx ON ex_org_member(email) WHERE status <> 'removed';

CREATE TABLE ex_org_invite (
  token_hash  TEXT PRIMARY KEY,
  member_id   TEXT NOT NULL REFERENCES ex_org_member(member_id),
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_by  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE ex_session DROP CONSTRAINT ex_session_realm_check;
ALTER TABLE ex_session ADD CONSTRAINT ex_session_realm_check CHECK (realm IN ('staff','candidate','org'));

-- The organisation's own public page (§4.1). Shown only while the org is
-- verified and the page is published; the exam team can hide it.
CREATE TABLE ex_org_page (
  org_id        TEXT PRIMARY KEY REFERENCES ex_org(org_id),
  tagline       TEXT NOT NULL DEFAULT '',
  about         TEXT NOT NULL DEFAULT '',
  website       TEXT NOT NULL DEFAULT '',
  industry      TEXT NOT NULL DEFAULT '',
  headquarters  TEXT NOT NULL DEFAULT '',
  locations     JSONB NOT NULL DEFAULT '[]',
  size_band     TEXT NOT NULL DEFAULT '',
  tech          JSONB NOT NULL DEFAULT '[]',
  roles         JSONB NOT NULL DEFAULT '[]',
  faqs          JSONB NOT NULL DEFAULT '[]',
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','hidden')),
  hidden_reason TEXT,
  published_at  TIMESTAMPTZ,
  updated_by    TEXT,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Accepting the platform agreement is recorded with its exact text hash (§4.2 step 4).
CREATE TABLE ex_org_agreement (
  org_id       TEXT NOT NULL REFERENCES ex_org(org_id),
  version      TEXT NOT NULL,
  text_hash    TEXT NOT NULL,
  accepted_by  TEXT NOT NULL,
  accepted_at  TIMESTAMPTZ NOT NULL,
  ip           TEXT,
  PRIMARY KEY (org_id, version)
);

-- What eligibility rules read (§3.4). Self-declared for now; colleges can
-- verify it later, and offers are subject to checking the documents.
CREATE TABLE ex_candidate_profile (
  candidate_id  TEXT PRIMARY KEY REFERENCES ex_candidate(candidate_id),
  college       TEXT NOT NULL DEFAULT '',
  degree        TEXT NOT NULL DEFAULT '',
  branch        TEXT NOT NULL DEFAULT '',
  batch_year    INT,
  cgpa          NUMERIC,
  backlogs      INT,
  city          TEXT NOT NULL DEFAULT '',
  verified      BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`,
  },
  {
    version: 5,
    name: 'e3b_drives',
    sql: `
-- A hiring drive of one organisation (§4.3).
CREATE TABLE ex_drive (
  drive_id               TEXT PRIMARY KEY,
  org_id                 TEXT NOT NULL REFERENCES ex_org(org_id),
  slug                   TEXT NOT NULL UNIQUE,
  title                  TEXT NOT NULL,
  role_title             TEXT NOT NULL,
  description            TEXT NOT NULL DEFAULT '',
  location               TEXT NOT NULL DEFAULT '',
  ctc_text               TEXT NOT NULL DEFAULT '',
  batch_years            JSONB NOT NULL DEFAULT '[]',
  degrees                JSONB NOT NULL DEFAULT '[]',
  branches               JSONB NOT NULL DEFAULT '[]',
  colleges               JSONB NOT NULL DEFAULT '[]',
  min_cgpa               NUMERIC,
  max_backlogs           INT,
  registration_opens_at  TIMESTAMPTZ NOT NULL,
  registration_closes_at TIMESTAMPTZ NOT NULL,
  visibility             TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','invite_only')),
  capacity               INT,
  status                 TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending_approval','open','closed','cancelled')),
  status_reason          TEXT,
  submitted_by           TEXT,
  approved_by            TEXT,
  approved_at            TIMESTAMPTZ,
  created_by             TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ex_drive_org_idx ON ex_drive(org_id);
CREATE INDEX ex_drive_status_idx ON ex_drive(status);

CREATE TABLE ex_drive_round (
  round_id       TEXT PRIMARY KEY,
  drive_id       TEXT NOT NULL REFERENCES ex_drive(drive_id),
  seq            INT NOT NULL,
  title          TEXT NOT NULL,
  kind           TEXT NOT NULL CHECK (kind IN ('assessment','interview')),
  assessment_id  TEXT REFERENCES ex_assessment(assessment_id),
  version        INT,
  level          TEXT CHECK (level IN ('L0','L1')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (drive_id, seq)
);

-- Each slot of an assessment round is one sitting (E2) with a capacity.
CREATE TABLE ex_drive_slot (
  slot_id     TEXT PRIMARY KEY,
  round_id    TEXT NOT NULL REFERENCES ex_drive_round(round_id),
  sitting_id  TEXT NOT NULL UNIQUE REFERENCES ex_sitting(sitting_id),
  starts_at   TIMESTAMPTZ NOT NULL,
  capacity    INT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ex_drive_registration (
  drive_id      TEXT NOT NULL REFERENCES ex_drive(drive_id),
  candidate_id  TEXT NOT NULL REFERENCES ex_candidate(candidate_id),
  status        TEXT NOT NULL DEFAULT 'registered' CHECK (status IN ('registered','withdrawn')),
  source        TEXT NOT NULL CHECK (source IN ('public','invite')),
  profile       JSONB NOT NULL,
  consent_text  TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (drive_id, candidate_id)
);

-- A candidate's place in each round. Round 1 opens on registration;
-- later rounds open when the candidate is shortlisted (E3c).
CREATE TABLE ex_round_candidate (
  round_id      TEXT NOT NULL REFERENCES ex_drive_round(round_id),
  candidate_id  TEXT NOT NULL REFERENCES ex_candidate(candidate_id),
  slot_id       TEXT REFERENCES ex_drive_slot(slot_id),
  status        TEXT NOT NULL DEFAULT 'eligible' CHECK (status IN ('eligible','booked','shortlisted','rejected','withdrawn')),
  admit_code    TEXT UNIQUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (round_id, candidate_id)
);

CREATE TABLE ex_drive_invite (
  invite_id    TEXT PRIMARY KEY,
  drive_id     TEXT NOT NULL REFERENCES ex_drive(drive_id),
  email        TEXT NOT NULL,
  token_hash   TEXT NOT NULL UNIQUE,
  created_by   TEXT,
  used_by      TEXT,
  used_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (drive_id, email)
);
`,
  },
  {
    version: 6,
    name: 'e3c_results',
    sql: `
-- Results of a round: computed, ruled, overridden, then released by two people (§4.6, §5).
ALTER TABLE ex_drive_round ADD COLUMN shortlist_rule JSONB NOT NULL DEFAULT '{"type":"cutoff","value":0,"section_minimums":{},"exclude_flagged":true}';
ALTER TABLE ex_drive_round ADD COLUMN show_scores BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE ex_drive_round ADD COLUMN results_status TEXT NOT NULL DEFAULT 'not_ready' CHECK (results_status IN ('not_ready','draft','pending_release','released'));
ALTER TABLE ex_drive_round ADD COLUMN results_hash TEXT;
ALTER TABLE ex_drive_round ADD COLUMN results_proposed_by TEXT;
ALTER TABLE ex_drive_round ADD COLUMN results_proposed_at TIMESTAMPTZ;
ALTER TABLE ex_drive_round ADD COLUMN results_released_by TEXT;
ALTER TABLE ex_drive_round ADD COLUMN results_released_at TIMESTAMPTZ;

CREATE TABLE ex_round_result (
  round_id         TEXT NOT NULL REFERENCES ex_drive_round(round_id),
  candidate_id     TEXT NOT NULL REFERENCES ex_candidate(candidate_id),
  attempt_id       TEXT,
  appeared         BOOLEAN NOT NULL DEFAULT FALSE,
  score            NUMERIC,
  max_score        NUMERIC,
  percentile       NUMERIC,
  rank             INT,
  section_scores   JSONB,
  submit_reason    TEXT,
  strikes          INT NOT NULL DEFAULT 0,
  flagged          BOOLEAN NOT NULL DEFAULT FALSE,
  interview        TEXT CHECK (interview IN ('pass','fail')),
  interview_note   TEXT,
  decision         TEXT CHECK (decision IN ('shortlisted','rejected')),
  decision_reason  TEXT,
  override         TEXT CHECK (override IN ('include','exclude')),
  override_reason  TEXT,
  override_by      TEXT,
  score_code       TEXT UNIQUE,
  computed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (round_id, candidate_id)
);
`,
  },
  {
    version: 7,
    name: 'e3d_tieedu_bridge',
    sql: `
-- One row per tieedu.in launch consumed here (§8.4 bridge; DRIVE_ASSESSMENT_BRIDGE_PLAN §9).
CREATE TABLE ex_bridge_launch (
  launch_id       TEXT PRIMARY KEY,
  token_hash      TEXT NOT NULL UNIQUE,
  tieedu_user_id  TEXT NOT NULL,
  drive_ref       TEXT,
  test_ref        TEXT,
  sitting_id      TEXT NOT NULL REFERENCES ex_sitting(sitting_id),
  candidate_id    TEXT NOT NULL REFERENCES ex_candidate(candidate_id),
  return_url      TEXT,
  claims          JSONB NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ex_bridge_launch_link_idx ON ex_bridge_launch(sitting_id, candidate_id);

-- Results going back to tieedu.in: written in the same transaction as the
-- change, sent by a worker with retries, never lost if tieedu.in is down.
CREATE TABLE ex_bridge_outbox (
  event_id         TEXT PRIMARY KEY,
  attempt_id       TEXT NOT NULL,
  event_type       TEXT NOT NULL,
  payload          JSONB NOT NULL,
  status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
  attempts         INT NOT NULL DEFAULT 0,
  next_attempt_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_error       TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at          TIMESTAMPTZ,
  UNIQUE (attempt_id, event_type)
);
CREATE INDEX ex_bridge_outbox_due_idx ON ex_bridge_outbox(status, next_attempt_at);
`,
  },
  {
    version: 8,
    name: 'e4a_proctoring_capture',
    sql: `
-- L2: webcam + screen + (optional) phone side camera, AI events on the device (§7.1).
ALTER TABLE ex_sitting DROP CONSTRAINT ex_sitting_level_check;
ALTER TABLE ex_sitting ADD CONSTRAINT ex_sitting_level_check CHECK (level IN ('L0','L1','L2'));
ALTER TABLE ex_sitting ADD COLUMN snapshot_seconds INT NOT NULL DEFAULT 20;
ALTER TABLE ex_sitting ADD COLUMN require_side_cam BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE ex_drive_round DROP CONSTRAINT ex_drive_round_level_check;
ALTER TABLE ex_drive_round ADD CONSTRAINT ex_drive_round_level_check CHECK (level IN ('L0','L1','L2'));
ALTER TABLE ex_drive_round ADD COLUMN require_side_cam BOOLEAN NOT NULL DEFAULT FALSE;

-- Every picture of an attempt. The bytes live in object storage, never in the database.
CREATE TABLE ex_media (
  media_id      TEXT PRIMARY KEY,
  attempt_id    TEXT NOT NULL REFERENCES ex_attempt(attempt_id),
  kind          TEXT NOT NULL CHECK (kind IN ('id_card','selfie','room','snapshot','screen','side')),
  object_key    TEXT NOT NULL UNIQUE,
  content_type  TEXT NOT NULL,
  bytes         INT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued','uploaded','deleted')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  uploaded_at   TIMESTAMPTZ,
  deleted_at    TIMESTAMPTZ
);
CREATE INDEX ex_media_attempt_idx ON ex_media(attempt_id, kind, created_at);

-- What the candidate agreed to before the camera turned on (DPDP, §7.6).
CREATE TABLE ex_proctor_consent (
  attempt_id   TEXT PRIMARY KEY REFERENCES ex_attempt(attempt_id),
  version      TEXT NOT NULL,
  text_hash    TEXT NOT NULL,
  accepted_at  TIMESTAMPTZ NOT NULL,
  ip           TEXT
);

-- The phone used as a side camera, paired by scanning a QR code.
CREATE TABLE ex_side_cam (
  attempt_id    TEXT PRIMARY KEY REFERENCES ex_attempt(attempt_id),
  token_hash    TEXT NOT NULL UNIQUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paired_at     TIMESTAMPTZ,
  last_seen_at  TIMESTAMPTZ,
  user_agent    TEXT
);
`,
  },
  {
    version: 9,
    name: 'e4b_control_room',
    sql: `
-- Live control room (§6.2): pause, heartbeats, dismissed flags, messages, two-person termination.
ALTER TABLE ex_attempt DROP CONSTRAINT ex_attempt_submit_reason_check;
ALTER TABLE ex_attempt ADD CONSTRAINT ex_attempt_submit_reason_check CHECK (submit_reason IN ('candidate','time_up','strike_limit','staff','terminated'));
ALTER TABLE ex_attempt ADD COLUMN paused_at TIMESTAMPTZ;
ALTER TABLE ex_attempt ADD COLUMN pause_reason TEXT;
ALTER TABLE ex_attempt ADD COLUMN paused_ms BIGINT NOT NULL DEFAULT 0;
ALTER TABLE ex_attempt ADD COLUMN last_seen_at TIMESTAMPTZ;

ALTER TABLE ex_attempt_event ADD COLUMN dismissed_by TEXT;
ALTER TABLE ex_attempt_event ADD COLUMN dismissed_at TIMESTAMPTZ;

CREATE TABLE ex_proctor_message (
  message_id  TEXT PRIMARY KEY,
  sitting_id  TEXT NOT NULL REFERENCES ex_sitting(sitting_id),
  attempt_id  TEXT REFERENCES ex_attempt(attempt_id),
  direction   TEXT NOT NULL CHECK (direction IN ('to_candidate','from_candidate')),
  kind        TEXT NOT NULL CHECK (kind IN ('message','warning','broadcast','help')),
  body        TEXT NOT NULL,
  staff_id    TEXT,
  created_at  TIMESTAMPTZ NOT NULL,
  read_at     TIMESTAMPTZ
);
CREATE INDEX ex_proctor_message_sitting ON ex_proctor_message (sitting_id, created_at);
CREATE INDEX ex_proctor_message_attempt ON ex_proctor_message (attempt_id, created_at);

CREATE TABLE ex_proctor_action (
  action_id      TEXT PRIMARY KEY,
  attempt_id     TEXT NOT NULL REFERENCES ex_attempt(attempt_id),
  kind           TEXT NOT NULL CHECK (kind IN ('pause','resume','warn','terminate')),
  staff_id       TEXT NOT NULL,
  reason         TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'done' CHECK (status IN ('done','pending','confirmed','rejected','lapsed')),
  decided_by     TEXT,
  decided_at     TIMESTAMPTZ,
  decision_note  TEXT,
  created_at     TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX ex_proctor_action_one_pending ON ex_proctor_action (attempt_id) WHERE status = 'pending';
CREATE INDEX ex_proctor_action_attempt ON ex_proctor_action (attempt_id, created_at);
`,
  },
  {
    version: 10,
    name: 'e4c_integrity_review_appeals',
    sql: `
-- After the exam (§7.4): a rating per attempt, human review, appeals, picture retention (§7.6).
ALTER TABLE ex_sitting ADD COLUMN integrity_at TIMESTAMPTZ;

CREATE TABLE ex_integrity (
  attempt_id        TEXT PRIMARY KEY REFERENCES ex_attempt(attempt_id),
  sitting_id        TEXT NOT NULL REFERENCES ex_sitting(sitting_id),
  rating            TEXT NOT NULL CHECK (rating IN ('green','amber','red')),
  points            NUMERIC NOT NULL,
  signals           JSONB NOT NULL,
  status            TEXT NOT NULL CHECK (status IN ('clear','review','cleared','invalid')),
  candidate_reason  TEXT,
  computed_at       TIMESTAMPTZ NOT NULL,
  decided_at        TIMESTAMPTZ
);
CREATE INDEX ex_integrity_status ON ex_integrity (status, sitting_id);

CREATE TABLE ex_integrity_vote (
  vote_id           TEXT PRIMARY KEY,
  attempt_id        TEXT NOT NULL REFERENCES ex_attempt(attempt_id),
  staff_id          TEXT NOT NULL,
  vote              TEXT NOT NULL CHECK (vote IN ('clear','invalid')),
  escalation        BOOLEAN NOT NULL DEFAULT FALSE,
  note              TEXT NOT NULL,
  candidate_reason  TEXT,
  created_at        TIMESTAMPTZ NOT NULL,
  UNIQUE (attempt_id, staff_id)
);

CREATE TABLE ex_appeal (
  appeal_id         TEXT PRIMARY KEY,
  attempt_id        TEXT NOT NULL UNIQUE REFERENCES ex_attempt(attempt_id),
  candidate_id      TEXT NOT NULL,
  body              TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','upheld','overturned')),
  decided_by        TEXT,
  decided_at        TIMESTAMPTZ,
  decision_note     TEXT,
  candidate_message TEXT,
  created_at        TIMESTAMPTZ NOT NULL
);

ALTER TABLE ex_round_result ADD COLUMN integrity TEXT;
`,
  },
  {
    version: 11,
    name: 'e5a_safe_exam_browser',
    sql: `
-- L3: the exam opens only inside Safe Exam Browser with this sitting's config (§7.5).
ALTER TABLE ex_sitting DROP CONSTRAINT ex_sitting_level_check;
ALTER TABLE ex_sitting ADD CONSTRAINT ex_sitting_level_check CHECK (level IN ('L0','L1','L2','L3'));
ALTER TABLE ex_drive_round DROP CONSTRAINT ex_drive_round_level_check;
ALTER TABLE ex_drive_round ADD CONSTRAINT ex_drive_round_level_check CHECK (level IN ('L0','L1','L2','L3'));
-- Keys pasted from SEB itself (Config Key or Browser Exam Key), accepted besides the computed one.
ALTER TABLE ex_sitting ADD COLUMN seb_extra_keys JSONB NOT NULL DEFAULT '[]'::JSONB;
-- A token given only to the SEB session that started the exam; every write must carry it.
ALTER TABLE ex_attempt ADD COLUMN seb_token_hash TEXT;
`,
  },
  {
    version: 12,
    name: 'e5b_test_centres',
    sql: `
-- L4: an exam in a test centre (college lab) with seats, door check-in and an invigilator (§7.1, E5).
ALTER TABLE ex_sitting DROP CONSTRAINT ex_sitting_level_check;
ALTER TABLE ex_sitting ADD CONSTRAINT ex_sitting_level_check CHECK (level IN ('L0','L1','L2','L3','L4'));
ALTER TABLE ex_staff_role DROP CONSTRAINT ex_staff_role_role_check;
ALTER TABLE ex_staff_role ADD CONSTRAINT ex_staff_role_role_check CHECK (role IN (${list(STAFF_ROLES)}));

CREATE TABLE ex_centre (
  centre_id      TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  city           TEXT NOT NULL,
  address        TEXT NOT NULL,
  contact        TEXT,
  seat_rows      INT NOT NULL CHECK (seat_rows BETWEEN 1 AND 40),
  seat_cols      INT NOT NULL CHECK (seat_cols BETWEEN 1 AND 40),
  blocked_seats  JSONB NOT NULL DEFAULT '[]'::JSONB,
  networks       JSONB NOT NULL DEFAULT '[]'::JSONB,
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_by     TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL,
  updated_at     TIMESTAMPTZ NOT NULL
);

ALTER TABLE ex_sitting ADD COLUMN centre_id TEXT REFERENCES ex_centre(centre_id);
ALTER TABLE ex_sitting ADD COLUMN centre_seb BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE ex_sitting ADD COLUMN seat_spacing BOOLEAN NOT NULL DEFAULT FALSE;

-- One seat per candidate per sitting; the door code is what the QR carries.
CREATE TABLE ex_seat (
  sitting_id     TEXT NOT NULL REFERENCES ex_sitting(sitting_id),
  candidate_id   TEXT NOT NULL REFERENCES ex_candidate(candidate_id),
  seat           TEXT NOT NULL,
  checkin_code   TEXT NOT NULL,
  checked_in_at  TIMESTAMPTZ,
  checked_in_by  TEXT,
  absent_at      TIMESTAMPTZ,
  absent_by      TEXT,
  PRIMARY KEY (sitting_id, candidate_id),
  UNIQUE (sitting_id, seat),
  UNIQUE (sitting_id, checkin_code)
);

-- What invigilators write down (a phone found, a seat change, a refused entry).
CREATE TABLE ex_centre_note (
  note_id       TEXT PRIMARY KEY,
  sitting_id    TEXT NOT NULL REFERENCES ex_sitting(sitting_id),
  candidate_id  TEXT REFERENCES ex_candidate(candidate_id),
  kind          TEXT NOT NULL CHECK (kind IN ('incident','seat_move','refused','absent','note')),
  body          TEXT NOT NULL,
  staff_id      TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL
);
CREATE INDEX ex_centre_note_sitting ON ex_centre_note (sitting_id, created_at);
`,
  },
  {
    version: 13,
    name: 'e6a_marked_answers',
    sql: `
-- Written, file and audio answers, marked by people (§4.5, E6).
ALTER TABLE ex_staff_role DROP CONSTRAINT ex_staff_role_role_check;
ALTER TABLE ex_staff_role ADD CONSTRAINT ex_staff_role_role_check CHECK (role IN (${list(STAFF_ROLES)}));
ALTER TABLE ex_item DROP CONSTRAINT ex_item_kind_check;
ALTER TABLE ex_item ADD CONSTRAINT ex_item_kind_check CHECK (kind IN (${list(ITEM_KINDS)}));
-- Answer files and recordings live in object storage like pictures, but they are exam answers: never deleted with proctoring pictures.
ALTER TABLE ex_media DROP CONSTRAINT ex_media_kind_check;
ALTER TABLE ex_media ADD CONSTRAINT ex_media_kind_check CHECK (kind IN ('id_card','selfie','room','snapshot','screen','side','answer_file','answer_audio'));
ALTER TABLE ex_media ADD COLUMN item_id TEXT;
ALTER TABLE ex_media ADD COLUMN file_name TEXT;

-- One mark per marker per answer. Markers never see each other's marks or who the candidate is.
CREATE TABLE ex_mark (
  attempt_id   TEXT NOT NULL REFERENCES ex_attempt(attempt_id),
  item_id      TEXT NOT NULL,
  marker_id    TEXT NOT NULL,
  points       NUMERIC NOT NULL,
  max_points   NUMERIC NOT NULL,
  comment      TEXT NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (attempt_id, item_id, marker_id)
);
CREATE INDEX ex_mark_attempt ON ex_mark (attempt_id);
`,
  },
  {
    version: 14,
    name: 'e6b_typing_history_canary',
    sql: `
-- Typing tests, writing history and leak tracing (§7.2, §7.3, E6).
ALTER TABLE ex_item DROP CONSTRAINT ex_item_kind_check;
ALTER TABLE ex_item ADD CONSTRAINT ex_item_kind_check CHECK (kind IN (${list(ITEM_KINDS)}));
-- The invisible mark in this attempt's question texts.
ALTER TABLE ex_attempt ADD COLUMN canary BIGINT;
CREATE INDEX ex_attempt_canary ON ex_attempt (canary);
-- Snapshots of typed answers (code, SQL, written, typing), for a replay in the review.
CREATE TABLE ex_answer_history (
  attempt_id  TEXT NOT NULL REFERENCES ex_attempt(attempt_id),
  item_id     TEXT NOT NULL,
  seq         BIGINT NOT NULL,
  at          TIMESTAMPTZ NOT NULL,
  len         INT NOT NULL,
  added       INT NOT NULL,
  jump        BOOLEAN NOT NULL DEFAULT FALSE,
  text        TEXT NOT NULL,
  PRIMARY KEY (attempt_id, item_id, seq)
);
`,
  },
  {
    version: 15,
    name: 'e7a_contests',
    sql: `
-- Public contests (§4.7): registration (solo or teams), a live leaderboard with a freeze, certificates.
CREATE TABLE ex_contest (
  contest_id            TEXT PRIMARY KEY,
  org_id                TEXT NOT NULL REFERENCES ex_org(org_id),
  slug                  TEXT NOT NULL UNIQUE,
  title                 TEXT NOT NULL,
  tagline               TEXT NOT NULL DEFAULT '',
  description           TEXT NOT NULL DEFAULT '',
  rules                 TEXT NOT NULL DEFAULT '',
  format                TEXT NOT NULL CHECK (format IN ('quiz','coding')),
  team_size             INT NOT NULL DEFAULT 1 CHECK (team_size BETWEEN 1 AND 4),
  assessment_id         TEXT NOT NULL REFERENCES ex_assessment(assessment_id),
  practice_assessment_id TEXT REFERENCES ex_assessment(assessment_id),
  level                 TEXT NOT NULL CHECK (level IN ('L0','L1','L2')),
  registration_opens_at TIMESTAMPTZ NOT NULL,
  registration_closes_at TIMESTAMPTZ NOT NULL,
  starts_at             TIMESTAMPTZ NOT NULL,
  freeze_minutes        INT NOT NULL DEFAULT 15,
  winners               INT NOT NULL DEFAULT 3,
  merit_percent         INT NOT NULL DEFAULT 10,
  sponsors              JSONB NOT NULL DEFAULT '[]'::JSONB,
  sitting_id            TEXT REFERENCES ex_sitting(sitting_id),
  practice_sitting_id   TEXT REFERENCES ex_sitting(sitting_id),
  status                TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','final','cancelled')),
  results_published_at  TIMESTAMPTZ,
  created_by            TEXT NOT NULL,
  created_at            TIMESTAMPTZ NOT NULL,
  updated_at            TIMESTAMPTZ NOT NULL
);

CREATE TABLE ex_contest_team (
  team_id      TEXT PRIMARY KEY,
  contest_id   TEXT NOT NULL REFERENCES ex_contest(contest_id),
  name         TEXT NOT NULL,
  join_code    TEXT NOT NULL,
  captain_id   TEXT NOT NULL REFERENCES ex_candidate(candidate_id),
  created_at   TIMESTAMPTZ NOT NULL,
  UNIQUE (contest_id, join_code)
);
CREATE UNIQUE INDEX ex_contest_team_name ON ex_contest_team (contest_id, lower(name));

CREATE TABLE ex_contest_entry (
  contest_id     TEXT NOT NULL REFERENCES ex_contest(contest_id),
  candidate_id   TEXT NOT NULL REFERENCES ex_candidate(candidate_id),
  team_id        TEXT REFERENCES ex_contest_team(team_id),
  board_name     TEXT NOT NULL,
  consent_at     TIMESTAMPTZ NOT NULL,
  registered_at  TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (contest_id, candidate_id)
);
CREATE UNIQUE INDEX ex_contest_entry_board ON ex_contest_entry (contest_id, lower(board_name));

CREATE TABLE ex_certificate (
  code          TEXT PRIMARY KEY,
  contest_id    TEXT NOT NULL REFERENCES ex_contest(contest_id),
  candidate_id  TEXT NOT NULL REFERENCES ex_candidate(candidate_id),
  team_name     TEXT,
  kind          TEXT NOT NULL CHECK (kind IN ('winner','merit','participation')),
  rank          INT NOT NULL,
  score         NUMERIC NOT NULL,
  of_total      INT NOT NULL,
  issued_at     TIMESTAMPTZ NOT NULL,
  UNIQUE (contest_id, candidate_id)
);
`,
  },
  {
    version: 16,
    name: 'e8a_org_self_service',
    sql: `
-- E8a: an organisation's own people (colleges, companies) use the console for
-- their own question bank, assessments and internal exams. Names of the people
-- who wrote or reviewed something come from staff OR organisation members.
CREATE VIEW ex_person AS
  SELECT staff_id AS person_id, name, 'staff' AS kind FROM ex_staff
  UNION ALL
  SELECT member_id AS person_id, name, 'org_member' AS kind FROM ex_org_member;

-- Roster emails with no account yet: the seat is given when that email signs up.
CREATE TABLE ex_sitting_invite (
  sitting_id    TEXT NOT NULL REFERENCES ex_sitting(sitting_id),
  email         TEXT NOT NULL,
  added_by      TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL,
  claimed_by    TEXT REFERENCES ex_candidate(candidate_id),
  claimed_at    TIMESTAMPTZ,
  PRIMARY KEY (sitting_id, email)
);
CREATE INDEX ex_sitting_invite_email ON ex_sitting_invite (email) WHERE claimed_at IS NULL;
`,
  },
  {
    version: 17,
    name: 'e8b_on_demand',
    sql: `
-- E8b: tieedu.in skill tests and company mocks run here "on demand". An
-- on-demand sitting is a template: every launch from tieedu.in gets its own
-- short personal sitting made from it, so one attempt per sitting still holds
-- and retakes (limited by tieedu.in) are new sittings.
ALTER TABLE ex_sitting ADD COLUMN on_demand BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE ex_sitting ADD COLUMN template_id TEXT REFERENCES ex_sitting(sitting_id);
CREATE INDEX ex_sitting_template_idx ON ex_sitting (template_id) WHERE template_id IS NOT NULL;
`,
  },
  {
    version: 18,
    name: 'e8d_sections_topics_rescore',
    sql: `
-- E8d-1 (needed by the Fellowship entry test, useful for every exam):
-- timed sections: each section has its own server deadline; only the current one is writable.
ALTER TABLE ex_attempt ADD COLUMN section_plan JSONB;
ALTER TABLE ex_attempt ADD COLUMN section_index INT NOT NULL DEFAULT 0;
ALTER TABLE ex_attempt ADD COLUMN section_started_at TIMESTAMPTZ;
-- topic (domain) scores, and the independent second scorer's total.
ALTER TABLE ex_attempt ADD COLUMN topic_scores JSONB;
ALTER TABLE ex_attempt ADD COLUMN rescore NUMERIC;
-- no new starts this many minutes after a scheduled start (NULL = until the end).
ALTER TABLE ex_sitting ADD COLUMN late_entry_minutes INT;
`,
  },
  {
    version: 19,
    name: 'e9c_privacy',
    sql: `
-- E9c (DPDP Act 2023): a candidate can delete their account; personal data is
-- removed at once, anonymous exam scores stay for the retention period.
ALTER TABLE ex_candidate DROP CONSTRAINT ex_candidate_status_check;
ALTER TABLE ex_candidate ADD CONSTRAINT ex_candidate_status_check CHECK (status IN ('active','disabled','deleted'));
ALTER TABLE ex_candidate ADD COLUMN deleted_at TIMESTAMPTZ;
-- A certificate whose holder deleted their account no longer shows a name.
ALTER TABLE ex_certificate ADD COLUMN withdrawn_at TIMESTAMPTZ;
-- Pictures and files to delete now (the background job removes them from storage).
ALTER TABLE ex_media ADD COLUMN erase_requested BOOLEAN NOT NULL DEFAULT FALSE;
-- Retention: after the period only the score is kept (answers, events and the paper are removed).
ALTER TABLE ex_attempt ADD COLUMN stripped_at TIMESTAMPTZ;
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

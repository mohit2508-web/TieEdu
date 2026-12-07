import { getPool, isDbReachable } from './client';

/**
 * Fellowship HQ — phase 0 schema (FELLOWSHIP_PORTAL_PLAN.md §9).
 *
 * Prefixed `fellow_` for the same reason placement tables are prefixed: the
 * cluster is shared, and the prefix makes the module's blast radius obvious.
 * Later phases add their own tables here; every statement is idempotent
 * (`IF NOT EXISTS`) so boot can run it every time.
 *
 * CockroachDB-compatible: gen_random_uuid ids, no SERIAL, no generated columns.
 * `user_id` columns reference the JSON-ledger users, so they are TEXT with no FK.
 */

const ROLES = [
  'hq_owner', 'fellowship_advisor', 'college_advisor', 'sales_manager', 'sales_exec',
  'partnerships_manager', 'assessment_lead', 'item_writer', 'item_reviewer', 'content_lead',
  'content_editor', 'track_lead', 'mentor', 'ta', 'finance', 'support_agent', 'viewer',
];

const sqlList = (xs: string[]) => xs.map((x) => `'${x}'`).join(',');

/**
 * Who may open HQ, as what, for which colleges and track.
 * `college_ids` NULL = every college; otherwise a JSON array of placement_college ids.
 */
export async function ensureFellowAccessTable(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_access (
      access_id   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      user_id     TEXT NOT NULL,
      email       TEXT NOT NULL,
      name        TEXT NOT NULL DEFAULT '',
      hq_role     TEXT NOT NULL,
      college_ids JSONB,
      track       TEXT,
      permissions JSONB NOT NULL DEFAULT '[]',
      status      TEXT NOT NULL DEFAULT 'active',
      granted_by  TEXT,
      expires_at  TIMESTAMPTZ,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_access_role_valid CHECK (hq_role IN (${sqlList(ROLES)})),
      CONSTRAINT fellow_access_status_valid CHECK (status IN ('active','disabled')),
      CONSTRAINT fellow_access_track_valid CHECK (track IS NULL OR track IN ('standard','development','fde'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_access_user_idx ON fellow_access(user_id);`);
  await getPool().query(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_access_user_role_idx ON fellow_access(user_id, hq_role);`);
}

/** Every HQ write: who, what, before, after, why (§1 rule 3, §7.5). */
export async function ensureFellowAuditTable(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_audit (
      id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      actor_id    TEXT NOT NULL,
      actor_email TEXT NOT NULL DEFAULT '',
      action      TEXT NOT NULL,
      object_type TEXT NOT NULL,
      object_id   TEXT NOT NULL,
      college_id  TEXT,
      before      JSONB,
      after       JSONB,
      reason      TEXT,
      at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_audit_at_idx ON fellow_audit(at DESC);`);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_audit_object_idx ON fellow_audit(object_type, object_id);`);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_audit_actor_idx ON fellow_audit(actor_id, at DESC);`);
}

/** Two-person approvals (§7.1). */
export async function ensureFellowApprovalTable(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_approval (
      approval_id  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      kind         TEXT NOT NULL,
      object_type  TEXT NOT NULL,
      object_id    TEXT NOT NULL,
      college_id   TEXT,
      summary      TEXT NOT NULL,
      payload      JSONB NOT NULL DEFAULT '{}',
      maker_id     TEXT NOT NULL,
      maker_email  TEXT NOT NULL DEFAULT '',
      maker_note   TEXT,
      state        TEXT NOT NULL DEFAULT 'pending',
      checker_id   TEXT,
      checker_email TEXT,
      checker_note TEXT,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      decided_at   TIMESTAMPTZ,
      expires_at   TIMESTAMPTZ NOT NULL,
      CONSTRAINT fellow_approval_state_valid CHECK (state IN ('pending','approved','rejected','withdrawn','expired')),
      CONSTRAINT fellow_approval_two_people CHECK (checker_id IS NULL OR checker_id <> maker_id)
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_approval_state_idx ON fellow_approval(state, created_at DESC);`);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_approval_maker_idx ON fellow_approval(maker_id, created_at DESC);`);
}

/** Owned, dated work items; the backbone of "nothing gets stuck" (§8). */
export async function ensureFellowTaskTable(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_task (
      task_id        TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      title          TEXT NOT NULL,
      detail         TEXT NOT NULL DEFAULT '',
      owner_id       TEXT NOT NULL,
      owner_email    TEXT NOT NULL DEFAULT '',
      created_by     TEXT NOT NULL,
      college_id     TEXT,
      object_type    TEXT,
      object_id      TEXT,
      status         TEXT NOT NULL DEFAULT 'not_started',
      blocked_reason TEXT,
      blocked_since  TIMESTAMPTZ,
      due_at         TIMESTAMPTZ,
      escalate_to    TEXT,
      escalated_at   TIMESTAMPTZ,
      done_at        TIMESTAMPTZ,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_task_status_valid CHECK (status IN ('not_started','in_progress','blocked','done')),
      CONSTRAINT fellow_task_blocked_reason CHECK (status <> 'blocked' OR blocked_reason IS NOT NULL)
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_task_owner_idx ON fellow_task(owner_id, status);`);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_task_open_idx ON fellow_task(status, due_at);`);
}

/** Rule-raised notices for one person. */
export async function ensureFellowAlertTable(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_alert (
      alert_id    TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      user_id     TEXT NOT NULL,
      kind        TEXT NOT NULL,
      title       TEXT NOT NULL,
      body        TEXT NOT NULL DEFAULT '',
      object_type TEXT,
      object_id   TEXT,
      college_id  TEXT,
      severity    TEXT NOT NULL DEFAULT 'info',
      read_at     TIMESTAMPTZ,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_alert_severity_valid CHECK (severity IN ('info','warning','critical'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_alert_user_idx ON fellow_alert(user_id, created_at DESC);`);
}

// ---------------------------------------------------------------------------
// Phase 1: college programmes, enrolment, slots
// ---------------------------------------------------------------------------

/** Checklist steps are tasks with a step key, so escalation and the digest cover them. */
export async function extendFellowTaskForSteps(): Promise<void> {
  await getPool().query(`ALTER TABLE fellow_task ADD COLUMN IF NOT EXISTS step_key TEXT;`);
  await getPool().query(`ALTER TABLE fellow_task ADD COLUMN IF NOT EXISTS evidence JSONB;`);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_task_object_idx ON fellow_task(object_type, object_id);`);
  await getPool().query(
    `CREATE UNIQUE INDEX IF NOT EXISTS fellow_task_step_idx ON fellow_task(object_id, step_key) WHERE step_key IS NOT NULL;`
  );
}

/** One Fellowship run at one college (a cohort). */
export async function ensureFellowProgrammeTable(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_programme (
      programme_id   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      college_id     TEXT NOT NULL,
      slug           TEXT NOT NULL UNIQUE,
      cohort_label   TEXT NOT NULL,
      stage          TEXT NOT NULL DEFAULT 'setup',
      advisor_id     TEXT NOT NULL,
      advisor_email  TEXT NOT NULL DEFAULT '',
      escalate_to    TEXT,
      test_date      DATE,
      lab_start      DATE,
      lab_end        DATE,
      branches       JSONB NOT NULL DEFAULT '[]',
      intro          TEXT NOT NULL DEFAULT '',
      fee_inr        INT NOT NULL DEFAULT 0,
      created_by     TEXT NOT NULL,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_programme_stage_valid CHECK (stage IN ('setup','enrolment','testing','lab','completed','cancelled')),
      CONSTRAINT fellow_programme_fee_valid CHECK (fee_inr >= 0)
    );
  `);
  await getPool().query(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_programme_cohort_idx ON fellow_programme(college_id, cohort_label);`);
}

export async function ensureFellowLabAuditTable(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_lab_audit (
      audit_id       TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id   TEXT NOT NULL,
      rooms          JSONB NOT NULL,
      bandwidth_mbps NUMERIC NOT NULL,
      power_backup   BOOLEAN NOT NULL,
      invigilators   INT NOT NULL,
      notes          TEXT NOT NULL DEFAULT '',
      pass           BOOLEAN NOT NULL,
      usable_seats   INT NOT NULL,
      reasons        JSONB NOT NULL DEFAULT '[]',
      submitted_by   TEXT NOT NULL,
      submitted_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_lab_audit_prog_idx ON fellow_lab_audit(programme_id, submitted_at DESC);`);
}

/** A roll-list import: previewed first, applied only as previewed. */
export async function ensureFellowImportTable(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_import (
      import_id    TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id TEXT NOT NULL,
      filename     TEXT NOT NULL DEFAULT '',
      rows         JSONB NOT NULL,
      report       JSONB NOT NULL,
      status       TEXT NOT NULL DEFAULT 'preview',
      created_by   TEXT NOT NULL,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      applied_at   TIMESTAMPTZ,
      CONSTRAINT fellow_import_status_valid CHECK (status IN ('preview','applied','discarded','stale'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_import_prog_idx ON fellow_import(programme_id, created_at DESC);`);
}

export async function ensureFellowEnrolmentTable(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_enrolment (
      enrol_id        TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id    TEXT NOT NULL,
      roll_no         TEXT NOT NULL,
      name            TEXT NOT NULL,
      email           TEXT,
      branch          TEXT,
      batch           TEXT,
      placed          BOOLEAN,
      status          TEXT NOT NULL DEFAULT 'listed',
      user_id         TEXT,
      consent_version TEXT,
      consented_at    TIMESTAMPTZ,
      registered_at   TIMESTAMPTZ,
      source          TEXT NOT NULL DEFAULT 'import',
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_enrolment_status_valid CHECK (status IN ('listed','registered','withdrawn')),
      CONSTRAINT fellow_enrolment_registered_consent CHECK (status <> 'registered' OR (user_id IS NOT NULL AND consent_version IS NOT NULL))
    );
  `);
  await getPool().query(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_enrolment_roll_idx ON fellow_enrolment(programme_id, roll_no);`);
  await getPool().query(
    `CREATE UNIQUE INDEX IF NOT EXISTS fellow_enrolment_user_idx ON fellow_enrolment(programme_id, user_id) WHERE user_id IS NOT NULL;`
  );
}

/** A registration whose roll number or email did not match the list; the advisor decides. */
export async function ensureFellowEnrolRequestTable(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_enrol_request (
      request_id      TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id    TEXT NOT NULL,
      user_id         TEXT NOT NULL,
      email           TEXT NOT NULL,
      roll_no         TEXT NOT NULL,
      name            TEXT NOT NULL,
      branch          TEXT,
      reason          TEXT NOT NULL,
      consent_version TEXT NOT NULL,
      status          TEXT NOT NULL DEFAULT 'pending',
      decided_by      TEXT,
      decided_note    TEXT,
      decided_at      TIMESTAMPTZ,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_enrol_request_status_valid CHECK (status IN ('pending','approved','rejected'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_enrol_request_prog_idx ON fellow_enrol_request(programme_id, status);`);
  await getPool().query(
    `CREATE UNIQUE INDEX IF NOT EXISTS fellow_enrol_request_open_idx ON fellow_enrol_request(programme_id, user_id) WHERE status = 'pending';`
  );
}

export async function ensureFellowSlotTables(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_slot (
      slot_id      TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id TEXT NOT NULL,
      starts_at    TIMESTAMPTZ NOT NULL,
      room         TEXT NOT NULL,
      capacity     INT NOT NULL,
      status       TEXT NOT NULL DEFAULT 'open',
      created_by   TEXT NOT NULL,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_slot_status_valid CHECK (status IN ('open','closed','cancelled')),
      CONSTRAINT fellow_slot_capacity_valid CHECK (capacity > 0)
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_slot_prog_idx ON fellow_slot(programme_id, starts_at);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_booking (
      booking_id    TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id  TEXT NOT NULL,
      slot_id       TEXT NOT NULL,
      enrol_id      TEXT NOT NULL,
      status        TEXT NOT NULL DEFAULT 'booked',
      booked_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      cancelled_at  TIMESTAMPTZ,
      cancel_reason TEXT,
      CONSTRAINT fellow_booking_status_valid CHECK (status IN ('booked','cancelled'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_booking_slot_idx ON fellow_booking(slot_id, status);`);
  await getPool().query(
    `CREATE UNIQUE INDEX IF NOT EXISTS fellow_booking_one_idx ON fellow_booking(programme_id, enrol_id) WHERE status = 'booked';`
  );
}

// ---------------------------------------------------------------------------
// Phase 2a: item bank, reviews, passages, blueprints
// ---------------------------------------------------------------------------

export async function ensureFellowItemTables(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_passage (
      passage_id  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      title       TEXT NOT NULL,
      body        TEXT NOT NULL,
      status      TEXT NOT NULL DEFAULT 'draft',
      author_id   TEXT NOT NULL,
      author_email TEXT NOT NULL DEFAULT '',
      approved_by TEXT,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_passage_status_valid CHECK (status IN ('draft','approved','retired'))
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_item (
      item_id      TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      code         TEXT NOT NULL UNIQUE,
      section      TEXT NOT NULL,
      domain       TEXT NOT NULL,
      difficulty   TEXT NOT NULL,
      kind         TEXT NOT NULL,
      stem         TEXT NOT NULL,
      options      JSONB NOT NULL DEFAULT '[]',
      answer       JSONB,
      coding       JSONB,
      explanation  TEXT NOT NULL DEFAULT '',
      passage_id   TEXT,
      source_type  TEXT NOT NULL DEFAULT 'original',
      source_note  TEXT NOT NULL DEFAULT '',
      status       TEXT NOT NULL DEFAULT 'draft',
      version      INT NOT NULL DEFAULT 1,
      author_id    TEXT NOT NULL,
      author_email TEXT NOT NULL DEFAULT '',
      checks       JSONB NOT NULL DEFAULT '{}',
      exposure     INT NOT NULL DEFAULT 0,
      p_value      NUMERIC,
      discrimination NUMERIC,
      retired_reason TEXT,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_item_section_valid CHECK (section IN ('A','B1','B2','C')),
      CONSTRAINT fellow_item_difficulty_valid CHECK (difficulty IN ('easy','medium','hard')),
      CONSTRAINT fellow_item_kind_valid CHECK (kind IN ('mcq_single','mcq_multi','numeric','coding')),
      CONSTRAINT fellow_item_status_valid CHECK (status IN ('draft','in_review','language_check','returned','approved','live','retired'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_item_slot_idx ON fellow_item(section, domain, difficulty, status);`);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_item_author_idx ON fellow_item(author_id, updated_at DESC);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_item_version (
      item_id   TEXT NOT NULL,
      version   INT NOT NULL,
      content   JSONB NOT NULL,
      edited_by TEXT NOT NULL,
      at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (item_id, version)
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_item_review (
      review_id      TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      item_id        TEXT NOT NULL,
      version        INT NOT NULL,
      stage          TEXT NOT NULL,
      reviewer_id    TEXT NOT NULL,
      reviewer_email TEXT NOT NULL DEFAULT '',
      given          JSONB,
      matched        BOOLEAN,
      verdict        TEXT NOT NULL,
      notes          TEXT NOT NULL DEFAULT '',
      at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_item_review_stage_valid CHECK (stage IN ('blind_solve','language')),
      CONSTRAINT fellow_item_review_verdict_valid CHECK (verdict IN ('pass','return'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_item_review_item_idx ON fellow_item_review(item_id, at DESC);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_blueprint (
      blueprint_id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      name         TEXT NOT NULL,
      purpose      TEXT NOT NULL,
      spec         JSONB NOT NULL,
      status       TEXT NOT NULL DEFAULT 'draft',
      created_by   TEXT NOT NULL,
      approval_id  TEXT,
      published_at TIMESTAMPTZ,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_blueprint_purpose_valid CHECK (purpose IN ('pilot','live')),
      CONSTRAINT fellow_blueprint_status_valid CHECK (status IN ('draft','pending','published','retired'))
    );
  `);
}

// ---------------------------------------------------------------------------
// Phase 2b: attempts, responses, scores, placements, incidents
// ---------------------------------------------------------------------------

export async function ensureFellowTestTables(): Promise<void> {
  await getPool().query(`ALTER TABLE fellow_programme ADD COLUMN IF NOT EXISTS blueprint_id TEXT;`);
  await getPool().query(`ALTER TABLE fellow_programme ADD COLUMN IF NOT EXISTS results_released_at TIMESTAMPTZ;`);
  await getPool().query(`ALTER TABLE fellow_slot ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ;`);
  await getPool().query(`ALTER TABLE fellow_slot ADD COLUMN IF NOT EXISTS started_by TEXT;`);
  await getPool().query(`ALTER TABLE fellow_item ADD COLUMN IF NOT EXISTS pilot_n INT;`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_attempt (
      attempt_id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id       TEXT NOT NULL,
      enrol_id           TEXT NOT NULL,
      user_id            TEXT NOT NULL,
      slot_id            TEXT NOT NULL,
      blueprint_id       TEXT NOT NULL,
      seed               BIGINT NOT NULL,
      paper              JSONB NOT NULL,
      status             TEXT NOT NULL DEFAULT 'in_progress',
      section_index      INT NOT NULL DEFAULT 0,
      section_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      extra_minutes      INT NOT NULL DEFAULT 0,
      strikes            INT NOT NULL DEFAULT 0,
      resit_required     BOOLEAN NOT NULL DEFAULT FALSE,
      void_reason        TEXT,
      last_seen_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      started_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      submitted_at       TIMESTAMPTZ,
      CONSTRAINT fellow_attempt_status_valid CHECK (status IN ('in_progress','submitted','auto_submitted','voided'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_attempt_prog_idx ON fellow_attempt(programme_id, status);`);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_attempt_slot_idx ON fellow_attempt(slot_id);`);
  await getPool().query(
    `CREATE UNIQUE INDEX IF NOT EXISTS fellow_attempt_one_idx ON fellow_attempt(programme_id, enrol_id) WHERE status <> 'voided';`
  );
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_response (
      attempt_id    TEXT NOT NULL,
      item_id       TEXT NOT NULL,
      answer        JSONB,
      code          JSONB,
      coding_status TEXT,
      coding_share  NUMERIC,
      coding_detail JSONB,
      saved_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (attempt_id, item_id),
      CONSTRAINT fellow_response_coding_status_valid CHECK (coding_status IS NULL OR coding_status IN ('pending','done','error'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_response_pending_idx ON fellow_response(coding_status) WHERE coding_status = 'pending';`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_score (
      attempt_id   TEXT PRIMARY KEY,
      programme_id TEXT NOT NULL,
      enrol_id     TEXT NOT NULL,
      sections     JSONB NOT NULL,
      domains      JSONB NOT NULL,
      track_score  NUMERIC NOT NULL,
      scored_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_score_prog_idx ON fellow_score(programme_id);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_placement (
      enrol_id     TEXT PRIMARY KEY,
      programme_id TEXT NOT NULL,
      track        TEXT NOT NULL,
      reasons      JSONB NOT NULL DEFAULT '[]',
      rule_version TEXT NOT NULL,
      basis        TEXT NOT NULL,
      placed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_placement_track_valid CHECK (track IN ('standard','development','fde')),
      CONSTRAINT fellow_placement_basis_valid CHECK (basis IN ('test','absent','resit_pending'))
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_incident (
      incident_id  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id TEXT NOT NULL,
      slot_id      TEXT,
      attempt_id   TEXT,
      kind         TEXT NOT NULL,
      note         TEXT NOT NULL DEFAULT '',
      by_id        TEXT NOT NULL,
      by_email     TEXT NOT NULL DEFAULT '',
      at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_incident_kind_valid CHECK (kind IN ('strike','power','network','unwell','device','extra_time','void','other'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_incident_prog_idx ON fellow_incident(programme_id, at DESC);`);
}

// ---------------------------------------------------------------------------
// Phase 3: delivery (pods, check-ins, logs, absences, remaps)
// ---------------------------------------------------------------------------

export async function ensureFellowDeliveryTables(): Promise<void> {
  await getPool().query(`ALTER TABLE fellow_programme ADD COLUMN IF NOT EXISTS holidays JSONB NOT NULL DEFAULT '[]';`);
  await getPool().query(`ALTER TABLE fellow_programme ADD COLUMN IF NOT EXISTS lab_ip_prefixes JSONB NOT NULL DEFAULT '[]';`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_pod (
      pod_id       TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id TEXT NOT NULL,
      track        TEXT NOT NULL,
      name         TEXT NOT NULL,
      mentor_id    TEXT,
      mentor_email TEXT,
      ta_id        TEXT,
      ta_email     TEXT,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_pod_track_valid CHECK (track IN ('standard','development','fde'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_pod_prog_idx ON fellow_pod(programme_id);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_pod_member (
      enrol_id     TEXT PRIMARY KEY,
      pod_id       TEXT NOT NULL,
      programme_id TEXT NOT NULL,
      assigned_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_pod_member_pod_idx ON fellow_pod_member(pod_id);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_checkin (
      checkin_id   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id TEXT NOT NULL,
      enrol_id     TEXT NOT NULL,
      day          DATE NOT NULL,
      in_at        TIMESTAMPTZ,
      out_at       TIMESTAMPTZ,
      in_ip        TEXT,
      out_ip       TEXT,
      corrected_by TEXT,
      correction   TEXT,
      CONSTRAINT fellow_checkin_order CHECK (out_at IS NULL OR in_at IS NULL OR out_at > in_at)
    );
  `);
  await getPool().query(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_checkin_day_idx ON fellow_checkin(enrol_id, day);`);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_checkin_prog_idx ON fellow_checkin(programme_id, day);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_daily_log (
      enrol_id   TEXT NOT NULL,
      day        DATE NOT NULL,
      text       TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (enrol_id, day)
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_absence (
      absence_id   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id TEXT NOT NULL,
      enrol_id     TEXT NOT NULL,
      day_from     DATE NOT NULL,
      day_to       DATE NOT NULL,
      kind         TEXT NOT NULL,
      detail       TEXT NOT NULL,
      evidence     TEXT,
      status       TEXT NOT NULL DEFAULT 'pending',
      decided_by   TEXT,
      decided_note TEXT,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      decided_at   TIMESTAMPTZ,
      CONSTRAINT fellow_absence_status_valid CHECK (status IN ('pending','approved','rejected')),
      CONSTRAINT fellow_absence_order CHECK (day_to >= day_from)
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_absence_prog_idx ON fellow_absence(programme_id, status);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_remap (
      remap_id     TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id TEXT NOT NULL,
      enrol_id     TEXT NOT NULL,
      from_track   TEXT NOT NULL,
      to_track     TEXT NOT NULL,
      trigger      TEXT NOT NULL,
      reason       TEXT NOT NULL,
      proposed_by  TEXT NOT NULL,
      status       TEXT NOT NULL DEFAULT 'proposed',
      decided_by   TEXT,
      decided_note TEXT,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      decided_at   TIMESTAMPTZ,
      CONSTRAINT fellow_remap_status_valid CHECK (status IN ('proposed','approved','rejected')),
      CONSTRAINT fellow_remap_two_people CHECK (decided_by IS NULL OR decided_by <> proposed_by)
    );
  `);
  await getPool().query(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_remap_open_idx ON fellow_remap(enrol_id) WHERE status = 'proposed';`);
}

// ---------------------------------------------------------------------------
// Phase 4: milestones, submissions, grades, vivas, appeals, integrity
// ---------------------------------------------------------------------------

export async function ensureFellowGradingTables(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_milestone (
      milestone_id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id TEXT NOT NULL,
      track        TEXT NOT NULL,
      number       INT NOT NULL,
      title        TEXT NOT NULL,
      brief        TEXT NOT NULL DEFAULT '',
      brief_key    TEXT NOT NULL,
      opens_at     TIMESTAMPTZ NOT NULL,
      due_at       TIMESTAMPTZ NOT NULL,
      viva_all     BOOLEAN NOT NULL DEFAULT FALSE,
      closed_at    TIMESTAMPTZ,
      released_at  TIMESTAMPTZ,
      seed         TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
      created_by   TEXT NOT NULL,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_milestone_track_valid CHECK (track IN ('standard','development','fde')),
      CONSTRAINT fellow_milestone_order CHECK (due_at > opens_at)
    );
  `);
  await getPool().query(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_milestone_one_idx ON fellow_milestone(programme_id, track, number);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_submission (
      submission_id  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      milestone_id   TEXT NOT NULL,
      enrol_id       TEXT NOT NULL,
      repo           TEXT NOT NULL,
      head_sha       TEXT NOT NULL DEFAULT '',
      submitted_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      late           BOOLEAN NOT NULL DEFAULT FALSE,
      files_count    INT NOT NULL DEFAULT 0,
      languages      JSONB NOT NULL DEFAULT '[]',
      commits        JSONB NOT NULL DEFAULT '[]',
      flags          JSONB NOT NULL DEFAULT '[]',
      fingerprints   JSONB NOT NULL DEFAULT '[]',
      viva_questions JSONB NOT NULL DEFAULT '[]'
    );
  `);
  await getPool().query(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_submission_one_idx ON fellow_submission(milestone_id, enrol_id);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_grade (
      submission_id TEXT NOT NULL,
      kind          TEXT NOT NULL,
      grader_id     TEXT NOT NULL,
      grader_email  TEXT NOT NULL DEFAULT '',
      works         NUMERIC NOT NULL,
      brief         NUMERIC NOT NULL,
      quality       NUMERIC NOT NULL,
      notes         TEXT NOT NULL DEFAULT '',
      signed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (submission_id, kind),
      CONSTRAINT fellow_grade_kind_valid CHECK (kind IN ('primary','second','moderated','appeal'))
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_double_mark (
      submission_id    TEXT PRIMARY KEY,
      second_grader_id TEXT NOT NULL,
      second_email     TEXT NOT NULL DEFAULT ''
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_viva (
      submission_id TEXT PRIMARY KEY,
      score         NUMERIC,
      notes         TEXT NOT NULL DEFAULT '',
      examiner_id   TEXT,
      done_at       TIMESTAMPTZ
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_appeal (
      appeal_id    TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      submission_id TEXT NOT NULL UNIQUE,
      enrol_id     TEXT NOT NULL,
      reason       TEXT NOT NULL,
      status       TEXT NOT NULL DEFAULT 'open',
      outcome      TEXT,
      decided_by   TEXT,
      note         TEXT,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      decided_at   TIMESTAMPTZ,
      CONSTRAINT fellow_appeal_status_valid CHECK (status IN ('open','decided')),
      CONSTRAINT fellow_appeal_outcome_valid CHECK (outcome IS NULL OR outcome IN ('kept','changed'))
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_integrity_case (
      case_id        TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      milestone_id   TEXT NOT NULL,
      kind           TEXT NOT NULL,
      submission_ids JSONB NOT NULL,
      evidence       JSONB NOT NULL,
      responses      JSONB NOT NULL DEFAULT '{}',
      status         TEXT NOT NULL DEFAULT 'open',
      confirmed_ids  JSONB NOT NULL DEFAULT '[]',
      decided_by     TEXT,
      faculty_email  TEXT,
      note           TEXT,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      decided_at     TIMESTAMPTZ,
      CONSTRAINT fellow_integrity_kind_valid CHECK (kind IN ('similarity','commit_pattern','viva')),
      CONSTRAINT fellow_integrity_status_valid CHECK (status IN ('open','cleared','confirmed'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_integrity_ms_idx ON fellow_integrity_case(milestone_id, status);`);
}

// ---------------------------------------------------------------------------
// Phase 5: agent lab
// ---------------------------------------------------------------------------

export async function ensureFellowAgentTables(): Promise<void> {
  await getPool().query(`ALTER TABLE fellow_programme ADD COLUMN IF NOT EXISTS llm_budget_usd NUMERIC NOT NULL DEFAULT 5;`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_agent_testset (
      testset_id      TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id    TEXT NOT NULL,
      brief_key       TEXT NOT NULL,
      seed            BIGINT NOT NULL,
      version         INT NOT NULL DEFAULT 1,
      cases           JSONB NOT NULL,
      status          TEXT NOT NULL DEFAULT 'draft',
      judge_enabled   BOOLEAN NOT NULL DEFAULT FALSE,
      judge_agreement NUMERIC,
      created_by      TEXT NOT NULL,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      published_at    TIMESTAMPTZ,
      CONSTRAINT fellow_agent_testset_status_valid CHECK (status IN ('draft','published','retired'))
    );
  `);
  await getPool().query(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_agent_testset_live_idx ON fellow_agent_testset(programme_id, brief_key) WHERE status = 'published';`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_agent (
      agent_id     TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id TEXT NOT NULL,
      enrol_id     TEXT NOT NULL,
      brief_key    TEXT NOT NULL,
      endpoint     TEXT NOT NULL,
      secret       TEXT NOT NULL DEFAULT '',
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await getPool().query(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_agent_one_idx ON fellow_agent(enrol_id, brief_key);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_agent_run (
      run_id        TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      agent_id      TEXT NOT NULL,
      enrol_id      TEXT NOT NULL,
      programme_id  TEXT NOT NULL,
      brief_key     TEXT NOT NULL,
      testset_id    TEXT NOT NULL,
      mode          TEXT NOT NULL,
      status        TEXT NOT NULL DEFAULT 'queued',
      requested_by  TEXT NOT NULL,
      summary       JSONB,
      readiness     NUMERIC,
      readiness_by  TEXT,
      readiness_note TEXT,
      error         TEXT,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      finished_at   TIMESTAMPTZ,
      CONSTRAINT fellow_agent_run_mode_valid CHECK (mode IN ('practice','graded','regression')),
      CONSTRAINT fellow_agent_run_status_valid CHECK (status IN ('queued','running','done','error'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_agent_run_agent_idx ON fellow_agent_run(agent_id, created_at DESC);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_agent_case (
      run_id       TEXT NOT NULL,
      case_id      TEXT NOT NULL,
      repeat       INT NOT NULL,
      reply        JSONB NOT NULL,
      score        JSONB NOT NULL,
      judge        JSONB,
      audit_needed BOOLEAN NOT NULL DEFAULT FALSE,
      audit        JSONB,
      PRIMARY KEY (run_id, case_id, repeat)
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_judge_label (
      label_id   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      testset_id TEXT NOT NULL,
      case_id    TEXT NOT NULL,
      answer     TEXT NOT NULL,
      human_pass BOOLEAN NOT NULL,
      judge_pass BOOLEAN,
      by_id      TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_gateway_key (
      enrol_id   TEXT PRIMARY KEY,
      key_hash   TEXT NOT NULL UNIQUE,
      prefix     TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS fellow_llm_usage (
      id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      enrol_id      TEXT NOT NULL,
      programme_id  TEXT NOT NULL,
      run_token     TEXT,
      model         TEXT NOT NULL,
      input_tokens  INT NOT NULL,
      output_tokens INT NOT NULL,
      usd           NUMERIC NOT NULL,
      at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_llm_usage_enrol_idx ON fellow_llm_usage(enrol_id);`);
  await getPool().query(`CREATE INDEX IF NOT EXISTS fellow_llm_usage_run_idx ON fellow_llm_usage(run_token);`);
}


// ---------------------------------------------------------------------------
// Phase 6: certification and demand
// ---------------------------------------------------------------------------

export async function ensureFellowCertDemandTables(): Promise<void> {
  const q = (t: string) => getPool().query(t);
  await q(`ALTER TABLE fellow_programme ADD COLUMN IF NOT EXISTS outcomes_published_at TIMESTAMPTZ;`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_cert_evidence (
      enrol_id       TEXT NOT NULL,
      kind           TEXT NOT NULL,
      key            TEXT NOT NULL DEFAULT '',
      score          NUMERIC NOT NULL,
      title          TEXT NOT NULL DEFAULT '',
      url            TEXT NOT NULL DEFAULT '',
      note           TEXT NOT NULL DEFAULT '',
      recorded_by    TEXT NOT NULL,
      recorded_email TEXT NOT NULL DEFAULT '',
      recorded_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (enrol_id, kind, key),
      CONSTRAINT fellow_cert_evidence_kind_valid CHECK (kind IN ('practical','capstone','agent')),
      CONSTRAINT fellow_cert_evidence_score_valid CHECK (score >= 0 AND score <= 100)
    );
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_cert_batch (
      batch_id     TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id TEXT NOT NULL,
      status       TEXT NOT NULL DEFAULT 'pending',
      students     JSONB NOT NULL,
      preview      JSONB NOT NULL DEFAULT '{}',
      approval_id  TEXT,
      proposed_by  TEXT NOT NULL,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      signed_at    TIMESTAMPTZ,
      CONSTRAINT fellow_cert_batch_status_valid CHECK (status IN ('pending','signed','closed'))
    );
  `);
  await q(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_cert_batch_pending_idx ON fellow_cert_batch(programme_id) WHERE status = 'pending';`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_certificate (
      serial            TEXT PRIMARY KEY,
      enrol_id          TEXT NOT NULL,
      programme_id      TEXT NOT NULL,
      batch_id          TEXT NOT NULL,
      user_id           TEXT NOT NULL,
      track             TEXT NOT NULL,
      grade             TEXT NOT NULL,
      issued_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      layer_valid_until TIMESTAMPTZ NOT NULL,
      status            TEXT NOT NULL DEFAULT 'active',
      revoked_at        TIMESTAMPTZ,
      revoke_reason     TEXT,
      demand_opt_in     BOOLEAN NOT NULL DEFAULT FALSE,
      CONSTRAINT fellow_certificate_status_valid CHECK (status IN ('active','revoked')),
      CONSTRAINT fellow_certificate_grade_valid CHECK (grade IN ('distinction','merit','pass'))
    );
  `);
  await q(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_certificate_one_idx ON fellow_certificate(enrol_id) WHERE status = 'active';`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_extension (
      extension_id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      enrol_id     TEXT NOT NULL UNIQUE,
      programme_id TEXT NOT NULL,
      reason       TEXT NOT NULL,
      conditions   JSONB NOT NULL,
      due_at       TIMESTAMPTZ NOT NULL,
      status       TEXT NOT NULL DEFAULT 'open',
      created_by   TEXT NOT NULL,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      closed_at    TIMESTAMPTZ,
      CONSTRAINT fellow_extension_status_valid CHECK (status IN ('open','met','lapsed'))
    );
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_employer (
      employer_id   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      name          TEXT NOT NULL,
      website       TEXT NOT NULL DEFAULT '',
      stage         TEXT NOT NULL DEFAULT 'lead',
      owner_id      TEXT NOT NULL,
      owner_email   TEXT NOT NULL DEFAULT '',
      recruiter_id  TEXT,
      contact_name  TEXT NOT NULL DEFAULT '',
      contact_email TEXT NOT NULL DEFAULT '',
      roles         TEXT NOT NULL DEFAULT '',
      tracks        JSONB NOT NULL DEFAULT '[]',
      last_activity TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      stale_alerted TIMESTAMPTZ,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_employer_stage_valid CHECK (stage IN ('lead','contacted','interested','mou','active','repeat','lost'))
    );
  `);
  await q(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_employer_name_idx ON fellow_employer(LOWER(name));`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_employer_activity (
      activity_id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      employer_id TEXT NOT NULL,
      kind        TEXT NOT NULL,
      text        TEXT NOT NULL,
      actor_id    TEXT NOT NULL,
      actor_email TEXT NOT NULL DEFAULT '',
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_employer_activity_kind_valid CHECK (kind IN ('note','call','email','meeting','stage','brief'))
    );
  `);
  await q(`CREATE INDEX IF NOT EXISTS fellow_employer_activity_idx ON fellow_employer_activity(employer_id, created_at DESC);`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_demo_day (
      demo_id      TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id TEXT NOT NULL,
      title        TEXT NOT NULL,
      starts_at    TIMESTAMPTZ NOT NULL,
      venue        TEXT NOT NULL DEFAULT '',
      slot_minutes INT NOT NULL DEFAULT 15,
      status       TEXT NOT NULL DEFAULT 'scheduled',
      created_by   TEXT NOT NULL,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_demo_day_status_valid CHECK (status IN ('scheduled','done','cancelled'))
    );
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_demo_slot (
      slot_id       TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      demo_id       TEXT NOT NULL,
      slot_at       TIMESTAMPTZ NOT NULL,
      enrol_id      TEXT,
      project_title TEXT NOT NULL DEFAULT '',
      project_url   TEXT NOT NULL DEFAULT '',
      booked_at     TIMESTAMPTZ
    );
  `);
  await q(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_demo_slot_one_idx ON fellow_demo_slot(demo_id, enrol_id) WHERE enrol_id IS NOT NULL;`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_demo_invite (
      demo_id     TEXT NOT NULL,
      employer_id TEXT NOT NULL,
      status      TEXT NOT NULL DEFAULT 'invited',
      invited_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (demo_id, employer_id),
      CONSTRAINT fellow_demo_invite_status_valid CHECK (status IN ('invited','attending','declined'))
    );
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_interview (
      interview_id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      employer_id  TEXT NOT NULL,
      enrol_id     TEXT NOT NULL,
      programme_id TEXT NOT NULL,
      demo_id      TEXT,
      role         TEXT NOT NULL,
      proposed_at  TIMESTAMPTZ NOT NULL,
      status       TEXT NOT NULL DEFAULT 'requested',
      note         TEXT NOT NULL DEFAULT '',
      created_by   TEXT NOT NULL,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      decided_at   TIMESTAMPTZ,
      CONSTRAINT fellow_interview_status_valid CHECK (status IN ('requested','accepted','declined','withdrawn','done','no_show'))
    );
  `);
  await q(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_interview_open_idx ON fellow_interview(employer_id, enrol_id) WHERE status IN ('requested','accepted');`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_outcome (
      outcome_id    TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      enrol_id      TEXT NOT NULL,
      programme_id  TEXT NOT NULL,
      kind          TEXT NOT NULL,
      employer_id   TEXT,
      employer_name TEXT NOT NULL,
      ctc_band      TEXT,
      gig_value_inr NUMERIC,
      occurred_on   DATE NOT NULL,
      reported_by   TEXT NOT NULL,
      reporter_kind TEXT NOT NULL,
      status        TEXT NOT NULL DEFAULT 'pending',
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      confirmed_at  TIMESTAMPTZ,
      CONSTRAINT fellow_outcome_kind_valid CHECK (kind IN ('interview','offer','gig','joined')),
      CONSTRAINT fellow_outcome_status_valid CHECK (status IN ('pending','confirmed','disputed')),
      CONSTRAINT fellow_outcome_reporter_valid CHECK (reporter_kind IN ('student','staff'))
    );
  `);
  await q(`CREATE INDEX IF NOT EXISTS fellow_outcome_prog_idx ON fellow_outcome(programme_id, status);`);
}

// ---------------------------------------------------------------------------
// Phase 7: sales CRM, proposals, MoU, sequences, student campaigns
// ---------------------------------------------------------------------------

export async function ensureFellowSalesTables(): Promise<void> {
  const q = (t: string) => getPool().query(t);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_setting (
      key        TEXT PRIMARY KEY,
      value      JSONB NOT NULL,
      updated_by TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_lead (
      lead_id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      name                TEXT NOT NULL,
      city                TEXT NOT NULL DEFAULT '',
      state               TEXT NOT NULL DEFAULT '',
      university          TEXT NOT NULL DEFAULT '',
      aishe_code          TEXT,
      website             TEXT NOT NULL DEFAULT '',
      domain              TEXT,
      approvals           TEXT NOT NULL DEFAULT '',
      branches            JSONB NOT NULL DEFAULT '[]',
      final_year_size     INT,
      lab_seats           INT,
      bandwidth_link_sent BOOLEAN NOT NULL DEFAULT FALSE,
      budget_window       TEXT NOT NULL DEFAULT '',
      source              TEXT NOT NULL DEFAULT 'manual',
      owner_id            TEXT,
      owner_email         TEXT NOT NULL DEFAULT '',
      stage               TEXT NOT NULL DEFAULT 'lead',
      value_inr           NUMERIC NOT NULL DEFAULT 0,
      expected_close      DATE,
      next_step           TEXT NOT NULL DEFAULT '',
      next_step_at        TIMESTAMPTZ,
      lost_reason         TEXT,
      lost_note           TEXT,
      college_id          TEXT,
      programme_id        TEXT,
      last_activity       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      stale_alerted       TIMESTAMPTZ,
      stale_escalated     TIMESTAMPTZ,
      created_by          TEXT NOT NULL,
      created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_lead_stage_valid CHECK (stage IN ('lead','contacted','qualified','demo','proposal','negotiation','mou_signed','onboarding','live','renewal','lost'))
    );
  `);
  await q(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_lead_aishe_idx ON fellow_lead(aishe_code) WHERE aishe_code IS NOT NULL;`);
  await q(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_lead_domain_idx ON fellow_lead(domain) WHERE domain IS NOT NULL;`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_lead_contact (
      contact_id     TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      lead_id        TEXT NOT NULL,
      name           TEXT NOT NULL,
      role           TEXT NOT NULL DEFAULT '',
      email          TEXT NOT NULL DEFAULT '',
      phone          TEXT NOT NULL DEFAULT '',
      decision_maker BOOLEAN NOT NULL DEFAULT FALSE,
      lawful_basis   TEXT NOT NULL,
      basis_note     TEXT NOT NULL DEFAULT '',
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_lead_contact_basis_valid CHECK (lawful_basis IN ('consent','legitimate_interest'))
    );
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_lead_activity (
      activity_id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      lead_id     TEXT NOT NULL,
      kind        TEXT NOT NULL,
      text        TEXT NOT NULL,
      at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      case_study  BOOLEAN NOT NULL DEFAULT FALSE,
      actor_id    TEXT NOT NULL,
      actor_email TEXT NOT NULL DEFAULT '',
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_lead_activity_kind_valid CHECK (kind IN ('call','meeting','email','visit','note','demo','reference_visit','outcome_report','stage','proposal','mou','website'))
    );
  `);
  await q(`CREATE INDEX IF NOT EXISTS fellow_lead_activity_idx ON fellow_lead_activity(lead_id, created_at DESC);`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_proposal (
      proposal_id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      lead_id     TEXT NOT NULL,
      version     INT NOT NULL,
      inputs      JSONB NOT NULL,
      quote       JSONB NOT NULL,
      pricing     JSONB NOT NULL,
      notes       TEXT NOT NULL DEFAULT '',
      status      TEXT NOT NULL DEFAULT 'draft',
      approval_id TEXT,
      created_by  TEXT NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      sent_at     TIMESTAMPTZ,
      CONSTRAINT fellow_proposal_status_valid CHECK (status IN ('pending','approved','rejected','sent','superseded'))
    );
  `);
  await q(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_proposal_ver_idx ON fellow_proposal(lead_id, version);`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_mou (
      mou_id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      lead_id        TEXT NOT NULL,
      version        INT NOT NULL,
      proposal_id    TEXT NOT NULL,
      cohort         TEXT NOT NULL,
      std_version    TEXT NOT NULL,
      clauses        JSONB NOT NULL,
      diff           JSONB NOT NULL,
      status         TEXT NOT NULL DEFAULT 'draft',
      approval_id    TEXT,
      signed_pdf     TEXT,
      signed_by_name TEXT,
      signed_on      DATE,
      created_by     TEXT NOT NULL,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      signed_at      TIMESTAMPTZ,
      CONSTRAINT fellow_mou_status_valid CHECK (status IN ('draft','pending','approved','signed','superseded'))
    );
  `);
  await q(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_mou_ver_idx ON fellow_mou(lead_id, version);`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_sequence (
      sequence_id        TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      name               TEXT NOT NULL,
      steps              JSONB NOT NULL,
      status             TEXT NOT NULL DEFAULT 'active',
      claims_approval_id TEXT,
      created_by         TEXT NOT NULL,
      created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_sequence_status_valid CHECK (status IN ('active','archived'))
    );
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_sequence_enrol (
      seq_enrol_id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      sequence_id  TEXT NOT NULL,
      contact_id   TEXT NOT NULL,
      lead_id      TEXT NOT NULL,
      step         INT NOT NULL DEFAULT 0,
      started_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      next_at      TIMESTAMPTZ NOT NULL,
      status       TEXT NOT NULL DEFAULT 'active',
      stop_reason  TEXT,
      created_by   TEXT NOT NULL,
      CONSTRAINT fellow_sequence_enrol_status_valid CHECK (status IN ('active','done','stopped'))
    );
  `);
  await q(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_sequence_enrol_one_idx ON fellow_sequence_enrol(sequence_id, contact_id);`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_campaign (
      campaign_id        TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id       TEXT NOT NULL,
      name               TEXT NOT NULL,
      audience           TEXT NOT NULL,
      subject            TEXT NOT NULL,
      body               TEXT NOT NULL,
      cta                TEXT NOT NULL DEFAULT 'page',
      status             TEXT NOT NULL DEFAULT 'draft',
      claims_approval_id TEXT,
      approval_id        TEXT,
      recipients         INT NOT NULL DEFAULT 0,
      stats              JSONB NOT NULL DEFAULT '{}',
      created_by         TEXT NOT NULL,
      created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      sent_at            TIMESTAMPTZ,
      CONSTRAINT fellow_campaign_status_valid CHECK (status IN ('draft','pending','sent','cancelled')),
      CONSTRAINT fellow_campaign_audience_valid CHECK (audience IN ('not_registered','registered_no_slot','registered'))
    );
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_campaign_send (
      campaign_id TEXT NOT NULL,
      enrol_id    TEXT NOT NULL,
      channel     TEXT NOT NULL,
      status      TEXT NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (campaign_id, enrol_id),
      CONSTRAINT fellow_campaign_send_status_valid CHECK (status IN ('queued','skipped_cap','skipped_unsubscribed','skipped_no_email'))
    );
  `);
  await q(`CREATE INDEX IF NOT EXISTS fellow_campaign_send_enrol_idx ON fellow_campaign_send(enrol_id, created_at DESC);`);
}

// ---------------------------------------------------------------------------
// Phase 8: finance, people, support
// ---------------------------------------------------------------------------

export async function ensureFellowOpsTables(): Promise<void> {
  const q = (t: string) => getPool().query(t);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_invoice (
      invoice_id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id        TEXT NOT NULL,
      number              TEXT UNIQUE,
      kind                TEXT NOT NULL,
      schedule_key        TEXT,
      description         TEXT NOT NULL,
      amount_inr          NUMERIC NOT NULL,
      gst_pct             NUMERIC NOT NULL,
      gst_inr             NUMERIC NOT NULL,
      total_inr           NUMERIC NOT NULL,
      due_on              DATE NOT NULL,
      status              TEXT NOT NULL DEFAULT 'draft',
      bill_to             TEXT NOT NULL DEFAULT '',
      college_gstin       TEXT NOT NULL DEFAULT '',
      notes               TEXT NOT NULL DEFAULT '',
      issued_at           TIMESTAMPTZ,
      reminded_finance_at TIMESTAMPTZ,
      reminded_advisor_at TIMESTAMPTZ,
      created_by          TEXT NOT NULL,
      created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_invoice_kind_valid CHECK (kind IN ('advance','milestone','outcome','other')),
      CONSTRAINT fellow_invoice_status_valid CHECK (status IN ('draft','issued','part_paid','paid','cancelled')),
      CONSTRAINT fellow_invoice_amount_valid CHECK (amount_inr > 0)
    );
  `);
  await q(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_invoice_sched_idx ON fellow_invoice(programme_id, schedule_key) WHERE schedule_key IS NOT NULL;`);
  await q(`CREATE TABLE IF NOT EXISTS fellow_invoice_seq (fy TEXT PRIMARY KEY, last INT NOT NULL);`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_payment (
      payment_id  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      invoice_id  TEXT NOT NULL,
      amount_inr  NUMERIC NOT NULL,
      received_on DATE NOT NULL,
      method      TEXT NOT NULL,
      reference   TEXT NOT NULL,
      recorded_by TEXT NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_payment_amount_valid CHECK (amount_inr > 0),
      CONSTRAINT fellow_payment_method_valid CHECK (method IN ('bank','upi','cheque','other'))
    );
  `);
  await q(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_payment_ref_idx ON fellow_payment(invoice_id, reference);`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_credit (
      credit_id      TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id   TEXT NOT NULL,
      invoice_id     TEXT,
      kind           TEXT NOT NULL,
      guarantee_item TEXT,
      amount_inr     NUMERIC NOT NULL,
      extra_weeks    INT NOT NULL DEFAULT 0,
      reason         TEXT NOT NULL,
      status         TEXT NOT NULL DEFAULT 'pending',
      approval_id    TEXT,
      created_by     TEXT NOT NULL,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      decided_at     TIMESTAMPTZ,
      CONSTRAINT fellow_credit_kind_valid CHECK (kind IN ('credit','refund')),
      CONSTRAINT fellow_credit_status_valid CHECK (status IN ('pending','approved','rejected'))
    );
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_cost (
      cost_id      TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      programme_id TEXT NOT NULL,
      kind         TEXT NOT NULL,
      month        DATE NOT NULL,
      amount_inr   NUMERIC NOT NULL,
      note         TEXT NOT NULL DEFAULT '',
      recorded_by  TEXT NOT NULL,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_cost_kind_valid CHECK (kind IN ('mentor','ta','llm','travel','venue','other')),
      CONSTRAINT fellow_cost_amount_valid CHECK (amount_inr > 0)
    );
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_candidate (
      candidate_id   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      name           TEXT NOT NULL,
      email          TEXT NOT NULL,
      phone          TEXT NOT NULL DEFAULT '',
      role           TEXT NOT NULL,
      track          TEXT,
      city           TEXT NOT NULL DEFAULT '',
      source         TEXT NOT NULL DEFAULT '',
      stage          TEXT NOT NULL DEFAULT 'applied',
      trial_score    NUMERIC,
      notes          TEXT NOT NULL DEFAULT '',
      decided_reason TEXT,
      owner_id       TEXT NOT NULL,
      owner_email    TEXT NOT NULL DEFAULT '',
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_candidate_role_valid CHECK (role IN ('mentor','ta')),
      CONSTRAINT fellow_candidate_stage_valid CHECK (stage IN ('applied','screened','trial','hired','rejected','withdrawn'))
    );
  `);
  await q(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_candidate_email_idx ON fellow_candidate(LOWER(email), role) WHERE stage NOT IN ('rejected','withdrawn');`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_training (
      training_id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      user_id     TEXT NOT NULL,
      email       TEXT NOT NULL,
      kind        TEXT NOT NULL,
      title       TEXT NOT NULL,
      held_on     DATE NOT NULL,
      evidence    TEXT NOT NULL DEFAULT '',
      recorded_by TEXT NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_training_kind_valid CHECK (kind IN ('onboarding','facilitator_credential','calibration','other'))
    );
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_ticket (
      ticket_id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      number            SERIAL,
      programme_id      TEXT,
      college_id        TEXT,
      requester_kind    TEXT NOT NULL,
      requester_user_id TEXT,
      requester_name    TEXT NOT NULL,
      requester_email   TEXT NOT NULL DEFAULT '',
      enrol_id          TEXT,
      category          TEXT NOT NULL,
      issue             TEXT,
      subject           TEXT NOT NULL,
      priority          TEXT NOT NULL DEFAULT 'normal',
      level             INT NOT NULL DEFAULT 0,
      status            TEXT NOT NULL DEFAULT 'open',
      assignee_id       TEXT,
      assignee_email    TEXT,
      test_day          BOOLEAN NOT NULL DEFAULT FALSE,
      sla_due_at        TIMESTAMPTZ NOT NULL,
      breached_at       TIMESTAMPTZ,
      first_response_at TIMESTAMPTZ,
      resolved_at       TIMESTAMPTZ,
      created_by        TEXT NOT NULL,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_ticket_kind_valid CHECK (requester_kind IN ('student','college_staff','recruiter','staff')),
      CONSTRAINT fellow_ticket_status_valid CHECK (status IN ('open','waiting','resolved','closed')),
      CONSTRAINT fellow_ticket_level_valid CHECK (level BETWEEN 0 AND 3),
      CONSTRAINT fellow_ticket_priority_valid CHECK (priority IN ('low','normal','high','urgent'))
    );
  `);
  await q(`CREATE INDEX IF NOT EXISTS fellow_ticket_open_idx ON fellow_ticket(status, sla_due_at);`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_ticket_event (
      event_id    TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      ticket_id   TEXT NOT NULL,
      kind        TEXT NOT NULL,
      body        TEXT NOT NULL DEFAULT '',
      internal    BOOLEAN NOT NULL DEFAULT FALSE,
      author_id   TEXT,
      author_name TEXT NOT NULL DEFAULT '',
      author_kind TEXT NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fellow_ticket_event_kind_valid CHECK (kind IN ('message','note','status','escalation','assign','level'))
    );
  `);
  await q(`CREATE INDEX IF NOT EXISTS fellow_ticket_event_idx ON fellow_ticket_event(ticket_id, created_at);`);
  await q(`
    CREATE TABLE IF NOT EXISTS fellow_ticket_macro (
      macro_id   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      title      TEXT NOT NULL,
      body       TEXT NOT NULL,
      category   TEXT,
      created_by TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await q(`CREATE TABLE IF NOT EXISTS fellow_ticket_pattern (issue_key TEXT NOT NULL, week_start DATE NOT NULL, alerted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (issue_key, week_start));`);
}
/**
 * E8d-2: the entry test can run on TiEEdu Exam (fellowship/examPortal.ts).
 * Off unless a programme turns it on.
 */
export async function ensureFellowExamPortal(): Promise<void> {
  const q = (t: string) => getPool().query(t);
  await q(`ALTER TABLE fellow_programme ADD COLUMN IF NOT EXISTS exam_portal JSONB;`);
  await q(`ALTER TABLE fellow_slot ADD COLUMN IF NOT EXISTS exam_sitting_id TEXT;`);
  await q(`ALTER TABLE fellow_attempt ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'hq';`);
  await q(`ALTER TABLE fellow_attempt ADD COLUMN IF NOT EXISTS exam_attempt_id TEXT;`);
  await q(`ALTER TABLE fellow_attempt ADD COLUMN IF NOT EXISTS exam_flagged BOOLEAN NOT NULL DEFAULT FALSE;`);
  /** NULL = not reviewed yet; 'clear' | 'invalid' from TiEEdu Exam's integrity review. */
  await q(`ALTER TABLE fellow_attempt ADD COLUMN IF NOT EXISTS integrity TEXT;`);
  await q(`CREATE UNIQUE INDEX IF NOT EXISTS fellow_attempt_exam_idx ON fellow_attempt(exam_attempt_id) WHERE exam_attempt_id IS NOT NULL;`);
}

export async function runFellowshipMigrations(): Promise<boolean> {
  if (!(await isDbReachable(6000))) {
    console.log('💡 [HQ] PostgreSQL unreachable or not configured — Fellowship HQ will answer 503. (Requires DATABASE_URL.)');
    return false;
  }
  try {
    await ensureFellowAccessTable();
    await ensureFellowAuditTable();
    await ensureFellowApprovalTable();
    await ensureFellowTaskTable();
    await ensureFellowAlertTable();
    await extendFellowTaskForSteps();
    await ensureFellowProgrammeTable();
    await ensureFellowLabAuditTable();
    await ensureFellowImportTable();
    await ensureFellowEnrolmentTable();
    await ensureFellowEnrolRequestTable();
    await ensureFellowSlotTables();
    await ensureFellowItemTables();
    await ensureFellowTestTables();
    await ensureFellowDeliveryTables();
    await ensureFellowGradingTables();
    await ensureFellowAgentTables();
    await ensureFellowCertDemandTables();
    await ensureFellowSalesTables();
    await ensureFellowOpsTables();
    await ensureFellowExamPortal();
    console.log('✅ [HQ] Schema ready (access, audit, approval, task, alert, programme, lab audit, import, enrolment, request, slot, booking, item bank, blueprint, attempt, response, score, placement, incident, pod, check-in, log, absence, remap, milestone, submission, grade, viva, appeal, integrity, agent lab, certificates, employers, demo days, outcomes, sales CRM, proposals, MoU, sequences, campaigns, invoices, payments, credits, costs, hiring, training, tickets).');
    return true;
  } catch (err: any) {
    console.log('💡 [HQ] Migration failed: ' + err.message);
    return false;
  }
}

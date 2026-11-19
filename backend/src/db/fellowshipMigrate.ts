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
    console.log('✅ [HQ] Schema ready (access, audit, approval, task, alert).');
    return true;
  } catch (err: any) {
    console.log('💡 [HQ] Migration failed: ' + err.message);
    return false;
  }
}

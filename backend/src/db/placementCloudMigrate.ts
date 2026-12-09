import { getPool, isDbReachable } from './client';

/**
 * Placement Cloud (TPO_PLACEMENT_CLOUD_PLAN.md) — tables added on top of the
 * placement_* schema in placementMigrate.ts.
 *
 * Every table here carries `college_id` and is protected by PostgreSQL
 * row-level security as a SECOND wall (plan §9.1). The first wall is the
 * application: every query names the college from the login grant. The second
 * wall means a query that forgets that WHERE still returns nothing, because
 * the policy compares each row with `app.college_id`, which only
 * `withCollege()` (placement/tenant.ts) sets, per transaction.
 *
 * `app.college_id = '*'` is the platform super admin's cross-college view.
 *
 * Honest limit: PostgreSQL superusers and roles with BYPASSRLS skip every
 * policy, even with FORCE. `placementRlsStatus()` reports whether the app's
 * own database role is one of those, so the operator can see whether the
 * second wall is actually up (it is logged at boot).
 */

export const PLACEMENT_CLOUD_RLS_TABLES = [
  'placement_academic_term',
  'placement_student_extra',
  'placement_view_log',
  'placement_skill_evidence',
  'placement_skill_level',
] as const;

/** One statement per query: some drivers (and PGlite) refuse multi-statement strings. */
const policySql = (table: string): string[] => [
  `ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`,
  `ALTER TABLE ${table} FORCE ROW LEVEL SECURITY`,
  `DROP POLICY IF EXISTS ${table}_tenant ON ${table}`,
  `CREATE POLICY ${table}_tenant ON ${table}
    USING (college_id = current_setting('app.college_id', true) OR current_setting('app.college_id', true) = '*')
    WITH CHECK (college_id = current_setting('app.college_id', true) OR current_setting('app.college_id', true) = '*')`,
];

/** Semester-wise academics, one row per student per term (plan M1.2). */
export async function ensurePlacementAcademicTermTable(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS placement_academic_term (
      college_id        TEXT NOT NULL,
      roll_no           TEXT NOT NULL,
      term_no           INT NOT NULL,
      sgpa              NUMERIC(4,2),
      cgpa              NUMERIC(4,2),
      backlogs_live     INT NOT NULL DEFAULT 0,
      backlogs_cleared  INT NOT NULL DEFAULT 0,
      credits           INT,
      source            TEXT NOT NULL DEFAULT 'import',
      updated_by        TEXT,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (college_id, roll_no, term_no),
      CONSTRAINT placement_at_term_range CHECK (term_no BETWEEN 1 AND 12),
      CONSTRAINT placement_at_sgpa_range CHECK (sgpa IS NULL OR (sgpa >= 0 AND sgpa <= 10)),
      CONSTRAINT placement_at_cgpa_range CHECK (cgpa IS NULL OR (cgpa >= 0 AND cgpa <= 10)),
      CONSTRAINT placement_at_backlogs CHECK (backlogs_live >= 0 AND backlogs_cleared >= 0)
    );
  `);
}

/**
 * Per-student facts that are not in the college's masterfile: mentor,
 * preferences, opt-out, self-declared links and projects (plan M1.4, M1.9).
 * `mentor_user_id` is what scopes a faculty mentor to their mentees.
 */
export async function ensurePlacementStudentExtraTable(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS placement_student_extra (
      college_id      TEXT NOT NULL,
      roll_no         TEXT NOT NULL,
      mentor_user_id  TEXT,
      preferences     JSONB NOT NULL DEFAULT '{}',
      links           JSONB NOT NULL DEFAULT '{}',
      projects        JSONB NOT NULL DEFAULT '[]',
      opt_out         TEXT,
      opt_out_reason  TEXT,
      updated_by      TEXT,
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (college_id, roll_no),
      CONSTRAINT placement_se_opt_out CHECK (opt_out IS NULL OR opt_out IN ('higher_studies','entrepreneurship','not_interested','other'))
    );
  `);
  await getPool().query(
    `CREATE INDEX IF NOT EXISTS placement_se_mentor_idx ON placement_student_extra(college_id, mentor_user_id);`
  );
}

/**
 * Who opened which named record, and who revealed which contact field
 * (plan §9.4, §9.6). Separate from placement_audit (which records CHANGES):
 * views are high-volume and drive the insider-scraping alarm.
 */
export async function ensurePlacementViewLogTable(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS placement_view_log (
      id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      college_id  TEXT NOT NULL,
      user_id     TEXT NOT NULL,
      roll_no     TEXT,
      kind        TEXT NOT NULL,
      field       TEXT,
      at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT placement_vl_kind CHECK (kind IN ('profile','reveal','export','list'))
    );
  `);
  await getPool().query(
    `CREATE INDEX IF NOT EXISTS placement_vl_user_idx ON placement_view_log(college_id, user_id, at DESC);`
  );
  await getPool().query(
    `CREATE INDEX IF NOT EXISTS placement_vl_roll_idx ON placement_view_log(college_id, roll_no, at DESC);`
  );
}

/**
 * Staff two-factor sign-in (plan §9.3). Per person, not per college: one
 * authenticator covers every college a person works for. Not RLS-scoped
 * because it is keyed by user, and only placement/twofa.ts reads it.
 */
export async function ensurePlacementStaff2faTable(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS placement_staff_2fa (
      user_id         TEXT PRIMARY KEY,
      secret          TEXT,
      pending_secret  TEXT,
      enabled_at      TIMESTAMPTZ,
      last_counter    BIGINT,
      recovery        JSONB NOT NULL DEFAULT '[]',
      failures        INT NOT NULL DEFAULT 0,
      locked_until    TIMESTAMPTZ,
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

/**
 * Skill Passport (plan §3, P2). Evidence = one scored test (or one section of
 * it) for one skill; levels are derived from evidence by placement/skills.ts
 * and stored so the workbench can filter "React level 3+" with one indexed read.
 * Rebuilt per college by placement/skillSync.ts.
 */
export async function ensurePlacementSkillTables(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS placement_skill_evidence (
      college_id  TEXT NOT NULL,
      roll_no     TEXT NOT NULL,
      ref         TEXT NOT NULL,
      skill_id    TEXT NOT NULL,
      attempt_id  TEXT NOT NULL,
      test_slug   TEXT NOT NULL,
      test_name   TEXT NOT NULL,
      part        TEXT,
      score_pct   INT NOT NULL,
      source      TEXT NOT NULL,
      held        BOOLEAN NOT NULL DEFAULT FALSE,
      taken_at    TIMESTAMPTZ NOT NULL,
      synced_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (college_id, roll_no, ref),
      CONSTRAINT placement_sev_score CHECK (score_pct BETWEEN 0 AND 100),
      CONSTRAINT placement_sev_source CHECK (source IN ('exam','practice'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS placement_sev_skill_idx ON placement_skill_evidence(college_id, roll_no, skill_id);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS placement_skill_level (
      college_id   TEXT NOT NULL,
      roll_no      TEXT NOT NULL,
      skill_id     TEXT NOT NULL,
      level        INT NOT NULL,
      score        INT NOT NULL,
      confidence   TEXT NOT NULL,
      evidence     INT NOT NULL,
      proctored    INT NOT NULL,
      last_at      TIMESTAMPTZ,
      capped       BOOLEAN NOT NULL DEFAULT FALSE,
      computed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (college_id, roll_no, skill_id),
      CONSTRAINT placement_sl_level CHECK (level BETWEEN 0 AND 5),
      CONSTRAINT placement_sl_conf CHECK (confidence IN ('low','medium','high'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS placement_sl_filter_idx ON placement_skill_level(college_id, skill_id, level);`);
}

export async function ensurePlacementCloudRls(): Promise<void> {
  for (const t of PLACEMENT_CLOUD_RLS_TABLES) {
    for (const sql of policySql(t)) await getPool().query(sql);
  }
}

/** Is the second wall effective for the role this server connects as? */
export async function placementRlsStatus(): Promise<{ role: string; effective: boolean; reason: string | null }> {
  const r = await getPool().query(
    `SELECT current_user AS role, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`
  );
  const row = r.rows?.[0] || {};
  const bypass = Boolean(row.rolsuper) || Boolean(row.rolbypassrls);
  return {
    role: String(row.role || ''),
    effective: !bypass,
    reason: bypass
      ? `database role "${row.role}" is ${row.rolsuper ? 'a superuser' : 'BYPASSRLS'}; row-level security is skipped. Connect as a normal role to turn the second wall on.`
      : null,
  };
}

/** Runs after runPlacementMigrations (the base tables must exist). */
export async function runPlacementCloudMigrations(): Promise<boolean> {
  if (!(await isDbReachable(6000))) return false;
  try {
    await ensurePlacementAcademicTermTable();
    await ensurePlacementStudentExtraTable();
    await ensurePlacementViewLogTable();
    await ensurePlacementStaff2faTable();
    await ensurePlacementSkillTables();
    await ensurePlacementCloudRls();
    const rls = await placementRlsStatus().catch(() => null);
    if (rls && !rls.effective) console.log(`⚠️  [PlacementCloud] Second wall OFF: ${rls.reason}`);
    console.log('✅ [PlacementCloud] Schema ready (academic terms, student extra, view log; RLS policies on).');
    return true;
  } catch (err: any) {
    console.log('💡 [PlacementCloud] Migration failed: ' + err.message);
    return false;
  }
}

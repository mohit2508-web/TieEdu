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
  'placement_company_campus',
  'pc_drive',
  'pc_drive_candidate',
  'pc_policy',
  'pc_notice',
  'pc_notice_read',
  'pc_export',
  'pc_export_template',
  'pc_debrief',
  'pc_stats_publish',
  'pc_college_profile',
  'pc_drive_recruiter',
  'pc_slot',
  'pc_slot_booking',
  'pc_recruiter_feedback',
  'pc_pool_college',
  'pc_correction',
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

/**
 * Company DNA (plan M3, P3). placement_company_dna is the national library
 * (no student data, no college column, so no RLS); placement_company_campus
 * is each college's own view of a company: does it visit us, and our
 * campus cut-offs, which win over the published ones field by field.
 */
export async function ensurePlacementCompanyDnaTables(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS placement_company_dna (
      id            TEXT PRIMARY KEY,
      profile_slug  TEXT,
      company       TEXT NOT NULL,
      programme     TEXT NOT NULL,
      kind          TEXT NOT NULL,
      ctc           JSONB,
      eligibility   JSONB NOT NULL,
      requirements  JSONB NOT NULL,
      source_text   JSONB NOT NULL DEFAULT '{}',
      checked       DATE,
      status        TEXT NOT NULL DEFAULT 'draft',
      edited_by     TEXT,
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT placement_dna_kind CHECK (kind IN ('mass','premium','contest')),
      CONSTRAINT placement_dna_status CHECK (status IN ('draft','reviewed','retired'))
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS placement_company_campus (
      college_id         TEXT NOT NULL,
      dna_id             TEXT NOT NULL REFERENCES placement_company_dna(id) ON DELETE CASCADE,
      visits             BOOLEAN NOT NULL DEFAULT FALSE,
      min_cgpa           NUMERIC(4,2),
      min_pct_10         NUMERIC(5,2),
      min_pct_12         NUMERIC(5,2),
      max_live_backlogs  INT,
      max_gap_years      INT,
      branches           JSONB,
      notes              TEXT,
      updated_by         TEXT,
      updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (college_id, dna_id),
      CONSTRAINT placement_cc_cgpa CHECK (min_cgpa IS NULL OR (min_cgpa >= 0 AND min_cgpa <= 10)),
      CONSTRAINT placement_cc_backlogs CHECK (max_live_backlogs IS NULL OR max_live_backlogs >= 0)
    );
  `);
}

/**
 * Drive Room (plan M5, P4). pc_drive is one campus drive; pc_drive_candidate
 * is every eligible student's path through it (registration, rounds, result);
 * pc_policy is the college's placement policy (one offer, dream offers,
 * no-show rule). All college-scoped, all under row-level security.
 */
export async function ensurePlacementDriveRoomTables(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_drive (
      id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      college_id     TEXT NOT NULL,
      season_id      TEXT NOT NULL,
      dna_id         TEXT,
      company        TEXT NOT NULL,
      role           TEXT NOT NULL,
      ctc_lpa        NUMERIC(6,2),
      drive_date     DATE,
      register_by    DATE,
      rounds         JSONB NOT NULL DEFAULT '[]',
      eligibility    JSONB NOT NULL,
      requirements   JSONB NOT NULL DEFAULT '[]',
      sprint_days    INT NOT NULL DEFAULT 14,
      status         TEXT NOT NULL DEFAULT 'open',
      notes          TEXT,
      created_by     TEXT NOT NULL,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT pc_drive_status CHECK (status IN ('open','closed','done','cancelled')),
      CONSTRAINT pc_drive_sprint CHECK (sprint_days BETWEEN 0 AND 60)
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS pc_drive_college_idx ON pc_drive(college_id, drive_date DESC);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_drive_candidate (
      college_id     TEXT NOT NULL,
      drive_id       TEXT NOT NULL REFERENCES pc_drive(id) ON DELETE CASCADE,
      roll_no        TEXT NOT NULL,
      band_at_start  TEXT NOT NULL,
      fit_at_start   INT,
      blocked_reason TEXT,
      registration   TEXT NOT NULL DEFAULT 'pending',
      round_reached  INT NOT NULL DEFAULT 0,
      outcome        TEXT NOT NULL DEFAULT 'pending',
      offer_ctc      NUMERIC(6,2),
      offer_id       TEXT,
      updated_by     TEXT,
      updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (college_id, drive_id, roll_no),
      CONSTRAINT pc_dc_reg CHECK (registration IN ('pending','registered','declined')),
      CONSTRAINT pc_dc_outcome CHECK (outcome IN ('pending','selected','rejected','absent','withdrawn'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS pc_dc_roll_idx ON pc_drive_candidate(college_id, roll_no);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_policy (
      college_id        TEXT PRIMARY KEY,
      one_offer         BOOLEAN NOT NULL DEFAULT TRUE,
      dream_upgrades    INT NOT NULL DEFAULT 1,
      dream_min_ctc     NUMERIC(6,2) NOT NULL DEFAULT 6,
      dream_factor      NUMERIC(4,2) NOT NULL DEFAULT 1.5,
      no_show_block     INT NOT NULL DEFAULT 1,
      updated_by        TEXT,
      updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT pc_policy_ranges CHECK (dream_upgrades BETWEEN 0 AND 5 AND dream_factor >= 1 AND no_show_block BETWEEN 0 AND 10)
    );
  `);
}

/**
 * Drive Room extras (P4b): notices with read receipts, and exports that a
 * TPO Head approves (company-format columns, watermark, 10-minute link).
 */
export async function ensurePlacementDriveExtraTables(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_notice (
      id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      college_id  TEXT NOT NULL,
      drive_id    TEXT REFERENCES pc_drive(id) ON DELETE CASCADE,
      audience    TEXT NOT NULL,
      title       TEXT NOT NULL,
      body        TEXT NOT NULL,
      needs_ack   BOOLEAN NOT NULL DEFAULT TRUE,
      created_by  TEXT NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT pc_notice_aud CHECK (audience IN ('eligible','registered','shortlisted'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS pc_notice_drive_idx ON pc_notice(college_id, drive_id, created_at DESC);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_notice_read (
      college_id  TEXT NOT NULL,
      notice_id   TEXT NOT NULL REFERENCES pc_notice(id) ON DELETE CASCADE,
      roll_no     TEXT NOT NULL,
      read_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      ack_at      TIMESTAMPTZ,
      PRIMARY KEY (college_id, notice_id, roll_no)
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_export (
      id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      college_id    TEXT NOT NULL,
      drive_id      TEXT NOT NULL REFERENCES pc_drive(id) ON DELETE CASCADE,
      audience      TEXT NOT NULL,
      columns       JSONB NOT NULL,
      purpose       TEXT NOT NULL,
      requested_by  TEXT NOT NULL,
      status        TEXT NOT NULL DEFAULT 'pending',
      decided_by    TEXT,
      decided_at    TIMESTAMPTZ,
      expires_at    TIMESTAMPTZ,
      downloads     INT NOT NULL DEFAULT 0,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT pc_export_status CHECK (status IN ('pending','approved','rejected')),
      CONSTRAINT pc_export_aud CHECK (audience IN ('eligible','registered','shortlisted','selected'))
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_export_template (
      college_id  TEXT NOT NULL,
      company     TEXT NOT NULL,
      columns     JSONB NOT NULL,
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (college_id, company)
    );
  `);
}

/**
 * Interview Vault (plan M6, P5b). One debrief per student per drive (or per
 * company when there was no drive in the portal). status: campus moderation;
 * network: anonymous sharing across TiEEdu campuses, which needs the
 * student's consent, the college's nomination and TiEEdu's approval.
 */
export async function ensurePlacementVaultTables(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_debrief (
      id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      college_id    TEXT NOT NULL,
      roll_no       TEXT NOT NULL,
      drive_id      TEXT REFERENCES pc_drive(id) ON DELETE SET NULL,
      dna_id        TEXT,
      company       TEXT NOT NULL,
      role          TEXT NOT NULL DEFAULT '',
      outcome       TEXT NOT NULL DEFAULT 'not_said',
      rounds        JSONB NOT NULL DEFAULT '[]',
      tips          TEXT,
      share_name    BOOLEAN NOT NULL DEFAULT FALSE,
      network_ok    BOOLEAN NOT NULL DEFAULT TRUE,
      status        TEXT NOT NULL DEFAULT 'pending',
      network       TEXT NOT NULL DEFAULT 'none',
      moderated_by  TEXT,
      moderated_at  TIMESTAMPTZ,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT pc_debrief_status CHECK (status IN ('pending','campus','rejected')),
      CONSTRAINT pc_debrief_network CHECK (network IN ('none','nominated','approved','declined')),
      CONSTRAINT pc_debrief_outcome CHECK (outcome IN ('selected','rejected','in_process','not_said'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS pc_debrief_company_idx ON pc_debrief(college_id, lower(company), status);`);
  await getPool().query(`CREATE UNIQUE INDEX IF NOT EXISTS pc_debrief_one_per_drive ON pc_debrief(college_id, roll_no, drive_id) WHERE drive_id IS NOT NULL;`);
}

/**
 * P6b proof: an offer counts in public numbers only once someone has checked
 * it (offer letter or the company's result list). Drive Room offers are
 * checked at entry. Published stats are frozen snapshots; the brochure keeps
 * the college's own words and contact.
 */
export async function ensurePlacementProofTables(): Promise<void> {
  await getPool().query(`ALTER TABLE placement_offer ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ`);
  await getPool().query(`ALTER TABLE placement_offer ADD COLUMN IF NOT EXISTS verified_by TEXT`);
  await getPool().query(`ALTER TABLE placement_offer ADD COLUMN IF NOT EXISTS proof TEXT`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_stats_publish (
      college_id   TEXT NOT NULL,
      season_id    TEXT NOT NULL,
      snapshot     JSONB NOT NULL,
      published_by TEXT NOT NULL,
      published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (college_id, season_id)
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_college_profile (
      college_id TEXT PRIMARY KEY,
      profile    JSONB NOT NULL DEFAULT '{}',
      updated_by TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

/**
 * P6c: recruiter self-service and TiEEdu pool drives.
 * - A college attaches a TiEEdu-verified recruiter (db.json recruiters, E4)
 *   to a drive. Registered students are asked whether that company may see
 *   their name, college email, branch, CGPA and verified skills; the
 *   recruiter sees only students who said yes, enters round results and
 *   offers for them, opens interview slots and leaves batch feedback.
 * - A pool drive is run by TiEEdu across several colleges. Each college's
 *   TPO joins (a normal pc_drive is created in their college) or declines.
 */
export async function ensurePlacementRecruiterTables(): Promise<void> {
  await getPool().query(`ALTER TABLE pc_drive_candidate ADD COLUMN IF NOT EXISTS share_consent TEXT`);
  await getPool().query(`ALTER TABLE pc_drive_candidate ADD COLUMN IF NOT EXISTS consent_at TIMESTAMPTZ`);
  await getPool().query(`ALTER TABLE pc_drive ADD COLUMN IF NOT EXISTS pool_id TEXT`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_drive_recruiter (
      college_id        TEXT NOT NULL,
      drive_id          TEXT NOT NULL REFERENCES pc_drive(id) ON DELETE CASCADE,
      recruiter_id      TEXT NOT NULL,
      recruiter_user_id TEXT NOT NULL,
      company           TEXT NOT NULL,
      status            TEXT NOT NULL DEFAULT 'active',
      added_by          TEXT NOT NULL,
      added_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (college_id, drive_id, recruiter_id),
      CONSTRAINT pc_dr_status CHECK (status IN ('active','removed'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS pc_dr_user_idx ON pc_drive_recruiter(recruiter_user_id, status);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_slot (
      id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      college_id TEXT NOT NULL,
      drive_id   TEXT NOT NULL REFERENCES pc_drive(id) ON DELETE CASCADE,
      starts_at  TIMESTAMPTZ NOT NULL,
      minutes    INT NOT NULL DEFAULT 30,
      capacity   INT NOT NULL DEFAULT 1,
      place      TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT pc_slot_ranges CHECK (minutes BETWEEN 5 AND 480 AND capacity BETWEEN 1 AND 500)
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS pc_slot_drive_idx ON pc_slot(college_id, drive_id, starts_at);`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_slot_booking (
      college_id TEXT NOT NULL,
      drive_id   TEXT NOT NULL,
      roll_no    TEXT NOT NULL,
      slot_id    TEXT NOT NULL REFERENCES pc_slot(id) ON DELETE CASCADE,
      booked_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (college_id, drive_id, roll_no)
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_recruiter_feedback (
      college_id   TEXT NOT NULL,
      drive_id     TEXT NOT NULL REFERENCES pc_drive(id) ON DELETE CASCADE,
      recruiter_id TEXT NOT NULL,
      rating       INT NOT NULL,
      gaps         JSONB NOT NULL DEFAULT '[]',
      note         TEXT,
      updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (college_id, drive_id, recruiter_id),
      CONSTRAINT pc_rf_rating CHECK (rating BETWEEN 1 AND 5)
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_pool (
      id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      title        TEXT NOT NULL,
      dna_id       TEXT NOT NULL,
      drive_date   DATE,
      register_by  DATE,
      notes        TEXT,
      recruiter_id TEXT,
      status       TEXT NOT NULL DEFAULT 'open',
      created_by   TEXT NOT NULL,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT pc_pool_status CHECK (status IN ('open','closed','cancelled'))
    );
  `);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_pool_college (
      pool_id    TEXT NOT NULL REFERENCES pc_pool(id) ON DELETE CASCADE,
      college_id TEXT NOT NULL,
      status     TEXT NOT NULL DEFAULT 'invited',
      drive_id   TEXT,
      decided_by TEXT,
      decided_at TIMESTAMPTZ,
      PRIMARY KEY (pool_id, college_id),
      CONSTRAINT pc_pc_status CHECK (status IN ('invited','joined','declined'))
    );
  `);
}

/**
 * P6 data rights: students download their own placement data and ask for
 * corrections; the college sets how long a graduated batch is kept, and the
 * TPO Head anonymises batches past that period.
 */
export async function ensurePlacementDataRightsTables(): Promise<void> {
  await getPool().query(`ALTER TABLE pc_policy ADD COLUMN IF NOT EXISTS retention_years INT`);
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS pc_correction (
      id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
      college_id   TEXT NOT NULL,
      roll_no      TEXT NOT NULL,
      field        TEXT NOT NULL,
      requested    TEXT NOT NULL,
      note         TEXT,
      status       TEXT NOT NULL DEFAULT 'open',
      reply        TEXT,
      decided_by   TEXT,
      decided_at   TIMESTAMPTZ,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT pc_corr_status CHECK (status IN ('open','done','rejected'))
    );
  `);
  await getPool().query(`CREATE INDEX IF NOT EXISTS pc_corr_college_idx ON pc_correction(college_id, status, created_at DESC);`);
}

/** Seeds or refreshes the library from code; rows a person has edited are left alone. */
export async function seedCompanyDna(): Promise<number> {
  const { COMPANY_DNA } = await import('../data/companyDna2026');
  let n = 0;
  for (const d of COMPANY_DNA) {
    const r = await getPool().query(
      `INSERT INTO placement_company_dna (id, profile_slug, company, programme, kind, ctc, eligibility, requirements, source_text, checked, status)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::jsonb,$9::jsonb,$10,$11)
       ON CONFLICT (id) DO UPDATE SET
         profile_slug = EXCLUDED.profile_slug, company = EXCLUDED.company, programme = EXCLUDED.programme, kind = EXCLUDED.kind,
         ctc = EXCLUDED.ctc, eligibility = EXCLUDED.eligibility, requirements = EXCLUDED.requirements,
         source_text = EXCLUDED.source_text, checked = EXCLUDED.checked, updated_at = NOW()
       WHERE placement_company_dna.edited_by IS NULL
       RETURNING id`,
      [d.id, d.profile_slug, d.company, d.programme, d.kind, JSON.stringify(d.ctc), JSON.stringify(d.eligibility), JSON.stringify(d.requirements), JSON.stringify(d.source_text), d.checked, d.status]
    );
    n += r.rows?.length || 0;
  }
  return n;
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
    await ensurePlacementCompanyDnaTables();
    await seedCompanyDna();
    await ensurePlacementDriveRoomTables();
    await ensurePlacementDriveExtraTables();
    await ensurePlacementVaultTables();
    await ensurePlacementProofTables();
    await ensurePlacementRecruiterTables();
    await ensurePlacementDataRightsTables();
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

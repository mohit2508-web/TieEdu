/**
 * Placement Cloud P1a: tenant walls, scope, contact protection, view alarm,
 * Student 360 and the academics import, on real SQL (PGlite in place of
 * PostgreSQL, running the real placement migrations).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const pg = new PGlite();
const wrap = (r: any) => ({ rows: r.rows, rowCount: r.affectedRows ?? r.rows.length });
const run = async (t: string, p?: any[]) => wrap(await pg.query(t, p));
// eslint-disable-next-line @typescript-eslint/no-var-requires
const client = require('../src/db/client');
client.getPool = () => ({ query: run, connect: async () => ({ query: run, release: () => undefined }) });

import * as base from '../src/db/placementMigrate';
import * as cloud from '../src/db/placementCloudMigrate';
import { expandPlacementGrant, PLACEMENT_ROLE_PERMISSIONS, type PlacementRole } from '../src/placement/permissions';
import type { PlacementAuthority } from '../src/placement/access';
import {
  studentScopeOf,
  listStudents,
  getStudent360,
  revealContact,
  cleanListQuery,
  securityOverview,
  VIEW_ALARM_PER_HOUR,
  VIEW_PAUSE_PER_HOUR,
} from '../src/placement/students';
import { encryptPii, decryptPii, maskEmail, maskPhone, piiKey, PII_PREFIX } from '../src/placement/pii';
import { validateAcademicRows, parseDelimited, previewAcademics, commitAcademics } from '../src/placement/academics';
import { withCollege } from '../src/placement/tenant';

const A = 'col-a';
const B = 'col-b';

const auth = (role: PlacementRole, opts: { college?: string; user?: string; scopes?: Record<string, unknown> } = {}): PlacementAuthority =>
  ({
    userId: opts.user || `u-${role}`,
    grants: [],
    collegeId: opts.college || A,
    grant: { access_id: 'g', user_id: opts.user || `u-${role}`, college_id: opts.college || A, email: '', name: '', role, scopes: opts.scopes || {}, permissions: [], status: 'active' },
    permissions: expandPlacementGrant({ role }),
    colleges: [],
  }) as any;

// ---------------------------------------------------------------------------
// Pure rules
// ---------------------------------------------------------------------------

test('permissions: named records for staff, never for management', () => {
  assert.ok(!PLACEMENT_ROLE_PERMISSIONS.management.includes('placement.students.read'));
  for (const r of ['tpo_head', 'tpo_officer', 'data_officer', 'hod', 'faculty_mentor'] as PlacementRole[]) {
    assert.ok(expandPlacementGrant({ role: r }).has('placement.students.read'), r);
  }
  assert.equal(studentScopeOf(auth('management')).kind, 'none');
  assert.equal(studentScopeOf(auth('tpo_officer')).kind, 'all');
  assert.deepEqual(studentScopeOf(auth('hod', { scopes: { branches: ['CSE', 'it'] } })), { kind: 'branches', branches: ['cse', 'it'] });
  assert.equal(studentScopeOf(auth('hod')).kind, 'none', 'an HoD without a branch sees nobody, not everybody');
  assert.deepEqual(studentScopeOf(auth('faculty_mentor', { user: 'm1' })), { kind: 'mentees', mentorUserId: 'm1' });
});

test('contact details: AES-GCM round trip, masks, no key = no plaintext leak', () => {
  const key = piiKey(Buffer.alloc(32, 7).toString('base64'))!;
  const enc = encryptPii('9876543312', key)!;
  assert.ok(enc.startsWith(PII_PREFIX));
  assert.notEqual(encryptPii('9876543312', key), enc, 'random IV');
  assert.equal(decryptPii(enc, key), '9876543312');
  assert.equal(decryptPii(enc, null), null, 'without the key an encrypted value reads as null');
  assert.equal(decryptPii(enc, piiKey(Buffer.alloc(32, 8).toString('base64'))), null, 'wrong key fails closed');
  assert.equal(encryptPii('plain', null), 'plain');
  assert.equal(maskPhone('9876543312'), '98•••••312');
  assert.equal(maskEmail('ravi.kumar@gla.ac.in'), 'r•••••r@gla.ac.in');
  assert.equal(piiKey('short'), null);
});

test('academics validation: aliases, ranges, duplicates, CSV with quotes', () => {
  const recs = parseDelimited('Roll No,Semester,SGPA,CGPA,Backlogs\n2315001,5,8.1,7.9,0\n2315002,"Sem 5",11,7,0\n2315003,5,,,0\n2315001,5,8,8,0\n,5,8,8,0\n2315004,13,8,8,0\n2315005,5,7.5,7.25,-1');
  const { rows, errors } = validateAcademicRows(recs);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], { roll_no: '2315001', term_no: 5, sgpa: 8.1, cgpa: 7.9, backlogs_live: 0, backlogs_cleared: 0, credits: null });
  assert.deepEqual(
    errors.map((e) => e.row),
    [3, 4, 5, 6, 7, 8]
  );
  assert.match(errors[0].message, /SGPA/);
  assert.match(errors[2].message, /appears twice/);
  const tabs = parseDelimited('roll\tsem\tcgpa\nX1\t3\t6.5');
  assert.equal(validateAcademicRows(tabs).rows[0].cgpa, 6.5);
  assert.equal(cleanListQuery({ sort: 'drop table', limit: '999', dir: 'desc' }).sort, 'name');
  assert.equal(cleanListQuery({ limit: '999' }).limit, 100);
});

// ---------------------------------------------------------------------------
// Live on SQL
// ---------------------------------------------------------------------------

test('live: migrations, tenant walls, scope, Student 360, reveal, import, alarm', async (t) => {
  await base.ensurePlacementCollegeTable();
  await base.ensurePlacementAccessTable();
  await base.ensurePlacementSeasonTable();
  await base.ensurePlacementStudentTable();
  await base.ensurePlacementStudentSeasonTable();
  await base.ensurePlacementCompanyTable();
  await base.ensurePlacementDriveTable();
  await base.ensurePlacementOfferTable();
  await base.ensurePlacementVendorTable();
  await base.ensurePlacementProgrammeTables();
  await base.ensurePlacementAuditTable();
  await cloud.ensurePlacementAcademicTermTable();
  await cloud.ensurePlacementStudentExtraTable();
  await cloud.ensurePlacementViewLogTable();
  await cloud.ensurePlacementSkillTables();
  await cloud.ensurePlacementCompanyDnaTables();
  await cloud.ensurePlacementDriveRoomTables();
  await cloud.ensurePlacementDriveExtraTables();
  await cloud.ensurePlacementVaultTables();
  await cloud.ensurePlacementProofTables();
  await cloud.ensurePlacementRecruiterTables();
  await cloud.ensurePlacementDataRightsTables();
  await cloud.ensurePlacementCloudRls();
  await cloud.ensurePlacementProofTables();
  await cloud.ensurePlacementRecruiterTables();
  await cloud.ensurePlacementDataRightsTables();
  await cloud.ensurePlacementCloudRls(); // idempotent

  process.env.PLACEMENT_PII_KEY = Buffer.alloc(32, 3).toString('base64');
  await run(`INSERT INTO placement_season (college_id, season_id, status, start_date) VALUES ($1,'2026-27','open','2026-07-01'), ($2,'2026-27','open','2026-07-01')`, [A, B]);
  const students = [
    [A, 'A1', 'Asha', 'CSE', '2023', encryptPii('9876543312'), 'asha@x.in'],
    [A, 'A2', 'Bharat', 'CSE', '2023', '9811111222', null],
    [A, 'A3', 'Chitra', 'ECE', '2023', null, null],
    [A, 'A4', 'Dev', 'ME', '2022', null, null],
    [B, 'B1', 'Esha', 'CSE', '2023', '9000000001', null],
  ];
  for (const s of students) {
    await run(`INSERT INTO placement_student (college_id, roll_no, name, branch, admission_year, mobile, email_personal) VALUES ($1,$2,$3,$4,$5,$6,$7)`, s);
  }
  await run(`INSERT INTO placement_student_season (college_id, roll_no, season_id, cpi, backlogs) VALUES ($1,'A1','2026-27',8.2,0),($1,'A2','2026-27',6.1,2),($1,'A3','2026-27',7.0,0)`, [A]);
  const co = await run(`INSERT INTO placement_company (college_id, canonical_name) VALUES ($1,'Infosys') RETURNING company_id`, [A]);
  await run(`INSERT INTO placement_offer (college_id, roll_no, season_id, company_id, ctc_lpa, offer_date) VALUES ($1,'A1','2026-27',$2,3.6,'2026-11-20')`, [A, co.rows[0].company_id]);
  await withCollege(A, (q) => q(`INSERT INTO placement_student_extra (college_id, roll_no, mentor_user_id) VALUES ($1,'A3','m1')`, [A]));

  await t.test('workbench list: officer sees the whole college, nothing of college B', async () => {
    const r = await listStudents(auth('tpo_officer'), cleanListQuery({}));
    assert.equal(r.total, 4);
    assert.ok(!r.students.some((s: any) => s.roll_no === 'B1'));
    const a1 = r.students.find((s: any) => s.roll_no === 'A1');
    assert.equal(a1.offers, 1);
    assert.equal(a1.cgpa, 8.2);
    const placed = await listStudents(auth('tpo_officer'), cleanListQuery({ placed: 'yes' }));
    assert.deepEqual(placed.students.map((s: any) => s.roll_no), ['A1']);
    const sorted = await listStudents(auth('tpo_officer'), cleanListQuery({ sort: 'cgpa', dir: 'desc' }));
    assert.equal(sorted.students[0].roll_no, 'A1');
    const filt = await listStudents(auth('tpo_officer'), cleanListQuery({ cgpa_min: '6.5', max_backlogs: '0' }));
    assert.deepEqual(filt.students.map((s: any) => s.roll_no).sort(), ['A1', 'A3']);
  });

  await t.test('scope: HoD sees own branch only; mentor sees mentees only; outsiders 404', async () => {
    const hod = auth('hod', { scopes: { branches: ['ECE'] } });
    const r = await listStudents(hod, cleanListQuery({}));
    assert.deepEqual(r.students.map((s: any) => s.roll_no), ['A3']);
    await assert.rejects(getStudent360(hod, 'A1'), /not found/);
    const mentor = auth('faculty_mentor', { user: 'm1' });
    assert.deepEqual((await listStudents(mentor, cleanListQuery({}))).students.map((s: any) => s.roll_no), ['A3']);
    await assert.rejects(listStudents(auth('management'), cleanListQuery({})), /named student records/);
    await assert.rejects(getStudent360(auth('tpo_officer', { college: B }), 'A1'), /not found/, 'other college: 404, not 403');
  });

  await t.test('Student 360: contact masked, view logged, reveal only with pii and logged', async () => {
    const s = await getStudent360(auth('tpo_officer'), 'A1');
    assert.equal(s.student.name, 'Asha');
    assert.equal(s.contact.mobile, '98•••••312');
    assert.ok(!JSON.stringify(s).includes('9876543312'), 'no plaintext phone anywhere in the 360');
    assert.ok(!JSON.stringify(s).includes(PII_PREFIX), 'no ciphertext either');
    assert.equal(s.offers[0].company, 'Infosys');
    assert.equal(s.can_reveal, true);
    const rev = await revealContact(auth('tpo_officer'), 'A1', 'mobile');
    assert.equal(rev.value, '9876543312');
    await assert.rejects(revealContact(auth('master_trainer'), 'A1', 'mobile'), /permission/);
    await assert.rejects(revealContact(auth('tpo_officer'), 'A1', 'password'), /Field must be/);
    const log = await withCollege(A, (q) => q(`SELECT kind, field FROM placement_view_log WHERE roll_no = 'A1' ORDER BY at`));
    assert.deepEqual(log.rows.map((r: any) => r.kind + (r.field ? ':' + r.field : '')), ['profile', 'reveal:mobile']);
    delete process.env.PLACEMENT_PII_KEY;
    const locked = await getStudent360(auth('tpo_officer'), 'A1');
    assert.equal(locked.contact.mobile, '•••••• (locked)');
    await assert.rejects(revealContact(auth('tpo_officer'), 'A1', 'mobile'), /no key/);
  });

  await t.test('academics import: preview writes nothing, commit needs clean rows or skip_invalid, audited', async () => {
    const text = 'roll,sem,sgpa,cgpa,backlogs\nA1,5,8.4,8.3,0\nA2,5,6.0,6.2,1\nZZ9,5,7,7,0\nA3,5,99,7,0';
    const p = await previewAcademics(auth('data_officer'), { text });
    assert.equal(p.ready, 2);
    assert.deepEqual(p.unknown_rolls, ['ZZ9']);
    assert.equal(p.errors.length, 1);
    const none = await withCollege(A, (q) => q(`SELECT COUNT(*)::int AS n FROM placement_academic_term`));
    assert.equal(none.rows[0].n, 0, 'preview wrote nothing');
    await assert.rejects(commitAcademics(auth('data_officer'), { text }), /have problems/);
    const c = await commitAcademics(auth('data_officer'), { text, skip_invalid: true });
    assert.deepEqual(c, { inserted: 2, updated: 0, skipped: 2 });
    const again = await commitAcademics(auth('data_officer'), { text: 'roll,sem,cgpa\na1,5,8.5' });
    assert.deepEqual(again, { inserted: 0, updated: 1, skipped: 0 }, 'roll match is case-insensitive and upserts');
    const s = await getStudent360(auth('tpo_officer'), 'A1');
    assert.equal(s.summary.cgpa, 8.5, 'latest term CGPA wins over the season CPI');
    const audit = await run(`SELECT new_value FROM placement_audit WHERE table_name = 'placement_academic_term' ORDER BY changed_at`);
    assert.equal(audit.rows.length, 2);
  });

  await t.test('second wall: as a normal DB role, RLS hides other colleges and unscoped reads', async () => {
    const st = await cloud.placementRlsStatus();
    assert.equal(st.effective, false, 'PGlite runs as superuser: the status must say the wall is off');
    assert.match(String(st.reason), /superuser/);
    await withCollege(B, (q) => q(`INSERT INTO placement_academic_term (college_id, roll_no, term_no, cgpa) VALUES ($1,'B1',5,9)`, [B]));
    await run(`CREATE ROLE pc_app NOSUPERUSER NOBYPASSRLS`);
    await run(`GRANT ALL ON ALL TABLES IN SCHEMA public TO pc_app`);
    await run(`SET ROLE pc_app`);
    try {
      const bare = await run(`SELECT COUNT(*)::int AS n FROM placement_academic_term`);
      assert.equal(bare.rows[0].n, 0, 'no college set → no rows');
      const asA = await withCollege(A, (q) => q(`SELECT DISTINCT college_id FROM placement_academic_term`));
      assert.deepEqual(asA.rows.map((r: any) => r.college_id), [A]);
      await assert.rejects(
        withCollege(A, (q) => q(`INSERT INTO placement_academic_term (college_id, roll_no, term_no, cgpa) VALUES ($1,'B1',6,9)`, [B])),
        /row-level security/,
        'cannot write into another college'
      );
      const star = await withCollege('*', (q) => q(`SELECT COUNT(DISTINCT college_id)::int AS n FROM placement_academic_term`));
      assert.equal(star.rows[0].n, 2);
    } finally {
      await run(`RESET ROLE`);
    }
  });

  await t.test('insider alarm at 150 views an hour, pause at 400', async () => {
    const spy = auth('tpo_officer', { user: 'spy' });
    await withCollege(A, (q) =>
      q(
        `INSERT INTO placement_view_log (college_id, user_id, roll_no, kind)
         SELECT $1, 'spy', 'A2', 'profile' FROM generate_series(1, $2::int)`,
        [A, VIEW_ALARM_PER_HOUR - 1]
      )
    );
    await getStudent360(spy, 'A2');
    const alarm = await run(`SELECT record_id FROM placement_audit WHERE table_name = 'security'`);
    assert.deepEqual(alarm.rows.map((r: any) => r.record_id), ['spy']);
    await withCollege(A, (q) =>
      q(
        `INSERT INTO placement_view_log (college_id, user_id, roll_no, kind)
         SELECT $1, 'spy', 'A2', 'profile' FROM generate_series(1, $2::int)`,
        [A, VIEW_PAUSE_PER_HOUR - VIEW_ALARM_PER_HOUR]
      )
    );
    await assert.rejects(getStudent360(spy, 'A2'), /Paused/);
    const ov = await securityOverview(auth('tpo_head'));
    assert.equal(ov.viewers[0].user_id, 'spy');
    assert.equal(ov.alarms.length, 1);
  });
});

// ---------------------------------------------------------------------------
// P1b: staff two-step sign-in
// ---------------------------------------------------------------------------
import * as twofa from '../src/placement/twofa';
import { hotp, totpCounter } from '../src/placement/totp';
import { requirePlacementScope } from '../src/middleware/placementAuth';

test('2FA step-up token: per user, 30-min idle, 12-hour absolute', () => {
  const t0 = Date.now();
  const tok = twofa.signStepUp('u1', t0);
  assert.equal(twofa.readStepUp(tok, 'u1', t0 + 1000), t0);
  assert.equal(twofa.readStepUp(tok, 'u2', t0 + 1000), null, 'another user cannot reuse it');
  assert.equal(twofa.readStepUp('junk', 'u1'), null);
  assert.equal(twofa.readStepUp(twofa.signStepUp('u1', t0 - twofa.ABSOLUTE_MS - 1), 'u1', t0), null, 'absolute limit');
  assert.ok(twofa.rolesNeed2fa(['tpo_officer']));
  assert.ok(!twofa.rolesNeed2fa(['faculty_mentor', 'hod']));
});

test('2FA gate: data route refuses without step-up, passes and slides with it', () => {
  const mw = requirePlacementScope('placement.students.read');
  const call = (cookie?: string) => {
    const out: any = { status: 200, body: null, cookies: [] as string[], next: false };
    const req: any = { placement: { ...auth('tpo_officer'), grants: [{ role: 'tpo_officer' }] }, cookies: cookie ? { [twofa.P2FA_COOKIE]: cookie } : {} };
    const res: any = {
      status(s: number) { out.status = s; return res; },
      json(b: any) { out.body = b; return res; },
      cookie(n: string) { out.cookies.push(n); },
    };
    mw(req, res, () => (out.next = true));
    return out;
  };
  const denied = call();
  assert.equal(denied.status, 403);
  assert.equal(denied.body.code, 'placement_2fa_required');
  const ok = call(twofa.signStepUp('u-tpo_officer'));
  assert.equal(ok.next, true);
  assert.deepEqual(ok.cookies, [twofa.P2FA_COOKIE], 'idle window slides');
  process.env.PLACEMENT_2FA = 'off';
  assert.equal(call().next, true, 'PLACEMENT_2FA=off for local demos');
  delete process.env.PLACEMENT_2FA;
});

test('live 2FA: setup, enable, replay refused, recovery once, lock after 5 wrong', async () => {
  await cloud.ensurePlacementStaff2faTable();
  const s = await twofa.startSetup('staff1', 'tpo@college.in');
  assert.match(s.otpauth, /^otpauth:\/\/totp\/TiEEdu%20Placement%20Cloud/);
  assert.match(s.qr, /^data:image\/png;base64,/);
  const now = Date.now();
  const code = hotp(s.secret, totpCounter(now));
  await assert.rejects(twofa.enable('staff1', '000000', now), /not right/);
  const en = await twofa.enable('staff1', code, now);
  assert.equal(en.recovery_codes.length, twofa.RECOVERY_CODES);
  await assert.rejects(twofa.startSetup('staff1', 'x'), /already on/);
  await assert.rejects(twofa.verify('staff1', code, now), /not right/, 'the code used at enable cannot be replayed');
  const next = hotp(s.secret, totpCounter(now) + 1);
  assert.deepEqual(await twofa.verify('staff1', next, now + 30_000), { used_recovery: false });
  const rc = en.recovery_codes[0];
  assert.deepEqual(await twofa.verify('staff1', rc.toUpperCase(), now), { used_recovery: true });
  await assert.rejects(twofa.verify('staff1', rc, now), /not right/, 'recovery code works once');
  for (let i = 0; i < 3; i++) await assert.rejects(twofa.verify('staff1', '111111', now), /not right/);
  await assert.rejects(twofa.verify('staff1', '111111', now), /not right/); // 5th failure (1 at enable + 4) locks
  await assert.rejects(twofa.verify('staff1', hotp(s.secret, totpCounter(now) + 2), now + 60_000), /Too many/);
  const st = await twofa.twofaStatus('staff1');
  assert.equal(st.enrolled, true);
  assert.equal(st.recovery_left, twofa.RECOVERY_CODES - 1);
  assert.ok(st.locked_until);
  await twofa.resetTwofa('staff1');
  assert.equal((await twofa.twofaStatus('staff1')).enrolled, false);
});

test('live overview: rates exclude opted-out, names only for student-access roles', async () => {
  const { placementOverview } = await import('../src/placement/overview');
  const head = await placementOverview(auth('tpo_head'));
  assert.equal(head.totals.students, 4);
  assert.equal(head.totals.placed, 1);
  assert.equal(head.totals.offers, 1);
  assert.equal(head.totals.median_ctc, 3.6);
  assert.equal(head.companies[0].company, 'Infosys');
  assert.ok(Array.isArray(head.attention));
  const mgmt = await placementOverview(auth('management'));
  assert.equal(mgmt.attention, null, 'management gets aggregates only');
  assert.equal(mgmt.totals.students, 4);
  const other = await placementOverview(auth('tpo_head', { college: B }));
  assert.equal(other.totals.students, 1, 'college B sees only its own student');
});

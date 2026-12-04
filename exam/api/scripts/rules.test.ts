/**
 * TiEEdu Exam E0: pure rule tests. No server, no database.
 * What must never regress silently: separate permission catalogue, who may
 * grant what, maker ≠ checker, lockout, org KYC checks, escalation timing,
 * TOTP correctness and replay refusal, encryption, canonical JSON.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

import {
  EX_PERMISSIONS,
  ROLE_PERMISSIONS,
  STAFF_ROLES,
  STAFF_ROLE_LABELS,
  WILDCARD,
  assignableRoles,
  can,
  permissionsFor,
  ROLES_NEEDING_APPROVAL,
} from '../src/auth/permissions';
import {
  canMoveOrg,
  checkerProblem,
  emailOnDomain,
  escalationsDue,
  grantDays,
  isLockedOut,
  LOCKOUT,
  passwordProblem,
  sessionExpired,
  verificationProblems,
  ESCALATION_STEP_MS,
} from '../src/auth/rules';
import { base32Decode, base32Encode, hotp, totpCounter, verifyTotp } from '../src/lib/totp';
import { canonicalJson, decrypt, encrypt, newExamId } from '../src/lib/crypto';
import { parseDataKey, loadConfig, ConfigError } from '../src/config';
import { hashPassword, verifyPassword } from '../src/lib/password';
import bcrypt from 'bcryptjs';

const NOW = new Date('2026-12-03T10:00:00.000Z');

// ---------------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------------

test('every permission is ex.* and unique', () => {
  for (const p of EX_PERMISSIONS) assert.match(p, /^ex\.[a-z_]+\.[a-z_]+$/);
  assert.equal(new Set(EX_PERMISSIONS).size, EX_PERMISSIONS.length);
});

test('exam catalogue never shares a name with the main site, /tpo or Fellowship HQ', () => {
  const root = path.resolve(__dirname, '../../../backend/src');
  const files = [path.join(root, 'lib/rbac.ts'), path.join(root, 'placement/permissions.ts'), path.join(root, 'fellowship/permissions.ts')];
  for (const f of files) {
    if (!fs.existsSync(f)) continue;
    const text = fs.readFileSync(f, 'utf8');
    for (const p of EX_PERMISSIONS) assert.ok(!text.includes(`'${p}'`), `${p} appears in ${f}`);
  }
});

test('every role has a label and only known permissions; only super_admin holds the wildcard', () => {
  for (const r of STAFF_ROLES) {
    assert.ok(STAFF_ROLE_LABELS[r]);
    for (const p of ROLE_PERMISSIONS[r]) {
      if (p === WILDCARD) assert.equal(r, 'super_admin');
      else assert.ok((EX_PERMISSIONS as readonly string[]).includes(p), `${r}: ${p}`);
    }
  }
});

test('the auditor is read-only', () => {
  const perms = permissionsFor(['auditor']);
  for (const p of perms) assert.match(p, /\.view$/, `auditor holds ${p}`);
});

test('super admin can do everything; a proctor cannot manage orgs', () => {
  const sa = permissionsFor(['super_admin']);
  for (const p of EX_PERMISSIONS) assert.ok(can(sa, p));
  assert.equal(can(permissionsFor(['proctor']), 'ex.org.manage'), false);
});

test('ops manager cannot hand out approval-gated roles; others cannot grant at all', () => {
  const om = assignableRoles(['ops_manager']);
  for (const r of ROLES_NEEDING_APPROVAL) assert.ok(!om.includes(r), r);
  assert.ok(om.includes('proctor'));
  assert.deepEqual(assignableRoles(['onboarding']), []);
  assert.deepEqual(assignableRoles(['super_admin']).sort(), [...STAFF_ROLES].sort());
});

// ---------------------------------------------------------------------------
// Two-person rule
// ---------------------------------------------------------------------------

test('maker cannot be checker, and nobody approves about themselves', () => {
  assert.ok(checkerProblem('a', 'a'));
  assert.ok(checkerProblem('a', 'b', ['b']));
  assert.equal(checkerProblem('a', 'b', ['c']), null);
  assert.equal(checkerProblem(null, 'b'), null);
});

// ---------------------------------------------------------------------------
// Lockout and passwords
// ---------------------------------------------------------------------------

test('lockout after 5 recent failures per email, old failures and successes do not count', () => {
  const fail = (minsAgo: number, email = 'x@y.in', ip = '1.1.1.1', ok = false) => ({ email, ip, ok, at: new Date(NOW.getTime() - minsAgo * 60_000) });
  assert.equal(isLockedOut([fail(1), fail(2), fail(3), fail(4)], 'x@y.in', '9.9.9.9', NOW), false);
  assert.equal(isLockedOut([fail(1), fail(2), fail(3), fail(4), fail(5)], 'x@y.in', '9.9.9.9', NOW), true);
  assert.equal(isLockedOut([fail(1), fail(2), fail(3), fail(4), fail(16)], 'x@y.in', '9.9.9.9', NOW), false);
  assert.equal(isLockedOut([fail(1), fail(2), fail(3), fail(4), fail(1, 'x@y.in', '1.1.1.1', true)], 'x@y.in', '9.9.9.9', NOW), false);
  const ipSpray = Array.from({ length: LOCKOUT.perIp }, (_, i) => fail(1, `u${i}@y.in`, '6.6.6.6'));
  assert.equal(isLockedOut(ipSpray, 'new@y.in', '6.6.6.6', NOW), true);
});

test('password rules: staff need 12+, candidates 8+, no email name', () => {
  assert.ok(passwordProblem('short', 'candidate'));
  assert.equal(passwordProblem('a-good-pass-9', 'candidate'), null);
  assert.ok(passwordProblem('elevenchars', 'staff'));
  assert.equal(passwordProblem('Quiet-River-Lamp-42', 'staff'), null);
  assert.ok(passwordProblem('rahulsharma2026!', 'staff', 'rahulsharma@x.in'));
  assert.ok(passwordProblem('aaaaaaaaaaaaaaaa', 'staff'));
  assert.ok(passwordProblem(undefined, 'staff'));
});

// ---------------------------------------------------------------------------
// Org verification
// ---------------------------------------------------------------------------

const company = (over: Record<string, unknown> = {}) => ({
  type: 'company' as const,
  name: 'Acme Software Pvt Ltd',
  domain: 'acme.in',
  kyc: { owner_name: 'Asha', owner_email: 'asha@acme.in', gstin: '09AAACA1234A1Z5', ...over },
});

test('a complete company passes', () => {
  assert.deepEqual(verificationProblems(company()), []);
});

test('company owner must use a work email on the company domain', () => {
  assert.ok(verificationProblems(company({ owner_email: 'asha@gmail.com' })).some((p) => /acme\.in|work email/.test(p)));
  assert.ok(verificationProblems(company({ owner_email: 'asha@other.in' })).some((p) => /acme\.in/.test(p)));
  assert.equal(emailOnDomain('a@hr.acme.in', 'acme.in'), true);
  assert.equal(emailOnDomain('a@notacme.in', 'acme.in'), false);
});

test('company needs a valid GSTIN or CIN; a free-mail domain is refused', () => {
  assert.ok(verificationProblems(company({ gstin: '' })).some((p) => /GSTIN or CIN/.test(p)));
  assert.ok(verificationProblems(company({ gstin: 'BAD' })).some((p) => /GSTIN format/.test(p)));
  assert.deepEqual(verificationProblems(company({ gstin: '', cin: 'U72200UP2015PTC012345' })), []);
  assert.ok(verificationProblems({ ...company(), domain: 'gmail.com', kyc: { ...company().kyc, owner_email: 'asha@gmail.com' } }).some((p) => /free-mail/.test(p)));
});

test('college needs AISHE code or affiliation', () => {
  const college = { type: 'college' as const, name: 'GLA University', domain: 'gla.ac.in', kyc: { owner_name: 'TPO', owner_email: 'tpo@gla.ac.in' } };
  assert.ok(verificationProblems(college).some((p) => /AISHE/.test(p)));
  assert.deepEqual(verificationProblems({ ...college, kyc: { ...college.kyc, aishe_code: 'U-0123' } }), []);
  assert.ok(verificationProblems({ ...college, kyc: { ...college.kyc, aishe_code: '123' } }).some((p) => /format/.test(p)));
});

test('org status moves only along allowed paths', () => {
  assert.ok(canMoveOrg('draft', 'pending_verification'));
  assert.ok(canMoveOrg('pending_verification', 'verified'));
  assert.ok(!canMoveOrg('draft', 'verified'), 'cannot skip the second check');
  assert.ok(!canMoveOrg('suspended', 'verified'), 'a suspended org is re-checked, not switched back');
  assert.ok(canMoveOrg('verified', 'suspended'));
});

test('grant days default to 30 and cap at 90', () => {
  assert.equal(grantDays(undefined), 30);
  assert.equal(grantDays(-4), 30);
  assert.equal(grantDays(7), 7);
  assert.equal(grantDays(365), 90);
});

// ---------------------------------------------------------------------------
// Escalation and sessions
// ---------------------------------------------------------------------------

test('late task → Ops Manager; 24 h later → Super Admin; never twice', () => {
  const t = (dueMsAgo: number, level = 0, status = 'open') => ({ task_id: `t${dueMsAgo}${level}`, status, due_at: new Date(NOW.getTime() - dueMsAgo), escalation_level: level });
  assert.deepEqual(escalationsDue([t(-1000)], NOW), []);
  assert.deepEqual(escalationsDue([t(1000)], NOW).map((x) => x.to_level), [1]);
  assert.deepEqual(escalationsDue([t(ESCALATION_STEP_MS)], NOW).map((x) => x.to_level), [2]);
  assert.deepEqual(escalationsDue([t(1000, 1)], NOW), []);
  assert.deepEqual(escalationsDue([t(ESCALATION_STEP_MS, 2)], NOW), []);
  assert.deepEqual(escalationsDue([t(ESCALATION_STEP_MS, 0, 'done')], NOW), []);
});

test('sessions end on revoke, absolute expiry or idle time', () => {
  const base = { created_at: NOW, last_seen_at: NOW, expires_at: new Date(NOW.getTime() + 3600_000), revoked_at: null as Date | null };
  assert.equal(sessionExpired(base, 30 * 60_000, NOW), false);
  assert.equal(sessionExpired({ ...base, revoked_at: NOW }, 30 * 60_000, NOW), true);
  assert.equal(sessionExpired(base, 30 * 60_000, new Date(NOW.getTime() + 31 * 60_000)), true);
  assert.equal(sessionExpired(base, 24 * 3600_000, new Date(NOW.getTime() + 3600_000)), true);
});

// ---------------------------------------------------------------------------
// TOTP, crypto
// ---------------------------------------------------------------------------

test('TOTP matches the RFC 6238 test vector', () => {
  // RFC 6238 appendix B, SHA-1 secret "12345678901234567890", T = 59 s → 94287082 (8 digits); 6 digits = 287082.
  const secret = base32Encode(Buffer.from('12345678901234567890'));
  assert.equal(hotp(secret, totpCounter(59_000)), '287082');
  assert.equal(hotp(secret, totpCounter(1111111109_000)), '081804');
  assert.deepEqual(base32Decode(secret), Buffer.from('12345678901234567890'));
});

test('TOTP allows ±1 step and refuses a replayed code', () => {
  const secret = base32Encode(Buffer.from('12345678901234567890'));
  const t = 1111111109_000;
  const code = hotp(secret, totpCounter(t));
  const used = verifyTotp(secret, code, t, null);
  assert.equal(used, totpCounter(t));
  assert.equal(verifyTotp(secret, code, t, used), null, 'same code twice is refused');
  assert.equal(verifyTotp(secret, hotp(secret, totpCounter(t) - 1), t, null), totpCounter(t) - 1);
  assert.equal(verifyTotp(secret, hotp(secret, totpCounter(t) - 3), t, null), null);
  assert.equal(verifyTotp(secret, 'abcdef', t, null), null);
});

test('encryption round-trips and detects tampering', () => {
  const key = parseDataKey('a'.repeat(64));
  const box = encrypt('JBSWY3DPEHPK3PXP', key);
  assert.equal(decrypt(box, key), 'JBSWY3DPEHPK3PXP');
  const parts = box.split('.');
  parts[3] = Buffer.from('tampered').toString('base64url');
  assert.throws(() => decrypt(parts.join('.'), key));
  assert.throws(() => decrypt(box, parseDataKey('b'.repeat(64))));
});

test('canonical JSON ignores key order and undefined', () => {
  assert.equal(canonicalJson({ b: 1, a: { d: [1, { z: 1, y: 2 }], c: undefined } }), canonicalJson({ a: { d: [1, { y: 2, z: 1 }] }, b: 1 }));
});

test('Exam IDs look like TXM-XXXXXX with no confusable characters', () => {
  for (let i = 0; i < 200; i++) assert.match(newExamId(), /^TXM-[2-9A-HJ-NP-Z]{6}$/);
});

test('config refuses to share the main site database and needs a 32-byte key', () => {
  const env = { EXAM_DATABASE_URL: 'postgres://x@localhost/tieedu_exam', EXAM_DATA_KEY: 'a'.repeat(64) } as NodeJS.ProcessEnv;
  assert.equal(loadConfig(env).port, 5100);
  assert.throws(() => loadConfig({ ...env, DATABASE_URL: env.EXAM_DATABASE_URL }), ConfigError);
  assert.throws(() => loadConfig({ ...env, EXAM_DATA_KEY: 'short' }), ConfigError);
  assert.throws(() => loadConfig({ ...env, EXAM_DATA_KEY: undefined }), ConfigError);
  assert.throws(() => loadConfig({ ...env, NODE_ENV: 'production' }), /SUPER_ADMIN_IPS/);
});

test('passwords: scrypt hashes verify, old bcrypt hashes still verify, wrong ones fail', async () => {
  const h = await hashPassword('Quiet-River-Lamp-42');
  assert.match(h, /^scrypt\$16384\$8\$1\$/);
  assert.equal(await verifyPassword('Quiet-River-Lamp-42', h), true);
  assert.equal(await verifyPassword('quiet-river-lamp-42', h), false);
  assert.notEqual(await hashPassword('Quiet-River-Lamp-42'), h, 'salted');
  assert.equal(await verifyPassword('old-pass-123', bcrypt.hashSync('old-pass-123', 4)), true);
  assert.equal(await verifyPassword('x', null), false);
  assert.equal(await verifyPassword('x', 'garbage'), false);
});

test('scrypt does not block the event loop', async () => {
  let ticks = 0;
  const t = setInterval(() => ticks++, 5);
  await Promise.all(Array.from({ length: 8 }, (_, i) => hashPassword(`pw-${i}-long-enough`)));
  clearInterval(t);
  assert.ok(ticks >= 3, `the main thread kept running (${ticks} ticks)`);
});

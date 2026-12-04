/** TiEEdu Exam E3b: drive rules (pure). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { eligibilityProblems, launchProblems, needsApproval, newAdmitCode, registrationProblem, consentText } from '../src/drives/rules';
import { ORG_PERMISSIONS, ORG_ROLE_PERMISSIONS } from '../src/auth/orgPermissions';
import { EX_PERMISSIONS } from '../src/auth/permissions';

const crit = { batch_years: [2027], degrees: ['B.Tech'], branches: ['CSE', 'IT'], colleges: [], min_cgpa: 7, max_backlogs: 0 };
const good = { college: 'GLA University', degree: 'B. Tech', branch: 'cse', batch_year: 2027, cgpa: 7.5, backlogs: 0 };

test('eligibility: matches ignore case and dots; every failure gives a reason', () => {
  assert.deepEqual(eligibilityProblems(crit, good), []);
  assert.match(eligibilityProblems(crit, null)[0], /Fill in your profile/);
  assert.match(eligibilityProblems(crit, { ...good, batch_year: 2026 }).join(' '), /2027 batch; your profile says 2026/);
  assert.match(eligibilityProblems(crit, { ...good, cgpa: 6.9 }).join(' '), /minimum CGPA is 7/);
  assert.match(eligibilityProblems(crit, { ...good, backlogs: 1 }).join(' '), /At most 0 active backlogs/);
  assert.match(eligibilityProblems(crit, { ...good, branch: 'ECE' }).join(' '), /CSE, IT/);
  assert.match(eligibilityProblems(crit, { ...good, cgpa: null }).join(' '), /Add your CGPA/);
  assert.equal(eligibilityProblems({ ...crit, colleges: ['IIT Delhi'] }, good).length, 1);
  assert.deepEqual(eligibilityProblems({ batch_years: [], degrees: [], branches: [], colleges: [], min_cgpa: null, max_backlogs: null }, { ...good, cgpa: null }), [], 'empty criteria = anyone with a profile');
});

test('registration window and approval threshold', () => {
  const now = new Date('2026-12-10T10:00:00Z');
  const d = { status: 'open', registration_opens_at: new Date('2026-12-09T00:00:00Z'), registration_closes_at: new Date('2026-12-12T00:00:00Z') };
  assert.equal(registrationProblem(d, now), null);
  assert.ok(registrationProblem({ ...d, status: 'draft' }, now));
  assert.ok(registrationProblem({ ...d, registration_opens_at: new Date('2026-12-11T00:00:00Z') }, now));
  assert.ok(registrationProblem({ ...d, registration_closes_at: now }, now));
  assert.equal(needsApproval(500), false);
  assert.equal(needsApproval(501), true);
  assert.equal(needsApproval(null), true, 'no limit = needs approval');
});

test('launch checks', () => {
  const now = new Date('2026-12-10T10:00:00Z');
  const d = { title: 'Graduate hiring 2027', role_title: 'Graduate engineer', description: 'x'.repeat(100), registration_opens_at: now, registration_closes_at: new Date(now.getTime() + 86400000) };
  assert.deepEqual(launchProblems(d, [{ kind: 'assessment', assessment_id: 'a', slots: 1 }, { kind: 'interview', assessment_id: null, slots: 0 }], now), []);
  assert.ok(launchProblems(d, [], now).some((p) => /at least one round/.test(p)));
  assert.ok(launchProblems(d, [{ kind: 'interview', assessment_id: null, slots: 0 }], now).some((p) => /first round must be an online assessment/.test(p)));
  assert.ok(launchProblems(d, [{ kind: 'assessment', assessment_id: 'a', slots: 0 }], now).some((p) => /slot/.test(p)));
  assert.ok(launchProblems({ ...d, description: 'short' }, [{ kind: 'assessment', assessment_id: 'a', slots: 1 }], now).some((p) => /Describe the role/.test(p)));
});

test('admit codes and consent text', () => {
  const codes = new Set(Array.from({ length: 500 }, newAdmitCode));
  assert.equal(codes.size, 500);
  for (const c of codes) assert.match(c, /^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);
  assert.match(consentText('Acme'), /shared with Acme for this drive only/);
});

test('organisation permissions never overlap the exam team catalogue; viewers cannot manage drives', () => {
  for (const p of ORG_PERMISSIONS) assert.ok(!(EX_PERMISSIONS as readonly string[]).includes(p));
  assert.ok(!ORG_ROLE_PERMISSIONS.org_viewer.includes('org.drive.manage'));
  assert.ok(ORG_ROLE_PERMISSIONS.recruiter.includes('org.drive.manage'));
});

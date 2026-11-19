/**
 * Fellowship HQ — phase 0 rule tests (FELLOWSHIP_PORTAL_PLAN.md §2, §7, §8).
 *
 * Pure: no server, no PostgreSQL. What must never regress silently is the
 * RULES: the catalogue staying separate from /admin and /tpo, who may grant
 * whom, the maker-checker rule, escalation timing, and the claims checker.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ALL_HQ_PERMISSIONS,
  HQ_ROLES,
  HQ_ROLE_LABELS,
  HQ_ROLE_PERMISSIONS,
  HQ_WILDCARD,
  assertKnownHqPermission,
  assignableHqRoles,
  expandHqGrant,
  hqCan,
} from '../src/fellowship/permissions';
import { ALL_PERMISSIONS } from '../src/lib/rbac';
import { ALL_PLACEMENT_PERMISSIONS } from '../src/placement/permissions';
import { buildHqAuthority, type HqGrant } from '../src/fellowship/access';
import { checkClaims } from '../src/fellowship/claims';
import {
  APPROVAL_KINDS,
  buildDigest,
  decisionBlocker,
  escalationsDue,
  inCollegeScope,
  type ApprovalLike,
  type TaskLike,
} from '../src/fellowship/rules';

// ---------------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------------

test('HQ permissions are well-formed and unique', () => {
  for (const p of ALL_HQ_PERMISSIONS) assert.match(p, /^hq\.[a-z_]+\.[a-z_]+$/, p);
  assert.equal(new Set(ALL_HQ_PERMISSIONS).size, ALL_HQ_PERMISSIONS.length);
});

test('HQ catalogue never overlaps /admin or /tpo catalogues', () => {
  assert.deepEqual(ALL_HQ_PERMISSIONS.filter((p) => ALL_PERMISSIONS.includes(p)), []);
  assert.deepEqual(ALL_HQ_PERMISSIONS.filter((p) => ALL_PLACEMENT_PERMISSIONS.includes(p)), []);
});

test('every role has a label and only known permissions; only hq_owner holds the wildcard', () => {
  for (const r of HQ_ROLES) {
    assert.ok(HQ_ROLE_LABELS[r], `label for ${r}`);
    for (const p of HQ_ROLE_PERMISSIONS[r]) {
      if (p === HQ_WILDCARD) assert.equal(r, 'hq_owner');
      else assert.ok(ALL_HQ_PERMISSIONS.includes(p), `${r} holds unknown ${p}`);
    }
  }
});

test('unknown permissions fail at declaration time', () => {
  assert.throws(() => assertKnownHqPermission('hq.results.release'));
  assert.doesNotThrow(() => assertKnownHqPermission('hq.claims.check'));
});

test('extra grant permissions add to role defaults and ignore unknown strings', () => {
  const p = expandHqGrant({ role: 'mentor', permissions: ['hq.audit.read', 'admin.everything'] });
  assert.ok(p.has('hq.audit.read'));
  assert.ok(p.has('hq.home.read'));
  assert.ok(!p.has('admin.everything'));
});

test('who can grant whom', () => {
  assert.deepEqual(assignableHqRoles(['hq_owner']), HQ_ROLES);
  const adv = assignableHqRoles(['fellowship_advisor']);
  assert.ok(!adv.includes('hq_owner') && !adv.includes('fellowship_advisor'));
  assert.ok(adv.includes('college_advisor') && adv.includes('mentor'));
  assert.deepEqual(assignableHqRoles(['college_advisor', 'mentor']), []);
});

test('read-only and front-line roles cannot write people, approve claims or read audit', () => {
  for (const r of ['viewer', 'mentor', 'ta', 'item_writer', 'support_agent'] as const) {
    const p = expandHqGrant({ role: r });
    assert.ok(!hqCan(p, 'hq.people.write'), r);
    assert.ok(!hqCan(p, 'hq.claims.approve'), r);
  }
  assert.ok(!hqCan(expandHqGrant({ role: 'viewer' }), 'hq.claims.check'));
});

// ---------------------------------------------------------------------------
// Authority (union of grants)
// ---------------------------------------------------------------------------

const grant = (over: Partial<HqGrant>): HqGrant => ({
  access_id: 'a',
  user_id: 'u1',
  email: 'u1@x.test',
  name: '',
  role: 'mentor',
  college_ids: ['c1'],
  track: 'standard',
  permissions: [],
  status: 'active',
  expires_at: null,
  ...over,
});

test('authority merges roles, permissions, colleges and tracks', () => {
  const a = buildHqAuthority('u1', 'u1@x.test', [
    grant({ role: 'mentor', college_ids: ['c1'], track: 'standard' }),
    grant({ access_id: 'b', role: 'college_advisor', college_ids: ['c2'], track: 'development' }),
  ]);
  assert.deepEqual(a.collegeScope!.sort(), ['c1', 'c2']);
  assert.deepEqual(a.tracks!.sort(), ['development', 'standard']);
  assert.ok(hqCan(a.permissions, 'hq.tasks.write'));
});

test('any national grant makes the scope national; any trackless grant removes the track limit', () => {
  const a = buildHqAuthority('u1', 'e', [grant({ college_ids: ['c1'] }), grant({ access_id: 'b', role: 'viewer', college_ids: null, track: null })]);
  assert.equal(a.collegeScope, null);
  assert.equal(a.tracks, null);
});

test('owner wildcard is national even with a scoped row', () => {
  const a = buildHqAuthority('u1', 'e', [grant({ role: 'hq_owner', college_ids: ['c1'] })]);
  assert.equal(a.collegeScope, null);
});

// ---------------------------------------------------------------------------
// Two-person approvals
// ---------------------------------------------------------------------------

const future = new Date(Date.now() + 86_400_000).toISOString();
const approval = (over: Partial<ApprovalLike> = {}): ApprovalLike => ({
  kind: 'claims_override',
  state: 'pending',
  maker_id: 'maker',
  college_id: null,
  expires_at: future,
  ...over,
});
const actor = (userId: string, role: Parameters<typeof expandHqGrant>[0]['role'], scope: string[] | null = null) => ({
  userId,
  permissions: expandHqGrant({ role }),
  collegeScope: scope,
});

test('the maker can never approve their own request, even as owner', () => {
  assert.match(decisionBlocker(approval(), actor('maker', 'hq_owner'))!, /different person/);
});

test('a checker needs the kind’s permission', () => {
  assert.equal(APPROVAL_KINDS.claims_override.checkerPermission, 'hq.claims.approve');
  assert.match(decisionBlocker(approval(), actor('other', 'sales_exec'))!, /cannot approve/);
  assert.equal(decisionBlocker(approval(), actor('other', 'sales_manager')), null);
});

test('decided or expired approvals cannot be decided again', () => {
  assert.match(decisionBlocker(approval({ state: 'approved' }), actor('other', 'hq_owner'))!, /already approved/);
  assert.match(decisionBlocker(approval({ expires_at: new Date(Date.now() - 1000).toISOString() }), actor('other', 'hq_owner'))!, /expired/);
});

test('college scope applies to checkers; national items need a national checker', () => {
  assert.ok(inCollegeScope({ collegeScope: null }, 'c1'));
  assert.ok(inCollegeScope({ collegeScope: ['c1'] }, 'c1'));
  assert.ok(!inCollegeScope({ collegeScope: ['c1'] }, 'c2'));
  assert.ok(!inCollegeScope({ collegeScope: ['c1'] }, null));
  assert.match(decisionBlocker(approval({ college_id: 'c2' }), actor('other', 'sales_manager', ['c1']))!, /outside your scope/);
});

// ---------------------------------------------------------------------------
// Escalation
// ---------------------------------------------------------------------------

const H = 3_600_000;
const now = new Date('2026-12-01T10:00:00Z');
const task = (over: Partial<TaskLike>): TaskLike => ({
  task_id: 't',
  title: 'Upload roll list',
  owner_id: 'owner',
  status: 'in_progress',
  due_at: null,
  escalate_to: 'boss',
  escalated_at: null,
  blocked_since: null,
  ...over,
});

test('overdue tasks escalate after 24 hours of grace, once', () => {
  assert.deepEqual(escalationsDue([task({ due_at: new Date(now.getTime() - 23 * H) })], now), []);
  const e = escalationsDue([task({ due_at: new Date(now.getTime() - 25 * H) })], now);
  assert.equal(e.length, 1);
  assert.equal(e[0].reason, 'overdue');
  assert.equal(e[0].to, 'boss');
  assert.deepEqual(escalationsDue([task({ due_at: new Date(now.getTime() - 25 * H), escalated_at: now })], now), []);
});

test('blocked tasks escalate after 2 days even when not yet due', () => {
  const e = escalationsDue([task({ status: 'blocked', blocked_since: new Date(now.getTime() - 49 * H), due_at: new Date(now.getTime() + 100 * H) })], now);
  assert.equal(e[0]?.reason, 'blocked');
  assert.deepEqual(escalationsDue([task({ status: 'blocked', blocked_since: new Date(now.getTime() - 47 * H) })], now), []);
});

test('done tasks, tasks with no escalation contact, and self-escalation never escalate', () => {
  const old = new Date(now.getTime() - 100 * H);
  assert.deepEqual(escalationsDue([task({ status: 'done', due_at: old })], now), []);
  assert.deepEqual(escalationsDue([task({ escalate_to: null, due_at: old })], now), []);
  assert.deepEqual(escalationsDue([task({ escalate_to: 'owner', due_at: old })], now), []);
});

// ---------------------------------------------------------------------------
// Digest
// ---------------------------------------------------------------------------

test('digest groups overdue, due today (IST), blocked, approvals and unread alerts', () => {
  const d = buildDigest(
    {
      name: 'A',
      tasks: [
        { task_id: '1', title: 'late', status: 'in_progress', due_at: new Date(now.getTime() - 2 * H) },
        { task_id: '2', title: 'today', status: 'not_started', due_at: new Date('2026-12-01T17:00:00Z') },
        { task_id: '3', title: 'stuck', status: 'blocked', due_at: new Date('2026-12-09T10:00:00Z') },
        { task_id: '4', title: 'finished', status: 'done', due_at: new Date(now.getTime() - 50 * H) },
      ],
      alerts: [
        { title: 'new', severity: 'info', read_at: null },
        { title: 'seen', severity: 'info', read_at: now },
      ],
      approvalsWaiting: [{ summary: 'claims', kind: 'claims_override' }],
    },
    now
  );
  assert.deepEqual(d.overdue, ['late']);
  assert.deepEqual(d.dueToday, ['today']);
  assert.deepEqual(d.blocked, ['stuck']);
  assert.deepEqual(d.alerts, ['new']);
  assert.equal(d.empty, false);
  assert.match(d.subject, /1 overdue, 1 due today, 1 waiting for your approval/);
});

test('an empty digest says so', () => {
  const d = buildDigest({ name: 'A', tasks: [], alerts: [], approvalsWaiting: [] }, now);
  assert.equal(d.empty, true);
});

// ---------------------------------------------------------------------------
// Claims checker
// ---------------------------------------------------------------------------

const blockedRules = (t: string) => checkClaims(t).blocked.map((f) => f.rule);

test('Level-4 promises are blocked', () => {
  const cases = [
    'Join now and get a guaranteed job!',
    'We guarantee placement for every Fellow.',
    'Placement is guaranteed after the programme.',
    'Our job guarantee covers all branches.',
    '100% placement in top companies.',
    'Assured salary from partner firms.',
    'Hired with no interview required.',
    'Fellows earn from day one.',
    'You will earn ₹50,000 per month as an agent engineer.',
    'Students will get 6 LPA packages.',
    'Placement pakka hai.',
    'नौकरी की गारंटी',
  ];
  for (const c of cases) assert.equal(checkClaims(c).status, 'blocked', c);
});

test('blocked phrases inside a negation become warnings for a human', () => {
  const r = checkClaims('We do not promise a guaranteed job; outcomes depend on employers.');
  assert.equal(r.status, 'needs_approval');
  assert.deepEqual(r.blocked, []);
  assert.ok(r.warnings.some((w) => w.rule === 'guaranteed-outcome:negated'));
});

test('outcome percentages, bare guarantees, superlatives and scarcity need approval', () => {
  assert.equal(checkClaims('62% of certified Fellows received offers last cohort.').status, 'needs_approval');
  assert.equal(checkClaims('Our money-back guarantee covers the mentor ratio.').status, 'needs_approval');
  assert.equal(checkClaims("India's best fellowship.").status, 'needs_approval');
  assert.equal(checkClaims('Only 20 seats left, hurry!').status, 'needs_approval');
});

test('honest copy passes clear', () => {
  const r = checkClaims(
    'You will be assessed, trained for 500 hours, and certified if you meet the bar. Your verified profile goes to every recruiter on the platform.'
  );
  assert.equal(r.status, 'clear', JSON.stringify(r));
});

test('a blocked phrase is not also reported as a bare-guarantee warning', () => {
  const r = checkClaims('Guaranteed placement.');
  assert.deepEqual(blockedRules('Guaranteed placement.'), ['guaranteed-outcome']);
  assert.ok(!r.warnings.some((w) => w.rule === 'bare-guarantee'));
});

test('findings carry the matched text and its position', () => {
  const text = 'Hello. 100% placement for all.';
  const f = checkClaims(text).blocked[0];
  assert.equal(text.slice(f.index, f.index + f.match.length), f.match);
});

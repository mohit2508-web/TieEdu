/**
 * Student segments (lib/studentSegments): college grouping, filters, CSV, and
 * the email-list sync's consent rules.
 *   npm run test:segments
 */
import assert from 'node:assert/strict';
import {
  applyFilters, buildStudentRows, collegeFacets, collegeKey, collegeTag, NO_COLLEGE,
  parseFilters, studentsCsv, syncStudentsToEmailList,
} from '../src/lib/studentSegments';
import { can, resolveAuthority } from '../src/lib/rbac';

const user = (id: string, extra: Record<string, unknown> = {}) => ({
  id, name: `Student ${id}`, email: `${id}@x.in`, role: 'user', created_at: '2026-10-01T00:00:00Z', ...extra,
});

const db: any = {
  users: [
    user('a', { college: 'GLA University', grad_year: 2027, branch: 'CSE' }),
    user('b', { college: 'gla  university ', grad_year: 2028, branch: 'cse' }),
    user('c', { college: 'G.L.A. University', notify: { email: false, push: true, whatsapp: true }, whatsapp: { number: '+919999999999', verified: true } }),
    user('d', { college: 'IIT Delhi', created_at: '2026-12-01T00:00:00Z' }),
    user('e', {}),
    user('f', { college: '=HYPERLINK("x")' }),
    { id: 'adm', name: 'Admin', email: 'admin@x.in', role: 'admin', college: 'GLA University', created_at: '2026-01-01' },
  ],
  orders: [{ user_id: 'b', status: 'paid', amount_paisa: 9900 }],
  email_leads: [
    { id: 'l1', email: 'd@x.in', status: 'unsubscribed', tags: [], source: 'csv', consent_at: '', created_at: '', updated_at: '' },
    { id: 'l2', email: 'a@x.in', status: 'active', tags: ['old'], source: 'csv', consent_at: '', created_at: '', updated_at: '' },
  ],
};

// College buckets merge spelling and punctuation variants.
assert.equal(collegeKey('G.L.A. University'), 'gla university');
assert.equal(collegeKey(' gla  University '), 'gla university');
assert.equal(collegeTag('gla university'), 'college:gla-university');

const rows = buildStudentRows(db);
const facets = collegeFacets(rows);
assert.deepEqual(facets[0], { key: 'gla university', name: 'GLA University', count: 3, paid: 1 }, 'admin left out of counts');
assert.equal(facets[facets.length - 1].key, NO_COLLEGE, 'no-college bucket comes last');

// Filters.
const gla = parseFilters({ college: 'GLA University' });
assert.deepEqual(applyFilters(rows, gla).map((r) => r.id).sort(), ['a', 'adm', 'b', 'c']);
assert.deepEqual(applyFilters(rows, parseFilters({ college: NO_COLLEGE })).map((r) => r.id), ['e']);
assert.deepEqual(applyFilters(rows, parseFilters({ college: 'gla university|iit delhi', paid: 'no' })).map((r) => r.id).sort(), ['a', 'adm', 'c', 'd']);
assert.deepEqual(applyFilters(rows, parseFilters({ branch: 'CSE', grad_year: '2028' })).map((r) => r.id), ['b']);
assert.deepEqual(applyFilters(rows, parseFilters({ joined_from: '2026-11-15' })).map((r) => r.id), ['d']);
assert.deepEqual(parseFilters({ grad_year: 'abc', paid: 'maybe', joined_from: 'x' }), {}, 'junk dropped');

// CSV: header, BOM, opt-out shown, formula cells neutralised.
const csv = studentsCsv(rows.filter((r) => r.role !== 'admin'));
assert.ok(csv.startsWith('﻿name,email,college,grad_year'));
assert.ok(csv.includes('Student c,c@x.in,G.L.A. University,,,+919999999999,yes,no,yes'));
assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`), 'formula cell is quoted and prefixed');

// Email-list sync.
const res = syncStudentsToEmailList(db, applyFilters(rows, parseFilters({ college: 'gla university|iit delhi' })), 'Diwali 2026');
assert.equal(res.added, 1, 'b is new (a already a lead, c opted out, d unsubscribed, admin skipped)');
assert.equal(res.tagged, 1, 'a gets the college tag');
assert.equal(res.skipped_opted_out, 1);
assert.equal(res.skipped_blocked, 1);
assert.ok(res.tags.includes('college:gla-university') && res.tags.includes('diwali-2026'));
const leadA = db.email_leads.find((l: any) => l.email === 'a@x.in');
assert.deepEqual(leadA.tags, ['old', 'student', 'college:gla-university', 'diwali-2026']);
assert.equal(leadA.status, 'active');
const leadD = db.email_leads.find((l: any) => l.email === 'd@x.in');
assert.deepEqual(leadD.tags, [], 'unsubscribed lead untouched');
assert.equal(db.email_leads.some((l: any) => l.email === 'c@x.in'), false, 'opted-out student never added');

// Second run changes nothing.
const again = syncStudentsToEmailList(db, applyFilters(rows, parseFilters({ college: 'gla university' })), 'Diwali 2026');
assert.equal(again.added + again.tagged, 0);

// Permission: admins can export, support and analysts cannot.
const auth = (role: string) => resolveAuthority({ id: 'u1', role: 'admin' } as any, [{
  id: 's1', user_id: 'u1', role, permissions: [], status: 'active', created_by: null, created_at: '2026-01-01T00:00:00.000Z',
} as any]);
assert.equal(can(auth('admin'), 'users.export'), true);
assert.equal(can(auth('support'), 'users.export'), false);
assert.equal(can(auth('analyst'), 'users.export'), false);

console.log('student-segments: all checks passed');

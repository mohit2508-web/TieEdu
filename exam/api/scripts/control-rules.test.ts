/** TiEEdu Exam E4b: control-room rules (pure). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { EVENT_TYPES, STRIKE_TYPES } from '../src/runner/rules';
import { EVENT_SEVERITY, ONLINE_MS, canDecideTermination, colour, effectiveEndsAt, liveStatus, severityOf } from '../src/runner/live';
import { ROLE_PERMISSIONS } from '../src/auth/permissions';

const now = new Date('2026-12-10T10:00:00Z');
const ago = (ms: number) => new Date(now.getTime() - ms);

test('every event type has a severity; every strike is at least medium', () => {
  for (const t of EVENT_TYPES) assert.ok(t in EVENT_SEVERITY, t);
  for (const t of STRIKE_TYPES) assert.ok(['high', 'medium'].includes(severityOf(t)), t);
  assert.equal(severityOf('phone_detected'), 'high');
  assert.equal(severityOf('copy'), 'low');
});

test('live status: lobby, in exam, disconnected after silence, paused vs on hold, terminated', () => {
  const base = { status: 'in_progress', paused_at: null, last_seen_at: ago(5000), submit_reason: null };
  assert.equal(liveStatus(null, false, now), 'not_started');
  assert.equal(liveStatus({ ...base, status: 'lobby' }, false, now), 'lobby');
  assert.equal(liveStatus(base, false, now), 'in_exam');
  assert.equal(liveStatus({ ...base, last_seen_at: ago(ONLINE_MS + 1000) }, false, now), 'disconnected');
  assert.equal(liveStatus({ ...base, last_seen_at: null }, false, now), 'disconnected');
  assert.equal(liveStatus({ ...base, paused_at: ago(1000) }, false, now), 'paused');
  assert.equal(liveStatus({ ...base, paused_at: ago(1000) }, true, now), 'on_hold');
  assert.equal(liveStatus({ ...base, status: 'submitted', submit_reason: 'terminated' }, false, now), 'terminated');
  assert.equal(liveStatus({ ...base, status: 'submitted', submit_reason: 'time_up' }, false, now), 'submitted');
});

test('colour: red for a serious flag or one warning from the limit', () => {
  assert.equal(colour({ high: 0, medium: 0 }, 0, 3), 'green');
  assert.equal(colour({ high: 0, medium: 1 }, 0, 3), 'amber');
  assert.equal(colour({ high: 0, medium: 0 }, 1, 3), 'amber');
  assert.equal(colour({ high: 0, medium: 0 }, 2, 3), 'red');
  assert.equal(colour({ high: 1, medium: 0 }, 0, 3), 'red');
});

test('paused time never counts: the end moves forward while paused', () => {
  const ends = new Date(now.getTime() + 10 * 60_000);
  assert.equal(effectiveEndsAt(ends, null, now)!.getTime(), ends.getTime());
  assert.equal(effectiveEndsAt(ends, ago(3 * 60_000), now)!.getTime(), ends.getTime() + 3 * 60_000);
  assert.equal(effectiveEndsAt(null, null, now), null);
});

test('two-person termination: the asker cannot decide; only proctors act, only leads decide', () => {
  assert.equal(canDecideTermination('s1', 's1'), false);
  assert.equal(canDecideTermination('s1', 's2'), true);
  assert.ok(ROLE_PERMISSIONS.proctor.includes('ex.proctor.act'));
  assert.ok(!ROLE_PERMISSIONS.proctor.includes('ex.proctor.lead'));
  assert.ok(ROLE_PERMISSIONS.proctor_lead.includes('ex.proctor.lead'));
  for (const r of ['question_editor', 'support', 'auditor', 'finance', 'integrity_reviewer', 'onboarding', 'content_lead'] as const) {
    assert.ok(!ROLE_PERMISSIONS[r].includes('ex.proctor.act' as never), r);
  }
});

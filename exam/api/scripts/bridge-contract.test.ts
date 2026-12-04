/**
 * TiEEdu Exam E3d: the bridge contract must match what tieedu.in actually
 * implements (backend/src/lib/bridge/core.ts + routes/bridge.routes.ts).
 * Reads their source, so a change on either side fails this test.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { safeReturnUrl, signTimestamped, signedHeaders } from '../src/bridge/tieedu';
import { backoffMs } from '../src/services/bridge';
import { loadBridge, ConfigError } from '../src/config';

const backend = path.resolve(__dirname, '../../../backend/src');
const core = fs.readFileSync(path.join(backend, 'lib/bridge/core.ts'), 'utf8');
const routes = fs.readFileSync(path.join(backend, 'routes/bridge.routes.ts'), 'utf8');

test('signature: hex HMAC-SHA256 of `${timestamp}.${rawBody}`, same as tieedu.in', () => {
  assert.match(core, /hmacSha256Hex\(secret, `\$\{timestamp\}\.\$\{rawBody\}`\)/);
  const expected = crypto.createHmac('sha256', 's3cret').update('1700000000.{"a":1}').digest('hex');
  assert.equal(signTimestamped('s3cret', '1700000000', '{"a":1}'), expected);
});

test('headers and endpoints exist on tieedu.in', () => {
  for (const h of ['X-Bridge-Provider', 'X-Bridge-Timestamp', 'X-Bridge-Signature']) assert.ok(routes.includes(h), h);
  assert.match(routes, /router\.post\('\/introspect'/);
  assert.match(routes, /router\.post\('\/events'/);
  const h = signedHeaders('tieedu_exam', 'k', '{}', 1_700_000_000_000);
  assert.equal(h['x-bridge-timestamp'], '1700000000');
  assert.equal(h['x-bridge-provider'], 'tieedu_exam');
});

test('the claims and event fields we use are the ones tieedu.in sends and reads', () => {
  for (const f of ['sub:', 'drive_id:', 'test_id:', 'provider_exam_id:', 'return_url:', 'email:', 'name:']) assert.ok(routes.includes(f), `introspect claim ${f}`);
  for (const f of ['body.event_type', 'body.tieedu_user_id', 'body.provider_attempt_id', 'body.event_id', 'body.drive_id', 'body.test_id', 'body.score', 'body.max_score', 'body.percentage', 'body.disqualified', "'attempt.started'", "'attempt.completed'"]) {
    assert.ok(routes.includes(f), `event field ${f}`);
  }
});

test('return links are http(s) only; backoff grows to an hour', () => {
  assert.equal(safeReturnUrl('https://tieedu.in/mock-drive/drives/x'), 'https://tieedu.in/mock-drive/drives/x');
  assert.equal(safeReturnUrl('javascript:alert(1)'), '');
  assert.equal(safeReturnUrl('http://evil.example/'), '');
  assert.deepEqual([1, 2, 3, 7, 20].map((n) => backoffMs(n) / 60000), [1, 2, 4, 60, 60]);
});

test('bridge config: off when unset; strict when set', () => {
  assert.equal(loadBridge({} as NodeJS.ProcessEnv), null);
  const good = { EXAM_TIEEDU_BRIDGE_URL: 'https://tieedu.in/api/bridge/', EXAM_TIEEDU_PROVIDER_CODE: 'tieedu_exam', EXAM_TIEEDU_INTROSPECT_SECRET: 'i'.repeat(40), EXAM_TIEEDU_WEBHOOK_SECRET: 'w'.repeat(40) } as NodeJS.ProcessEnv;
  assert.equal(loadBridge(good)!.baseUrl, 'https://tieedu.in/api/bridge');
  assert.throws(() => loadBridge({ ...good, EXAM_TIEEDU_WEBHOOK_SECRET: 'short' }), ConfigError);
  assert.throws(() => loadBridge({ ...good, EXAM_TIEEDU_WEBHOOK_SECRET: 'i'.repeat(40) }), /different/);
  assert.throws(() => loadBridge({ ...good, NODE_ENV: 'production', EXAM_TIEEDU_BRIDGE_URL: 'http://tieedu.in/api/bridge' }), /https/);
});

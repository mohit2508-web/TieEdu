/**
 * TiEEdu Exam E9a: request limits. Rules (pure) and the live app: code
 * guessing is stopped, while a college lab (many students, one public IP)
 * signing in and saving answers together is never blocked.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';

import type { Db } from '../src/db/db';
import { migrate } from '../src/db/schema';
import { createApp } from '../src/http/app';
import { RULES, RateLimiter, classify } from '../src/lib/rateLimit';
import { parseDataKey } from '../src/config';

test('rules: which limit applies to what', () => {
  const c = (m: string, p: string, cookies: Record<string, string> = {}) => classify(m, p, '1.2.3.4', cookies);
  assert.equal(c('POST', '/candidate/auth/login')?.rule.name, 'auth');
  assert.equal(c('POST', '/candidate/auth/signup')?.rule.name, 'auth');
  assert.equal(c('POST', '/sso/tieedu')?.rule.name, 'auth');
  assert.equal(c('POST', '/staff/invite/abc')?.rule.name, 'auth');
  assert.equal(c('GET', '/public/certificates/C-123')?.rule.name, 'lookup');
  assert.equal(c('GET', '/public/admit/X1')?.rule.name, 'lookup');
  assert.equal(c('GET', '/public/contests')?.rule.name, 'public');
  assert.equal(c('GET', '/health'), null);
  const exam = c('POST', '/candidate/attempts/a1/answers', { ex_cand: 'tok-1' });
  assert.equal(exam?.rule.name, 'session');
  assert.notEqual(exam?.key, '1.2.3.4', 'the exam is limited per session, never per IP');
  assert.notEqual(c('POST', '/candidate/attempts/a1/answers', { ex_cand: 'tok-2' })?.key, exam?.key);
  assert.equal(c('GET', '/ops/sittings', { ex_staff: 's' })?.rule.name, 'session');
  assert.equal(c('GET', '/ops/banks', { ex_org: 'o' })?.rule.name, 'session', 'organisation sign-in on the console');
  assert.equal(c('POST', '/side-cam/tok123/media')?.rule.name, 'sidecam');
});

test('limiter: counts within a window, slides, sweeps', () => {
  const l = new RateLimiter(100);
  const r = { name: 'auth', limit: 3, windowMs: 60_000 };
  const t0 = 1_000_000_000_000 - (1_000_000_000_000 % 60_000);
  assert.equal(l.hit(r, 'ip', t0), 0);
  assert.equal(l.hit(r, 'ip', t0 + 1), 0);
  assert.equal(l.hit(r, 'ip', t0 + 2), 0);
  assert.ok(l.hit(r, 'ip', t0 + 3) > 0, 'fourth refused');
  assert.equal(l.hit(r, 'other', t0 + 3), 0, 'per key');
  // Halfway through the next window, half of the last window still counts: 1.5 < 3 → allowed.
  assert.equal(l.hit(r, 'ip', t0 + 90_000), 0);
  // Two windows later everything is forgotten.
  for (let i = 0; i < 3; i++) assert.equal(l.hit(r, 'ip2', t0 + 200_000 + i), 0);
  l.sweep(t0 + 10 * 60_000);
  assert.equal(l.size, 0, 'old windows dropped');
  // Many keys (an attack): the map stays bounded.
  for (let i = 0; i < 500; i++) l.hit(r, `k${i}`, t0 + 11 * 60_000);
  assert.ok(l.size <= 100);
});

test('live: code guessing is stopped; a lab behind one IP is not', async (t) => {
  const pg = new PGlite();
  const db: Db = {
    query: (q, p) => pg.query(q, p as any[]) as any,
    tx: (fn) => pg.transaction((tr) => fn({ query: (q, p) => tr.query(q, p as any[]) as any })),
    exec: async (sql) => { await pg.exec(sql); },
    close: () => pg.close(),
  };
  await migrate(db);
  const app = createApp({ db, dataKey: parseDataKey('f1'.repeat(32)), superAdminIps: [], cookieSecure: false, trustProxy: 0, webUrl: 'http://exam.test' });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => { server.close(); await pg.close(); });
  const call = async (method: string, path: string, body?: unknown, cookie?: string) => {
    const res = await fetch(`${base}/v1${path}`, { method, headers: { 'content-type': 'application/json', 'x-exam-client': 'web', ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, retry: res.headers.get('retry-after'), cookie: res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '), body: (await res.json().catch(() => ({}))) as any };
  };

  await t.test('guessing certificate codes: refused after the limit, with Retry-After', async () => {
    let first429 = -1;
    for (let i = 0; i < RULES.lookup.limit + 5; i++) {
      const r = await call('GET', `/public/certificates/C-GUESS${i}`);
      if (r.status === 429 && first429 < 0) {
        first429 = i;
        assert.ok(Number(r.retry) >= 1);
        assert.equal(r.body.code, 'rate_limited');
      }
    }
    assert.equal(first429, RULES.lookup.limit, `refused from request ${RULES.lookup.limit + 1}`);
    assert.equal((await call('GET', '/health')).status, 200, 'health is never limited');
  });

  await t.test('a lab of 70 students behind one IP: sign up, then save often, all accepted', async () => {
    const cookies: string[] = [];
    for (let i = 0; i < 70; i++) {
      const r = await call('POST', '/candidate/auth/signup', { name: `Lab Student ${i}`, email: `lab${i}@gla.ac.in`, password: 'Quiet-Lantern-Path-82' });
      assert.equal(r.status, 200, `signup ${i}: ${JSON.stringify(r.body)}`);
      cookies.push(r.cookie);
    }
    // 70 × 20 = 1,400 requests from the same IP in well under a minute (far above the per-IP public limit).
    let refused = 0;
    for (let round = 0; round < 20; round++) {
      const rs = await Promise.all(cookies.map((c) => call('GET', '/candidate/me', undefined, c)));
      refused += rs.filter((r) => r.status === 429).length;
    }
    assert.equal(refused, 0);
  });

  await t.test('one runaway session is limited without touching the others', async () => {
    const a = await call('POST', '/candidate/auth/signup', { name: 'Runaway Script', email: 'bot@x.in', password: 'Quiet-Lantern-Path-82' });
    // In parallel batches, so all of it lands inside one window even on a busy machine.
    let refused = 0;
    for (let sent = 0; sent < RULES.session.limit + 60; sent += 100) {
      const rs = await Promise.all(Array.from({ length: 100 }, () => call('GET', '/candidate/me', undefined, a.cookie)));
      refused += rs.filter((r) => r.status === 429).length;
    }
    assert.ok(refused >= 10);
    const b = await call('POST', '/candidate/auth/login', { email: 'lab1@gla.ac.in', password: 'Quiet-Lantern-Path-82' });
    assert.equal((await call('GET', '/candidate/me', undefined, b.cookie)).status, 200);
  });
});

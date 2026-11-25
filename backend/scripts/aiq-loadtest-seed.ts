/**
 * AIQ load test: seed (or remove) fake students on a STAGING server
 * (AIQ_NEXT_LEVEL_PLAN.md §3.1, ops/loadtest/aiq/README.md).
 *
 *   AIQ_LOADTEST=1 npx ts-node --transpile-only scripts/aiq-loadtest-seed.ts seed 3000 > tokens.json
 *   AIQ_LOADTEST=1 npx ts-node --transpile-only scripts/aiq-loadtest-seed.ts clean
 *
 * Seeding adds users `loadtest-<n>` (emails @loadtest.invalid, which can never
 * receive mail) to the JSON store and registers them for AIQ in PostgreSQL,
 * then prints one signed access token per student for k6. Refuses to run
 * without AIQ_LOADTEST=1, with NODE_ENV=production, or without JWT_SECRET.
 */
import 'dotenv/config';
import jwt from 'jsonwebtoken';
import { loadDb, saveDb } from '../src/data/db';
import { aq, runAiqMigrations, useLocalPgliteIfAsked } from '../src/aiq/db';
import * as store from '../src/aiq/store';
import { validateRegistration } from '../src/aiq/engine';

const PREFIX = 'loadtest-';
const DOMAIN = '@loadtest.invalid';

function guard() {
  if (process.env.AIQ_LOADTEST !== '1') throw new Error('Set AIQ_LOADTEST=1 to confirm this is a staging server.');
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to run with NODE_ENV=production.');
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set.');
}

async function seed(n: number) {
  await runAiqMigrations();
  const db = loadDb();
  db.users = db.users || [];
  const have = new Set(db.users.map((u: any) => u.id));
  const now = new Date().toISOString();
  const users = Array.from({ length: n }, (_, i) => ({ id: `${PREFIX}${i}`, name: `Load Test ${i}`, email: `${PREFIX}${i}${DOMAIN}` }));
  for (const u of users) {
    if (!have.has(u.id)) db.users.push({ ...u, password_hash: '!', role: 'user', created_at: now, email_verified: false });
  }
  saveDb(db);
  const tracks = ['junior', 'senior', 'college'] as const;
  const grades = { junior: 'Class 9', senior: 'Class 11', college: '2nd year' } as const;
  for (const [i, u] of users.entries()) {
    if (await store.getRegistration(u.id)) continue;
    const track = tracks[i % 3];
    const v = validateRegistration({
      track, grade: grades[track], phone: `9${String(100000000 + i).slice(-9)}`, institution_name: `Load Test College ${i % 40}`,
      state: 'Uttar Pradesh', city: 'Mathura', show_name: true, consent_contact: false,
      ...(track !== 'college' ? { parent_name: 'Load Parent', parent_email: `parent-${i}${DOMAIN}`, parent_consent: true } : {}),
    });
    if (!v.ok) throw new Error(`Seed row ${i}: ${v.error}`);
    await store.insertRegistration(u, v.value, null, now);
  }
  const tokens = users.map((u) => jwt.sign({ sub: u.id, role: 'user' }, process.env.JWT_SECRET!, { expiresIn: '3h' }));
  process.stdout.write(JSON.stringify(tokens));
  console.error(`Seeded ${users.length} load-test students.`);
}

async function clean() {
  await runAiqMigrations();
  const like = `${PREFIX}%`;
  for (const t of ['aiq_attempt', 'aiq_daily_answer', 'aiq_warmup_attempt', 'aiq_email_log', 'aiq_help', 'aiq_ambassador', 'aiq_certificate', 'aiq_registration']) {
    await aq(`DELETE FROM ${t} WHERE user_id LIKE $1`, [like]);
  }
  const db = loadDb();
  const before = (db.users || []).length;
  db.users = (db.users || []).filter((u: any) => !String(u.id).startsWith(PREFIX));
  saveDb(db);
  console.error(`Removed ${before - db.users.length} load-test users and their AIQ rows.`);
}

(async () => {
  guard();
  await useLocalPgliteIfAsked();
  const [cmd, n] = process.argv.slice(2);
  if (cmd === 'seed') await seed(Math.min(20000, Math.max(1, Number(n) || 100)));
  else if (cmd === 'clean') await clean();
  else throw new Error('Usage: seed <count> | clean');
  process.exit(0);
})().catch((e) => { console.error(e.message || e); process.exit(1); });

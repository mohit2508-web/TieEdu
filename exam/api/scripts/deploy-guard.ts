import { loadConfig } from '../src/config';
import { pgDb } from '../src/db/db';
import { freezeStatus } from '../src/services/opsHealth';

/**
 * npm run deploy:guard: run BEFORE any deploy, restart or migration on the
 * exam server (plan §9.3 "no deploys during live slots"). Exit code 0 = safe;
 * 3 = an exam is live or starts within 60 minutes (the reasons are printed).
 * Override only for an emergency fix, and say why: DEPLOY_FORCE="reason".
 */
(async () => {
  const c = loadConfig();
  const db = pgDb({ connectionString: c.databaseUrl, ssl: c.databaseSsl, max: 1 });
  try {
    const f = await freezeStatus(db, new Date());
    if (!f.frozen) {
      console.log('OK: no live exams and none starting in the next 60 minutes. Safe to deploy.');
      return;
    }
    console.log('DEPLOY FREEZE: exams are live or about to start.');
    for (const r of f.reasons) console.log(`  - ${r}`);
    const force = (process.env.DEPLOY_FORCE || '').trim();
    if (force.length >= 10) {
      console.log(`Override given: "${force}". Tell the control room before restarting anything.`);
      return;
    }
    process.exitCode = 3;
  } finally {
    await db.close();
  }
})().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});

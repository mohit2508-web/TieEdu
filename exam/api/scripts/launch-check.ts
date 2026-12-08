import { loadConfig } from '../src/config';
import { pgDb } from '../src/db/db';
import { evaluateLaunch, gatherLaunchFacts } from '../src/services/launchCheck';

/**
 * npm run launch:check: go / no-go for real exams, on the server, with the
 * production .env. Exit code 1 when anything blocks launch. See
 * exam/LAUNCH_CHECKLIST.md for what this cannot check (people, legal, tests).
 */
(async () => {
  const c = loadConfig();
  const db = pgDb({ connectionString: c.databaseUrl, ssl: c.databaseSsl, max: 2 });
  try {
    const checks = evaluateLaunch(await gatherLaunchFacts(db, c, process.env));
    const icon = { ok: '✅', warn: '⚠️ ', fail: '❌' } as const;
    for (const ch of checks) console.log(`${icon[ch.level]} [${ch.area}] ${ch.text}${ch.fix ? `\n      → ${ch.fix}` : ''}`);
    const fails = checks.filter((x) => x.level === 'fail').length;
    const warns = checks.filter((x) => x.level === 'warn').length;
    console.log(`\n${fails ? 'NO-GO' : 'GO'}: ${fails} blocking, ${warns} to check, ${checks.length - fails - warns} fine.`);
    if (fails) process.exitCode = 1;
  } finally {
    await db.close();
  }
})().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});

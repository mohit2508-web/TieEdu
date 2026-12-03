import { loadConfig } from '../src/config';
import { pgDb } from '../src/db/db';
import { verifyAuditChain } from '../src/audit/ledger';

/** npm run audit:verify: checks the whole hash chain. Exit code 2 if broken (for cron alerts). */
(async () => {
  const c = loadConfig();
  const db = pgDb({ connectionString: c.databaseUrl, ssl: c.databaseSsl, max: 2 });
  try {
    const r = await verifyAuditChain(db);
    console.log(JSON.stringify(r));
    if (!r.ok) process.exitCode = 2;
  } finally {
    await db.close();
  }
})().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});

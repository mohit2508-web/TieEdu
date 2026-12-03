import { loadConfig } from '../src/config';
import { pgDb } from '../src/db/db';
import { migrate } from '../src/db/schema';

/** npm run migrate: applies pending exam migrations to EXAM_DATABASE_URL. */
(async () => {
  const c = loadConfig();
  const db = pgDb({ connectionString: c.databaseUrl, ssl: c.databaseSsl, max: 2 });
  try {
    const applied = await migrate(db, console.log);
    console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Already up to date.');
  } finally {
    await db.close();
  }
})().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});

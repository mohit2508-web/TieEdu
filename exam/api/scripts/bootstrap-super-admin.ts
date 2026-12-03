import { loadConfig } from '../src/config';
import { pgDb } from '../src/db/db';
import { migrate } from '../src/db/schema';
import { bootstrapSuperAdmin } from '../src/services/staff';

/**
 * Creates the FIRST exam super admin and prints a one-time invite link.
 * Refuses once any super admin exists: after that, people are added from the
 * console, where every grant is audited and approved by a second person.
 *
 *   npm run bootstrap:super-admin -- --email you@tieedu.in --name "Your Name"
 */
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

(async () => {
  const email = arg('email');
  const name = arg('name');
  if (!email || !name) throw new Error('Usage: npm run bootstrap:super-admin -- --email you@tieedu.in --name "Your Name"');
  const c = loadConfig();
  const db = pgDb({ connectionString: c.databaseUrl, ssl: c.databaseSsl, max: 2 });
  try {
    await migrate(db);
    const out = await bootstrapSuperAdmin(db, { email, name });
    console.log(`Super admin created for ${email}.`);
    console.log(`Open this link within 72 hours to set the password, then set up two-factor:`);
    console.log(`${c.webUrl}/ops/invite/${out.inviteToken}`);
  } finally {
    await db.close();
  }
})().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});

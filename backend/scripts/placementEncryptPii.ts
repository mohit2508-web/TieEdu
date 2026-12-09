/**
 * Encrypts students' phone numbers already stored in placement_student
 * (TPO_PLACEMENT_CLOUD_PLAN.md §9.4). Run once after PLACEMENT_PII_KEY is set.
 *
 *   PLACEMENT_PII_KEY=<32 bytes base64> npx ts-node --transpile-only scripts/placementEncryptPii.ts          # dry run
 *   PLACEMENT_PII_KEY=<...>             npx ts-node --transpile-only scripts/placementEncryptPii.ts --apply  # write
 *
 * Generate a key once:  node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
 * Keep it in backend/.env AND in a password manager: losing it makes the
 * encrypted numbers unreadable (they show as "locked"; nothing else breaks).
 *
 * Safe to re-run: values that already start with enc:v1: are skipped.
 */
// Reads backend/.env like the server does (DATABASE_URL, PLACEMENT_PII_KEY).
import 'dotenv/config';
import { getPool, isDbReachable } from '../src/db/client';
import { encryptPii, piiKey, PII_ENCRYPTED_FIELDS, PII_PREFIX } from '../src/placement/pii';

async function main() {
  const apply = process.argv.includes('--apply');
  const key = piiKey();
  if (!key) {
    console.error('PLACEMENT_PII_KEY is missing or not 32 bytes (base64 or 64 hex chars).');
    process.exit(1);
  }
  if (!(await isDbReachable(6000))) {
    console.error('Database not reachable (DATABASE_URL).');
    process.exit(1);
  }
  const pool = getPool();
  const cols = PII_ENCRYPTED_FIELDS.join(', ');
  const r = await pool.query(`SELECT college_id, roll_no, ${cols} FROM placement_student`);
  let rows = 0;
  let values = 0;
  for (const row of r.rows) {
    const sets: string[] = [];
    const params: any[] = [row.college_id, row.roll_no];
    for (const f of PII_ENCRYPTED_FIELDS) {
      const v = row[f];
      if (v && !String(v).startsWith(PII_PREFIX)) {
        params.push(encryptPii(String(v), key));
        sets.push(`${f} = $${params.length}`);
        values++;
      }
    }
    if (!sets.length) continue;
    rows++;
    if (apply) {
      await pool.query(`UPDATE placement_student SET ${sets.join(', ')}, updated_at = NOW() WHERE college_id = $1 AND roll_no = $2`, params);
    }
  }
  console.log(`${apply ? 'Encrypted' : 'Would encrypt'} ${values} value(s) in ${rows} student row(s) of ${r.rows.length}.`);
  if (!apply && values) console.log('Run again with --apply to write.');
  process.exit(0);
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});

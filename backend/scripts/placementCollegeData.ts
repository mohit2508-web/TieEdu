/**
 * Hand a college its Placement Cloud data, and delete it at the end of a
 * contract (DPA return-and-delete clause; ops/tpo/DPA_TEMPLATE_DRAFT.md).
 *
 *   Export only (phones stay encrypted unless --decrypt; needs PLACEMENT_PII_KEY):
 *     npx ts-node --transpile-only scripts/placementCollegeData.ts --slug gla-university --export ./gla-export.json [--decrypt]
 *
 *   Export, then delete everything (irreversible):
 *     npx ts-node --transpile-only scripts/placementCollegeData.ts --slug gla-university --export ./gla-export.json --delete --confirm-slug gla-university
 *
 * Safety: deletion always writes the export file first in the same run and
 * stops if that fails; the slug must be typed twice. The export file holds
 * personal data: hand it over through the channel the agreement names, then
 * delete your copy. Database backups age out on their own schedule (say so to
 * the college).
 */
// Reads backend/.env like the server does (DATABASE_URL, PLACEMENT_PII_KEY).
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { deleteCollegeData, exportCollegeData, findCollege } from '../src/placement/collegeData';

function arg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null;
}

async function main() {
  const slug = arg('slug');
  const file = arg('export');
  const del = process.argv.includes('--delete');
  if (!slug || !file) throw new Error('Usage: --slug <college> --export <file.json> [--decrypt] [--delete --confirm-slug <college>]');
  if (del && arg('confirm-slug') !== slug) throw new Error('To delete, repeat the slug with --confirm-slug');
  const college = await findCollege(slug);
  if (!college) throw new Error(`No college "${slug}"`);
  const data = await exportCollegeData(college.college_id, { decrypt: process.argv.includes('--decrypt') });
  const out = path.resolve(file);
  fs.writeFileSync(out, JSON.stringify({ college, ...data }, null, 1), { mode: 0o600 });
  const total = Object.values(data.counts).reduce((a, b) => a + b, 0);
  console.log(`Exported ${college.name}: ${total} rows from ${Object.keys(data.counts).length} tables → ${out}`);
  if (!del) return;
  const r = await deleteCollegeData(college.college_id);
  console.log(`Deleted ${r.rows} rows for ${college.name}. Also remove: the college's campus page row and recruiter grants in db.json if any, and the export file once handed over.`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e?.message || e);
    process.exit(1);
  });

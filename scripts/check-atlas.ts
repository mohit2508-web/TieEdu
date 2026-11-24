// Prints the atlas report. Exit 1 on errors; --strict also fails on [FILL] placeholders.
//   npx ts-node --transpile-only scripts/check-atlas.ts [--strict] [--json]
import { atlas } from '../frontend/src/lib/atlas/tieeduAtlas';
import { validateAtlas, publicAtlas } from '../frontend/src/lib/atlas/validate';

const r = validateAtlas(atlas);
const pub = publicAtlas(atlas);
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ hrefs: Array.from(new Set(atlas.features.map((f) => f.href))) }));
} else {
  console.log(`features ${atlas.features.length} (public ${pub.features.length}) · audiences ${atlas.audiences.length} (public ${pub.audiences.length}) · courses ${atlas.courses.length} (${atlas.courses.filter((c) => c.priceInr === null).length} free) · companies ${atlas.companies.length}`);
  for (const e of r.errors) console.log('ERROR  ', e);
  for (const w of r.warnings) console.log('warn   ', w);
  for (const f of r.fills) console.log('FILL   ', f.path, '→', f.text);
}
if (r.errors.length || (process.argv.includes('--strict') && r.fills.length)) process.exit(1);

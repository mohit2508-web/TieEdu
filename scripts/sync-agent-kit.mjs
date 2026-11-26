#!/usr/bin/env node
/**
 * Copies shared/agent-kit/src into the two apps that use it.
 *
 * Why copies and not a package: backend (CommonJS, rootDir ./src) and
 * frontend (Next.js) build and deploy separately from their own folders, so
 * neither can import from ../shared at build time. The copies are committed,
 * carry a header, and `--check` (run by the backend tests) fails if one was
 * edited by hand or is out of date.
 *
 *   node scripts/sync-agent-kit.mjs           write the copies
 *   node scripts/sync-agent-kit.mjs --check   exit 1 if any copy differs
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'shared', 'agent-kit', 'src');
// src/server/ holds hidden test cases, hidden answers and reference agents:
// the backend gets it, the frontend (and so every browser) never does.
const targets = [
  { dir: join(root, 'backend', 'src', 'agentkit', 'kit'), skip: [] },
  { dir: join(root, 'frontend', 'src', 'lib', 'agentkit'), skip: ['server'] },
];
const HEADER = '// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.\n';
const check = process.argv.includes('--check');

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') ? [p] : [];
  });
}

const files = walk(src).map((p) => ({ rel: relative(src, p), body: HEADER + readFileSync(p, 'utf8').replace(/\r\n/g, '\n') }));
let bad = 0;
for (const target of targets) {
  const t = target.dir;
  const mine = files.filter((f) => !target.skip.some((d) => f.rel.split(/[\\/]/)[0] === d));
  const want = new Set(mine.map((f) => f.rel));
  for (const f of mine) {
    const out = join(t, f.rel);
    const cur = existsSync(out) ? readFileSync(out, 'utf8').replace(/\r\n/g, '\n') : null;
    if (cur === f.body) continue;
    if (check) {
      console.error(`out of date: ${relative(root, out)}`);
      bad++;
    } else {
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, f.body);
    }
  }
  if (existsSync(t))
    for (const p of walk(t)) {
      const rel = relative(t, p);
      if (want.has(rel)) continue;
      if (check) {
        console.error(`stale file: ${relative(root, p)}`);
        bad++;
      } else rmSync(p);
    }
}
if (check && bad) {
  console.error(`agent-kit copies differ from shared/agent-kit/src (${bad}). Run: node scripts/sync-agent-kit.mjs`);
  process.exit(1);
}
console.log(check ? 'agent-kit copies are in sync' : `agent-kit synced to ${targets.length} places (${files.length} files)`);

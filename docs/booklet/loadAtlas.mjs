// Loads the TypeScript atlas (frontend/src/lib/atlas) from plain Node scripts:
// the booklet build and the share kit both use it, so neither drifts from /everything.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const frontendDir = path.join(repoRoot, 'frontend');

/** Transpiles tieeduAtlas.ts + validate.ts into a temp folder and requires them. */
export function loadAtlas() {
  const ts = createRequire(path.join(frontendDir, 'package.json'))('typescript');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tieedu-atlas-'));
  for (const name of ['tieeduAtlas', 'validate', 'bookContent']) {
    const src = fs.readFileSync(path.join(frontendDir, 'src', 'lib', 'atlas', `${name}.ts`), 'utf8');
    const out = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
    fs.writeFileSync(path.join(dir, `${name}.js`), out.outputText);
  }
  const req = createRequire(path.join(dir, 'x.js'));
  const mod = { ...req('./tieeduAtlas.js'), ...req('./validate.js'), ...req('./bookContent.js') };
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* temp folder; the OS cleans it */
  }
  return mod;
}

/** First Chrome or Edge found on this machine. */
export function findChrome() {
  const chrome = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].find((p) => fs.existsSync(p));
  if (!chrome) throw new Error('Chrome or Edge is needed.');
  return chrome;
}

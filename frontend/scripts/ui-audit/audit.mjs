/**
 * UI audit gate (UI_FIX_PLAN.md §7): opens every route as a signed-in student at phone and
 * desktop widths, in light (and dark with --dark), and fails when a page
 *   - scrolls sideways,
 *   - throws a JS error,
 *   - still shows a loader / skeleton after the wait,
 *   - gets a 5xx from an API on load (except services listed in ALLOW_5XX),
 *   - shows the old header tab row (one navigation per section).
 * It writes report.md + one screenshot per page to scripts/ui-audit/out/.
 *
 * Needs a running site (production build: `next build && next start`), a backend, and Playwright:
 *   npm i -D playwright && npx playwright install chromium        (once)
 *   AUDIT_BASE=http://localhost:3000 AUDIT_EMAIL=you@x.com AUDIT_PASSWORD=… node scripts/ui-audit/audit.mjs [--dark] [--routes=/a,/b]
 * Use a test account on a scratch backend (DB_FILE=…), never production data.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'out');
const BASE = process.env.AUDIT_BASE || 'http://localhost:3000';
const EMAIL = process.env.AUDIT_EMAIL;
const PASSWORD = process.env.AUDIT_PASSWORD;
const DARK = process.argv.includes('--dark');
const routesArg = process.argv.find((a) => a.startsWith('--routes='));
// Postgres-backed services may be offline on a dev machine; their 5xx is reported, not failed.
const ALLOW_5XX = (process.env.AUDIT_ALLOW_5XX || '/api/drives,/api/me/notifications,/api/me/college-board,/api/me/campus-intel,/api/placement,/api/me/resumes').split(',');

const ROUTES = routesArg ? routesArg.slice(9).split(',') : [
  '/', '/practice', '/practice/dsa', '/practice/companies', '/practice/tests', '/skill-test', '/daily', '/mock-interview', '/peer-mock',
  '/english-coach', '/mock-drive', '/mock-drive/drives', '/study-groups', '/drive-day', '/debrief', '/offer-check', '/streak', '/rewards',
  '/courses', '/tracks', '/calendar', '/my-courses', '/my-certificates', '/companies', '/compare', '/offers', '/internships', '/talent',
  '/drops', '/account', '/about', '/privacy', '/terms', '/cookies', '/contact', '/guarantee', '/recruiters', '/this-page-does-not-exist',
];
const VIEWPORTS = [{ name: 'phone', width: 390, height: 844, mobile: true }, { name: 'desktop', width: 1440, height: 900 }];

let chromium;
try { ({ chromium } = await import('playwright')); } catch {
  console.error('Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}
if (!EMAIL || !PASSWORD) { console.error('Set AUDIT_EMAIL and AUDIT_PASSWORD (a test account).'); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });

function measure() {
  const vw = window.innerWidth;
  const busy = [...document.querySelectorAll('[aria-busy="true"], .animate-pulse')].filter((e) => e.getBoundingClientRect().height > 40).length;
  return {
    hscroll: document.documentElement.scrollWidth - vw,
    tabRow: !!document.querySelector('nav[aria-label$=" pages"]') && !location.pathname.startsWith('/admin'),
    stuckLoaders: busy,
    h1: (document.querySelector('h1')?.textContent || '').trim().slice(0, 80),
  };
}

const browser = await chromium.launch();
const results = [];
for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.mobile, hasTouch: !!vp.mobile, colorScheme: DARK ? 'dark' : 'light' });
  await ctx.addInitScript((t) => { try { localStorage.setItem('tieedu_theme', t); } catch { /* ignore */ } }, DARK ? 'dark' : 'light');
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(2500);
  if (await page.locator('input[name="device"]').count()) {
    await page.locator('input[name="device"]').first().check();
    await page.click('text=Sign out of it and continue');
    await page.waitForTimeout(2500);
  }
  await page.waitForTimeout(6000);
  for (const route of ROUTES) {
    const api5xx = []; const errors = [];
    const onResp = (r) => { if (r.url().includes('/api/') && r.status() >= 500) api5xx.push(`${r.status()} ${new URL(r.url()).pathname}`); };
    const onErr = (e) => errors.push(e.message.slice(0, 160));
    page.on('response', onResp); page.on('pageerror', onErr);
    // Client-side navigation keeps the in-memory session between pages.
    await page.evaluate((r) => window.next && window.next.router.push(r), route).catch(() => {});
    await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(8000);
    const m = await page.evaluate(measure);
    const shot = `${vp.name}${DARK ? '-dark' : ''}${route.replace(/[^a-z0-9]+/gi, '_')}.png`;
    await page.screenshot({ path: path.join(OUT, shot) });
    page.off('response', onResp); page.off('pageerror', onErr);
    // 503 = a service said it is unavailable (e.g. Postgres offline on a dev machine): a note, not a failure.
    const hard5xx = [...new Set(api5xx)].filter((x) => !x.startsWith('503 ') && !ALLOW_5XX.some((p) => x.includes(p)));
    const fails = [
      m.hscroll > 0 && `scrolls sideways by ${m.hscroll}px`,
      errors.length && `JS error: ${errors[0]}`,
      m.stuckLoaders && `${m.stuckLoaders} loader(s) still showing`,
      hard5xx.length && `API 5xx: ${hard5xx.join(', ')}`,
      m.tabRow && 'old header tab row is back',
    ].filter(Boolean);
    results.push({ route, vp: vp.name, fails, shot, notes: [...new Set(api5xx)].filter((x) => !hard5xx.includes(x)) });
    process.stdout.write(fails.length ? 'F' : '.');
  }
  await ctx.close();
}
await browser.close();

const failed = results.filter((r) => r.fails.length);
const lines = [`# UI audit ${DARK ? '(dark)' : '(light)'} — ${new Date().toISOString()}`, '', `${results.length} pages, ${failed.length} with problems.`, ''];
for (const r of results) lines.push(`- ${r.fails.length ? '❌' : '✅'} \`${r.route}\` ${r.vp}${r.fails.length ? ` — ${r.fails.join('; ')}` : ''}${r.notes.length ? ` (offline service: ${r.notes.join(', ')})` : ''} · ${r.shot}`);
fs.writeFileSync(path.join(OUT, `report${DARK ? '-dark' : ''}.md`), lines.join('\n'));
console.log(`\n${results.length} pages, ${failed.length} with problems. Report: scripts/ui-audit/out/report${DARK ? '-dark' : ''}.md`);
process.exit(failed.length ? 1 : 0);

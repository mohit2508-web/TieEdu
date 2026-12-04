/**
 * TiEEdu Exam load test (TIEEDU_EXAM_PORTAL_PLAN.md §9.4, done-when for E2).
 *
 * Simulates N candidates through the real HTTP flow against a running exam
 * API: sign up → join by code → open → download paper → start → autosave
 * every few seconds (and report an event now and then) → submit. Prints
 * p50/p95/p99 per step and the error count.
 *
 * Run it against STAGING with real PostgreSQL, never production. The sitting
 * must be open (window mode) with a join code:
 *
 *   npx ts-node --transpile-only scripts/loadtest.ts --base http://127.0.0.1:5100 --code DEMO1 \
 *      --candidates 1000 --ramp 120 --minutes 10 --save-every 10
 *
 * Target for a paid drive: p95 autosave under 300 ms with zero lost saves.
 */
const arg = (name: string, def: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const BASE = arg('base', 'http://127.0.0.1:5100').replace(/\/+$/, '');
const CODE = arg('code', 'DEMO1');
const N = Number(arg('candidates', '50'));
const RAMP_S = Number(arg('ramp', '20'));
const MINUTES = Number(arg('minutes', '2'));
const SAVE_EVERY_S = Number(arg('save-every', '10'));
const RUN_ID = Date.now().toString(36);

const timings = new Map<string, number[]>();
const errors = new Map<string, number>();
let lostSaves = 0;

async function call(step: string, jar: Map<string, string>, method: string, path: string, body?: unknown) {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-exam-client': 'web' };
  if (jar.size) headers.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  const t0 = performance.now();
  try {
    const res = await fetch(`${BASE}/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) {
      const [k, ...v] = c.split(';')[0].split('=');
      jar.set(k, v.join('='));
    }
    const json = (await res.json().catch(() => ({}))) as any;
    const ms = performance.now() - t0;
    if (!timings.has(step)) timings.set(step, []);
    timings.get(step)!.push(ms);
    if (!res.ok) {
      errors.set(`${step} ${res.status}`, (errors.get(`${step} ${res.status}`) || 0) + 1);
      return null;
    }
    return json;
  } catch (e) {
    errors.set(`${step} network`, (errors.get(`${step} network`) || 0) + 1);
    return null;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function candidate(i: number) {
  await sleep((RAMP_S * 1000 * i) / Math.max(1, N));
  const jar = new Map<string, string>();
  if (!(await call('signup', jar, 'POST', '/candidate/auth/signup', { name: `Load Test ${i}`, email: `load-${RUN_ID}-${i}@loadtest.invalid`, password: 'load-test-pass-1' }))) return;
  const join = await call('join', jar, 'POST', '/candidate/sittings/join', { code: CODE });
  if (!join) return;
  const open = await call('open', jar, 'POST', `/candidate/sittings/${join.sittingId}/open`);
  if (!open) return;
  const aid = open.attemptId;
  if (!(await call('paper', jar, 'GET', `/candidate/attempts/${aid}/paper`))) return;
  const start = await call('start', jar, 'POST', `/candidate/attempts/${aid}/start`, { client: { fullscreen: true, extendedScreen: false } });
  if (!start) return;
  await call('state', jar, 'GET', `/candidate/attempts/${aid}/state`);
  const items: string[] = (await itemIds(jar, aid, start.key)) || [];
  let seq = 0;
  const until = Date.now() + MINUTES * 60_000;
  while (Date.now() < until) {
    await sleep(SAVE_EVERY_S * 1000 * (0.7 + Math.random() * 0.6));
    if (!items.length) break;
    const batch = Array.from({ length: 1 + Math.floor(Math.random() * 3) }, () => ({ itemId: items[Math.floor(Math.random() * items.length)], response: ['B'], seq: ++seq }));
    const r = await call('save', jar, 'POST', `/candidate/attempts/${aid}/answers`, { answers: batch });
    if (!r) lostSaves += batch.length;
    if (Math.random() < 0.05) await call('event', jar, 'POST', `/candidate/attempts/${aid}/events`, { events: [{ type: 'copy' }] });
  }
  await call('submit', jar, 'POST', `/candidate/attempts/${aid}/submit`);
}

/** Decrypts the paper like a browser would, to learn this candidate's question ids. */
async function itemIds(jar: Map<string, string>, aid: string, keyB64: string): Promise<string[] | null> {
  const paper = await call('paper(again)', jar, 'GET', `/candidate/attempts/${aid}/paper`);
  if (!paper) return null;
  const { iv, data } = JSON.parse(paper.blob);
  const key = await crypto.subtle.importKey('raw', Buffer.from(keyB64, 'base64'), 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(iv, 'base64') }, key, Buffer.from(data, 'base64'));
  const delivered = JSON.parse(Buffer.from(plain).toString('utf8'));
  return delivered.sections.flatMap((s: { items: { item_id: string; kind: string }[] }) => s.items.filter((x) => x.kind === 'mcq_single' || x.kind === 'mcq_multi').map((x) => x.item_id));
}

const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] : 0;
};

(async () => {
  console.log(`Load test: ${N} candidates, ramp ${RAMP_S}s, ${MINUTES} min, save every ~${SAVE_EVERY_S}s, against ${BASE} (code ${CODE})`);
  const t0 = Date.now();
  await Promise.all(Array.from({ length: N }, (_, i) => candidate(i)));
  const secs = (Date.now() - t0) / 1000;
  console.log(`\nDone in ${secs.toFixed(0)} s\n`);
  console.log('step            count     p50      p95      p99      max  (ms)');
  for (const [step, xs] of timings) {
    console.log(`${step.padEnd(14)} ${String(xs.length).padStart(6)} ${pct(xs, 50).toFixed(0).padStart(7)} ${pct(xs, 95).toFixed(0).padStart(8)} ${pct(xs, 99).toFixed(0).padStart(8)} ${Math.max(...xs).toFixed(0).padStart(8)}`);
  }
  console.log(`\nErrors: ${errors.size ? [...errors].map(([k, v]) => `${k} × ${v}`).join(', ') : 'none'}`);
  console.log(`Lost saves: ${lostSaves}`);
  const saves = timings.get('save') || [];
  const ok = pct(saves, 95) < 300 && lostSaves === 0 && errors.size === 0;
  console.log(ok ? '\nPASS: p95 save under 300 ms, no errors, no lost saves.' : '\nNOT PASSED: see the numbers above.');
  process.exit(ok ? 0 : 1);
})();

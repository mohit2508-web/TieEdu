/**
 * Investor Dashboard (INVESTOR_DASHBOARD_PLAN.md) over HTTP on a scratch store:
 * read-only by construction, who may look, verified-email rule, test payments
 * excluded, attribution (deals, ref-code orders, link visits), amount masking,
 * deal scope, no student personal data in any response, anonymous beacon rules.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, note = '') {
  if (cond) { pass++; console.log(`  ok   ${name}`); } else { fail++; console.log(`  FAIL ${name} ${note}`); }
}

async function main() {
  const file = path.join(os.tmpdir(), `investor-${process.pid}.json`);
  process.env.DB_FILE = file;
  delete process.env.DATABASE_URL;
  delete process.env.INVESTOR_INCLUDE_TEST;
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'investor-test-secret-0123456789abcdef0123';
  const now = new Date();
  const iso = (daysAgo: number) => new Date(now.getTime() - daysAgo * 86_400_000).toISOString();
  const db: any = {
    companies: [],
    users: [
      { id: 'a1', role: 'admin', email: 'owner@x.in', name: 'Owner', email_verified: true, created_at: iso(400) },
      { id: 'i1', role: 'user', email: 'ira@fund.in', name: 'Ira Investor', email_verified: true, created_at: iso(10) },
      { id: 'i2', role: 'user', email: 'vik@fund.in', name: 'Vik', email_verified: false, created_at: iso(10) },
      { id: 's1', role: 'user', email: 'asha.student@x.in', name: 'Asha Student', phone: '9876543210', created_at: iso(3) },
      { id: 's2', role: 'user', email: 'ravi.student@x.in', name: 'Ravi Student', created_at: iso(40) },
    ],
    orders: [
      // Test gateway — must never count.
      { id: 'o_mock', status: 'paid', gateway: 'mock', amount_paisa: 999900, user_id: 's1', items: [{ kind: 'course', price: 9999 }], created_at: iso(2), paid_at: iso(2) },
      { id: 'o_real', status: 'paid', gateway: 'razorpay', amount_paisa: 19900, user_id: 's1', coupon_code: 'X', items: [{ kind: 'company', price: 249 }], created_at: iso(2), paid_at: iso(2) },
      { id: 'o_unpaid', status: 'created', gateway: 'razorpay', amount_paisa: 50000, user_id: 's2', items: [], created_at: iso(1) },
    ],
    sessions: [{ id: 'x', user_id: 's1', created_at: iso(1), expires_at: iso(-10) }],
    course_progress: { s1: { c1: { enrolled_at: iso(5), updated_at: iso(1), completed_at: iso(1) } } },
  };
  fs.writeFileSync(file, JSON.stringify(db));

  const express = (await import('express')).default;
  const { investorRouter, investorAdminRouter } = await import('../src/routes/investor.routes');
  const { signAccessToken, requireAdmin } = await import('../src/middleware/auth');
  const { loadDb, saveDb } = await import('../src/data/db');
  const reach = await import('../src/investor/reach');
  const store = await import('../src/investor/store');
  const metrics = await import('../src/investor/metrics');

  const app = express();
  app.set('trust proxy', false);
  app.use(express.json());
  app.use('/api/admin/investors', requireAdmin, investorAdminRouter);
  app.use('/api/investor', investorRouter);
  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, r));
  const port = (server.address() as any).port;

  const tok = (id: string, role = 'user') => signAccessToken({ id, role });
  async function call(method: string, p: string, token?: string, body?: any) {
    const res = await fetch(`http://127.0.0.1:${port}${p}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { /* empty */ }
    return { status: res.status, json, text };
  }
  const admin = tok('a1', 'admin');

  console.log('read-only');
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const r = await call(m, '/api/investor/snapshot', tok('i1'), {});
    check(`${m} on investor API is 405`, r.status === 405, String(r.status));
  }
  check('405 even without a session', (await call('POST', '/api/investor/me')).status === 405);

  console.log('owner sets up investors and deals');
  check('non-admin cannot reach the owner API', (await call('GET', '/api/admin/investors', tok('i1'))).status === 403);
  const ira = await call('POST', '/api/admin/investors', admin, { name: 'Ira', firm: 'Seed Fund', email: 'IRA@fund.in' });
  check('investor created', ira.status === 201 && /^INV-[A-Z0-9]{5}$/.test(ira.json?.ref_code), ira.text);
  const vik = await call('POST', '/api/admin/investors', admin, { name: 'Vik', email: 'vik@fund.in' });
  check('duplicate email refused', (await call('POST', '/api/admin/investors', admin, { name: 'X', email: 'ira@fund.in' })).status === 400);
  const iraId = ira.json.id;
  const vikId = vik.json.id;
  const d1 = await call('POST', '/api/admin/investors/deals', admin, { name: 'Sunrise Public School', kind: 'school', city: 'Agra', students: 900, value_inr: 300000, received_inr: 100000, stage: 'live', investor_id: iraId, signed_on: iso(5).slice(0, 10), note: 'internal: principal prefers WhatsApp' });
  check('deal created', d1.status === 201, d1.text);
  await call('POST', '/api/admin/investors/deals', admin, { name: 'Lakeview College', kind: 'college', city: 'Pune', value_inr: 500000, stage: 'proposal', investor_id: vikId });
  await call('POST', '/api/admin/investors/deals', admin, { name: 'Old Fort School', kind: 'school', stage: 'lost', lost_reason: 'Budget' });
  check('unknown investor on a deal refused', (await call('POST', '/api/admin/investors/deals', admin, { name: 'Z', investor_id: 'nope' })).status === 400);
  await call('POST', '/api/admin/investors/updates', admin, { title: 'First school live', body: 'Sunrise went live.' });

  // A learner order through Ira's link.
  const d = loadDb();
  d.orders.push({ id: 'o_ref', status: 'paid', gateway: 'razorpay', amount_paisa: 49900, user_id: 's2', inv_ref: ira.json.ref_code, inv_id: iraId, items: [{ kind: 'course', price: 499 }], created_at: iso(1), paid_at: iso(1) });
  saveDb(d);
  metrics._clearSnapshotCache();

  console.log('who may look');
  check('no session is 401', (await call('GET', '/api/investor/me')).status === 401);
  check('a student is 403', (await call('GET', '/api/investor/me', tok('s1'))).status === 403);
  const unverified = await call('GET', '/api/investor/me', tok('i2'));
  check('investor with an unverified email is 403', unverified.status === 403 && unverified.json?.code === 'verify_email', unverified.text);
  const me = await call('GET', '/api/investor/me', tok('i1'));
  check('verified investor gets in', me.status === 200 && me.json?.investor?.id === iraId, me.text);
  check('investor gets no switcher list', me.json?.investors === undefined);
  const adminMe = await call('GET', '/api/investor/me', admin);
  check('owner gets the switcher list', Array.isArray(adminMe.json?.investors) && adminMe.json.investors.length === 2);
  await call('PATCH', `/api/admin/investors/${vikId}`, admin, { active: false });
  check('deactivated investor list shrinks', (await call('GET', '/api/investor/me', admin)).json.investors.length === 1);

  console.log('numbers');
  const snap = await call('GET', '/api/investor/snapshot?range=30d', tok('i1'));
  check('snapshot ok', snap.status === 200, snap.text.slice(0, 300));
  const s = snap.json;
  const rev = s.kpis.find((k: any) => k.key === 'revenue');
  // 199 (real) + 499 (ref) + 100000 recorded on the live deal = 100698. Mock 9999 excluded.
  check('revenue excludes test payments', rev.value_inr === 100698, String(rev.value_inr));
  check('paid order count excludes mock and unpaid', s.kpis.find((k: any) => k.key === 'orders').value === 2);
  check('impact: revenue via investor', s.impact.revenue_inr === 100499, String(s.impact.revenue_inr));
  check('impact: deals won', s.impact.deals_won === 1 && s.impact.students === 900);
  check('institutions won', s.kpis.find((k: any) => k.key === 'institutions').value === 1);
  const counts = s.deals.funnel.map((f: any) => f.count);
  check('funnel never widens', counts.every((c: number, i: number) => i === 0 || c <= counts[i - 1]), JSON.stringify(counts));
  check('win rate = won / (won + lost)', s.deals.win_rate_pct === 50, String(s.deals.win_rate_pct));
  const other = s.deals.rows.find((r: any) => r.name === 'Lakeview College');
  check("another investor's deal is not named", other?.via === 'another');
  check('own deal marked you', s.deals.rows.find((r: any) => r.name === 'Sunrise Public School')?.via === 'you');
  check('internal deal notes never reach an investor', !snap.text.includes('principal prefers'));
  for (const pii of ['asha.student@x.in', 'Asha Student', 'ravi.student', '9876543210', 's1"', 'owner@x.in']) {
    check(`no personal data: ${pii}`, !snap.text.includes(pii));
  }
  check('product: learners counted', s.product.learners_total === 4 && s.product.completions === 1);

  console.log('settings');
  await call('PATCH', `/api/admin/investors/${iraId}`, admin, { show_amounts: false, deal_scope: 'own' });
  const masked = await call('GET', '/api/investor/snapshot?range=30d', tok('i1'));
  const leaked = /"[a-z_]*_inr":\s*[0-9]/.test(masked.text);
  check('ranges-only: no rupee value leaves the server', !leaked);
  check('ranges-only: chart becomes an index', masked.json.revenue.unit === 'index' && Math.max(...masked.json.revenue.series.map((r: any) => r.b2c + r.b2b)) <= 100.1);
  check('own scope: only own deals listed', masked.json.deals.rows.every((r: any) => r.via === 'you') && masked.json.deals.hidden_by_scope === 2);
  await call('PATCH', `/api/admin/investors/${iraId}`, admin, { can_print: false });
  check('report off when not allowed', (await call('GET', '/api/investor/report?month=2026-11', tok('i1'))).status === 403);
  check('owner can open any report', (await call('GET', `/api/investor/report?month=${iso(0).slice(0, 7)}&as=${iraId}`, admin)).status === 200);
  check('bad month refused', (await call('GET', '/api/investor/report?month=26-1', admin)).status === 400);

  console.log('beacon');
  reach._resetReachForTests();
  const b = async (body: any) => (await call('POST', '/api/investor/beacon', undefined, body)).status;
  check('beacon answers 204', (await b({ path: '/courses', entry: true, referrer: 'https://www.google.com/' })) === 204);
  await b({ path: '/courses/x', entry: false });
  await b({ path: '/', entry: true, ref: ira.json.ref_code });
  await b({ path: '/', entry: true, ref: 'INV-FAKE1' });
  await b({ path: '/admin', entry: true });
  await b({ path: '/investor', entry: true });
  check('beacon answers 204 for garbage too', (await b({ path: 42, entry: 'yes', ref: { x: 1 } })) === 204);
  const r = reach.readReach();
  const today = Object.values(r.days)[0] as any;
  check('views exclude staff paths', today.views === 4, JSON.stringify(today));
  check('visits counted on entry only', today.visits === 3);
  check('search classified', today.sources.Search === 1);
  check('real ref code counted, fake not', today.refs[ira.json.ref_code] === 1 && Object.keys(today.refs).length === 1);
  check('one visitor from one browser', today.uniques === 1);
  reach.flushReach();
  check('flush persists counts', !!loadDb().investor_reach?.days && (Object.values(loadDb().investor_reach.days)[0] as any).views === 4);
  check('views logged for investor requests', loadDb().investor_views.some((v: any) => v.investor_id === iraId));
  check('unknown ref code resolves to nothing', store.resolveRefCode('INV-ZZZZZ') === null && store.resolveRefCode('<script>') === null);

  console.log('windows');
  const w = metrics.windowFor('90d');
  check('90d uses weekly buckets', w.bucket === 'week');
  const mw = metrics.monthWindow('2026-02');
  check('month window is 28 days', !!mw && Math.round((mw.end - mw.start) / 86_400_000) === 28);

  server.close();
  try { fs.unlinkSync(file); } catch { /* ignore */ }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

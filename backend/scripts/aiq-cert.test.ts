// ============================================================================
// AIQ India 2026 certificates: which kind a result earns, signing with the
// site key, the public verify answer (genuine / replaced / tampered / unknown)
// and PDFs that open. Real SQL on PGlite.
//   npm run test:aiq-cert
// ============================================================================
import crypto from 'crypto';

// The signing key is read when lib/certificate loads, so it is set first and
// every module that pulls it in is required below, not imported.
const { privateKey } = crypto.generateKeyPairSync('ed25519');
process.env.CERT_SIGNING_PRIVATE_KEY = privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');
process.env.CERT_SIGNING_PRIVATE_KEY_FILE = '';
process.env.NEXT_PUBLIC_SITE_URL = 'https://tieedu.test';

/* eslint-disable @typescript-eslint/no-var-requires */
const { PGlite } = require('@electric-sql/pglite');
const { PDFDocument } = require('pdf-lib');
const { setAiqDb } = require('../src/aiq/db');
const store = require('../src/aiq/store');
const svc = require('../src/aiq/service');
const cert = require('../src/aiq/certificate');
const { DEFAULT_SETTINGS } = require('../src/aiq/engine');

let pass = 0;
let fail = 0;
function check(name: string, actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) pass++;
  else { fail++; console.log(`FAIL ${name}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`); }
}
const ok = (name: string, cond: boolean) => check(name, cond, true);
async function rejects(name: string, p: Promise<unknown>, status: number, code?: string) {
  try { await p; fail++; console.log(`FAIL ${name}: expected ${status}, it succeeded`); } catch (e: any) {
    check(`${name} status`, e?.status, status);
    if (code) check(`${name} code`, e?.code, code);
  }
}
const S = (o: any = {}) => ({ ...DEFAULT_SETTINGS, ...o });
const T = (s: string) => new Date(s).getTime();

// --- pure ---------------------------------------------------------------------
check('kind: champion beats badge', cert.kindFor({ award: 'champion', badge: 'certified' }), 'champion');
check('kind: finalist', cert.kindFor({ award: 'finalist', badge: 'elite' }), 'excellence');
check('kind: elite', cert.kindFor({ award: null, badge: 'elite' }), 'merit_1');
check('kind: star', cert.kindFor({ award: null, badge: 'star' }), 'merit_10');
check('kind: everyone else', cert.kindFor({ award: null, badge: 'certified' }), 'participation');
ok('serial shape', /^AIQ26-[A-Z2-9]{8}$/.test(cert.newSerial()));
check('serial prefix check', [cert.isAiqSerial('aiq26-abc'), cert.isAiqSerial('TIE-123')], [true, false]);
check('ascii names', cert.ascii('Zoë  Ñúñez – “AI”'), 'Zoe Nunez - "AI"');
check('merit body', cert.bodyText({ kind: 'merit_1', institution: 'GLA University', track: 'college', score: 192, rank_national: 3 }),
  "of GLA University, ranked in the top 1% of India in the College track of AIQ India 2026, India's National AI Quiz for Students, held on 20 December 2026, with an AIQ of 192 out of 200 (AI Visionary) and a national rank of 3.");
ok('participation body', cert.bodyText({ kind: 'participation', institution: 'DPS', track: 'junior', score: 96, rank_national: 900 }).includes('Junior (Class 8-10) track'));
ok('participation band', cert.bodyText({ kind: 'participation', institution: 'DPS', track: 'junior', score: 96, rank_national: 900 }).endsWith('AIQ of 96 out of 200 (AI Builder).'));

async function flow() {
  const pg = new PGlite();
  setAiqDb((text: string, params: any[]) => pg.query(text, params));
  const db: any = { users: [{ id: 'u1', name: 'Zoë Kapoor', email: 'zoe@x.in' }, { id: 'u2', name: 'Dev Staff', email: 'dev@tieedu.in' }] };
  const base = { track: 'college', grade: '2nd year', institution_name: 'GLA University', state: 'Uttar Pradesh', city: 'Mathura' };
  const now0 = T('2026-12-01T10:00:00+05:30');
  await svc.register(db, S({ registration: 'on' }), 'u1', { ...base, phone: '9000000001' }, now0);
  await svc.register(db, S({ registration: 'on' }), 'u2', { ...base, phone: '9000000002' }, now0);
  await store.insertQuestions(Array.from({ length: 30 }, (_, i) => ({ track: 'all', kind: 'test', topic: ['basics', 'news', 'ethics'][i % 3], text: `Q${i}?`, options: ['a', 'b', 'c', 'd'], answer: 0, explanation: '', image_url: '', day: null })), new Date(now0).toISOString());

  const t0 = T('2026-12-20T11:10:00+05:30');
  await svc.startAttempt(S(), 'u1', t0);
  const a = await store.getAttempt('u1');
  for (let i = 0; i < 25; i++) await svc.answer('u1', { index: i, choice: a.option_orders[i].indexOf(0) }, t0 + 1000 * (i + 1));
  await svc.submit('u1', t0 + 300_000);
  await svc.startAttempt(S({ dry_run_emails: ['dev@tieedu.in'] }), 'u2', T('2026-12-19T10:00:00+05:30'));
  await svc.submit('u2', T('2026-12-19T10:05:00+05:30'));

  await rejects('before results', svc.issueCertificate(S(), 'u1', t0 + 400_000), 403, 'not_published');
  await rejects('not ranked yet', svc.issueCertificate(S({ results_published: true }), 'u1', t0 + 400_000), 409, 'not_ranked');
  await svc.computeResults(T('2026-12-20T14:05:00+05:30'));
  const pub = S({ results_published: true });
  const when = T('2026-12-20T15:35:00+05:30');
  await rejects('dry run gets none', svc.issueCertificate(pub, 'u2', when), 403, 'dry_run');
  await rejects('not registered', svc.issueCertificate(pub, 'nobody', when), 403, 'not_registered');

  const c1 = await svc.issueCertificate(pub, 'u1', when);
  check('first certificate', [c1.kind, c1.title, c1.score, c1.rank_national, c1.recipient_name], ['merit_1', 'Certificate of Merit', 200, 1, 'Zoë Kapoor']);
  const again = await svc.issueCertificate(pub, 'u1', when + 60_000);
  check('same certificate on repeat', again.serial, c1.serial);
  const v1 = await svc.verifyAiqSerial(c1.serial.toLowerCase());
  check('verify genuine', [v1.status, v1.body.status, v1.body.valid, v1.body.check.signature_valid], [200, 'genuine', true, true]);
  check('verify details', v1.body.details.map((d: any) => d.label), ['Award', 'Track', 'AIQ score', 'National rank', 'Test taken']);
  check('verify date in IST', v1.body.details[4].value, '20 December 2026');

  const pdf1 = await cert.buildAiqCertificatePdf(c1);
  const doc = await PDFDocument.load(pdf1);
  check('pdf one A4 landscape page', [doc.getPageCount(), Math.round(doc.getPage(0).getWidth()), Math.round(doc.getPage(0).getHeight())], [1, 842, 595]);
  ok('pdf has a real size', pdf1.length > 20_000);
  check('pdf title metadata', doc.getTitle(), 'Certificate of Merit - AIQ India 2026 - Zoe Kapoor');

  // A finale award replaces the merit certificate; the old serial says so.
  await store.setAward('u1', 'champion');
  const c2 = await svc.issueCertificate(pub, 'u1', when + 3_600_000);
  check('champion certificate', [c2.kind, c2.title, c2.serial !== c1.serial], ['champion', 'AIQ Champion 2026', true]);
  const old = await svc.verifyAiqSerial(c1.serial);
  check('old serial revoked', [old.body.status, old.body.check.status, old.body.explanation.includes(c2.serial)], ['revoked', 'revoked', true]);
  check('new serial genuine', (await svc.verifyAiqSerial(c2.serial)).body.status, 'genuine');
  check('only one active', (await store.activeCertificateFor('u1')).serial, c2.serial);

  // Tampering with a signed field breaks the signature.
  await pg.query(`UPDATE aiq_certificate SET score = 199 WHERE serial = $1`, [c2.serial]);
  const t = await svc.verifyAiqSerial(c2.serial);
  check('tampered', [t.body.status, t.body.check.signature_valid, t.body.valid], ['invalid', false, false]);
  check('unknown serial', (await svc.verifyAiqSerial('AIQ26-ZZZZZZZZ')).status, 404);
  check('foreign serial not looked up', (await svc.verifyAiqSerial('TIE-0001')).status, 404);

  // Every kind renders, with a long name.
  for (const kind of Object.keys(cert.CERT_TITLE)) {
    const buf = await cert.buildAiqCertificatePdf({ ...c1, kind, title: cert.CERT_TITLE[kind], recipient_name: 'Venkata Subramanian Lakshminarayanan Iyer' }, { sample: true });
    ok(`sample ${kind} opens`, (await PDFDocument.load(buf)).getPageCount() === 1);
  }
  check('counts', await store.certificateCounts(), { champion: 1 });
  await pg.close();
  setAiqDb(null);
}

flow()
  .catch((e) => { fail++; console.log('FAIL flow threw', e); })
  .finally(() => {
    console.log(`aiq-cert: ${pass} passed, ${fail} failed`);
    if (fail) process.exit(1);
  });

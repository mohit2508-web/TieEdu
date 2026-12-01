/**
 * Maker part 3: the Maker certificate. Earned by building (all Help Desk
 * missions with 3 stars), testing (a passed Test Bench) and the Maker Check;
 * signed like course certificates; verifiable in public with a child's name
 * shortened; one per learner; the PDF opens.
 */

import crypto from 'crypto';

// The signing key is read when lib/certificate loads: set it before requiring.
const { privateKey } = crypto.generateKeyPairSync('ed25519');
process.env.CERT_SIGNING_PRIVATE_KEY = privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');
process.env.CERT_SIGNING_PRIVATE_KEY_FILE = '';
process.env.NEXT_PUBLIC_SITE_URL = 'https://tieedu.test';

/* eslint-disable @typescript-eslint/no-var-requires */
const assert = require('node:assert/strict');
const test = require('node:test');
const { PDFDocument } = require('pdf-lib');
const kit = require('../src/agentkit/kit');
const lab = require('../src/agentkit/labStore');
const cert = require('../src/agentkit/labCertStore');

const { MAKER_CERT, MAKER_CHECK, XP_RULES, BENCH_EXAMPLES, cleanCertName, publicName, scoreMakerCheck, getMission, getSandbox, specToWorkspace } = kit;

test('the Maker Check and names', () => {
  assert.equal(MAKER_CHECK.length, 10);
  assert.ok(MAKER_CHECK.every((q: any) => q.q.en && q.q.hi && q.options.every((o: any) => o.en && o.hi)));
  const right = MAKER_CHECK.map((q: any) => q.answer);
  assert.equal(scoreMakerCheck(right).passed, true);
  const eight = right.map((a: number, i: number) => (i < 2 ? (a + 1) % 3 : a));
  assert.deepEqual([scoreMakerCheck(eight).score, scoreMakerCheck(eight).passed], [8, true]);
  const seven = right.map((a: number, i: number) => (i < 3 ? (a + 1) % 3 : a));
  assert.equal(scoreMakerCheck(seven).passed, false);
  assert.equal(scoreMakerCheck('junk').score, 0);
  assert.equal(cleanCertName('  Riya   Sharma ').name, 'Riya Sharma');
  assert.match(cleanCertName('रिया शर्मा').error, /English letters/, 'the PDF prints English letters only');
  assert.ok(cleanCertName('Riya 9876543210').error);
  assert.ok(cleanCertName('ab').error);
  assert.equal(publicName('Riya Kumari Sharma', true), 'Riya S.');
  assert.equal(publicName('Riya Sharma', false), 'Riya Sharma');
});

test('earn, issue once, verify in public, PDF', async () => {
  const sent: string[] = [];
  const ld = { store: new lab.MemoryLabStore(), agentCount: async () => 0, mail: async (_t: string, l: string) => (sent.push(l), true) };
  const d = { lab: ld, certs: new cert.MemoryLabCertStore() };
  await lab.setProfile(ld, 'kid', { band: 'maker', display_name: 'Blue Falcon' });

  let s = await cert.makerCertStatus(d, 'kid');
  assert.deepEqual([s.missions.done, s.bench, s.check, s.ready], [0, false, false, false]);
  await assert.rejects(cert.issueMakerCert(d, 'kid', { name: 'Riya Sharma' }), /grown-up/, 'a child needs a guardian yes');
  await lab.requestConsent(ld, 'kid', { guardian_email: 'parent@example.com' }, 'https://tieedu.in');
  await lab.approveConsent(ld, sent[0].split('token=')[1]);
  await assert.rejects(cert.issueMakerCert(d, 'kid', { name: 'Riya Sharma' }), /Finish every step/);

  // build: every Help Desk mission with 3 stars (scored on the server)
  for (const id of MAKER_CERT.missions) await lab.recordLabRun(ld, 'kid', { mission_id: id, spec: getMission(id).reference });
  // test: a passed Test Bench
  const sb = getSandbox('helpdesk');
  const five = getMission('helpdesk-5-private-stays-private');
  await lab.recordBench(ld, 'kid', { mission_id: five.id, workspace: specToWorkspace(five.reference, sb), cases: [...BENCH_EXAMPLES.helpdesk, { question: 'What time do the school buses leave?', expect: 'contains', text: '2:05' }] });
  s = await cert.makerCertStatus(d, 'kid');
  assert.deepEqual([s.missions.done, s.bench, s.check], [8, true, false]);

  // the check
  const wrong = await cert.takeMakerCheck(d, 'kid', { answers: MAKER_CHECK.map(() => 9) });
  assert.equal(wrong.passed, false);
  const okc = await cert.takeMakerCheck(d, 'kid', { answers: MAKER_CHECK.map((q: any) => q.answer) });
  assert.equal(okc.passed, true);
  assert.equal(okc.xp_gained, XP_RULES.makerCheck);
  assert.equal((await cert.takeMakerCheck(d, 'kid', { answers: MAKER_CHECK.map((q: any) => q.answer) })).xp_gained, 0, 'XP once');
  assert.equal((await cert.makerCertStatus(d, 'kid')).ready, true);

  await assert.rejects(cert.issueMakerCert(d, 'kid', { name: 'R2D2' }), /English letters/);
  const before = await ld.store.xpTotal('kid');
  const issued = await cert.issueMakerCert(d, 'kid', { name: 'Riya Kumari Sharma' });
  assert.match(issued.certificate.serial, /^TLAB-[A-Z2-9]{8}$/);
  assert.equal(issued.xp_gained, XP_RULES.makerCert);
  assert.equal((await ld.store.xpTotal('kid')) - before, XP_RULES.makerCert);
  const again = await cert.issueMakerCert(d, 'kid', { name: 'Someone Else' });
  assert.equal(again.certificate.serial, issued.certificate.serial, 'one certificate per learner');
  assert.equal(again.certificate.name, 'Riya Kumari Sharma');
  assert.match(issued.certificate.verify_url, /^https:\/\/tieedu\.test\/verify\/TLAB-/);

  // public verify
  const v = await cert.verifyLabSerial(d.certs, issued.certificate.serial.toLowerCase());
  assert.equal(v.status, 200);
  assert.equal(v.body.status, 'genuine');
  assert.equal(v.body.certificate.recipient_name, 'Riya S.', "a child's full name is not public");
  assert.equal((await cert.verifyLabSerial(d.certs, 'TLAB-NOPE2345')).status, 404);
  // tampering breaks the signature
  const row = d.certs.rows.get(issued.certificate.serial);
  row.missions = 3;
  assert.equal((await cert.verifyLabSerial(d.certs, issued.certificate.serial)).body.status, 'invalid');
  row.missions = 8;

  // the PDF opens and has one page
  const { pdf, filename } = await cert.myMakerCertPdf(d, 'kid');
  assert.match(filename, /TLAB-/);
  const doc = await PDFDocument.load(pdf);
  assert.equal(doc.getPageCount(), 1);
  assert.match(doc.getTitle(), /Maker Certificate/);
});

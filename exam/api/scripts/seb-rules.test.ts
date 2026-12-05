/** TiEEdu Exam E5a: Safe Exam Browser config, Config Key and request checks (pure). */
import assert from 'node:assert/strict';
import test from 'node:test';
import crypto from 'node:crypto';
import { buildSettings, cleanKey, configKey, keyHashFor, plistXml, sebJson, sebLaunchUrl, verifySeb } from '../src/seb/config';

const sha = (s: string) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

test('SEB-JSON: keys sorted case-insensitively at every level, no whitespace, no escaping', () => {
  // Order taken from the SEB docs example: startURL, taskBarHeight, URLFilterEnable.
  assert.equal(sebJson({ URLFilterEnable: true, taskBarHeight: 40, startURL: 'https://a.b/c' }), '{"startURL":"https://a.b/c","taskBarHeight":40,"URLFilterEnable":true}');
  assert.equal(sebJson({ b: [{ z: 1, a: 'x\.y' }], a: false }), '{"a":false,"b":[{"a":"x\.y","z":1}]}', 'backslashes are not escaped, dicts in arrays are sorted');
  assert.equal(sebJson({ originatorVersion: 'x', a: 1, e: {} }), '{"a":1}', 'originatorVersion and empty dicts are left out');
  assert.equal(sebJson({ r: 0.10000000000000001 }), '{"r":0.1}');
});

test('the Config Key is the SHA-256 of the SEB-JSON, and changes with any setting', () => {
  const s = buildSettings('https://exam.tieedu.in', 'sit-1');
  assert.equal(configKey(s), sha(sebJson(s)));
  assert.match(configKey(s), /^[0-9a-f]{64}$/);
  assert.notEqual(configKey(s), configKey(buildSettings('https://exam.tieedu.in', 'sit-2')), 'each sitting has its own key');
  assert.equal(configKey({ ...s, originatorVersion: 'other' }), configKey(s), 'the version note does not change the key');
});

test('our settings: start on our site, keys sent in headers, only our site allowed, a quit page', () => {
  const s = buildSettings('https://exam.tieedu.in', 'sit-1');
  assert.equal(s.startURL, 'https://exam.tieedu.in/login?next=%2Fexams%2Fsit-1');
  assert.equal(s.sendBrowserExamKey, true);
  assert.equal(s.quitURL, 'https://exam.tieedu.in/exams/seb-quit');
  assert.deepEqual(s.URLFilterRules, [{ action: 1, active: true, expression: 'exam.tieedu.in/*', regex: false }]);
  const xml = plistXml(s);
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<key>sendBrowserExamKey<\/key>\n\t<true\/>/);
  assert.match(xml, /<string>https:\/\/exam.tieedu.in\/login\?next=%2Fexams%2Fsit-1<\/string>/);
  assert.equal(sebLaunchUrl('https://exam.tieedu.in/v1/seb/x/config.seb'), 'sebs://exam.tieedu.in/v1/seb/x/config.seb');
});

test('request check: header hash of URL + key; JS API hash of our page URL + key; nothing else passes', () => {
  const ck = configKey(buildSettings('https://exam.tieedu.in', 'sit-1'));
  const url = 'https://exam.tieedu.in/v1/candidate/attempts/a1/start';
  assert.equal(keyHashFor(`${url}#frag`, ck), sha(url + ck), 'a #fragment is removed');
  assert.deepEqual(verifySeb({ requestUrl: url, configKeyHash: sha(url + ck) }, [ck], 'https://exam.tieedu.in'), { ok: true, via: 'header', inSeb: true });
  assert.equal(verifySeb({ requestUrl: url, configKeyHash: sha(url + 'f'.repeat(64)) }, [ck], 'https://exam.tieedu.in').ok, false, 'another config');
  assert.equal(verifySeb({ requestUrl: url.replace('a1', 'a2'), configKeyHash: sha(url + ck) }, [ck], 'https://exam.tieedu.in').ok, false, 'a hash copied from another request');
  const page = 'https://exam.tieedu.in/exams/sit-1';
  assert.equal(verifySeb({ requestUrl: url, js: { pageUrl: page, configKey: sha(page + ck) } }, [ck], 'https://exam.tieedu.in').via, 'js');
  assert.equal(verifySeb({ requestUrl: url, js: { pageUrl: 'https://evil.test/exams/sit-1', configKey: sha('https://evil.test/exams/sit-1' + ck) } }, [ck], 'https://exam.tieedu.in').ok, false, 'pages on other sites do not count');
  assert.deepEqual(verifySeb({ requestUrl: url, userAgent: 'Mozilla/5.0 Chrome/120' }, [ck], 'https://exam.tieedu.in'), { ok: false, via: null, inSeb: false });
  assert.equal(verifySeb({ requestUrl: url, userAgent: 'Mozilla/5.0 SEB/3.7' }, [ck], 'https://exam.tieedu.in').inSeb, true);
  assert.equal(cleanKey(' ' + 'A'.repeat(64) + ' '), 'a'.repeat(64));
  assert.equal(cleanKey('xyz'), null);
});

import { loadConfig } from '../src/config';
import { s3Store } from '../src/media/storage';

/**
 * npm run media:check: can candidates' browsers store proctoring pictures (L2)?
 * Uses the same signed links the exam uses: uploads a tiny test file, reads it back, checks the
 * bucket's CORS answer for https://exam.tieedu.in, deletes the file. Exit code 1 when anything fails.
 */
(async () => {
  const c = loadConfig();
  if (!c.mediaS3) {
    console.log('❌ Not configured: EXAM_MEDIA_S3_* is not set in exam/api/.env (exam/ops/setup-r2.sh sets it).');
    process.exit(1);
  }
  const store = s3Store(c.mediaS3);
  const origin = new URL(c.webUrl).origin;
  const key = `media-check/${Date.now()}.png`;
  const body = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  let bad = 0;
  const ok = (t: string) => console.log(`✅ ${t}`);
  const no = (t: string) => { bad++; console.log(`❌ ${t}`); };
  try {
    const slot = store.presignPut(key, 'image/png', body.length, 120, new Date());
    const put = await fetch(slot.url, { method: 'PUT', headers: slot.headers, body, signal: AbortSignal.timeout(15_000) });
    if (put.ok) ok('upload with a signed link');
    else no(`upload refused: HTTP ${put.status} ${(await put.text()).slice(0, 200)} (check the key pair, bucket name and endpoint)`);

    const get = await fetch(store.presignGet(key, 120, new Date()), { signal: AbortSignal.timeout(15_000) });
    const back = Buffer.from(await get.arrayBuffer());
    if (get.ok && back.equals(body)) ok('read back with a signed link');
    else no(`read back failed: HTTP ${get.status}`);

    const pre = await fetch(slot.url, { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'PUT', 'access-control-request-headers': 'content-type' }, signal: AbortSignal.timeout(15_000) });
    const allow = pre.headers.get('access-control-allow-origin');
    if (allow === origin || allow === '*') ok(`CORS allows ${origin} (browsers can upload)`);
    else no(`CORS does not allow ${origin}: set the bucket's CORS policy (exam/ops/setup-r2.sh prints it)`);

    const anon = await fetch(`${c.mediaS3.endpoint}/${c.mediaS3.bucket}/${key}`, { signal: AbortSignal.timeout(15_000) });
    if (anon.status === 200) no('the bucket is PUBLIC: anyone could read pictures. Turn public access off.');
    else ok('bucket is private (no access without a signed link)');

    await store.remove(key);
    ok('test file deleted');
  } catch (e) {
    no(`object storage not reachable: ${(e as Error).message}`);
  }
  console.log(bad ? `\nMEDIA NOT READY: ${bad} problem(s).` : '\nMEDIA OK: camera-proctored (L2) exams can store pictures.');
  if (bad) process.exitCode = 1;
})().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});

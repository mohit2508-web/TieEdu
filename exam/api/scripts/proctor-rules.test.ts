/** TiEEdu Exam E4a: storage signing, readiness rules, L2 strikes (pure). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { localStore, s3Presign, verifyLocal } from '../src/media/storage';
import { readinessProblems, type Readiness } from '../src/services/proctoring';
import { strikeCounts, EVENT_TYPES, STRIKE_TYPES } from '../src/runner/rules';
import { PROCTOR_CONSENT_TEXT } from '../src/content/proctorConsent';

test('SigV4 presigned GET matches the AWS documentation example exactly', () => {
  // https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-query-string-auth.html (virtual-host style)
  const url = s3Presign(
    { endpoint: 'https://examplebucket.s3.amazonaws.com', region: 'us-east-1', bucket: '', accessKey: 'AKIAIOSFODNN7EXAMPLE', secretKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY' },
    'GET', 'test.txt', 86400, new Date('2013-05-24T00:00:00Z')
  );
  assert.match(url, /X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404$/);
  assert.ok(url.startsWith('https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request'));
});

test('presigned PUT signs content type and length (path style)', () => {
  const url = s3Presign({ endpoint: 'https://eu2.contabostorage.com', region: 'default', bucket: 'tieedu-exam', accessKey: 'k', secretKey: 's' }, 'PUT', 'att/1/snapshot/x.jpg', 120, new Date('2026-12-04T10:00:00Z'), { 'content-type': 'image/jpeg', 'content-length': '12345' });
  assert.ok(url.startsWith('https://eu2.contabostorage.com/tieedu-exam/att/1/snapshot/x.jpg?'));
  assert.match(url, /X-Amz-SignedHeaders=content-length%3Bcontent-type%3Bhost/);
});

test('local store: signed, expiring, exact type and size', () => {
  const secret = Buffer.alloc(32, 7);
  const st = localStore('/tmp/x', 'http://localhost:3100', secret);
  const now = new Date('2026-12-04T10:00:00Z');
  const slot = st.presignPut('att/a/snapshot/1.jpg', 'image/jpeg', 5000, 120, now);
  const q = Object.fromEntries(new URL(slot.url).searchParams);
  const ok = verifyLocal('/tmp/x', secret, 'PUT', 'att/a/snapshot/1.jpg', q, now.getTime());
  assert.equal(typeof ok, 'object');
  assert.equal((ok as { bytes: number }).bytes, 5000);
  assert.equal(verifyLocal('/tmp/x', secret, 'PUT', 'att/a/snapshot/1.jpg', { ...q, len: '9999999' }, now.getTime()), 'bad signature', 'size cannot be changed');
  assert.equal(verifyLocal('/tmp/x', secret, 'PUT', 'att/a/snapshot/1.jpg', q, now.getTime() + 200_000), 'expired');
  assert.equal(verifyLocal('/tmp/x', secret, 'PUT', '../etc/passwd.jpg', q, now.getTime()), 'bad key');
  const get = Object.fromEntries(new URL(st.presignGet('att/a/snapshot/1.jpg', 60, now)).searchParams);
  assert.equal(verifyLocal('/tmp/x', secret, 'PUT', 'att/a/snapshot/1.jpg', get, now.getTime()), 'bad signature', 'a read link cannot upload');
});

const ready = (over: Partial<Readiness> = {}): Readiness => ({ consent: true, idCard: true, selfie: true, roomScans: 4, sideCam: { required: false, paired: false, live: false, lastSeenAt: null }, ...over });

test('L2 cannot start until consent, ID, selfie, room scan, camera, whole-screen share (and side camera if asked)', () => {
  assert.deepEqual(readinessProblems(ready(), { camera: true, screenShare: 'monitor' }), []);
  assert.ok(readinessProblems(ready({ consent: false }), { camera: true, screenShare: 'monitor' }).some((p) => /notice/.test(p)));
  assert.ok(readinessProblems(ready({ roomScans: 3 }), { camera: true, screenShare: 'monitor' }).some((p) => /room/.test(p)));
  assert.ok(readinessProblems(ready(), { camera: true, screenShare: 'window' }).some((p) => /ENTIRE screen/.test(p)), 'a window or tab share is not enough');
  assert.ok(readinessProblems(ready(), { screenShare: 'monitor' }).some((p) => /camera/.test(p)));
  assert.ok(readinessProblems(ready({ sideCam: { required: true, paired: true, live: false, lastSeenAt: null } }), { camera: true, screenShare: 'monitor' }).some((p) => /phone/.test(p)));
});

test('L2 counts leave-the-window strikes like L1; AI events are flags, never strikes', () => {
  const now = new Date();
  assert.equal(strikeCounts('L2', 'focus_lost', null, now), true);
  for (const t of ['no_face', 'multiple_faces', 'phone_detected', 'voice', 'screen_share_stopped', 'camera_off', 'side_cam_lost']) {
    assert.ok((EVENT_TYPES as readonly string[]).includes(t), t);
    assert.ok(!(STRIKE_TYPES as readonly string[]).includes(t), `${t} is not a strike`);
    assert.equal(strikeCounts('L2', t, null, now), false);
  }
});

test('the consent notice says what, why, who, how long, and that sound is not recorded', () => {
  for (const w of ['What is collected', 'Why', 'Who sees it', 'How long', 'NOT recorded', 'appeal', '90 days']) assert.ok(PROCTOR_CONSENT_TEXT.includes(w), w);
});

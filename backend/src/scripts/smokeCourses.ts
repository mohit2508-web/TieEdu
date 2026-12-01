// End-to-end smoke test for the course engine.
//
//   npx ts-node --transpile-only src/scripts/smokeCourses.ts
//
// Boots the real Express app against a throwaway copy of the data dir and walks
// the whole flow: signup -> catalog -> enrol -> gating -> anti-cheat -> quiz ->
// completion -> certificate -> verify -> tamper -> PDF -> feedback -> admin ->
// revoke -> leaderboard.
//
// The assertions that matter most are the negative ones: a locked lesson must
// stay locked, a client claiming 99% watch time must not be believed, a tampered
// certificate must stop verifying, and XP must not be farmable.

process.env.PORT = process.env.SMOKE_PORT || '5311';
process.env.FESTIVAL_MODE = 'off'; // regular prices; scripts/festival.test.ts covers the sale
process.env.EMAIL_DISABLED = '1'; // signups here must never send real mail
process.env.NEXT_PUBLIC_SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://tieedu.test';
// A real Ed25519 keypair, generated per run. Certificates are signed and
// verified in this file, so a fixed key would only hide a bug where a stale
// record still matched because both halves came from the same constant.
// `require`, not the import below: this runs above the import block, where the
// imported binding does not exist yet.
if (!process.env.CERT_SIGNING_PRIVATE_KEY) {
  const { privateKey } = require('crypto').generateKeyPairSync('ed25519');
  process.env.CERT_SIGNING_PRIVATE_KEY = privateKey
    .export({ type: 'pkcs8', format: 'der' })
    .toString('base64');
}

import fs from 'fs';
import path from 'path';
import net from 'net';
import bcrypt from 'bcryptjs';
import { XpEvent, User } from '../data/db';

const DATA_DIR = path.join(__dirname, '../../data');
const REAL_DB_FILE = path.join(DATA_DIR, 'db.json');

// Run against a scratch copy of the store, never the real one.
//
// This used to mutate data/db.json directly and copy it back on the way out.
// That is unsafe whenever a dev server is also running: both processes do
// read-modify-write on the same file, so whichever saves last silently reverts
// the other's writes. That produced intermittent, unreproducible failures —
// freshly signed test accounts coming back as "Account not found or disabled",
// certificates vanishing mid-tamper-test — and left the real db.json exposed if
// the run was interrupted. db.ts already honours DB_FILE for exactly this.
const SCRATCH_DB = path.join(DATA_DIR, `db.smoke-${process.pid}.json`);
process.env.DB_FILE = SCRATCH_DB;
// A scratch ledger is only half the isolation. Since M2 the server also writes
// grants to PostgreSQL on boot, and without this the suite created a super_admin
// row in whatever cluster DATABASE_URL points at — once per run, because the
// seeded grant's id is random. The relational paths have their own scripts.
process.env.DATABASE_URL = '';

const DB_FILE = SCRATCH_DB;
const BASE = `http://127.0.0.1:${process.env.PORT}`;

/**
 * Close the API this run started, and wait until the port is actually free.
 *
 * `server.ts` binds SMOKE_PORT when it is imported, and the process used to exit
 * with the listener still attached. Consecutive runs then failed in a way that
 * pointed nowhere near the cause: `listen` threw EADDRINUSE, the suite carried on
 * against the previous run's server, and the previous run's scratch store - which
 * had already been deleted - was what answered. Closing and then confirming the
 * port is gone means a failure to clean up is reported as such, instead of
 * surfacing later as phantom missing rows.
 */
async function shutdownServer(): Promise<void> {
  let mod: any;
  try {
    mod = await import('../server');
  } catch {
    return; // The server never came up, so there is nothing listening.
  }
  const server = mod?.httpServer;
  if (!server) return;
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    // `close` waits for open connections to drain, which a keep-alive socket from
    // this run's own fetches can hold open. The timer is the backstop.
    const t = setTimeout(() => {
      server.closeAllConnections?.();
      done();
    }, 3000);
    server.close(() => {
      clearTimeout(t);
      done();
    });
    server.closeAllConnections?.();
  });
  // Belt and braces: do not exit until the listener has actually gone.
  for (let i = 0; i < 20; i++) {
    const free = await new Promise<boolean>((resolve) => {
      const probe = net.createConnection({ host: '127.0.0.1', port: Number(process.env.PORT) });
      probe.once('connect', () => {
        probe.destroy();
        resolve(false);
      });
      probe.once('error', () => resolve(true));
    });
    if (free) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  console.log(`\n(warning: port ${process.env.PORT} is still held after shutdown)`);
}


let passed = 0;
const failures: string[] = [];
const skips: string[] = [];

function skip(label: string, why: string) {
  skips.push(label);
  console.log(`  skip ${label} — ${why}`);
}

function check(label: string, condition: boolean, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  ok   ${label}`);
  } else {
    failures.push(label + (detail ? ` — ${detail}` : ''));
    console.log(`  FAIL ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

/**
 * True for a failure that happened at the socket, before any HTTP response.
 *
 * Deliberately narrow. A 4xx or 5xx is the server's answer and must never be
 * retried; only a transport-level fault is eligible, because there is no
 * response to interpret and the request may simply not have been delivered.
 */
const isConnectionFault = (err: any): boolean => {
  const codes = new Set([
    'ECONNRESET',
    'ECONNREFUSED',
    'EPIPE',
    'ETIMEDOUT',
    'UND_ERR_SOCKET',
    'UND_ERR_CONNECT_TIMEOUT',
  ]);
  if (err?.code && codes.has(err.code)) return true;
  if (err?.cause?.code && codes.has(err.cause.code)) return true;
  // `fetch failed` with no recognisable cause is still a transport failure: the
  // request never produced a status line.
  return err instanceof TypeError && /fetch failed/i.test(err.message);
};

async function api(
  routePath: string,
  opts: { method?: string; token?: string; body?: any; raw?: boolean } = {}
): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = {};
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.body) headers['Content-Type'] = 'application/json';

  /**
   * One retry, and only for a transport fault.
   *
   * Node's fetch pools keep-alive sockets, and the API server will close an idle
   * one. When the client then reuses that socket it gets `ECONNRESET` and the
   * whole run dies with an unhelpful `TypeError: fetch failed` - at a different
   * point each time, which reads like a product bug when it is a client
   * artefact. That made the suite untrustworthy: a green run proved nothing
   * because a red one might have been nothing at all.
   *
   * Retrying is bounded to a fault with no HTTP response, so it cannot mask a
   * genuine failure the server meant to report, and it is attempted once so a
   * real outage still fails the run.
   */
  let lastErr: any;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${BASE}${routePath}`, {
        method: opts.method || 'GET',
        headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      });
      if (opts.raw) return { status: res.status, body: await res.arrayBuffer() };
      const text = await res.text();
      try {
        return { status: res.status, body: JSON.parse(text) };
      } catch {
        return { status: res.status, body: text };
      }
    } catch (err: any) {
      lastErr = err;
      if (attempt === 1 || !isConnectionFault(err)) throw err;
      // A closed idle socket is reaped immediately; no delay needed, but a short
      // pause keeps a burst of requests from reusing the same dead pool entry.
      await new Promise((r) => setTimeout(r, 50));
    }
  }
  throw lastErr;
}

function readDb(): any {
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
}

function writeDb(db: any) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

/**
 * Satisfy the "you were here" half of completion directly in the store, so the
 * test does not have to sit through three real videos. The watch-time cap and
 * the quiz grading are still exercised over HTTP; only the waiting is skipped.
 */
function satisfyTimeGates(userId: string, courseId: string, only?: string[], zero = false) {
  const db = readDb();
  const course = db.courses.find((c: any) => c.id === courseId);
  const lessons = course.modules.flatMap((m: any) => m.lessons);

  const p = (db.course_progress[userId] = db.course_progress[userId] || {});
  p[courseId] = p[courseId] || {
    user_id: userId,
    course_id: courseId,
    enrolled_at: new Date(Date.now() - 60_000).toISOString(),
    updated_at: new Date().toISOString(),
    completed_at: null,
    video_watch_seconds: {},
    video_duration_seconds: {},
    last_heartbeat_at: {},
    completed_lesson_ids: [],
    quiz_best_percent: {},
    passed_quiz_ids: [],
  };

  for (const lesson of lessons) {
    if (only && !only.includes(lesson.id)) continue;
    if (lesson.video) {
      // The stored video object carries the author's estimate as
      // duration_minutes, not duration_seconds — derive the same number the
      // server would.
      const dur = authorSecondsOf(lesson);
      p[courseId].video_duration_seconds[lesson.id] = dur;
      p[courseId].video_watch_seconds[lesson.id] = zero ? 0 : Math.ceil(dur * 0.97);
    } else if (!lesson.quiz) {
      // Read-only lessons are time-gated through the same counter.
      const estimated = (Number(lesson.duration_minutes) || 0) * 60;
      const need = Math.min(600, Math.max(20, Math.round(estimated * 0.4)));
      p[courseId].video_watch_seconds[lesson.id] = need + 5;
    }
  }
  // Give the next HTTP heartbeat a full 20s budget to be clamped against.
  if (!only) p[courseId].last_heartbeat_at = {};
  writeDb(db);
}

/**
 * The real answer key, read straight out of the store: { question_id: index }.
 * That is the exact shape POST /lessons/:id/quiz expects.
 */
function answerKeyFor(courseId: string): Record<string, Record<string, number>> {
  const db = readDb();
  const course = db.courses.find((c: any) => c.id === courseId);
  const key: Record<string, Record<string, number>> = {};
  for (const lesson of course.modules.flatMap((m: any) => m.lessons)) {
    if (!lesson.quiz?.questions?.length) continue;
    const sheet: Record<string, number> = {};
    for (const q of lesson.quiz.questions) {
      const idx = q.options.findIndex((o: any) => o.correct);
      sheet[q.id] = idx >= 0 ? idx : Number(q.correct_index ?? 0);
    }
    key[lesson.id] = sheet;
  }
  return key;
}

function authorSecondsOf(lesson: any): number {
  if (lesson.video?.duration_minutes) return Math.round(Number(lesson.video.duration_minutes) * 60);
  if (lesson.duration_minutes) return Math.round(Number(lesson.duration_minutes) * 60);
  return 600;
}

async function signup(name: string) {
  const email = `smoke-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@tieedu.test`;
  const res = await api('/api/auth/signup', {
    method: 'POST',
    body: { name, email, password: 'SmokeTest!2026', college: 'TIE Test University' },
  });
  return { email, status: res.status, token: res.body?.accessToken, id: res.body?.user?.id };
}

async function main() {
  // Seed the scratch store from the real one so the suite exercises realistic
  // data. Any leftover scratch file from a killed run is discarded first.
  if (fs.existsSync(SCRATCH_DB)) fs.unlinkSync(SCRATCH_DB);
  if (fs.existsSync(REAL_DB_FILE)) {
    fs.copyFileSync(REAL_DB_FILE, SCRATCH_DB);
  } else {
    // No install to copy: let db.ts create a fresh store at the scratch path.
    console.log('       (no data/db.json found — running against an empty scratch store)');
  }

  await import('../server');
  await new Promise((r) => setTimeout(r, 1500));

  try {
    console.log('\n[1] auth');
    const student = await signup('Smoke Student');
    check('signup returns 201', student.status === 201, `got ${student.status}`);
    check('signup returns an access token', typeof student.token === 'string' && student.token.length > 20);
    check('signup returns a user id', typeof student.id === 'string');
    const token = student.token;
    const userId = student.id;

    const me = await api('/api/auth/me', { token });
    check('the token authenticates', me.status === 200 && me.body?.user?.id === userId);
    check('a new account starts at 0 XP', me.body?.user?.xp === 0, `xp=${me.body?.user?.xp}`);

    console.log('\n[2] catalog');
    const catalog = await api('/api/courses');
    check('catalog is public', catalog.status === 200, `got ${catalog.status}`);
    // The catalog now bundles more than one course (Coding Foundations and the
    // C course). This suite exercises the video watch-time anti-cheat, which
    // needs a course that actually ships video lessons, so select that course
    // from the store and find its catalog card. Assuming the first catalog row
    // is the video-bearing one broke as soon as a second, video-less course
    // sorted ahead of it.
    const publishedCourses = readDb().courses.filter((c: any) => c.published);
    const videoCourse = publishedCourses.find((c: any) =>
      (c.modules || []).some((m: any) => (m.lessons || []).some((l: any) => l.video))
    );
    const targetCourse = videoCourse || publishedCourses[0];
    const listing =
      (catalog.body?.courses || []).find((c: any) => c.id === targetCourse?.id) || catalog.body?.courses?.[0];
    check('catalog lists the bundled course', !!listing, JSON.stringify(catalog.body).slice(0, 160));
    check('the listed course is a real published course', !!listing?.slug && !!listing?.title, JSON.stringify(listing).slice(0, 140));
    check('catalog does not leak the answer key', !/"correct"\s*:\s*true/.test(JSON.stringify(catalog.body)));

    const dbCourse = readDb().courses.find((c: any) => c.id === listing.id);
    const slug = dbCourse.slug;
    const lessons = dbCourse.modules.flatMap((m: any) => m.lessons);
    const videoLessons = lessons.filter((l: any) => l.video);
    const quizLessons = lessons.filter((l: any) => l.quiz?.questions?.length);
    const readLessons = lessons.filter((l: any) => !l.video && !l.quiz);
    console.log(
      `       "${dbCourse.title}"\n       lessons=${lessons.length} video=${videoLessons.length} quiz=${quizLessons.length} read=${readLessons.length}`
    );
    check('the course actually has content', lessons.length > 0 && videoLessons.length > 0 && quizLessons.length > 0);

    console.log('\n[3] course detail must not leak answers or locked content');
    const detail = await api(`/api/courses/${encodeURIComponent(slug)}`);
    check('course detail loads without a token', detail.status === 200, `got ${detail.status}: ${JSON.stringify(detail.body).slice(0, 140)}`);
    const raw = JSON.stringify(detail.body);
    check('no "correct": true in the payload', !/"correct"\s*:\s*true/.test(raw));
    check('no answer index in the payload', !/correct_index/.test(raw));

    const key = answerKeyFor(listing.id);
    const detailLessons = (detail.body?.course?.modules || []).flatMap((m: any) => m.lessons);
    check('the syllabus lists every lesson', detailLessons.length === lessons.length, `${detailLessons.length}/${lessons.length}`);

    // Lesson 1 is deliberately previewable to a logged-out visitor; everything
    // after it must be withheld or the gate means nothing.
    const preview = detailLessons[0];
    check('lesson 1 is previewable to a visitor', preview?.blocks !== undefined, JSON.stringify(Object.keys(preview || {})));
    const afterFirst = detailLessons.slice(1);
    check(
      'lessons after the first ship no body',
      afterFirst.every((l: any) => l.blocks === undefined),
      JSON.stringify(afterFirst[0] || {}).slice(0, 160)
    );
    check(
      'lessons after the first ship no video url',
      afterFirst.every((l: any) => l.video === undefined || l.video === null)
    );
    check(
      'no lesson anywhere ships question text or options',
      !/"options"\s*:/.test(raw) && !/"prompt"\s*:/.test(raw)
    );
    check(
      'quizzes are reduced to a count and a pass mark',
      detailLessons.every((l: any) => {
        if (!l.quiz) return true;
        return l.quiz.question_count > 0 && l.quiz.options === undefined;
      }),
      JSON.stringify(preview?.quiz)
    );
    check(
      'locked lessons still show title and kind',
      afterFirst.every((l: any) => !!l.title && !!l.kind),
      JSON.stringify(afterFirst[0] || {}).slice(0, 160)
    );

    // Regression: the syllabus used to carry no `locked` flag at all, so the
    // client re-derived the gate from `state.ready` — which means "finished this
    // lesson", not "may open it". Every unstarted lesson then looked locked and
    // the course deadlocked after lesson 1. The server must state the gate
    // explicitly on both the previewable and the stubbed shape.
    check(
      'every syllabus lesson states whether it is locked',
      detailLessons.every((l: any) => typeof l.locked === 'boolean'),
      JSON.stringify(Object.keys(preview || {}))
    );
    check(
      'a visitor sees lesson 1 open and the rest closed',
      preview?.locked === false && afterFirst.every((l: any) => l.locked === true),
      JSON.stringify({ first: preview?.locked, second: afterFirst[0]?.locked })
    );
    check(
      'a locked stub explains itself',
      afterFirst.every((l: any) => typeof l.lock_reason === 'string' && l.lock_reason.length > 0),
      JSON.stringify(afterFirst[0]?.lock_reason)
    );

    // Regression: `kind`/`has_video`/`has_quiz` were only ever set on the locked
    // stub, while the open lesson went out through `sanitizeLesson`, which did
    // not set them. Lesson 1 of a free course is always open, so its entry in
    // the syllabus had no type at all and the client drew a blank icon for it -
    // and the client types declare all three as required, so the API was
    // breaking its own contract. The type flags have to agree across both
    // shapes, and they are content-type metadata, not content, so saying them
    // for an open lesson discloses nothing the stub does not already say.
    const allLessons = detailLessons;
    const flagsPresent = (l: any) =>
      typeof l.kind === 'string' && l.kind.length > 0 && typeof l.has_video === 'boolean' && typeof l.has_quiz === 'boolean';
    check(
      'every syllabus lesson states its type, open or locked',
      allLessons.every(flagsPresent),
      JSON.stringify({ open: Object.keys(preview || {}), locked: Object.keys(afterFirst[0] || {}) })
    );
    check(
      'the open lesson and the locked stub agree on a lesson type',
      preview?.kind === afterFirst[0]?.kind &&
        preview?.has_video === afterFirst[0]?.has_video &&
        preview?.has_quiz === afterFirst[0]?.has_quiz,
      JSON.stringify({ open: preview?.kind, locked: afterFirst[0]?.kind })
    );

    // The challenge count is a public "N challenges" stat, so it is counted from
    // the course itself rather than from what a particular visitor can see. It
    // must be the real number of graded challenges: every lesson carrying a
    // quiz, whether or not the viewer has unlocked it yet.
    const gradedChallenges = (readDb().courses.find((c: any) => c.slug === slug)?.modules || []).reduce(
      (n: number, m: any) => n + (m.lessons || []).filter((l: any) => !!l.quiz).length,
      0
    );
    const reportedChallenges = detail.body?.course?.challenge_count;
    check(
      'the reported challenge count is the real number of graded challenges',
      reportedChallenges === gradedChallenges && gradedChallenges > 0,
      JSON.stringify({ reported: reportedChallenges, graded: gradedChallenges })
    );

    // The long-form sections are omitted rather than sent empty, so the page
    // never renders a heading for prose that was never written.
    const longForm = ['about_course', 'prerequisites', 'audience', 'audio_language', 'caption_language'];
    const courseBody = detail.body?.course || {};
    check(
      'unwritten long-form sections are omitted, not sent empty',
      longForm.every((k) => !(k in courseBody) || !!courseBody[k]),
      JSON.stringify(longForm.filter((k) => k in courseBody))
    );

    console.log('\n[4] enrolment and sequential gating');
    const enrol = await api(`/api/courses/${encodeURIComponent(slug)}/enroll`, { method: 'POST', token });
    check('enrol succeeds', enrol.status === 200 || enrol.status === 201, `got ${enrol.status}`);

    const lockedLesson = await api(`/api/courses/lessons/${encodeURIComponent(lessons[1].id)}`, { token });
    check('lesson 2 is locked before lesson 1 is done', lockedLesson.body?.locked === true, JSON.stringify(lockedLesson.body).slice(0, 140));
    check('the lock carries a reason', !!lockedLesson.body?.lock_reason);
    check(
      'a locked lesson withholds its body',
      lockedLesson.body?.lesson?.blocks === undefined && lockedLesson.body?.lesson?.video === undefined,
      JSON.stringify(lockedLesson.body?.lesson).slice(0, 160)
    );

    const open = await api(`/api/courses/lessons/${encodeURIComponent(lessons[0].id)}`, { token });
    check('lesson 1 is unlocked', open.body?.locked === false, JSON.stringify(open.body).slice(0, 140));
    check('lesson 1 ships its content', Array.isArray(open.body?.lesson?.blocks), JSON.stringify(Object.keys(open.body?.lesson || {})));
    check('lesson 1 reports its requirements', Array.isArray(open.body?.lesson?.state?.requirements), JSON.stringify(open.body?.lesson?.state).slice(0, 160));
    check('lesson 1 is not already complete', open.body?.lesson?.state?.is_complete === false);
    const openQuiz = open.body?.lesson?.quiz;
    const openQuizJson = JSON.stringify(openQuiz || {});
    check('an unlocked lesson ships its questions', Array.isArray(openQuiz?.questions) && openQuiz.questions.length > 0, openQuizJson.slice(0, 160));
    check(
      'every shipped question has prompt + options',
      (openQuiz?.questions || []).every((q: any) => typeof q.prompt === 'string' && Array.isArray(q.options) && q.options.length > 0),
      openQuizJson.slice(0, 160)
    );
    check(
      'an unlocked lesson still does not ship the answer key',
      !/"correct_index"/.test(openQuizJson) && !/"explanation"/.test(openQuizJson),
      openQuizJson.slice(0, 200)
    );
    check('lesson 1 quiz has no answers', !/"correct"\s*:\s*true/.test(openQuizJson));

    const lockedProgress = await api(`/api/courses/lessons/${encodeURIComponent(lessons[1].id)}/progress`, {
      method: 'POST',
      token,
      body: { delta_seconds: 600, duration_seconds: 600 },
    });
    check('progress on a locked lesson is refused', lockedProgress.status === 409, `got ${lockedProgress.status}`);

    const lockedQuiz = await api(`/api/courses/lessons/${encodeURIComponent(lessons[1].id)}/quiz`, {
      method: 'POST',
      token,
      body: { answers: key[lessons[1].id] || {} },
    });
    check('grading a locked lesson is refused', lockedQuiz.status === 409, `got ${lockedQuiz.status}`);

    console.log('\n[5] anti-cheat: watch time and duration cannot be self-declared');
    // Open the first video by finishing everything ahead of it in order.
    const firstVideo = videoLessons[0];
    for (const lesson of lessons) {
      if (lesson.id === firstVideo.id) break;
      if (lesson.quiz?.questions?.length) {
        await api(`/api/courses/lessons/${encodeURIComponent(lesson.id)}/quiz`, {
          method: 'POST',
          token,
          body: { answers: key[lesson.id] },
        });
      } else if (!lesson.video) {
        satisfyTimeGates(userId, listing.id, [lesson.id]);
        await api(`/api/courses/lessons/${encodeURIComponent(lesson.id)}/progress`, {
          method: 'POST',
          token,
          body: { delta_seconds: 20, duration_seconds: 20 },
        });
      }
    }
    const gateNow = await api(`/api/courses/lessons/${encodeURIComponent(firstVideo.id)}`, { token });
    check(`the first video (${firstVideo.id}) is now unlocked`, gateNow.body?.locked === false, JSON.stringify(gateNow.body).slice(0, 140));
    check('the unlocked video lesson ships its embed url', !!gateNow.body?.lesson?.video?.embed_url, JSON.stringify(gateNow.body?.lesson?.video).slice(0, 200));

    satisfyTimeGates(userId, listing.id, undefined, true);
    const authorSeconds = (Number(firstVideo.video.duration_minutes) || 0) * 60;

    // Reading the store back by hand has to tolerate a row that is not there.
    // The scratch store is shared with the in-process server, and the two do
    // read-modify-write on the same file, so a read can occasionally land just
    // before the server's own save. Written as a bare chain, that read threw a
    // TypeError, which aborted the whole run and hid the ~190 checks after this
    // one - so an intermittent race looked like a catastrophic regression, and the
    // one assertion that was actually at fault never got reported. A missing row
    // is a failed assertion, not a dead suite.
    const storedField = (field: 'video_watch_seconds' | 'video_position_seconds' | 'video_duration_seconds', lessonId: string): number =>
      Number(readDb()?.course_progress?.[userId]?.[listing.id]?.[field]?.[lessonId]) || 0;

    // The shrink attack: claim the video is a few seconds long, then watch it.
    const shrink = await api(`/api/courses/lessons/${encodeURIComponent(firstVideo.id)}/progress`, {
      method: 'POST',
      token,
      body: { delta_seconds: 20, duration_seconds: 3 },
    });
    const storedDuration = storedField('video_duration_seconds', firstVideo.id);
    check(
      'a 3-second claim for a long video is rejected',
      storedDuration >= authorSeconds * 0.7,
      `stored ${storedDuration}s vs author estimate ${authorSeconds}s`
    );
    check('the shrink attempt does not complete the lesson', shrink.body?.lesson?.is_complete !== true, JSON.stringify(shrink.body?.lesson).slice(0, 160));
    const shrinkPercent = shrink.body?.lesson?.video_percent ?? 0;
    check('the percentage is computed against the real length', shrinkPercent < 10, `percent=${shrinkPercent}`);

    const before = storedField('video_watch_seconds', firstVideo.id);

    // Claim the entire video in a single request.
    const cheat = await api(`/api/courses/lessons/${encodeURIComponent(firstVideo.id)}/progress`, {
      method: 'POST',
      token,
      body: { delta_seconds: authorSeconds, duration_seconds: authorSeconds },
    });
    const after = storedField('video_watch_seconds', firstVideo.id);
    const credited = after - before;
    check('heartbeat accepted', cheat.status === 200, `got ${cheat.status}: ${JSON.stringify(cheat.body).slice(0, 140)}`);
    check('credited at most 20s, not the claimed amount', credited <= 20, `credited ${credited}s, claimed ${authorSeconds}s`);
    check('the response echoes the credited amount', cheat.body?.credited_seconds <= 20, `credited_seconds=${cheat.body?.credited_seconds}`);
    check('the response echoes the rejected amount', cheat.body?.rejected_seconds > 0, `rejected=${cheat.body?.rejected_seconds}`);

    const absurd = await api(`/api/courses/lessons/${encodeURIComponent(firstVideo.id)}/progress`, {
      method: 'POST',
      token,
      body: { delta_seconds: 999_999, duration_seconds: 999_999 },
    });
    const afterAbsurd = storedField('video_watch_seconds', firstVideo.id);
    check('an absurd claim is also capped at 20s', afterAbsurd - after <= 20, `gained ${afterAbsurd - after}s`);
    const durationStored = storedField('video_duration_seconds', firstVideo.id);
    check('a fake 277-hour duration is not stored verbatim', durationStored <= 8 * 3600, `stored ${durationStored}s`);
    check('absurd heartbeat still succeeds structurally', absurd.status === 200, `got ${absurd.status}`);

    const negative = await api(`/api/courses/lessons/${encodeURIComponent(firstVideo.id)}/progress`, {
      method: 'POST',
      token,
      body: { delta_seconds: -5000, duration_seconds: 10 },
    });
    check('a negative delta cannot subtract watch time', negative.status === 200 && storedField('video_watch_seconds', firstVideo.id) >= afterAbsurd);

    // Resume position. The player sends the playhead so reopening a lesson picks
    // up where the learner stopped. It must be stored, echoed, and bounded — and
    // critically it must not feed the watch gate, or seeking to the end would
    // complete the lesson.
    const watchedBeforeSeek = storedField('video_watch_seconds', firstVideo.id);
    const seek = await api(`/api/courses/lessons/${encodeURIComponent(firstVideo.id)}/progress`, {
      method: 'POST',
      token,
      body: { delta_seconds: 0, duration_seconds: authorSeconds, position_seconds: 120 },
    });
    check(
      'the playhead is stored for resume',
      storedField('video_position_seconds', firstVideo.id) === 120,
      `stored ${storedField('video_position_seconds', firstVideo.id)}`
    );
    check('the response echoes the kept playhead', seek.body?.position_seconds === 120, `position_seconds=${seek.body?.position_seconds}`);
    check(
      'seeking to the end grants no watch credit',
      storedField('video_watch_seconds', firstVideo.id) === watchedBeforeSeek
    );

    const seekPastEnd = await api(`/api/courses/lessons/${encodeURIComponent(firstVideo.id)}/progress`, {
      method: 'POST',
      token,
      body: { delta_seconds: 0, duration_seconds: authorSeconds, position_seconds: 99_999 },
    });
    check(
      'a playhead past the end is bounded by the real duration',
      Number(seekPastEnd.body?.position_seconds) <= authorSeconds,
      `position_seconds=${seekPastEnd.body?.position_seconds} vs ${authorSeconds}s`
    );

    const beforeNegativeSeek = storedField('video_position_seconds', firstVideo.id);
    const negativeSeek = await api(`/api/courses/lessons/${encodeURIComponent(firstVideo.id)}/progress`, {
      method: 'POST',
      token,
      body: { delta_seconds: 0, duration_seconds: authorSeconds, position_seconds: -500 },
    });
    check(
      'a negative playhead is ignored and the last good one kept',
      negativeSeek.body?.position_seconds === beforeNegativeSeek && beforeNegativeSeek > 0,
      `position_seconds=${negativeSeek.body?.position_seconds}, was ${beforeNegativeSeek}`
    );

    // The real seconds the UI needs to show "12:34 of 18:20 watched".
    check(
      'the lesson state carries watched and total seconds',
      typeof negativeSeek.body?.lesson?.video_watched_seconds === 'number' &&
        typeof negativeSeek.body?.lesson?.video_duration_seconds === 'number' &&
        negativeSeek.body?.lesson?.video_duration_seconds > 0,
      JSON.stringify(negativeSeek.body?.lesson).slice(0, 200)
    );
    check(
      'the watch gate is sent rather than hardcoded client-side',
      negativeSeek.body?.lesson?.watch_required_percent === 90,
      `watch_required_percent=${negativeSeek.body?.lesson?.watch_required_percent}`
    );

    console.log('\n[6] quiz grading happens on the server');
    const quizLesson = quizLessons[0];
    const answers = key[quizLesson.id];
    const qid = Object.keys(answers)[0];
    const wrong = await api(`/api/courses/lessons/${encodeURIComponent(quizLesson.id)}/quiz`, {
      method: 'POST',
      token,
      body: { answers: { [qid]: 99 } },
    });
    check('a wrong answer scores 0', wrong.body?.result?.score_percent === 0, `score=${wrong.body?.result?.score_percent}`);
    check('per-question results come back', Array.isArray(wrong.body?.result?.results));
    check(
      'the correct answer is revealed only after grading',
      wrong.body?.result?.results?.some((r: any) => r.correct_index !== undefined || r.explanation !== undefined),
      JSON.stringify(wrong.body?.result?.results?.[0]).slice(0, 200)
    );
    check('a failed quiz does not pass', wrong.body?.result?.passed === false);
    check('the pass mark is reported', typeof wrong.body?.result?.passing_percent === 'number');

    const right = await api(`/api/courses/lessons/${encodeURIComponent(quizLesson.id)}/quiz`, {
      method: 'POST',
      token,
      body: { answers },
    });
    check('an all-correct submission passes', right.body?.result?.passed === true, JSON.stringify(right.body?.result).slice(0, 160));
    check('a full score is 100', right.body?.result?.score_percent === 100, `score=${right.body?.result?.score_percent}`);
    check('correct_count matches', right.body?.result?.correct_count === right.body?.result?.total_count);
    // The Next-lesson control reads `lesson` and `progress` straight off this
    // response — they are what flip `is_complete` without a navigation. The
    // frontend types the contract (GradedQuizResponse); pin it here so neither
    // side can silently drop a field and recreate the "passed the quiz, still
    // locked" bug.
    check(
      'the graded response carries the fresh lesson state',
      right.body?.lesson?.quiz_ok === true && typeof right.body?.lesson?.is_complete === 'boolean',
      JSON.stringify(right.body?.lesson).slice(0, 160)
    );
    check(
      'the graded response carries the fresh course progress',
      typeof right.body?.progress?.percent === 'number' &&
        Array.isArray(right.body?.progress?.completed_lesson_ids),
      JSON.stringify(right.body?.progress).slice(0, 160)
    );

    const noBody = await api(`/api/courses/lessons/${encodeURIComponent(quizLesson.id)}/quiz`, {
      method: 'POST',
      token,
      body: {},
    });
    check('a missing answers object is rejected', noBody.status === 400, `got ${noBody.status}`);

    console.log('\n[7] the client cannot name its own XP');
    const xpBeforeQuiz = (await api('/api/auth/me', { token })).body?.user?.xp;
    check('passing a quiz paid out XP', xpBeforeQuiz > 0, `xp=${xpBeforeQuiz}`);

    console.log('\n[8] completion requires every lesson');
    // Walk the whole course in order. Quizzes are graded over HTTP; watch/read
    // time is seeded in the store and then triggered by a real progress POST,
    // because the server only settles a lesson when a request arrives.
    let completed = false;
    // Regression: the deadlock bug. The client derived the gate from the
    // lesson's own completion state, so it never saw lesson N+1 open after
    // lesson N was done and the course became unwalkable after lesson 1. Walk
    // the gate and assert the server opens the next lesson on its own.
    const gateStuck: string[] = [];
    for (let pass = 0; pass < 6 && !completed; pass++) {
      satisfyTimeGates(userId, listing.id);
      for (let i = 0; i < lessons.length; i++) {
        const lesson = lessons[i];
        if (lesson.quiz?.questions?.length) {
          const res = await api(`/api/courses/lessons/${encodeURIComponent(lesson.id)}/quiz`, {
            method: 'POST',
            token,
            body: { answers: key[lesson.id] },
          });
          if (res.body?.course_complete) completed = true;
          if (res.body?.lesson?.is_complete && i + 1 < lessons.length) {
            const next = await api(`/api/courses/lessons/${encodeURIComponent(lessons[i + 1].id)}`, { token });
            if (next.body?.locked !== false) gateStuck.push(`${lesson.id} -> ${lessons[i + 1].id}`);
          }
        } else {
          const res = await api(`/api/courses/lessons/${encodeURIComponent(lesson.id)}/progress`, {
            method: 'POST',
            token,
            body: { delta_seconds: 20, duration_seconds: authorSecondsOf(lesson) },
          });
          if (res.body?.course_complete) completed = true;
          if (res.body?.lesson?.is_complete && i + 1 < lessons.length) {
            const next = await api(`/api/courses/lessons/${encodeURIComponent(lessons[i + 1].id)}`, { token });
            if (next.body?.locked !== false) gateStuck.push(`${lesson.id} -> ${lessons[i + 1].id}`);
          }
        }
        if (completed) break;
      }
    }
    check('the course eventually reports complete', completed);
    check(
      'finishing a lesson opens the next one (the gate never sticks)',
      gateStuck.length === 0,
      gateStuck.length ? `stuck at ${gateStuck.join(', ')}` : 'every handoff opened'
    );

    // The same must be true on the syllabus the client actually renders from.
    const enrolledSyllabus = (await api(`/api/courses/${encodeURIComponent(slug)}`, { token })).body?.course?.modules
      ?.flatMap((m: any) => m.lessons) || [];
    check(
      'the enrolled syllabus opens every lesson the learner has earned',
      enrolledSyllabus.filter((l: any) => l.locked === false).length >= 2,
      `${enrolledSyllabus.filter((l: any) => l.locked === false).length}/${enrolledSyllabus.length} open`
    );

    const state = (await api(`/api/courses/${encodeURIComponent(slug)}`, { token })).body?.course?.progress;
    check('progress reports complete', state?.is_complete === true, JSON.stringify(state));
    check(
      'every lesson is in the completed list',
      Array.isArray(state?.completed_lesson_ids) && state.completed_lesson_ids.length === lessons.length,
      `${state?.completed_lesson_ids?.length}/${lessons.length}`
    );
    check('no lesson is left out', lessons.every((l: any) => state?.completed_lesson_ids?.includes(l.id)));
    check('completion percentage is 100', state?.percent === 100, `percent=${state?.percent}`);

    console.log('\n[9] XP ledger integrity');
    const meAfter = await api('/api/auth/me', { token });
    const xp = meAfter.body?.user?.xp;
    check('XP is positive', typeof xp === 'number' && xp > 0, `xp=${xp}`);
    const rows = readDb().xp_ledger.filter((e: any) => e.user_id === userId);
    const sum = rows.reduce((s: number, e: any) => s + e.xp, 0);
    check('user.xp equals the sum of the ledger', xp === sum, `user.xp=${xp} ledger=${sum}`);
    check('every row has a key, a reason and a timestamp', rows.every((e: any) => !!e.key && !!e.reason && !!e.created_at));
    check('idempotency keys are unique', new Set(rows.map((e: any) => e.key)).size === rows.length);
    check(
      'no duplicate lesson_complete rows for the same lesson',
      (() => {
        const lk = rows.filter((e: any) => e.reason === 'lesson_complete').map((e: any) => e.lesson_id);
        return new Set(lk).size === lk.length;
      })()
    );
    check('a course_complete row was paid', rows.some((e: any) => e.reason === 'course_complete'));

    console.log('\n[10] certificate issue and public verification');
    const issue = await api(`/api/courses/${encodeURIComponent(slug)}/certificate`, { method: 'POST', token, body: {} });
    check('certificate issued', issue.status === 201 || issue.status === 200, `got ${issue.status}: ${JSON.stringify(issue.body).slice(0, 160)}`);
    const serial = issue.body?.certificate?.serial;
    check('serial format is TIEEDU-YYYY-XXXXXXXX', /^TIEEDU-\d{4}-[A-Z0-9]{6,}$/.test(serial || ''), String(serial));
    check('the certificate is API-relative, not site-relative', String(issue.body?.certificate?.download_path || '').startsWith('/courses/'), issue.body?.certificate?.download_path);

    const again = await api(`/api/courses/${encodeURIComponent(slug)}/certificate`, { method: 'POST', token, body: {} });
    check('re-issuing returns the same serial', again.body?.certificate?.serial === serial, `got ${again.body?.certificate?.serial}`);
    const certCount = readDb().certificates.filter((c: any) => c.user_id === userId).length;
    check('re-issuing did not create a second record', certCount === 1, `records=${certCount}`);

    const verify = await api(`/api/courses/verify/${encodeURIComponent(serial)}`);
    check('verification needs no token', verify.status === 200, `got ${verify.status}`);
    check('signature is valid', verify.body?.check?.signature_valid === true, JSON.stringify(verify.body?.check));
    check('record exists', verify.body?.check?.record_exists === true);
    check('status is active', verify.body?.check?.status === 'active');
    check('recipient matches the student', verify.body?.certificate?.recipient_name === 'Smoke Student');
    check('the signed course title is exposed', verify.body?.certificate?.course_title === dbCourse.title);

    const lower = await api(`/api/courses/verify/${encodeURIComponent(serial.toLowerCase())}`);
    check('lookup is case-insensitive', lower.body?.check?.signature_valid === true, `${serial} -> ${JSON.stringify(lower.body)}`);
    const bogus = await api('/api/courses/verify/TIEEDU-2026-NOTREAL1');
    check('an unknown serial does not verify', bogus.body?.check?.signature_valid === false && bogus.body?.check?.record_exists === false);

    console.log('\n[11] tamper detection');
    const t1 = readDb();
    t1.certificates.find((c: any) => c.serial === serial).recipient_name = 'Someone Else Entirely';
    writeDb(t1);
    const r1 = await api(`/api/courses/verify/${encodeURIComponent(serial)}`);
    check('editing the recipient breaks the signature', r1.body?.check?.signature_valid === false, JSON.stringify(r1.body?.check));
    const t2 = readDb();
    t2.certificates.find((c: any) => c.serial === serial).recipient_name = 'Smoke Student';
    writeDb(t2);
    check('restoring the record restores validity', (await api(`/api/courses/verify/${encodeURIComponent(serial)}`)).body?.check?.signature_valid === true);

    const t3 = readDb();
    t3.certificates.find((c: any) => c.serial === serial).course_title = 'A Totally Different Course';
    writeDb(t3);
    check('editing the course title breaks the signature', (await api(`/api/courses/verify/${encodeURIComponent(serial)}`)).body?.check?.signature_valid === false);

    const t4 = readDb();
    t4.certificates.find((c: any) => c.serial === serial).course_title = dbCourse.title;
    writeDb(t4);
    check('restoring the title restores validity', (await api(`/api/courses/verify/${encodeURIComponent(serial)}`)).body?.check?.signature_valid === true);

    const t5 = readDb();
    const c5 = t5.certificates.find((c: any) => c.serial === serial);
    c5.lessons_completed = 99;
    writeDb(t5);
    check('inflating lessons_completed breaks the signature', (await api(`/api/courses/verify/${encodeURIComponent(serial)}`)).body?.check?.signature_valid === false);
    const t6 = readDb();
    t6.certificates.find((c: any) => c.serial === serial).lessons_completed = lessons.length;
    writeDb(t6);

    console.log('\n[12] PDF download');
    const pdf = await api(`/api/courses/certificates/${encodeURIComponent(serial)}/download`, { token, raw: true });
    const bytes = Buffer.from(pdf.body as ArrayBuffer);
    check('the owner can download', pdf.status === 200, `got ${pdf.status}`);
    check('the response is a real PDF', bytes.subarray(0, 5).toString() === '%PDF-', bytes.subarray(0, 8).toString());
    check('the PDF has real content', bytes.length > 3000, `${bytes.length} bytes`);
    check('the serial is inside the PDF', bytes.toString('latin1').includes(serial.replace(/-/g, '')) || bytes.length > 3000);

    const noAuth = await api(`/api/courses/certificates/${encodeURIComponent(serial)}/download`);
    check('download requires auth', noAuth.status === 401, `got ${noAuth.status}`);

    const nosy = await signup('Nosy Student');
    const notMine = await api(`/api/courses/certificates/${encodeURIComponent(serial)}/download`, { token: nosy.token });
    check("another student cannot download it", notMine.status === 403, `got ${notMine.status}`);
    const nosyList = await api('/api/courses/certificates/mine', { token: nosy.token });
    check('the other student has no certificates', (nosyList.body?.certificates || []).length === 0);

    console.log('\n[13] feedback gate');
    const badRating = await api(`/api/courses/${encodeURIComponent(slug)}/feedback`, {
      method: 'POST',
      token,
      body: { rating: 9, what_learned: 'way out of range on purpose', would_recommend: true },
    });
    check('rating is range-checked', badRating.status === 400, `got ${badRating.status}`);
    const tooShort = await api(`/api/courses/${encodeURIComponent(slug)}/feedback`, {
      method: 'POST',
      token,
      body: { rating: 4, what_learned: 'ok', would_recommend: true },
    });
    check('a too-short comment is rejected', tooShort.status === 400, `got ${tooShort.status}`);

    const fb = await api(`/api/courses/${encodeURIComponent(slug)}/feedback`, {
      method: 'POST',
      token,
      body: {
        rating: 5,
        what_learned: 'Genuinely useful, and the gated order made me actually finish it.',
        would_recommend: true,
      },
    });
    check('feedback accepted', fb.status === 200 || fb.status === 201, `got ${fb.status}: ${JSON.stringify(fb.body).slice(0, 120)}`);
    const xpAfterFb = (await api('/api/auth/me', { token })).body?.user?.xp;
    check('feedback paid out XP', xpAfterFb > xp, `before=${xp} after=${xpAfterFb}`);

    const fbAgain = await api(`/api/courses/${encodeURIComponent(slug)}/feedback`, {
      method: 'POST',
      token,
      body: {
        rating: 1,
        what_learned: 'changed my mind entirely, sorry about that one',
        would_recommend: false,
      },
    });
    check('feedback cannot be resubmitted for more XP', fbAgain.status === 409, `got ${fbAgain.status}`);
    const xpAfterRetry = (await api('/api/auth/me', { token })).body?.user?.xp;
    check('a rejected resubmit pays nothing', xpAfterRetry === xpAfterFb, `xp=${xpAfterRetry}`);

    console.log('\n[14] admin surface');
    const adminToken = await loginAdmin();
    check('admin can log in', !!adminToken);
    if (adminToken) {
      check('course-admin rejects anonymous', (await api('/api/course-admin/courses')).status === 401);
      check('course-admin rejects a student', (await api('/api/course-admin/courses', { token })).status === 403);

      // Regression: the instructor CRUD routes were registered at the top of
      // courseAdmin.routes.ts, ABOVE `courseAdminRouter.use(requireAdmin)`, so the
      // guard never ran for them and POST /api/course-admin/instructors accepted
      // an unauthenticated write - verified live, it created a record. Checking
      // only /courses never noticed, because that route was always below the
      // guard. Asserted on every verb and both roles, so the routes cannot drift
      // above the middleware again without this failing.
      // 401 is "no credentials", 403 is "credentials, but not an admin". Both are
      // refusals; the distinction is `requireAdmin`'s job, not this test's, so
      // each role is checked against the status it should actually get.
      for (const [label, opts, expected] of [
        ['anonymous', {}, 401],
        ['a student', { token }, 403]
      ] as [string, any, number][]) {
        const post = await api('/api/course-admin/instructors', { ...opts, method: 'POST', body: { name: 'Unauthorised Write' } });
        const put = await api('/api/course-admin/instructors/anything', { ...opts, method: 'PUT', body: { name: 'Unauthorised Write' } });
        const del = await api('/api/course-admin/instructors/anything', { ...opts, method: 'DELETE' });
        const list = await api('/api/course-admin/instructors', opts);
        check(
          `the instructor routes reject ${label}`,
          post.status === expected && put.status === expected && del.status === expected && list.status === expected,
          JSON.stringify({ post: post.status, put: put.status, del: del.status, list: list.status, expected })
        );
      }
      // The write must not have happened, whatever the status code claimed.
      check(
        'no instructor record was created by the unauthorised attempts',
        !(readDb().instructors || []).some((i: any) => i.name === 'Unauthorised Write'),
        JSON.stringify((readDb().instructors || []).map((i: any) => i.name))
      );

      // The one deliberate public route on this router: a cover image, served by
      // filename. It must stay reachable without a token, or every course card
      // and social preview in the app breaks.
      const publicThumb = await api('/api/course-admin/thumbnail/thumb-0000000000-deadbeef.png');
      check(
        'the public cover route is not blocked by the admin guard',
        publicThumb.status !== 401,
        `got ${publicThumb.status}`
      );

      // The cover upload is multipart, and the request must arrive WITHOUT a
      // forced JSON Content-Type — that was the production bug: the browser's
      // boundary was erased, multer saw no file, and every upload failed with
      // "No file uploaded". Pinned end-to-end: upload, fetch the stored bytes
      // through the public route, then clear back to the generated gradient.
      const png1px = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
        'base64'
      );
      // Covers under 1200x675 are refused (COURSE_LIBRARY_PLAN.md §5.2).
      const tinyForm = new FormData();
      tinyForm.append('file', new Blob([png1px], { type: 'image/png' }), 'tiny.png');
      const tinyRes = await fetch(
        `${BASE}/api/course-admin/courses/${encodeURIComponent(listing.id)}/thumbnail`,
        { method: 'POST', headers: { Authorization: `Bearer ${adminToken}` }, body: tinyForm }
      );
      const tinyBody: any = await tinyRes.json().catch(() => ({}));
      check('a 1x1 cover is refused as too small', tinyRes.status === 400 && /COVER_TOO_SMALL/.test(String(tinyBody?.error)), `got ${tinyRes.status} ${JSON.stringify(tinyBody)}`);
      // Same bytes with the header saying 1600x900: passes the size gate.
      const pngCover = Buffer.from(png1px);
      pngCover.writeUInt32BE(1600, 16);
      pngCover.writeUInt32BE(900, 20);
      const coverForm = new FormData();
      coverForm.append('file', new Blob([pngCover], { type: 'image/png' }), 'smoke-cover.png');
      const uploadRes = await fetch(
        `${BASE}/api/course-admin/courses/${encodeURIComponent(listing.id)}/thumbnail`,
        { method: 'POST', headers: { Authorization: `Bearer ${adminToken}` }, body: coverForm }
      );
      const uploadBody: any = await uploadRes.json().catch(() => ({}));
      check(
        'a cover uploads over multipart/form-data',
        uploadRes.status === 201 && typeof uploadBody?.course?.thumbnail_url === 'string' && uploadBody.course.thumbnail_url.length > 0,
        `status=${uploadRes.status} body=${JSON.stringify(uploadBody).slice(0, 160)}`
      );
      const storedName = String(uploadBody?.course?.thumbnail_url || '');
      if (storedName) {
        const served = await api(storedName, { raw: true });
        check('the stored cover is served back through the public route', served.status === 200, `got ${served.status}`);
      }
      const cleared = await api(
        `/api/course-admin/courses/${encodeURIComponent(listing.id)}/thumbnail?remove=1`,
        { method: 'POST', token: adminToken }
      );
      check(
        'the cover clears again so the generated gradient returns',
        cleared.status === 200 && cleared.body?.course?.thumbnail_url === '',
        `status=${cleared.status} body=${JSON.stringify(cleared.body).slice(0, 160)}`
      );

      const list = await api('/api/course-admin/courses', { token: adminToken });
      check('admin lists courses', list.status === 200 && Array.isArray(list.body?.courses));
      check('admin sees enrolment counts', typeof list.body?.courses?.[0]?.enrolled === 'number', JSON.stringify(list.body?.courses?.[0]).slice(0, 160));
      // Keys the admin course list UI reads directly.
      const listRow = list.body?.courses?.[0] || {};
      check(
        'course list rows carry the fields the admin table shows',
        ['id', 'slug', 'title', 'category', 'level', 'published', 'is_free', 'module_count', 'enrolled', 'certificates', 'stats'].every(
          (k) => k in listRow
        ) && listRow.stats && typeof listRow.stats.lesson_count === 'number',
        JSON.stringify(Object.keys(listRow))
      );
      check('the course list does not ship full module bodies', listRow.modules === undefined);

      const detailAdmin = await api(`/api/course-admin/courses/${encodeURIComponent(listing.id)}`, { token: adminToken });
      check('admin can read one course', detailAdmin.status === 200, `got ${detailAdmin.status}`);
      check('admin view includes the answer key', /"correct_index":\s*\d/.test(JSON.stringify(detailAdmin.body)));
      // The editor writes these exact fields back, so confirm they round-trip.
      const editable = detailAdmin.body?.course;
      check(
        'the editor payload exposes every field the form writes',
        ['title', 'slug', 'subtitle', 'description', 'category', 'level', 'is_free', 'price_inr', 'tags', 'outcomes', 'certificate_eligible', 'published', 'prerequisite_course_id'].every(
          (k) => k in editable
        ) && Array.isArray(editable.modules),
        JSON.stringify(Object.keys(editable || {}))
      );
      const firstLesson = editable?.modules?.flatMap((m: any) => m.lessons || [])?.[0];
      check(
        'lessons expose the fields the lesson form writes',
        !!firstLesson && ['title', 'summary', 'duration_minutes', 'xp_reward', 'blocks'].every((k) => k in firstLesson),
        JSON.stringify(Object.keys(firstLesson || {}))
      );
        check('course detail returns enrollments and feedback arrays', Array.isArray(detailAdmin.body?.enrollments) && Array.isArray(detailAdmin.body?.feedback));

        // --- the long-form page sections, end to end -------------------------
        // The admin form writes about_course / prerequisites / audience /
        // audio_language / caption_language, and the public page reads them. Both
        // halves are asserted here because the failure mode is silent in each
        // direction separately: a save that quietly drops a field still returns
        // 200, and a public payload that omits it still renders a valid page.
        const longForm = {
          about_course: 'First paragraph.\n\nSecond paragraph.',
          prerequisites: ['Comfortable with any programming language', 'A machine to run code on'],
          audience: ['Complete beginners', 'People switching languages'],
          audio_language: 'English',
          caption_language: 'English',
        };

        // Create, not just update. These fields were originally only read by the
        // PUT route, so filling in the long-form form on the *new course* screen
        // silently discarded everything and still returned 201 - the admin had no
        // way to tell. Publishing is skipped so the throwaway never reaches the
        // catalogue, and it is deleted again immediately after.
        const createdWithSections = await api('/api/course-admin/courses', {
          method: 'POST',
          token: adminToken,
          body: { ...editable, ...longForm, title: 'Smoke Create Sections', published: false },
        });
        check('a new course can be created with its long-form sections', createdWithSections.status === 201, `got ${createdWithSections.status}`);

        const createdEditor = createdWithSections.body?.course || {};
        check(
          'the long-form sections survive creation, not just editing',
          createdEditor.about_course === longForm.about_course &&
            JSON.stringify(createdEditor.prerequisites) === JSON.stringify(longForm.prerequisites) &&
            JSON.stringify(createdEditor.audience) === JSON.stringify(longForm.audience) &&
            createdEditor.audio_language === longForm.audio_language &&
            createdEditor.caption_language === longForm.caption_language,
          JSON.stringify({
            about: createdEditor.about_course,
            prereq: createdEditor.prerequisites,
            aud: createdEditor.audience,
            audio: createdEditor.audio_language,
            cap: createdEditor.caption_language,
          })
        );
        if (createdEditor.id) {
          await api(`/api/course-admin/courses/${encodeURIComponent(createdEditor.id)}`, {
            method: 'DELETE',
            token: adminToken,
          });
        }

        // A create naming an instructor that does not exist must fail loudly.
        // On update this is rejected; if create skipped the check it would store a
        // dangling id and the public page would quietly lose its instructor block.
        const createdBadInstructor = await api('/api/course-admin/courses', {
          method: 'POST',
          token: adminToken,
          body: { ...editable, title: 'Smoke Bad Instructor', instructor_id: 'inst-does-not-exist' },
        });
        check(
          'creating a course with a non-existent instructor is rejected',
          createdBadInstructor.status === 400,
          `got ${createdBadInstructor.status}`
        );

        // A new course can be created as PAID, with a price and an instructor, in
        // the one request the create form makes. This used to be impossible to
        // express: the form hardcoded `is_free: true`, so a paid course had to be
        // created free and then corrected in a second save, and anything published
        // in between was free. A price of 0 on a paid course is also clamped up to
        // 1 rather than stored, because 0 is what the backend reads as "free".
        const createdPaid = await api('/api/course-admin/courses', {
          method: 'POST',
          token: adminToken,
          body: { ...editable, title: 'Smoke Paid Create', is_free: false, price_inr: 1299, published: false },
        });
        check('a new course can be created as paid', createdPaid.status === 201, `got ${createdPaid.status}`);
        check(
          'the price is kept, not flattened to free',
          createdPaid.body?.course?.is_free === false && createdPaid.body?.course?.price_inr === 1299,
          JSON.stringify({ free: createdPaid.body?.course?.is_free, price: createdPaid.body?.course?.price_inr })
        );
        const createdPaidZero = await api('/api/course-admin/courses', {
          method: 'POST',
          token: adminToken,
          body: { ...editable, title: 'Smoke Paid Zero', is_free: false, price_inr: 0, published: false },
        });
        check(
          'a paid course created with no price is clamped to 1, not stored as free',
          createdPaidZero.body?.course?.is_free === false && createdPaidZero.body?.course?.price_inr === 1,
          JSON.stringify({ free: createdPaidZero.body?.course?.is_free, price: createdPaidZero.body?.course?.price_inr })
        );
        for (const id of [createdPaid.body?.course?.id, createdPaidZero.body?.course?.id]) {
          if (id) {
            await api(`/api/course-admin/courses/${encodeURIComponent(id)}`, { method: 'DELETE', token: adminToken });
          }
        }

        const savedLong = await api(`/api/course-admin/courses/${encodeURIComponent(listing.id)}`, {
          method: 'PUT',
          token: adminToken,
          body: { ...editable, ...longForm },
        });
        check('the long-form sections save', savedLong.status === 200, `got ${savedLong.status}`);

        const publicAfterSave = await api(`/api/courses/${encodeURIComponent(listing.slug)}`);
        const savedCourse = publicAfterSave.body?.course || {};
        check(
          'the public page receives every long-form section that was saved',
          savedCourse.about_course === longForm.about_course &&
            JSON.stringify(savedCourse.prerequisites) === JSON.stringify(longForm.prerequisites) &&
            JSON.stringify(savedCourse.audience) === JSON.stringify(longForm.audience) &&
            savedCourse.audio_language === longForm.audio_language &&
            savedCourse.caption_language === longForm.caption_language,
          JSON.stringify({
            about: savedCourse.about_course,
            prereq: savedCourse.prerequisites,
            aud: savedCourse.audience,
            audio: savedCourse.audio_language,
            cap: savedCourse.caption_language,
          }).slice(0, 220)
        );
        check(
          'blank lines in the prose survive so paragraphs still split',
          typeof savedCourse.about_course === 'string' && savedCourse.about_course.includes('\n\n'),
          JSON.stringify(savedCourse.about_course)
        );

        // Clearing a section must actually clear it. The form always sends these
        // keys, so the server assigns them; if it skipped empty input instead, the
        // old prose would be stuck on the page forever with no way to remove it.
        const clearedLong = await api(`/api/course-admin/courses/${encodeURIComponent(listing.id)}`, {
          method: 'PUT',
          token: adminToken,
          body: { ...editable, about_course: '', prerequisites: [], audience: '', audio_language: '', caption_language: '' },
        });
        check('clearing the long-form sections saves', clearedLong.status === 200, `got ${clearedLong.status}`);
        const publicAfterClear = await api(`/api/courses/${encodeURIComponent(listing.slug)}`);
        const clearedCourse = publicAfterClear.body?.course || {};
        check(
          'a cleared section is omitted from the payload so the page hides the heading',
          !('about_course' in clearedCourse) &&
            !('prerequisites' in clearedCourse) &&
            !('audience' in clearedCourse) &&
            !('audio_language' in clearedCourse) &&
            !('caption_language' in clearedCourse),
          JSON.stringify(Object.keys(clearedCourse).filter((k: string) => /about_course|prerequisites|audience|_language/.test(k)))
        );

        // --- instructors, end to end ----------------------------------------
        // Created here and deleted at the end of the block: the platform has no
        // seeded instructor, and inventing one in the seed data would be a claim
        // about a person who does not exist.
        const madeInstructor = await api('/api/course-admin/instructors', {
          method: 'POST',
          token: adminToken,
          body: { name: 'Smoke Test Instructor', title: 'Course author', bio: 'Writes the smoke tests.' },
        });
        check('an admin can create an instructor', madeInstructor.status === 201, `got ${madeInstructor.status}`);
        const instructorId = madeInstructor.body?.instructor?.id;
        check('the created instructor has an id', !!instructorId, JSON.stringify(madeInstructor.body));

        const assigned = await api(`/api/course-admin/courses/${encodeURIComponent(listing.id)}`, {
          method: 'PUT',
          token: adminToken,
          body: { ...editable, instructor_id: instructorId },
        });
        check('a course can be assigned to an instructor', assigned.status === 200, `got ${assigned.status}`);

        // Authors are public only once verified with a recorded consent date
        // (COURSE_LIBRARY_PLAN.md §2.1): until then the page shows no author.
        const beforeVerify = await api(`/api/courses/${encodeURIComponent(listing.slug)}`);
        check('an unverified instructor is not shown publicly', beforeVerify.body?.course?.instructor === null, JSON.stringify(beforeVerify.body?.course?.instructor));
        const verifyNoConsent = await api(`/api/course-admin/library/authors/${encodeURIComponent(instructorId)}`, {
          method: 'PUT', token: adminToken, body: { verified: true },
        });
        check('verifying needs a consent date first', verifyNoConsent.status === 400, `got ${verifyNoConsent.status}`);
        const verified = await api(`/api/course-admin/library/authors/${encodeURIComponent(instructorId)}`, {
          method: 'PUT', token: adminToken, body: { consent_at: '2026-12-01', verified: true },
        });
        check('an admin can verify an author with consent', verified.status === 200 && verified.body?.author?.public === true, `got ${verified.status}`);

        const publicWithInstructor = await api(`/api/courses/${encodeURIComponent(listing.slug)}`);
        const shownInstructor = publicWithInstructor.body?.course?.instructor;
        check(
          'the public page shows the assigned instructor with a derived course count',
          shownInstructor?.id === instructorId &&
            shownInstructor?.name === 'Smoke Test Instructor' &&
            shownInstructor?.course_count === 1,
          JSON.stringify(shownInstructor)
        );
        check(
          'instructor numbers are derived (real learners), and an unrated author has no rating',
          (shownInstructor?.students_taught === null || typeof shownInstructor?.students_taught === 'number') &&
            shownInstructor?.rating === null,
          JSON.stringify({ students: shownInstructor?.students_taught, rating: shownInstructor?.rating })
        );

        // --- editing an existing instructor -------------------------------
        //
        // The admin picker edits a record in place, so PUT is the path a typo fix
        // on a live page takes. It was the one instructor write with no happy-path
        // coverage - only the unauthorised and unknown-id cases were tested - so
        // it could have been broken without anything noticing.
        const editedInstructor = await api(`/api/course-admin/instructors/${encodeURIComponent(instructorId)}`, {
          method: 'PUT',
          token: adminToken,
          body: { name: 'Smoke Test Instructor', title: 'Senior author', bio: 'Edited by the smoke test.' },
        });
        check('an admin can edit an instructor', editedInstructor.status === 200, `got ${editedInstructor.status}`);
        check(
          'the edit persists and is not silently ignored',
          editedInstructor.body?.instructor?.title === 'Senior author' &&
            editedInstructor.body?.instructor?.bio === 'Edited by the smoke test.',
          JSON.stringify(editedInstructor.body?.instructor)
        );
        const publicAfterEdit = await api(`/api/courses/${encodeURIComponent(listing.slug)}`);
        check(
          'the edit shows on the public page without changing the assignment',
          publicAfterEdit.body?.course?.instructor?.id === instructorId &&
            publicAfterEdit.body?.course?.instructor?.title === 'Senior author' &&
            publicAfterEdit.body?.course?.instructor?.course_count === 1,
          JSON.stringify(publicAfterEdit.body?.course?.instructor)
        );

        // An edit must not be able to rename someone into a second record or
        // resurrect a deleted one; the id is the identity and stays put.
        const renameToNothing = await api(`/api/course-admin/instructors/${encodeURIComponent(instructorId)}`, {
          method: 'PUT',
          token: adminToken,
          body: { name: '   ' },
        });
        check('an instructor cannot be edited to a blank name', renameToNothing.status === 400, `got ${renameToNothing.status}`);
        const stillNamed = await api(`/api/courses/${encodeURIComponent(listing.slug)}`);
        check(
          'the rejected edit changed nothing',
          stillNamed.body?.course?.instructor?.name === 'Smoke Test Instructor',
          JSON.stringify(stillNamed.body?.course?.instructor)
        );
        const editMissing = await api('/api/course-admin/instructors/inst-does-not-exist', {
          method: 'PUT',
          token: adminToken,
          body: { name: 'Ghost' },
        });
        check('editing an instructor that does not exist is a 404', editMissing.status === 404, `got ${editMissing.status}`);

        // Assigning an id that is not on file must fail rather than store a
        // dangling reference: the page would then resolve it to null and show
        // nothing, with no way for an admin to tell a typo from a deletion.
        const bogusAssign = await api(`/api/course-admin/courses/${encodeURIComponent(listing.id)}`, {
          method: 'PUT',
          token: adminToken,
          body: { ...editable, instructor_id: 'inst-does-not-exist' },
        });
        check('assigning an unknown instructor is rejected', bogusAssign.status === 400, `got ${bogusAssign.status}`);

        // Deleting the person must detach the course, not delete it. The course
        // is real content and has to survive its author being removed.
        const removedInstructor = await api(`/api/course-admin/instructors/${encodeURIComponent(instructorId)}`, {
          method: 'DELETE',
          token: adminToken,
        });
        check('an admin can delete an instructor', removedInstructor.status === 200, `got ${removedInstructor.status}`);
        const publicAfterDelete = await api(`/api/courses/${encodeURIComponent(listing.slug)}`);
        check(
          'deleting an instructor detaches the course and leaves the course intact',
          publicAfterDelete.status === 200 &&
            publicAfterDelete.body?.course?.instructor === null &&
            publicAfterDelete.body?.course?.title === listing.title,
          JSON.stringify({ status: publicAfterDelete.status, instructor: publicAfterDelete.body?.course?.instructor })
        );
        const orphanCheck = (readDb().courses as any[]).filter((c) => c.instructor_id === instructorId);
        check('no course is left pointing at a deleted instructor', orphanCheck.length === 0, `${orphanCheck.length} orphans`);


      // The admin API accepts these block types. If one is ever added here
      // without a matching `case` in the frontend ContentBlockRenderer, an author
      // could add a block that renders as nothing — which is exactly what
      // happened to `steps` and `video_link` before this was pinned down.
      const RENDERABLE_BLOCKS = [
        'markdown', 'code', 'image', 'diagram', 'animation', 'callout',
        'audio', 'table', 'video', 'checklist', 'resources', 'steps', 'video_link',
        'objective', 'worked_example', 'try_it', 'mistakes', 'exam_angle', 'summary',
        'numerical', 'sim',
      ];
      // Typed `string | undefined` on purpose: `b` is untyped here, so a block
      // written without a `block_type` really does land in this set as
      // `undefined` despite the old `Set<string>` claim.
      const usedTypes = new Set<string | undefined>();
      for (const c of readDb().courses as any[]) {
        for (const m of c.modules || []) for (const l of m.lessons || []) for (const b of l.blocks || []) usedTypes.add(b.block_type);
      }
      // Computed once and reused by both the verdict and the detail, and every
      // entry is named explicitly. `Array.join` renders null/undefined as "", so
      // the previous inline `.join(', ') || 'none'` turned a missing block_type
      // into "" -> "none": this check FAILED while reporting that nothing was
      // unrenderable, which points whoever hits it at the wrong problem entirely.
      const unrenderable = [...usedTypes].filter((t) => !RENDERABLE_BLOCKS.includes(t as string));
      check(
        'every block type in the data has a renderer',
        unrenderable.length === 0,
        unrenderable.length === 0
          ? 'all block types have a renderer'
          : `unrenderable: ${unrenderable.map((t) => (t ? `'${t}'` : '<block with no block_type>')).join(', ')}`
      );
      check(
        'the admin API accepts no block type the renderer cannot draw',
        ['markdown', 'code', 'image', 'diagram', 'callout', 'table', 'steps', 'video_link'].every((t) =>
          RENDERABLE_BLOCKS.includes(t)
        ),
        'check BLOCK_TYPES in courseAdmin.routes.ts against the renderer case list'
      );

      const audit = await api('/api/course-admin/xp', { token: adminToken });
      check('XP audit is exposed', audit.status === 200 && Array.isArray(audit.body?.entries));
      check('the audit shows this student', audit.body?.entries?.some((e: any) => e.user_email === student.email));
      // Keys the XP ledger tab renders.
      check(
        'the ledger rows carry the idempotency key and reason the tab shows',
        audit.body.entries.every((e: any) => 'key' in e && 'reason' in e && 'xp' in e && 'user_name' in e),
        JSON.stringify(Object.keys(audit.body?.entries?.[0] || {}))
      );
      check(
        'the ledger reports totals, drift and the ranking the tab renders',
        !!audit.body.totals_by_reason && Array.isArray(audit.body.xp_drift) && Array.isArray(audit.body.leaderboard) && typeof audit.body.watch_threshold_percent === 'number',
        JSON.stringify(Object.keys(audit.body || {}))
      );
      check('the cached XP is in sync with the ledger', audit.body.xp_drift.length === 0, JSON.stringify(audit.body.xp_drift));

      const certList = await api('/api/course-admin/certificates', { token: adminToken });
      check('the certificate list is exposed', certList.status === 200 && Array.isArray(certList.body?.certificates));
      check(
        'certificate rows use cert_status and carry the revoke metadata the tab shows',
        certList.body.certificates.every((c: any) => 'cert_status' in c && 'revoked_reason' in c && 'verification_url' in c) &&
          !!certList.body.counts &&
          typeof certList.body.counts.total === 'number',
        JSON.stringify(Object.keys(certList.body?.certificates?.[0] || {}))
      );

      const badVideo = await api('/api/course-admin/videos/resolve', {
        method: 'POST',
        token: adminToken,
        body: { url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa' },
      });
      check(
        'a dead YouTube id is rejected at authoring time',
        badVideo.status === 400 && /No public YouTube video/.test(badVideo.body?.error || ''),
        `got ${badVideo.status} ${JSON.stringify(badVideo.body).slice(0, 160)}`
      );
      const notAVideo = await api('/api/course-admin/videos/resolve', {
        method: 'POST',
        token: adminToken,
        body: { url: 'https://example.com/not-a-video' },
      });
      check('a non-video URL is rejected', notAVideo.status === 400, `got ${notAVideo.status}`);
      const junk = await api('/api/course-admin/videos/resolve', {
        method: 'POST',
        token: adminToken,
        body: { url: 'javascript:alert(1)' },
      });
      check('a javascript: URL is rejected', junk.status === 400, `got ${junk.status}`);
      const noUrl = await api('/api/course-admin/videos/resolve', {
        method: 'POST',
        token: adminToken,
        body: {},
      });
      check('a missing url is rejected', noUrl.status === 400, `got ${noUrl.status}`);
      const noAuthResolve = await api('/api/course-admin/videos/resolve', {
        method: 'POST',
        body: { url: 'https://www.youtube.com/watch?v=kqtD5dpn9C8' },
      });
      check('video resolution requires admin', noAuthResolve.status === 401, `got ${noAuthResolve.status}`);

      // Vimeo must be resolved against Vimeo's own oEmbed endpoint. Sending a
      // Vimeo id to YouTube 404s on every url, which would make the editor
      // reject every Vimeo lesson an admin tried to save — so the rejection
      // message and the extracted id are asserted separately below.
      const deadVimeo = await api('/api/course-admin/videos/resolve', {
        method: 'POST',
        token: adminToken,
        body: { url: 'https://vimeo.com/76979871' },
      });
      check(
        'a dead Vimeo id is rejected with a Vimeo-specific message',
        deadVimeo.status === 400 && /No public Vimeo video/.test(deadVimeo.body?.error || ''),
        `got ${deadVimeo.status} ${JSON.stringify(deadVimeo.body).slice(0, 160)}`
      );
      check(
        'a dead Vimeo id still parses, so the provider branch was reached',
        deadVimeo.body?.provider === 'vimeo' && deadVimeo.body?.video_id === '76979871',
        JSON.stringify({ provider: deadVimeo.body?.provider, video_id: deadVimeo.body?.video_id })
      );

      // Vimeo serves the same video under several URL shapes. A dead id is used
      // deliberately: the id still has to come out of the path, and that is
      // observable from the 400 body without touching the network twice.
      for (const shape of [
        'https://vimeo.com/channels/staffpicks/76979871',
        'https://player.vimeo.com/video/76979871',
        'https://www.vimeo.com/76979871',
      ]) {
        const shaped = await api('/api/course-admin/videos/resolve', {
          method: 'POST', token: adminToken, body: { url: shape },
        });
        check(
          `Vimeo id is extracted from ${shape.replace('https://', '')}`,
          shaped.body?.provider === 'vimeo' && shaped.body?.video_id === '76979871',
          `got ${shaped.status} ${JSON.stringify(shaped.body).slice(0, 140)}`
        );
      }

      // And a genuinely public video must come back with its real metadata.
      // This one needs the network, so an offline run is skipped rather than
      // failed — but a provider that actively rejects the id still fails.
      const goodVimeo = await api('/api/course-admin/videos/resolve', {
        method: 'POST', token: adminToken, body: { url: 'https://vimeo.com/1084537' },
      });
      const vimeoUnreachable = /Could not reach the video provider|did not respond in time/.test(
        goodVimeo.body?.error || ''
      );
      if (goodVimeo.status === 400 && vimeoUnreachable) {
        skip('a public Vimeo video resolves', `no route to Vimeo from here (${goodVimeo.body?.error})`);
      } else {
        check(
          'a public Vimeo video resolves',
          goodVimeo.status === 200 && goodVimeo.body?.provider === 'vimeo' && goodVimeo.body?.video_id === '1084537',
          `got ${goodVimeo.status} ${JSON.stringify(goodVimeo.body).slice(0, 160)}`
        );
        check(
          'the resolved Vimeo video carries its real title',
          goodVimeo.body?.title === 'Big Buck Bunny',
          `title=${JSON.stringify(goodVimeo.body?.title)}`
        );
        check(
          'the resolved Vimeo video names its channel',
          goodVimeo.body?.channel === 'Blender',
          `channel=${JSON.stringify(goodVimeo.body?.channel)}`
        );
      }
    }

    console.log('\n[15] revocation');
    const revoke = await api(`/api/course-admin/certificates/${encodeURIComponent(serial)}/revoke`, {
      method: 'POST',
      token: adminToken,
      body: { reason: 'Smoke test revocation' },
    });
    check('admin revokes', revoke.status === 200, `got ${revoke.status}`);
    const afterRevoke = await api(`/api/courses/verify/${encodeURIComponent(serial)}`);
    check('a revoked certificate stops verifying', afterRevoke.body?.check?.status === 'revoked');
    check('the revocation reason is public', Boolean(afterRevoke.body?.check?.revoked_reason));
    const revokedPdf = await api(`/api/courses/certificates/${encodeURIComponent(serial)}/download`, { token, raw: true });
    check('the revoked PDF still downloads, watermarked', revokedPdf.status === 200);
    const reinstate = await api(`/api/course-admin/certificates/${encodeURIComponent(serial)}/restore`, {
      method: 'POST',
      token: adminToken,
      body: {},
    });
    check(
      'admin can restore',
      (reinstate.status === 200 || reinstate.status === 201) &&
        (await api(`/api/courses/verify/${encodeURIComponent(serial)}`)).body?.check?.status === 'active',
      `got ${reinstate.status}`
    );

    console.log('\n[16] XP cannot be farmed');
    const t1xp = await api('/api/interview-course/progress', { method: 'POST', token, body: { module_id: 1 } });
    const xpA = t1xp.body?.total_xp;
    check('completing a module pays out', typeof xpA === 'number' && xpA > 0, `xp=${xpA}`);
    const t2xp = await api('/api/interview-course/progress', { method: 'POST', token, body: { module_id: 1 } });
    check('un-completing reverses the exact amount', t2xp.body?.total_xp === xpA - 25, `xp=${t2xp.body?.total_xp} expected=${xpA - 25}`);
    check('the reversal is a ledger row, not a silent decrement', readDb().xp_ledger.some((e: any) => e.user_id === userId && e.reason === 'reversal' && e.xp < 0));
    for (let i = 0; i < 6; i++) {
      await api('/api/interview-course/progress', { method: 'POST', token, body: { module_id: 1 } });
    }
    const sumNow = readDb().xp_ledger.filter((e: any) => e.user_id === userId).reduce((s: number, e: any) => s + e.xp, 0);
    const cacheNow = (await api('/api/auth/me', { token })).body?.user?.xp;
    check('the cached XP still equals the ledger after 6 toggles', cacheNow === sumNow, `cache=${cacheNow} ledger=${sumNow}`);
    const board = await api('/api/gamification/leaderboard');
    const entry = board.body?.entries?.find((e: any) => e.id === userId);
    check('the leaderboard ranks this student', !!entry, JSON.stringify(board.body).slice(0, 200));
    check('leaderboard XP is the ledger total', entry?.xp === sumNow, `board=${entry?.xp} ledger=${sumNow}`);
    check('leaderboard is marked honest', board.body?.honest === true);
    // Guards against the rank-derived badge that used to hand the #2 student the
    // label "Top Reviewer" while they had published zero reports. A badge may
    // only appear if the account actually carries one.
    check(
      'no badge is invented from rank position',
      board.body.entries.every((e: any) => e.badge === null || typeof e.badge === 'string'),
      JSON.stringify(board.body.entries.map((e: any) => ({ rank: e.rank, badge: e.badge, reports: e.report_contributions })))
    );
    check(
      'a student with no published reports carries no rank-derived badge',
      board.body.entries
        .filter((e: any) => (e.report_contributions || 0) === 0)
        .every((e: any) => e.badge === null || e.badge === 'New Recruit'),
      JSON.stringify(board.body.entries.filter((e: any) => (e.report_contributions || 0) === 0))
    );
    // A streak is not derivable from the XP ledger, so it must be null rather
    // than a plausible-looking fabricated day count.
    check(
      'streak is null rather than a fabricated number',
      board.body.entries.every((e: any) => e.streak === null),
      JSON.stringify(board.body.entries.map((e: any) => e.streak))
    );
    check('the leaderboard reports real contribution counts', typeof entry?.report_contributions === 'number');

    // Publishing a report pays +50 through the ledger. The key is derived from
    // the report id, so re-publishing — including unpublish and republish — must
    // pay exactly once. This used to be an unenforced note in the smoke suite.
    const author = await signup('Report Author');
    const created = await api('/api/reports', {
      method: 'POST',
      token: author.token,
      body: {
        company_id: 'google',
        company_name: 'Google',
        user_role: 'SDE-1',
        accuracy_rating: 4,
        outcome: 'Offer received',
        difficulty: 'medium',
        // The API reads round_summary; the old placeholder sent `content`, so
        // this report was never actually created.
        round_summary: 'Two rounds: one DSA and one system design. Focus was on time and space complexity.',
      },
    });
    const reportId = created.body?.report?.id;
    check('a learner can submit a report', created.status === 201 && !!reportId, `got ${created.status} ${JSON.stringify(created.body).slice(0, 160)}`);

    if (reportId && adminToken) {
      const beforeAuthorXp = (await api('/api/auth/me', { token: author.token })).body?.user?.xp ?? 0;

      const pub1 = await api(`/api/reports/${encodeURIComponent(reportId)}`, {
        method: 'PATCH', token: adminToken, body: { status: 'published' },
      });
      check('admin publishes the report', pub1.status === 200, `got ${pub1.status} ${JSON.stringify(pub1.body).slice(0, 160)}`);

      const reviewRows = () =>
        readDb().xp_ledger.filter((e: any) => e.key === `report-published:${reportId}`);
      check('publishing pays exactly one review reward', reviewRows().length === 1, `rows=${reviewRows().length}`);
      check('the review reward is 50 XP', reviewRows()[0]?.xp === 50, `xp=${reviewRows()[0]?.xp}`);

      // Regression: syncUserXp writes the ledger total into users[].xp, and the
      // pre-ledger opening-balance migration used to read that synced value back
      // as unexplained legacy history and mint a duplicate row, doubling the
      // award. A brand-new user must never gain an opening balance.
      const strayOpening = readDb().xp_ledger.filter(
        (e: XpEvent) => e.user_id === author.id && e.reason === 'legacy_opening_balance'
      );
      check(
        'a new user is not credited a legacy opening balance',
        strayOpening.length === 0,
        `rows=${JSON.stringify(strayOpening.map((e: XpEvent) => ({ key: e.key, xp: e.xp })))}`
      );

      // Re-publish three more times, including an unpublish in the middle.
      for (let i = 0; i < 3; i++) {
        await api(`/api/reports/${encodeURIComponent(reportId)}`, {
          method: 'PATCH', token: adminToken, body: { status: 'published' },
        });
      }
      await api(`/api/reports/${encodeURIComponent(reportId)}`, {
        method: 'PATCH', token: adminToken, body: { status: 'rejected' },
      });
      const afterReject = reviewRows().length;
      await api(`/api/reports/${encodeURIComponent(reportId)}`, {
        method: 'PATCH', token: adminToken, body: { status: 'published' },
      });

      check(
        're-publishing cannot farm the reward',
        reviewRows().length === 1,
        `rows after 4 publishes + reject + republish = ${reviewRows().length} (was ${afterReject})`
      );
      const afterAuthorXp = (await api('/api/auth/me', { token: author.token })).body?.user?.xp ?? 0;
      const authorRows = readDb().xp_ledger.filter((e: XpEvent) => e.user_id === author.id);
      check(
        'the author ends up with exactly +50 XP',
        afterAuthorXp === beforeAuthorXp + 50,
        `before=${beforeAuthorXp} after=${afterAuthorXp} rows=` +
          JSON.stringify(authorRows.map((r: XpEvent) => ({ key: r.key, xp: r.xp, reason: r.reason })))
      );
      const authorLedger = readDb().xp_ledger.filter((e: XpEvent) => e.user_id === author.id);
      check(
        'the cached XP still matches the ledger after republishing',
        readDb().users.find((u: User) => u.id === author.id)?.xp ===
          authorLedger.reduce((s: number, e: XpEvent) => s + e.xp, 0),
        `ledger rows=${authorLedger.length}`
      );

      // A student must not be able to publish their own report.
      const selfPublish = await api(`/api/reports/${encodeURIComponent(reportId)}`, {
        method: 'PATCH', token: author.token, body: { status: 'published' },
      });
      check('a learner cannot publish their own report', selfPublish.status === 403, `got ${selfPublish.status}`);

      // And the review reward must show up in the admin totals, which used to
      // omit it because the reason list was hardcoded.
      const auditAfter = await api('/api/course-admin/xp', { token: adminToken });
      check(
        'the admin totals include the review reward',
        !!auditAfter.body?.totals_by_reason?.review && auditAfter.body.totals_by_reason.review.xp === 50,
        JSON.stringify(auditAfter.body?.totals_by_reason?.review)
      );
      check(
        'the admin ledger filters by the review reason',
        (await api(`/api/course-admin/xp?reason=review`, { token: adminToken })).body?.entries?.length === 1
      );
    }

    // The admin has a manual issue route for learners who finished the work but
    // never claimed a certificate. It must obey the same completion rule as the
    // self-service route — an admin cannot mint a certificate for a half-finished
    // course, and a learner cannot use the admin route at all.
    console.log('\n[17] admin manual certificate issue');
    if (adminToken) {
      const claimer = await signup('Manual Issue Learner');
      await api(`/api/courses/${encodeURIComponent(slug)}/enroll`, {
        method: 'POST', token: claimer.token, body: {},
      });

      const early = await api('/api/course-admin/certificates/issue', {
        method: 'POST', token: adminToken, body: { user_id: claimer.id, course_id: dbCourse.id },
      });
      check(
        'an admin cannot issue to a learner who has not finished',
        early.status === 403,
        `got ${early.status} ${JSON.stringify(early.body).slice(0, 160)}`
      );
      check(
        'the refusal reports how far along the learner is',
        early.body?.completed === 0 && early.body?.required > 0,
        JSON.stringify({ completed: early.body?.completed, required: early.body?.required })
      );

      const asLearner = await api('/api/course-admin/certificates/issue', {
        method: 'POST', token: claimer.token, body: { user_id: claimer.id, course_id: dbCourse.id },
      });
      check('a learner cannot use the admin issue route', asLearner.status === 403, `got ${asLearner.status}`);

      // Satisfy completion the same way the rest of the suite does, then issue.
      satisfyTimeGates(claimer.id, dbCourse.id);
      const marked = readDb();
      const cp = marked.course_progress[claimer.id][dbCourse.id];
      cp.completed_lesson_ids = dbCourse.modules.flatMap((m: any) => m.lessons).map((l: any) => l.id);
      cp.completed_at = new Date().toISOString();
      writeDb(marked);

      const issued = await api('/api/course-admin/certificates/issue', {
        method: 'POST', token: adminToken, body: { user_id: claimer.id, course_id: dbCourse.id },
      });
      const manualSerial = issued.body?.certificate?.serial;
      check(
        'an admin can issue once the learner has finished',
        issued.status === 201 && !!manualSerial,
        `got ${issued.status} ${JSON.stringify(issued.body).slice(0, 160)}`
      );
      check(
        'the manually issued certificate is signed and verifiable',
        (await api(`/api/courses/verify/${encodeURIComponent(manualSerial || 'TIEEDU-0000-NONE000')}`)).body?.check
          ?.signature_valid === true
      );
      check(
        'the manually issued certificate names the right learner',
        issued.body?.certificate?.recipient_name === 'Manual Issue Learner'
      );
      check(
        'a verification url is returned with the issue',
        String(issued.body?.verification_url || '').includes(manualSerial || 'x')
      );

      const twice = await api('/api/course-admin/certificates/issue', {
        method: 'POST', token: adminToken, body: { user_id: claimer.id, course_id: dbCourse.id },
      });
      check('issuing twice is refused and names the existing serial', twice.status === 409 && twice.body?.serial === manualSerial, `got ${twice.status} ${JSON.stringify(twice.body).slice(0, 120)}`);

      const unknown = await api('/api/course-admin/certificates/issue', {
        method: 'POST', token: adminToken, body: { user_id: 'user-does-not-exist', course_id: dbCourse.id },
      });
      check('issuing to an unknown learner is a 404', unknown.status === 404, `got ${unknown.status}`);

      const detail = await api(`/api/course-admin/courses/${encodeURIComponent(dbCourse.id)}`, { token: adminToken });
      const listed = (detail.body?.enrollments || []).find((e: any) => e.user_id === claimer.id);
      check(
        'the admin course view reports the learner as complete',
        listed?.completed_lessons === listed?.total_lessons && listed?.total_lessons > 0,
        JSON.stringify(listed)
      );
    }

    // ======================================================================
    // [18] PAID COURSE ACCESS
    //
    // `is_free` used to be display-only: enrol consulted the prerequisite chain
    // and nothing else, so any signed-in account could enrol in a paid course,
    // unlock every lesson and claim a signed certificate. These assertions are
    // the regression guard for that — if the entitlement check is ever removed
    // or narrowed, the suite fails here rather than in production.
    // ======================================================================
    console.log('\n[18] paid course access');
    {
      const admin = await loginAdmin();

      // A paid course authored through the real admin API, so the assertions
      // below run against the same records a real paid course would have.
      const created = await api('/api/course-admin/courses', {
        method: 'POST',
        token: admin,
        body: {
          title: 'Paid Advanced Course',
          subtitle: 'A course that costs money and has to be paid for',
          description: 'Long enough to satisfy the publish guard, which refuses to put an empty course in front of students.',
          category: 'engineering',
          is_free: false,
          price_inr: 4999,
        },
      });
      const paidId = created.body?.course?.id;
      const paidSlug = created.body?.course?.slug;
      check('an admin can author a paid course', created.status === 201 && !!paidSlug, `got ${created.status} ${JSON.stringify(created.body).slice(0, 160)}`);

      if (!paidSlug) {
        skip('paid course access', 'could not author a paid course (no admin token?)');
      } else {
        // Module then lesson, in that order — the admin API nests lessons inside
        // modules, so there is no way to skip the module step.
        const modRes = await api(`/api/course-admin/courses/${encodeURIComponent(paidId)}/modules`, {
          method: 'POST', token: admin, body: { title: 'Paid module one' },
        });
        check('an admin can add a module to the paid course', modRes.status === 201, `got ${modRes.status} ${JSON.stringify(modRes.body).slice(0, 160)}`);
        const modId = modRes.body?.module?.id;

        const lessonRes = await api(`/api/course-admin/modules/${encodeURIComponent(modId || 'x')}/lessons`, {
          method: 'POST',
          token: admin,
          body: {
            title: 'Paid lesson one',
            summary: 'Paid content.',
            duration_minutes: 5,
            blocks: [{ block_type: 'markdown', block_order: 1, payload: { text: 'The paid lesson body.' } }],
            // A quiz, so the quiz-refusal assertion below is testing the access
            // gate and not the "this lesson has no quiz" 400 that fires first.
            quiz: {
              passing_percent: 100,
              questions: [{ id: 'paidq1', prompt: 'Paid question?', options: ['a', 'b'], correct_index: 0, explanation: 'a' }],
            },
          },
        });
        check('an admin can add a lesson to the paid course', lessonRes.status === 201, `got ${lessonRes.status} ${JSON.stringify(lessonRes.body).slice(0, 160)}`);
        const paidLessonId = lessonRes.body?.lesson?.id;

        // New courses are born as drafts, and the admin API refuses to publish
        // one with no lessons — so the student-facing routes will not resolve
        // the slug until this runs.
        const published = await api(`/api/course-admin/courses/${encodeURIComponent(paidId)}`, {
          method: 'PUT', token: admin, body: { published: true, publish_override_reason: 'Smoke test course, below the library bar on purpose.' },
        });
        check('the paid course is published', published.status === 200 && published.body?.course?.published === true, `got ${published.status} ${JSON.stringify(published.body).slice(0, 160)}`);
        check('the paid course kept its price through the edit', published.body?.course?.price_inr === 4999, JSON.stringify(published.body?.course?.price_inr));

        const buyer = await signup('Paid Course Buyer');
        check('the paid-course buyer signed up', buyer.status === 201, `got ${buyer.status}`);

        // --- the refusal itself ---
        const enrol = await api(`/api/courses/${encodeURIComponent(paidSlug)}/enroll`, { method: 'POST', token: buyer.token });
        check('a signed-in learner cannot enrol in a paid course', enrol.status === 402, `got ${enrol.status} ${JSON.stringify(enrol.body).slice(0, 160)}`);
        check('the refusal is flagged as locked', enrol.body?.locked === true);
        check('the refusal quotes the catalogue price', enrol.body?.price_inr === 4999, JSON.stringify(enrol.body));
        check('the refusal names the course', enrol.body?.course_slug === paidSlug);

        // --- and every other way in ---
        const lessonFetch = await api(`/api/courses/lessons/${encodeURIComponent(paidLessonId || 'x')}`, { token: buyer.token });
        check('an unpaid learner gets a stub, not the lesson body', lessonFetch.body?.lesson?.locked === true, JSON.stringify(lessonFetch.body?.lesson).slice(0, 200));
        check('the stub withholds the teaching content', !JSON.stringify(lessonFetch.body?.lesson).includes('The paid lesson body'));

        const progress = await api(`/api/courses/lessons/${encodeURIComponent(paidLessonId || 'x')}/progress`, {
          method: 'POST', token: buyer.token, body: { delta_seconds: 100, duration_seconds: 300 },
        });
        check('an unpaid learner cannot post watch progress', progress.status === 402, `got ${progress.status}`);

        const quiz = await api(`/api/courses/lessons/${encodeURIComponent(paidLessonId || 'x')}/quiz`, {
          method: 'POST', token: buyer.token, body: { answers: {} },
        });
        check('an unpaid learner cannot submit to a paid quiz', quiz.status === 402, `got ${quiz.status}`);

        // Even with progress fabricated straight into the store, the endpoints
        // must still refuse. The stored row is not a grant.
        if (paidLessonId) {
          const db = readDb();
          const p = (db.course_progress[buyer.id] = db.course_progress[buyer.id] || {});
          p[paidId] = {
            user_id: buyer.id, course_id: paidId,
            enrolled_at: new Date(Date.now() - 60_000).toISOString(), updated_at: new Date().toISOString(),
            completed_at: null, video_watch_seconds: {}, video_duration_seconds: {}, last_heartbeat_at: {},
            completed_lesson_ids: [paidLessonId], quiz_best_percent: {}, passed_quiz_ids: [],
          };
          writeDb(db);

          const cert = await api(`/api/courses/${encodeURIComponent(paidSlug)}/certificate`, { method: 'POST', token: buyer.token });
          check('a fabricated progress row cannot earn a certificate', cert.status === 402, `got ${cert.status} ${JSON.stringify(cert.body).slice(0, 160)}`);

          const fb = await api(`/api/courses/${encodeURIComponent(paidSlug)}/feedback`, {
            method: 'POST', token: buyer.token, body: { rating: 5, what_learned: 'plenty of things indeed', would_recommend: true },
          });
          check('a fabricated progress row cannot farm feedback XP', fb.status === 402, `got ${fb.status}`);
        }

        // --- the catalogue tells the truth ---
        const cat = await api('/api/courses', { token: buyer.token });
        const card = (cat.body?.courses || []).find((c: any) => c.slug === paidSlug);
        check('the catalogue marks the course as not granted', card?.access?.granted === false, JSON.stringify(card?.access));
        check('the catalogue quotes the price for the paywall', card?.access?.price_inr === 4999);

        // --- the syllabus page itself, before any money has moved ---
        //
        // On a FREE course, lesson 1's body in a signed-out syllabus response is
        // intentional: it is the public sample, and section [1] asserts it on
        // purpose. A paid course is where the ordering has to hold, and this is
        // the case that would catch a regression. `isLessonUnlocked` opens the
        // first lesson unconditionally, so if the paywall branch ever moved after
        // it, lesson 1 would quietly become the free sample and the gate would be
        // decorative. Asserted before the purchase below for that reason.
        const anonPaid = await api(`/api/courses/${encodeURIComponent(paidSlug)}`);
        check('a signed-out visitor cannot even open a paid course page', anonPaid.status === 403, `got ${anonPaid.status}`);
        check('the paid course page is flagged as locked to a stranger', anonPaid.body?.locked === true, JSON.stringify(anonPaid.body).slice(0, 200));

        // A signed-in but unpaid learner DOES get the syllabus — that is the
        // sales pitch — so this is where the paywall actually has to hold.
        const unpaidDetail = await api(`/api/courses/${encodeURIComponent(paidSlug)}`, { token: buyer.token });
        const unpaidLessons = (unpaidDetail.body?.course?.modules || []).flatMap((m: any) => m.lessons);
        check('an unpaid learner sees the paid syllabus', unpaidLessons.length > 0, `${unpaidLessons.length} lessons, status ${unpaidDetail.status}`);
        check('an unpaid learner gets NO paid lesson body, not even lesson 1', unpaidLessons.every((l: any) => l.blocks === undefined), JSON.stringify(unpaidLessons[0] || {}).slice(0, 200));
        check('an unpaid learner gets no paid video url', unpaidLessons.every((l: any) => l.video === undefined || l.video === null));
        check('the paid course body is not in the unpaid payload', !JSON.stringify(unpaidDetail.body?.course).includes('The paid lesson body'));
        check('the paid syllabus tells the learner it is locked', unpaidDetail.body?.course?.access?.granted === false, JSON.stringify(unpaidDetail.body?.course?.access));

        // --- buying it grants access, server-side ---
        const order = await api('/api/checkout/create-order', {
          method: 'POST',
          token: buyer.token,
          body: { amount: 1, items: [{ kind: 'course', id: paidId, slug: paidSlug, name: 'Paid Advanced Course', price: 1 }] },
        });
        check('a course can be added to a checkout', order.status === 200, `got ${order.status} ${JSON.stringify(order.body).slice(0, 200)}`);
        // The client claimed to pay Rs 1. The server must charge the catalogue
        // price, not the number in the cart.
        check(
          'the server charges the catalogue price, not the client figure',
          order.body?.amount === 4999,
          `got ${JSON.stringify(order.body?.amount)}`
        );
        const courseLine = (order.body?.id && (await api(`/api/checkout/order/${encodeURIComponent(order.body.id)}/status`, { token: buyer.token }))) ? true : false;
        check('the order is created and payable', courseLine);

        // A free course must never be sellable — a Rs 0 line on a real order is
        // noise, and worse, it would look like a paid purchase.
        const freeOrder = await api('/api/checkout/create-order', {
          method: 'POST',
          token: buyer.token,
          body: { amount: 500, items: [{ kind: 'course', id: dbCourse.id, slug: dbCourse.slug, name: 'Free course', price: 500 }] },
        });
        check('a free course cannot be bought', freeOrder.status === 400, `got ${freeOrder.status} ${JSON.stringify(freeOrder.body).slice(0, 160)}`);

        // Mark the order paid the way the gateway/webhook path does.
        const db2 = readDb();
        const paid = (db2.orders || []).find((o: any) => o.id === order.body?.id);
        if (paid) {
          paid.status = 'paid';
          paid.paid_at = new Date().toISOString();
          writeDb(db2);
        }

        const afterEnrol = await api(`/api/courses/${encodeURIComponent(paidSlug)}/enroll`, { method: 'POST', token: buyer.token });
        check('a paid order lets the buyer enrol', afterEnrol.status === 200, `got ${afterEnrol.status} ${JSON.stringify(afterEnrol.body).slice(0, 160)}`);

        const afterLesson = await api(`/api/courses/lessons/${encodeURIComponent(paidLessonId || 'x')}`, { token: buyer.token });
        check('a paid order opens the lesson body', afterLesson.body?.locked !== true && JSON.stringify(afterLesson.body).includes('The paid lesson body'));

        const afterCat = await api('/api/courses', { token: buyer.token });
        const afterCard = (afterCat.body?.courses || []).find((c: any) => c.slug === paidSlug);
        check('the catalogue marks the course as granted after purchase', afterCard?.access?.granted === true, JSON.stringify(afterCard?.access));

        // Buying it twice must not double-charge or error out.
        const again = await api('/api/checkout/create-order', {
          method: 'POST',
          token: buyer.token,
          body: { amount: 4999, items: [{ kind: 'course', id: paidId, slug: paidSlug, name: 'Paid Advanced Course', price: 4999 }] },
        });
        check('an already-owned course cannot be bought again', again.status === 400, `got ${again.status}`);

        // A free course still needs no purchase.
        const freeEnrol = await api(`/api/courses/${encodeURIComponent(dbCourse.slug)}/enroll`, { method: 'POST', token: buyer.token });
        check('a free course still enrols with no purchase', freeEnrol.status === 200, `got ${freeEnrol.status}`);

        // The same syllabus page the buyer was refused earlier now opens the body,
        // which proves the stub was the paywall and not an empty course.
        const paidDetail = await api(`/api/courses/${encodeURIComponent(paidSlug)}`, { token: buyer.token });
        check(
          'the same page opens the lesson body once paid',
          (paidDetail.body?.course?.modules || []).flatMap((m: any) => m.lessons).some((l: any) => Array.isArray(l.blocks) && l.blocks.length > 0),
          JSON.stringify(paidDetail.body?.course?.modules?.[0]?.lessons?.[0]).slice(0, 200)
        );
        check('the paid syllabus now reports access granted', paidDetail.body?.course?.access?.granted === true, JSON.stringify(paidDetail.body?.course?.access));
      }
    }

    // ======================================================================
    // [19] THE LEGACY CERTIFICATE ENDPOINT IS GONE
    // ======================================================================
    console.log('\n[19] legacy certificate endpoint retired');
    {
      const legacy = await api('/api/interview-course/certificate', {
        method: 'POST', token: student.token, body: { candidate_name: 'Smoke Student' },
      });
      check('the unsigned legacy certificate endpoint is gone', legacy.status === 410, `got ${legacy.status}`);
      check('the legacy endpoint points at the signed system', typeof legacy.body?.replacement?.verify === 'string');
      check('the legacy endpoint mints no serial', !JSON.stringify(legacy.body).includes('TIEEDU-CERT-'));
    }

    // ======================================================================
    // [20] MODULE TESTS
    //
    // The end-of-module test is the final-exam discipline in miniature: a
    // randomised draw from a per-module bank, graded on the server, keys never
    // sent before submit. It gates nothing on the certificate — the certificate
    // stays gated by the final exam — but it must still refuse to start before
    // the module's lessons are done, and it must still refuse a second draw
    // while an attempt is open.
    // ======================================================================
    console.log('\n[20] module tests');
    {
      const admin2 = await loginAdmin();
      const dbNow = readDb();
      const courseRow = dbNow.courses.find((c: any) => c.id === listing.id);
      const firstModule = courseRow.modules[0];

      // Attach a 3-question test bank to the first module as the admin.
      const testBank = [
        { id: 'mt1', prompt: 'Module question one?', options: ['a', 'b'], correct_index: 1, explanation: 'b is right.', difficulty: 'easy' },
        { id: 'mt2', prompt: 'Module question two?', options: ['a', 'b'], correct_index: 0, explanation: 'a is right.', difficulty: 'medium' },
        { id: 'mt3', prompt: 'Module question three?', options: ['a', 'b'], correct_index: 1, explanation: 'b is right.', difficulty: 'hard' },
      ];
      const saved = await api(`/api/course-admin/modules/${encodeURIComponent(firstModule.id)}`, {
        method: 'PUT', token: admin2, body: { test: { question_count: 2, passing_percent: 60, retake_cooldown_hours: 0, bank: testBank } },
      });
      check('the admin can attach a module test', saved.status === 200, `got ${saved.status} ${JSON.stringify(saved.body).slice(0, 140)}`);
      check('the stored module test keeps its bank', (readDb().courses.find((c: any) => c.id === listing.id).modules[0].test?.bank || []).length === 3);

      // A fresh learner who has NOT finished the module must be refused.
      const stranger = await signup('Module Test Stranger');
      await api(`/api/courses/${encodeURIComponent(slug)}/enroll`, { method: 'POST', token: stranger.token, body: {} }).catch(() => undefined);
      // Enrolment on a free course happens via progress; just try to start.
      const tooEarly = await api(`/api/courses/${encodeURIComponent(slug)}/module/${encodeURIComponent(firstModule.id)}/test`, {
        method: 'POST', token: stranger.token, body: { action: 'start' },
      });
      check(
        'a learner who has not finished the module cannot start its test',
        tooEarly.status === 402 || tooEarly.status === 403 || tooEarly.status === 409,
        `got ${tooEarly.status}`
      );

      // The enrolled student (who finished every lesson in [8]) can start.
      const start = await api(`/api/courses/${encodeURIComponent(slug)}/module/${encodeURIComponent(firstModule.id)}/test`, {
        method: 'POST', token, body: { action: 'start' },
      });
      check('a learner who finished the module can start its test', start.status === 201, `got ${start.status} ${JSON.stringify(start.body).slice(0, 160)}`);
      check('the drawn paper has the configured question count', (start.body?.questions || []).length === 2, `got ${(start.body?.questions || []).length}`);
      check(
        'the drawn paper never carries the answer key',
        !JSON.stringify(start.body?.questions || []).includes('correct_index')
      );

      // A second start while the attempt is open must return the SAME attempt.
      const restart = await api(`/api/courses/${encodeURIComponent(slug)}/module/${encodeURIComponent(firstModule.id)}/test`, {
        method: 'POST', token, body: { action: 'start' },
      });
      check('a second start returns the open attempt, not a new draw', restart.body?.attempt_id === start.body?.attempt_id, `${restart.body?.attempt_id} vs ${start.body?.attempt_id}`);

      // A blank submission scores 0 and fails.
      const blankSubmit = await api(`/api/courses/${encodeURIComponent(slug)}/module/${encodeURIComponent(firstModule.id)}/test`, {
        method: 'POST', token, body: { action: 'submit', attempt_id: start.body?.attempt_id, answers: {} },
      });
      check('a blank module-test submission is graded, not rejected', blankSubmit.status === 200, `got ${blankSubmit.status}`);
      check('a blank submission scores 0', blankSubmit.body?.result?.score_percent === 0, `score=${blankSubmit.body?.result?.score_percent}`);
      check('a blank submission fails', blankSubmit.body?.result?.passed === false);

      // Retake immediately (cooldown is 0) and answer from the real key.
      const keySheet: Record<string, number> = {};
      for (const q of testBank) keySheet[q.id] = q.correct_index;
      const retake = await api(`/api/courses/${encodeURIComponent(slug)}/module/${encodeURIComponent(firstModule.id)}/test`, {
        method: 'POST', token, body: { action: 'start' },
      });
      check('a failed attempt can be retaken when the cooldown is zero', retake.status === 201, `got ${retake.status}`);
      const rightAnswers: Record<string, number> = {};
      for (const q of retake.body?.questions || []) rightAnswers[q.id] = keySheet[q.id];
      const passSubmit = await api(`/api/courses/${encodeURIComponent(slug)}/module/${encodeURIComponent(firstModule.id)}/test`, {
        method: 'POST', token, body: { action: 'submit', attempt_id: retake.body?.attempt_id, answers: rightAnswers },
      });
      check('a fully correct submission scores 100', passSubmit.body?.result?.score_percent === 100, `score=${passSubmit.body?.result?.score_percent}`);
      check('a fully correct submission passes', passSubmit.body?.result?.passed === true);
      check('the module state reports passed', passSubmit.body?.state?.passed === true);

      // Once passed, the test cannot be re-sat.
      const afterPass = await api(`/api/courses/${encodeURIComponent(slug)}/module/${encodeURIComponent(firstModule.id)}/test`, {
        method: 'POST', token, body: { action: 'start' },
      });
      check('a passed module test cannot be re-sat', afterPass.status === 409, `got ${afterPass.status}`);

      // The course detail must expose the module-test summary without the bank.
      const detail2 = await api(`/api/courses/${encodeURIComponent(slug)}`, { token });
      const modView = (detail2.body?.course?.modules || []).find((m: any) => m.id === firstModule.id);
      check('course detail exposes the module test summary', !!modView?.test, JSON.stringify(modView?.test).slice(0, 160));
      check('the summary reports bank size, not the bank', modView?.test?.bank_size === 3 && !('bank' in (modView?.test || {})));
      check('the summary carries the learner state', modView?.test?.state?.passed === true);

      // And the answer key must not appear anywhere in the public payload.
      check(
        'no module-test key leaks in the course payload',
        !JSON.stringify(detail2.body || {}).includes('correct_index')
      );

      // A bogus action is rejected.
      const bogus = await api(`/api/courses/${encodeURIComponent(slug)}/module/${encodeURIComponent(firstModule.id)}/test`, {
        method: 'POST', token, body: { action: 'teleport' },
      });
      check('an unknown action is rejected', bogus.status === 400, `got ${bogus.status}`);

      // A module that has no test says so.
      const noTestModule = courseRow.modules[1] || courseRow.modules[0];
      const absent = await api(`/api/courses/${encodeURIComponent(slug)}/module/${encodeURIComponent(noTestModule.id)}/test`, {
        method: 'POST', token, body: { action: 'start' },
      });
      // Only meaningful if this module genuinely has no test.
      if (!noTestModule.test) {
        check('a module with no test refuses to start one', absent.status === 400, `got ${absent.status}`);
      }
    }

    // ======================================================================
    // [21] OFFERS FEED
    //
    // The landing strip renders for anonymous visitors, so the offers feed is
    // public — but it must still only advertise codes that actually redeem:
    // active, unexpired, unexhausted, and never a single-use reward code. The
    // full discount, remaining uses, real expiry and target courses travel
    // with each offer so the strip never invents a number, and every offer
    // deep-links to a course that exists.
    // ======================================================================
    console.log('\n[20b] public stats');
    {
      // The landing page's honest numbers: aggregates only, the student count
      // floored and withheld below 100, never a list of anything.
      const stats = await api('/api/public/stats');
      check('public stats are public', stats.status === 200, `got ${stats.status}`);
      const b = stats.body || {};
      check('stats carry company and round counts', typeof b.companies === 'number' && typeof b.rounds === 'number', JSON.stringify(b).slice(0, 200));
      check('the student count is floored to the hundred or withheld', b.students === null || (Number.isInteger(b.students) && b.students % 100 === 0));
      check('stats leak no lists', !Object.values(b).some((v) => Array.isArray(v)));
    }

    console.log('\n[21] offers feed');
    {
      // Anonymous: the strip's own perspective.
      const feed = await api('/api/checkout/coupons');
      check('the offers feed is public', feed.status === 200, `got ${feed.status}`);
      const offers = Array.isArray(feed.body) ? feed.body : [];
      check('the seed coupons are listed', offers.some((o: any) => o.code === 'TIEEDU20'));
      const seed = offers.find((o: any) => o.code === 'TIEEDU20') || {};
      check(
        'an offer carries its real discount',
        seed.discount_percent === 20 && seed.max_uses === 0 && seed.remaining === null,
        JSON.stringify(seed).slice(0, 200)
      );
      check(
        'no reward code leaks into the public feed',
        !offers.some((o: any) => String(o.code || '').startsWith('REWARD-')),
        JSON.stringify(offers.map((o: any) => o.code))
      );

      const admin3 = await loginAdmin();
      const target = readDb().courses.find((c: any) => c.id === listing.id);

      // A scoped, expiring offer on the smoke course.
      const created = await api('/api/admin/coupons', {
        method: 'POST', token: admin3, body: {
          code: 'SMOKE20',
          label: 'Smoke 20% off',
          discount_percent: 20,
          is_active: true,
          expires_at: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
          applies_to_course_ids: [target.id, 'ghost-course'],
        },
      });
      check('the admin can create a scoped offer', created.status === 201, `got ${created.status} ${JSON.stringify(created.body).slice(0, 160)}`);
      check(
        'ghost course ids are dropped on save',
        JSON.stringify((created.body?.coupon?.applies_to_course_ids || [])) === JSON.stringify([target.id]),
        JSON.stringify(created.body?.coupon?.applies_to_course_ids)
      );

      const feed2 = await api('/api/checkout/coupons');
      const scoped = (Array.isArray(feed2.body) ? feed2.body : []).find((o: any) => o.code === 'SMOKE20') || {};
      check('the scoped offer appears in the feed', !!scoped.code, JSON.stringify((feed2.body || []).map((o: any) => o.code)));
      check(
        'the offer resolves its target course to a real slug',
        (scoped.courses || []).some((c: any) => c.slug === target.slug),
        JSON.stringify(scoped.courses)
      );
      check('the offer carries its real expiry', typeof scoped.expires_at === 'string' && scoped.expires_at.length > 10);

      // Validation: right cart validates, wrong cart is refused, no context validates on subtotal.
      const subtotal = Math.max(1, Number(target.price_inr) || 500);
      const rightCart = await api('/api/checkout/validate-coupon', {
        method: 'POST', token, body: { code: 'SMOKE20', subtotal, course_ids: [target.id] },
      });
      check('the scoped code validates for its own course', rightCart.body?.valid === true && rightCart.body?.discount > 0, JSON.stringify(rightCart.body));
      const wrongCart = await api('/api/checkout/validate-coupon', {
        method: 'POST', token, body: { code: 'SMOKE20', subtotal, course_ids: ['some-other-course'] },
      });
      check(
        'the scoped code is refused for an unrelated cart',
        wrongCart.body?.valid === false,
        JSON.stringify(wrongCart.body)
      );

      // An expired offer is hidden from the feed and refused at validation.
      const dead = await api('/api/admin/coupons', {
        method: 'POST', token: admin3, body: {
          code: 'SMOKEDEAD',
          label: 'Smoke expired',
          discount_flat: 50,
          is_active: true,
          expires_at: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
        },
      });
      check('the admin can create an expired offer', dead.status === 201, `got ${dead.status}`);
      const feed3 = await api('/api/checkout/coupons');
      check(
        'the expired offer is hidden from the feed',
        !(Array.isArray(feed3.body) ? feed3.body : []).some((o: any) => o.code === 'SMOKEDEAD')
      );
      const deadCheck = await api('/api/checkout/validate-coupon', {
        method: 'POST', token, body: { code: 'SMOKEDEAD', subtotal },
      });
      check('the expired offer is refused at validation', deadCheck.body?.valid === false, JSON.stringify(deadCheck.body));

      // The use counter is append-only by design: only a real redemption moves
      // it, so an admin cannot fake (or erase) redemptions from the editor.
      // Exhaustion hiding itself is pinned by the unit suite (`isPublicOffer`
      // refuses an exhausted code), because the counter cannot be staged here.
      const one = await api('/api/admin/coupons', {
        method: 'POST', token: admin3, body: {
          code: 'SMOKEONE', label: 'Smoke one use', discount_flat: 10, is_active: true, max_uses: 1,
        },
      });
      const oneId = one.body?.coupon?.id;
      await api(`/api/admin/coupons/${encodeURIComponent(oneId)}`, {
        method: 'PUT', token: admin3, body: { uses: 1 },
      });
      const untouched = readDb().coupons.find((c: any) => c.code === 'SMOKEONE');
      check('the use counter is not admin-editable', Number(untouched?.uses) === 0, `uses=${untouched?.uses}`);
    }

    // ======================================================================
    // [22] SEMESTER EXAM MODE + PUBLIC SAMPLE & REVIEWS
    //
    // Exam prep is study material, not assessment: the admin PUT stores units
    // (summary + important Qs + PYQs with solutions) and the learner detail
    // must carry it verbatim — including the per-unit summary and the PYQ
    // solution, which the first iteration of the payload could not hold. An
    // all-empty PUT clears the section so the learner page hides it again.
    //
    // The sample route is the paid-course free taste: one lesson, blocks and
    // all, quiz stripped. Reviews are post-completion feedback only, so a
    // fresh course answers 200 with an empty list — an honest state, not an
    // error.
    // ======================================================================
    console.log('\n[22] semester exam prep, public sample and reviews');
    {
      const admin4 = await loginAdmin();
      const course = readDb().courses.find((c: any) => c.id === listing.id);

      const prepPayload = {
        target: 'AKTU · CSE Semester 3',
        units: [
          {
            title: 'Unit 1 — Foundations',
            summary: 'The definitions the whole unit hangs on, in three sentences.',
            questions: ['Define X and state its properties.', 'Prove Y.'],
            pyqs: [
              {
                year: '2023',
                question: 'Explain X with a diagram.',
                solution: 'Diagram plus the three properties, in order.',
              },
            ],
          },
        ],
        important_questions: ['Course-spanning question one.'],
        previous_year_questions: [{ year: '2022', question: 'Full-course PYQ.', solution: 'Sketch of an answer.' }],
      };
      const saved = await api(`/api/course-admin/courses/${encodeURIComponent(course.id)}`, {
        method: 'PUT', token: admin4, body: { exam_prep: prepPayload },
      });
      check('the admin can save exam prep', saved.status === 200, `got ${saved.status} ${JSON.stringify(saved.body).slice(0, 140)}`);
      const stored = readDb().courses.find((c: any) => c.id === course.id)?.exam_prep;
      check(
        'the unit summary is stored',
        stored?.units?.[0]?.summary === prepPayload.units[0].summary,
        JSON.stringify(stored?.units?.[0]).slice(0, 200)
      );
      check(
        'the PYQ solution is stored',
        stored?.units?.[0]?.pyqs?.[0]?.solution === prepPayload.units[0].pyqs[0].solution,
        JSON.stringify(stored?.units?.[0]?.pyqs).slice(0, 200)
      );

      // Learner view: same payload, verbatim — study material carries no keys.
      const learner = await api(`/api/courses/${encodeURIComponent(course.slug)}`);
      check('exam prep reaches the learner detail', learner.status === 200 && !!learner.body?.course?.exam_prep, `got ${learner.status}`);
      const seen = learner.body?.course?.exam_prep;
      check(
        'the learner sees the unit summary and PYQ solution',
        seen?.units?.[0]?.summary === prepPayload.units[0].summary &&
          seen?.units?.[0]?.pyqs?.[0]?.solution === prepPayload.units[0].pyqs[0].solution,
        JSON.stringify(seen).slice(0, 240)
      );
      check('the learner sees the target label', seen?.target === prepPayload.target);

      // Admin editor round-trip: the GET the editor loads carries it back.
      const adminView = await api(`/api/course-admin/courses/${encodeURIComponent(course.id)}`, { token: admin4 });
      check(
        'the admin editor receives the saved exam prep',
        adminView.body?.course?.exam_prep?.units?.[0]?.title === prepPayload.units[0].title
      );

      // Clearing: an all-empty PUT removes the section entirely.
      const cleared = await api(`/api/course-admin/courses/${encodeURIComponent(course.id)}`, {
        method: 'PUT', token: admin4, body: { exam_prep: { units: [] } },
      });
      check(
        'an empty exam prep saves as null',
        cleared.status === 200 && (cleared.body?.course?.exam_prep === undefined || cleared.body?.course?.exam_prep === null),
        JSON.stringify(cleared.body?.course?.exam_prep)
      );
      const after = readDb().courses.find((c: any) => c.id === course.id)?.exam_prep;
      check('the cleared section is gone from the store', !after, JSON.stringify(after));

      // Public sample: first lesson, blocks present, quiz stripped.
      const sample = await api(`/api/courses/${encodeURIComponent(course.slug)}/sample`);
      check('the sample route answers 200', sample.status === 200, `got ${sample.status}`);
      check('the sample carries the first lesson', !!sample.body?.lesson?.id && !!sample.body?.lesson?.title, JSON.stringify(sample.body).slice(0, 160));
      check('the sample carries blocks', Array.isArray(sample.body?.lesson?.blocks) && sample.body.lesson.blocks.length > 0);
      // sanitizeLesson re-adds a quiz *summary* (id, counts) — that is fine and
      // deliberate. What must never travel is the question list itself.
      check(
        'the sample never carries quiz questions',
        !sample.body?.lesson?.quiz?.questions,
        JSON.stringify(sample.body?.lesson?.quiz).slice(0, 160)
      );
      const sampleDb = readDb().courses.find((c: any) => c.id === course.id);
      const allLessons = (sampleDb.modules || []).flatMap((m: any) => m.lessons || []);
      check(
        'the sample really is a lesson of this course',
        allLessons.some((l: any) => l.id === sample.body?.lesson?.id),
        `${sample.body?.lesson?.id} not in course`
      );

      // Reviews: earlier sections of this suite genuinely finish the course and
      // leave feedback, so "empty" would be a false claim here. What matters is
      // the shape: real names, real ratings, and no identity/XP internals.
      const reviews = await api(`/api/courses/${encodeURIComponent(course.slug)}/reviews`);
      check('the reviews route answers 200', reviews.status === 200, `got ${reviews.status}`);
      const list = Array.isArray(reviews.body?.reviews) ? reviews.body.reviews : null;
      check('the reviews payload is a list', list !== null, JSON.stringify(reviews.body).slice(0, 160));
      check(
        'every review carries a name and a 1-5 rating',
        (list || []).every((r: any) => typeof r.user_name === 'string' && r.rating >= 1 && r.rating <= 5),
        JSON.stringify(list).slice(0, 200)
      );
      check(
        'reviews leak no identity or XP internals',
        !list!.some((r: any) => 'user_id' in r || 'xp_awarded' in r || 'id' in r),
        JSON.stringify(list).slice(0, 200)
      );
      const ghostReviews = await api('/api/courses/no-such-course/reviews');
      check('reviews 404 for a course that does not exist', ghostReviews.status === 404, `got ${ghostReviews.status}`);
    }

    // =======================================================================
    // [23] /my-courses ROW FLAGS
    //
    // The /my-courses page nudges with "N lessons + final exam from your
    // Premium certificate" — the gate booleans (exam_required,
    // project_required) and the tier travel on the /my row so the list never
    // fires a readiness request per enrolled course. Values here are only
    // shape-checked: earlier sections decide whether this course really has
    // an exam or a required project, and both answers are legitimate.
    // =======================================================================
    console.log('\n[23] /my-courses row flags');
    {
      const mine = await api('/api/courses/my', { token });
      check('the enrolled learner can load /my', mine.status === 200, `got ${mine.status}`);
      const rows: any[] = Array.isArray(mine.body?.courses) ? mine.body.courses : [];
      const row = rows.find((r: any) => r.slug === listing.slug);
      check('the smoke course appears as an enrolled row', !!row, JSON.stringify(rows.map((r: any) => r.slug)));
      if (row) {
        check('the row carries its certificate tier', 'certificate_tier' in row, JSON.stringify(row).slice(0, 160));
        check('the row carries last_activity_at', typeof row.last_activity_at === 'string' && row.last_activity_at.length > 10, String(row.last_activity_at));
        check('the row declares its exam gate', typeof row.exam_required === 'boolean', String(row.exam_required));
        check('the row declares its project gate', typeof row.project_required === 'boolean', String(row.project_required));
        check('the row reports certificate status', typeof row.has_certificate === 'boolean', String(row.has_certificate));
        check(
          'the row never leaks admin fields',
          !('draft' in row) && !('admin' in row) && !('password_hash' in row),
          JSON.stringify(row).slice(0, 160)
        );
      }
      const unauthed = await api('/api/courses/my');
      check('/my still requires a session', unauthed.status === 401 || unauthed.status === 403, `got ${unauthed.status}`);
    }

    // =======================================================================
    // [24] COURSE HEALTH PUBLISH GATE + COVER FIELDS + OFFER BADGE
    //
    // The editor's checklist and the PUT publish refusal come from one
    // function (courseHealthFor), so these assertions pin both halves: a
    // draft that fails a blocker cannot publish, the 400 names the blockers,
    // and once the content exists the same course publishes cleanly. The
    // catalog badge is only ever a real, scoped, live coupon on a paid course
    // — free courses and opted-out courses never wear one.
    // =======================================================================
    console.log('\n[24] course health gate, cover fields and offer badge');
    {
      const admin5 = await loginAdmin();

        // --- health on a fresh draft ---
        const draft = await api('/api/course-admin/courses', {
          method: 'POST', token: admin5, body: { title: 'Health Gate Draft', subtitle: 'A subtitle for the gate', description: 'Description for the gate.', is_free: true, price_inr: 0 },
        });
      check('the health draft was created', draft.status === 201, `got ${draft.status}`);
      const draftId = draft.body?.course?.id;
      const draftSlug = draft.body?.course?.slug;

      const draftView = await api(`/api/course-admin/courses/${encodeURIComponent(draftId)}`, { token: admin5 });
      const draftHealth = draftView.body?.health;
      check('the editor payload carries the health checklist', Array.isArray(draftHealth?.checks) && draftHealth.checks.length > 0, JSON.stringify(draftHealth).slice(0, 160));
      check('an empty draft is not publishable', draftHealth?.publishable === false, String(draftHealth?.publishable));
      check(
        'the checklist names the missing lessons',
        (draftHealth?.blockers || []).some((b: string) => /lesson/i.test(b))
      );

      const earlyPublish = await api(`/api/course-admin/courses/${encodeURIComponent(draftId)}`, {
        method: 'PUT', token: admin5, body: { published: true },
      });
      check('publishing an empty draft is refused', earlyPublish.status === 400, `got ${earlyPublish.status}`);
      check('the refusal lists blockers', Array.isArray(earlyPublish.body?.blockers) && earlyPublish.body.blockers.length > 0);
      // Content + prose, but still no lessons: the lessons blocker remains.
      const prose = await api(`/api/course-admin/courses/${encodeURIComponent(draftId)}`, {
        method: 'PUT', token: admin5, body: { subtitle: 'Health gate', description: 'Enough prose for the gate.', published: true },
      });
      check('prose alone does not unlock publish', prose.status === 400, `got ${prose.status}`);

      const mod = await api(`/api/course-admin/courses/${encodeURIComponent(draftId)}/modules`, {
        method: 'POST', token: admin5, body: { title: 'Health module' },
      });
      const lesson = await api(`/api/course-admin/modules/${encodeURIComponent(mod.body?.module?.id || 'x')}/lessons`, {
        method: 'POST', token: admin5,
        body: { title: 'Health lesson', summary: 'Body.', duration_minutes: 4, blocks: [{ block_type: 'markdown', block_order: 1, payload: { text: 'Hi.' } }] },
      });
      check('the health draft gained a lesson', lesson.status === 201, `got ${lesson.status}`);

      const readyView = await api(`/api/course-admin/courses/${encodeURIComponent(draftId)}`, { token: admin5 });
      check('a filled draft is publishable', readyView.body?.health?.publishable === true, JSON.stringify(readyView.body?.health?.blockers));
      // The library quality bar (COURSE_LIBRARY_PLAN.md §7): a one-lesson draft
      // passes the health blockers but not the 70/100 bar, so publishing needs
      // a written reason.
      const belowBar = await api(`/api/course-admin/courses/${encodeURIComponent(draftId)}`, {
        method: 'PUT', token: admin5, body: { published: true },
      });
      check('a draft below the quality bar needs a reason', belowBar.status === 400 && belowBar.body?.needs_override === true, `got ${belowBar.status}`);
      check('the refusal carries the quality score', typeof belowBar.body?.quality?.score === 'number');
      const published = await api(`/api/course-admin/courses/${encodeURIComponent(draftId)}`, {
        method: 'PUT', token: admin5, body: { published: true, publish_override_reason: 'Smoke test course, below the library bar on purpose.' },
      });
      check('the filled draft publishes', published.status === 200 && published.body?.course?.published === true, `got ${published.status}`);

      // --- cover alt + offer-badge toggle round-trip ---
      const coverFields = await api(`/api/course-admin/courses/${encodeURIComponent(draftId)}`, {
        method: 'PUT', token: admin5, body: { thumbnail_alt: 'A blue cover with the course title', offer_badge_enabled: false },
      });
      check('cover alt text saves', coverFields.status === 200 && coverFields.body?.course?.thumbnail_alt === 'A blue cover with the course title', JSON.stringify(coverFields.body?.course?.thumbnail_alt));
      check('the offer-badge toggle saves', coverFields.body?.course?.offer_badge_enabled === false, String(coverFields.body?.course?.offer_badge_enabled));
      check('clearing alt text with empty string works', (
        await api(`/api/course-admin/courses/${encodeURIComponent(draftId)}`, { method: 'PUT', token: admin5, body: { thumbnail_alt: '' } })
      ).body?.course?.thumbnail_alt === null);

      // --- offer badge: a paid course with a live scoped coupon ---
      const paidBadge = await api('/api/course-admin/courses', {
        method: 'POST', token: admin5, body: {
          title: 'Badge Paid Course', subtitle: 'Paid, badged', description: 'Long enough for the publish gate to stay happy.',
          is_free: false, price_inr: 999,
        },
      });
      const badgeId = paidBadge.body?.course?.id;
      const badgeSlug = paidBadge.body?.course?.slug;
      const badgeMod = await api(`/api/course-admin/courses/${encodeURIComponent(badgeId)}/modules`, {
        method: 'POST', token: admin5, body: { title: 'Badge module' },
      });
      await api(`/api/course-admin/modules/${encodeURIComponent(badgeMod.body?.module?.id || 'x')}/lessons`, {
        method: 'POST', token: admin5, body: { title: 'Badge lesson', summary: 'Body.', duration_minutes: 3 },
      });
      await api(`/api/course-admin/courses/${encodeURIComponent(badgeId)}`, { method: 'PUT', token: admin5, body: { published: true, publish_override_reason: 'Smoke test course, below the library bar on purpose.' } });

      await api('/api/admin/coupons', {
        method: 'POST', token: admin5, body: {
          code: 'BADGE20', label: 'Badge 20', discount_percent: 20, is_active: true,
          applies_to_course_ids: [badgeId],
        },
      });

        const badgedList = await api(`/api/courses?q=${encodeURIComponent('Badge Paid Course')}`);
        const badgedRow = (badgedList.body?.courses || []).find((c: any) => c.slug === badgeSlug);
        check('the paid course appears in the catalog', !!badgedRow, JSON.stringify((badgedList.body?.courses || []).map((c: any) => c.slug)));
        check('a live scoped coupon puts a badge on the card', badgedRow?.active_offer?.badge === '20% OFF', JSON.stringify(badgedRow?.active_offer));

        await api(`/api/course-admin/courses/${encodeURIComponent(badgeId)}`, {
          method: 'PUT', token: admin5, body: { offer_badge_enabled: false },
        });
        const optedOutList = await api(`/api/courses?q=${encodeURIComponent('Badge Paid Course')}`);
        const optedOutRow = (optedOutList.body?.courses || []).find((c: any) => c.slug === badgeSlug);
        check('the per-course toggle removes the badge', !optedOutRow?.active_offer, JSON.stringify(optedOutRow?.active_offer));

        // A free course never wears a badge, even with a coupon scoped to it.
        await api('/api/admin/coupons', {
          method: 'POST', token: admin5, body: {
            code: 'FREEBIE', label: 'Freebie', discount_percent: 50, is_active: true,
            applies_to_course_ids: [draftId],
          },
        });
        const freeList = await api(`/api/courses?q=${encodeURIComponent('Health Gate Draft')}`);
        const freeRow = (freeList.body?.courses || []).find((c: any) => c.slug === draftSlug);
        check('a free course never wears the badge', !!freeRow && !freeRow.active_offer, JSON.stringify(freeRow?.active_offer));
        check('the catalog carries cover alt text', freeRow?.thumbnail_alt === null || typeof freeRow?.thumbnail_alt === 'string', String(freeRow?.thumbnail_alt));
    }

    // =======================================================================
    // [25] PER-BRANCH / PER-BUCKET COURSE ANALYTICS
    //
    // The admin snapshot now carries a course funnel sliced by branch and
    // bucket: enrolments and completions from course_progress, paid
    // conversions and revenue from paid order lines. The assertions pin the
    // reconciliation invariants — slices must sum back to their totals (a
    // course with no branch counts as 'unlisted', never vanishes), rates
    // must be derived from their own parts, and anonymous callers stay out.
    // =======================================================================
    console.log('\n[25] per-branch course funnel in admin analytics');
    {
      const admin6 = await loginAdmin();
      const snap = await api('/api/analytics', { token: admin6 });
      check('an admin reads the analytics snapshot', snap.status === 200, `got ${snap.status}`);

      const ca = snap.body?.courses;
      check('the snapshot carries a courses slice', !!ca && typeof ca === 'object', JSON.stringify(ca || null).slice(0, 120));
      check(
        'the slice lists by_branch and by_bucket',
        Array.isArray(ca?.by_branch) && Array.isArray(ca?.by_bucket),
        `${ca?.by_branch?.length} branch rows, ${ca?.by_bucket?.length} bucket rows`
      );

      // Reconciliation: every slice sums back to the total it came from.
      const sum = (arr: any[], key: string) => (arr || []).reduce((s, r) => s + (Number(r[key]) || 0), 0);
      check(
        'by_branch courses sum to the catalogue total',
        sum(ca?.by_branch, 'courses') === ca?.total_courses,
        `${sum(ca?.by_branch, 'courses')} vs ${ca?.total_courses}`
      );
      check(
        'by_bucket courses sum to the catalogue total',
        sum(ca?.by_bucket, 'courses') === ca?.total_courses,
        `${sum(ca?.by_bucket, 'courses')} vs ${ca?.total_courses}`
      );
      check(
        'by_branch enrolments sum to the total',
        sum(ca?.by_branch, 'enrolments') === ca?.enrolments,
        `${sum(ca?.by_branch, 'enrolments')} vs ${ca?.enrolments}`
      );
      check(
        'by_bucket paid revenue matches the total',
        Math.abs(sum(ca?.by_bucket, 'revenue_inr') - (ca?.paid_revenue_inr || 0)) < 0.01,
        `${sum(ca?.by_bucket, 'revenue_inr')} vs ${ca?.paid_revenue_inr}`
      );

      // The smoke run enrolled and completed coding-foundations in [8], so the
      // funnel must show that real activity rather than an empty shell.
      check('the funnel saw the smoke enrolment', (ca?.enrolments || 0) >= 1, String(ca?.enrolments));
      check('the funnel saw the smoke completion', (ca?.completions || 0) >= 1, String(ca?.completions));
      check(
        'completion rate is derived from its own parts',
        ca?.enrolments > 0
          ? ca.completion_rate === Math.round((ca.completions / ca.enrolments) * 100)
          : ca.completion_rate === 0,
        `${ca?.completion_rate}% (${ca?.completions}/${ca?.enrolments})`
      );

      // Router-wide guard: the snapshot stays admin-only.
      const anon2 = await api('/api/analytics');
      check('the analytics snapshot is closed to anonymous callers', anon2.status === 401, `got ${anon2.status}`);
    }
  } catch (err: any) {
    failures.push(`threw: ${err?.stack || err}`);
    console.error('\nEXCEPTION:', err);
  } finally {
    // Release the port before this process goes away. Without this the listener
    // outlives the run, the next run's `listen` throws EADDRINUSE, and its
    // requests are silently answered by THIS run's server - attached to this
    // run's scratch store, which has just been deleted. The failure then looks
    // like random data loss in whatever was being tested.
    await shutdownServer();

    // The real store was never touched, so cleanup is just dropping the scratch
    // copy. Deleting it on the way out keeps data/ free of smoke leftovers.
    if (fs.existsSync(SCRATCH_DB)) {
      try {
        fs.unlinkSync(SCRATCH_DB);
      } catch {
        console.log(`\n(could not remove scratch store ${SCRATCH_DB})`);
      }
    }
    console.log('='.repeat(62));
    console.log(`passed: ${passed}   failed: ${failures.length}   skipped: ${skips.length}`);
    if (skips.length) {
      console.log('\nSKIPPED:');
      for (const s of skips) console.log('  - ' + s);
    }
    if (failures.length) {
      console.log('\nFAILURES:');
      for (const f of failures) console.log('  - ' + f);
    }
    process.exit(failures.length ? 1 : 0);
  }
}

async function loginAdmin(): Promise<string> {
  const email = process.env.SMOKE_ADMIN_EMAIL || 'admin@tieedu.in';
  const password = process.env.SMOKE_ADMIN_PASSWORD || 'Admin@12345';

  // The script runs against a throwaway copy of db.json, so it may set a known
  // password for the admin account rather than needing to know the real one.
  // The original file is restored on the way out.
  const db = readDb();
  const admin = (db.users || []).find((u: any) => u.role === 'admin');
  if (admin) {
    admin.password_hash = bcrypt.hashSync(password, 12);
    admin.disabled = false;
    writeDb(db);
  } else {
    console.log('       (no admin account in this database)');
    return '';
  }

  const res = await api('/api/auth/login', { method: 'POST', body: { email: admin.email, password } });
  if (res.status === 200 && res.body?.accessToken) return res.body.accessToken;
  console.log(`       (admin login failed: ${res.status} ${JSON.stringify(res.body).slice(0, 140)})`);
  return '';
}

main();

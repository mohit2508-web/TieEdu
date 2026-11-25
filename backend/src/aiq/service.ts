import * as store from './store';
import { AiqCertificate, CERT_TITLE, TRACK_TEXT, aiqSignatureValid, isAiqSerial, kindFor, newSerial, signAiq } from './certificate';
import { verificationUrlFor } from '../lib/certificate';
import {
  AIQ, MAX_SCORE, AiqSettings, EARLY_BIRD_UNTIL, GRADES, STATES, SQUAD_BADGE_FRIENDS, STREAK_BADGE_DAYS, TRACKS, TRACK_LABEL, Track,
  addDays, bandOf, bankFor, buildPaper, displayName, institutionKey, istDay, phaseOf, presentQuestion, rankTrack, registrationOpen,
  scorePaper, streakOf, testStartOpen, validateRegistration,
  ACTIVE_FRIEND_DAILY, AMBASSADOR_MIN_FRIENDS, SUBMIT_GRACE_MS, lateAnswers,
  FlagInput, MAX_EXTRA_MINUTES, integrityFlags, lastStartMs, perQuestionSeconds, testClosesMs,
  beatPercent, trackStats, WARMUP_ROUNDS, WARMUP_TOPPER_RANK, dailyCalendar, isTrack, streakWithFreeze, warmupStatus,
} from './engine';

/**
 * AIQ India 2026 — what each request does (AIQ_INDIA_2026_PLAN.md).
 * Routes stay thin; this module is what the test suite drives against PGlite.
 * `db` is the JSON store (users, settings); attempts and registrations are SQL.
 */

export class AiqError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

const iso = (ms: number) => new Date(ms).toISOString();
const userOf = (db: any, userId: string) => (db?.users || []).find((u: any) => u.id === userId) || null;

// ---------------------------------------------------------------------------
// Public
// ---------------------------------------------------------------------------

export function publicInfo(s: AiqSettings, registrations: number | null, now = Date.now()) {
  return {
    id: AIQ.id,
    name: AIQ.name,
    phase: phaseOf(s, now),
    server_now: iso(now),
    registration_open: registrationOpen(s, now),
    test_start_open: testStartOpen(s, now),
    results_published: s.results_published,
    registrations,
    dates: {
      registration_opens: AIQ.registration_opens,
      registration_closes: AIQ.registration_closes,
      test_opens: AIQ.test_opens,
      last_start: iso(lastStartMs(s)),
      test_closes: iso(testClosesMs(s)),
    },
    banner: s.banner,
    starts_paused: s.starts_paused,
    test: { questions: AIQ.questions, minutes: AIQ.minutes, max_score: MAX_SCORE },
    tracks: TRACKS.map((t) => ({ id: t, label: TRACK_LABEL[t], grades: GRADES[t] })),
    states: STATES,
  };
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

export async function register(db: any, s: AiqSettings, userId: string, body: any, now = Date.now()) {
  if (!registrationOpen(s, now)) throw new AiqError(403, 'Registration is closed right now.');
  const user = userOf(db, userId);
  if (!user) throw new AiqError(404, 'Please sign in again.');
  if (await store.getRegistration(userId)) throw new AiqError(409, 'You are already registered for AIQ India 2026.', 'already');
  const v = validateRegistration(body);
  if (!v.ok) throw new AiqError(400, v.error);
  const input = v.value;
  if (input.institution_code && !(await store.getInstitution(input.institution_code))) input.institution_code = null;
  // Typed the name of an institution we track? Count them with it, link or no link.
  if (!input.institution_code) input.institution_code = (await store.institutionByName(input.institution_name))?.code || null;
  let referredBy: string | null = null;
  if (input.referred_by_code) {
    const ref = await store.getRegistrationByRef(input.referred_by_code);
    if (ref && ref.user_id !== userId) referredBy = ref.user_id;
  }
  const owner = await store.phoneOwner(input.phone);
  if (owner && owner !== userId) throw new AiqError(409, 'This mobile number is already registered. Each student registers once with their own number.', 'phone');
  try {
    return await store.insertRegistration({ id: user.id, name: String(user.name || '').trim() || 'Student', email: user.email }, input, referredBy, iso(now));
  } catch (e) {
    if (e instanceof store.DuplicatePhoneError) throw new AiqError(409, 'This mobile number is already registered. Each student registers once with their own number.', 'phone');
    throw e;
  }
}

function longestStreak(days: string[]): number {
  const set = new Set(days);
  let best = 0;
  for (const d of set) {
    if (set.has(addDays(d, -1))) continue;
    let n = 0;
    let x = d;
    while (set.has(x)) { n++; x = addDays(x, 1); }
    best = Math.max(best, n);
  }
  return best;
}

export async function me(s: AiqSettings, userId: string, siteUrl: string, now = Date.now()) {
  const reg = await store.getRegistration(userId);
  if (!reg) return { registered: false as const, phase: phaseOf(s, now) };
  const [refs, daily, attempt, answers, warmups, amb] = await Promise.all([
    store.referralStats(userId), store.dailyDays(userId), store.getAttempt(userId), store.dailyAnswers(userId),
    store.warmupsOf(userId), store.getAmbassador(userId),
  ]);
  const today = istDay(now);
  const fz = streakWithFreeze(daily.days, today);
  const showResult = !!attempt && attempt.status === 'submitted' && (s.results_published || attempt.dry_run);
  const badges: string[] = [];
  if (reg.created_at <= iso(new Date(EARLY_BIRD_UNTIL).getTime())) badges.push('early_bird');
  if (longestStreak(daily.days) >= STREAK_BADGE_DAYS) badges.push('practice_streak');
  if (refs.tested >= SQUAD_BADGE_FRIENDS) badges.push('squad_leader');
  if (showResult && attempt!.badge) badges.push(attempt!.badge);
  if (showResult && attempt!.award) badges.push(attempt!.award === 'finalist' ? 'finalist' : 'champion');
  for (const w of warmups) {
    const r = WARMUP_ROUNDS.find((x) => x.id === w.round);
    if (!r || w.status !== 'submitted' || w.dry_run || warmupStatus(r, now) !== 'closed') continue;
    const rank = await store.warmupRank(userId, w.round);
    if (rank && rank.rank <= WARMUP_TOPPER_RANK) { badges.push('warmup_topper'); break; }
  }
  if (amb?.status === 'approved') badges.push('ambassador');
  return {
    registered: true as const,
    phase: phaseOf(s, now),
    registration: reg,
    referral: { code: reg.ref_code, link: `${siteUrl}/aiq?ref=${encodeURIComponent(reg.ref_code)}`, joined: refs.joined, tested: refs.tested },
    daily: {
      streak: fz.streak,
      strict_streak: streakOf(daily.days, today),
      frozen: fz.frozen,
      answered: daily.days.length,
      correct: daily.correct,
      calendar: dailyCalendar(answers, today, fz.frozen),
    },
    attempt: attempt
      ? {
          status: attempt.status,
          dry_run: attempt.dry_run,
          deadline_at: attempt.deadline_at,
          submitted_at: attempt.submitted_at,
          answered: attempt.answers.filter((a) => a !== null).length,
          result: showResult
            ? { score: attempt.score, max_score: MAX_SCORE, rank_national: attempt.rank_national, percentile: attempt.percentile, badge: attempt.badge, award: attempt.award }
            : null,
        }
      : null,
    badges,
    can_start: testStartOpen(s, now) || isDryRunner(s, reg.email),
  };
}

export const isDryRunner = (s: AiqSettings, email: string) => s.dry_run_emails.includes(String(email || '').toLowerCase());

export async function requireRegistration(userId: string) {
  const reg = await store.getRegistration(userId);
  if (!reg) throw new AiqError(403, 'Please register for AIQ India 2026 first.', 'not_registered');
  return reg;
}

// ---------------------------------------------------------------------------
// Daily question
// ---------------------------------------------------------------------------

export async function daily(userId: string, now = Date.now()) {
  const reg = await requireRegistration(userId);
  const day = istDay(now);
  if (day < AIQ.daily_from || day > AIQ.daily_to) return { available: false as const, day };
  const q = await store.dailyQuestion(day, reg.track);
  if (!q) return { available: false as const, day };
  const ans = await store.getDailyAnswer(userId, day);
  const stats = ans ? await store.dailyStats(day, q.id) : null;
  return {
    available: true as const,
    day,
    track: reg.track,
    question: { id: q.id, text: q.text, image_url: q.image_url || null, options: q.options },
    answered: ans
      ? { choice: ans.choice, correct: ans.correct, correct_index: q.answer, explanation: q.explanation }
      : null,
    // Shown only once enough students answered for the number to mean something.
    stats: stats && stats.answered >= DAILY_STATS_MIN ? { answered: stats.answered, percent_right: Math.round((stats.correct / stats.answered) * 100) } : null,
    share_path: `/aiq/q/${day}?t=${reg.track}`,
  };
}

export async function answerDaily(userId: string, choice: unknown, now = Date.now()) {
  const reg = await requireRegistration(userId);
  const day = istDay(now);
  const q = day >= AIQ.daily_from && day <= AIQ.daily_to ? await store.dailyQuestion(day, reg.track) : null;
  if (!q) throw new AiqError(404, "There is no AI question today.");
  const c = Number(choice);
  if (!Number.isInteger(c) || c < 0 || c >= q.options.length) throw new AiqError(400, 'Pick one of the options.');
  await store.insertDailyAnswer(userId, day, q.id, c, c === q.answer, iso(now));
  return daily(userId, now);
}

// ---------------------------------------------------------------------------
// Practice test (unlimited, nothing stored)
// ---------------------------------------------------------------------------

export async function practicePaper(userId: string, now = Date.now()) {
  const reg = await requireRegistration(userId);
  const pool = bankFor(await store.bank('practice'), reg.track, 'practice');
  if (pool.length < 3) throw new AiqError(503, 'The practice test is being prepared. Please check back soon.', 'no_bank');
  const paper = buildPaper(pool, `${userId}:${now}`, Math.min(AIQ.practice_questions, pool.length));
  const byId = new Map(pool.map((q) => [q.id, q]));
  return {
    items: paper.question_ids.map((id, i) => ({ ...presentQuestion(byId.get(id)!, paper.option_orders[i]), order: paper.option_orders[i] })),
  };
}

export async function scorePractice(userId: string, body: any) {
  await requireRegistration(userId);
  const items: any[] = Array.isArray(body?.items) ? body.items.slice(0, 30) : [];
  if (!items.length) throw new AiqError(400, 'No answers sent.');
  const byId = await store.questionsByIds(items.map((i) => String(i?.id)));
  const results = items.map((it) => {
    const q = byId.get(String(it?.id));
    if (!q || q.kind !== 'practice') return null;
    const order: number[] = Array.isArray(it.order) && it.order.length === q.options.length ? it.order.map(Number) : q.options.map((_, k) => k);
    const shown = it.choice === null || it.choice === undefined ? null : Number(it.choice);
    const correctShown = order.indexOf(q.answer);
    return { id: q.id, choice: shown, correct: shown !== null && order[shown] === q.answer, correct_index: correctShown, explanation: q.explanation };
  }).filter(Boolean) as { correct: boolean }[];
  return { correct: results.filter((r) => r.correct).length, total: results.length, results };
}

// ---------------------------------------------------------------------------
// The test
// ---------------------------------------------------------------------------

async function attemptView(a: store.Attempt, now: number) {
  const byId = await store.questionsByIds(a.question_ids);
  return {
    status: a.status,
    dry_run: a.dry_run,
    started_at: a.started_at,
    deadline_at: a.deadline_at,
    server_now: iso(now),
    tab_switches: a.tab_switches,
    per_question_seconds: perQuestionSeconds(new Date(a.deadline_at).getTime() - new Date(a.started_at).getTime(), a.question_ids.length),
    answers: a.answers,
    questions: a.status === 'open' ? a.question_ids.map((id, i) => presentQuestion(byId.get(id)!, a.option_orders[i])) : [],
  };
}

/** Closes an attempt whose time is up (or on submit). Idempotent. */
export async function finish(a: store.Attempt, now: number): Promise<store.Attempt> {
  if (a.status !== 'open') return a;
  const byId = await store.questionsByIds(a.question_ids);
  const scored = scorePaper({ question_ids: a.question_ids, option_orders: a.option_orders }, a.answers, byId);
  const end = Math.min(now, new Date(a.deadline_at).getTime());
  await store.finishAttempt(a.user_id, scored, end - new Date(a.started_at).getTime(), iso(end));
  return (await store.getAttempt(a.user_id))!;
}

async function currentAttempt(userId: string, now: number) {
  let a = await store.getAttempt(userId);
  if (a && a.status === 'open' && new Date(a.deadline_at).getTime() <= now) a = await finish(a, now);
  return a;
}

export async function startAttempt(s: AiqSettings, userId: string, now = Date.now()) {
  const reg = await requireRegistration(userId);
  const existing = await currentAttempt(userId, now);
  if (existing) {
    if (existing.status === 'submitted') throw new AiqError(409, 'You have already taken AIQ India 2026.', 'submitted');
    return attemptView(existing, now);
  }
  const live = testStartOpen(s, now);
  const dry = !live && isDryRunner(s, reg.email);
  if (!live && !dry) throw new AiqError(403, now < new Date(AIQ.test_opens).getTime() ? 'The test opens on 20 December at 11:00 am IST.' : 'The test window has closed.', 'closed');
  if (s.starts_paused && !dry) throw new AiqError(503, 'New starts are paused for a few minutes. Please wait on this page and try again shortly.', 'paused');
  const pool = bankFor(await store.bank('test'), reg.track, 'test');
  if (pool.length < AIQ.questions) throw new AiqError(503, 'The test is not ready yet. Please try again in a minute.', 'no_bank');
  const paper = buildPaper(pool, `${AIQ.id}:${userId}`, AIQ.questions);
  const a = await store.createAttempt({
    user_id: userId,
    track: reg.track,
    dry_run: dry,
    question_ids: paper.question_ids,
    option_orders: paper.option_orders,
    started_at: iso(now),
    deadline_at: iso(now + (AIQ.minutes + Math.min(MAX_EXTRA_MINUTES, reg.extra_minutes || 0)) * 60 * 1000),
  });
  return attemptView(a, now);
}

export async function getAttemptView(userId: string, now = Date.now()) {
  const a = await currentAttempt(userId, now);
  if (!a) return null;
  return attemptView(a, now);
}

export async function answer(userId: string, body: any, now = Date.now()) {
  const a = await currentAttempt(userId, now);
  if (!a) throw new AiqError(404, 'Start the test first.');
  if (a.status !== 'open') throw new AiqError(409, 'Time is up — your answers have been submitted.', 'submitted');
  const index = Number(body?.index);
  if (!Number.isInteger(index) || index < 0 || index >= a.question_ids.length) throw new AiqError(400, 'Unknown question.');
  const raw = body?.choice;
  const choice = raw === null || raw === undefined ? null : Number(raw);
  if (choice !== null && (!Number.isInteger(choice) || choice < 0 || choice >= a.option_orders[index].length)) throw new AiqError(400, 'Unknown option.');
  const ok = await store.saveAnswer(userId, index, choice, iso(now));
  if (!ok) throw new AiqError(409, 'Time is up — your answers have been submitted.', 'submitted');
  return { saved: true, index, choice };
}

export async function tabSwitch(userId: string) {
  const n = await store.addTabSwitch(userId);
  return { tab_switches: n ?? 0, warning: (n ?? 0) >= 3 };
}

export async function submit(userId: string, now = Date.now(), sentAnswers?: unknown) {
  let a = await store.getAttempt(userId);
  if (!a) throw new AiqError(404, 'Start the test first.');
  const deadline = new Date(a.deadline_at).getTime();
  if (a.status === 'open' && now <= deadline + SUBMIT_GRACE_MS) {
    const late = lateAnswers(sentAnswers, a.answers, a.option_orders.map((o) => o.length));
    if (late && late.length) {
      const at = iso(Math.min(now, deadline - 1));
      for (const l of late) await store.saveAnswer(userId, l.index, l.choice, at);
      a = (await store.getAttempt(userId))!;
    }
  }
  const done = await finish(a, now);
  return { status: done.status, submitted_at: done.submitted_at, answered: done.answers.filter((x) => x !== null).length };
}

/** The student's own report: ranks plus a question-by-question review. */
export async function result(s: AiqSettings, userId: string, now = Date.now()) {
  const reg = await requireRegistration(userId);
  const a = await currentAttempt(userId, now);
  if (!a || a.status !== 'submitted') throw new AiqError(404, 'No submitted test yet.');
  if (!s.results_published && !a.dry_run) throw new AiqError(403, 'Results are not out yet. They are announced live at 3:30 pm.', 'not_published');
  const byId = await store.questionsByIds(a.question_ids);
  const scored = scorePaper({ question_ids: a.question_ids, option_orders: a.option_orders }, a.answers, byId);
  const topics: Record<string, { correct: number; total: number }> = {};
  const review = a.question_ids.map((id, i) => {
    const q = byId.get(id)!;
    const t = (topics[q.topic] = topics[q.topic] || { correct: 0, total: 0 });
    t.total++;
    if (scored.marks[i].correct) t.correct++;
    return {
      ...presentQuestion(q, a.option_orders[i]),
      choice: a.answers[i],
      correct: scored.marks[i].correct,
      correct_index: a.option_orders[i].indexOf(q.answer),
      explanation: q.explanation,
    };
  });
  return {
    name: reg.name,
    track: reg.track,
    institution: reg.institution_name,
    state: reg.state,
    score: a.score,
    max_score: MAX_SCORE,
    band: bandOf(a.score ?? 0).id,
    correct: a.correct,
    total: a.question_ids.length,
    time_ms: a.time_ms,
    rank_national: a.rank_national,
    rank_state: a.rank_state,
    rank_institution: a.rank_institution,
    percentile: a.percentile,
    badge: a.badge,
    award: a.award,
    topics,
    review,
    // §4.2: you vs your track in India, and your state.
    national: await (async () => {
      const st = await store.readTrackStats(reg.track);
      if (!st) return null;
      const topicPct: Record<string, number> = {};
      for (const [t, v] of Object.entries(st.topics || {}) as [string, { correct: number; total: number }][]) topicPct[t] = v.total ? Math.round((v.correct / v.total) * 100) : 0;
      return { students: st.n, avg_score: st.avg_score, topics: topicPct, state_students: st.states?.[reg.state] || 0 };
    })(),
    state_beat: beatPercent(a.rank_state, (await store.readTrackStats(reg.track))?.states?.[reg.state]),
    result_public: !!reg.result_public,
    public_path: `/aiq/r/${encodeURIComponent(reg.ref_code)}`,
  };
}

// ---------------------------------------------------------------------------
// Results (admin) and boards (public)
// ---------------------------------------------------------------------------

/** Auto-submits every attempt whose time ran out, then ranks each track. */
export async function computeResults(now = Date.now()) {
  const expired = await store.openExpiredAttempts(iso(now));
  for (const a of expired) await finish(a, now);
  const out: Record<string, number> = {};
  for (const track of TRACKS) {
    const rows = await store.rankRows(track);
    const ranks = rankTrack(rows.map((r) => ({ ...r, institution_key: institutionKey(r.institution_code, r.institution_name) })));
    await store.writeRanks(ranks);
    out[track] = rows.length;
  }
  // Results-day aggregates for every report (§4.2).
  const statRows = await store.statRows();
  const byIdAll = await store.questionsByIds(Array.from(new Set(statRows.flatMap((r) => r.question_ids))));
  const stats = trackStats(statRows as any, byIdAll);
  for (const t of TRACKS) await store.writeTrackStats(t, stats[t], iso(now));
  return { auto_submitted: expired.length, ranked: out };
}

export async function board(s: AiqSettings, query: any) {
  if (!s.results_published) throw new AiqError(403, 'Results are not out yet.', 'not_published');
  const track = TRACKS.includes(query?.track) ? (query.track as Track) : 'college';
  const scope = query?.scope === 'state' || query?.scope === 'institution' ? query.scope : 'national';
  const filter = String(query?.filter || '').trim().slice(0, 80);
  if (scope !== 'national' && !filter) throw new AiqError(400, 'Choose a state or institution.');
  const rows = await store.resultsBoard(track, scope, scope === 'institution' ? filter.toUpperCase() : filter, 100);
  return {
    track,
    scope,
    filter,
    rows: rows.map((r) => ({ rank: r.rank, name: displayName(r.name, r.track, r.show_name), institution: r.institution, state: r.state, score: r.score, award: r.award })),
  };
}

// ---------------------------------------------------------------------------
// Certificates (phase D)
// ---------------------------------------------------------------------------

/**
 * Issues (or returns) the student's certificate. Only after results are
 * published, only for a real (not dry-run) ranked attempt. If the result
 * changed after issue (a finale award, a re-rank), the old serial is revoked
 * with a pointer to the new one, so a stale PDF stops verifying as current.
 */
export async function issueCertificate(s: AiqSettings, userId: string, now = Date.now()): Promise<AiqCertificate> {
  const reg = await requireRegistration(userId);
  const a = await currentAttempt(userId, now);
  if (!a || a.status !== 'submitted') throw new AiqError(404, 'Take the test first to earn a certificate.');
  if (a.dry_run) throw new AiqError(403, 'Dry-run attempts do not get certificates.', 'dry_run');
  if (!s.results_published) throw new AiqError(403, 'Certificates are issued when results are announced at 3:30 pm.', 'not_published');
  if (a.rank_national === null || a.score === null) throw new AiqError(409, 'Your rank is still being worked out. Please try again in a few minutes.', 'not_ranked');
  const kind = kindFor(a);
  const existing = await store.activeCertificateFor(userId);
  if (existing && existing.kind === kind && existing.score === a.score && existing.rank_national === a.rank_national) return existing;
  const base = {
    serial: newSerial(),
    user_id: userId,
    kind,
    title: CERT_TITLE[kind],
    recipient_name: reg.name,
    recipient_email: reg.email,
    institution: reg.institution_name,
    track: reg.track,
    score: a.score,
    correct: a.correct ?? 0,
    total: a.question_ids.length,
    rank_national: a.rank_national,
    percentile: a.percentile,
    tested_at: a.submitted_at || a.started_at,
    issued_at: iso(now),
  };
  let signed: { signature: string; keyId: string };
  try {
    signed = signAiq(base);
  } catch (e: any) {
    console.error('[AIQ] certificate signing failed:', e?.message || e);
    throw new AiqError(503, 'Certificates are temporarily unavailable. Please try again shortly.', 'signing');
  }
  const row: AiqCertificate = { ...base, signature: signed.signature, signing_key_id: signed.keyId, status: 'active', revoked_reason: '', revoked_at: null };
  await store.insertCertificate(row);
  if (existing) await store.revokeCertificate(existing.serial, `Replaced by ${row.serial} after the result was updated.`, iso(now));
  return row;
}

export const certificateSummary = (c: AiqCertificate) => ({
  serial: c.serial,
  kind: c.kind,
  title: c.title,
  issued_at: c.issued_at,
  verify_url: verificationUrlFor(c.serial),
});

/** The public verify answer for an AIQ serial, in the same shape as course certificates, plus labelled details. */
export async function verifyAiqSerial(serialInput: string): Promise<{ status: number; body: any }> {
  const serial = String(serialInput || '').trim().toUpperCase();
  const c = isAiqSerial(serial) ? await store.certificateBySerial(serial) : null;
  if (!c) {
    return {
      status: 404,
      body: {
        status: 'not_found',
        found: false,
        check: { signature_valid: false, record_exists: false, status: 'unknown', revoked_reason: '', revoked_at: null, signing_key_id: '' },
        message: 'No certificate exists on TiEEdu with this serial. It was never issued here, or it has a typo.',
      },
    };
  }
  let signatureValid = false;
  try { signatureValid = aiqSignatureValid(c); } catch { signatureValid = false; }
  const revoked = c.status === 'revoked';
  const valid = signatureValid && !revoked;
  return {
    status: 200,
    body: {
      status: valid ? 'genuine' : revoked ? 'revoked' : 'invalid',
      found: true,
      valid,
      kind: 'aiq',
      check: { signature_valid: signatureValid, record_exists: true, status: revoked ? 'revoked' : 'active', revoked_reason: c.revoked_reason, revoked_at: c.revoked_at, signing_key_id: c.signing_key_id },
      certificate: {
        serial: c.serial,
        recipient_name: c.recipient_name,
        course_title: `AIQ India 2026 - ${c.title}`,
        issued_at: c.issued_at,
        lessons_completed: c.correct,
        lessons_required: c.total,
        xp_at_issue: c.score,
        college: c.institution,
        verification_url: verificationUrlFor(c.serial),
      },
      details: [
        { label: 'Award', value: c.title },
        { label: 'Track', value: TRACK_TEXT[c.track] },
        { label: 'AIQ score', value: `${c.score} out of ${MAX_SCORE}` },
        ...(c.rank_national ? [{ label: 'National rank', value: `#${c.rank_national}` }] : []),
        { label: 'Test taken', value: new Date(c.tested_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }) },
      ],
      explanation: !signatureValid
        ? 'The stored record does not match the signature made over it. This certificate was tampered with or fabricated.'
        : revoked
          ? `Issued by TiEEdu but no longer current: ${c.revoked_reason || 'revoked'}`
          : 'Issued by TiEEdu for AIQ India 2026, signature intact, and current.',
    },
  };
}

// ---------------------------------------------------------------------------
// Public daily question (AIQ_NEXT_LEVEL_PLAN.md §2.1): a shared link opens the
// day's question for anyone. Today's and past days only, never a future day;
// nothing a visitor answers is stored.
// ---------------------------------------------------------------------------

export const DAILY_STATS_MIN = 20;

function publicDay(dayIn: unknown, trackIn: unknown, now: number): { day: string; track: Track } {
  const day = String(dayIn || '');
  const track = (isTrack(trackIn) ? trackIn : 'college') as Track;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < AIQ.daily_from || day > AIQ.daily_to || day > istDay(now)) {
    throw new AiqError(404, 'This AI question is not out yet.');
  }
  return { day, track };
}

export async function publicDaily(dayIn: unknown, trackIn: unknown, now = Date.now()) {
  const { day, track } = publicDay(dayIn, trackIn, now);
  const q = await store.dailyQuestion(day, track);
  if (!q) throw new AiqError(404, 'There was no AI question that day.');
  const stats = await store.dailyStats(day, q.id);
  return {
    day,
    track,
    question: { text: q.text, image_url: q.image_url || null, options: q.options },
    stats: stats.answered >= DAILY_STATS_MIN ? { answered: stats.answered, percent_right: Math.round((stats.correct / stats.answered) * 100) } : null,
  };
}

export async function checkPublicDaily(dayIn: unknown, trackIn: unknown, choiceIn: unknown, now = Date.now()) {
  const { day, track } = publicDay(dayIn, trackIn, now);
  const q = await store.dailyQuestion(day, track);
  if (!q) throw new AiqError(404, 'There was no AI question that day.');
  const c = Number(choiceIn);
  if (!Number.isInteger(c) || c < 0 || c >= q.options.length) throw new AiqError(400, 'Pick one of the options.');
  return { correct: c === q.answer, correct_index: q.answer, explanation: q.explanation };
}

// ---------------------------------------------------------------------------
// Campus Ambassadors (AIQ_NEXT_LEVEL_PLAN.md §2.4)
// ---------------------------------------------------------------------------

export async function ambassadorStatus(userId: string) {
  await requireRegistration(userId);
  const [friends, app] = await Promise.all([store.activeFriends(userId, ACTIVE_FRIEND_DAILY), store.getAmbassador(userId)]);
  return {
    friends,
    needed: AMBASSADOR_MIN_FRIENDS,
    can_apply: friends >= AMBASSADOR_MIN_FRIENDS && (!app || app.status === 'pending'),
    application: app ? { status: app.status, applied_at: app.applied_at, decided_at: app.decided_at } : null,
  };
}

export async function applyAmbassador(userId: string, body: any, now = Date.now()) {
  await requireRegistration(userId);
  const friends = await store.activeFriends(userId, ACTIVE_FRIEND_DAILY);
  if (friends < AMBASSADOR_MIN_FRIENDS) {
    throw new AiqError(403, `You need ${AMBASSADOR_MIN_FRIENDS} active friends to apply. You have ${friends} so far.`, 'not_enough');
  }
  const existing = await store.getAmbassador(userId);
  if (existing && existing.status !== 'pending') throw new AiqError(409, 'Your application has already been decided.', 'decided');
  const note = String(body?.note ?? '').trim().slice(0, 500);
  await store.applyAmbassador(userId, friends, note, iso(now));
  return ambassadorStatus(userId);
}

/** Approved ambassadors by active friends, for the public board. */
export async function ambassadorBoard() {
  const list = await store.listAmbassadors('approved');
  const rows = await Promise.all(list.map(async (a: any) => ({
    name: displayName(a.name, a.track, a.show_name),
    institution: a.institution_name,
    city: a.city,
    friends: await store.activeFriends(a.user_id, ACTIVE_FRIEND_DAILY),
  })));
  rows.sort((x, y) => y.friends - x.friends || x.name.localeCompare(y.name));
  return { rows: rows.slice(0, 50).map((r, i) => ({ rank: i + 1, ...r })) };
}

// ---------------------------------------------------------------------------
// Phase 3 (AIQ_NEXT_LEVEL_PLAN.md): integrity check and test-day help
// ---------------------------------------------------------------------------

/** Flags submitted tests for an admin to review (§3.3). Replaces earlier flags. */
export async function runIntegrity(): Promise<{ checked: number; flagged: number }> {
  const rows = await store.integrityRows();
  const ids = Array.from(new Set(rows.flatMap((r) => r.question_ids)));
  const byId = await store.questionsByIds(ids);
  const input: FlagInput[] = rows.map((r) => {
    const choices: Record<string, number | null> = {};
    const key: Record<string, number> = {};
    r.question_ids.forEach((id, i) => {
      const shown = r.answers[i];
      choices[id] = shown === null || shown === undefined ? null : r.option_orders[i]?.[shown] ?? null;
      const q = byId.get(id);
      if (q) key[id] = q.answer;
    });
    return {
      user_id: r.user_id, group: `${r.inst}|${r.track}`, started_at: r.started_at, correct: r.correct, total: r.question_ids.length,
      time_ms: r.time_ms, tab_switches: r.tab_switches, choices, key,
    };
  });
  const flags = integrityFlags(input);
  await store.writeFlags(flags);
  return { checked: rows.length, flagged: flags.size };
}

export const HELP_CATEGORIES = ['disconnected', 'closed_early', 'cant_start', 'wrong_details', 'other'] as const;

/** A test-day help request (§3.5). At most 5 per student in 30 minutes. */
export async function askHelp(userId: string, body: any, now = Date.now()) {
  await requireRegistration(userId);
  const category = HELP_CATEGORIES.includes(body?.category) ? body.category : 'other';
  const message = String(body?.message ?? '').replace(/\s+/g, ' ').trim().slice(0, 1000);
  if (message.length < 5) throw new AiqError(400, 'Please tell us a little about the problem.');
  if ((await store.recentHelpCount(userId, iso(now - 30 * 60_000))) >= 5) throw new AiqError(429, 'We have your messages. Our team will reply soon.');
  await store.insertHelp({ id: `help-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`, user_id: userId, category, message, at: iso(now) });
  return { ok: true };
}

export async function setExtraTime(userId: string, minutesIn: unknown) {
  const reg = await store.getRegistration(userId);
  if (!reg) throw new AiqError(404, 'No registration for that student.');
  const minutes = Math.min(MAX_EXTRA_MINUTES, Math.max(0, Math.round(Number(minutesIn) || 0)));
  await store.setExtraMinutes(userId, minutes);
  return { user_id: userId, extra_minutes: minutes };
}

// ---------------------------------------------------------------------------
// Phase 4 (AIQ_NEXT_LEVEL_PLAN.md): public result page and Hall of Fame
// ---------------------------------------------------------------------------

/** A student's public result (§4.3): only after results, only when they opted in. */
export async function publicResult(s: AiqSettings, codeIn: unknown) {
  if (!s.results_published) throw new AiqError(404, 'This result is not public.');
  const code = String(codeIn || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
  const r = code ? await store.publicResultByCode(code) : null;
  if (!r) throw new AiqError(404, 'This result is not public.');
  const cert = await store.activeCertificateFor(r.user_id);
  return {
    name: displayName(r.name, r.track, r.show_name),
    track: r.track,
    institution: r.institution,
    state: r.state,
    score: r.score,
    max_score: MAX_SCORE,
    band: bandOf(r.score).id,
    rank_national: r.rank_national,
    rank_state: r.rank_state,
    top_percent: r.percentile !== null ? Math.max(0.1, Math.round((100 - r.percentile) * 10) / 10) : null,
    badge: r.badge,
    award: r.award,
    verify_url: cert ? verificationUrlFor(cert.serial) : null,
  };
}

const CAMPUS_MIN_TESTED = 30;

/** Hall of Fame (§4.6): finale awards, top 10, state toppers per track, and the top campuses. */
export async function hallOfFame(s: AiqSettings) {
  if (!s.results_published) throw new AiqError(403, 'Results are not out yet.', 'not_published');
  const tracks = [];
  for (const t of TRACKS) {
    const [awards, top, toppers] = await Promise.all([store.awardRows(t), store.resultsBoard(t, 'national', '', 10), store.stateToppers(t)]);
    const name = (r: any) => displayName(r.name, r.track, r.show_name);
    tracks.push({
      track: t,
      label: TRACK_LABEL[t],
      awards: awards.map((r: any) => ({ award: r.award, name: name(r), institution: r.institution, state: r.state, score: r.score })),
      top10: top.map((r) => ({ rank: r.rank, name: name(r), institution: r.institution, state: r.state, score: r.score })),
      state_toppers: toppers.map((r: any) => ({ state: r.state, name: name(r), institution: r.institution, score: r.score })),
    });
  }
  return { tracks, campuses: await store.topCampuses(CAMPUS_MIN_TESTED, 10), campus_min_tested: CAMPUS_MIN_TESTED };
}

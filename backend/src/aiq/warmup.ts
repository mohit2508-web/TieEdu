import * as store from './store';
import { AiqError, isDryRunner, requireRegistration } from './service';
import {
  AiqSettings, Question, SUBMIT_GRACE_MS, Track, WARMUP, lateAnswers, WARMUP_ROUNDS, WarmupRound, bankFor, buildPaper, displayName, liveWarmup,
  presentQuestion, scorePaper, warmupRound, warmupStatus,
} from './engine';

/**
 * AIQ Warm-up Sundays (AIQ_NEXT_LEVEL_PLAN.md §2.2): a 10-question,
 * 10-minute mini test on three Sunday evenings, with its own small
 * leaderboard. Same paper builder and scoring as the main test, separate
 * table, so a warm-up never touches the real attempt. Answers and
 * explanations are shown only after the round closes, so they cannot be
 * passed around while it is live.
 */

const iso = (ms: number) => new Date(ms).toISOString();
const t = (s: string) => new Date(s).getTime();

async function finishWarmup(a: store.WarmupAttempt, now: number): Promise<store.WarmupAttempt> {
  if (a.status !== 'open') return a;
  const byId = await store.questionsByIds(a.question_ids);
  const scored = scorePaper({ question_ids: a.question_ids, option_orders: a.option_orders }, a.answers, byId);
  const end = Math.min(now, t(a.deadline_at));
  await store.finishWarmup(a.user_id, a.round, scored.correct, scored.correct * WARMUP.points_each, end - t(a.started_at), iso(end));
  return (await store.getWarmup(a.user_id, a.round))!;
}

async function current(userId: string, round: string, now: number) {
  let a = await store.getWarmup(userId, round);
  if (a && a.status === 'open' && t(a.deadline_at) <= now) a = await finishWarmup(a, now);
  return a;
}

async function view(a: store.WarmupAttempt, r: WarmupRound, now: number) {
  const byId = await store.questionsByIds(a.question_ids);
  const closed = warmupStatus(r, now) === 'closed' || a.dry_run;
  const base = {
    round: a.round,
    label: r.label,
    status: a.status,
    dry_run: a.dry_run,
    started_at: a.started_at,
    deadline_at: a.deadline_at,
    server_now: iso(now),
    answers: a.answers,
    total: a.question_ids.length,
  };
  if (a.status === 'open') {
    return { ...base, questions: a.question_ids.map((id, i) => presentQuestion(byId.get(id)!, a.option_orders[i])), result: null, review: null };
  }
  const rank = await store.warmupRank(a.user_id, a.round);
  return {
    ...base,
    questions: [],
    result: { correct: a.correct, score: a.score, max_score: a.question_ids.length * WARMUP.points_each, time_ms: a.time_ms, rank },
    // The review waits for the round to close.
    review: closed
      ? a.question_ids.map((id, i) => {
          const q = byId.get(id) as Question;
          const order = a.option_orders[i];
          return { ...presentQuestion(q, order), choice: a.answers[i], correct_index: order.indexOf(q.answer), explanation: q.explanation };
        })
      : null,
  };
}

/** Every round with its status, plus this student's attempt in each. */
export async function overview(s: AiqSettings, userId: string, now = Date.now()) {
  const reg = await requireRegistration(userId);
  const mine = new Map((await store.warmupsOf(userId)).map((a) => [a.round, a]));
  const rounds = [];
  for (const r of WARMUP_ROUNDS) {
    let a = mine.get(r.id) || null;
    if (a && a.status === 'open' && t(a.deadline_at) <= now) a = await finishWarmup(a, now);
    rounds.push({
      id: r.id,
      label: r.label,
      opens: r.opens,
      closes: r.closes,
      status: warmupStatus(r, now),
      mine: a ? { status: a.status, dry_run: a.dry_run, correct: a.correct, total: a.question_ids.length, rank: a.status === 'submitted' ? await store.warmupRank(userId, r.id) : null } : null,
    });
  }
  return {
    track: reg.track,
    questions: WARMUP.questions,
    minutes: WARMUP.minutes,
    rounds,
    can_dry_run: isDryRunner(s, reg.email),
  };
}

/** The round a student may start now: the live one, or for staff dry runs the next one. */
function roundToStart(s: AiqSettings, email: string, now: number): { round: WarmupRound; dry: boolean } | null {
  const live = liveWarmup(now);
  if (live) return { round: live, dry: false };
  if (!isDryRunner(s, email)) return null;
  const next = WARMUP_ROUNDS.find((r) => warmupStatus(r, now) === 'upcoming') || WARMUP_ROUNDS[WARMUP_ROUNDS.length - 1];
  return { round: next, dry: true };
}

export async function start(s: AiqSettings, userId: string, now = Date.now()) {
  const reg = await requireRegistration(userId);
  const pick = roundToStart(s, reg.email, now);
  if (!pick) {
    const next = WARMUP_ROUNDS.find((r) => warmupStatus(r, now) === 'upcoming');
    throw new AiqError(403, next ? `The next warm-up opens on ${new Date(next.opens).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}.` : 'The warm-ups are over. See you on 20 December!', 'closed');
  }
  const existing = await current(userId, pick.round.id, now);
  if (existing) {
    if (existing.status === 'submitted') throw new AiqError(409, 'You have already played this warm-up.', 'submitted');
    return view(existing, pick.round, now);
  }
  const pool = bankFor(await store.bank('warmup'), reg.track as Track, 'warmup');
  if (pool.length < WARMUP.questions) throw new AiqError(503, 'This warm-up is being prepared. Please try again in a minute.', 'no_bank');
  const paper = buildPaper(pool, `${pick.round.id}:${userId}`, WARMUP.questions);
  // A late start still ends with the round; a warm-up never runs past it (dry runs excepted).
  const deadline = pick.dry ? now + WARMUP.minutes * 60_000 : Math.min(now + WARMUP.minutes * 60_000, t(pick.round.closes));
  const a = await store.createWarmup({
    user_id: userId,
    round: pick.round.id,
    track: reg.track as Track,
    dry_run: pick.dry,
    question_ids: paper.question_ids,
    option_orders: paper.option_orders,
    started_at: iso(now),
    deadline_at: iso(deadline),
  });
  return view(a!, pick.round, now);
}

export async function get(userId: string, roundId: string, now = Date.now()) {
  await requireRegistration(userId);
  const r = warmupRound(roundId);
  if (!r) throw new AiqError(404, 'Unknown warm-up.');
  const a = await current(userId, r.id, now);
  if (!a) throw new AiqError(404, 'You have not played this warm-up.');
  return view(a, r, now);
}

export async function answer(userId: string, body: any, now = Date.now()) {
  const r = warmupRound(body?.round);
  if (!r) throw new AiqError(404, 'Unknown warm-up.');
  const a = await current(userId, r.id, now);
  if (!a) throw new AiqError(404, 'Start the warm-up first.');
  if (a.status !== 'open') throw new AiqError(409, 'Time is up. Your answers have been submitted.', 'submitted');
  const index = Number(body?.index);
  if (!Number.isInteger(index) || index < 0 || index >= a.question_ids.length) throw new AiqError(400, 'Unknown question.');
  const raw = body?.choice;
  const choice = raw === null || raw === undefined ? null : Number(raw);
  if (choice !== null && (!Number.isInteger(choice) || choice < 0 || choice >= a.option_orders[index].length)) throw new AiqError(400, 'Unknown option.');
  if (!(await store.saveWarmupAnswer(userId, r.id, index, choice, iso(now)))) throw new AiqError(409, 'Time is up. Your answers have been submitted.', 'submitted');
  return { saved: true, index, choice };
}

export async function submit(userId: string, roundId: unknown, now = Date.now(), sentAnswers?: unknown) {
  const r = warmupRound(roundId);
  if (!r) throw new AiqError(404, 'Unknown warm-up.');
  let a = await store.getWarmup(userId, r.id);
  if (!a) throw new AiqError(404, 'Start the warm-up first.');
  const deadline = t(a.deadline_at);
  if (a.status === 'open' && now <= deadline + SUBMIT_GRACE_MS) {
    const late = lateAnswers(sentAnswers, a.answers, a.option_orders.map((o) => o.length));
    if (late && late.length) {
      const at = iso(Math.min(now, deadline - 1));
      for (const l of late) await store.saveWarmupAnswer(userId, r.id, l.index, l.choice, at);
      a = (await store.getWarmup(userId, r.id))!;
    }
  }
  return view(await finishWarmup(a, now), r, now);
}

/** Public board for a round and track. Closes attempts whose time ran out first. */
export async function board(roundId: unknown, trackIn: unknown, now = Date.now()) {
  const r = warmupRound(roundId);
  if (!r) throw new AiqError(404, 'Unknown warm-up.');
  const track = (['junior', 'senior', 'college'].includes(String(trackIn)) ? trackIn : 'college') as Track;
  for (const a of await store.openExpiredWarmups(r.id, iso(now))) await finishWarmup(a, now);
  const rows = await store.warmupBoard(r.id, track, 20);
  return {
    round: r.id,
    label: r.label,
    status: warmupStatus(r, now),
    track,
    rows: rows.map((row, i) => ({
      rank: i + 1,
      name: displayName(row.name, row.track, row.show_name),
      institution: row.institution,
      correct: row.correct,
      time_ms: row.time_ms,
    })),
  };
}

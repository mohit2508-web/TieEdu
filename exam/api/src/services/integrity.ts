import type { Db, Queryable } from '../db/db';
import { appendAudit } from '../audit/ledger';
import { can } from '../auth/permissions';
import { newId } from '../lib/crypto';
import { scoreObjective, type ItemContent } from '../content/rules';
import type { MediaStore } from '../media/storage';
import {
  AFTER_APPEAL_DAYS, APPEAL_DAYS, CODE_SIMILAR_AT, RETENTION_DAYS, canVote, codeShingles, codeSimilarity, isAnswerPair, outcome, rate,
  type Outcome, type Rating, type Signal, type Vote,
} from '../runner/integrity';
import { isBlank } from '../runner/rules';
import { loadContents, loadOwnAttempt, parsePaper, type AttemptRow } from './attempts';
import { staffSeesOrg } from './access';
import { HOUR, audit, bad, staffNames, closeTasksFor, conflict, forbidden, notFound, openTask, requirePerm, str, type StaffCtx } from './context';
import { enqueueAttemptEvent } from './bridge';

/**
 * TiEEdu Exam E4c: integrity after the exam (TIEEDU_EXAM_PORTAL_PLAN.md §7.4, §7.6).
 *
 * 1. When a sitting has closed and every attempt is graded, each attempt gets
 *    a rating (green / amber / red) from what was recorded, plus checks
 *    ACROSS candidates: identical rare wrong answers, near-identical code,
 *    the same network address.
 * 2. Amber and red attempts go to a review queue. A computer never decides:
 *    clearing an amber needs one person, marking anything invalid needs two,
 *    and a disagreement goes to a Proctor Lead.
 * 3. An invalid attempt can be appealed once (14 days); a person who did not
 *    vote on it decides.
 * 4. Pictures are deleted 90 days after the exam (or 30 days after an appeal
 *    closes, if later), never while a review or appeal is open. Every deletion
 *    is logged.
 */

const SYSTEM = 'system';
const DAY = 24 * HOUR;

interface Att extends AttemptRow { exam_id: string; client: Record<string, unknown> | string | null }

// ---------------------------------------------------------------------------
// Computing the ratings for one sitting
// ---------------------------------------------------------------------------

export async function computeSittingIntegrity(db: Db, key: Buffer, sittingId: string, now: Date): Promise<{ attempts: number; amber: number; red: number } | null> {
  const s = (await db.query<{ sitting_id: string; duration_minutes: number }>('SELECT sitting_id, duration_minutes FROM ex_sitting WHERE sitting_id = $1', [sittingId])).rows[0];
  if (!s) throw notFound('Sitting not found.');
  const busy = (await db.query<{ n: string }>(`SELECT COUNT(*)::INT AS n FROM ex_attempt WHERE sitting_id = $1 AND (status = 'in_progress' OR (status = 'submitted' AND score_status <> 'final'))`, [sittingId])).rows[0];
  if (Number(busy.n) > 0) return null; // still running or grading: try later

  const atts = (await db.query<Att>(
    `SELECT a.*, c.exam_id FROM ex_attempt a JOIN ex_candidate c ON c.candidate_id = a.candidate_id WHERE a.sitting_id = $1 AND a.status = 'submitted'`, [sittingId]
  )).rows;
  const ids = atts.map((a) => a.attempt_id);
  const events = new Map<string, Record<string, number>>();
  for (const e of (await db.query<{ attempt_id: string; type: string; n: string }>(
    `SELECT attempt_id, type, COUNT(*)::INT AS n FROM ex_attempt_event WHERE attempt_id = ANY($1) AND dismissed_at IS NULL GROUP BY attempt_id, type`, [ids]
  )).rows) {
    const m = events.get(e.attempt_id) ?? {};
    m[e.type] = Number(e.n);
    events.set(e.attempt_id, m);
  }
  const warns = new Map((await db.query<{ attempt_id: string; n: string }>(`SELECT attempt_id, COUNT(*)::INT AS n FROM ex_proctor_action WHERE attempt_id = ANY($1) AND kind = 'warn' GROUP BY attempt_id`, [ids])).rows.map((r) => [r.attempt_id, Number(r.n)]));

  // ---- checks across candidates ----
  const pairs = new Map<string, IntegrityPair[]>();
  const addPair = (a: Att, b: Att, kind: IntegrityPair['kind'], detail: Record<string, unknown>) => {
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const list = pairs.get(x.attempt_id) ?? [];
      list.push({ kind, otherExamId: y.exam_id, detail: { ...detail, otherAttempt: y.attempt_id } });
      pairs.set(x.attempt_id, list);
    }
  };
  const byId = new Map(atts.map((a) => [a.attempt_id, a]));
  const answers = (await db.query<{ attempt_id: string; item_id: string; response: unknown }>('SELECT attempt_id, item_id, response FROM ex_answer WHERE attempt_id = ANY($1)', [ids])).rows;
  const refs = new Map<string, { item_id: string; version: number; kind: string }>();
  for (const a of atts) for (const sec of parsePaper(a.paper).sections) for (const it of sec.items) refs.set(`${it.item_id}@${it.version}`, it);
  const contents = await loadContents(db, [...refs.values()], key);
  const contentOf = (a: Att, itemId: string): ItemContent | undefined => {
    const it = parsePaper(a.paper).sections.flatMap((x) => x.items).find((x) => x.item_id === itemId);
    return it ? contents.get(`${it.item_id}@${it.version}`) : undefined;
  };

  // 1) identical WRONG objective answers; very common wrong answers are skipped (a shared misconception is not evidence)
  const wrong = new Map<string, Map<string, string>>();
  const codes = new Map<string, Map<string, { code: string; shingles: Set<string> }>>();
  for (const r of answers) {
    const a = byId.get(r.attempt_id)!;
    const c = contentOf(a, r.item_id);
    if (!c || isBlank(r.response)) continue;
    if (c.kind === 'mcq_single' || c.kind === 'mcq_multi' || c.kind === 'numeric' || c.kind === 'fill') {
      const f = scoreObjective(c, r.response);
      if (f !== null && f < 1) {
        const m = wrong.get(r.attempt_id) ?? new Map();
        m.set(r.item_id, JSON.stringify(Array.isArray(r.response) ? [...r.response].map(String).sort() : r.response));
        wrong.set(r.attempt_id, m);
      }
    } else if (c.kind === 'coding') {
      const code = String((r.response as { code?: unknown })?.code ?? '');
      const m = codes.get(r.item_id) ?? new Map();
      m.set(r.attempt_id, { code, shingles: codeShingles(code) });
      codes.set(r.item_id, m);
    }
  }
  // A wrong option picked by more than 15% of the room is a common mistake, not evidence.
  const common = Math.max(5, Math.ceil(atts.length * 0.15));
  const holders = new Map<string, string[]>();
  for (const [aid, m] of wrong) for (const [item, resp] of m) {
    const k = `${item}\u0000${resp}`;
    const l = holders.get(k) ?? [];
    l.push(aid);
    holders.set(k, l);
  }
  const counted = new Map<string, number>();
  for (const [, l] of holders) {
    if (l.length < 2 || l.length > common) continue;
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const k = l[i] < l[j] ? `${l[i]}|${l[j]}` : `${l[j]}|${l[i]}`;
      counted.set(k, (counted.get(k) ?? 0) + 1);
    }
  }
  // Only UNUSUAL shared wrong answers count: the wrong answer half the room picks is evidence of nothing.
  for (const [k, n] of counted) {
    if (n < 2) continue;
    const [x, y] = k.split('|');
    const smaller = Math.min(wrong.get(x)!.size, wrong.get(y)!.size);
    const r = { same: n, share: smaller ? n / smaller : 0 };
    if (isAnswerPair(r)) {
      const isRare = (item: string, resp: string) => (holders.get(`${item}\u0000${resp}`)?.length ?? 0) <= common;
      const items = [...wrong.get(x)!].filter(([item, resp]) => wrong.get(y)!.get(item) === resp && isRare(item, resp)).map(([item]) => item);
      addPair(byId.get(x)!, byId.get(y)!, 'answers', { sameRareWrong: r.same, share: Math.round(r.share * 100) / 100, items });
    }
  }
  // 2) near-identical code on the same question. Code that matches many people is a common
  //    textbook solution, not copying (like a common wrong answer): those matches are left out.
  const commonCode = Math.max(4, Math.ceil(atts.length * 0.1));
  for (const [item, m] of codes) {
    const list = [...m];
    const found: { a: string; b: string; sim: number }[] = [];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const [ai, a] = list[i];
      const [bi, b] = list[j];
      if (Math.min(a.shingles.size, b.shingles.size) / Math.max(1, Math.max(a.shingles.size, b.shingles.size)) < CODE_SIMILAR_AT) continue;
      const sim = codeSimilarity(a.shingles, b.shingles);
      if (sim >= CODE_SIMILAR_AT) found.push({ a: ai, b: bi, sim });
    }
    const count = new Map<string, number>();
    for (const f of found) for (const x of [f.a, f.b]) count.set(x, (count.get(x) ?? 0) + 1);
    for (const f of found) {
      if ((count.get(f.a) ?? 0) > commonCode || (count.get(f.b) ?? 0) > commonCode) continue;
      addPair(byId.get(f.a)!, byId.get(f.b)!, 'code', { item, similarity: Math.round(f.sim * 100) / 100 });
    }
  }
  // 3) the same network address (small groups only: a whole college lab behind one address is normal)
  const byIp = new Map<string, Att[]>();
  for (const a of atts) {
    const c = typeof a.client === 'string' ? JSON.parse(a.client) : a.client;
    const ip = (c as { start?: { ip?: string } } | null)?.start?.ip;
    if (!ip) continue;
    byIp.set(ip, [...(byIp.get(ip) ?? []), a]);
  }
  for (const [ip, l] of byIp) {
    if (l.length < 2 || l.length > 4) continue;
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) addPair(l[i], l[j], 'ip', { ip });
  }

  // ---- rate and store ----
  let amber = 0;
  let red = 0;
  await db.tx(async (q) => {
    for (const a of atts) {
      const used = a.started_at && a.submitted_at ? new Date(a.submitted_at).getTime() - new Date(a.started_at).getTime() - Number((a as unknown as { paused_ms?: number }).paused_ms ?? 0) : null;
      const r = rate({
        submitReason: a.submit_reason,
        strikes: Number(a.strikes),
        events: events.get(a.attempt_id) ?? {},
        proctorWarnings: warns.get(a.attempt_id) ?? 0,
        durationMs: (Number(s.duration_minutes) + Number(a.extra_minutes)) * 60_000,
        usedMs: used,
        scorePct: a.score !== null && Number(a.max_score) > 0 ? (100 * Number(a.score)) / Number(a.max_score) : null,
        pairs: pairs.get(a.attempt_id) ?? [],
      });
      if (r.rating === 'amber') amber++;
      if (r.rating === 'red') red++;
      await storeRating(q, a, sittingId, r, now);
    }
    await q.query('UPDATE ex_sitting SET integrity_at = $1 WHERE sitting_id = $2', [now, sittingId]);
    await appendAudit(q, { actor_type: 'system', actor_id: SYSTEM, action: 'integrity.computed', target_type: 'sitting', target_id: sittingId, detail: { attempts: atts.length, amber, red }, ip: null }, now);
  });
  return { attempts: atts.length, amber, red };
}

interface IntegrityPair { kind: 'answers' | 'code' | 'ip'; otherExamId: string; detail: Record<string, unknown> }

async function storeRating(q: Queryable, a: Att, sittingId: string, r: { rating: Rating; points: number; signals: Signal[] }, now: Date) {
  const cur = (await q.query<{ status: string }>('SELECT status FROM ex_integrity WHERE attempt_id = $1 FOR UPDATE', [a.attempt_id])).rows[0];
  const votes = Number((await q.query<{ n: string }>('SELECT COUNT(*)::INT AS n FROM ex_integrity_vote WHERE attempt_id = $1', [a.attempt_id])).rows[0].n);
  let status = r.rating === 'green' ? 'clear' : 'review';
  // A decision people already made is never undone by a re-run.
  if (cur && (cur.status === 'cleared' || cur.status === 'invalid' || votes > 0)) status = cur.status;
  await q.query(
    `INSERT INTO ex_integrity (attempt_id, sitting_id, rating, points, signals, status, computed_at) VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (attempt_id) DO UPDATE SET rating = EXCLUDED.rating, points = EXCLUDED.points, signals = EXCLUDED.signals, status = EXCLUDED.status, computed_at = EXCLUDED.computed_at`,
    [a.attempt_id, sittingId, r.rating, r.points, JSON.stringify(r.signals), status, now]
  );
  if (status === 'review' && cur?.status !== 'review') {
    await openTask(q, { kind: 'integrity_review', title: `Integrity review (${r.rating}): ${a.exam_id}`, ref_type: 'attempt', ref_id: a.attempt_id, assignee_role: 'integrity_reviewer', dueInMs: DAY }, now);
  }
  if (status === 'clear' && cur?.status === 'review') await closeTasksFor(q, 'attempt', a.attempt_id, 'integrity_review', SYSTEM, now);
  // E8d: tell tieedu.in (bridge attempts only) once the outcome is settled by rule.
  if (status === 'clear') await enqueueAttemptEvent(q, a.attempt_id, 'attempt.reviewed', now, { verdict: 'clear' });
}

/** Background: rate every sitting that has closed and is fully graded. */
export async function integrityDue(db: Db, key: Buffer, now: Date): Promise<number> {
  const due = (await db.query<{ sitting_id: string }>(
    `SELECT sitting_id FROM ex_sitting WHERE integrity_at IS NULL AND status = 'scheduled' AND closes_at < $1 ORDER BY closes_at LIMIT 5`, [now]
  )).rows;
  let n = 0;
  for (const d of due) if (await computeSittingIntegrity(db, key, d.sitting_id, now)) n++;
  return n;
}

/** The exam team can run it again (for example after dismissing flags); decisions already made stay. */
export async function recompute(db: Db, ctx: StaffCtx, key: Buffer, sittingId: string) {
  requirePerm(ctx, 'ex.sitting.manage');
  const s = (await db.query<{ org_id: string; closes_at: Date }>('SELECT org_id, closes_at FROM ex_sitting WHERE sitting_id = $1', [sittingId])).rows[0];
  if (!s) throw notFound('Sitting not found.');
  await orgCheck(db, ctx, s.org_id);
  const out = await computeSittingIntegrity(db, key, sittingId, ctx.now);
  if (!out) throw conflict('Some exams are still running or being graded. Try again when they are done.');
  await db.tx((q) => audit(q, ctx, { action: 'integrity.recomputed', target_type: 'sitting', target_id: sittingId, detail: out }));
  return out;
}

async function orgCheck(q: Queryable, ctx: StaffCtx, orgId: string) {
  if (!(await staffSeesOrg(q, ctx, orgId))) throw forbidden('Ask for access to this organisation first.');
}

// ---------------------------------------------------------------------------
// Review queue
// ---------------------------------------------------------------------------

async function votesOf(q: Queryable, attemptId: string) {
  return (await q.query<{ staff_id: string; vote: 'clear' | 'invalid'; escalation: boolean; note: string; candidate_reason: string | null; created_at: Date }>(
    'SELECT staff_id, vote, escalation, note, candidate_reason, created_at FROM ex_integrity_vote WHERE attempt_id = $1 ORDER BY created_at', [attemptId]
  )).rows;
}
const asVotes = (rows: { staff_id: string; vote: 'clear' | 'invalid'; escalation: boolean }[]): Vote[] => rows.map((v) => ({ staffId: v.staff_id, vote: v.vote, escalation: v.escalation }));

export async function reviewQueue(db: Db, ctx: StaffCtx, f: { show?: unknown }) {
  requirePerm(ctx, 'ex.integrity.review');
  const show = f.show === 'decided' ? 'decided' : 'open';
  const rows = (await db.query<{ attempt_id: string; rating: Rating; points: string; status: string; computed_at: Date; decided_at: Date | null; name: string; exam_id: string; title: string; org_id: string; sitting_id: string }>(
    `SELECT i.attempt_id, i.rating, i.points, i.status, i.computed_at, i.decided_at, c.name, c.exam_id, s.title, s.org_id, s.sitting_id
     FROM ex_integrity i JOIN ex_attempt a ON a.attempt_id = i.attempt_id JOIN ex_candidate c ON c.candidate_id = a.candidate_id JOIN ex_sitting s ON s.sitting_id = i.sitting_id
     WHERE ${show === 'open' ? `i.status = 'review'` : `i.status IN ('cleared','invalid')`}
     ORDER BY ${show === 'open' ? `CASE i.rating WHEN 'red' THEN 0 ELSE 1 END, i.computed_at` : 'i.decided_at DESC'} LIMIT 300`
  )).rows;
  const allVotes = new Map<string, Vote[]>();
  for (const v of (await db.query<{ attempt_id: string; staff_id: string; vote: 'clear' | 'invalid'; escalation: boolean }>(
    'SELECT attempt_id, staff_id, vote, escalation FROM ex_integrity_vote WHERE attempt_id = ANY($1)', [rows.map((r) => r.attempt_id)]
  )).rows) allVotes.set(v.attempt_id, [...(allVotes.get(v.attempt_id) ?? []), { staffId: v.staff_id, vote: v.vote, escalation: v.escalation }]);
  const out = [];
  const isLead = can(ctx.perms, 'ex.integrity.lead');
  for (const r of rows) {
    if (!(await staffSeesOrg(db, ctx, r.org_id))) continue;
    const votes = allVotes.get(r.attempt_id) ?? [];
    const stage = outcome(r.rating, votes);
    out.push({
      attemptId: r.attempt_id, name: r.name, examId: r.exam_id, exam: r.title, sittingId: r.sitting_id, rating: r.rating, points: Number(r.points), status: r.status, stage,
      votes: votes.length, canVote: canVote(votes, ctx.staffId, isLead, stage).ok, computedAt: r.computed_at, decidedAt: r.decided_at,
    });
  }
  const appeals = can(ctx.perms, 'ex.integrity.lead')
    ? (await db.query<{ appeal_id: string; attempt_id: string; created_at: Date; name: string; exam_id: string }>(
        `SELECT p.appeal_id, p.attempt_id, p.created_at, c.name, c.exam_id FROM ex_appeal p JOIN ex_candidate c ON c.candidate_id = p.candidate_id WHERE p.status = 'open' ORDER BY p.created_at`
      )).rows.map((p) => ({ appealId: p.appeal_id, attemptId: p.attempt_id, name: p.name, examId: p.exam_id, at: p.created_at }))
    : [];
  return { items: out, appeals };
}

/** Everything a reviewer needs to decide. Viewing is audited. */
export async function reviewDetail(db: Db, ctx: StaffCtx, attemptId: string) {
  requirePerm(ctx, 'ex.integrity.review');
  const i = (await db.query<{ rating: Rating; points: string; signals: Signal[] | string; status: string; candidate_reason: string | null; computed_at: Date; decided_at: Date | null; sitting_id: string }>(
    'SELECT * FROM ex_integrity WHERE attempt_id = $1', [attemptId]
  )).rows[0];
  if (!i) throw notFound('This attempt has not been rated yet.');
  const a = (await db.query<Att & { name: string; email: string; title: string; org_id: string; level: string; duration_minutes: number }>(
    `SELECT a.*, c.exam_id, c.name, c.email, s.title, s.org_id, s.level, s.duration_minutes FROM ex_attempt a JOIN ex_candidate c ON c.candidate_id = a.candidate_id JOIN ex_sitting s ON s.sitting_id = a.sitting_id WHERE a.attempt_id = $1`, [attemptId]
  )).rows[0];
  await orgCheck(db, ctx, a.org_id);
  const signals = (typeof i.signals === 'string' ? JSON.parse(i.signals) : i.signals) as Signal[];
  // Code pairs: show both programs side by side.
  const compare: Array<{ item: string; other: string; similarity: number; mine: string; theirs: string }> = [];
  for (const sg of signals.filter((x) => x.code === 'pair:code')) {
    const ev = sg.evidence as { item: string; otherAttempt: string; other: string; similarity: number };
    const rows = (await db.query<{ attempt_id: string; response: { code?: string } | string }>('SELECT attempt_id, response FROM ex_answer WHERE item_id = $1 AND attempt_id = ANY($2)', [ev.item, [attemptId, ev.otherAttempt]])).rows;
    const codeOf = (id: string) => {
      const r = rows.find((x) => x.attempt_id === id)?.response;
      return String((typeof r === 'string' ? JSON.parse(r) : r)?.code ?? '');
    };
    compare.push({ item: ev.item, other: ev.other, similarity: ev.similarity, mine: codeOf(attemptId), theirs: codeOf(ev.otherAttempt) });
  }
  const votes = await votesOf(db, attemptId);
  const appeal = (await db.query<{ appeal_id: string; body: string; status: string; decided_by: string | null; decided_at: Date | null; decision_note: string | null; candidate_message: string | null; created_at: Date }>(
    'SELECT * FROM ex_appeal WHERE attempt_id = $1', [attemptId]
  )).rows[0];
  const nm = await staffNames(db, [...votes.map((v) => v.staff_id), appeal?.decided_by]);
  const stage = outcome(i.rating, asVotes(votes));
  const mine = canVote(asVotes(votes), ctx.staffId, can(ctx.perms, 'ex.integrity.lead'), stage);
  await db.tx((q) => audit(q, ctx, { action: 'integrity.evidence_viewed', target_type: 'attempt', target_id: attemptId, detail: {} }));
  return {
    attempt: {
      attemptId, name: a.name, examId: a.exam_id, email: a.email, exam: a.title, level: a.level, submitReason: a.submit_reason, strikes: Number(a.strikes),
      startedAt: a.started_at, submittedAt: a.submitted_at, score: a.score === null ? null : Number(a.score), maxScore: a.max_score === null ? null : Number(a.max_score), minutes: Number(a.duration_minutes),
    },
    integrity: { rating: i.rating, points: Number(i.points), signals, status: i.status, stage, candidateReason: i.candidate_reason, computedAt: i.computed_at, decidedAt: i.decided_at },
    compare,
    votes: votes.map((v) => ({ by: nm(v.staff_id), byId: v.staff_id, vote: v.vote, escalation: v.escalation, note: v.note, candidateReason: v.candidate_reason, at: v.created_at })),
    appeal: appeal ? { appealId: appeal.appeal_id, body: appeal.body, status: appeal.status, decidedBy: nm(appeal.decided_by), decidedAt: appeal.decided_at, note: appeal.decision_note, message: appeal.candidate_message, at: appeal.created_at } : null,
    can: { vote: mine.ok, escalation: mine.escalation, why: mine.why ?? null, decideAppeal: !!appeal && appeal.status === 'open' && can(ctx.perms, 'ex.integrity.lead') && !votes.some((v) => v.staff_id === ctx.staffId) },
  };
}

export async function vote(db: Db, ctx: StaffCtx, attemptId: string, raw: { vote?: unknown; note?: unknown; candidateReason?: unknown }) {
  requirePerm(ctx, 'ex.integrity.review');
  const v = raw.vote === 'clear' ? 'clear' : raw.vote === 'invalid' ? 'invalid' : null;
  if (!v) throw bad('Choose clear or invalid.');
  const note = str(raw.note, 1000);
  const reason = str(raw.candidateReason, 500);
  if (note.length < 15) throw bad('Write what you checked and why (at least 15 characters; the next reviewer reads it).');
  if (v === 'invalid' && reason.length < 20) throw bad('Write the reason the candidate will see (at least 20 characters, plain words, no internal notes).');
  return db.tx(async (q) => {
    const i = (await q.query<{ rating: Rating; status: string; sitting_id: string }>('SELECT rating, status, sitting_id FROM ex_integrity WHERE attempt_id = $1 FOR UPDATE', [attemptId])).rows[0];
    if (!i) throw notFound('This attempt has not been rated yet.');
    const org = (await q.query<{ org_id: string }>('SELECT org_id FROM ex_sitting WHERE sitting_id = $1', [i.sitting_id])).rows[0];
    await orgCheck(q, ctx, org.org_id);
    if (i.status !== 'review') throw conflict('This attempt is not waiting for review.');
    const before = asVotes(await votesOf(q, attemptId));
    const stage = outcome(i.rating, before);
    const ok = canVote(before, ctx.staffId, can(ctx.perms, 'ex.integrity.lead'), stage);
    if (!ok.ok) throw forbidden(ok.why!);
    await q.query(
      `INSERT INTO ex_integrity_vote (vote_id, attempt_id, staff_id, vote, escalation, note, candidate_reason, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [newId(), attemptId, ctx.staffId, v, ok.escalation, note, v === 'invalid' ? reason : null, ctx.now]
    );
    const after = outcome(i.rating, [...before, { staffId: ctx.staffId, vote: v, escalation: ok.escalation }]);
    if (after === 'cleared' || after === 'invalid') {
      const finalReason = after === 'invalid' ? (v === 'invalid' && reason ? reason : (await votesOf(q, attemptId)).reverse().find((x) => x.vote === 'invalid')?.candidate_reason ?? null) : null;
      await q.query('UPDATE ex_integrity SET status = $1, candidate_reason = $2, decided_at = $3 WHERE attempt_id = $4', [after, finalReason, ctx.now, attemptId]);
      // E8d: the decision people made (bridge attempts only).
      await enqueueAttemptEvent(q, attemptId, 'attempt.reviewed', ctx.now, { verdict: after === 'invalid' ? 'invalid' : 'clear' });
      await closeTasksFor(q, 'attempt', attemptId, 'integrity_review', ctx.staffId, ctx.now);
      await closeTasksFor(q, 'attempt', attemptId, 'integrity_escalated', ctx.staffId, ctx.now);
    } else if (after === 'escalated' && stage !== 'escalated') {
      await openTask(q, { kind: 'integrity_escalated', title: 'Two reviewers disagreed: a Proctor Lead decides', ref_type: 'attempt', ref_id: attemptId, assignee_role: 'proctor_lead', dueInMs: DAY }, ctx.now);
    }
    await audit(q, ctx, { action: 'integrity.vote', target_type: 'attempt', target_id: attemptId, detail: { vote: v, escalation: ok.escalation, outcome: after } });
    return { outcome: after as Outcome };
  });
}

// ---------------------------------------------------------------------------
// Candidate: the decision and one appeal
// ---------------------------------------------------------------------------

/** Only a final "invalid" (and what happened to an appeal) is shown; reviews in progress are not. */
export async function candidateIntegrity(q: Queryable, attemptId: string, now: Date) {
  const i = (await q.query<{ status: string; candidate_reason: string | null; decided_at: Date | null }>('SELECT status, candidate_reason, decided_at FROM ex_integrity WHERE attempt_id = $1', [attemptId])).rows[0];
  const appeal = (await q.query<{ status: string; candidate_message: string | null; created_at: Date; decided_at: Date | null }>('SELECT status, candidate_message, created_at, decided_at FROM ex_appeal WHERE attempt_id = $1', [attemptId])).rows[0];
  if (!i || (i.status !== 'invalid' && !appeal)) return null;
  const by = i.decided_at ? new Date(new Date(i.decided_at).getTime() + APPEAL_DAYS * DAY) : null;
  return {
    status: i.status === 'invalid' ? 'invalid' : 'cleared',
    reason: i.candidate_reason,
    decidedAt: i.decided_at,
    appeal: appeal ? { status: appeal.status, message: appeal.candidate_message, at: appeal.created_at, decidedAt: appeal.decided_at } : null,
    canAppeal: i.status === 'invalid' && !appeal && !!by && now < by,
    appealBy: by,
  };
}

export async function fileAppeal(db: Db, candidateId: string, attemptId: string, raw: { body?: unknown }, now: Date) {
  const body = str(raw.body, 2000);
  if (body.length < 30) throw bad('Explain what happened in your own words (at least 30 characters).');
  return db.tx(async (q) => {
    const { a } = await loadOwnAttempt(q, candidateId, attemptId, true);
    const info = await candidateIntegrity(q, a.attempt_id, now);
    if (!info || info.status !== 'invalid') throw conflict('There is no decision to appeal.');
    if (info.appeal) throw conflict('You have already appealed this decision. An exam can be appealed once.');
    if (!info.canAppeal) throw conflict(`Appeals close ${APPEAL_DAYS} days after the decision.`);
    const id = newId();
    await q.query(`INSERT INTO ex_appeal (appeal_id, attempt_id, candidate_id, body, created_at) VALUES ($1,$2,$3,$4,$5)`, [id, attemptId, candidateId, body, now]);
    await openTask(q, { kind: 'appeal_decide', title: 'Decide an appeal (a person who did not review it)', ref_type: 'appeal', ref_id: id, assignee_role: 'proctor_lead', dueInMs: 3 * DAY }, now);
    await appendAudit(q, { actor_type: 'candidate', actor_id: candidateId, action: 'integrity.appealed', target_type: 'attempt', target_id: attemptId, detail: { appeal_id: id }, ip: null }, now);
    return { ok: true, appealId: id };
  });
}

/** A third person: not one of the reviewers who voted. */
export async function decideAppeal(db: Db, ctx: StaffCtx, appealId: string, raw: { overturn?: unknown; note?: unknown; message?: unknown }) {
  requirePerm(ctx, 'ex.integrity.lead');
  const note = str(raw.note, 1000);
  const message = str(raw.message, 1000);
  if (note.length < 15) throw bad('Write what you checked (at least 15 characters).');
  if (message.length < 20) throw bad('Write the answer the candidate will read (at least 20 characters).');
  const overturn = raw.overturn === true;
  return db.tx(async (q) => {
    const p = (await q.query<{ appeal_id: string; attempt_id: string; status: string }>('SELECT * FROM ex_appeal WHERE appeal_id = $1 FOR UPDATE', [appealId])).rows[0];
    if (!p) throw notFound('Appeal not found.');
    if (p.status !== 'open') throw conflict('This appeal was already decided.');
    const org = (await q.query<{ org_id: string }>('SELECT s.org_id FROM ex_attempt a JOIN ex_sitting s ON s.sitting_id = a.sitting_id WHERE a.attempt_id = $1', [p.attempt_id])).rows[0];
    await orgCheck(q, ctx, org.org_id);
    if ((await votesOf(q, p.attempt_id)).some((v) => v.staff_id === ctx.staffId)) throw forbidden('You reviewed this attempt. A person who did not review it must decide the appeal.');
    await q.query(`UPDATE ex_appeal SET status = $1, decided_by = $2, decided_at = $3, decision_note = $4, candidate_message = $5 WHERE appeal_id = $6`, [overturn ? 'overturned' : 'upheld', ctx.staffId, ctx.now, note, message, appealId]);
    if (overturn) {
      await q.query(`UPDATE ex_integrity SET status = 'cleared', candidate_reason = NULL, decided_at = $1 WHERE attempt_id = $2`, [ctx.now, p.attempt_id]);
      // E8d: the appeal overturned "invalid" (bridge attempts only).
      await enqueueAttemptEvent(q, p.attempt_id, 'attempt.review_changed', ctx.now, { verdict: 'clear' });
      const released = (await q.query(
        `SELECT 1 FROM ex_drive_slot ds JOIN ex_attempt a ON a.sitting_id = ds.sitting_id JOIN ex_drive_round r ON r.round_id = ds.round_id WHERE a.attempt_id = $1 AND r.results_status = 'released'`, [p.attempt_id]
      )).rows.length;
      if (released) await openTask(q, { kind: 'appeal_after_release', title: 'Appeal overturned after results were released: tell the organisation and offer a re-test', ref_type: 'attempt', ref_id: p.attempt_id, assignee_role: 'ops_manager', dueInMs: 2 * DAY }, ctx.now);
    }
    await closeTasksFor(q, 'appeal', appealId, 'appeal_decide', ctx.staffId, ctx.now);
    await audit(q, ctx, { action: overturn ? 'integrity.appeal_overturned' : 'integrity.appeal_upheld', target_type: 'attempt', target_id: p.attempt_id, detail: { appeal_id: appealId } });
    return { status: overturn ? 'overturned' : 'upheld' };
  });
}

// ---------------------------------------------------------------------------
// Retention: pictures are deleted on time, and every deletion is logged
// ---------------------------------------------------------------------------

export async function purgeMedia(db: Db, store: MediaStore | null, now: Date): Promise<number> {
  if (!store) return 0;
  const rows = (await db.query<{ media_id: string; object_key: string; attempt_id: string }>(
    `SELECT m.media_id, m.object_key, m.attempt_id FROM ex_media m
     JOIN ex_attempt a ON a.attempt_id = m.attempt_id JOIN ex_sitting s ON s.sitting_id = a.sitting_id
     LEFT JOIN ex_appeal p ON p.attempt_id = m.attempt_id
     LEFT JOIN ex_integrity i ON i.attempt_id = m.attempt_id
     WHERE m.status <> 'deleted' AND m.kind NOT IN ('answer_file','answer_audio') AND s.closes_at < $1
       AND (p.appeal_id IS NULL OR (p.status <> 'open' AND p.decided_at < $2))
       AND (i.status IS NULL OR i.status <> 'review')
       AND a.status = 'submitted'
     ORDER BY m.created_at LIMIT 500`,
    [new Date(now.getTime() - RETENTION_DAYS * DAY), new Date(now.getTime() - AFTER_APPEAL_DAYS * DAY)]
  )).rows;
  if (!rows.length) return 0;
  const done: string[] = [];
  for (const r of rows) {
    try {
      await store.remove(r.object_key);
      done.push(r.media_id);
    } catch (e) {
      console.error('[exam-api] picture delete failed:', (e as Error).message);
    }
  }
  if (done.length) {
    await db.tx(async (q) => {
      await q.query(`UPDATE ex_media SET status = 'deleted', deleted_at = $1 WHERE media_id = ANY($2)`, [now, done]);
      await appendAudit(q, { actor_type: 'system', actor_id: SYSTEM, action: 'retention.media_deleted', target_type: 'media', target_id: null, detail: { count: done.length, attempts: [...new Set(rows.filter((r) => done.includes(r.media_id)).map((r) => r.attempt_id))].length }, ip: null }, now);
    });
  }
  return done.length;
}

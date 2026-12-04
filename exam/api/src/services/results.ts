import type { Db, Queryable } from '../db/db';
import { appendAudit } from '../audit/ledger';
import { checkerProblem } from '../auth/rules';
import { blueprintTotals } from '../content/rules';
import { newAdmitCode } from '../drives/rules';
import { cleanRule, decide, decisionsHash, histogram, percentiles, ranks, type ResultRow, type ShortlistRule } from '../drives/results';
import { getPublishedVersion } from './assessments';
import { computeSittingIntegrity } from './integrity';

/** E4c: how an attempt's integrity shows in results. */
const integrityOf = (a: { integrity: string | null } | undefined): { flagged: boolean; integrity: 'clear' | 'review' | 'invalid' | null } => {
  if (!a) return { flagged: false, integrity: null };
  const v = a.integrity === 'invalid' ? 'invalid' : a.integrity === 'review' ? 'review' : 'clear';
  return { flagged: v === 'review', integrity: v };
};
import { requireOrgPerm } from './orgWorkspace';
import type { OrgCtx } from './orgAuth';
import { bad, conflict, forbidden, notFound, requirePerm, str, type StaffCtx } from './context';

/**
 * Round results (TIEEDU_EXAM_PORTAL_PLAN.md §4.3, §4.6, §5): compute from
 * the attempts, apply the organisation's shortlist rule and overrides, and
 * release only when a SECOND person (another owner, or the exam team)
 * approves exactly what was proposed. Releasing opens the next round for
 * those shortlisted and shows candidates their result.
 */

interface RoundRow {
  round_id: string; drive_id: string; seq: number; title: string; kind: 'assessment' | 'interview'; assessment_id: string | null; version: number | null;
  shortlist_rule: ShortlistRule | string; show_scores: boolean; results_status: 'not_ready' | 'draft' | 'pending_release' | 'released';
  results_hash: string | null; results_proposed_by: string | null; results_proposed_at: Date | null; results_released_by: string | null; results_released_at: Date | null;
  org_id: string; drive_title: string;
}
const rule = (r: RoundRow): ShortlistRule => (typeof r.shortlist_rule === 'string' ? JSON.parse(r.shortlist_rule) : r.shortlist_rule);

async function loadRound(q: Queryable, roundId: string, lock = false): Promise<RoundRow> {
  const r = (await q.query<RoundRow>(`SELECT r.*, d.org_id, d.title AS drive_title FROM ex_drive_round r JOIN ex_drive d ON d.drive_id = r.drive_id WHERE r.round_id = $1${lock ? ' FOR UPDATE OF r' : ''}`, [roundId])).rows[0];
  if (!r) throw notFound('Round not found.');
  return r;
}
async function loadOwnRound(q: Queryable, ctx: OrgCtx, roundId: string, lock = false) {
  const r = await loadRound(q, roundId, lock);
  if (r.org_id !== ctx.orgId) throw notFound('Round not found.');
  return r;
}

async function sectionsOf(q: Queryable, r: RoundRow) {
  if (r.kind !== 'assessment' || !r.assessment_id || !r.version) return [];
  const v = await getPublishedVersion(q, r.assessment_id, r.version);
  if (!v) return [];
  return v.spec.sections.map((s) => ({ key: s.key, title: s.title, max: s.slots.reduce((a, x) => a + x.count, 0) * s.marks.correct, minutes: s.minutes, total: blueprintTotals(v.spec).maxMarks }));
}

interface StoredRow {
  candidate_id: string; appeared: boolean; score: string | null; max_score: string | null; percentile: string | null; rank: number | null; section_scores: ResultRow['section_scores'] | string | null;
  submit_reason: string | null; strikes: number; flagged: boolean; integrity: 'clear' | 'review' | 'invalid' | null; interview: 'pass' | 'fail' | null; interview_note: string | null; decision: string | null; decision_reason: string | null;
  override: 'include' | 'exclude' | null; override_reason: string | null; score_code: string | null;
}
const asResultRow = (s: StoredRow): ResultRow => ({
  candidate_id: s.candidate_id, appeared: s.appeared, score: s.score === null ? null : Number(s.score),
  section_scores: s.section_scores === null ? null : typeof s.section_scores === 'string' ? JSON.parse(s.section_scores) : s.section_scores,
  flagged: s.flagged, integrity: s.integrity, override: s.override, override_reason: s.override_reason, interview: s.interview,
});

async function storedRows(q: Queryable, roundId: string) {
  return (await q.query<StoredRow & { name: string; exam_id: string; email: string; phone: string | null; profile: Record<string, unknown> | string }>(
    `SELECT rr.*, c.name, c.exam_id, c.email, c.phone, reg.profile FROM ex_round_result rr JOIN ex_candidate c ON c.candidate_id = rr.candidate_id
     JOIN ex_drive_round r ON r.round_id = rr.round_id LEFT JOIN ex_drive_registration reg ON reg.drive_id = r.drive_id AND reg.candidate_id = rr.candidate_id
     WHERE rr.round_id = $1 ORDER BY rr.score DESC NULLS LAST, c.name`, [roundId]
  )).rows;
}

// ---------------------------------------------------------------------------
// Organisation side
// ---------------------------------------------------------------------------

export async function roundResults(db: Db, ctx: OrgCtx, roundId: string) {
  requireOrgPerm(ctx, 'org.results.view');
  const r = await loadOwnRound(db, ctx, roundId);
  const rows = await storedRows(db, roundId);
  const decisions = r.results_status === 'released' ? null : decide(rows.map(asResultRow), rule(r), r.kind);
  const proposer = r.results_proposed_by?.startsWith('org:') ? (await db.query<{ name: string }>('SELECT name FROM ex_org_member WHERE member_id = $1', [r.results_proposed_by.slice(4)])).rows[0]?.name : r.results_proposed_by;
  return {
    round: { roundId: r.round_id, driveId: r.drive_id, seq: r.seq, title: r.title, kind: r.kind, rule: rule(r), showScores: r.show_scores, status: r.results_status, proposedBy: proposer ?? null, proposedByMe: r.results_proposed_by === `org:${ctx.memberId}`, proposedAt: r.results_proposed_at, releasedAt: r.results_released_at },
    sections: await sectionsOf(db, r),
    rows: rows.map((x, i) => {
      const d = decisions ? decisions[i] : { decision: x.decision, reason: x.decision_reason ?? '' };
      return {
        candidateId: x.candidate_id, name: x.name, examId: x.exam_id, email: x.email, college: (typeof x.profile === 'string' ? JSON.parse(x.profile) : x.profile)?.college ?? '',
        appeared: x.appeared, score: x.score === null ? null : Number(x.score), maxScore: x.max_score === null ? null : Number(x.max_score), percentile: x.percentile === null ? null : Number(x.percentile), rank: x.rank,
        sections: asResultRow(x).section_scores, flagged: x.flagged, integrity: x.integrity, submitReason: x.submit_reason, strikes: x.strikes, interview: x.interview, interviewNote: x.interview_note,
        override: x.override, overrideReason: x.override_reason, decision: d.decision, reason: d.reason,
      };
    }),
  };
}

const orgAudit = (q: Queryable, ctx: OrgCtx, action: string, r: RoundRow, detail: Record<string, unknown> = {}) =>
  appendAudit(q, { actor_type: 'org_member', actor_id: ctx.memberId, action, target_type: 'drive', target_id: r.drive_id, detail: { round_id: r.round_id, ...detail }, ip: ctx.ip }, ctx.now);

const editable = (r: RoundRow) => {
  if (r.results_status === 'released') throw conflict('These results are released and final.');
  if (r.results_status === 'pending_release') throw conflict('Release has been proposed. Withdraw the proposal to change anything.');
};

/** Builds (or rebuilds) the result rows from the attempts. Overrides and interview entries are kept. */
export async function computeResults(db: Db, ctx: OrgCtx, roundId: string, key: Buffer) {
  requireOrgPerm(ctx, 'org.results.manage');
  // E4c: every slot of the round gets its integrity rating first (it needs the whole cohort).
  for (const s of (await db.query<{ sitting_id: string }>(
    `SELECT t.sitting_id FROM ex_drive_slot s JOIN ex_sitting t ON t.sitting_id = s.sitting_id JOIN ex_drive_round r ON r.round_id = s.round_id JOIN ex_drive d ON d.drive_id = r.drive_id
     WHERE s.round_id = $1 AND d.org_id = $2 AND t.integrity_at IS NULL AND t.closes_at <= $3`, [roundId, ctx.orgId, ctx.now]
  )).rows) await computeSittingIntegrity(db, key, s.sitting_id, ctx.now);
  return db.tx(async (q) => {
    const r = await loadOwnRound(q, ctx, roundId, true);
    editable(r);
    const people = (await q.query<{ candidate_id: string; status: string }>(`SELECT candidate_id, status FROM ex_round_candidate WHERE round_id = $1 AND status IN ('eligible','booked')`, [roundId])).rows;
    if (!people.length) throw bad('Nobody is in this round yet.');
    let rows: Omit<StoredRow, 'interview' | 'interview_note' | 'override' | 'override_reason' | 'decision' | 'decision_reason' | 'score_code'>[] = [];
    if (r.kind === 'assessment') {
      const slots = (await q.query<{ sitting_id: string; closes_at: Date }>('SELECT s.sitting_id, t.closes_at FROM ex_drive_slot s JOIN ex_sitting t ON t.sitting_id = s.sitting_id WHERE s.round_id = $1 AND t.status = $2', [roundId, 'scheduled'])).rows;
      const open = slots.filter((s) => new Date(s.closes_at) > ctx.now);
      if (open.length) throw conflict(`${open.length} slot(s) have not finished yet. Results can be computed after the last slot closes.`);
      const attempts = (await q.query<{ attempt_id: string; candidate_id: string; status: string; score: string | null; max_score: string | null; section_scores: unknown; score_status: string; submit_reason: string | null; strikes: number; integrity: string | null }>(
        `SELECT a.attempt_id, a.candidate_id, a.status, a.score, a.max_score, a.section_scores, a.score_status, a.submit_reason, a.strikes, i.status AS integrity
         FROM ex_attempt a LEFT JOIN ex_integrity i ON i.attempt_id = a.attempt_id WHERE a.sitting_id = ANY($1)`, [slots.map((s) => s.sitting_id)]
      )).rows;
      const pending = attempts.filter((a) => a.status === 'in_progress' || (a.status === 'submitted' && a.score_status !== 'final'));
      if (pending.length) throw conflict(`${pending.length} exam(s) are still running or being graded. Try again in a few minutes, or ask the TiEEdu Exam team to re-run failed grading.`);
      rows = people.map((p) => {
        const a = attempts.find((x) => x.candidate_id === p.candidate_id && x.status === 'submitted');
        const secs = a ? ((typeof a.section_scores === 'string' ? JSON.parse(a.section_scores) : a.section_scores) as { key: string; title: string; score: number }[]).map((s) => ({ key: s.key, title: s.title, score: s.score })) : null;
        return { candidate_id: p.candidate_id, appeared: !!a, score: a ? a.score : null, max_score: a ? a.max_score : null, percentile: null, rank: null, section_scores: secs, submit_reason: a?.submit_reason ?? null, strikes: a?.strikes ?? 0, ...integrityOf(a) };
      });
      const appeared = rows.filter((x) => x.appeared);
      const scores = appeared.map((x) => Number(x.score));
      const pcts = percentiles(scores);
      const rk = ranks(scores);
      appeared.forEach((x, i) => {
        x.percentile = String(pcts[i]);
        x.rank = rk[i];
      });
    } else {
      rows = people.map((p) => ({ candidate_id: p.candidate_id, appeared: true, score: null, max_score: null, percentile: null, rank: null, section_scores: null, submit_reason: null, strikes: 0, flagged: false, integrity: null }));
    }
    for (const x of rows) {
      await q.query(
        `INSERT INTO ex_round_result (round_id, candidate_id, attempt_id, appeared, score, max_score, percentile, rank, section_scores, submit_reason, strikes, flagged, computed_at, integrity)
         VALUES ($1,$2,NULL,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (round_id, candidate_id) DO UPDATE SET appeared = EXCLUDED.appeared, score = EXCLUDED.score, max_score = EXCLUDED.max_score, percentile = EXCLUDED.percentile, rank = EXCLUDED.rank,
           section_scores = EXCLUDED.section_scores, submit_reason = EXCLUDED.submit_reason, strikes = EXCLUDED.strikes, flagged = EXCLUDED.flagged, computed_at = EXCLUDED.computed_at, integrity = EXCLUDED.integrity`,
        [roundId, x.candidate_id, x.appeared, x.score, x.max_score, x.percentile, x.rank, x.section_scores ? JSON.stringify(x.section_scores) : null, x.submit_reason, x.strikes, x.flagged, ctx.now, x.integrity]
      );
    }
    await q.query(`UPDATE ex_drive_round SET results_status = 'draft' WHERE round_id = $1`, [roundId]);
    await orgAudit(q, ctx, 'results.computed', r, { people: rows.length, appeared: rows.filter((x) => x.appeared).length });
    return { people: rows.length, appeared: rows.filter((x) => x.appeared).length };
  });
}

export async function setRule(db: Db, ctx: OrgCtx, roundId: string, raw: { rule?: unknown; showScores?: unknown }) {
  requireOrgPerm(ctx, 'org.results.manage');
  return db.tx(async (q) => {
    const r = await loadOwnRound(q, ctx, roundId, true);
    editable(r);
    if (r.kind !== 'assessment') throw bad('Interview rounds are decided by the interview results.');
    const { rule: clean, errors } = cleanRule(raw.rule, (await sectionsOf(q, r)).map((s) => ({ key: s.key, max: s.max })));
    if (errors.length) throw bad(errors.join(' '));
    const show = raw.showScores !== false;
    await q.query('UPDATE ex_drive_round SET shortlist_rule = $1, show_scores = $2 WHERE round_id = $3', [JSON.stringify(clean), show, roundId]);
    await orgAudit(q, ctx, 'results.rule_set', r, { rule: clean, show_scores: show });
    return { rule: clean };
  });
}

export async function setOverride(db: Db, ctx: OrgCtx, roundId: string, candidateId: string, raw: { override?: unknown; reason?: unknown }) {
  requireOrgPerm(ctx, 'org.results.manage');
  const o = raw.override === 'include' || raw.override === 'exclude' ? raw.override : null;
  const reason = str(raw.reason, 300);
  if (o && reason.length < 5) throw bad('Write the reason (it is recorded in the audit log).');
  return db.tx(async (q) => {
    const r = await loadOwnRound(q, ctx, roundId, true);
    editable(r);
    const res = await q.query('UPDATE ex_round_result SET override = $1, override_reason = $2, override_by = $3 WHERE round_id = $4 AND candidate_id = $5 RETURNING candidate_id', [o, o ? reason : null, o ? `org:${ctx.memberId}` : null, roundId, candidateId]);
    if (!res.rows.length) throw notFound('Compute the results first.');
    await orgAudit(q, ctx, o ? 'results.override_set' : 'results.override_cleared', r, { candidate_id: candidateId, override: o, reason: reason || undefined });
    return { ok: true };
  });
}

export async function setInterview(db: Db, ctx: OrgCtx, roundId: string, candidateId: string, raw: { result?: unknown; note?: unknown }) {
  requireOrgPerm(ctx, 'org.results.manage');
  const result = raw.result === 'pass' || raw.result === 'fail' ? raw.result : null;
  if (!result) throw bad('Choose pass or fail.');
  return db.tx(async (q) => {
    const r = await loadOwnRound(q, ctx, roundId, true);
    editable(r);
    if (r.kind !== 'interview') throw bad('This is not an interview round.');
    const res = await q.query('UPDATE ex_round_result SET interview = $1, interview_note = $2 WHERE round_id = $3 AND candidate_id = $4 RETURNING candidate_id', [result, str(raw.note, 1000) || null, roundId, candidateId]);
    if (!res.rows.length) throw notFound('Load the candidates first (Compute).');
    await orgAudit(q, ctx, 'results.interview_set', r, { candidate_id: candidateId, result });
    return { ok: true };
  });
}

/** Maker: freezes the current decisions (by hash) and asks for a second person. */
export async function proposeRelease(db: Db, ctx: OrgCtx, roundId: string) {
  requireOrgPerm(ctx, 'org.results.manage');
  return db.tx(async (q) => {
    const r = await loadOwnRound(q, ctx, roundId, true);
    if (r.results_status !== 'draft') throw conflict(r.results_status === 'not_ready' ? 'Compute the results first.' : 'Not in draft.');
    const stored = await storedRows(q, roundId);
    // E4c: no release while an integrity review is open, or if decisions changed since Compute.
    const inReview = stored.filter((x) => x.integrity === 'review').length;
    if (inReview) throw conflict(`${inReview} attempt(s) are still in integrity review by the TiEEdu Exam team. When it is finished, press Compute again, then propose.`);
    const live = (await q.query<{ n: string }>(
      `SELECT COUNT(*)::INT AS n FROM ex_round_result rr JOIN ex_drive_slot ds ON ds.round_id = rr.round_id JOIN ex_attempt a ON a.sitting_id = ds.sitting_id AND a.candidate_id = rr.candidate_id
       JOIN ex_integrity i ON i.attempt_id = a.attempt_id WHERE rr.round_id = $1 AND COALESCE(rr.integrity, 'clear') <> (CASE WHEN i.status IN ('clear','cleared') THEN 'clear' ELSE i.status END)`, [roundId]
    )).rows[0];
    if (Number(live.n)) throw conflict('Integrity decisions changed since you computed. Press Compute again, then propose.');
    const ds = decide(stored.map(asResultRow), rule(r), r.kind);
    const undecided = ds.filter((d) => d.decision === null).length;
    if (undecided) throw bad(`${undecided} candidate(s) have no decision yet (enter their interview result).`);
    const hash = decisionsHash(ds);
    await q.query(`UPDATE ex_drive_round SET results_status = 'pending_release', results_hash = $1, results_proposed_by = $2, results_proposed_at = $3 WHERE round_id = $4`, [hash, `org:${ctx.memberId}`, ctx.now, roundId]);
    await orgAudit(q, ctx, 'results.release_proposed', r, { hash, shortlisted: ds.filter((d) => d.decision === 'shortlisted').length, rejected: ds.filter((d) => d.decision === 'rejected').length });
    return { status: 'pending_release', shortlisted: ds.filter((d) => d.decision === 'shortlisted').length };
  });
}

export async function withdrawProposal(db: Db, ctx: OrgCtx, roundId: string) {
  requireOrgPerm(ctx, 'org.results.manage');
  return db.tx(async (q) => {
    const r = await loadOwnRound(q, ctx, roundId, true);
    if (r.results_status !== 'pending_release') throw conflict('Nothing is waiting for release.');
    await q.query(`UPDATE ex_drive_round SET results_status = 'draft', results_hash = NULL, results_proposed_by = NULL, results_proposed_at = NULL WHERE round_id = $1`, [roundId]);
    await orgAudit(q, ctx, 'results.release_withdrawn', r);
    return { status: 'draft' };
  });
}

type Approver = { kind: 'org'; ctx: OrgCtx } | { kind: 'staff'; ctx: StaffCtx };

/**
 * Checker: another owner of the organisation, or the TiEEdu Exam team
 * (ex.results.release). The decisions must be exactly what was proposed.
 */
export async function approveRelease(db: Db, who: Approver, roundId: string) {
  const actorRef = who.kind === 'org' ? `org:${who.ctx.memberId}` : `staff:${who.ctx.staffId}`;
  const now = who.ctx.now;
  return db.tx(async (q) => {
    const r = await loadRound(q, roundId, true);
    if (who.kind === 'org') {
      if (r.org_id !== who.ctx.orgId) throw notFound('Round not found.');
      requireOrgPerm(who.ctx, 'org.results.release');
    } else {
      requirePerm(who.ctx, 'ex.results.release');
    }
    if (r.results_status !== 'pending_release') throw conflict('Nothing is waiting for release.');
    const problem = checkerProblem(r.results_proposed_by, actorRef);
    if (problem) throw forbidden(problem);
    const rows = await storedRows(q, roundId);
    const ds = decide(rows.map(asResultRow), rule(r), r.kind);
    if (decisionsHash(ds) !== r.results_hash) throw conflict('The results changed after they were proposed. Ask for them to be proposed again.');
    const next = (await q.query<{ round_id: string }>('SELECT round_id FROM ex_drive_round WHERE drive_id = $1 AND seq = $2', [r.drive_id, r.seq + 1])).rows[0];
    for (const d of ds) {
      await q.query('UPDATE ex_round_result SET decision = $1, decision_reason = $2, score_code = COALESCE(score_code, $3) WHERE round_id = $4 AND candidate_id = $5', [d.decision, d.reason, newAdmitCode(), roundId, d.candidate_id]);
      await q.query('UPDATE ex_round_candidate SET status = $1, updated_at = $2 WHERE round_id = $3 AND candidate_id = $4', [d.decision, now, roundId, d.candidate_id]);
      if (next && d.decision === 'shortlisted') {
        await q.query(`INSERT INTO ex_round_candidate (round_id, candidate_id, status, created_at, updated_at) VALUES ($1,$2,'eligible',$3,$3) ON CONFLICT DO NOTHING`, [next.round_id, d.candidate_id, now]);
      }
    }
    await q.query(`UPDATE ex_drive_round SET results_status = 'released', results_released_by = $1, results_released_at = $2 WHERE round_id = $3`, [actorRef, now, roundId]);
    await appendAudit(q, { actor_type: who.kind === 'org' ? 'org_member' : 'staff', actor_id: who.kind === 'org' ? who.ctx.memberId : who.ctx.staffId, action: 'results.released', target_type: 'drive', target_id: r.drive_id, detail: { round_id: roundId, hash: r.results_hash, maker: r.results_proposed_by, shortlisted: ds.filter((d) => d.decision === 'shortlisted').length, next_round: next?.round_id ?? null }, ip: who.ctx.ip }, now);
    return { status: 'released', shortlisted: ds.filter((d) => d.decision === 'shortlisted').length, nextRoundOpened: !!next };
  });
}

// ---------------------------------------------------------------------------
// Reports and exports
// ---------------------------------------------------------------------------

export async function driveReport(db: Db, ctx: OrgCtx, driveId: string) {
  requireOrgPerm(ctx, 'org.results.view');
  const d = (await db.query<{ org_id: string; title: string }>('SELECT org_id, title FROM ex_drive WHERE drive_id = $1', [driveId])).rows[0];
  if (!d || d.org_id !== ctx.orgId) throw notFound('Drive not found.');
  const registered = Number((await db.query<{ n: string }>(`SELECT COUNT(*)::INT AS n FROM ex_drive_registration WHERE drive_id = $1 AND status = 'registered'`, [driveId])).rows[0].n);
  const rounds = (await db.query<RoundRow>(`SELECT r.*, '' AS org_id, '' AS drive_title FROM ex_drive_round r WHERE r.drive_id = $1 ORDER BY r.seq`, [driveId])).rows;
  const out = [];
  for (const r of rounds) {
    const c = (await db.query<{ status: string; n: string }>('SELECT status, COUNT(*)::INT AS n FROM ex_round_candidate WHERE round_id = $1 GROUP BY status', [r.round_id])).rows;
    const by = Object.fromEntries(c.map((x) => [x.status, Number(x.n)]));
    const res = (await db.query<{ appeared: boolean; score: string | null; max_score: string | null; section_scores: ResultRow['section_scores'] | string | null }>('SELECT appeared, score, max_score, section_scores FROM ex_round_result WHERE round_id = $1', [r.round_id])).rows;
    const appeared = res.filter((x) => x.appeared && x.score !== null);
    const secs = await sectionsOf(db, { ...r, org_id: ctx.orgId, drive_title: d.title });
    const sectionAverages = secs.map((s) => {
      const vals = appeared.map((x) => ((typeof x.section_scores === 'string' ? JSON.parse(x.section_scores) : x.section_scores) || []).find((y: { key: string }) => y.key === s.key)?.score ?? 0);
      return { key: s.key, title: s.title, max: s.max, average: vals.length ? Math.round((vals.reduce((a: number, b: number) => a + b, 0) / vals.length) * 10) / 10 : null };
    });
    out.push({
      roundId: r.round_id, seq: r.seq, title: r.title, kind: r.kind, resultsStatus: r.results_status,
      funnel: { inRound: Object.values(by).reduce((a, b) => a + b, 0) - (by.withdrawn ?? 0), booked: (by.booked ?? 0) + (by.shortlisted ?? 0) + (by.rejected ?? 0), appeared: r.kind === 'assessment' ? appeared.length : null, shortlisted: by.shortlisted ?? 0, rejected: by.rejected ?? 0 },
      histogram: r.kind === 'assessment' && appeared.length ? histogram(appeared.map((x) => Number(x.score) / Math.max(1, Number(x.max_score)))) : null,
      sectionAverages,
    });
  }
  const colleges = (await db.query<{ college: string; registered: string }>(
    `SELECT COALESCE(NULLIF(profile->>'college',''),'(not given)') AS college, COUNT(*)::INT AS registered FROM ex_drive_registration WHERE drive_id = $1 AND status = 'registered' GROUP BY 1 ORDER BY 2 DESC LIMIT 50`, [driveId]
  )).rows;
  const shortlistedByCollege = (await db.query<{ college: string; n: string }>(
    `SELECT COALESCE(NULLIF(reg.profile->>'college',''),'(not given)') AS college, COUNT(DISTINCT rc.candidate_id)::INT AS n FROM ex_round_candidate rc JOIN ex_drive_round r ON r.round_id = rc.round_id
     JOIN ex_drive_registration reg ON reg.drive_id = r.drive_id AND reg.candidate_id = rc.candidate_id
     WHERE r.drive_id = $1 AND rc.status = 'shortlisted' AND r.seq = (SELECT MAX(r2.seq) FROM ex_drive_round r2 JOIN ex_round_candidate rc2 ON rc2.round_id = r2.round_id WHERE r2.drive_id = $1 AND rc2.status = 'shortlisted') GROUP BY 1`, [driveId]
  )).rows;
  return {
    drive: { title: d.title, registered },
    rounds: out,
    colleges: colleges.map((c) => ({ college: c.college, registered: Number(c.registered), furthestShortlisted: Number(shortlistedByCollege.find((x) => x.college === c.college)?.n ?? 0) })),
  };
}

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function roundCsv(db: Db, ctx: OrgCtx, roundId: string) {
  const data = await roundResults(db, ctx, roundId);
  const secs = data.sections;
  const head = ['exam_id', 'name', 'email', 'college', 'appeared', 'score', 'max', 'percentile', 'rank', ...secs.map((s) => `section_${s.key}`), 'flagged', 'interview', 'decision', 'reason'];
  const lines = [head.join(',')];
  for (const r of data.rows) {
    lines.push([r.examId, r.name, r.email, r.college, r.appeared, r.score, r.maxScore, r.percentile, r.rank, ...secs.map((s) => r.sections?.find((x) => x.key === s.key)?.score ?? ''), r.flagged, r.interview, r.decision, r.reason].map(cell).join(','));
  }
  await db.tx((q) => appendAudit(q, { actor_type: 'org_member', actor_id: ctx.memberId, action: 'results.exported', target_type: 'drive', target_id: data.round.driveId, detail: { round_id: roundId, rows: data.rows.length }, ip: ctx.ip }, ctx.now));
  return { filename: `round-${data.round.seq}-results.csv`, csv: lines.join('\n') };
}

// ---------------------------------------------------------------------------
// Exam team and public
// ---------------------------------------------------------------------------

export async function pendingReleases(db: Db, ctx: StaffCtx) {
  requirePerm(ctx, 'ex.results.release');
  return (await db.query(`SELECT r.round_id, r.seq, r.title, r.kind, r.results_proposed_at, d.title AS drive_title, o.name AS org_name FROM ex_drive_round r JOIN ex_drive d ON d.drive_id = r.drive_id JOIN ex_org o ON o.org_id = d.org_id WHERE r.results_status = 'pending_release' ORDER BY r.results_proposed_at`)).rows;
}

/** What a candidate sees after release: the decision; scores only if the organisation shows them. */
export async function candidateResults(q: Queryable, candidateId: string, roundIds: string[]) {
  if (!roundIds.length) return [];
  const rows = (await q.query<StoredRow & { round_id: string; show_scores: boolean; results_released_at: Date }>(
    `SELECT rr.*, r.show_scores, r.results_released_at FROM ex_round_result rr JOIN ex_drive_round r ON r.round_id = rr.round_id WHERE rr.candidate_id = $1 AND rr.round_id = ANY($2) AND r.results_status = 'released'`, [candidateId, roundIds]
  )).rows;
  return rows.map((x) => ({
    roundId: x.round_id,
    decision: x.decision,
    reason: x.override ? 'Decided by the organisation.' : x.decision_reason,
    code: x.score_code,
    releasedAt: x.results_released_at,
    scores: x.show_scores && x.appeared && x.score !== null ? { score: Number(x.score), max: Number(x.max_score), percentile: x.percentile === null ? null : Number(x.percentile), sections: asResultRow(x).section_scores } : null,
  }));
}

export async function verifyScorecard(db: Db, code: string) {
  const x = (await db.query<StoredRow & { name: string; exam_id: string; drive_title: string; org_name: string; round_title: string; show_scores: boolean; results_released_at: Date }>(
    `SELECT rr.*, c.name, c.exam_id, d.title AS drive_title, o.name AS org_name, r.title AS round_title, r.show_scores, r.results_released_at FROM ex_round_result rr
     JOIN ex_candidate c ON c.candidate_id = rr.candidate_id JOIN ex_drive_round r ON r.round_id = rr.round_id JOIN ex_drive d ON d.drive_id = r.drive_id JOIN ex_org o ON o.org_id = d.org_id
     WHERE rr.score_code = $1 AND r.results_status = 'released'`, [String(code).toUpperCase().slice(0, 20)]
  )).rows[0];
  if (!x) throw notFound('No released result has this code.');
  const mask = (s: string) => s.split(' ').map((w) => (w.length <= 1 ? w : `${w[0]}${'•'.repeat(Math.min(6, w.length - 1))}`)).join(' ');
  return {
    name: mask(x.name), examId: `${x.exam_id.slice(0, 5)}••${x.exam_id.slice(-2)}`, org: x.org_name, drive: x.drive_title, round: x.round_title, decision: x.decision, releasedAt: x.results_released_at,
    scores: x.show_scores && x.appeared && x.score !== null ? { score: Number(x.score), max: Number(x.max_score), percentile: x.percentile === null ? null : Number(x.percentile) } : null,
  };
}

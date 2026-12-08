import crypto from 'node:crypto';
import type { Db, Queryable } from '../db/db';
import { newId } from '../lib/crypto';
import { blueprintTotals } from '../content/rules';
import { CONTEST_FORMATS, certificates, cleanBoardName, freezeAt, leaderboard, slugOk, type EntryResult, type Row } from '../contest/rules';
import { getPublishedVersion } from './assessments';
import { staffSeesOrg } from './access';
import { TIEEDU_ORG } from './content';
import { createSitting } from './sittings';
import { computeSittingIntegrity } from './integrity';
import { audit, bad, conflict, forbidden, notFound, requirePerm, str, type StaffCtx } from './context';

/**
 * TiEEdu Exam E7a: contests (TIEEDU_EXAM_PORTAL_PLAN.md §4.7). The exam team
 * creates a contest on a published assessment; publishing creates the contest
 * exam (everyone starts together) and an optional practice round. Candidates
 * register with a public leaderboard name, alone or in a team. The board is
 * live, frozen for the last minutes, and final only after the integrity check.
 */

interface ContestRow {
  contest_id: string; org_id: string; slug: string; title: string; tagline: string; description: string; rules: string; format: string; team_size: number;
  assessment_id: string; practice_assessment_id: string | null; level: string; registration_opens_at: Date; registration_closes_at: Date; starts_at: Date;
  freeze_minutes: number; winners: number; merit_percent: number; sponsors: { name: string; url: string | null }[] | string; sitting_id: string | null; practice_sitting_id: string | null;
  status: 'draft' | 'published' | 'final' | 'cancelled'; results_published_at: Date | null; created_at: Date;
}
const sponsorsOf = (c: ContestRow) => (typeof c.sponsors === 'string' ? JSON.parse(c.sponsors) : c.sponsors) as { name: string; url: string | null }[];

async function load(q: Queryable, by: { id?: string; slug?: string }) {
  const c = (await q.query<ContestRow>(`SELECT * FROM ex_contest WHERE ${by.id ? 'contest_id' : 'slug'} = $1`, [by.id ?? by.slug])).rows[0];
  if (!c) throw notFound('Contest not found.');
  return c;
}
async function endsAt(q: Queryable, c: ContestRow): Promise<Date | null> {
  if (!c.sitting_id) return null;
  const s = (await q.query<{ opens_at: Date; duration_minutes: number }>('SELECT opens_at, duration_minutes FROM ex_sitting WHERE sitting_id = $1', [c.sitting_id])).rows[0];
  return s ? new Date(new Date(s.opens_at).getTime() + Number(s.duration_minutes) * 60_000) : null;
}
type Phase = 'draft' | 'cancelled' | 'upcoming' | 'registration' | 'live' | 'ended' | 'final';
function phase(c: ContestRow, ends: Date | null, now: Date): Phase {
  if (c.status === 'draft' || c.status === 'cancelled' || c.status === 'final') return c.status;
  if (now < new Date(c.registration_opens_at)) return 'upcoming';
  if (now < new Date(c.starts_at)) return 'registration';
  if (ends && now < ends) return 'live';
  return 'ended';
}

// ---------------------------------------------------------------------------
// Exam team
// ---------------------------------------------------------------------------

function readContest(raw: Record<string, unknown>) {
  const slug = str(raw.slug, 60).toLowerCase();
  const title = str(raw.title, 120);
  const format = CONTEST_FORMATS.includes(raw.format as never) ? (raw.format as string) : '';
  const teamSize = Math.round(Number(raw.teamSize ?? 1));
  const level = ['L0', 'L1', 'L2'].includes(String(raw.level)) ? String(raw.level) : 'L1';
  const d = (k: string) => new Date(String(raw[k] ?? ''));
  const regOpen = d('registrationOpensAt');
  const regClose = d('registrationClosesAt');
  const starts = d('startsAt');
  const freeze = Math.round(Number(raw.freezeMinutes ?? 15));
  const winners = Math.round(Number(raw.winners ?? 3));
  const merit = Math.round(Number(raw.meritPercent ?? 10));
  const sponsors = (Array.isArray(raw.sponsors) ? raw.sponsors : []).slice(0, 5).map((s: any) => ({ name: str(s?.name, 60), url: /^https:\/\/[^\s"<>]+$/.test(String(s?.url ?? '')) ? String(s.url).slice(0, 200) : null })).filter((s) => s.name.length >= 2);
  if (!slugOk(slug)) throw bad('The web address (slug) uses lowercase letters, digits and dashes, 3 to 60 characters.');
  if (title.length < 5) throw bad('Give the contest a title.');
  if (!format) throw bad('Choose quiz or coding.');
  if (!Number.isInteger(teamSize) || teamSize < 1 || teamSize > 4) throw bad('Team size: 1 (solo) to 4.');
  if ([regOpen, regClose, starts].some((x) => Number.isNaN(x.getTime()))) throw bad('Set the registration dates and the start time.');
  if (!(regOpen < regClose && regClose <= starts)) throw bad('Registration must open, then close, no later than the start.');
  if (!Number.isInteger(freeze) || freeze < 0 || freeze > 60) throw bad('Freeze the board for 0 to 60 minutes.');
  if (!Number.isInteger(winners) || winners < 1 || winners > 10) throw bad('Winners: 1 to 10.');
  if (!Number.isInteger(merit) || merit < 0 || merit > 50) throw bad('Merit certificates: top 0 to 50%.');
  return {
    slug, title, format, teamSize, level, regOpen, regClose, starts, freeze, winners, merit, sponsors,
    tagline: str(raw.tagline, 160), description: str(raw.description, 4000), rules: str(raw.rules, 4000),
    assessmentId: str(raw.assessmentId, 64), practiceAssessmentId: str(raw.practiceAssessmentId, 64) || null, orgId: str(raw.orgId, 64) || TIEEDU_ORG,
  };
}

async function orgOk(q: Queryable, ctx: StaffCtx, orgId: string) {
  if (!(await staffSeesOrg(q, ctx, orgId))) throw forbidden('Ask for access to this organisation first.');
}

export async function createContest(db: Db, ctx: StaffCtx, raw: Record<string, unknown>) {
  requirePerm(ctx, 'ex.contest.manage');
  const c = readContest(raw);
  return db.tx(async (q) => {
    await orgOk(q, ctx, c.orgId);
    for (const id of [c.assessmentId, c.practiceAssessmentId].filter(Boolean) as string[]) {
      const a = (await q.query<{ latest_version: number | null }>('SELECT latest_version FROM ex_assessment WHERE assessment_id = $1', [id])).rows[0];
      if (!a?.latest_version) throw bad('Choose a published assessment.');
    }
    if ((await q.query('SELECT 1 FROM ex_contest WHERE slug = $1', [c.slug])).rows.length) throw conflict('That web address is taken.');
    const id = newId();
    await q.query(
      `INSERT INTO ex_contest (contest_id, org_id, slug, title, tagline, description, rules, format, team_size, assessment_id, practice_assessment_id, level, registration_opens_at, registration_closes_at, starts_at, freeze_minutes, winners, merit_percent, sponsors, created_by, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$21)`,
      [id, c.orgId, c.slug, c.title, c.tagline, c.description, c.rules, c.format, c.teamSize, c.assessmentId, c.practiceAssessmentId, c.level, c.regOpen, c.regClose, c.starts, c.freeze, c.winners, c.merit, JSON.stringify(c.sponsors), ctx.staffId, ctx.now]
    );
    await audit(q, ctx, { action: 'contest.created', target_type: 'contest', target_id: id, detail: { slug: c.slug, format: c.format, team_size: c.teamSize } });
    return { contestId: id };
  });
}

/** Publishing creates the contest exam (everyone starts at the same time) and the practice round. */
export async function publishContest(db: Db, ctx: StaffCtx, contestId: string) {
  requirePerm(ctx, 'ex.contest.manage');
  requirePerm(ctx, 'ex.sitting.manage');
  const c = await load(db, { id: contestId });
  await orgOk(db, ctx, c.org_id);
  if (c.status !== 'draft') throw conflict('Only a draft can be published.');
  if (new Date(c.starts_at) <= ctx.now) throw conflict('The start time has passed. Edit the contest first.');
  const v = await getPublishedVersion(db, c.assessment_id, Number((await db.query<{ v: number }>('SELECT latest_version AS v FROM ex_assessment WHERE assessment_id = $1', [c.assessment_id])).rows[0].v));
  const minutes = blueprintTotals(v!.spec).minutes;
  const main = await createSitting(db, ctx, { assessmentId: c.assessment_id, title: c.title, mode: 'scheduled', level: c.level, opensAt: new Date(c.starts_at).toISOString(), closesAt: new Date(new Date(c.starts_at).getTime() + (minutes + 10) * 60_000).toISOString(), lobbyMinutes: 30 });
  let practice: string | null = null;
  if (c.practice_assessment_id) {
    const opens = new Date(Math.max(ctx.now.getTime() + 60_000, new Date(c.registration_opens_at).getTime()));
    practice = (await createSitting(db, { ...ctx, now: new Date(opens.getTime() - 60_000) }, { assessmentId: c.practice_assessment_id, title: `${c.title}: practice round`, mode: 'window', level: 'L0', opensAt: opens.toISOString(), closesAt: new Date(new Date(c.starts_at).getTime() - 5 * 60_000).toISOString() })).sittingId;
  }
  await db.tx(async (q) => {
    await q.query(`UPDATE ex_contest SET status = 'published', sitting_id = $1, practice_sitting_id = $2, updated_at = $3 WHERE contest_id = $4`, [main.sittingId, practice, ctx.now, contestId]);
    await audit(q, ctx, { action: 'contest.published', target_type: 'contest', target_id: contestId, detail: { sitting_id: main.sittingId, practice_sitting_id: practice } });
  });
  return { sittingId: main.sittingId, practiceSittingId: practice };
}

export async function listContests(db: Db, ctx: StaffCtx) {
  requirePerm(ctx, 'ex.contest.manage');
  const rows = (await db.query<ContestRow & { entries: string }>(`SELECT c.*, (SELECT COUNT(*)::INT FROM ex_contest_entry e WHERE e.contest_id = c.contest_id) AS entries FROM ex_contest c ORDER BY c.starts_at DESC LIMIT 200`)).rows;
  const out = [];
  for (const c of rows) out.push({ contestId: c.contest_id, slug: c.slug, title: c.title, format: c.format, teamSize: Number(c.team_size), startsAt: c.starts_at, status: c.status, phase: phase(c, await endsAt(db, c), ctx.now), entries: Number(c.entries) });
  return { contests: out };
}

async function entries(q: Queryable, c: ContestRow): Promise<EntryResult[]> {
  if (!c.sitting_id) return [];
  return (await q.query<{ candidate_id: string; team_id: string | null; board_name: string; submitted_at: Date | null; started_at: Date | null; paused_ms: string | null; score: string | null; score_status: string | null; status: string | null; integrity: string | null }>(
    `SELECT e.candidate_id, e.team_id, e.board_name, a.submitted_at, a.started_at, a.paused_ms, a.score, a.score_status, a.status, i.status AS integrity
     FROM ex_contest_entry e LEFT JOIN ex_attempt a ON a.sitting_id = $2 AND a.candidate_id = e.candidate_id LEFT JOIN ex_integrity i ON i.attempt_id = a.attempt_id
     WHERE e.contest_id = $1`, [c.contest_id, c.sitting_id]
  )).rows.map((r) => ({
    candidateId: r.candidate_id,
    teamId: r.team_id,
    board: r.board_name,
    submittedAt: r.status === 'submitted' && r.submitted_at ? new Date(r.submitted_at) : null,
    // Only a final score counts (coding answers are graded after submit).
    score: r.status === 'submitted' && r.score_status === 'final' && r.score !== null ? Number(r.score) : null,
    timeMs: r.submitted_at && r.started_at ? new Date(r.submitted_at).getTime() - new Date(r.started_at).getTime() - Number(r.paused_ms ?? 0) : null,
    integrity: r.integrity === 'invalid' ? 'invalid' : r.integrity === 'review' ? 'review' : r.integrity ? 'clear' : null,
  }));
}
async function teamNames(q: Queryable, contestId: string) {
  return new Map((await q.query<{ team_id: string; name: string }>('SELECT team_id, name FROM ex_contest_team WHERE contest_id = $1', [contestId])).rows.map((r) => [r.team_id, r.name]));
}

export async function staffContest(db: Db, ctx: StaffCtx, contestId: string) {
  requirePerm(ctx, 'ex.contest.manage');
  const c = await load(db, { id: contestId });
  await orgOk(db, ctx, c.org_id);
  const ends = await endsAt(db, c);
  const es = await entries(db, c);
  return {
    contest: { ...publicFields(c), contestId, status: c.status, phase: phase(c, ends, ctx.now), endsAt: ends, sittingId: c.sitting_id, practiceSittingId: c.practice_sitting_id },
    counts: { registered: es.length, submitted: es.filter((e) => e.submittedAt).length, underReview: es.filter((e) => e.integrity === 'review').length, invalid: es.filter((e) => e.integrity === 'invalid').length },
    live: leaderboard(es, await teamNames(db, contestId)).slice(0, 200),
  };
}

/** After the contest: the integrity check must be done and every review closed; then ranks and certificates are final. */
export async function publishResults(db: Db, ctx: StaffCtx, key: Buffer, contestId: string) {
  requirePerm(ctx, 'ex.contest.manage');
  const c = await load(db, { id: contestId });
  await orgOk(db, ctx, c.org_id);
  if (c.status !== 'published' || !c.sitting_id) throw conflict('Only a published contest that has run can get final results.');
  const closes = (await db.query<{ closes_at: Date; integrity_at: Date | null }>('SELECT closes_at, integrity_at FROM ex_sitting WHERE sitting_id = $1', [c.sitting_id])).rows[0];
  if (new Date(closes.closes_at) > ctx.now) throw conflict('The contest has not finished yet.');
  if (!closes.integrity_at && !(await computeSittingIntegrity(db, key, c.sitting_id, ctx.now))) throw conflict('Some answers are still being graded or marked. Try again when that is done.');
  const es = await entries(db, c);
  const open = es.filter((e) => e.integrity === 'review').length;
  if (open) throw conflict(`${open} attempt(s) are still in integrity review. Final ranks are published only after every review is closed.`);
  const teams = await teamNames(db, contestId);
  const board = leaderboard(es, teams, { final: true });
  const certs = certificates(board, Number(c.winners), Number(c.merit_percent));
  return db.tx(async (q) => {
    let issued = 0;
    for (const r of board) {
      const cert = certs.get(r.key)!;
      const members = es.filter((e) => (r.key.startsWith('team:') ? `team:${e.teamId}` === r.key : `solo:${e.candidateId}` === r.key) && e.submittedAt && e.integrity !== 'invalid');
      for (const m of members) {
        await q.query(
          `INSERT INTO ex_certificate (code, contest_id, candidate_id, team_name, kind, rank, score, of_total, issued_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (contest_id, candidate_id) DO NOTHING`,
          [certCode(), contestId, m.candidateId, r.key.startsWith('team:') ? r.board : null, cert.kind, cert.rank, r.score, board.length, ctx.now]
        );
        issued++;
      }
    }
    await q.query(`UPDATE ex_contest SET status = 'final', results_published_at = $1, updated_at = $1 WHERE contest_id = $2`, [ctx.now, contestId]);
    await audit(q, ctx, { action: 'contest.results_published', target_type: 'contest', target_id: contestId, detail: { ranked: board.length, certificates: issued, invalid: es.filter((e) => e.integrity === 'invalid').length } });
    return { ranked: board.length, certificates: issued };
  });
}
const certCode = () => {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return 'C-' + [...crypto.randomBytes(10)].map((b) => A[b % A.length]).join('');
};

// ---------------------------------------------------------------------------
// Public and candidates
// ---------------------------------------------------------------------------

function publicFields(c: ContestRow) {
  return {
    slug: c.slug, title: c.title, tagline: c.tagline, description: c.description, rules: c.rules, format: c.format, teamSize: Number(c.team_size), level: c.level,
    registrationOpensAt: c.registration_opens_at, registrationClosesAt: c.registration_closes_at, startsAt: c.starts_at, freezeMinutes: Number(c.freeze_minutes),
    winners: Number(c.winners), meritPercent: Number(c.merit_percent), sponsors: sponsorsOf(c), practice: !!c.practice_sitting_id,
  };
}

export async function publicContests(db: Db, now: Date) {
  const rows = (await db.query<ContestRow & { entries: string }>(
    `SELECT c.*, (SELECT COUNT(*)::INT FROM ex_contest_entry e WHERE e.contest_id = c.contest_id) AS entries FROM ex_contest c WHERE c.status IN ('published','final') ORDER BY c.starts_at DESC LIMIT 100`
  )).rows;
  const out = [];
  for (const c of rows) out.push({ ...publicFields(c), phase: phase(c, await endsAt(db, c), now), entries: Number(c.entries) });
  return { contests: out };
}

export async function publicContest(db: Db, slug: string, now: Date, candidateId: string | null) {
  const c = await load(db, { slug });
  if (c.status === 'draft' || c.status === 'cancelled') throw notFound('Contest not found.');
  const ends = await endsAt(db, c);
  let mine: Record<string, unknown> | null = null;
  if (candidateId) {
    const e = (await db.query<{ team_id: string | null; board_name: string }>('SELECT team_id, board_name FROM ex_contest_entry WHERE contest_id = $1 AND candidate_id = $2', [c.contest_id, candidateId])).rows[0];
    if (e) {
      const t = e.team_id ? (await db.query<{ name: string; join_code: string; captain_id: string }>('SELECT name, join_code, captain_id FROM ex_contest_team WHERE team_id = $1', [e.team_id])).rows[0] : null;
      const members = e.team_id ? (await db.query<{ board_name: string }>('SELECT board_name FROM ex_contest_entry WHERE team_id = $1 ORDER BY registered_at', [e.team_id])).rows.map((r) => r.board_name) : [];
      const cert = (await db.query<{ code: string; kind: string; rank: number }>('SELECT code, kind, rank FROM ex_certificate WHERE contest_id = $1 AND candidate_id = $2', [c.contest_id, candidateId])).rows[0];
      mine = { boardName: e.board_name, team: t ? { name: t.name, joinCode: t.captain_id === candidateId ? t.join_code : null, members } : null, sittingId: c.sitting_id, practiceSittingId: c.practice_sitting_id, certificate: cert ? { code: cert.code, kind: cert.kind, rank: Number(cert.rank) } : null };
    }
  }
  const count = Number((await db.query<{ n: string }>('SELECT COUNT(*)::INT AS n FROM ex_contest_entry WHERE contest_id = $1', [c.contest_id])).rows[0].n);
  return { contest: { ...publicFields(c), phase: phase(c, ends, now), endsAt: ends, entries: count }, mine };
}

export async function register(db: Db, candidateId: string, slug: string, raw: { boardName?: unknown; consent?: unknown; createTeam?: unknown; joinCode?: unknown }, now: Date) {
  const board = cleanBoardName(raw.boardName);
  if (!board) throw bad('Choose a leaderboard name: 3 to 30 letters or digits (no e-mail or link). It is shown publicly.');
  if (raw.consent !== true) throw bad('Agree that your leaderboard name, score and rank are shown publicly.');
  return db.tx(async (q) => {
    const c = (await q.query<ContestRow>('SELECT * FROM ex_contest WHERE slug = $1 FOR UPDATE', [slug])).rows[0];
    if (!c || c.status !== 'published') throw notFound('Contest not found.');
    if (now < new Date(c.registration_opens_at)) throw conflict('Registration has not opened yet.');
    if (now >= new Date(c.registration_closes_at)) throw conflict('Registration has closed.');
    if ((await q.query('SELECT 1 FROM ex_contest_entry WHERE contest_id = $1 AND candidate_id = $2', [c.contest_id, candidateId])).rows.length) throw conflict('You are already registered.');
    if ((await q.query('SELECT 1 FROM ex_contest_entry WHERE contest_id = $1 AND lower(board_name) = lower($2)', [c.contest_id, board])).rows.length) throw conflict('That leaderboard name is taken in this contest. Choose another.');
    let teamId: string | null = null;
    let joinCode: string | null = null;
    if (Number(c.team_size) > 1) {
      const create = str(raw.createTeam, 40);
      const code = str(raw.joinCode, 12).toUpperCase();
      if (!create && !code) throw bad('This is a team contest: create a team or join one with its code.');
      if (create) {
        if (!cleanBoardName(create)) throw bad('Team name: 3 to 30 letters or digits.');
        if ((await q.query('SELECT 1 FROM ex_contest_team WHERE contest_id = $1 AND lower(name) = lower($2)', [c.contest_id, create])).rows.length) throw conflict('That team name is taken.');
        teamId = newId();
        joinCode = crypto.randomBytes(4).toString('hex').toUpperCase();
        await q.query('INSERT INTO ex_contest_team (team_id, contest_id, name, join_code, captain_id, created_at) VALUES ($1,$2,$3,$4,$5,$6)', [teamId, c.contest_id, cleanBoardName(create), joinCode, candidateId, now]);
      } else {
        const t = (await q.query<{ team_id: string }>('SELECT team_id FROM ex_contest_team WHERE contest_id = $1 AND join_code = $2 FOR UPDATE', [c.contest_id, code])).rows[0];
        if (!t) throw notFound('No team in this contest has that code.');
        const n = Number((await q.query<{ n: string }>('SELECT COUNT(*)::INT AS n FROM ex_contest_entry WHERE team_id = $1', [t.team_id])).rows[0].n);
        if (n >= Number(c.team_size)) throw conflict(`That team is full (${c.team_size} members).`);
        teamId = t.team_id;
      }
    }
    await q.query('INSERT INTO ex_contest_entry (contest_id, candidate_id, team_id, board_name, consent_at, registered_at) VALUES ($1,$2,$3,$4,$5,$5)', [c.contest_id, candidateId, teamId, board, now]);
    for (const sid of [c.sitting_id, c.practice_sitting_id].filter(Boolean) as string[]) {
      await q.query('INSERT INTO ex_sitting_candidate (sitting_id, candidate_id, added_by, created_at) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [sid, candidateId, 'contest', now]);
    }
    return { ok: true, teamJoinCode: joinCode };
  });
}

/** The public board: live, then frozen for the last minutes, then final. Cached for 10 seconds. */
const boardCache = new Map<string, { at: number; value: unknown }>();
export async function publicBoard(db: Db, slug: string, now: Date) {
  const hit = boardCache.get(slug);
  if (hit && now.getTime() - hit.at < 10_000) return hit.value;
  const c = await load(db, { slug });
  if (c.status === 'draft' || c.status === 'cancelled') throw notFound('Contest not found.');
  const ends = await endsAt(db, c);
  const ph = phase(c, ends, now);
  const es = await entries(db, c);
  const teams = await teamNames(db, c.contest_id);
  let rows: Row[];
  let frozen = false;
  if (c.status === 'final') {
    rows = leaderboard(es, teams, { final: true });
  } else {
    const fz = ends ? freezeAt(ends, Number(c.freeze_minutes)) : null;
    frozen = !!fz && now >= fz && Number(c.freeze_minutes) > 0;
    rows = leaderboard(es, teams, { upTo: frozen ? fz : null });
  }
  const value = {
    contest: { slug: c.slug, title: c.title, phase: ph, format: c.format, teamSize: Number(c.team_size), endsAt: ends, freezeMinutes: Number(c.freeze_minutes) },
    frozen,
    final: c.status === 'final',
    rows: rows.slice(0, 500).map((r) => ({ rank: r.rank, name: r.board, members: Number(c.team_size) > 1 ? r.members : undefined, score: r.score, minutes: Math.round(r.timeMs / 6000) / 10, underReview: c.status === 'final' ? undefined : r.underReview })),
    total: rows.length,
  };
  boardCache.set(slug, { at: now.getTime(), value });
  return value;
}
export const clearBoardCache = () => boardCache.clear();

/** The candidate's own certificates (with their full name, for printing). */
export async function myCertificates(db: Db, candidateId: string) {
  const rows = (await db.query<{ code: string; kind: string; rank: number; score: string; of_total: number; issued_at: Date; team_name: string | null; title: string; slug: string; name: string; org: string }>(
    `SELECT x.code, x.kind, x.rank, x.score, x.of_total, x.issued_at, x.team_name, c.title, c.slug, d.name, o.name AS org FROM ex_certificate x JOIN ex_contest c ON c.contest_id = x.contest_id JOIN ex_candidate d ON d.candidate_id = x.candidate_id JOIN ex_org o ON o.org_id = c.org_id
     WHERE x.candidate_id = $1 ORDER BY x.issued_at DESC`, [candidateId]
  )).rows;
  return { certificates: rows.map((r) => ({ code: r.code, kind: r.kind, rank: Number(r.rank), score: Number(r.score), ofTotal: Number(r.of_total), issuedAt: r.issued_at, team: r.team_name, contest: r.title, slug: r.slug, name: r.name, org: r.org })) };
}

/** Anyone can check a certificate; the name is masked. */
export async function verifyCertificate(db: Db, code: string) {
  const r = (await db.query<{ kind: string; rank: number; of_total: number; issued_at: Date; team_name: string | null; withdrawn_at: Date | null; title: string; slug: string; name: string; board_name: string; org: string }>(
    `SELECT x.kind, x.rank, x.of_total, x.issued_at, x.team_name, x.withdrawn_at, c.title, c.slug, d.name, e.board_name, o.name AS org FROM ex_certificate x JOIN ex_contest c ON c.contest_id = x.contest_id JOIN ex_candidate d ON d.candidate_id = x.candidate_id
     JOIN ex_contest_entry e ON e.contest_id = x.contest_id AND e.candidate_id = x.candidate_id JOIN ex_org o ON o.org_id = c.org_id WHERE x.code = $1`, [String(code).toUpperCase().slice(0, 20)]
  )).rows[0];
  if (!r) throw notFound('No certificate has this code.');
  // E9c: the holder deleted their account: the certificate no longer names anyone.
  if (r.withdrawn_at) return { valid: false, withdrawn: true, contest: r.title, slug: r.slug, org: r.org, issuedAt: r.issued_at };
  const mask = (s: string) => s.split(' ').map((w) => (w.length <= 1 ? w : `${w[0]}${'•'.repeat(Math.min(6, w.length - 1))}`)).join(' ');
  return { valid: true, name: mask(r.name), boardName: r.board_name, kind: r.kind, rank: Number(r.rank), ofTotal: Number(r.of_total), team: r.team_name, contest: r.title, slug: r.slug, org: r.org, issuedAt: r.issued_at };
}


// ---------------------------------------------------------------------------
// E7b: share cards, the public integrity report, sitemap data
// ---------------------------------------------------------------------------

/**
 * A result anyone can share: the leaderboard name (never the real name),
 * rank, "top X%", contest. Checked against our records by its code, so it
 * cannot be faked by editing a screenshot.
 */
export async function shareCard(db: Db, code: string) {
  const r = (await db.query<{ kind: string; rank: number; of_total: number; score: string; issued_at: Date; team_name: string | null; title: string; slug: string; board_name: string; org: string; format: string }>(
    `SELECT x.kind, x.rank, x.of_total, x.score, x.issued_at, x.team_name, c.title, c.slug, c.format, e.board_name, o.name AS org FROM ex_certificate x JOIN ex_contest c ON c.contest_id = x.contest_id
     JOIN ex_contest_entry e ON e.contest_id = x.contest_id AND e.candidate_id = x.candidate_id JOIN ex_org o ON o.org_id = c.org_id WHERE x.code = $1 AND x.withdrawn_at IS NULL`, [String(code).toUpperCase().slice(0, 20)]
  )).rows[0];
  if (!r) throw notFound('No result has this code.');
  const top = Math.max(1, Math.ceil((100 * Number(r.rank)) / Math.max(1, Number(r.of_total))));
  return { code: String(code).toUpperCase(), boardName: r.board_name, team: r.team_name, kind: r.kind, rank: Number(r.rank), ofTotal: Number(r.of_total), topPercent: top, score: Number(r.score), contest: r.title, slug: r.slug, format: r.format, org: r.org, issuedAt: r.issued_at };
}

/** Counts of 1–4 are shown as "fewer than 5", so nobody in a small contest can be singled out. */
export const SMALL = 5;
const blur = (n: number) => (n > 0 && n < SMALL ? `fewer than ${SMALL}` : String(n));

/** After final results: how fairness was checked, as counts only (plan §7.4, §11). */
export async function integrityReport(db: Db, slug: string) {
  const c = await load(db, { slug });
  if (c.status !== 'final' || !c.sitting_id) throw notFound('The report is published with the final results.');
  const r = (await db.query<{ registered: string; finished: string; reviewed: string; invalid: string; cleared: string; appeals: string; appeals_open: string; overturned: string }>(
    `SELECT
       (SELECT COUNT(*)::INT FROM ex_contest_entry WHERE contest_id = $1) AS registered,
       (SELECT COUNT(*)::INT FROM ex_attempt WHERE sitting_id = $2 AND status = 'submitted') AS finished,
       (SELECT COUNT(*)::INT FROM ex_integrity WHERE sitting_id = $2 AND (status IN ('cleared','invalid') OR EXISTS (SELECT 1 FROM ex_integrity_vote v WHERE v.attempt_id = ex_integrity.attempt_id))) AS reviewed,
       (SELECT COUNT(*)::INT FROM ex_integrity WHERE sitting_id = $2 AND status = 'invalid') AS invalid,
       (SELECT COUNT(*)::INT FROM ex_integrity WHERE sitting_id = $2 AND status = 'cleared') AS cleared,
       (SELECT COUNT(*)::INT FROM ex_appeal p JOIN ex_attempt a ON a.attempt_id = p.attempt_id WHERE a.sitting_id = $2) AS appeals,
       (SELECT COUNT(*)::INT FROM ex_appeal p JOIN ex_attempt a ON a.attempt_id = p.attempt_id WHERE a.sitting_id = $2 AND p.status = 'open') AS appeals_open,
       (SELECT COUNT(*)::INT FROM ex_appeal p JOIN ex_attempt a ON a.attempt_id = p.attempt_id WHERE a.sitting_id = $2 AND p.status = 'overturned') AS overturned`,
    [c.contest_id, c.sitting_id]
  )).rows[0];
  const finished = Number(r.finished);
  return {
    contest: c.title,
    level: c.level,
    finished: blur(finished),
    registered: blur(Number(r.registered)),
    reviewedByPeople: blur(Number(r.reviewed)),
    clearedAfterReview: blur(Number(r.cleared)),
    invalid: blur(Number(r.invalid)),
    invalidShare: finished >= SMALL ? `${Math.round((1000 * Number(r.invalid)) / finished) / 10}%` : null,
    appeals: blur(Number(r.appeals)),
    appealsOpen: blur(Number(r.appeals_open)),
    appealsUpheldForCandidate: blur(Number(r.overturned)),
    publishedAt: c.results_published_at,
  };
}

/** What search engines may index: published contests, verified organisations, open public drives. */
export async function sitemapData(db: Db, now: Date) {
  const contestsRows = (await db.query<{ slug: string; updated_at: Date }>(`SELECT slug, updated_at FROM ex_contest WHERE status IN ('published','final') ORDER BY updated_at DESC LIMIT 1000`)).rows;
  const orgRows = (await db.query<{ slug: string; updated_at: Date }>(`SELECT o.slug, p.updated_at FROM ex_org_page p JOIN ex_org o ON o.org_id = p.org_id WHERE p.status = 'published' AND o.status = 'verified' LIMIT 2000`)).rows;
  const driveRows = (await db.query<{ slug: string; updated_at: Date }>(`SELECT d.slug, d.updated_at FROM ex_drive d JOIN ex_org o ON o.org_id = d.org_id WHERE d.status = 'open' AND o.status = 'verified' AND d.visibility = 'public' AND d.registration_closes_at > $1 LIMIT 2000`, [now])).rows;
  return {
    contests: contestsRows.map((r) => ({ slug: r.slug, updatedAt: r.updated_at })),
    orgs: orgRows.map((r) => ({ slug: r.slug, updatedAt: r.updated_at })),
    drives: driveRows.map((r) => ({ slug: r.slug, updatedAt: r.updated_at })),
  };
}

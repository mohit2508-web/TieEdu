import { getPool } from '../db/client';
import { User } from '../data/db';
import { HqAuthority, writeHqAudit } from './access';
import { HqError } from './store';
import { inCollegeScope } from './rules';
import { hqCan } from './permissions';
import { parseRepo, snapshot } from './github';
import {
  CODE_RE,
  DOUBLE_MARK_SHARE,
  MODERATE_ABOVE,
  RUBRIC,
  RubricScores,
  VIVA_MAX,
  VIVA_SHARE,
  agreement,
  appealOpen,
  commitFlags,
  finalScore,
  fingerprints,
  milestoneSchedule,
  rubricTotal,
  sample,
  similarPairs,
  validateScores,
  vivaQuestions,
} from './grading';

/**
 * Fellowship HQ phase 4 — milestones and grading (FELLOWSHIP_PORTAL_PLAN.md §4.8).
 * A mentor signs every grade; a blind 10% sample is marked a second time;
 * 25% (all at M4 and M8) have a viva; big disagreements are moderated; open
 * integrity cases block release; students appeal within 7 days.
 */

type Q = { query: (text: string, params?: any[]) => Promise<any> };
async function tx<T>(fn: (c: Q) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}
const iso = (v: any) => (v ? new Date(v).toISOString() : null);
const j = <T>(v: any, fb: T): T => (v === null || v === undefined ? fb : typeof v === 'string' ? (JSON.parse(v) as T) : (v as T));
const num = (v: any) => (v === null || v === undefined ? null : Number(v));
const isModerator = (a: HqAuthority) => hqCan(a.permissions, 'hq.grading.moderate');

async function programmeFor(c: Q, actor: HqAuthority, id: string) {
  const r = await c.query(`SELECT * FROM fellow_programme WHERE programme_id=$1`, [id]);
  if (!r.rows?.length || !inCollegeScope(actor, r.rows[0].college_id)) throw new HqError(404, 'Programme not found');
  return r.rows[0];
}
async function milestoneFor(c: Q, pid: string, msId: string, lock = false) {
  const r = await c.query(`SELECT * FROM fellow_milestone WHERE milestone_id=$1 AND programme_id=$2 ${lock ? 'FOR UPDATE' : ''}`, [msId, pid]);
  if (!r.rows?.length) throw new HqError(404, 'Milestone not found');
  return r.rows[0];
}
const trackAllowed = (a: HqAuthority, track: string) => a.tracks === null || (a.tracks as string[]).includes(track);

/** Is the actor the mentor of this student's pod? */
async function isPodMentor(c: Q, enrolId: string, userId: string) {
  const r = await c.query(`SELECT 1 FROM fellow_pod_member m JOIN fellow_pod p ON p.pod_id=m.pod_id WHERE m.enrol_id=$1 AND p.mentor_id=$2`, [enrolId, userId]);
  return !!r.rows?.length;
}

// ---------------------------------------------------------------------------
// Milestones
// ---------------------------------------------------------------------------

export async function createSchedule(actor: HqAuthority, pid: string) {
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    if (!p.lab_start) throw new HqError(409, 'Set the lab start date first.');
    const ls = typeof p.lab_start === 'string' ? p.lab_start.slice(0, 10) : new Date(p.lab_start.getTime() - p.lab_start.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
    let made = 0;
    for (const track of ['standard', 'development', 'fde']) {
      if (!trackAllowed(actor, track)) continue;
      for (const m of milestoneSchedule(ls)) {
        const ins = await c.query(
          `INSERT INTO fellow_milestone (programme_id, track, number, title, brief_key, opens_at, due_at, viva_all, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (programme_id, track, number) DO NOTHING RETURNING milestone_id`,
          [pid, track, m.number, `Milestone ${m.number}`, `${track}-M${m.number}`, m.opens_at, m.due_at, m.viva_all, actor.userId]
        );
        made += ins.rowCount || 0;
      }
    }
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'milestones.schedule', object_type: 'programme', object_id: pid, college_id: p.college_id, after: { created: made } }, c);
    return { created: made };
  });
}

export async function updateMilestone(actor: HqAuthority, pid: string, msId: string, patch: { title?: string; brief?: string; opens_at?: string; due_at?: string; reason?: string }) {
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const m = await milestoneFor(c, pid, msId, true);
    if (!trackAllowed(actor, m.track)) throw new HqError(403, 'This milestone is outside your tracks.');
    if (m.closed_at) throw new HqError(409, 'A closed milestone cannot change.');
    const opens = patch.opens_at ? new Date(patch.opens_at) : new Date(m.opens_at);
    const due = patch.due_at ? new Date(patch.due_at) : new Date(m.due_at);
    if (Number.isNaN(opens.getTime()) || Number.isNaN(due.getTime()) || due <= opens) throw new HqError(400, 'The due time must be after the opening time.');
    const moved = due.getTime() !== new Date(m.due_at).getTime() || opens.getTime() !== new Date(m.opens_at).getTime();
    if (moved && !(patch.reason || '').trim()) throw new HqError(400, 'Moving a milestone needs a reason; students are planning around it.');
    const title = patch.title !== undefined ? String(patch.title).trim().slice(0, 160) : m.title;
    if (title.length < 3) throw new HqError(400, 'Give the milestone a title.');
    await c.query(`UPDATE fellow_milestone SET title=$2, brief=$3, opens_at=$4, due_at=$5 WHERE milestone_id=$1`, [msId, title, patch.brief !== undefined ? String(patch.brief).slice(0, 20_000) : m.brief, opens, due]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'milestone.update', object_type: 'programme', object_id: pid, college_id: p.college_id, before: { title: m.title, due_at: iso(m.due_at) }, after: { milestone: msId, title, due_at: due.toISOString() }, reason: patch.reason || null }, c);
    return { ok: true };
  });
}

async function finalOf(c: Q, sub: any) {
  const confirmed = await c.query(`SELECT 1 FROM fellow_integrity_case WHERE status='confirmed' AND confirmed_ids @> $1::jsonb LIMIT 1`, [JSON.stringify([sub.submission_id])]);
  if (confirmed.rows?.length) return { final: 0, integrity: true };
  const g = await c.query(`SELECT * FROM fellow_grade WHERE submission_id=$1`, [sub.submission_id]);
  const by = Object.fromEntries((g.rows || []).map((x: any) => [x.kind, x]));
  const ap = (await c.query(`SELECT outcome FROM fellow_appeal WHERE submission_id=$1 AND status='decided'`, [sub.submission_id])).rows?.[0];
  const use = ap?.outcome === 'changed' && by.appeal ? by.appeal : by.moderated || by.primary;
  if (!use) return { final: null as number | null, integrity: false };
  const v = (await c.query(`SELECT score FROM fellow_viva WHERE submission_id=$1`, [sub.submission_id])).rows?.[0];
  const scores = { works: Number(use.works), brief: Number(use.brief), quality: Number(use.quality) };
  return { final: finalScore(scores, v && v.score !== null ? Number(v.score) : null), integrity: false, notes: use.notes, viva: v ? num(v.score) : null };
}

/** Release blockers for one milestone. */
async function releaseBlockers(c: Q, m: any): Promise<string[]> {
  const out: string[] = [];
  if (!m.closed_at) out.push('Close the milestone first (it draws the samples and runs the copy check).');
  const subs = await c.query(`SELECT s.submission_id FROM fellow_submission s WHERE s.milestone_id=$1`, [m.milestone_id]);
  const ids = (subs.rows || []).map((x: any) => x.submission_id);
  if (!ids.length) return out;
  const g = await c.query(`SELECT submission_id, kind, works, brief, quality FROM fellow_grade WHERE submission_id = ANY($1::text[])`, [ids]);
  const has = (id: string, k: string) => (g.rows || []).find((x: any) => x.submission_id === id && x.kind === k);
  const noPrimary = ids.filter((id: string) => !has(id, 'primary')).length;
  if (noPrimary) out.push(`${noPrimary} submissions have no signed grade.`);
  const dm = await c.query(`SELECT submission_id FROM fellow_double_mark WHERE submission_id = ANY($1::text[])`, [ids]);
  const noSecond = (dm.rows || []).filter((x: any) => !has(x.submission_id, 'second')).length;
  if (noSecond) out.push(`${noSecond} second markings are still to do.`);
  const tot = (x: any) => Number(x.works) + Number(x.brief) + Number(x.quality);
  const toModerate = (dm.rows || []).filter((x: any) => {
    const a = has(x.submission_id, 'primary');
    const b = has(x.submission_id, 'second');
    return a && b && Math.abs(tot(a) - tot(b)) > MODERATE_ABOVE && !has(x.submission_id, 'moderated');
  }).length;
  if (toModerate) out.push(`${toModerate} grades differ by more than ${MODERATE_ABOVE} points between markers and need moderation.`);
  const vv = await c.query(`SELECT COUNT(*) AS n FROM fellow_viva WHERE submission_id = ANY($1::text[]) AND score IS NULL`, [ids]);
  if (Number(vv.rows[0].n)) out.push(`${vv.rows[0].n} vivas are still to do.`);
  const cases = await c.query(`SELECT COUNT(*) AS n FROM fellow_integrity_case WHERE milestone_id=$1 AND status='open'`, [m.milestone_id]);
  if (Number(cases.rows[0].n)) out.push(`${cases.rows[0].n} integrity cases are open.`);
  return out;
}

export async function listMilestones(actor: HqAuthority, pid: string) {
  const c = getPool();
  await programmeFor(c, actor, pid);
  const r = await c.query(`SELECT * FROM fellow_milestone WHERE programme_id=$1 ORDER BY track, number`, [pid]);
  const out = [];
  for (const m of r.rows || []) {
    if (!trackAllowed(actor, m.track) && !hqCan(actor.permissions, 'hq.delivery.manage')) continue;
    const counts = await c.query(
      `SELECT (SELECT COUNT(*) FROM fellow_submission s WHERE s.milestone_id=$1) AS submitted,
              (SELECT COUNT(*) FROM fellow_submission s JOIN fellow_grade g ON g.submission_id=s.submission_id AND g.kind='primary' WHERE s.milestone_id=$1) AS graded,
              (SELECT COUNT(*) FROM fellow_appeal a JOIN fellow_submission s ON s.submission_id=a.submission_id WHERE s.milestone_id=$1 AND a.status='open') AS appeals,
              (SELECT COUNT(*) FROM fellow_integrity_case i WHERE i.milestone_id=$1 AND i.status='open') AS cases`,
      [m.milestone_id]
    );
    const x = counts.rows[0];
    out.push({
      milestone_id: m.milestone_id,
      track: m.track,
      number: m.number,
      title: m.title,
      brief: m.brief,
      opens_at: iso(m.opens_at),
      due_at: iso(m.due_at),
      viva_all: m.viva_all,
      closed_at: iso(m.closed_at),
      released_at: iso(m.released_at),
      submitted: Number(x.submitted),
      graded: Number(x.graded),
      appeals_open: Number(x.appeals),
      cases_open: Number(x.cases),
      blockers: m.released_at ? [] : await releaseBlockers(c, m),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Grading queue, grades, second marking, vivas, moderation
// ---------------------------------------------------------------------------

export async function gradingQueue(actor: HqAuthority, pid: string, msId: string) {
  const c = getPool();
  await programmeFor(c, actor, pid);
  const m = await milestoneFor(c, pid, msId);
  const mod = isModerator(actor) && trackAllowed(actor, m.track);
  const r = await c.query(
    `SELECT s.*, e.roll_no, e.name, pd.mentor_id, pd.name AS pod, dm.second_grader_id
       FROM fellow_submission s JOIN fellow_enrolment e ON e.enrol_id=s.enrol_id
       LEFT JOIN fellow_pod_member pm ON pm.enrol_id=e.enrol_id LEFT JOIN fellow_pod pd ON pd.pod_id=pm.pod_id
       LEFT JOIN fellow_double_mark dm ON dm.submission_id=s.submission_id
      WHERE s.milestone_id=$1 ORDER BY e.roll_no`,
    [msId]
  );
  const rows = [];
  for (const s of r.rows || []) {
    const mine = s.mentor_id === actor.userId;
    const second = s.second_grader_id === actor.userId;
    if (!mod && !mine && !second) continue;
    const grades = (await c.query(`SELECT * FROM fellow_grade WHERE submission_id=$1`, [s.submission_id])).rows || [];
    const g = (k: string) => {
      const x = grades.find((y: any) => y.kind === k);
      return x ? { works: Number(x.works), brief: Number(x.brief), quality: Number(x.quality), total: rubricTotal({ works: Number(x.works), brief: Number(x.brief), quality: Number(x.quality) }), notes: x.notes, grader_email: x.grader_email, signed_at: iso(x.signed_at) } : null;
    };
    const viva = (await c.query(`SELECT * FROM fellow_viva WHERE submission_id=$1`, [s.submission_id])).rows?.[0];
    const fin = m.released_at ? await finalOf(c, s) : null;
    // A second marker sees the work, never the first grade.
    const blind = second && !mine && !mod;
    rows.push({
      submission_id: s.submission_id,
      roll_no: s.roll_no,
      name: s.name,
      pod: s.pod,
      repo: s.repo,
      head_sha: s.head_sha,
      submitted_at: iso(s.submitted_at),
      late: s.late,
      languages: j(s.languages, []),
      files_count: s.files_count,
      commits: j<any[]>(s.commits, []).length,
      flags: j(s.flags, []),
      role: mine ? 'primary' : second ? 'second' : 'moderator',
      primary: blind ? null : g('primary'),
      second: mod || second ? g('second') : null,
      moderated: mod ? g('moderated') : null,
      second_assigned: !!s.second_grader_id,
      viva: viva ? { required: true, score: num(viva.score), notes: viva.notes, questions: blind ? [] : j(s.viva_questions, []) } : { required: false },
      final: fin?.final ?? null,
    });
  }
  return { milestone: { milestone_id: m.milestone_id, track: m.track, number: m.number, title: m.title, due_at: iso(m.due_at), closed_at: iso(m.closed_at), released_at: iso(m.released_at) }, rubric: RUBRIC, viva_max: VIVA_MAX, can_moderate: mod, submissions: rows };
}

export async function signGrade(actor: HqAuthority, pid: string, subId: string, kind: 'primary' | 'second' | 'moderated', scores: RubricScores, notes: string) {
  const bad = validateScores(scores);
  if (bad) throw new HqError(400, bad);
  const total = rubricTotal(scores);
  if (total < 40 && notes.trim().length < 20) throw new HqError(400, 'Under 40 of 80: write what the student should fix (at least a sentence).');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const s = (await c.query(`SELECT s.*, m.released_at, m.track, m.programme_id FROM fellow_submission s JOIN fellow_milestone m ON m.milestone_id=s.milestone_id WHERE s.submission_id=$1 FOR UPDATE`, [subId])).rows?.[0];
    if (!s || s.programme_id !== pid) throw new HqError(404, 'Submission not found');
    if (s.released_at) throw new HqError(409, 'Grades for this milestone are released. Changes go through an appeal.');
    if (kind === 'primary') {
      if (!(await isPodMentor(c, s.enrol_id, actor.userId)) && !(isModerator(actor) && trackAllowed(actor, s.track))) throw new HqError(403, 'Only the student’s pod mentor (or a track lead) signs the grade.');
    } else if (kind === 'second') {
      const dm = (await c.query(`SELECT second_grader_id FROM fellow_double_mark WHERE submission_id=$1`, [subId])).rows?.[0];
      if (!dm || dm.second_grader_id !== actor.userId) throw new HqError(403, 'This submission is not assigned to you for second marking.');
    } else {
      if (!isModerator(actor) || !trackAllowed(actor, s.track)) throw new HqError(403, 'Only a track lead moderates.');
      const prim = (await c.query(`SELECT grader_id FROM fellow_grade WHERE submission_id=$1 AND kind='primary'`, [subId])).rows?.[0];
      if (prim?.grader_id === actor.userId) throw new HqError(403, 'You signed the first grade; another track lead moderates it.');
      if (notes.trim().length < 20) throw new HqError(400, 'Explain the moderated grade.');
    }
    await c.query(
      `INSERT INTO fellow_grade (submission_id, kind, grader_id, grader_email, works, brief, quality, notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (submission_id, kind) DO UPDATE SET grader_id=EXCLUDED.grader_id, grader_email=EXCLUDED.grader_email, works=EXCLUDED.works, brief=EXCLUDED.brief, quality=EXCLUDED.quality, notes=EXCLUDED.notes, signed_at=NOW()`,
      [subId, kind, actor.userId, actor.email, scores.works, scores.brief, scores.quality, notes.trim()]
    );
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: `grade.${kind}`, object_type: 'submission', object_id: subId, college_id: p.college_id, after: { ...scores, total } }, c);
    return { total };
  });
}

export async function recordViva(actor: HqAuthority, pid: string, subId: string, score: number, notes: string) {
  if (!Number.isFinite(score) || score < 0 || score > VIVA_MAX) throw new HqError(400, `Viva score is 0 to ${VIVA_MAX}.`);
  if (notes.trim().length < 15) throw new HqError(400, 'Note what the student could and could not explain.');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const s = (await c.query(`SELECT s.*, m.released_at, m.track FROM fellow_submission s JOIN fellow_milestone m ON m.milestone_id=s.milestone_id WHERE s.submission_id=$1 AND m.programme_id=$2`, [subId, pid])).rows?.[0];
    if (!s) throw new HqError(404, 'Submission not found');
    if (s.released_at) throw new HqError(409, 'Grades are released.');
    if (!(await isPodMentor(c, s.enrol_id, actor.userId)) && !(isModerator(actor) && trackAllowed(actor, s.track))) throw new HqError(403, 'Only the pod mentor or a track lead runs the viva.');
    const v = await c.query(`UPDATE fellow_viva SET score=$2, notes=$3, examiner_id=$4, done_at=NOW() WHERE submission_id=$1`, [subId, score, notes.trim(), actor.userId]);
    if (!v.rowCount) throw new HqError(409, 'No viva is required for this submission.');
    if (score < 8) {
      const exists = await c.query(`SELECT 1 FROM fellow_integrity_case WHERE kind='viva' AND submission_ids @> $1::jsonb`, [JSON.stringify([subId])]);
      if (!exists.rows?.length)
        await c.query(`INSERT INTO fellow_integrity_case (milestone_id, kind, submission_ids, evidence) VALUES ($1,'viva',$2,$3)`, [s.milestone_id, JSON.stringify([subId]), JSON.stringify({ viva_score: score, notes: notes.trim() })]);
    }
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'viva.record', object_type: 'submission', object_id: subId, college_id: p.college_id, after: { score } }, c);
    return { ok: true };
  });
}

/** After the due time: draw viva and double-marking samples, assign second markers, run the copy check, open cases. */
export async function closeMilestone(actor: HqAuthority, pid: string, msId: string) {
  if (!isModerator(actor)) throw new HqError(403, 'Only a track lead closes a milestone.');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const m = await milestoneFor(c, pid, msId, true);
    if (!trackAllowed(actor, m.track)) throw new HqError(403, 'This milestone is outside your tracks.');
    if (m.closed_at) throw new HqError(409, 'Already closed.');
    if (Date.now() < new Date(m.due_at).getTime()) throw new HqError(409, 'The milestone is not due yet.');
    const subs = (await c.query(`SELECT s.submission_id, s.enrol_id, s.flags, s.fingerprints, pd.mentor_id FROM fellow_submission s LEFT JOIN fellow_pod_member pm ON pm.enrol_id=s.enrol_id LEFT JOIN fellow_pod pd ON pd.pod_id=pm.pod_id WHERE s.milestone_id=$1`, [msId])).rows || [];
    const ids = subs.map((s: any) => s.submission_id);
    const vivaIds = m.viva_all ? ids : sample(ids, VIVA_SHARE, `${m.seed}|viva`);
    for (const id of vivaIds) await c.query(`INSERT INTO fellow_viva (submission_id) VALUES ($1) ON CONFLICT DO NOTHING`, [id]);
    // Second markers: mentors of other pods in the same track, else a track lead who is not the pod mentor.
    const mentors = (await c.query(`SELECT DISTINCT mentor_id, mentor_email FROM fellow_pod WHERE programme_id=$1 AND track=$2 AND mentor_id IS NOT NULL`, [pid, m.track])).rows || [];
    const unassigned: string[] = [];
    for (const [k, id] of sample(ids, DOUBLE_MARK_SHARE, `${m.seed}|double`).entries()) {
      const s = subs.find((x: any) => x.submission_id === id);
      const pool = mentors.filter((x: any) => x.mentor_id !== s.mentor_id);
      const pick = pool.length ? pool[k % pool.length] : s.mentor_id !== actor.userId ? { mentor_id: actor.userId, mentor_email: actor.email } : null;
      if (!pick) {
        unassigned.push(id);
        continue;
      }
      await c.query(`INSERT INTO fellow_double_mark (submission_id, second_grader_id, second_email) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [id, pick.mentor_id, pick.mentor_email]);
      await c.query(`INSERT INTO fellow_alert (user_id, kind, title, object_type, object_id, severity) VALUES ($1,'second_mark',$2,'submission',$3,'info')`, [pick.mentor_id, `Second marking: ${m.track} milestone ${m.number}`, id]);
    }
    // Copy check across every college's submissions to the same brief.
    const all = (await c.query(`SELECT s.submission_id, s.fingerprints FROM fellow_submission s JOIN fellow_milestone mm ON mm.milestone_id=s.milestone_id WHERE mm.brief_key=$1`, [m.brief_key])).rows || [];
    const pairs = similarPairs(all.map((x: any) => ({ id: x.submission_id, fp: j<number[]>(x.fingerprints, []) }))).filter((pr) => ids.includes(pr.a) || ids.includes(pr.b));
    let cases = 0;
    for (const pr of pairs) {
      const key = JSON.stringify([pr.a, pr.b].sort());
      const exists = await c.query(`SELECT 1 FROM fellow_integrity_case WHERE kind='similarity' AND submission_ids=$1::jsonb`, [key]);
      if (exists.rows?.length) continue;
      await c.query(`INSERT INTO fellow_integrity_case (milestone_id, kind, submission_ids, evidence) VALUES ($1,'similarity',$2,$3)`, [msId, key, JSON.stringify({ score: pr.score })]);
      cases++;
    }
    for (const s of subs) {
      const flags = j<string[]>(s.flags, []).filter((f) => /^No commits|last two hours/.test(f));
      if (!flags.length) continue;
      await c.query(`INSERT INTO fellow_integrity_case (milestone_id, kind, submission_ids, evidence) VALUES ($1,'commit_pattern',$2,$3)`, [msId, JSON.stringify([s.submission_id]), JSON.stringify({ flags })]);
      cases++;
    }
    await c.query(`UPDATE fellow_milestone SET closed_at=NOW() WHERE milestone_id=$1`, [msId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'milestone.close', object_type: 'programme', object_id: pid, college_id: p.college_id, after: { milestone: msId, submissions: ids.length, vivas: vivaIds.length, double: ids.length ? Math.max(1, Math.ceil(ids.length * DOUBLE_MARK_SHARE)) : 0, cases, unassigned: unassigned.length } }, c);
    return { submissions: ids.length, vivas: vivaIds.length, second_marks: Math.max(0, (ids.length ? Math.ceil(ids.length * DOUBLE_MARK_SHARE) : 0) - unassigned.length), cases, unassigned: unassigned.length };
  });
}

export async function releaseMilestone(actor: HqAuthority, pid: string, msId: string) {
  if (!isModerator(actor)) throw new HqError(403, 'Only a track lead releases grades.');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const m = await milestoneFor(c, pid, msId, true);
    if (!trackAllowed(actor, m.track)) throw new HqError(403, 'This milestone is outside your tracks.');
    if (m.released_at) throw new HqError(409, 'Already released.');
    const blockers = await releaseBlockers(c, m);
    if (blockers.length) throw new HqError(409, `Not ready: ${blockers.join(' ')}`);
    await c.query(`UPDATE fellow_milestone SET released_at=NOW() WHERE milestone_id=$1`, [msId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'milestone.release', object_type: 'programme', object_id: pid, college_id: p.college_id, after: { milestone: msId } }, c);
    return { ok: true };
  });
}

export async function agreementFor(actor: HqAuthority, pid: string) {
  const c = getPool();
  await programmeFor(c, actor, pid);
  const r = await c.query(
    `SELECT a.works + a.brief + a.quality AS first, b.works + b.brief + b.quality AS second, a.grader_email AS grader
       FROM fellow_grade a JOIN fellow_grade b ON b.submission_id=a.submission_id AND b.kind='second'
       JOIN fellow_submission s ON s.submission_id=a.submission_id JOIN fellow_milestone m ON m.milestone_id=s.milestone_id
      WHERE a.kind='primary' AND m.programme_id=$1`,
    [pid]
  );
  return agreement((r.rows || []).map((x: any) => ({ first: Number(x.first), second: Number(x.second), grader: x.grader })));
}

// ---------------------------------------------------------------------------
// Appeals and integrity
// ---------------------------------------------------------------------------

export async function listCasesAndAppeals(actor: HqAuthority, pid: string) {
  const c = getPool();
  await programmeFor(c, actor, pid);
  const cases = await c.query(
    `SELECT i.*, m.track, m.number FROM fellow_integrity_case i JOIN fellow_milestone m ON m.milestone_id=i.milestone_id WHERE m.programme_id=$1 ORDER BY (i.status='open') DESC, i.created_at DESC`,
    [pid]
  );
  const subRoll = async (ids: string[]) =>
    ((await c.query(`SELECT s.submission_id, s.repo, e.roll_no, e.name, m2.programme_id FROM fellow_submission s JOIN fellow_enrolment e ON e.enrol_id=s.enrol_id JOIN fellow_milestone m2 ON m2.milestone_id=s.milestone_id WHERE s.submission_id = ANY($1::text[])`, [ids])).rows || []).map((x: any) => ({
      submission_id: x.submission_id,
      repo: x.programme_id === pid ? x.repo : '(another college)',
      roll_no: x.programme_id === pid ? x.roll_no : 'other college',
      name: x.programme_id === pid ? x.name : '',
    }));
  const appeals = await c.query(
    `SELECT a.*, e.roll_no, e.name, m.track, m.number FROM fellow_appeal a JOIN fellow_enrolment e ON e.enrol_id=a.enrol_id JOIN fellow_submission s ON s.submission_id=a.submission_id JOIN fellow_milestone m ON m.milestone_id=s.milestone_id
      WHERE m.programme_id=$1 ORDER BY (a.status='open') DESC, a.created_at DESC`,
    [pid]
  );
  const out = { cases: [] as any[], appeals: [] as any[] };
  for (const x of cases.rows || []) {
    if (!trackAllowed(actor, x.track) && !isModerator(actor)) continue;
    out.cases.push({ case_id: x.case_id, track: x.track, number: x.number, kind: x.kind, students: await subRoll(j<string[]>(x.submission_ids, [])), evidence: j(x.evidence, {}), responses: j(x.responses, {}), status: x.status, note: x.note, faculty_email: x.faculty_email, created_at: iso(x.created_at) });
  }
  for (const a of appeals.rows || []) out.appeals.push({ appeal_id: a.appeal_id, submission_id: a.submission_id, roll_no: a.roll_no, name: a.name, track: a.track, number: a.number, reason: a.reason, status: a.status, outcome: a.outcome, note: a.note, created_at: iso(a.created_at) });
  return out;
}

export async function decideCase(actor: HqAuthority, pid: string, caseId: string, decision: 'cleared' | 'confirmed', confirmedIds: string[], facultyEmail: string, note: string) {
  if (!isModerator(actor)) throw new HqError(403, 'Only a track lead decides integrity cases.');
  if (note.trim().length < 20) throw new HqError(400, 'Record the reasoning (what the evidence and the student’s answer showed).');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const x = (await c.query(`SELECT i.*, m.programme_id FROM fellow_integrity_case i JOIN fellow_milestone m ON m.milestone_id=i.milestone_id WHERE i.case_id=$1 FOR UPDATE`, [caseId])).rows?.[0];
    if (!x || x.programme_id !== pid) throw new HqError(404, 'Case not found');
    if (x.status !== 'open') throw new HqError(409, `Already ${x.status}.`);
    let ids: string[] = [];
    if (decision === 'confirmed') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(facultyEmail)) throw new HqError(400, 'A confirmed case needs the GLA faculty member who reviewed it with you (their email).');
      const inCase = j<string[]>(x.submission_ids, []);
      ids = confirmedIds.filter((i) => inCase.includes(i));
      if (!ids.length) throw new HqError(400, 'Choose whose work is confirmed as not their own.');
      const responded = j<Record<string, string>>(x.responses, {});
      const own = (await c.query(`SELECT submission_id, enrol_id FROM fellow_submission WHERE submission_id = ANY($1::text[])`, [ids])).rows || [];
      const silent = own.filter((s: any) => !responded[s.enrol_id]);
      if (silent.length && Date.now() - new Date(x.created_at).getTime() < 3 * 86_400_000) throw new HqError(409, 'Give each student 3 days to respond before confirming.');
    }
    await c.query(`UPDATE fellow_integrity_case SET status=$2, confirmed_ids=$3, decided_by=$4, faculty_email=$5, note=$6, decided_at=NOW() WHERE case_id=$1`, [caseId, decision, JSON.stringify(ids), actor.userId, facultyEmail || null, note.trim()]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: `integrity.${decision}`, object_type: 'programme', object_id: pid, college_id: p.college_id, after: { case_id: caseId, confirmed: ids }, reason: note }, c);
    return { ok: true };
  });
}

export async function decideAppeal(actor: HqAuthority, pid: string, appealId: string, outcome: 'kept' | 'changed', scores: RubricScores | null, note: string) {
  if (!isModerator(actor)) throw new HqError(403, 'Only a track lead decides appeals.');
  if (note.trim().length < 20) throw new HqError(400, 'Explain the decision to the student.');
  return tx(async (c) => {
    const p = await programmeFor(c, actor, pid);
    const a = (await c.query(`SELECT a.*, m.programme_id FROM fellow_appeal a JOIN fellow_submission s ON s.submission_id=a.submission_id JOIN fellow_milestone m ON m.milestone_id=s.milestone_id WHERE a.appeal_id=$1 FOR UPDATE`, [appealId])).rows?.[0];
    if (!a || a.programme_id !== pid) throw new HqError(404, 'Appeal not found');
    if (a.status !== 'open') throw new HqError(409, 'Already decided.');
    const prim = (await c.query(`SELECT grader_id FROM fellow_grade WHERE submission_id=$1 AND kind='primary'`, [a.submission_id])).rows?.[0];
    if (prim?.grader_id === actor.userId) throw new HqError(403, 'You signed the original grade; another track lead decides the appeal.');
    if (outcome === 'changed') {
      const bad = validateScores(scores);
      if (bad) throw new HqError(400, bad);
      await c.query(
        `INSERT INTO fellow_grade (submission_id, kind, grader_id, grader_email, works, brief, quality, notes) VALUES ($1,'appeal',$2,$3,$4,$5,$6,$7)
         ON CONFLICT (submission_id, kind) DO UPDATE SET works=EXCLUDED.works, brief=EXCLUDED.brief, quality=EXCLUDED.quality, notes=EXCLUDED.notes, signed_at=NOW()`,
        [a.submission_id, actor.userId, actor.email, scores!.works, scores!.brief, scores!.quality, note.trim()]
      );
    }
    await c.query(`UPDATE fellow_appeal SET status='decided', outcome=$2, decided_by=$3, note=$4, decided_at=NOW() WHERE appeal_id=$1`, [appealId, outcome, actor.userId, note.trim()]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: `appeal.${outcome}`, object_type: 'submission', object_id: a.submission_id, college_id: p.college_id, after: scores || {}, reason: note }, c);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Student side
// ---------------------------------------------------------------------------

async function studentContext(c: Q, user: User, slug: string) {
  const p = (await c.query(`SELECT * FROM fellow_programme WHERE slug=$1`, [String(slug || '').toLowerCase()])).rows?.[0];
  if (!p) throw new HqError(404, 'Programme not found');
  const e = (await c.query(`SELECT e.*, pl.track FROM fellow_enrolment e LEFT JOIN fellow_placement pl ON pl.enrol_id=e.enrol_id WHERE e.programme_id=$1 AND e.user_id=$2 AND e.status='registered'`, [p.programme_id, user.id])).rows?.[0];
  if (!e) throw new HqError(403, 'You are not registered in this programme.');
  if (!e.track) throw new HqError(409, 'Your track is not set yet.');
  return { p, e };
}

export async function myMilestones(user: User, slug: string) {
  const c = getPool();
  const { p, e } = await studentContext(c, user, slug);
  const ms = (await c.query(`SELECT * FROM fellow_milestone WHERE programme_id=$1 AND track=$2 ORDER BY number`, [p.programme_id, e.track])).rows || [];
  const out = [];
  for (const m of ms) {
    const s = (await c.query(`SELECT * FROM fellow_submission WHERE milestone_id=$1 AND enrol_id=$2`, [m.milestone_id, e.enrol_id])).rows?.[0];
    let result = null;
    if (m.released_at) {
      if (s) {
        const f = await finalOf(c, s);
        const ap = (await c.query(`SELECT status, outcome, note FROM fellow_appeal WHERE submission_id=$1`, [s.submission_id])).rows?.[0];
        result = { score: f.final, integrity: f.integrity, feedback: f.notes || '', viva: f.viva ?? null, appeal: ap || null, appeal_open: appealOpen(new Date(m.released_at)) && !ap };
      } else result = { score: 0, integrity: false, feedback: 'Not submitted.', viva: null, appeal: null, appeal_open: false };
    }
    const cases = s
      ? ((await c.query(`SELECT case_id, kind, evidence, responses, status, note FROM fellow_integrity_case WHERE submission_ids @> $1::jsonb`, [JSON.stringify([s.submission_id])])).rows || []).map((x: any) => ({
          case_id: x.case_id,
          kind: x.kind,
          evidence: x.kind === 'similarity' ? { similarity: j<any>(x.evidence, {}).score } : j(x.evidence, {}),
          my_response: j<Record<string, string>>(x.responses, {})[e.enrol_id] || null,
          status: x.status,
          note: x.status === 'open' ? null : x.note,
        }))
      : [];
    const now = Date.now();
    out.push({
      number: m.number,
      title: m.title,
      brief: now >= new Date(m.opens_at).getTime() ? m.brief : '',
      opens_at: iso(m.opens_at),
      due_at: iso(m.due_at),
      open: now >= new Date(m.opens_at).getTime() && !m.closed_at,
      submission: s ? { repo: s.repo, head_sha: s.head_sha, submitted_at: iso(s.submitted_at), late: s.late, files: s.files_count, languages: j(s.languages, []) } : null,
      viva_required: !!(s && (await c.query(`SELECT 1 FROM fellow_viva WHERE submission_id=$1`, [s.submission_id])).rows?.length),
      result,
      cases,
    });
  }
  return { track: e.track, milestones: out };
}

export async function submitMilestone(user: User, slug: string, number: number, repoInput: string) {
  const repo = parseRepo(repoInput);
  if (!repo) throw new HqError(400, 'Enter the GitHub repository, for example github.com/yourname/m1-network-lab.');
  const c0 = getPool();
  const { p, e } = await studentContext(c0, user, slug);
  const m = (await c0.query(`SELECT * FROM fellow_milestone WHERE programme_id=$1 AND track=$2 AND number=$3`, [p.programme_id, e.track, number])).rows?.[0];
  if (!m) throw new HqError(404, 'Milestone not found');
  if (Date.now() < new Date(m.opens_at).getTime()) throw new HqError(409, 'This milestone has not opened yet.');
  if (m.closed_at) throw new HqError(409, 'This milestone is closed for grading. Speak to your mentor.');
  const snap = await snapshot(repo, new Date(new Date(m.opens_at).getTime() - 86_400_000).toISOString());
  const code = snap.files.filter((f) => CODE_RE.test(f.path));
  if (!code.length) throw new HqError(409, 'No code files found in the repository. Push your work, then submit again.');
  const now = new Date();
  const flags = commitFlags(snap.commits, new Date(m.opens_at), new Date(m.due_at), now);
  const fp = fingerprints(code.map((f) => f.code).join('\n'));
  const qs = vivaQuestions(snap.files, `${m.seed}|${e.enrol_id}`);
  const late = now.getTime() > new Date(m.due_at).getTime();
  return tx(async (c) => {
    await c.query(
      `INSERT INTO fellow_submission (milestone_id, enrol_id, repo, head_sha, late, files_count, languages, commits, flags, fingerprints, viva_questions)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (milestone_id, enrol_id) DO UPDATE SET repo=EXCLUDED.repo, head_sha=EXCLUDED.head_sha, submitted_at=NOW(), late=EXCLUDED.late, files_count=EXCLUDED.files_count,
         languages=EXCLUDED.languages, commits=EXCLUDED.commits, flags=EXCLUDED.flags, fingerprints=EXCLUDED.fingerprints, viva_questions=EXCLUDED.viva_questions`,
      [m.milestone_id, e.enrol_id, repo, snap.head_sha, late, code.length, JSON.stringify(snap.languages), JSON.stringify(snap.commits.slice(0, 300)), JSON.stringify(flags), JSON.stringify(fp), JSON.stringify(qs)]
    );
    await writeHqAudit({ actor_id: user.id, actor_email: user.email, action: 'milestone.submit', object_type: 'programme', object_id: p.programme_id, college_id: p.college_id, after: { milestone: number, repo, head: snap.head_sha.slice(0, 7), late } }, c);
    return { repo, head_sha: snap.head_sha, files: code.length, languages: snap.languages, late, commits: snap.commits.length };
  });
}

export async function fileAppeal(user: User, slug: string, number: number, reason: string) {
  if (reason.trim().length < 30) throw new HqError(400, 'Explain which rubric part you think was marked wrongly and why (a few sentences).');
  return tx(async (c) => {
    const { p, e } = await studentContext(c, user, slug);
    const m = (await c.query(`SELECT * FROM fellow_milestone WHERE programme_id=$1 AND track=$2 AND number=$3`, [p.programme_id, e.track, number])).rows?.[0];
    if (!m) throw new HqError(404, 'Milestone not found');
    if (!appealOpen(m.released_at ? new Date(m.released_at) : null)) throw new HqError(409, 'Appeals are open for 7 days after grades are released.');
    const s = (await c.query(`SELECT submission_id FROM fellow_submission WHERE milestone_id=$1 AND enrol_id=$2`, [m.milestone_id, e.enrol_id])).rows?.[0];
    if (!s) throw new HqError(409, 'There is no submission to appeal.');
    const exists = await c.query(`SELECT 1 FROM fellow_appeal WHERE submission_id=$1`, [s.submission_id]);
    if (exists.rows?.length) throw new HqError(409, 'You have already appealed this milestone.');
    await c.query(`INSERT INTO fellow_appeal (submission_id, enrol_id, reason) VALUES ($1,$2,$3)`, [s.submission_id, e.enrol_id, reason.trim().slice(0, 3000)]);
    await writeHqAudit({ actor_id: user.id, actor_email: user.email, action: 'appeal.file', object_type: 'submission', object_id: s.submission_id, college_id: p.college_id }, c);
    return { ok: true };
  });
}

export async function respondToCase(user: User, slug: string, caseId: string, text: string) {
  if (text.trim().length < 30) throw new HqError(400, 'Explain in your own words how you built this work (a few sentences).');
  return tx(async (c) => {
    const { e } = await studentContext(c, user, slug);
    const x = (await c.query(`SELECT * FROM fellow_integrity_case WHERE case_id=$1 FOR UPDATE`, [caseId])).rows?.[0];
    if (!x) throw new HqError(404, 'Case not found');
    const mine = await c.query(`SELECT 1 FROM fellow_submission WHERE enrol_id=$1 AND submission_id = ANY($2::text[])`, [e.enrol_id, j<string[]>(x.submission_ids, [])]);
    if (!mine.rows?.length) throw new HqError(404, 'Case not found');
    if (x.status !== 'open') throw new HqError(409, 'This case is already decided.');
    const r = { ...j<Record<string, string>>(x.responses, {}), [e.enrol_id]: text.trim().slice(0, 3000) };
    await c.query(`UPDATE fellow_integrity_case SET responses=$2 WHERE case_id=$1`, [caseId, JSON.stringify(r)]);
    return { ok: true };
  });
}

/** Released milestone scores for a student, oldest first; a released milestone with no submission counts 0. */
export async function releasedScores(c: Q, enrolId: string): Promise<number[]> {
  const ms = await c.query(
    `SELECT m.milestone_id FROM fellow_milestone m JOIN fellow_enrolment e ON e.programme_id=m.programme_id JOIN fellow_placement pl ON pl.enrol_id=e.enrol_id AND pl.track=m.track
      WHERE e.enrol_id=$1 AND m.released_at IS NOT NULL ORDER BY m.number`,
    [enrolId]
  );
  const out: number[] = [];
  for (const m of ms.rows || []) {
    const s = (await c.query(`SELECT * FROM fellow_submission WHERE milestone_id=$1 AND enrol_id=$2`, [m.milestone_id, enrolId])).rows?.[0];
    if (!s) {
      out.push(0);
      continue;
    }
    const f = await finalOf(c, s);
    if (f.final !== null) out.push(f.final);
  }
  return out;
}

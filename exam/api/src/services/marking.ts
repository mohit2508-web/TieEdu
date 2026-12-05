import type { Db, Queryable } from '../db/db';
import { newId, randomToken } from '../lib/crypto';
import { MARKED_KINDS } from '../content/rules';
import type { MediaStore } from '../media/storage';
import { acceptsWrites, isBlank } from '../runner/rules';
import { answerCode, markState, validPoints, wordCount, type Mark } from '../runner/marking';
import { contentForAttempt, loadOwnAttempt, parsePaper, type AttemptRow } from './attempts';
import { hasOrgAccess } from './access';
import { TIEEDU_ORG } from './content';
import { HttpError, audit, bad, conflict, forbidden, notFound, requirePerm, str, type StaffCtx } from './context';

/**
 * TiEEdu Exam E6a: written, file and audio answers.
 * Candidates upload files/recordings straight to storage (like proctoring
 * pictures, but these are exam answers and are kept with the scores).
 * Markers mark blind; two marks, a third when they differ (runner/marking.ts).
 * The attempt's score becomes final only when every such answer is marked.
 */

// ---------------------------------------------------------------------------
// Candidate: uploading a file or a recording for an answer
// ---------------------------------------------------------------------------

const TYPES: Record<string, { ext: string; for: 'pdf' | 'image' | 'audio' }> = {
  'application/pdf': { ext: 'pdf', for: 'pdf' },
  'image/jpeg': { ext: 'jpg', for: 'image' },
  'image/png': { ext: 'png', for: 'image' },
  'audio/webm': { ext: 'webm', for: 'audio' },
  'audio/ogg': { ext: 'ogg', for: 'audio' },
  'audio/mp4': { ext: 'm4a', for: 'audio' },
};
export const ANSWER_FILE_MAX = 10_000_000;
export const ANSWER_AUDIO_MAX = 8_000_000;
const MAX_PER_ITEM = 10;

export async function requestAnswerUpload(db: Db, store: MediaStore | null, key: Buffer, candidateId: string, attemptId: string, raw: { itemId?: unknown; contentType?: unknown; bytes?: unknown; name?: unknown }, now: Date) {
  if (!store) throw new HttpError(503, 'File answers cannot be uploaded on this server yet. Tell the exam team.', 'no_storage');
  const itemId = str(raw.itemId, 64);
  const t = TYPES[String(raw.contentType ?? '').split(';')[0].trim()];
  const bytes = Math.round(Number(raw.bytes));
  const name = str(raw.name, 120).replace(/[^\w .()-]/g, '_') || 'answer';
  return db.tx(async (q) => {
    const { a } = await loadOwnAttempt(q, candidateId, attemptId, true);
    if (a.status !== 'in_progress' || !a.ends_at) throw conflict('The exam is not running.');
    if (a.paused_at) throw new HttpError(423, 'Your exam is paused by the proctor.', 'paused');
    if (!acceptsWrites(new Date(a.ends_at), now)) throw new HttpError(409, 'Your time is over.', 'time_over');
    const ref = parsePaper(a.paper).sections.flatMap((s) => s.items).find((i) => i.item_id === itemId);
    if (!ref || (ref.kind !== 'file' && ref.kind !== 'audio')) throw bad('This question does not take a file.');
    const c = await contentForAttempt(q, attemptId, itemId, key);
    if (!t) throw bad(ref.kind === 'audio' ? 'Recordings must be WebM, Ogg or MP4 audio.' : 'Files must be a PDF, JPEG or PNG.');
    if (ref.kind === 'audio' && t.for !== 'audio') throw bad('This question takes a recording.');
    if (ref.kind === 'file' && (t.for === 'audio' || !(c?.marked?.file_types ?? []).includes(t.for as 'pdf' | 'image'))) throw bad(`This question takes: ${(c?.marked?.file_types ?? []).map((x) => (x === 'pdf' ? 'PDF' : 'a picture (JPEG, PNG)')).join(' or ')}.`);
    const max = ref.kind === 'audio' ? ANSWER_AUDIO_MAX : ANSWER_FILE_MAX;
    if (!Number.isInteger(bytes) || bytes < 100 || bytes > max) throw bad(`The file must be under ${Math.round(max / 1_000_000)} MB.`);
    const n = Number((await q.query<{ n: string }>('SELECT COUNT(*)::INT AS n FROM ex_media WHERE attempt_id = $1 AND item_id = $2', [attemptId, itemId])).rows[0].n);
    if (n >= MAX_PER_ITEM) throw new HttpError(429, 'Too many uploads for this question.');
    const mediaId = newId();
    const objectKey = `att/${attemptId}/answer/${itemId.replace(/[^a-z0-9-]/gi, 'x')}/${now.getTime()}-${randomToken(6).replace(/[^a-z0-9]/gi, 'x')}.${t.ext}`;
    const kind = ref.kind === 'audio' ? 'answer_audio' : 'answer_file';
    await q.query('INSERT INTO ex_media (media_id, attempt_id, kind, object_key, content_type, bytes, created_at, item_id, file_name) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [mediaId, attemptId, kind, objectKey, String(raw.contentType).split(';')[0].trim(), bytes, now, itemId, name]);
    return { mediaId, ...store.presignPut(objectKey, String(raw.contentType).split(';')[0].trim(), bytes, 600, now) };
  });
}

/** An answer that points at a file must point at an uploaded file of this attempt and question. */
export async function checkFileAnswer(q: Queryable, attemptId: string, itemId: string, response: unknown) {
  if (response === null || response === undefined) return;
  const id = (response as { mediaId?: unknown })?.mediaId;
  if (typeof id !== 'string') throw bad('A file answer must refer to an uploaded file.');
  const ok = (await q.query(`SELECT 1 FROM ex_media WHERE media_id = $1 AND attempt_id = $2 AND item_id = $3 AND status = 'uploaded'`, [id, attemptId, itemId])).rows.length;
  if (!ok) throw bad('That file was not uploaded for this question. Upload it again.');
}

// ---------------------------------------------------------------------------
// Marking
// ---------------------------------------------------------------------------

interface Need { attemptId: string; itemId: string; sittingId: string; title: string; orgId: string; kind: string; max: number; no: number; marks: Mark[]; submittedAt: Date }

/** Every answer still waiting for marks (oldest exams first). */
async function waiting(q: Queryable): Promise<Need[]> {
  const atts = (await q.query<AttemptRow & { title: string; org_id: string }>(
    `SELECT a.*, s.title, s.org_id FROM ex_attempt a JOIN ex_sitting s ON s.sitting_id = a.sitting_id
     WHERE a.status = 'submitted' AND a.score_status = 'pending' ORDER BY a.submitted_at LIMIT 500`
  )).rows;
  if (!atts.length) return [];
  const ids = atts.map((a) => a.attempt_id);
  const answers = new Map((await q.query<{ attempt_id: string; item_id: string; response: unknown }>('SELECT attempt_id, item_id, response FROM ex_answer WHERE attempt_id = ANY($1)', [ids])).rows.map((r) => [`${r.attempt_id}|${r.item_id}`, r.response]));
  const marks = new Map<string, Mark[]>();
  for (const m of (await q.query<{ attempt_id: string; item_id: string; marker_id: string; points: string; max_points: string }>('SELECT * FROM ex_mark WHERE attempt_id = ANY($1) ORDER BY created_at', [ids])).rows) {
    const k = `${m.attempt_id}|${m.item_id}`;
    marks.set(k, [...(marks.get(k) ?? []), { markerId: m.marker_id, points: Number(m.points), max: Number(m.max_points) }]);
  }
  const out: Need[] = [];
  for (const a of atts) {
    let no = 0;
    for (const s of parsePaper(a.paper).sections) {
      for (const it of s.items) {
        no++;
        if (!MARKED_KINDS.includes(it.kind)) continue;
        const k = `${a.attempt_id}|${it.item_id}`;
        if (isBlank(answers.get(k))) continue;
        const ms = marks.get(k) ?? [];
        if (markState(ms).state === 'final') continue;
        out.push({ attemptId: a.attempt_id, itemId: it.item_id, sittingId: a.sitting_id, title: a.title, orgId: a.org_id, kind: it.kind, max: s.marks.correct, no, marks: ms, submittedAt: a.submitted_at! });
      }
    }
  }
  return out;
}

async function visible(q: Queryable, ctx: StaffCtx, list: Need[]) {
  const ok = new Map<string, boolean>();
  const out: Need[] = [];
  for (const n of list) {
    if (!ok.has(n.orgId)) ok.set(n.orgId, n.orgId === TIEEDU_ORG || (await hasOrgAccess(q, ctx.staffId, n.orgId, 'org_manage', ctx.now)));
    if (ok.get(n.orgId)) out.push(n);
  }
  return out;
}

/** Per exam: how many answers wait for marks, and how many of them I can mark. */
export async function markingSummary(db: Db, ctx: StaffCtx) {
  requirePerm(ctx, 'ex.marking.mark');
  const all = await visible(db, ctx, await waiting(db));
  const by = new Map<string, { sittingId: string; title: string; waiting: number; forMe: number }>();
  for (const n of all) {
    const e = by.get(n.sittingId) ?? { sittingId: n.sittingId, title: n.title, waiting: 0, forMe: 0 };
    e.waiting++;
    if (!n.marks.some((m) => m.markerId === ctx.staffId)) e.forMe++;
    by.set(n.sittingId, e);
  }
  return { exams: [...by.values()], forMe: [...by.values()].reduce((s, e) => s + e.forMe, 0) };
}

/** The next answer for me to mark: no name, no other marks. */
export async function nextToMark(db: Db, ctx: StaffCtx, store: MediaStore | null, key: Buffer, f: { sittingId?: unknown }) {
  requirePerm(ctx, 'ex.marking.mark');
  const all = (await visible(db, ctx, await waiting(db))).filter((n) => !n.marks.some((m) => m.markerId === ctx.staffId) && (!f.sittingId || n.sittingId === f.sittingId));
  const n = all[0];
  if (!n) return { task: null, left: 0 };
  const c = await contentForAttempt(db, n.attemptId, n.itemId, key);
  const resp = (await db.query<{ response: unknown }>('SELECT response FROM ex_answer WHERE attempt_id = $1 AND item_id = $2', [n.attemptId, n.itemId])).rows[0]?.response;
  let answer: { text?: string; words?: number; file?: { url: string | null; name: string; type: string } } = {};
  if (n.kind === 'subjective') answer = { text: String(resp ?? ''), words: wordCount(String(resp ?? '')) };
  else {
    const id = (typeof resp === 'string' ? JSON.parse(resp) : resp as { mediaId?: string })?.mediaId;
    const m = (await db.query<{ object_key: string; file_name: string | null; content_type: string }>('SELECT object_key, file_name, content_type FROM ex_media WHERE media_id = $1 AND attempt_id = $2', [id, n.attemptId])).rows[0];
    answer = { file: m ? { url: store ? store.presignGet(m.object_key, 900, ctx.now) : null, name: m.file_name || 'answer', type: m.content_type } : { url: null, name: 'missing', type: '' } };
  }
  return {
    task: {
      attemptId: n.attemptId,
      itemId: n.itemId,
      code: answerCode(n.attemptId, n.itemId),
      exam: n.title,
      questionNo: n.no,
      kind: n.kind,
      maxPoints: n.max,
      round: n.marks.length + 1,
      question: c?.stem ?? '',
      rubric: c?.marked?.rubric ?? '',
      limits: c?.marked ? { wordLimit: c.marked.word_limit, maxSeconds: c.marked.max_seconds } : null,
      answer,
    },
    left: all.length,
  };
}

export async function submitMark(db: Db, ctx: StaffCtx, raw: { attemptId?: unknown; itemId?: unknown; points?: unknown; comment?: unknown }, onFinal: (attemptId: string) => Promise<void>) {
  requirePerm(ctx, 'ex.marking.mark');
  const attemptId = str(raw.attemptId, 64);
  const itemId = str(raw.itemId, 64);
  const comment = str(raw.comment, 1000);
  const res = await db.tx(async (q) => {
    const list = (await waiting(q)).filter((n) => n.attemptId === attemptId && n.itemId === itemId);
    const n = list[0];
    if (!n) throw notFound('This answer is not waiting for a mark (it may already be marked).');
    if ((await visible(q, ctx, [n])).length === 0) throw forbidden('Ask for access to this organisation first.');
    if (n.marks.some((m) => m.markerId === ctx.staffId)) throw forbidden('You have already marked this answer; a different marker gives the next mark.');
    const points = validPoints(raw.points, n.max);
    if (points === null) throw bad(`Give 0 to ${n.max} marks, in steps of 0.5.`);
    if (n.marks.length === 2 && comment.length < 10) throw bad('As the third marker, write a short reason for your mark.');
    await q.query('INSERT INTO ex_mark (attempt_id, item_id, marker_id, points, max_points, comment, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)', [attemptId, itemId, ctx.staffId, points, n.max, comment, ctx.now]);
    const after = markState([...n.marks, { markerId: ctx.staffId, points, max: n.max }]);
    await audit(q, ctx, { action: 'marking.marked', target_type: 'attempt', target_id: attemptId, detail: { item_id: itemId, round: n.marks.length + 1, state: after.state } });
    return after;
  });
  if (res.state === 'final') await onFinal(attemptId);
  return { state: res.state };
}

/** Used when scoring: the final fraction of each marked answer, or "still waiting". */
export async function markedFractions(q: Queryable, attemptId: string, items: { item_id: string }[], answers: Map<string, unknown>): Promise<{ graded: Map<string, number>; pending: boolean }> {
  const graded = new Map<string, number>();
  let pending = false;
  const rows = (await q.query<{ item_id: string; marker_id: string; points: string; max_points: string }>('SELECT item_id, marker_id, points, max_points FROM ex_mark WHERE attempt_id = $1 ORDER BY created_at', [attemptId])).rows;
  for (const it of items) {
    if (isBlank(answers.get(it.item_id))) {
      graded.set(it.item_id, 0);
      continue;
    }
    const st = markState(rows.filter((r) => r.item_id === it.item_id).map((r) => ({ markerId: r.marker_id, points: Number(r.points), max: Number(r.max_points) })));
    if (st.state === 'final') graded.set(it.item_id, st.fraction ?? 0);
    else pending = true;
  }
  return { graded, pending };
}

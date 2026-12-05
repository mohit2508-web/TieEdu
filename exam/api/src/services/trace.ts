import type { Db } from '../db/db';
import { openContent } from './content';
import { parsePaper } from './attempts';
import { hasOrgAccess } from './access';
import { TIEEDU_ORG } from './content';
import { LEAK_MATCH_AT, containment, findCanaries, optionOrderIn, stripInvisible } from '../runner/trace';
import { audit, bad, forbidden, notFound, requirePerm, type StaffCtx } from './context';
import { MARKED_KINDS } from '../content/rules';

/**
 * TiEEdu Exam E6b (plan §7.2, §7.3):
 * - the writing history of an attempt, for a replay in the review;
 * - tracing leaked question text back to the paper (and candidate) it came from.
 */

export async function writingHistory(db: Db, ctx: StaffCtx, attemptId: string) {
  requirePerm(ctx, 'ex.sitting.view');
  const a = (await db.query<{ paper: string; org_id: string }>('SELECT a.paper, s.org_id FROM ex_attempt a JOIN ex_sitting s ON s.sitting_id = a.sitting_id WHERE a.attempt_id = $1', [attemptId])).rows[0];
  if (!a) throw notFound('Attempt not found.');
  if (a.org_id !== TIEEDU_ORG && !(await hasOrgAccess(db, ctx.staffId, a.org_id, 'org_manage', ctx.now))) throw forbidden('Ask for access to this organisation first.');
  const rows = (await db.query<{ item_id: string; at: Date; len: number; added: number; jump: boolean; text: string }>('SELECT item_id, at, len, added, jump, text FROM ex_answer_history WHERE attempt_id = $1 ORDER BY item_id, seq', [attemptId])).rows;
  const items: { itemId: string; kind: string; questionNo: number; snapshots: { at: Date; len: number; added: number; jump: boolean; text: string }[] }[] = [];
  let no = 0;
  for (const s of parsePaper(a.paper).sections) for (const it of s.items) {
    no++;
    const snaps = rows.filter((r) => r.item_id === it.item_id);
    if (snaps.length) items.push({ itemId: it.item_id, kind: it.kind, questionNo: no, snapshots: snaps.map((r) => ({ at: r.at, len: Number(r.len), added: Number(r.added), jump: r.jump, text: r.text })) });
  }
  await db.tx((q) => audit(q, ctx, { action: 'integrity.history_viewed', target_type: 'attempt', target_id: attemptId, detail: { items: items.length } }));
  return { items };
}

interface Hit { attemptId: string; name: string; examId: string; exam: string; submittedAt: Date | null; how: 'mark' | 'option_order' }

/** Paste leaked text (from a chat group, a website): find whose paper it came from. */
export async function traceLeak(db: Db, ctx: StaffCtx, key: Buffer, raw: { text?: unknown }) {
  requirePerm(ctx, 'ex.leak.trace');
  const text = typeof raw.text === 'string' ? raw.text.slice(0, 50_000) : '';
  if (stripInvisible(text).trim().length < 20) throw bad('Paste the leaked text (at least a whole question).');
  const visible = async (orgId: string) => orgId === TIEEDU_ORG || hasOrgAccess(db, ctx.staffId, orgId, 'org_manage', ctx.now);
  const row = (r: { attempt_id: string; name: string; exam_id: string; title: string; submitted_at: Date | null }, how: Hit['how']): Hit => ({ attemptId: r.attempt_id, name: r.name, examId: r.exam_id, exam: r.title, submittedAt: r.submitted_at, how });

  // 1) The invisible mark: exact.
  const marks = findCanaries(text);
  const byMark: Hit[] = [];
  if (marks.length) {
    for (const r of (await db.query<{ attempt_id: string; name: string; exam_id: string; title: string; submitted_at: Date | null; org_id: string }>(
      `SELECT a.attempt_id, c.name, c.exam_id, s.title, a.submitted_at, s.org_id FROM ex_attempt a JOIN ex_candidate c ON c.candidate_id = a.candidate_id JOIN ex_sitting s ON s.sitting_id = a.sitting_id WHERE a.canary = ANY($1)`, [marks]
    )).rows) if (await visible(r.org_id)) byMark.push(row(r, 'mark'));
  }

  // 2) The question text, and the order its options appear in (each paper has its own order).
  const since = new Date(ctx.now.getTime() - 180 * 24 * 3600_000);
  const atts = (await db.query<{ attempt_id: string; paper: string; name: string; exam_id: string; title: string; submitted_at: Date | null; org_id: string }>(
    `SELECT a.attempt_id, a.paper, c.name, c.exam_id, s.title, a.submitted_at, s.org_id FROM ex_attempt a JOIN ex_candidate c ON c.candidate_id = a.candidate_id JOIN ex_sitting s ON s.sitting_id = a.sitting_id WHERE a.created_at > $1 ORDER BY a.created_at DESC LIMIT 5000`, [since]
  )).rows;
  const refs = new Map<string, { item_id: string; version: number }>();
  for (const a of atts) for (const s of parsePaper(a.paper).sections) for (const it of s.items) if (!MARKED_KINDS.includes(it.kind)) refs.set(`${it.item_id}@${it.version}`, it);
  const versions = refs.size ? (await db.query<{ item_id: string; version: number; content_enc: string; code: string }>(
    `SELECT v.item_id, v.version, v.content_enc, i.code FROM ex_item_version v JOIN ex_item i ON i.item_id = v.item_id WHERE (v.item_id || '@' || v.version::TEXT) = ANY($1)`, [[...refs.keys()]]
  )).rows : [];
  const byQuestion: { itemId: string; code: string; question: string; match: number; order: string[]; samePaperOrder: number; attempts: Hit[] }[] = [];
  for (const v of versions) {
    const c = openContent(v.content_enc, key);
    const match = containment(c.stem, text);
    if (match < LEAK_MATCH_AT) continue;
    const order = optionOrderIn(text, c.options);
    const hits: Hit[] = [];
    if (order.length) {
      for (const a of atts) {
        const it = parsePaper(a.paper).sections.flatMap((s) => s.items).find((x) => x.item_id === v.item_id && x.version === Number(v.version));
        if (!it) continue;
        const seen = it.option_order.filter((id) => order.includes(id));
        if (seen.join() === order.join() && (await visible(a.org_id))) hits.push(row(a, 'option_order'));
      }
    }
    byQuestion.push({ itemId: v.item_id, code: v.code, question: c.stem.slice(0, 160), match: Math.round(match * 100) / 100, order, samePaperOrder: hits.length, attempts: hits.slice(0, 50) });
  }
  await db.tx((q) => audit(q, ctx, { action: 'leak.traced', target_type: 'leak', target_id: null, detail: { marks: marks.length, by_mark: byMark.length, questions: byQuestion.length, text_chars: text.length } }));
  return { byMark, byQuestion };
}

import crypto from 'crypto';
import { getPool } from '../db/client';
import { HqAuthority, writeHqAudit } from './access';
import { HqError, createApproval, registerApprovalEffect } from './store';
import { hqCan } from './permissions';
import { runSuite, runnerConfigured } from '../lib/codeRunner';
import {
  BlueprintSpec,
  DEFAULT_BLUEPRINT,
  ItemContent,
  ItemStatus,
  PoolItem,
  SOURCE_TYPES,
  blindSolveMatches,
  coverage,
  isSection,
  nearDuplicates,
  previewDraws,
  validateBlueprint,
  validateItem,
} from './assessment';

/**
 * Fellowship HQ phase 2a — item bank, four-step review, passages, blueprints.
 *
 * Who sees the key: the author, and anyone with hq.items.read. A blind solver
 * never does: they answer first, and the system compares. The language check
 * comes after, by a third person (not the author, not the blind solver).
 * No item reaches "approved" without both; nothing reaches "live" without a
 * pilot (phase 2b).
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
const canManage = (a: HqAuthority) => hqCan(a.permissions, 'hq.items.manage');
const canReadAll = (a: HqAuthority) => hqCan(a.permissions, 'hq.items.read');

// ---------------------------------------------------------------------------
// Item rows
// ---------------------------------------------------------------------------

export interface ItemRow extends ItemContent {
  item_id: string;
  code: string;
  status: ItemStatus;
  version: number;
  author_id: string;
  author_email: string;
  checks: { errors?: string[]; warnings?: string[]; duplicates?: Array<{ item_id: string; code: string; score: number }>; code_run?: any; at?: string };
  exposure: number;
  p_value: number | null;
  discrimination: number | null;
  retired_reason: string | null;
  created_at: string;
  updated_at: string;
  /** False when the key, explanation, reference solution and hidden tests were removed for this viewer. */
  key_visible: boolean;
}

function toItem(r: any, reveal: boolean): ItemRow {
  const coding = j<any>(r.coding, null);
  const row: ItemRow = {
    item_id: r.item_id,
    code: r.code,
    section: r.section,
    domain: r.domain,
    difficulty: r.difficulty,
    kind: r.kind,
    stem: r.stem,
    options: j(r.options, []),
    answer: j(r.answer, null),
    coding,
    explanation: r.explanation || '',
    passage_id: r.passage_id ?? null,
    source_type: r.source_type,
    source_note: r.source_note || '',
    status: r.status,
    version: Number(r.version),
    author_id: r.author_id,
    author_email: r.author_email,
    checks: j(r.checks, {}),
    exposure: Number(r.exposure || 0),
    p_value: r.p_value === null || r.p_value === undefined ? null : Number(r.p_value),
    discrimination: r.discrimination === null || r.discrimination === undefined ? null : Number(r.discrimination),
    retired_reason: r.retired_reason ?? null,
    created_at: iso(r.created_at)!,
    updated_at: iso(r.updated_at)!,
    key_visible: reveal,
  };
  if (!reveal) {
    row.answer = null;
    row.explanation = '';
    row.source_note = '';
    if (coding) row.coding = { languages: coding.languages, starter: coding.starter, reference: { lang: coding.reference?.lang, code: '' }, tests: (coding.tests || []).filter((t: any) => t.sample) };
  }
  return row;
}

const canSeeKey = (a: HqAuthority, r: { author_id: string }) => r.author_id === a.userId || canReadAll(a);

function cleanContent(input: any): ItemContent {
  const opts = Array.isArray(input?.options) ? input.options.slice(0, 6) : [];
  const kind = input?.kind;
  let answer: ItemContent['answer'] = null;
  if (kind === 'numeric') {
    answer = { value: Number(input?.answer?.value), tolerance: Number(input?.answer?.tolerance ?? 0) };
  } else if (kind === 'mcq_single' || kind === 'mcq_multi') {
    answer = Array.isArray(input?.answer) ? [...new Set(input.answer.map((x: unknown) => String(x)))] as string[] : [];
  }
  let coding: ItemContent['coding'] = null;
  if (kind === 'coding' && input?.coding) {
    const c = input.coding;
    coding = {
      languages: Array.isArray(c.languages) ? c.languages.map(String).slice(0, 4) : [],
      starter: typeof c.starter === 'object' && c.starter ? Object.fromEntries(Object.entries(c.starter).map(([k, v]) => [k, String(v).slice(0, 20_000)])) : {},
      reference: { lang: String(c.reference?.lang || '') as any, code: String(c.reference?.code || '').slice(0, 60_000) },
      tests: Array.isArray(c.tests)
        ? c.tests.slice(0, 60).map((t: any) => ({ input: String(t?.input ?? '').slice(0, 100_000), output: String(t?.output ?? '').slice(0, 100_000), sample: !!t?.sample }))
        : [],
    };
  }
  return {
    section: input?.section,
    domain: String(input?.domain || ''),
    difficulty: input?.difficulty,
    kind,
    stem: String(input?.stem || '').slice(0, 6500),
    options: kind === 'mcq_single' || kind === 'mcq_multi' ? opts.map((o: any, i: number) => ({ id: String(o?.id || 'ABCDEF'[i]).slice(0, 4), text: String(o?.text || '').slice(0, 1000) })) : [],
    answer,
    coding,
    explanation: String(input?.explanation || '').slice(0, 6000),
    passage_id: input?.passage_id ? String(input.passage_id) : null,
    source_type: SOURCE_TYPES.includes(input?.source_type) ? input.source_type : 'original',
    source_note: String(input?.source_note || '').slice(0, 1000),
  };
}

async function newCode(c: Q): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const code = `FQ-${crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6)}`;
    const r = await c.query(`SELECT 1 FROM fellow_item WHERE code=$1`, [code]);
    if (!r.rows?.length) return code;
  }
  throw new HqError(500, 'Could not allocate an item code. Try again.');
}

const contentOf = (it: ItemContent) => ({
  section: it.section,
  domain: it.domain,
  difficulty: it.difficulty,
  kind: it.kind,
  stem: it.stem,
  options: it.options,
  answer: it.answer,
  coding: it.coding,
  explanation: it.explanation,
  passage_id: it.passage_id,
  source_type: it.source_type,
  source_note: it.source_note,
});

async function loadItem(c: Q, id: string, lock = false) {
  const r = await c.query(`SELECT * FROM fellow_item WHERE item_id=$1 ${lock ? 'FOR UPDATE' : ''}`, [id]);
  if (!r.rows?.length) throw new HqError(404, 'Item not found');
  return r.rows[0];
}

async function checkPassage(c: Q, it: ItemContent) {
  if (!it.passage_id) return;
  const r = await c.query(`SELECT status FROM fellow_passage WHERE passage_id=$1`, [it.passage_id]);
  if (!r.rows?.length) throw new HqError(400, 'Unknown passage.');
  if (r.rows[0].status === 'retired') throw new HqError(400, 'That passage is retired.');
}

export async function createItem(actor: HqAuthority, input: any): Promise<ItemRow> {
  const it = cleanContent(input);
  if (!isSection(it.section)) throw new HqError(400, 'Choose a section.');
  const checks = { ...validateItem(it), at: new Date().toISOString() };
  return tx(async (c) => {
    await checkPassage(c, it);
    const code = await newCode(c);
    const ins = await c.query(
      `INSERT INTO fellow_item (code, section, domain, difficulty, kind, stem, options, answer, coding, explanation, passage_id, source_type, source_note, author_id, author_email, checks)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
      [code, it.section, it.domain, it.difficulty, it.kind, it.stem, JSON.stringify(it.options), JSON.stringify(it.answer), JSON.stringify(it.coding), it.explanation, it.passage_id, it.source_type, it.source_note, actor.userId, actor.email, JSON.stringify(checks)]
    );
    const row = ins.rows[0];
    await c.query(`INSERT INTO fellow_item_version (item_id, version, content, edited_by) VALUES ($1,1,$2,$3)`, [row.item_id, JSON.stringify(contentOf(it)), actor.userId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'item.create', object_type: 'item', object_id: row.item_id, after: { code, section: it.section, domain: it.domain, difficulty: it.difficulty } }, c);
    return toItem(row, true);
  });
}

export async function updateItem(actor: HqAuthority, id: string, input: any, reason: string): Promise<ItemRow> {
  const it = cleanContent(input);
  if (!isSection(it.section)) throw new HqError(400, 'Choose a section.');
  return tx(async (c) => {
    const cur = await loadItem(c, id, true);
    const own = cur.author_id === actor.userId;
    if (cur.status === 'retired') throw new HqError(409, 'Retired items cannot be edited.');
    if (['in_review', 'language_check'].includes(cur.status)) throw new HqError(409, 'This item is being reviewed. Wait for the result, or ask the reviewer to return it.');
    if (['approved', 'live'].includes(cur.status)) {
      if (!canManage(actor)) throw new HqError(403, 'Only the assessment lead can change an approved item.');
      if (!reason.trim()) throw new HqError(400, 'Say why an approved item is changing. It goes back through review.');
    } else if (!own && !canManage(actor)) throw new HqError(403, 'You can edit only your own items.');
    await checkPassage(c, it);
    const checks = { ...validateItem(it), at: new Date().toISOString() };
    const version = Number(cur.version) + 1;
    const upd = await c.query(
      `UPDATE fellow_item SET section=$2, domain=$3, difficulty=$4, kind=$5, stem=$6, options=$7, answer=$8, coding=$9, explanation=$10, passage_id=$11, source_type=$12, source_note=$13,
              checks=$14, version=$15, status=CASE WHEN status IN ('approved','live') THEN 'draft' ELSE status END, updated_at=NOW()
        WHERE item_id=$1 RETURNING *`,
      [id, it.section, it.domain, it.difficulty, it.kind, it.stem, JSON.stringify(it.options), JSON.stringify(it.answer), JSON.stringify(it.coding), it.explanation, it.passage_id, it.source_type, it.source_note, JSON.stringify(checks), version]
    );
    await c.query(`INSERT INTO fellow_item_version (item_id, version, content, edited_by) VALUES ($1,$2,$3,$4)`, [id, version, JSON.stringify(contentOf(it)), actor.userId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'item.update', object_type: 'item', object_id: id, before: { version: cur.version, status: cur.status }, after: { version, status: upd.rows[0].status }, reason: reason || null }, c);
    return toItem(upd.rows[0], true);
  });
}

async function duplicatesFor(c: Q, it: ItemContent, excludeId: string | null) {
  const r = await c.query(
    `SELECT item_id, code, stem, options FROM fellow_item WHERE section=$1 AND status <> 'retired' AND ($2::text IS NULL OR item_id <> $2)`,
    [it.section, excludeId]
  );
  return nearDuplicates(it, (r.rows || []).map((x: any) => ({ item_id: x.item_id, code: x.code, stem: x.stem, options: j(x.options, []) })));
}

/** Submit for review: automatic checks must pass; coding items must pass their own tests. */
export async function submitItem(actor: HqAuthority, id: string, ackDuplicates: boolean): Promise<ItemRow> {
  const pre = await loadItem(getPool(), id);
  if (pre.author_id !== actor.userId && !canManage(actor)) throw new HqError(403, 'Only the author submits an item.');
  if (!['draft', 'returned'].includes(pre.status)) throw new HqError(409, `This item is ${pre.status}; only drafts and returned items can be submitted.`);
  const it = toItem(pre, true) as ItemContent;
  const v = validateItem(it);
  if (v.errors.length) throw new HqError(422, `Fix these first: ${v.errors.join(' ')}`);
  const dups = await duplicatesFor(getPool(), it, id);
  if (dups.length && !ackDuplicates) {
    throw new HqError(409, `This looks like ${dups.map((d) => `${d.code} (${Math.round(d.score * 100)}% similar)`).join(', ')}. Change it, or confirm it is a different question.`);
  }
  let codeRun: any = null;
  if (it.kind === 'coding') {
    if (!runnerConfigured()) throw new HqError(503, 'The code runner is not configured on this server (PISTON_API_URL or JUDGE0_API_URL), so the reference solution cannot be checked. Coding items wait until it is.');
    const suite = await runSuite(it.coding!.reference.lang as any, it.coding!.reference.code, it.coding!.tests);
    codeRun = { verdict: suite.verdict, passed: suite.passed, total: suite.total, compile_error: suite.compile_error || null };
    if (suite.verdict !== 'accepted') {
      await getPool().query(`UPDATE fellow_item SET checks = $2 WHERE item_id=$1`, [id, JSON.stringify({ ...v, duplicates: dups, code_run: codeRun, at: new Date().toISOString() })]);
      throw new HqError(422, `The reference solution passes ${suite.passed} of ${suite.total} tests (${suite.verdict}). Fix the solution or the tests.`);
    }
  }
  return tx(async (c) => {
    const cur = await loadItem(c, id, true);
    if (Number(cur.version) !== Number(pre.version) || cur.status !== pre.status) throw new HqError(409, 'The item changed while it was being checked. Submit again.');
    const upd = await c.query(`UPDATE fellow_item SET status='in_review', checks=$2, updated_at=NOW() WHERE item_id=$1 RETURNING *`, [
      id,
      JSON.stringify({ ...v, duplicates: dups, duplicates_acknowledged: dups.length ? actor.email : null, code_run: codeRun, at: new Date().toISOString() }),
    ]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'item.submit', object_type: 'item', object_id: id, after: { version: cur.version, duplicates: dups.map((d) => d.code) } }, c);
    return toItem(upd.rows[0], true);
  });
}

export interface ItemFilter {
  mine?: boolean;
  status?: string;
  section?: string;
  domain?: string;
  difficulty?: string;
  q?: string;
  offset?: number;
}

export async function listItems(actor: HqAuthority, f: ItemFilter) {
  const where: string[] = [];
  const params: any[] = [];
  const add = (sql: string, v: unknown) => {
    params.push(v);
    where.push(sql.replace('?', `$${params.length}`));
  };
  if (f.mine || !canReadAll(actor)) add('author_id = ?', actor.userId);
  if (f.status) add('status = ?', f.status);
  if (f.section) add('section = ?', f.section);
  if (f.domain) add('domain = ?', f.domain);
  if (f.difficulty) add('difficulty = ?', f.difficulty);
  if (f.q) {
    params.push(`%${f.q}%`);
    where.push(`(code ILIKE $${params.length} OR stem ILIKE $${params.length})`);
  }
  const sqlWhere = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const offset = Math.max(0, Math.min(Number(f.offset) || 0, 100_000));
  const r = await getPool().query(`SELECT * FROM fellow_item ${sqlWhere} ORDER BY updated_at DESC LIMIT 200 OFFSET ${offset}`, params);
  const n = await getPool().query(`SELECT COUNT(*) AS n FROM fellow_item ${sqlWhere}`, params);
  return { total: Number(n.rows[0].n), items: (r.rows || []).map((x: any) => toItem(x, canSeeKey(actor, x))) };
}

export async function itemDetail(actor: HqAuthority, id: string) {
  const r = await loadItem(getPool(), id);
  const own = r.author_id === actor.userId;
  const inQueue = hqCan(actor.permissions, 'hq.items.review') && !own && ['in_review', 'language_check'].includes(r.status);
  if (!own && !canReadAll(actor) && !inQueue) throw new HqError(404, 'Item not found');
  const reviews = await getPool().query(`SELECT * FROM fellow_item_review WHERE item_id=$1 ORDER BY at DESC LIMIT 50`, [id]);
  const blindSolver = await currentBlindSolver(getPool(), id, Number(r.version));
  // A reviewer at language check may see the key; at blind solve they may not.
  const reveal = canSeeKey(actor, r) || (inQueue && r.status === 'language_check' && blindSolver !== actor.userId);
  const passage = r.passage_id ? (await getPool().query(`SELECT passage_id, title, body, status FROM fellow_passage WHERE passage_id=$1`, [r.passage_id])).rows?.[0] || null : null;
  return {
    item: toItem(r, reveal),
    passage,
    reviews: (reviews.rows || []).map((x: any) => ({
      review_id: x.review_id,
      version: Number(x.version),
      stage: x.stage,
      reviewer_email: reveal || x.reviewer_id === actor.userId ? x.reviewer_email : 'reviewer',
      matched: x.matched,
      verdict: x.verdict,
      notes: x.notes,
      at: iso(x.at),
    })),
    can: {
      edit: (own && ['draft', 'returned'].includes(r.status)) || (canManage(actor) && !['in_review', 'language_check', 'retired'].includes(r.status)),
      submit: (own || canManage(actor)) && ['draft', 'returned'].includes(r.status),
      blind_solve: inQueue && r.status === 'in_review',
      language_check: inQueue && r.status === 'language_check' && blindSolver !== actor.userId,
      retire: canManage(actor) && r.status !== 'retired',
    },
  };
}

async function currentBlindSolver(c: Q, id: string, version: number): Promise<string | null> {
  const r = await c.query(`SELECT reviewer_id FROM fellow_item_review WHERE item_id=$1 AND version=$2 AND stage='blind_solve' AND verdict='pass' ORDER BY at DESC LIMIT 1`, [id, version]);
  return r.rows?.[0]?.reviewer_id ?? null;
}

export async function reviewQueue(actor: HqAuthority) {
  const r = await getPool().query(
    `SELECT i.*, (SELECT reviewer_id FROM fellow_item_review v WHERE v.item_id=i.item_id AND v.version=i.version AND v.stage='blind_solve' AND v.verdict='pass' ORDER BY at DESC LIMIT 1) AS blind_solver
       FROM fellow_item i WHERE i.status IN ('in_review','language_check') AND i.author_id <> $1 ORDER BY i.updated_at ASC LIMIT 200`,
    [actor.userId]
  );
  return (r.rows || [])
    .filter((x: any) => !(x.status === 'language_check' && x.blind_solver === actor.userId))
    .map((x: any) => {
      const it = toItem(x, false);
      return { item_id: it.item_id, code: it.code, section: it.section, domain: it.domain, difficulty: it.difficulty, kind: it.kind, status: it.status, stage: it.status === 'in_review' ? 'blind_solve' : 'language', waiting_since: it.updated_at };
    });
}

export async function blindSolve(actor: HqAuthority, id: string, given: unknown, verdictIn: 'pass' | 'return' | null, notes: string) {
  return tx(async (c) => {
    const r = await loadItem(c, id, true);
    if (r.author_id === actor.userId) throw new HqError(403, 'You cannot review your own item.');
    if (r.status !== 'in_review') throw new HqError(409, 'This item is not waiting for a blind solve.');
    const it = toItem(r, true);
    let matched: boolean | null = null;
    let verdict: 'pass' | 'return';
    if (it.kind === 'coding') {
      if (verdictIn !== 'pass' && verdictIn !== 'return') throw new HqError(400, 'Say whether the problem is clear and fair (pass) or needs work (return).');
      if (verdictIn === 'return' && !notes.trim()) throw new HqError(400, 'Say what needs fixing.');
      verdict = verdictIn;
    } else {
      if (given === undefined || given === null || (Array.isArray(given) && !given.length) || given === '') throw new HqError(400, 'Give your answer first.');
      matched = blindSolveMatches(it, given);
      verdict = matched ? 'pass' : 'return';
    }
    await c.query(
      `INSERT INTO fellow_item_review (item_id, version, stage, reviewer_id, reviewer_email, given, matched, verdict, notes) VALUES ($1,$2,'blind_solve',$3,$4,$5,$6,$7,$8)`,
      [id, r.version, actor.userId, actor.email, JSON.stringify(given ?? null), matched, verdict, notes || '']
    );
    const next = verdict === 'pass' ? 'language_check' : 'returned';
    await c.query(`UPDATE fellow_item SET status=$2, updated_at=NOW() WHERE item_id=$1`, [id, next]);
    if (next === 'returned') {
      await c.query(`INSERT INTO fellow_alert (user_id, kind, title, body, object_type, object_id, severity) VALUES ($1,'item_returned',$2,$3,'item',$4,'warning')`, [
        r.author_id,
        `${r.code} returned at blind solve`,
        matched === false ? `The reviewer's answer did not match your key. ${notes}`.trim() : notes,
        id,
      ]);
    }
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'item.blind_solve', object_type: 'item', object_id: id, after: { verdict, matched, version: r.version } }, c);
    // The solver learns whether they matched, and only then sees the key.
    return { verdict, matched, status: next, key: matched === false ? it.answer : undefined };
  });
}

export async function languageCheck(actor: HqAuthority, id: string, verdict: 'pass' | 'return', notes: string) {
  if (verdict !== 'pass' && verdict !== 'return') throw new HqError(400, 'Verdict must be pass or return.');
  if (verdict === 'return' && !notes.trim()) throw new HqError(400, 'Say what needs fixing.');
  return tx(async (c) => {
    const r = await loadItem(c, id, true);
    if (r.author_id === actor.userId) throw new HqError(403, 'You cannot review your own item.');
    if (r.status !== 'language_check') throw new HqError(409, 'This item is not waiting for a language check.');
    if ((await currentBlindSolver(c, id, Number(r.version))) === actor.userId) throw new HqError(403, 'You blind-solved this item; a third person does the language check.');
    await c.query(`INSERT INTO fellow_item_review (item_id, version, stage, reviewer_id, reviewer_email, verdict, notes) VALUES ($1,$2,'language',$3,$4,$5,$6)`, [
      id,
      r.version,
      actor.userId,
      actor.email,
      verdict,
      notes || '',
    ]);
    const next = verdict === 'pass' ? 'approved' : 'returned';
    await c.query(`UPDATE fellow_item SET status=$2, updated_at=NOW() WHERE item_id=$1`, [id, next]);
    await c.query(`INSERT INTO fellow_alert (user_id, kind, title, body, object_type, object_id, severity) VALUES ($1,$2,$3,$4,'item',$5,$6)`, [
      r.author_id,
      verdict === 'pass' ? 'item_approved' : 'item_returned',
      verdict === 'pass' ? `${r.code} approved (waits for the pilot)` : `${r.code} returned at language check`,
      notes || '',
      id,
      verdict === 'pass' ? 'info' : 'warning',
    ]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'item.language_check', object_type: 'item', object_id: id, after: { verdict, version: r.version } }, c);
    return { verdict, status: next };
  });
}

export async function retireItem(actor: HqAuthority, id: string, reason: string) {
  if (!canManage(actor)) throw new HqError(403, 'Only the assessment lead retires items.');
  if (!reason.trim()) throw new HqError(400, 'Say why the item is retired (for example: leaked, outdated, poor statistics).');
  return tx(async (c) => {
    const r = await loadItem(c, id, true);
    if (r.status === 'retired') throw new HqError(409, 'Already retired.');
    await c.query(`UPDATE fellow_item SET status='retired', retired_reason=$2, updated_at=NOW() WHERE item_id=$1`, [id, reason]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'item.retire', object_type: 'item', object_id: id, before: { status: r.status }, after: { status: 'retired' }, reason }, c);
    return { ok: true };
  });
}

/** Counts by section, domain, difficulty and status: the bank at a glance. */
export async function bankSummary() {
  const r = await getPool().query(`SELECT section, domain, difficulty, status, COUNT(*) AS n FROM fellow_item GROUP BY 1,2,3,4`);
  return (r.rows || []).map((x: any) => ({ section: x.section, domain: x.domain, difficulty: x.difficulty, status: x.status, n: Number(x.n) }));
}

// ---------------------------------------------------------------------------
// Passages (section C reading guides)
// ---------------------------------------------------------------------------

export async function listPassages() {
  const r = await getPool().query(
    `SELECT p.*, (SELECT COUNT(*) FROM fellow_item i WHERE i.passage_id=p.passage_id AND i.status <> 'retired') AS items FROM fellow_passage p ORDER BY p.updated_at DESC`
  );
  return (r.rows || []).map((x: any) => ({ passage_id: x.passage_id, title: x.title, body: x.body, status: x.status, author_email: x.author_email, items: Number(x.items), updated_at: iso(x.updated_at) }));
}

export async function savePassage(actor: HqAuthority, id: string | null, title: string, body: string) {
  title = title.trim().slice(0, 200);
  body = body.trim().slice(0, 20_000);
  if (title.length < 5) throw new HqError(400, 'Give the passage a clear title.');
  if (body.length < 300) throw new HqError(400, 'A reading guide needs at least 300 characters; students read it for 10 minutes.');
  return tx(async (c) => {
    if (!id) {
      const ins = await c.query(`INSERT INTO fellow_passage (title, body, author_id, author_email) VALUES ($1,$2,$3,$4) RETURNING passage_id`, [title, body, actor.userId, actor.email]);
      await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'passage.create', object_type: 'passage', object_id: ins.rows[0].passage_id, after: { title } }, c);
      return { passage_id: ins.rows[0].passage_id };
    }
    const r = await c.query(`SELECT * FROM fellow_passage WHERE passage_id=$1 FOR UPDATE`, [id]);
    if (!r.rows?.length) throw new HqError(404, 'Passage not found');
    if (r.rows[0].author_id !== actor.userId && !canManage(actor)) throw new HqError(403, 'You can edit only your own passages.');
    if (r.rows[0].status !== 'draft') throw new HqError(409, 'An approved passage is locked; items depend on it. Retire it and write a new one.');
    await c.query(`UPDATE fellow_passage SET title=$2, body=$3, updated_at=NOW() WHERE passage_id=$1`, [id, title, body]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'passage.update', object_type: 'passage', object_id: id }, c);
    return { passage_id: id };
  });
}

export async function setPassageStatus(actor: HqAuthority, id: string, status: 'approved' | 'retired', reason: string) {
  if (!canManage(actor)) throw new HqError(403, 'Only the assessment lead approves or retires passages.');
  return tx(async (c) => {
    const r = await c.query(`SELECT * FROM fellow_passage WHERE passage_id=$1 FOR UPDATE`, [id]);
    if (!r.rows?.length) throw new HqError(404, 'Passage not found');
    if (status === 'approved' && r.rows[0].author_id === actor.userId) throw new HqError(403, 'A different person approves a passage.');
    if (status === 'retired' && !reason.trim()) throw new HqError(400, 'Say why the passage is retired.');
    await c.query(`UPDATE fellow_passage SET status=$2, approved_by=CASE WHEN $2='approved' THEN $3 ELSE approved_by END, updated_at=NOW() WHERE passage_id=$1`, [id, status, actor.userId]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: `passage.${status}`, object_type: 'passage', object_id: id, reason: reason || null }, c);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Blueprints
// ---------------------------------------------------------------------------

async function poolFor(c: Q, purpose: 'pilot' | 'live'): Promise<PoolItem[]> {
  const statuses = purpose === 'live' ? ['live'] : ['approved', 'live'];
  const r = await c.query(
    `SELECT i.item_id, i.section, i.domain, i.difficulty, i.passage_id, i.p_value
       FROM fellow_item i LEFT JOIN fellow_passage p ON p.passage_id = i.passage_id
      WHERE i.status = ANY($1::text[]) AND (i.passage_id IS NULL OR p.status = 'approved')`,
    [statuses]
  );
  return (r.rows || []).map((x: any) => ({
    item_id: x.item_id,
    section: x.section,
    domain: x.domain,
    difficulty: x.difficulty,
    passage_id: x.passage_id ?? null,
    p_value: x.p_value === null || x.p_value === undefined ? null : Number(x.p_value),
  }));
}

const toBlueprint = (x: any) => ({
  blueprint_id: x.blueprint_id,
  name: x.name,
  purpose: x.purpose as 'pilot' | 'live',
  spec: j<BlueprintSpec>(x.spec, DEFAULT_BLUEPRINT),
  status: x.status,
  approval_id: x.approval_id ?? null,
  published_at: iso(x.published_at),
  updated_at: iso(x.updated_at),
});

export async function listBlueprints() {
  const r = await getPool().query(`SELECT * FROM fellow_blueprint ORDER BY updated_at DESC`);
  return (r.rows || []).map(toBlueprint);
}

export async function saveBlueprint(actor: HqAuthority, id: string | null, input: { name: string; purpose: string; spec?: BlueprintSpec }) {
  if (!canManage(actor)) throw new HqError(403, 'Only the assessment lead edits blueprints.');
  const name = String(input.name || '').trim().slice(0, 120);
  if (name.length < 3) throw new HqError(400, 'Name the blueprint.');
  if (input.purpose !== 'pilot' && input.purpose !== 'live') throw new HqError(400, 'Purpose must be pilot or live.');
  const spec = input.spec || DEFAULT_BLUEPRINT;
  const errs = validateBlueprint(spec);
  if (errs.length) throw new HqError(422, errs.join(' '));
  return tx(async (c) => {
    if (!id) {
      const ins = await c.query(`INSERT INTO fellow_blueprint (name, purpose, spec, created_by) VALUES ($1,$2,$3,$4) RETURNING *`, [name, input.purpose, JSON.stringify(spec), actor.userId]);
      await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'blueprint.create', object_type: 'blueprint', object_id: ins.rows[0].blueprint_id, after: { name, purpose: input.purpose } }, c);
      return toBlueprint(ins.rows[0]);
    }
    const r = await c.query(`SELECT * FROM fellow_blueprint WHERE blueprint_id=$1 FOR UPDATE`, [id]);
    if (!r.rows?.length) throw new HqError(404, 'Blueprint not found');
    if (r.rows[0].status !== 'draft') throw new HqError(409, `A ${r.rows[0].status} blueprint is locked. Copy it to a new draft to change it.`);
    const upd = await c.query(`UPDATE fellow_blueprint SET name=$2, purpose=$3, spec=$4, updated_at=NOW() WHERE blueprint_id=$1 RETURNING *`, [id, name, input.purpose, JSON.stringify(spec)]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'blueprint.update', object_type: 'blueprint', object_id: id }, c);
    return toBlueprint(upd.rows[0]);
  });
}

async function readiness(c: Q, bp: ReturnType<typeof toBlueprint>) {
  const pool = await poolFor(c, bp.purpose);
  const cov = coverage(bp.spec, pool);
  const preview = previewDraws(bp.spec, pool, 20, 1);
  const shortages = [...new Set(preview.draws.flatMap((d) => d.shortages))];
  const problems = [
    ...cov.filter((r) => !r.ok).map((r) => `Section ${r.section} ${r.domain} ${r.difficulty}: ${r.eligible} of ${r.needed} items needed.`),
    ...shortages,
    ...(preview.within_3pct ? [] : [`Papers differ in difficulty by up to ${Math.round(preview.max_deviation * 100)}% (limit 3%).`]),
  ];
  return { coverage: cov, preview, ready: problems.length === 0, problems };
}

export async function blueprintReadiness(id: string) {
  const r = await getPool().query(`SELECT * FROM fellow_blueprint WHERE blueprint_id=$1`, [id]);
  if (!r.rows?.length) throw new HqError(404, 'Blueprint not found');
  const bp = toBlueprint(r.rows[0]);
  return { blueprint: bp, ...(await readiness(getPool(), bp)) };
}

export async function requestPublish(actor: HqAuthority, id: string, note: string) {
  if (!canManage(actor)) throw new HqError(403, 'Only the assessment lead requests publication.');
  return tx(async (c) => {
    const r = await c.query(`SELECT * FROM fellow_blueprint WHERE blueprint_id=$1 FOR UPDATE`, [id]);
    if (!r.rows?.length) throw new HqError(404, 'Blueprint not found');
    const bp = toBlueprint(r.rows[0]);
    if (bp.status !== 'draft') throw new HqError(409, `This blueprint is ${bp.status}.`);
    const ready = await readiness(c, bp);
    if (!ready.ready) throw new HqError(409, `Not ready to publish: ${ready.problems.slice(0, 6).join(' ')}${ready.problems.length > 6 ? ` (+${ready.problems.length - 6} more)` : ''}`);
    const approval = await createApproval(
      actor,
      {
        kind: 'blueprint_publish',
        object_type: 'blueprint',
        object_id: id,
        summary: `Publish ${bp.purpose} blueprint "${bp.name}"`,
        payload: { spec: bp.spec, average_hardness: ready.preview.average, max_deviation: ready.preview.max_deviation, overlap: ready.preview.overlap },
        note: note || null,
      },
      c
    );
    await c.query(`UPDATE fellow_blueprint SET status='pending', approval_id=$2, updated_at=NOW() WHERE blueprint_id=$1`, [id, approval.approval_id]);
    return { approval_id: approval.approval_id };
  });
}

// When the programme head approves: re-check readiness (the bank may have
// changed since the request), then publish and retire the previous one.
registerApprovalEffect('blueprint_publish', {
  approved: async (c, approval, actor) => {
    const r = await c.query(`SELECT * FROM fellow_blueprint WHERE blueprint_id=$1 FOR UPDATE`, [approval.object_id]);
    if (!r.rows?.length) throw new HqError(404, 'Blueprint not found');
    const bp = toBlueprint(r.rows[0]);
    if (bp.status !== 'pending' || bp.approval_id !== approval.approval_id) throw new HqError(409, 'This blueprint is no longer waiting for this approval.');
    if (JSON.stringify(bp.spec) !== JSON.stringify(approval.payload?.spec)) throw new HqError(409, 'The blueprint changed after the request. Ask for a new approval.');
    const ready = await readiness(c, bp);
    if (!ready.ready) throw new HqError(409, `The bank changed since the request and the blueprint is no longer ready: ${ready.problems.slice(0, 3).join(' ')}`);
    await c.query(`UPDATE fellow_blueprint SET status='retired', updated_at=NOW() WHERE purpose=$1 AND status='published'`, [bp.purpose]);
    await c.query(`UPDATE fellow_blueprint SET status='published', published_at=NOW(), updated_at=NOW() WHERE blueprint_id=$1`, [bp.blueprint_id]);
    await writeHqAudit({ actor_id: actor.userId, actor_email: actor.email, action: 'blueprint.publish', object_type: 'blueprint', object_id: bp.blueprint_id, after: { purpose: bp.purpose, approval_id: approval.approval_id } }, c);
  },
  closed: async (c, approval) => {
    await c.query(`UPDATE fellow_blueprint SET status='draft', approval_id=NULL, updated_at=NOW() WHERE blueprint_id=$1 AND approval_id=$2`, [approval.object_id, approval.approval_id]);
  },
});

import type { Db, Queryable } from '../db/db';
import { canonicalJson, decrypt, encrypt, newId, sha256 } from '../lib/crypto';
import {
  CODE_LANGS,
  DIFFICULTIES,
  ITEM_KINDS,
  OBJECTIVE_KINDS,
  MARKED_KINDS,
  FILE_TYPES,
  SOURCE_TYPES,
  blindSolveMatches,
  nearDuplicates,
  validateItem,
  type CodeLang,
  type Difficulty,
  type ItemContent,
  type ItemKind,
  type ItemMeta,
} from '../content/rules';
import { runSql } from '../content/sqlSandbox';
import { staffSeesOrg } from './access';
import { audit, bad, conflict, forbidden, notFound, requirePerm, str, type StaffCtx } from './context';

/**
 * Question banks, passages and questions (TIEEDU_EXAM_PORTAL_PLAN.md §4.4, §7.3).
 *
 * Confidentiality: question text, options, keys, tests and explanations are
 * encrypted at rest (AES-256-GCM, EXAM_DATA_KEY). Only the fields a blueprint
 * selects on (topic, difficulty, kind) are plain. TiEEdu's own banks are open
 * to the content team; any other organisation's bank needs an active
 * `question_bank` access grant, even for a super admin.
 *
 * Quality: every save keeps a version; a reviewer who did not write the
 * version solves it blind before approving; a wrong blind answer blocks
 * approval.
 */

export const TIEEDU_ORG = 'org-tieedu';

export interface Topic { key: string; label: string }
export interface BankRow {
  bank_id: string;
  org_id: string;
  name: string;
  description: string;
  code_prefix: string;
  next_seq: number;
  topics: Topic[] | string;
  is_library: boolean;
  status: 'active' | 'archived';
  created_at: Date;
  updated_at: Date;
}
export interface ItemRow {
  item_id: string;
  bank_id: string;
  code: string;
  topic: string;
  difficulty: Difficulty;
  kind: ItemKind;
  passage_id: string | null;
  status: 'draft' | 'in_review' | 'returned' | 'approved' | 'retired';
  current_version: number;
  approved_version: number | null;
  author_id: string | null;
  created_at: Date;
  updated_at: Date;
}
interface VersionRow {
  item_id: string;
  version: number;
  topic: string;
  difficulty: Difficulty;
  kind: ItemKind;
  passage_id: string | null;
  content_enc: string;
  content_hash: string;
  created_by: string | null;
  created_at: Date;
  submitted_at: Date | null;
}

export const parseTopics = (t: Topic[] | string): Topic[] => (typeof t === 'string' ? JSON.parse(t || '[]') : t || []);
const topicKeys = (b: BankRow) => parseTopics(b.topics).map((t) => t.key);

export const sealContent = (c: ItemContent, key: Buffer) => ({ enc: encrypt(JSON.stringify(c), key), hash: sha256(canonicalJson(c)) });
export const openContent = (enc: string, key: Buffer): ItemContent => JSON.parse(decrypt(enc, key));

// ---------------------------------------------------------------------------
// Access
// ---------------------------------------------------------------------------

/** Whether this staff member may see questions of an organisation. */
export async function canUseOrgContent(q: Queryable, ctx: StaffCtx, orgId: string): Promise<boolean> {
  // Organisation members: their own questions only (TiEEdu library questions are never shown to them raw, §7.3).
  return staffSeesOrg(q, ctx, orgId, 'question_bank');
}

async function requireOrgContent(q: Queryable, ctx: StaffCtx, orgId: string) {
  if (!(await canUseOrgContent(q, ctx, orgId))) {
    throw forbidden("This organisation's questions are confidential. Ask for question-bank access in the access register first.");
  }
}

export async function loadBank(q: Queryable, ctx: StaffCtx, bankId: string): Promise<BankRow> {
  const b = (await q.query<BankRow>('SELECT * FROM ex_bank WHERE bank_id = $1', [bankId])).rows[0];
  if (!b) throw notFound('Bank not found.');
  await requireOrgContent(q, ctx, b.org_id);
  return { ...b, topics: parseTopics(b.topics) };
}

// ---------------------------------------------------------------------------
// Banks
// ---------------------------------------------------------------------------

function cleanTopics(raw: unknown): Topic[] {
  if (!Array.isArray(raw)) return [];
  const out: Topic[] = [];
  for (const t of raw) {
    const label = str((t as Topic)?.label ?? t, 80);
    const key = str((t as Topic)?.key, 40) || label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
    if (!label || !/^[a-z0-9_]{1,40}$/.test(key) || out.some((o) => o.key === key)) continue;
    out.push({ key, label });
  }
  return out.slice(0, 100);
}

export async function listBanks(db: Db, ctx: StaffCtx) {
  requirePerm(ctx, 'ex.item.view');
  const rows = (
    await db.query<BankRow & { org_name: string; items: string; approved: string; in_review: string }>(
      `SELECT b.*, o.name AS org_name,
         (SELECT COUNT(*)::INT FROM ex_item i WHERE i.bank_id = b.bank_id AND i.status <> 'retired') AS items,
         (SELECT COUNT(*)::INT FROM ex_item i WHERE i.bank_id = b.bank_id AND i.approved_version IS NOT NULL AND i.status <> 'retired') AS approved,
         (SELECT COUNT(*)::INT FROM ex_item i WHERE i.bank_id = b.bank_id AND i.status = 'in_review') AS in_review
       FROM ex_bank b JOIN ex_org o ON o.org_id = b.org_id ORDER BY b.is_library DESC, o.name, b.name`
    )
  ).rows;
  const allowed = new Map<string, boolean>();
  const out = [];
  for (const b of rows) {
    if (!allowed.has(b.org_id)) allowed.set(b.org_id, await canUseOrgContent(db, ctx, b.org_id));
    if (allowed.get(b.org_id)) out.push({ ...b, topics: parseTopics(b.topics), items: Number(b.items), approved: Number(b.approved), in_review: Number(b.in_review) });
  }
  return out;
}

export async function createBank(db: Db, ctx: StaffCtx, input: { orgId?: unknown; name?: unknown; description?: unknown; codePrefix?: unknown; topics?: unknown; isLibrary?: unknown }) {
  requirePerm(ctx, 'ex.bank.manage');
  // An organisation's own people always work in their own organisation (E8a).
  const orgId = ctx.orgScope ?? (str(input.orgId) || TIEEDU_ORG);
  const name = str(input.name, 120);
  const prefix = str(input.codePrefix, 6).toUpperCase();
  const topics = cleanTopics(input.topics);
  const isLibrary = input.isLibrary === true;
  if (name.length < 3) throw bad('Name the bank (e.g. "Aptitude library").');
  if (!/^[A-Z]{2,6}$/.test(prefix)) throw bad('The code prefix must be 2 to 6 capital letters (question codes look like APT-0001).');
  if (!topics.length) throw bad('Add at least one topic.');
  if (isLibrary && orgId !== TIEEDU_ORG) throw bad('Only TiEEdu banks can be library banks.');
  return db.tx(async (q) => {
    const org = (await q.query<{ status: string }>('SELECT status FROM ex_org WHERE org_id = $1', [orgId])).rows[0];
    if (!org) throw notFound('Organisation not found.');
    if (org.status === 'suspended') throw bad('This organisation is suspended.');
    await requireOrgContent(q, ctx, orgId);
    if ((await q.query('SELECT 1 FROM ex_bank WHERE code_prefix = $1', [prefix])).rows.length) throw conflict(`The prefix ${prefix} is already used by another bank.`);
    const bankId = newId();
    await q.query(
      `INSERT INTO ex_bank (bank_id, org_id, name, description, code_prefix, topics, is_library, created_by, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)`,
      [bankId, orgId, name, str(input.description, 1000), prefix, JSON.stringify(topics), isLibrary, ctx.staffId, ctx.now]
    );
    await audit(q, ctx, { action: 'bank.created', target_type: 'bank', target_id: bankId, detail: { org_id: orgId, name, prefix, topics: topics.map((t) => t.key), is_library: isLibrary } });
    return { bankId };
  });
}

export async function updateBank(db: Db, ctx: StaffCtx, bankId: string, input: { name?: unknown; description?: unknown; topics?: unknown; status?: unknown }) {
  requirePerm(ctx, 'ex.bank.manage');
  return db.tx(async (q) => {
    const b = await loadBank(q, ctx, bankId);
    const name = input.name === undefined ? b.name : str(input.name, 120);
    if (name.length < 3) throw bad('Name the bank.');
    const topics = input.topics === undefined ? parseTopics(b.topics) : cleanTopics(input.topics);
    if (!topics.length) throw bad('A bank needs at least one topic.');
    const removed = topicKeys(b).filter((k) => !topics.some((t) => t.key === k));
    if (removed.length) {
      const used = (await q.query<{ topic: string }>(`SELECT DISTINCT topic FROM ex_item WHERE bank_id = $1 AND topic = ANY($2)`, [bankId, removed])).rows.map((r) => r.topic);
      if (used.length) throw conflict(`These topics still have questions: ${used.join(', ')}. Move or retire the questions first.`);
    }
    const status = input.status === 'archived' || input.status === 'active' ? input.status : b.status;
    await q.query('UPDATE ex_bank SET name = $1, description = $2, topics = $3, status = $4, updated_at = $5 WHERE bank_id = $6', [
      name, input.description === undefined ? b.description : str(input.description, 1000), JSON.stringify(topics), status, ctx.now, bankId,
    ]);
    await audit(q, ctx, { action: 'bank.updated', target_type: 'bank', target_id: bankId, detail: { name, topics: topics.map((t) => t.key), status } });
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Passages
// ---------------------------------------------------------------------------

export async function listPassages(db: Db, ctx: StaffCtx, bankId: string, key: Buffer) {
  requirePerm(ctx, 'ex.item.view');
  await loadBank(db, ctx, bankId);
  const rows = (await db.query<{ passage_id: string; title: string; body_enc: string; status: string; updated_at: Date }>(`SELECT * FROM ex_passage WHERE bank_id = $1 ORDER BY title`, [bankId])).rows;
  return rows.map((p) => ({ passage_id: p.passage_id, title: p.title, status: p.status, updated_at: p.updated_at, body: decrypt(p.body_enc, key) }));
}

export async function savePassage(db: Db, ctx: StaffCtx, bankId: string, passageId: string | null, input: { title?: unknown; body?: unknown }, key: Buffer) {
  requirePerm(ctx, 'ex.item.write');
  const title = str(input.title, 160);
  const body = typeof input.body === 'string' ? input.body.trim().slice(0, 20_000) : '';
  if (title.length < 3) throw bad('Give the passage a title.');
  if (body.length < 100) throw bad('A reading passage should be at least 100 characters.');
  return db.tx(async (q) => {
    await loadBank(q, ctx, bankId);
    if (passageId) {
      const p = (await q.query<{ bank_id: string }>('SELECT bank_id FROM ex_passage WHERE passage_id = $1', [passageId])).rows[0];
      if (!p || p.bank_id !== bankId) throw notFound('Passage not found.');
      await q.query('UPDATE ex_passage SET title = $1, body_enc = $2, updated_at = $3 WHERE passage_id = $4', [title, encrypt(body, key), ctx.now, passageId]);
      await audit(q, ctx, { action: 'passage.updated', target_type: 'passage', target_id: passageId, detail: { bank_id: bankId, title, body_hash: sha256(body) } });
      return { passageId };
    }
    const id = newId();
    await q.query('INSERT INTO ex_passage (passage_id, bank_id, title, body_enc, created_by, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$6)', [id, bankId, title, encrypt(body, key), ctx.staffId, ctx.now]);
    await audit(q, ctx, { action: 'passage.created', target_type: 'passage', target_id: id, detail: { bank_id: bankId, title, body_hash: sha256(body) } });
    return { passageId: id };
  });
}

// ---------------------------------------------------------------------------
// Turning client input into a clean item
// ---------------------------------------------------------------------------

const LETTERS = 'ABCDEF';

export function cleanContent(kind: ItemKind, raw: Record<string, any>): ItemContent {
  const options = Array.isArray(raw.options)
    ? raw.options.slice(0, 6).map((o: any, i: number) => ({ id: str(o?.id, 4) || LETTERS[i], text: typeof o === 'string' ? o.trim().slice(0, 2000) : str(o?.text, 2000) }))
    : [];
  let answer: ItemContent['answer'] = null;
  if (kind === 'mcq_single' || kind === 'mcq_multi') {
    const a = Array.isArray(raw.answer) ? raw.answer : typeof raw.answer === 'string' ? raw.answer.split(/[,\s]+/) : [];
    answer = [...new Set(a.map((x: unknown) => String(x).trim().toUpperCase()).filter(Boolean))] as string[];
  } else if (kind === 'numeric') {
    const v = raw.answer ?? {};
    answer = { value: Number(v.value), tolerance: v.tolerance === undefined || v.tolerance === '' ? 0 : Number(v.tolerance) };
  } else if (kind === 'fill') {
    const v = raw.answer ?? {};
    const acc = Array.isArray(v.accepted) ? v.accepted : typeof v.accepted === 'string' ? v.accepted.split('|') : [];
    answer = { accepted: acc.map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 20), case_sensitive: v.case_sensitive === true };
  }
  let coding: ItemContent['coding'] = null;
  if (kind === 'coding') {
    const c = raw.coding ?? {};
    const langs = (Array.isArray(c.languages) ? c.languages : []).filter((l: string) => (CODE_LANGS as readonly string[]).includes(l)) as CodeLang[];
    const starter: Partial<Record<CodeLang, string>> = {};
    for (const l of langs) if (typeof c.starter?.[l] === 'string') starter[l] = c.starter[l].slice(0, 20_000);
    coding = {
      languages: langs,
      starter,
      reference: { lang: (CODE_LANGS as readonly string[]).includes(c.reference?.lang) ? c.reference.lang : langs[0] || 'python', code: typeof c.reference?.code === 'string' ? c.reference.code.slice(0, 50_000) : '' },
      tests: (Array.isArray(c.tests) ? c.tests : []).slice(0, 50).map((t: any) => ({ input: String(t?.input ?? '').slice(0, 20_000), output: String(t?.output ?? '').slice(0, 20_000), sample: t?.sample === true })),
      time_limit_ms: Number.isInteger(c.time_limit_ms) ? c.time_limit_ms : 2000,
    };
  }
  let sql: ItemContent['sql'] = null;
  if (kind === 'sql') {
    const s = raw.sql ?? {};
    sql = { setup: String(s.setup ?? '').slice(0, 100_000), reference: String(s.reference ?? '').slice(0, 20_000), order_matters: s.order_matters === true, expected: null };
  }
  let marked: ItemContent['marked'] = null;
  if (MARKED_KINDS.includes(kind)) {
    const m = raw.marked ?? {};
    const int = (v: unknown) => (v === undefined || v === null || v === '' ? null : Math.round(Number(v)));
    marked = {
      rubric: typeof m.rubric === 'string' ? m.rubric.trim().slice(0, 8000) : '',
      word_limit: kind === 'subjective' ? int(m.word_limit) : null,
      file_types: kind === 'file' ? (Array.isArray(m.file_types) ? m.file_types : []).filter((t: string) => (FILE_TYPES as readonly string[]).includes(t)) : [],
      max_seconds: kind === 'audio' ? int(m.max_seconds) : null,
    };
  }
  let typing: ItemContent['typing'] = null;
  if (kind === 'typing') {
    const t = raw.typing ?? {};
    typing = { passage: typeof t.passage === 'string' ? t.passage.replace(/\r\n/g, '\n').trim().slice(0, 3200) : '', seconds: Math.round(Number(t.seconds)), target_wpm: Math.round(Number(t.target_wpm)) };
  }
  return {
    kind,
    marked,
    typing,
    stem: typeof raw.stem === 'string' ? raw.stem.trim().slice(0, 9000) : '',
    options: kind === 'mcq_single' || kind === 'mcq_multi' ? options : [],
    answer,
    coding,
    sql,
    explanation: typeof raw.explanation === 'string' ? raw.explanation.trim().slice(0, 8000) : '',
    source_type: (SOURCE_TYPES as readonly string[]).includes(raw.source_type) ? raw.source_type : 'original',
    source_note: str(raw.source_note, 500),
  };
}

/** For SQL items: run the reference in the sandbox and store its result as the key. */
async function computeSql(c: ItemContent): Promise<string | null> {
  if (c.kind !== 'sql' || !c.sql) return null;
  const r = await runSql(c.sql.setup, c.sql.reference);
  c.sql.expected = r.ok ? { columns: r.columns, rows: r.rows } : null;
  return r.ok ? null : r.error || 'The reference query failed.';
}

function cleanMeta(bank: BankRow, input: Record<string, any>): ItemMeta {
  const kind = (ITEM_KINDS as readonly string[]).includes(input.kind) ? (input.kind as ItemKind) : null;
  if (!kind) throw bad('Choose a question type.');
  return {
    kind,
    topic: str(input.topic, 40),
    difficulty: (DIFFICULTIES as readonly string[]).includes(input.difficulty) ? input.difficulty : 'medium',
    passage_id: str(input.passageId ?? input.passage_id) || null,
  };
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

async function loadItem(q: Queryable, ctx: StaffCtx, itemId: string, lock = false) {
  const it = (await q.query<ItemRow>(`SELECT * FROM ex_item WHERE item_id = $1${lock ? ' FOR UPDATE' : ''}`, [itemId])).rows[0];
  if (!it) throw notFound('Question not found.');
  const bank = await loadBank(q, ctx, it.bank_id);
  return { it, bank };
}

async function loadVersion(q: Queryable, itemId: string, version: number): Promise<VersionRow> {
  const v = (await q.query<VersionRow>('SELECT * FROM ex_item_version WHERE item_id = $1 AND version = $2', [itemId, version])).rows[0];
  if (!v) throw notFound('Version not found.');
  return v;
}

async function otherContents(q: Queryable, bankId: string, exceptItemId: string | null, key: Buffer) {
  const rows = (
    await q.query<{ item_id: string; code: string; content_enc: string }>(
      `SELECT i.item_id, i.code, v.content_enc FROM ex_item i JOIN ex_item_version v ON v.item_id = i.item_id AND v.version = i.current_version
       WHERE i.bank_id = $1 AND i.status <> 'retired' AND ($2::TEXT IS NULL OR i.item_id <> $2)`,
      [bankId, exceptItemId]
    )
  ).rows;
  return rows.map((r) => ({ item_id: r.item_id, code: r.code, content: openContent(r.content_enc, key) }));
}

async function checksFor(q: Queryable, bank: BankRow, itemId: string | null, meta: ItemMeta, c: ItemContent, key: Buffer) {
  const v = validateItem(meta, c, topicKeys(bank));
  if (meta.passage_id) {
    const p = (await q.query<{ bank_id: string; status: string }>('SELECT bank_id, status FROM ex_passage WHERE passage_id = $1', [meta.passage_id])).rows[0];
    if (!p || p.bank_id !== bank.bank_id) v.errors.push('The passage is not in this bank.');
    else if (p.status !== 'active') v.errors.push('That passage is retired.');
  }
  const duplicates = c.stem.length >= 15 ? nearDuplicates(c, await otherContents(q, bank.bank_id, itemId, key)) : [];
  return { ...v, duplicates };
}

export async function listItems(db: Db, ctx: StaffCtx, bankId: string, f: { status?: unknown; topic?: unknown; difficulty?: unknown; kind?: unknown; q?: unknown }, key: Buffer) {
  requirePerm(ctx, 'ex.item.view');
  await loadBank(db, ctx, bankId);
  const where = ['i.bank_id = $1'];
  const params: unknown[] = [bankId];
  for (const [col, v] of [['status', f.status], ['topic', f.topic], ['difficulty', f.difficulty], ['kind', f.kind]] as const) {
    if (typeof v === 'string' && v) {
      params.push(v);
      where.push(`i.${col} = $${params.length}`);
    }
  }
  const rows = (
    await db.query<ItemRow & { content_enc: string; author_name: string | null }>(
      `SELECT i.*, v.content_enc, s.name AS author_name FROM ex_item i
       JOIN ex_item_version v ON v.item_id = i.item_id AND v.version = i.current_version
       LEFT JOIN ex_person s ON s.person_id = i.author_id
       WHERE ${where.join(' AND ')} ORDER BY i.code`,
      params
    )
  ).rows;
  const needle = typeof f.q === 'string' ? f.q.trim().toLowerCase() : '';
  const out = [];
  for (const r of rows) {
    const c = openContent(r.content_enc, key);
    if (needle && !r.code.toLowerCase().includes(needle) && !c.stem.toLowerCase().includes(needle)) continue;
    const { content_enc: _drop, ...meta } = r;
    out.push({ ...meta, excerpt: c.stem.slice(0, 160) });
  }
  return out;
}

export async function getItem(db: Db, ctx: StaffCtx, itemId: string, key: Buffer) {
  requirePerm(ctx, 'ex.item.view');
  const { it, bank } = await loadItem(db, ctx, itemId);
  const v = await loadVersion(db, itemId, it.current_version);
  const content = openContent(v.content_enc, key);
  const versions = (
    await db.query(
      `SELECT v.version, v.content_hash, v.created_at, v.submitted_at, s.name AS created_by_name, v.created_by FROM ex_item_version v
       LEFT JOIN ex_person s ON s.person_id = v.created_by WHERE v.item_id = $1 ORDER BY v.version DESC`,
      [itemId]
    )
  ).rows;
  const reviews = (
    await db.query(
      `SELECT r.version, r.decision, r.comment, r.blind_match, r.created_at, s.name AS reviewer_name FROM ex_item_review r
       LEFT JOIN ex_person s ON s.person_id = r.reviewer_id WHERE r.item_id = $1 ORDER BY r.created_at DESC`,
      [itemId]
    )
  ).rows;
  const stats = (await db.query(`SELECT * FROM ex_item_stat WHERE item_id = $1 ORDER BY version DESC`, [itemId])).rows;
  const checks = await checksFor(db, bank, itemId, { topic: it.topic, difficulty: it.difficulty, kind: it.kind, passage_id: it.passage_id }, content, key);
  return {
    item: it,
    bank: { bank_id: bank.bank_id, name: bank.name, org_id: bank.org_id, topics: bank.topics },
    content,
    versions,
    reviews,
    stats,
    checks,
    versionAuthor: v.created_by,
  };
}

export async function createItem(db: Db, ctx: StaffCtx, bankId: string, input: Record<string, any>, key: Buffer) {
  requirePerm(ctx, 'ex.item.write');
  const pre = await loadBank(db, ctx, bankId);
  if (pre.status !== 'active') throw bad('This bank is archived.');
  const meta = cleanMeta(pre, input);
  const content = cleanContent(meta.kind, input.content ?? {});
  const sqlError = await computeSql(content);
  const sealed = sealContent(content, key);
  return db.tx(async (q) => {
    const bank = (await q.query<BankRow>('SELECT * FROM ex_bank WHERE bank_id = $1 FOR UPDATE', [bankId])).rows[0];
    const code = `${bank.code_prefix}-${String(bank.next_seq).padStart(4, '0')}`;
    await q.query('UPDATE ex_bank SET next_seq = next_seq + 1 WHERE bank_id = $1', [bankId]);
    const itemId = newId();
    await q.query(
      `INSERT INTO ex_item (item_id, bank_id, code, topic, difficulty, kind, passage_id, author_id, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)`,
      [itemId, bankId, code, meta.topic, meta.difficulty, meta.kind, meta.passage_id, ctx.staffId, ctx.now]
    );
    await q.query(
      `INSERT INTO ex_item_version (item_id, version, topic, difficulty, kind, passage_id, content_enc, content_hash, created_by, created_at) VALUES ($1,1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [itemId, meta.topic, meta.difficulty, meta.kind, meta.passage_id, sealed.enc, sealed.hash, ctx.staffId, ctx.now]
    );
    await audit(q, ctx, { action: 'item.created', target_type: 'item', target_id: itemId, detail: { bank_id: bankId, code, version: 1, content_hash: sealed.hash } });
    return { itemId, code, sqlError, checks: await checksFor(q, { ...bank, topics: parseTopics(bank.topics) }, itemId, meta, content, key) };
  });
}

/**
 * Saves the working copy. While the latest version has not been submitted
 * and was written by the same person, it is overwritten; otherwise a new
 * version starts. Editing an approved question keeps the approved version
 * usable until the new one is approved.
 */
export async function updateItem(db: Db, ctx: StaffCtx, itemId: string, input: Record<string, any>, key: Buffer) {
  requirePerm(ctx, 'ex.item.write');
  const { bank: pre } = await loadItem(db, ctx, itemId);
  const meta = cleanMeta(pre, input);
  const content = cleanContent(meta.kind, input.content ?? {});
  const sqlError = await computeSql(content);
  const sealed = sealContent(content, key);
  return db.tx(async (q) => {
    const { it, bank } = await loadItem(q, ctx, itemId, true);
    if (it.status === 'in_review') throw conflict('This question is being reviewed. Wait for the decision before editing.');
    if (it.status === 'retired') throw conflict('This question is retired.');
    const cur = await loadVersion(q, itemId, it.current_version);
    let version = it.current_version;
    if (cur.content_hash === sealed.hash && cur.topic === meta.topic && cur.difficulty === meta.difficulty && cur.passage_id === meta.passage_id && cur.kind === meta.kind) {
      return { itemId, version, unchanged: true, sqlError, checks: await checksFor(q, bank, itemId, meta, content, key) };
    }
    if (!cur.submitted_at && cur.created_by === ctx.staffId) {
      await q.query(
        `UPDATE ex_item_version SET topic = $1, difficulty = $2, kind = $3, passage_id = $4, content_enc = $5, content_hash = $6, created_at = $7 WHERE item_id = $8 AND version = $9`,
        [meta.topic, meta.difficulty, meta.kind, meta.passage_id, sealed.enc, sealed.hash, ctx.now, itemId, version]
      );
    } else {
      version = it.current_version + 1;
      await q.query(
        `INSERT INTO ex_item_version (item_id, version, topic, difficulty, kind, passage_id, content_enc, content_hash, created_by, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [itemId, version, meta.topic, meta.difficulty, meta.kind, meta.passage_id, sealed.enc, sealed.hash, ctx.staffId, ctx.now]
      );
    }
    await q.query(`UPDATE ex_item SET topic = $1, difficulty = $2, kind = $3, passage_id = $4, current_version = $5, status = 'draft', updated_at = $6 WHERE item_id = $7`, [
      meta.topic, meta.difficulty, meta.kind, meta.passage_id, version, ctx.now, itemId,
    ]);
    await audit(q, ctx, { action: 'item.saved', target_type: 'item', target_id: itemId, detail: { code: it.code, version, content_hash: sealed.hash } });
    return { itemId, version, sqlError, checks: await checksFor(q, bank, itemId, meta, content, key) };
  });
}

export async function submitItem(db: Db, ctx: StaffCtx, itemId: string, input: { confirmNotDuplicate?: unknown }, key: Buffer) {
  requirePerm(ctx, 'ex.item.write');
  return db.tx(async (q) => {
    const { it, bank } = await loadItem(q, ctx, itemId, true);
    if (it.status !== 'draft' && it.status !== 'returned') throw conflict(`A question that is ${it.status.replace('_', ' ')} cannot be sent for review.`);
    const v = await loadVersion(q, itemId, it.current_version);
    const content = openContent(v.content_enc, key);
    const checks = await checksFor(q, bank, itemId, { topic: v.topic, difficulty: v.difficulty, kind: v.kind, passage_id: v.passage_id }, content, key);
    if (checks.errors.length) throw bad(`Fix these first: ${checks.errors.join(' ')}`);
    if (checks.duplicates.length && input.confirmNotDuplicate !== true) {
      throw conflict(`This looks like ${checks.duplicates.map((d) => `${d.code} (${Math.round(d.score * 100)}% similar)`).join(', ')}. Change it, or confirm it is not a duplicate.`);
    }
    await q.query('UPDATE ex_item_version SET submitted_at = $1 WHERE item_id = $2 AND version = $3', [ctx.now, itemId, it.current_version]);
    await q.query(`UPDATE ex_item SET status = 'in_review', updated_at = $1 WHERE item_id = $2`, [ctx.now, itemId]);
    await audit(q, ctx, { action: 'item.submitted', target_type: 'item', target_id: itemId, detail: { code: it.code, version: it.current_version, duplicates_confirmed: checks.duplicates.map((d) => d.code) } });
    return { status: 'in_review' };
  });
}

/** Items waiting for review that this person did not write. */
export async function reviewQueue(db: Db, ctx: StaffCtx) {
  requirePerm(ctx, 'ex.item.review');
  const rows = (
    await db.query<ItemRow & { bank_name: string; org_id: string; version_author: string | null; author_name: string | null }>(
      `SELECT i.*, b.name AS bank_name, b.org_id, v.created_by AS version_author, s.name AS author_name FROM ex_item i
       JOIN ex_bank b ON b.bank_id = i.bank_id
       JOIN ex_item_version v ON v.item_id = i.item_id AND v.version = i.current_version
       LEFT JOIN ex_person s ON s.person_id = v.created_by
       WHERE i.status = 'in_review' ORDER BY i.updated_at`
    )
  ).rows;
  const out = [];
  const allowed = new Map<string, boolean>();
  for (const r of rows) {
    if (r.version_author === ctx.staffId) continue;
    if (!allowed.has(r.org_id)) allowed.set(r.org_id, await canUseOrgContent(db, ctx, r.org_id));
    if (allowed.get(r.org_id)) out.push(r);
  }
  return out;
}

/** The reviewer's first view: everything except the key and explanation for objective questions. */
export async function reviewView(db: Db, ctx: StaffCtx, itemId: string, key: Buffer) {
  requirePerm(ctx, 'ex.item.review');
  const { it, bank } = await loadItem(db, ctx, itemId);
  if (it.status !== 'in_review') throw conflict('This question is not waiting for review.');
  const v = await loadVersion(db, itemId, it.current_version);
  if (v.created_by === ctx.staffId) throw forbidden('You wrote this version, so someone else must review it.');
  const c = openContent(v.content_enc, key);
  const blind = OBJECTIVE_KINDS.includes(c.kind);
  let passage: { title: string; body: string } | null = null;
  if (v.passage_id) {
    const p = (await db.query<{ title: string; body_enc: string }>('SELECT title, body_enc FROM ex_passage WHERE passage_id = $1', [v.passage_id])).rows[0];
    if (p) passage = { title: p.title, body: decrypt(p.body_enc, key) };
  }
  return {
    item: { item_id: it.item_id, code: it.code, version: v.version, topic: v.topic, difficulty: v.difficulty, kind: v.kind, bank_name: bank.name },
    blind,
    passage,
    content: blind ? { ...c, answer: null, explanation: '' } : c,
  };
}

export async function reviewItem(db: Db, ctx: StaffCtx, itemId: string, input: { decision?: unknown; blindAnswer?: unknown; comment?: unknown }, key: Buffer) {
  requirePerm(ctx, 'ex.item.review');
  const decision = input.decision === 'approve' ? 'approve' : input.decision === 'return' ? 'return' : null;
  if (!decision) throw bad('Choose approve or return.');
  const comment = typeof input.comment === 'string' ? input.comment.trim().slice(0, 2000) : '';
  return db.tx(async (q) => {
    const { it, bank } = await loadItem(q, ctx, itemId, true);
    if (it.status !== 'in_review') throw conflict('This question is not waiting for review.');
    const v = await loadVersion(q, itemId, it.current_version);
    if (v.created_by === ctx.staffId) throw forbidden('You wrote this version, so someone else must review it.');
    const c = openContent(v.content_enc, key);
    const objective = OBJECTIVE_KINDS.includes(c.kind);
    const hasBlind = input.blindAnswer !== undefined && input.blindAnswer !== null && !(Array.isArray(input.blindAnswer) && !input.blindAnswer.length) && input.blindAnswer !== '';
    const blindMatch = objective && hasBlind ? blindSolveMatches(c, input.blindAnswer) : null;
    if (decision === 'approve') {
      if (objective && !hasBlind) throw bad('Answer the question yourself first (blind solve), then approve.');
      if (objective && !blindMatch) throw bad('Your answer does not match the key. Return the question with a comment so the author can check the key or the wording.');
      const checks = validateItem({ topic: v.topic, difficulty: v.difficulty, kind: v.kind, passage_id: v.passage_id }, c, topicKeys(bank));
      if (checks.errors.length) throw bad(`It cannot be approved: ${checks.errors.join(' ')}`);
      if (!objective && comment.length < 10) throw bad('Say what you checked (tests, edge cases, reference result) in the comment.');
    } else if (comment.length < 10) {
      throw bad('Tell the author what to fix (at least 10 characters).');
    }
    await q.query(
      `INSERT INTO ex_item_review (review_id, item_id, version, reviewer_id, blind_answer, blind_match, decision, comment, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [newId(), itemId, v.version, ctx.staffId, hasBlind ? JSON.stringify(input.blindAnswer) : null, blindMatch, decision, comment, ctx.now]
    );
    if (decision === 'approve') {
      await q.query(`UPDATE ex_item SET status = 'approved', approved_version = $1, updated_at = $2 WHERE item_id = $3`, [v.version, ctx.now, itemId]);
    } else {
      await q.query(`UPDATE ex_item SET status = 'returned', updated_at = $1 WHERE item_id = $2`, [ctx.now, itemId]);
    }
    await audit(q, ctx, { action: decision === 'approve' ? 'item.approved' : 'item.returned', target_type: 'item', target_id: itemId, detail: { code: it.code, version: v.version, blind_match: blindMatch, author: v.created_by } });
    // After deciding, the reviewer sees the key, so a mismatch can be discussed.
    return { status: decision === 'approve' ? 'approved' : 'returned', blindMatch, answer: c.answer, explanation: c.explanation };
  });
}

export async function retireItem(db: Db, ctx: StaffCtx, itemId: string, input: { reason?: unknown }) {
  requirePerm(ctx, 'ex.bank.manage');
  const reason = str(input.reason, 500);
  if (reason.length < 5) throw bad('Say why the question is retired (e.g. leaked, outdated, wrong key).');
  return db.tx(async (q) => {
    const { it } = await loadItem(q, ctx, itemId, true);
    if (it.status === 'retired') throw conflict('Already retired.');
    await q.query(`UPDATE ex_item SET status = 'retired', updated_at = $1 WHERE item_id = $2`, [ctx.now, itemId]);
    await audit(q, ctx, { action: 'item.retired', target_type: 'item', target_id: itemId, detail: { code: it.code, reason } });
    return { status: 'retired' };
  });
}

// ---------------------------------------------------------------------------
// Bulk import (drafts)
// ---------------------------------------------------------------------------

export const IMPORT_MAX = 500;

/**
 * Imports questions as DRAFTS (each still goes through review). Accepts the
 * simple shape a spreadsheet export gives: options as plain strings and the
 * answer as letters ("B" or "A,C").
 */
export async function importItems(db: Db, ctx: StaffCtx, bankId: string, rows: unknown, key: Buffer) {
  requirePerm(ctx, 'ex.item.write');
  if (!Array.isArray(rows) || !rows.length) throw bad('Upload a list of questions.');
  if (rows.length > IMPORT_MAX) throw bad(`Import at most ${IMPORT_MAX} questions at a time.`);
  const bank = await loadBank(db, ctx, bankId);
  if (bank.status !== 'active') throw bad('This bank is archived.');
  const prepared: Array<{ row: number; meta: ItemMeta; content: ItemContent }> = [];
  const problems: Array<{ row: number; error: string }> = [];
  for (const [i, raw] of rows.entries()) {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
    try {
      const meta = cleanMeta(bank, r);
      if (!topicKeys(bank).includes(meta.topic)) throw bad(`Unknown topic "${meta.topic}".`);
      const content = cleanContent(meta.kind, r.content ?? r);
      if (content.stem.length < 15) throw bad('The question text is missing or too short.');
      const err = await computeSql(content);
      if (err) problems.push({ row: i + 1, error: `Imported, but ${err}` });
      prepared.push({ row: i + 1, meta, content });
    } catch (e) {
      problems.push({ row: i + 1, error: e instanceof Error ? e.message : 'Unreadable row.' });
    }
  }
  const created = await db.tx(async (q) => {
    const b = (await q.query<BankRow>('SELECT * FROM ex_bank WHERE bank_id = $1 FOR UPDATE', [bankId])).rows[0];
    let seq = Number(b.next_seq);
    const codes: string[] = [];
    for (const p of prepared) {
      const code = `${b.code_prefix}-${String(seq++).padStart(4, '0')}`;
      const itemId = newId();
      const sealed = sealContent(p.content, key);
      await q.query(
        `INSERT INTO ex_item (item_id, bank_id, code, topic, difficulty, kind, passage_id, author_id, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)`,
        [itemId, bankId, code, p.meta.topic, p.meta.difficulty, p.meta.kind, null, ctx.staffId, ctx.now]
      );
      await q.query(
        `INSERT INTO ex_item_version (item_id, version, topic, difficulty, kind, passage_id, content_enc, content_hash, created_by, created_at) VALUES ($1,1,$2,$3,$4,NULL,$5,$6,$7,$8)`,
        [itemId, p.meta.topic, p.meta.difficulty, p.meta.kind, sealed.enc, sealed.hash, ctx.staffId, ctx.now]
      );
      codes.push(code);
    }
    await q.query('UPDATE ex_bank SET next_seq = $1 WHERE bank_id = $2', [seq, bankId]);
    await audit(q, ctx, { action: 'item.imported', target_type: 'bank', target_id: bankId, detail: { created: codes.length, first: codes[0], last: codes[codes.length - 1], skipped: rows.length - codes.length } });
    return codes;
  });
  return { created: created.length, codes: created, problems };
}

/**
 * TiEEdu Exam E1: content rules (TIEEDU_EXAM_PORTAL_PLAN.md §4.4).
 *
 * Generalised from Fellowship HQ's entry-test engine
 * (backend/src/fellowship/assessment.ts): there the sections were fixed;
 * here every organisation has its own banks and topics, and a blueprint
 * draws from any of them. Pure: no I/O, no clock.
 */

// ---------------------------------------------------------------------------
// Kinds and item content
// ---------------------------------------------------------------------------

export const ITEM_KINDS = ['mcq_single', 'mcq_multi', 'numeric', 'fill', 'coding', 'sql', 'subjective', 'file', 'audio', 'typing'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
export const OBJECTIVE_KINDS: ItemKind[] = ['mcq_single', 'mcq_multi', 'numeric', 'fill'];
/** E6a: answers people mark (two markers, a third if they differ). */
export const MARKED_KINDS: ItemKind[] = ['subjective', 'file', 'audio'];
export const FILE_TYPES = ['pdf', 'image'] as const;
export type FileType = (typeof FILE_TYPES)[number];
export const KIND_LABELS: Record<ItemKind, string> = {
  mcq_single: 'Single choice',
  mcq_multi: 'Multiple choice (several correct)',
  numeric: 'Numeric answer',
  fill: 'Fill in the blank',
  coding: 'Coding',
  sql: 'SQL query',
  subjective: 'Written answer (marked by people)',
  file: 'File upload: PDF or picture (marked by people)',
  audio: 'Spoken answer: audio (marked by people)',
  typing: 'Typing test (speed and accuracy)',
};

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const DIFFICULTY_SCORE: Record<Difficulty, number> = { easy: 1, medium: 2, hard: 3 };

export const CODE_LANGS = ['c', 'cpp', 'java', 'python', 'javascript'] as const;
export type CodeLang = (typeof CODE_LANGS)[number];

export const SOURCE_TYPES = ['original', 'faculty', 'adapted', 'industry'] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const ITEM_STATUSES = ['draft', 'in_review', 'returned', 'approved', 'retired'] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export interface ItemOption { id: string; text: string }
export interface CodingSpec {
  languages: CodeLang[];
  starter: Partial<Record<CodeLang, string>>;
  reference: { lang: CodeLang; code: string };
  tests: Array<{ input: string; output: string; sample: boolean }>;
  time_limit_ms: number;
}
export interface SqlSpec {
  /** CREATE + INSERT statements every candidate's query runs against. */
  setup: string;
  reference: string;
  order_matters: boolean;
  /** Filled by running the reference in the sandbox on save. */
  expected: { columns: string[]; rows: unknown[][] } | null;
}
/** For answers people mark. The rubric is for markers only; the limits are shown to candidates. */
export interface MarkedSpec {
  rubric: string;
  word_limit: number | null;
  file_types: FileType[];
  max_seconds: number | null;
}
/** E6b typing test: type the passage; full marks at the target net speed. */
export interface TypingSpec { passage: string; seconds: number; target_wpm: number }
export type NumericAnswer = { value: number; tolerance: number };
export type FillAnswer = { accepted: string[]; case_sensitive: boolean };

/** The secret part of an item: stored encrypted, one row per version. */
export interface ItemContent {
  kind: ItemKind;
  stem: string;
  options: ItemOption[];
  answer: string[] | NumericAnswer | FillAnswer | null;
  coding: CodingSpec | null;
  sql: SqlSpec | null;
  /** E6a: set for subjective, file and audio items (older items do not have it). */
  marked?: MarkedSpec | null;
  /** E6b: set for typing tests. */
  typing?: TypingSpec | null;
  explanation: string;
  source_type: SourceType;
  source_note: string;
}

/** The searchable part (plain columns): what a blueprint selects on. */
export interface ItemMeta {
  topic: string;
  difficulty: Difficulty;
  kind: ItemKind;
  passage_id: string | null;
}

export const MIN_HIDDEN_TESTS = 5;

const norm = (s: unknown) => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

export function validateItem(meta: ItemMeta, it: ItemContent, topics: string[]): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!ITEM_KINDS.includes(it.kind) || it.kind !== meta.kind) errors.push('Choose a question type.');
  if (!topics.includes(meta.topic)) errors.push('Choose a topic from this bank.');
  if (!DIFFICULTIES.includes(meta.difficulty)) errors.push('Choose a difficulty.');
  if (!SOURCE_TYPES.includes(it.source_type)) errors.push('Choose where the question comes from.');
  if (it.source_type !== 'original' && String(it.source_note || '').trim().length < 5) errors.push('Say where an adapted, faculty or industry question came from (source note).');
  const stem = String(it.stem || '').trim();
  if (stem.length < 15) errors.push('The question is too short to be clear.');
  if (stem.length > 8000) errors.push('The question is longer than 8,000 characters.');
  if (String(it.explanation || '').trim().length < 20) errors.push('Write an explanation: why the right answer is right (and why the others are wrong).');
  if (/\bnot\b[^.?]{0,40}\bnot\b/i.test(stem)) warnings.push('The question may contain a double negative.');

  if (it.kind === 'mcq_single' || it.kind === 'mcq_multi') {
    const opts = it.options || [];
    if (opts.length < 2 || opts.length > 6) errors.push('Give 2 to 6 options.');
    else if (opts.length !== 4) warnings.push('Most tests use four options; check this is intended.');
    if (opts.some((o) => !String(o.text || '').trim())) errors.push('Every option needs text.');
    const texts = opts.map((o) => norm(o.text));
    if (new Set(texts).size !== texts.length) errors.push('Two options are the same.');
    const ids = opts.map((o) => o.id);
    if (new Set(ids).size !== ids.length) errors.push('Two options share an id.');
    const ans = Array.isArray(it.answer) ? it.answer : [];
    if (!ans.length) errors.push('Mark the correct answer.');
    if (ans.some((a) => !ids.includes(a))) errors.push('The answer refers to an option that does not exist.');
    if (it.kind === 'mcq_single' && ans.length > 1) errors.push('A single-choice question has exactly one correct option.');
    if (it.kind === 'mcq_multi' && ans.length < 2) errors.push('A multiple-choice question needs at least two correct options; otherwise make it single choice.');
    if (it.kind === 'mcq_multi' && ans.length === opts.length && opts.length > 0) errors.push('If every option is correct, the question tests nothing.');
    if (/\b(all|none) of the above\b/i.test(opts.map((o) => o.text).join(' '))) warnings.push('"All/None of the above" weakens a question, and options are shuffled; avoid it.');
  } else if (it.options?.length) {
    errors.push('Only choice questions have options.');
  }

  if (it.kind === 'numeric') {
    const a = it.answer as NumericAnswer | null;
    if (!a || typeof a !== 'object' || Array.isArray(a) || !Number.isFinite(a.value)) errors.push('Give the numeric answer.');
    else if (!Number.isFinite(a.tolerance) || a.tolerance < 0) errors.push('Set the tolerance (0 for an exact answer).');
    if (!/\b(answer|give|enter|round|nearest|decimal|integer|whole number|%|percent|units?|km|kg|m\/s|seconds|minutes|hours|days|rupees|rs)\b|₹/i.test(stem)) {
      warnings.push('Say the unit or rounding expected (for example "to two decimal places").');
    }
  }

  if (it.kind === 'fill') {
    const a = it.answer as FillAnswer | null;
    const acc = a && Array.isArray(a.accepted) ? a.accepted.map((x) => String(x).trim()).filter(Boolean) : [];
    if (!acc.length) errors.push('Give at least one accepted answer.');
    if (acc.some((x) => x.length > 200)) errors.push('Accepted answers must be short (200 characters at most).');
    if (!/_{3,}|\[blank\]/i.test(stem)) warnings.push('Show the blank in the question as ___ so candidates know where it goes.');
  }

  if (it.kind === 'coding') {
    const c = it.coding;
    if (!c) errors.push('Add the coding set-up: languages, reference solution and tests.');
    else {
      if (!c.languages?.length || c.languages.some((l) => !CODE_LANGS.includes(l))) errors.push(`Languages must be from: ${CODE_LANGS.join(', ')}.`);
      if (!c.reference?.code?.trim()) errors.push('Add a reference solution.');
      if (c.reference && !c.languages?.includes(c.reference.lang)) errors.push('The reference solution must be in one of the allowed languages.');
      const hidden = (c.tests || []).filter((t) => !t.sample);
      const samples = (c.tests || []).filter((t) => t.sample);
      if (hidden.length < MIN_HIDDEN_TESTS) errors.push(`Add at least ${MIN_HIDDEN_TESTS} hidden tests (now ${hidden.length}).`);
      if (!samples.length) errors.push('Add at least one sample test candidates can see.');
      if ((c.tests || []).some((t) => String(t.output ?? '').trim() === '')) errors.push('Every test needs an expected output.');
      const ins = (c.tests || []).map((t) => norm(t.input));
      if (new Set(ins).size !== ins.length) warnings.push('Two tests have the same input.');
      if (!Number.isInteger(c.time_limit_ms) || c.time_limit_ms < 500 || c.time_limit_ms > 10_000) errors.push('Time limit must be 500 to 10,000 ms.');
    }
    if (it.answer !== null && it.answer !== undefined) errors.push('Coding questions are scored by tests, not an answer key.');
  }

  if (it.kind === 'sql') {
    const s = it.sql;
    if (!s) errors.push('Add the SQL set-up: tables, data and a reference query.');
    else {
      if (!/\bcreate\s+table\b/i.test(s.setup || '')) errors.push('The set-up must create at least one table.');
      if (!/^\s*(select|with)\b/i.test(s.reference || '')) errors.push('The reference must be a single SELECT (or WITH … SELECT) query.');
      if (!s.expected) errors.push('The reference query has not run successfully yet. Save again after fixing the set-up or query.');
      else if (s.expected.rows.length === 0) warnings.push('The reference query returns no rows; an empty answer is easy to guess.');
      if (s.order_matters && !/\border\s+by\b/i.test(s.reference || '')) warnings.push('Row order is checked but the reference has no ORDER BY.');
    }
    if (it.answer !== null && it.answer !== undefined) errors.push('SQL questions are scored by comparing results, not an answer key.');
  }

  if (MARKED_KINDS.includes(it.kind)) {
    const m = it.marked;
    if (!m) errors.push('Add the marking guide (rubric) for markers.');
    else {
      if (String(m.rubric || '').trim().length < 30) errors.push('Write a marking guide (rubric): what earns full marks, part marks and none. At least 30 characters.');
      if (it.kind === 'subjective' && (!Number.isInteger(m.word_limit) || (m.word_limit as number) < 20 || (m.word_limit as number) > 3000)) errors.push('Set a word limit of 20 to 3,000 words.');
      if (it.kind === 'file' && (!m.file_types?.length || m.file_types.some((t) => !FILE_TYPES.includes(t)))) errors.push('Choose the file types allowed: PDF and/or a picture.');
      if (it.kind === 'audio' && (!Number.isInteger(m.max_seconds) || (m.max_seconds as number) < 15 || (m.max_seconds as number) > 600)) errors.push('Set the longest recording: 15 to 600 seconds.');
    }
    if (it.answer !== null && it.answer !== undefined) errors.push('These answers are marked by people using the rubric, not an answer key.');
  }

  if (it.kind === 'typing') {
    const t = it.typing;
    if (!t) errors.push('Add the passage to type.');
    else {
      const len = String(t.passage || '').length;
      if (len < 100 || len > 3000) errors.push('The passage must be 100 to 3,000 characters.');
      if (!Number.isInteger(t.seconds) || t.seconds < 30 || t.seconds > 600) errors.push('Typing time: 30 to 600 seconds.');
      if (!Number.isInteger(t.target_wpm) || t.target_wpm < 15 || t.target_wpm > 120) errors.push('Target speed for full marks: 15 to 120 words per minute.');
      if (len && Number.isInteger(t.seconds) && Number.isInteger(t.target_wpm) && (t.target_wpm * 5 * t.seconds) / 60 > len) warnings.push('At the target speed a candidate would finish the passage early; make it longer.');
    }
    if (it.answer !== null && it.answer !== undefined) errors.push('Typing tests are scored on speed and accuracy, not an answer key.');
  }
  return { errors, warnings };
}

// ---------------------------------------------------------------------------
// Near-duplicates (word 3-shingles, Jaccard): as in Fellowship
// ---------------------------------------------------------------------------

export const DUPLICATE_AT = 0.85;

function shingles(text: string): Set<string> {
  const words = norm(text).replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(Boolean);
  const out = new Set<string>();
  if (words.length < 3) {
    if (words.length) out.add(words.join(' '));
    return out;
  }
  for (let i = 0; i + 3 <= words.length; i++) out.add(words.slice(i, i + 3).join(' '));
  return out;
}

export function similarity(a: string, b: string): number {
  const A = shingles(a);
  const B = shingles(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

export const itemText = (it: Pick<ItemContent, 'stem' | 'options'>) => `${it.stem} ${(it.options || []).map((o) => o.text).join(' ')}`;

export function nearDuplicates(it: Pick<ItemContent, 'stem' | 'options'>, others: Array<{ item_id: string; code: string; content: Pick<ItemContent, 'stem' | 'options'> }>) {
  const t = itemText(it);
  return others
    .map((o) => ({ item_id: o.item_id, code: o.code, score: Math.round(similarity(t, itemText(o.content)) * 100) / 100 }))
    .filter((x) => x.score >= DUPLICATE_AT)
    .sort((x, y) => y.score - x.score);
}

// ---------------------------------------------------------------------------
// Scoring objective answers (also the reviewer's blind solve)
// ---------------------------------------------------------------------------

const normFill = (s: unknown, caseSensitive: boolean) => {
  const t = String(s ?? '').trim().replace(/\s+/g, ' ');
  return caseSensitive ? t : t.toLowerCase();
};

/**
 * Score of one answer as a fraction 0..1, or null for kinds scored elsewhere
 * (coding and SQL are run). `partialMulti` gives part marks on multiple
 * choice: (right picked − wrong picked) / right, never below 0.
 */
export function scoreObjective(it: Pick<ItemContent, 'kind' | 'answer' | 'options'> & { typing?: TypingSpec | null }, response: unknown, opts: { partialMulti?: boolean } = {}): number | null {
  if (it.kind === 'mcq_single' || it.kind === 'mcq_multi') {
    const key = new Set((it.answer as string[]) || []);
    const given = Array.isArray(response) ? [...new Set(response.map(String))] : typeof response === 'string' ? [response] : [];
    if (!given.length) return 0;
    if (it.kind === 'mcq_single') return given.length === 1 && key.has(given[0]) ? 1 : 0;
    const right = given.filter((g) => key.has(g)).length;
    const wrong = given.length - right;
    if (!opts.partialMulti) return right === key.size && wrong === 0 ? 1 : 0;
    return Math.max(0, (right - wrong) / key.size);
  }
  if (it.kind === 'numeric') {
    const a = it.answer as NumericAnswer;
    if (response === null || response === undefined || String(response).trim() === '') return 0;
    const n = Number(String(response).replace(/,/g, '').trim());
    return Number.isFinite(n) && Math.abs(n - a.value) <= a.tolerance + 1e-9 ? 1 : 0;
  }
  if (it.kind === 'fill') {
    const a = it.answer as FillAnswer;
    const g = normFill(response, a.case_sensitive);
    return g && a.accepted.some((x) => normFill(x, a.case_sensitive) === g) ? 1 : 0;
  }
  if (it.kind === 'typing' && it.typing) return typingScore(it.typing, response).fraction;
  return null;
}

export const blindSolveMatches = (it: Pick<ItemContent, 'kind' | 'answer' | 'options'>, given: unknown) => scoreObjective(it, given) === 1;

/** SQL results equal? Cell values compared as text; order only when asked. */
export function sqlResultsMatch(expected: { columns: string[]; rows: unknown[][] }, got: { columns: string[]; rows: unknown[][] }, orderMatters: boolean): boolean {
  if (expected.columns.length !== got.columns.length) return false;
  const key = (r: unknown[]) => JSON.stringify(r.map((c) => (c === null || c === undefined ? null : String(c))));
  const a = expected.rows.map(key);
  const b = got.rows.map(key);
  if (a.length !== b.length) return false;
  if (!orderMatters) {
    a.sort();
    b.sort();
  }
  return a.every((x, i) => x === b[i]);
}

// ---------------------------------------------------------------------------
// Blueprint
// ---------------------------------------------------------------------------

export interface BlueprintSlot { bank_id: string; topic: string; difficulty: Difficulty; count: number }
export interface BlueprintSection {
  key: string;
  title: string;
  minutes: number;
  marks: { correct: number; wrong: number };
  /** All items of the section come from ONE passage (reading comprehension). */
  passage: boolean;
  slots: BlueprintSlot[];
}
export interface BlueprintSpec {
  /** randomised: each candidate draws a different but equal paper; fixed: one paper for all, order shuffled. */
  variety: 'randomised' | 'fixed';
  shuffle_options: boolean;
  partial_multi: boolean;
  /**
   * E8d: each section has its own server deadline (its minutes); only the
   * current section can be answered; the next starts when it ends or when the
   * candidate moves on early. Off: one clock for the whole paper.
   */
  timed_sections?: boolean;
  sections: BlueprintSection[];
}

/** Eligible approved items needed per question a slot draws. */
export const BANK_MULTIPLE: Record<BlueprintSpec['variety'], number> = { randomised: 3, fixed: 1 };

export const EMPTY_BLUEPRINT: BlueprintSpec = { variety: 'randomised', shuffle_options: true, partial_multi: false, sections: [] };

export function validateBlueprint(spec: BlueprintSpec, banks: Map<string, { topics: string[] }>): string[] {
  const errs: string[] = [];
  if (!spec || !Array.isArray(spec.sections)) return ['The blueprint is not readable.'];
  if (!['randomised', 'fixed'].includes(spec.variety)) errs.push('Choose randomised or fixed papers.');
  const secs = spec.sections;
  if (!secs.length) return [...errs, 'Add at least one section.'];
  if (secs.length > 10) errs.push('Use at most 10 sections.');
  const keys = secs.map((s) => s.key);
  if (new Set(keys).size !== keys.length) errs.push('Each section needs its own key.');
  let total = 0;
  let minutes = 0;
  for (const s of secs) {
    const name = s.title?.trim() || s.key;
    if (!/^[a-z0-9_-]{1,20}$/i.test(s.key || '')) errs.push(`Section "${name}": the key must be 1–20 letters, numbers, - or _.`);
    if (!s.title?.trim()) errs.push(`Section ${s.key}: add a title.`);
    if (!Number.isInteger(s.minutes) || s.minutes < 1 || s.minutes > 300) errs.push(`Section "${name}": minutes must be 1 to 300.`);
    minutes += Number(s.minutes) || 0;
    const c = Number(s.marks?.correct);
    const w = Number(s.marks?.wrong);
    if (!Number.isFinite(c) || c <= 0 || c > 100) errs.push(`Section "${name}": marks for a right answer must be above 0 and at most 100.`);
    if (!Number.isFinite(w) || w > 0 || w < -c) errs.push(`Section "${name}": negative marking must be between 0 and minus the marks for a right answer.`);
    if (!s.slots?.length) errs.push(`Section "${name}": add at least one slot.`);
    const seen = new Set<string>();
    for (const sl of s.slots || []) {
      const bank = banks.get(sl.bank_id);
      if (!bank) errs.push(`Section "${name}": a slot uses a bank you cannot use here.`);
      else if (!bank.topics.includes(sl.topic)) errs.push(`Section "${name}": topic "${sl.topic}" is not in that bank.`);
      if (!DIFFICULTIES.includes(sl.difficulty)) errs.push(`Section "${name}": unknown difficulty.`);
      if (!Number.isInteger(sl.count) || sl.count < 1 || sl.count > 100) errs.push(`Section "${name}": each slot draws 1 to 100 questions.`);
      total += Number(sl.count) || 0;
      const k = `${sl.bank_id}/${sl.topic}/${sl.difficulty}`;
      if (seen.has(k)) errs.push(`Section "${name}": ${sl.topic} (${sl.difficulty}) is listed twice.`);
      seen.add(k);
    }
  }
  if (total > 500) errs.push(`A paper can have at most 500 questions (now ${total}).`);
  if (minutes > 600) errs.push(`The whole test can be at most 600 minutes (now ${minutes}).`);
  return errs;
}

export const blueprintTotals = (spec: BlueprintSpec) => ({
  items: spec.sections.reduce((a, s) => a + s.slots.reduce((b, x) => b + (Number(x.count) || 0), 0), 0),
  minutes: spec.sections.reduce((a, s) => a + (Number(s.minutes) || 0), 0),
  maxMarks: spec.sections.reduce((a, s) => a + s.slots.reduce((b, x) => b + (Number(x.count) || 0), 0) * (Number(s.marks?.correct) || 0), 0),
});

// ---------------------------------------------------------------------------
// Paper draws
// ---------------------------------------------------------------------------

export interface PoolItem {
  item_id: string;
  version: number;
  bank_id: string;
  topic: string;
  difficulty: Difficulty;
  kind: ItemKind;
  passage_id: string | null;
  /** Share correct from real attempts; null until there is data. */
  p_value: number | null;
}

/** Deterministic PRNG (mulberry32): a candidate's paper can be rebuilt from its seed. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const shuffle = <T>(xs: T[], r: () => number): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export interface Paper {
  sections: Array<{ key: string; items: Array<{ item_id: string; version: number }>; passage_id: string | null }>;
  shortages: string[];
}

const slotMatch = (p: PoolItem, sl: BlueprintSlot) => p.bank_id === sl.bank_id && p.topic === sl.topic && p.difficulty === sl.difficulty;

/** One paper. No item appears twice. A passage section reads one passage. */
export function drawPaper(spec: BlueprintSpec, pool: PoolItem[], seed: number): Paper {
  const r = rng(seed);
  const used = new Set<string>();
  const shortages: string[] = [];
  const out: Paper['sections'] = [];
  for (const s of spec.sections) {
    let candidates = pool.filter((p) => !used.has(p.item_id));
    let passage: string | null = null;
    if (s.passage) {
      const passages = [...new Set(candidates.map((c) => c.passage_id).filter(Boolean))] as string[];
      const fits = passages.filter((pid) => s.slots.every((sl) => candidates.filter((c) => c.passage_id === pid && slotMatch(c, sl)).length >= sl.count));
      if (!fits.length) {
        shortages.push(`${s.title}: no passage has enough approved questions for every slot.`);
        out.push({ key: s.key, items: [], passage_id: null });
        continue;
      }
      passage = fits[Math.floor(r() * fits.length)];
      candidates = candidates.filter((c) => c.passage_id === passage);
    } else {
      candidates = candidates.filter((c) => !c.passage_id);
    }
    const picked: PoolItem[] = [];
    for (const sl of s.slots) {
      const eligible = shuffle(candidates.filter((c) => slotMatch(c, sl) && !used.has(c.item_id)), r);
      if (eligible.length < sl.count) shortages.push(`${s.title}: ${sl.topic} (${sl.difficulty}) needs ${sl.count}, has ${eligible.length}.`);
      for (const e of eligible.slice(0, sl.count)) {
        used.add(e.item_id);
        picked.push(e);
      }
    }
    out.push({ key: s.key, items: shuffle(picked, r).map((p) => ({ item_id: p.item_id, version: p.version })), passage_id: passage });
  }
  return { sections: out, shortages };
}

export interface CoverageRow { section: string; topic: string; difficulty: Difficulty; bank_id: string; count: number; eligible: number; needed: number; ok: boolean }

export function coverage(spec: BlueprintSpec, pool: PoolItem[]): CoverageRow[] {
  const mult = BANK_MULTIPLE[spec.variety] ?? 3;
  return spec.sections.flatMap((s) =>
    s.slots.map((sl) => {
      const eligible = pool.filter((p) => slotMatch(p, sl) && (s.passage ? !!p.passage_id : !p.passage_id)).length;
      const needed = sl.count * mult;
      return { section: s.title, topic: sl.topic, difficulty: sl.difficulty, bank_id: sl.bank_id, count: sl.count, eligible, needed, ok: eligible >= needed };
    })
  );
}

/** Hardness on 1–3: real p-value when known (1 + 2 × (1 − p)), else the writer's difficulty. */
export const hardness = (p: PoolItem) => (p.p_value === null ? DIFFICULTY_SCORE[p.difficulty] : 1 + 2 * (1 - p.p_value));

/** Several draws: how much their average hardness varies (target ±3%) and how much two papers overlap. */
export function previewDraws(spec: BlueprintSpec, pool: PoolItem[], n = 20, baseSeed = 1) {
  const byId = new Map(pool.map((p) => [p.item_id, p]));
  const papers = Array.from({ length: n }, (_, i) => drawPaper(spec, pool, baseSeed + i));
  const draws = papers.map((paper, i) => {
    const all = paper.sections.flatMap((s) => s.items);
    const mean = all.length ? all.reduce((a, x) => a + hardness(byId.get(x.item_id)!), 0) / all.length : 0;
    return { seed: baseSeed + i, items: all.length, mean: Math.round(mean * 1000) / 1000, shortages: paper.shortages };
  });
  const means = draws.map((d) => d.mean).filter((m) => m > 0);
  const avg = means.length ? means.reduce((a, b) => a + b, 0) / means.length : 0;
  const maxDev = avg ? Math.max(...means.map((m) => Math.abs(m - avg) / avg)) : 0;
  const sets = papers.slice(0, 10).map((p) => new Set(p.sections.flatMap((s) => s.items.map((x) => x.item_id))));
  let sum = 0;
  let pairs = 0;
  for (let i = 0; i < sets.length; i++)
    for (let j = i + 1; j < sets.length; j++) {
      sum += sets[i].size ? [...sets[i]].filter((x) => sets[j].has(x)).length / sets[i].size : 0;
      pairs++;
    }
  return {
    draws,
    average: Math.round(avg * 1000) / 1000,
    max_deviation: Math.round(maxDev * 1000) / 1000,
    within_3pct: maxDev <= 0.03,
    overlap: pairs ? Math.round((sum / pairs) * 100) / 100 : 0,
  };
}

// ---------------------------------------------------------------------------
// Item analysis (filled from real attempts from E2)
// ---------------------------------------------------------------------------

/**
 * p-value (share correct) and corrected point-biserial discrimination: how
 * well the item separates strong from weak candidates (item score vs the
 * rest of the test). Flags say what a content lead should look at.
 */
export function itemAnalysis(rows: Array<{ item: number; total: number }>) {
  const n = rows.length;
  if (n < 2) return { n, p_value: null as number | null, discrimination: null as number | null, flags: ['Not enough attempts yet.'] };
  const p = rows.reduce((a, r) => a + r.item, 0) / n;
  const rest = rows.map((r) => r.total - r.item);
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const mi = p;
  const mr = mean(rest);
  let cov = 0;
  let vi = 0;
  let vr = 0;
  rows.forEach((r, i) => {
    cov += (r.item - mi) * (rest[i] - mr);
    vi += (r.item - mi) ** 2;
    vr += (rest[i] - mr) ** 2;
  });
  const d = vi > 0 && vr > 0 ? cov / Math.sqrt(vi * vr) : 0;
  const flags: string[] = [];
  if (n < 30) flags.push('Fewer than 30 attempts: treat these numbers as early.');
  if (p < 0.2) flags.push('Very hard: under 20% got it right. Check the key.');
  if (p > 0.95) flags.push('Very easy: over 95% got it right.');
  if (d < 0) flags.push('Negative discrimination: strong candidates do worse. The key may be wrong.');
  else if (d < 0.1) flags.push('Weak discrimination: the item barely separates strong from weak candidates.');
  return { n, p_value: Math.round(p * 1000) / 1000, discrimination: Math.round(d * 1000) / 1000, flags };
}

// ---------------------------------------------------------------------------
// E6b typing test
// ---------------------------------------------------------------------------

/**
 * Net speed counts only characters typed correctly (in place against the
 * passage), so mistakes lower the speed. The time is the whole time allowed,
 * unless the passage was finished early: then the longer of what the browser
 * measured and what the server saw between the first and the last save.
 */
export function typingScore(t: TypingSpec, response: unknown): { fraction: number; netWpm: number; accuracy: number; correct: number; typed: number; seconds: number } {
  const r = (response && typeof response === 'object' ? response : {}) as { typed?: unknown; ms?: unknown; _server_ms?: unknown };
  const typed = String(r.typed ?? '').slice(0, t.passage.length + 200);
  let correct = 0;
  for (let i = 0; i < typed.length && i < t.passage.length; i++) if (typed[i] === t.passage[i]) correct++;
  // Like any typing test: speed over the whole time allowed, unless the passage was finished early
  // (then over the time actually taken). Typing one fast line and stopping does not win.
  const finished = typed.length >= t.passage.length;
  const ms = finished ? Math.min(t.seconds * 1000, Math.max(1000, Number(r.ms) || 0, Number(r._server_ms) || 0)) : t.seconds * 1000;
  const netWpm = typed.length ? correct / 5 / (ms / 60_000) : 0;
  const accuracy = typed.length ? correct / typed.length : 0;
  return { fraction: Math.round(Math.min(1, netWpm / t.target_wpm) * 10000) / 10000, netWpm: Math.round(netWpm * 10) / 10, accuracy: Math.round(accuracy * 1000) / 1000, correct, typed: typed.length, seconds: Math.round(ms / 100) / 10 };
}

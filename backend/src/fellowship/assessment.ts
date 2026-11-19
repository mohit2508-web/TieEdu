/**
 * Fellowship HQ phase 2a — entry-test rules (FELLOWSHIP_PORTAL_PLAN.md §4.6;
 * GLA plan "Pillar 1"). Item shape and automatic checks, near-duplicate
 * detection, blind-solve comparison, blueprint validation, and seeded paper
 * draws with coverage and spread checks. Pure: no I/O.
 */

// ---------------------------------------------------------------------------
// Sections, domains, kinds
// ---------------------------------------------------------------------------

export const SECTIONS = {
  A: { title: 'Problem-solving', kinds: ['mcq_single', 'mcq_multi', 'numeric'], domains: ['quant', 'logical', 'data', 'debugging'] },
  B1: { title: 'Technical fundamentals', kinds: ['mcq_single', 'mcq_multi'], domains: ['networking', 'os_linux', 'dbms_sql', 'web', 'cloud_security', 'python_ai'] },
  B2: { title: 'Coding', kinds: ['coding'], domains: ['coding'] },
  C: { title: 'Learning agility', kinds: ['mcq_single', 'mcq_multi', 'numeric'], domains: ['agility'] },
} as const;

export type SectionCode = keyof typeof SECTIONS;
export const SECTION_CODES = Object.keys(SECTIONS) as SectionCode[];
export const isSection = (v: unknown): v is SectionCode => typeof v === 'string' && v in SECTIONS;

export const DOMAIN_LABELS: Record<string, string> = {
  quant: 'Quantitative',
  logical: 'Logical reasoning',
  data: 'Data interpretation',
  debugging: 'Debugging logic',
  networking: 'Networking',
  os_linux: 'OS and Linux',
  dbms_sql: 'DBMS and SQL',
  web: 'Web and full-stack',
  cloud_security: 'Cloud and security',
  python_ai: 'Python and AI basics',
  coding: 'Coding',
  agility: 'Learning agility',
};

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const DIFFICULTY_SCORE: Record<Difficulty, number> = { easy: 1, medium: 2, hard: 3 };

export type ItemKind = 'mcq_single' | 'mcq_multi' | 'numeric' | 'coding';
export const CODE_LANGS = ['c', 'cpp', 'java', 'python'] as const;
export type CodeLang = (typeof CODE_LANGS)[number];

export const SOURCE_TYPES = ['original', 'faculty', 'adapted', 'industry'] as const;

export type ItemStatus = 'draft' | 'in_review' | 'language_check' | 'returned' | 'approved' | 'live' | 'retired';

export interface ItemOption {
  id: string;
  text: string;
}

export interface CodingSpec {
  languages: CodeLang[];
  starter: Partial<Record<CodeLang, string>>;
  reference: { lang: CodeLang; code: string };
  tests: Array<{ input: string; output: string; sample: boolean }>;
}

export interface ItemContent {
  section: SectionCode;
  domain: string;
  difficulty: Difficulty;
  kind: ItemKind;
  stem: string;
  options: ItemOption[];
  /** mcq: option ids; numeric: { value, tolerance }; coding: null. */
  answer: string[] | { value: number; tolerance: number } | null;
  coding: CodingSpec | null;
  explanation: string;
  passage_id: string | null;
  source_type: (typeof SOURCE_TYPES)[number];
  source_note: string;
}

export const MIN_HIDDEN_TESTS = 8;

// ---------------------------------------------------------------------------
// Automatic checks (run on every save; errors block review)
// ---------------------------------------------------------------------------

const norm = (s: string) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();

export function validateItem(it: ItemContent): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const sec = SECTIONS[it.section];
  if (!sec) return { errors: ['Choose a section.'], warnings };
  if (!(sec.domains as readonly string[]).includes(it.domain)) errors.push(`Domain must be one of: ${sec.domains.map((d) => DOMAIN_LABELS[d]).join(', ')}.`);
  if (!(sec.kinds as readonly string[]).includes(it.kind)) errors.push(`Section ${it.section} takes ${sec.kinds.join(', ')} items.`);
  if (!DIFFICULTIES.includes(it.difficulty)) errors.push('Choose a difficulty.');
  if (!SOURCE_TYPES.includes(it.source_type)) errors.push('Choose where the item comes from.');
  if (it.source_type !== 'original' && it.source_note.trim().length < 5) errors.push('Say where an adapted, faculty or industry item came from (source note).');
  const stem = String(it.stem || '').trim();
  if (stem.length < 15) errors.push('The question is too short to be clear.');
  if (stem.length > 6000) errors.push('The question is longer than 6,000 characters.');
  if (String(it.explanation || '').trim().length < 20) errors.push('Write an explanation: why the right answer is right and why the others are wrong.');
  if (it.section === 'C' && !it.passage_id) errors.push('Learning-agility items belong to a reading passage.');
  if (it.section !== 'C' && it.passage_id) errors.push('Only learning-agility items use a passage.');

  if (/\bnot\b[^.?]{0,40}\bnot\b/i.test(stem)) warnings.push('The question may contain a double negative.');
  if (/\b(all|none) of the above\b/i.test(it.options.map((o) => o.text).join(' '))) warnings.push('"All/None of the above" weakens an item; use it only if nothing else works.');

  if (it.kind === 'mcq_single' || it.kind === 'mcq_multi') {
    const opts = it.options || [];
    if (opts.length !== 4) errors.push('Give exactly four options (A to D).');
    if (opts.some((o) => !String(o.text || '').trim())) errors.push('Every option needs text.');
    const texts = opts.map((o) => norm(o.text));
    if (new Set(texts).size !== texts.length) errors.push('Two options are the same.');
    const ids = new Set(opts.map((o) => o.id));
    const ans = Array.isArray(it.answer) ? it.answer : [];
    if (!ans.length) errors.push('Mark the correct answer.');
    if (ans.some((a) => !ids.has(a))) errors.push('The answer refers to an option that does not exist.');
    if (it.kind === 'mcq_single' && ans.length > 1) errors.push('A single-choice item has exactly one correct option.');
    if (it.kind === 'mcq_multi' && ans.length < 2) errors.push('A multi-select item needs at least two correct options; otherwise make it single choice.');
    if (it.kind === 'mcq_multi' && ans.length === opts.length) errors.push('If every option is correct, the item tests nothing.');
  }
  if (it.kind === 'numeric') {
    const a = it.answer as any;
    if (!a || typeof a !== 'object' || Array.isArray(a) || !Number.isFinite(a.value)) errors.push('Give the numeric answer.');
    else if (!Number.isFinite(a.tolerance) || a.tolerance < 0) errors.push('Set the tolerance (0 for an exact answer).');
    if (it.options?.length) errors.push('Numeric items have no options.');
    if (!/\b(answer|give|enter|round|nearest|decimal|integer|whole number|%|percent|units?|km|kg|m\/s|seconds|minutes|hours|rupees|₹)\b/i.test(stem)) {
      warnings.push('Say the unit or rounding expected (for example "to two decimal places").');
    }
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
      if (!samples.length) errors.push('Add at least one sample test students can see.');
      if ((c.tests || []).some((t) => String(t.output ?? '').trim() === '')) errors.push('Every test needs an expected output.');
      const ins = (c.tests || []).map((t) => norm(t.input));
      if (new Set(ins).size !== ins.length) warnings.push('Two tests have the same input.');
    }
    if (it.answer !== null && it.answer !== undefined) errors.push('Coding items are scored by tests, not an answer key.');
  }
  return { errors, warnings };
}

// ---------------------------------------------------------------------------
// Near-duplicates (word 3-shingles, Jaccard)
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

export function nearDuplicates(it: Pick<ItemContent, 'stem' | 'options'>, others: Array<{ item_id: string; code: string; stem: string; options: ItemOption[] }>): Array<{ item_id: string; code: string; score: number }> {
  const t = itemText(it);
  return others
    .map((o) => ({ item_id: o.item_id, code: o.code, score: Math.round(similarity(t, itemText(o)) * 100) / 100 }))
    .filter((x) => x.score >= DUPLICATE_AT)
    .sort((x, y) => y.score - x.score);
}

// ---------------------------------------------------------------------------
// Blind solve: the reviewer answers without the key
// ---------------------------------------------------------------------------

export function blindSolveMatches(it: Pick<ItemContent, 'kind' | 'answer'>, given: unknown): boolean {
  if (it.kind === 'mcq_single' || it.kind === 'mcq_multi') {
    const key = [...((it.answer as string[]) || [])].sort();
    const g = Array.isArray(given) ? [...new Set(given.map(String))].sort() : [];
    return key.length === g.length && key.every((k, i) => k === g[i]);
  }
  if (it.kind === 'numeric') {
    const a = it.answer as { value: number; tolerance: number };
    const n = Number(given);
    return Number.isFinite(n) && Math.abs(n - a.value) <= a.tolerance + 1e-9;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Blueprint
// ---------------------------------------------------------------------------

export interface BlueprintSlot {
  domain: string;
  difficulty: Difficulty;
  count: number;
}

export interface BlueprintSection {
  code: SectionCode;
  minutes: number;
  weight: number;
  slots: BlueprintSlot[];
}

export interface BlueprintSpec {
  sections: BlueprintSection[];
}

/** Every slot needs this many eligible items per question it draws (plan: 5 per slot). */
export const BANK_MULTIPLE = 5;

const slots = (domain: string, e: number, m: number, h: number): BlueprintSlot[] =>
  [
    { domain, difficulty: 'easy' as Difficulty, count: e },
    { domain, difficulty: 'medium' as Difficulty, count: m },
    { domain, difficulty: 'hard' as Difficulty, count: h },
  ].filter((s) => s.count > 0);

/** The GLA plan's blueprint: 71 items, 150 minutes, weights 30/20/30/20. */
export const DEFAULT_BLUEPRINT: BlueprintSpec = {
  sections: [
    { code: 'A', minutes: 40, weight: 30, slots: [...slots('quant', 3, 5, 2), ...slots('logical', 3, 5, 2), ...slots('data', 2, 2, 1), ...slots('debugging', 1, 3, 1)] },
    { code: 'B1', minutes: 35, weight: 20, slots: ['networking', 'os_linux', 'dbms_sql', 'web', 'cloud_security', 'python_ai'].flatMap((d) => slots(d, 2, 2, 1)) },
    { code: 'B2', minutes: 45, weight: 30, slots: slots('coding', 1, 1, 0) },
    { code: 'C', minutes: 30, weight: 20, slots: slots('agility', 3, 4, 2) },
  ],
};

export function validateBlueprint(spec: BlueprintSpec): string[] {
  const errs: string[] = [];
  const secs = spec?.sections || [];
  if (!secs.length) return ['Add at least one section.'];
  const codes = secs.map((s) => s.code);
  if (new Set(codes).size !== codes.length) errs.push('Each section appears once.');
  const weight = secs.reduce((a, s) => a + (Number(s.weight) || 0), 0);
  if (weight !== 100) errs.push(`Section weights must add up to 100 (now ${weight}).`);
  for (const s of secs) {
    if (!isSection(s.code)) {
      errs.push(`Unknown section ${s.code}.`);
      continue;
    }
    if (!Number.isInteger(s.minutes) || s.minutes < 5 || s.minutes > 180) errs.push(`Section ${s.code}: minutes must be 5 to 180.`);
    if (!s.slots?.length) errs.push(`Section ${s.code}: add at least one slot.`);
    const seen = new Set<string>();
    for (const sl of s.slots || []) {
      if (!(SECTIONS[s.code].domains as readonly string[]).includes(sl.domain)) errs.push(`Section ${s.code}: domain ${sl.domain} does not belong here.`);
      if (!DIFFICULTIES.includes(sl.difficulty)) errs.push(`Section ${s.code}: unknown difficulty.`);
      if (!Number.isInteger(sl.count) || sl.count < 1 || sl.count > 50) errs.push(`Section ${s.code}: each slot draws 1 to 50 items.`);
      const k = `${sl.domain}/${sl.difficulty}`;
      if (seen.has(k)) errs.push(`Section ${s.code}: ${k} is listed twice.`);
      seen.add(k);
    }
  }
  return errs;
}

export const blueprintTotals = (spec: BlueprintSpec) => ({
  items: spec.sections.reduce((a, s) => a + s.slots.reduce((b, x) => b + x.count, 0), 0),
  minutes: spec.sections.reduce((a, s) => a + s.minutes, 0),
});

// ---------------------------------------------------------------------------
// Paper draws
// ---------------------------------------------------------------------------

export interface PoolItem {
  item_id: string;
  section: SectionCode;
  domain: string;
  difficulty: Difficulty;
  passage_id: string | null;
  /** Share correct in pilot; null until piloted. */
  p_value: number | null;
}

/** Deterministic PRNG (mulberry32), so a slot's paper can be reproduced from its seed. */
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

const shuffle = <T>(xs: T[], r: () => number): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export interface Paper {
  sections: Array<{ code: SectionCode; item_ids: string[]; passage_id: string | null }>;
  shortages: string[];
}

/**
 * One paper. Section C draws all its items from ONE passage (a student reads
 * one guide), chosen among passages that can fill every C slot.
 */
export function drawPaper(spec: BlueprintSpec, pool: PoolItem[], seed: number): Paper {
  const r = rng(seed);
  const shortages: string[] = [];
  const out: Paper['sections'] = [];
  for (const s of spec.sections) {
    let candidates = pool.filter((p) => p.section === s.code);
    let passage: string | null = null;
    if (s.code === 'C') {
      const passages = [...new Set(candidates.map((c) => c.passage_id).filter(Boolean))] as string[];
      const fits = passages.filter((pid) => s.slots.every((sl) => candidates.filter((c) => c.passage_id === pid && c.domain === sl.domain && c.difficulty === sl.difficulty).length >= sl.count));
      if (!fits.length) {
        shortages.push('Section C: no passage has enough approved items for every slot.');
        out.push({ code: s.code, item_ids: [], passage_id: null });
        continue;
      }
      passage = fits[Math.floor(r() * fits.length)];
      candidates = candidates.filter((c) => c.passage_id === passage);
    }
    const ids: string[] = [];
    for (const sl of s.slots) {
      const eligible = shuffle(
        candidates.filter((c) => c.domain === sl.domain && c.difficulty === sl.difficulty),
        r
      );
      if (eligible.length < sl.count) shortages.push(`Section ${s.code} ${DOMAIN_LABELS[sl.domain]} ${sl.difficulty}: needs ${sl.count}, has ${eligible.length}.`);
      ids.push(...eligible.slice(0, sl.count).map((e) => e.item_id));
    }
    out.push({ code: s.code, item_ids: shuffle(ids, r), passage_id: passage });
  }
  return { sections: out, shortages };
}

export interface CoverageRow {
  section: SectionCode;
  domain: string;
  difficulty: Difficulty;
  count: number;
  eligible: number;
  needed: number;
  ok: boolean;
}

export function coverage(spec: BlueprintSpec, pool: PoolItem[]): CoverageRow[] {
  return spec.sections.flatMap((s) =>
    s.slots.map((sl) => {
      const eligible = pool.filter((p) => p.section === s.code && p.domain === sl.domain && p.difficulty === sl.difficulty).length;
      const needed = sl.count * BANK_MULTIPLE;
      return { section: s.code, domain: sl.domain, difficulty: sl.difficulty, count: sl.count, eligible, needed, ok: eligible >= needed };
    })
  );
}

/** Item hardness on 1–3: pilot p-value when known (1 + 2 × (1 − p)), else the writer's difficulty. */
export const hardness = (p: PoolItem) => (p.p_value === null ? DIFFICULTY_SCORE[p.difficulty] : 1 + 2 * (1 - p.p_value));

/** Twenty draws (by default) and how much their average hardness varies. Plan: within ±3%. */
export function previewDraws(spec: BlueprintSpec, pool: PoolItem[], n = 20, baseSeed = 1) {
  const byId = new Map(pool.map((p) => [p.item_id, p]));
  const draws = Array.from({ length: n }, (_, i) => {
    const paper = drawPaper(spec, pool, baseSeed + i);
    const all = paper.sections.flatMap((s) => s.item_ids);
    const mean = all.length ? all.reduce((a, id) => a + hardness(byId.get(id)!), 0) / all.length : 0;
    return { seed: baseSeed + i, items: all.length, mean: Math.round(mean * 1000) / 1000, shortages: paper.shortages };
  });
  const means = draws.map((d) => d.mean).filter((m) => m > 0);
  const avg = means.length ? means.reduce((a, b) => a + b, 0) / means.length : 0;
  const maxDev = avg ? Math.max(...means.map((m) => Math.abs(m - avg) / avg)) : 0;
  const overlap = (() => {
    // Average share of items two random papers have in common: lower means less copying risk.
    if (draws.length < 2) return 0;
    const sets = Array.from({ length: Math.min(n, 10) }, (_, i) => new Set(drawPaper(spec, pool, baseSeed + i).sections.flatMap((s) => s.item_ids)));
    let sum = 0;
    let pairs = 0;
    for (let i = 0; i < sets.length; i++)
      for (let j = i + 1; j < sets.length; j++) {
        const inter = [...sets[i]].filter((x) => sets[j].has(x)).length;
        sum += sets[i].size ? inter / sets[i].size : 0;
        pairs++;
      }
    return pairs ? Math.round((sum / pairs) * 100) / 100 : 0;
  })();
  return { draws, average: Math.round(avg * 1000) / 1000, max_deviation: Math.round(maxDev * 1000) / 1000, within_3pct: maxDev <= 0.03, overlap };
}

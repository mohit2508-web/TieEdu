/**
 * TiEEdu Exam E6b: writing history and leak tracing (TIEEDU_EXAM_PORTAL_PLAN.md §7.2, §7.3).
 * Pure: no I/O.
 */

// ---------------------------------------------------------------------------
// Writing history: text that appears faster than anyone types
// ---------------------------------------------------------------------------

/** The text of an answer that is typed (code, SQL, written answers, typing tests). */
export function textOf(kind: string, response: unknown): string | null {
  if (response === null || response === undefined) return '';
  const r = typeof response === 'string' && kind !== 'subjective' ? (() => { try { return JSON.parse(response); } catch { return response; } })() : response;
  if (kind === 'subjective') return typeof r === 'string' ? r : '';
  if (kind === 'coding') return String((r as { code?: unknown })?.code ?? '');
  if (kind === 'sql') return String((r as { query?: unknown })?.query ?? '');
  if (kind === 'typing') return String((r as { typed?: unknown })?.typed ?? '');
  return null;
}
export const TRACKED_KINDS = ['coding', 'sql', 'subjective', 'typing'];

/**
 * The browser saves at least every ~5 seconds while someone types, so a save
 * that adds 100+ characters at 15+ characters a second (180+ words a minute)
 * since the attempt's previous save is text that was not typed there.
 * After a long gap (offline) nothing is flagged: the text could have been
 * typed while offline.
 */
export const JUMP_CHARS = 100;
export const JUMP_RATE = 15;
export const JUMP_MAX_GAP_MS = 8_000;
export function isJump(added: number, msSinceLastSave: number | null): boolean {
  if (added < JUMP_CHARS || msSinceLastSave === null || msSinceLastSave > JUMP_MAX_GAP_MS) return false;
  return added / Math.max(0.5, msSinceLastSave / 1000) >= JUMP_RATE;
}

/** Keep a snapshot when the text changed and: the first one, a jump, or 10 s since the last kept. */
export const HISTORY_EVERY_MS = 10_000;
export const HISTORY_MAX = 400;
export const keepSnapshot = (changed: boolean, jump: boolean, msSinceKept: number | null, count: number) =>
  changed && count < HISTORY_MAX && (msSinceKept === null || jump || msSinceKept >= HISTORY_EVERY_MS);

// ---------------------------------------------------------------------------
// Canary: an invisible mark per attempt in every question text
// ---------------------------------------------------------------------------

const ZW0 = '\u200b';
const ZW1 = '\u200c';
const WJ = '\u2060';

/** 32 invisible characters between word joiners, from the attempt's seed. */
export function canary(seed: number): string {
  const bits = (seed >>> 0).toString(2).padStart(32, '0');
  return WJ + [...bits].map((b) => (b === '1' ? ZW1 : ZW0)).join('') + WJ;
}

/** Every mark found in pasted text (leaked text may hold several questions). */
export function findCanaries(text: string): number[] {
  const out = new Set<number>();
  const re = new RegExp(`${WJ}([${ZW0}${ZW1}]{32})${WJ}`, 'g');
  for (const m of text.matchAll(re)) out.add(parseInt([...m[1]].map((c) => (c === ZW1 ? '1' : '0')).join(''), 2) >>> 0);
  return [...out];
}

export const stripInvisible = (s: string) => s.replace(/[\u200b\u200c\u200d\u2060\ufeff]/g, '');

/**
 * Which options appear in the leaked text, in the order they appear there.
 * Each attempt sees its own option order, so the order narrows down whose
 * paper it was even when the invisible mark was lost (retyped, photographed).
 */
export function optionOrderIn(text: string, options: { id: string; text: string }[]): string[] {
  const t = stripInvisible(text).toLowerCase();
  const found = options
    .map((o) => ({ id: o.id, at: o.text.trim().length >= 2 ? t.indexOf(o.text.trim().toLowerCase()) : -1 }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at);
  return found.length >= 3 ? found.map((x) => x.id) : [];
}

/** Share of a question's word triples found in the leaked text (0..1). Spacing, case and punctuation are ignored. */
export function containment(stem: string, text: string): number {
  const words = (s: string) => stripInvisible(s).toLowerCase().replace(/[^a-z0-9\u0900-\u097f ]+/g, ' ').split(/\s+/).filter(Boolean);
  const sw = words(stem);
  if (sw.length < 4) return 0;
  const tw = new Set<string>();
  const t = words(text);
  for (let i = 0; i + 3 <= t.length; i++) tw.add(t.slice(i, i + 3).join(' '));
  let hit = 0;
  let all = 0;
  for (let i = 0; i + 3 <= sw.length; i++) {
    all++;
    if (tw.has(sw.slice(i, i + 3).join(' '))) hit++;
  }
  return all ? hit / all : 0;
}
export const LEAK_MATCH_AT = 0.6;

/**
 * TiEEdu Exam E2: runner rules (TIEEDU_EXAM_PORTAL_PLAN.md §4.5, §7.2, §9.3).
 * Pure: no I/O, the clock is passed in.
 *
 * - The paper sent to a browser never contains keys, explanations, hidden
 *   tests or reference solutions.
 * - The timer is the server's `ends_at`; the browser only shows it.
 * - Strikes are counted on the server; the browser only reports events.
 */
import crypto from 'node:crypto';
import { canonicalJson, sha256 } from '../lib/crypto';
import { canary } from './trace';
import { MARKED_KINDS, rng, scoreObjective, shuffle, type BlueprintSpec, type ItemContent, type Paper } from '../content/rules';

export const GRACE_MS = 30_000;
export const MAX_RESPONSE_BYTES = 64 * 1024;
export const MAX_BATCH = 50;

/** Stable 32-bit seed from text (attempt seeds, per-item option order). */
export function hashSeed(s: string): number {
  return crypto.createHash('sha256').update(s).digest().readUInt32BE(0);
}

// ---------------------------------------------------------------------------
// The paper
// ---------------------------------------------------------------------------

/** What the server keeps for scoring: exact versions and option order. */
export interface PaperRef {
  sections: Array<{
    key: string;
    title: string;
    marks: { correct: number; wrong: number };
    passage_id: string | null;
    items: Array<{ item_id: string; version: number; kind: ItemContent['kind']; option_order: string[] }>;
  }>;
}

/** What the browser gets (encrypted until the start time). No secrets in here. */
export interface DeliveredItem {
  item_id: string;
  no: number;
  kind: ItemContent['kind'];
  stem: string;
  options: { id: string; text: string }[];
  multi: boolean;
  coding: { languages: string[]; starter: Record<string, string>; samples: { input: string; output: string }[]; time_limit_ms: number } | null;
  sql: { setup: string } | null;
  /** E6a: limits for written, file and audio answers (the markers' rubric is never sent). */
  marked: { word_limit: number | null; file_types: string[]; max_seconds: number | null } | null;
  /** E6b: the passage to type and the time allowed. */
  typing: { passage: string; seconds: number } | null;
  passage_id: string | null;
}
export interface DeliveredPaper {
  title: string;
  minutes: number;
  sections: Array<{ key: string; title: string; marks: { correct: number; wrong: number }; items: DeliveredItem[] }>;
  passages: Record<string, { title: string; body: string }>;
}

export function buildPaper(
  title: string,
  spec: BlueprintSpec,
  drawn: Paper,
  contents: Map<string, ItemContent>,
  passages: Map<string, { title: string; body: string }>,
  seed: number,
  minutes: number,
  /** E6b: this attempt's own invisible mark (0 = none). The seed can be shared by everyone on a fixed paper. */
  mark = 0
): { ref: PaperRef; delivered: DeliveredPaper } {
  const ref: PaperRef = { sections: [] };
  const delivered: DeliveredPaper = { title, minutes, sections: [], passages: {} };
  let no = 0;
  for (const s of drawn.sections) {
    const sec = spec.sections.find((x) => x.key === s.key)!;
    const refItems: PaperRef['sections'][number]['items'] = [];
    const items: DeliveredItem[] = [];
    for (const it of s.items) {
      const c = contents.get(`${it.item_id}@${it.version}`);
      if (!c) throw new Error(`Missing content for ${it.item_id} v${it.version}`);
      const ids = c.options.map((o) => o.id);
      const order = spec.shuffle_options && (c.kind === 'mcq_single' || c.kind === 'mcq_multi') ? shuffle(ids, rng(seed ^ hashSeed(it.item_id))) : ids;
      refItems.push({ item_id: it.item_id, version: it.version, kind: c.kind, option_order: order });
      items.push({
        item_id: it.item_id,
        no: ++no,
        kind: c.kind,
        // E6b: an invisible per-attempt mark, so leaked text can be traced to the paper it came from.
        stem: mark ? c.stem + canary(mark) : c.stem,
        options: order.map((id) => ({ id, text: c.options.find((o) => o.id === id)!.text })),
        multi: c.kind === 'mcq_multi',
        coding: c.coding
          ? {
              languages: c.coding.languages,
              starter: c.coding.starter as Record<string, string>,
              samples: c.coding.tests.filter((t) => t.sample).map((t) => ({ input: t.input, output: t.output })),
              time_limit_ms: c.coding.time_limit_ms,
            }
          : null,
        sql: c.sql ? { setup: c.sql.setup } : null,
        marked: c.marked ? { word_limit: c.marked.word_limit, file_types: c.marked.file_types, max_seconds: c.marked.max_seconds } : null,
        typing: c.typing ? { passage: c.typing.passage, seconds: c.typing.seconds } : null,
        passage_id: s.passage_id,
      });
    }
    if (s.passage_id && passages.has(s.passage_id)) delivered.passages[s.passage_id] = passages.get(s.passage_id)!;
    ref.sections.push({ key: s.key, title: sec.title, marks: sec.marks, passage_id: s.passage_id, items: refItems });
    delivered.sections.push({ key: s.key, title: sec.title, marks: sec.marks, items });
  }
  return { ref, delivered };
}

/** Everything that must never reach a browser. Used by tests and as a last check before sending. */
export function leaksSecrets(delivered: DeliveredPaper, contents: ItemContent[]): string[] {
  const text = JSON.stringify(delivered);
  const out: string[] = [];
  for (const c of contents) {
    if (c.explanation && c.explanation.length > 20 && text.includes(c.explanation)) out.push('explanation');
    if (c.coding?.reference.code && text.includes(c.coding.reference.code)) out.push('reference code');
    for (const t of c.coding?.tests.filter((x) => !x.sample) || []) if (t.output.length > 3 && text.includes(JSON.stringify(t.output))) out.push('hidden test');
    if (c.sql?.reference && text.includes(c.sql.reference)) out.push('sql reference');
    if (c.marked?.rubric && c.marked.rubric.length > 20 && text.includes(c.marked.rubric)) out.push('marking rubric');
  }
  if (/"answer"\s*:/.test(text)) out.push('answer field');
  return out;
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

export interface SittingTimes {
  mode: 'scheduled' | 'window';
  opens_at: Date;
  closes_at: Date;
  lobby_minutes: number;
  duration_minutes: number;
  /** E8d: scheduled sittings only; no new starts this many minutes after the start (null = until the end). */
  late_entry_minutes?: number | null;
}

export function lobbyOpensAt(s: SittingTimes): Date {
  return new Date(s.opens_at.getTime() - s.lobby_minutes * 60_000);
}

/** Can the paper (still encrypted) be downloaded now? */
export function canPreload(s: SittingTimes, now: Date): string | null {
  if (now < lobbyOpensAt(s)) return `The lobby opens ${s.lobby_minutes} minutes before the start.`;
  if (now >= s.closes_at) return 'This exam has closed.';
  return null;
}

/** Can the key be released (the exam started) now? */
export function canStart(s: SittingTimes, now: Date): string | null {
  if (now < s.opens_at) return 'The exam has not started yet.';
  if (now >= s.closes_at) return 'This exam has closed.';
  if (s.mode === 'scheduled' && now.getTime() >= s.opens_at.getTime() + s.duration_minutes * 60_000) return 'The time for this exam is over.';
  if (s.mode === 'scheduled' && s.late_entry_minutes != null && now.getTime() > s.opens_at.getTime() + s.late_entry_minutes * 60_000) {
    return `Late entry closed ${s.late_entry_minutes} minutes after the start. Talk to the invigilator or the exam team.`;
  }
  return null;
}

/**
 * Scheduled: everyone ends at opens_at + duration (a late start loses time).
 * Window: start any time; you get the full duration, but never past closes_at.
 */
export function computeEndsAt(s: SittingTimes, startedAt: Date, extraMinutes = 0): Date {
  const extra = extraMinutes * 60_000;
  if (s.mode === 'scheduled') return new Date(s.opens_at.getTime() + s.duration_minutes * 60_000 + extra);
  return new Date(Math.min(startedAt.getTime() + s.duration_minutes * 60_000, s.closes_at.getTime()) + extra);
}

export const acceptsWrites = (endsAt: Date, now: Date) => now.getTime() <= endsAt.getTime() + GRACE_MS;

// ---------------------------------------------------------------------------
// Integrity events and strikes (L1)
// ---------------------------------------------------------------------------

export const EVENT_TYPES = [
  'focus_lost', 'fullscreen_exit', 'multi_screen', 'devtools', 'copy', 'paste', 'context_menu', 'offline', 'online', 'resume', 'print_screen', 'zoom',
  // L2: seen by the on-device AI or the browser, recorded for review (never a strike on their own)
  'no_face', 'multiple_faces', 'phone_detected', 'camera_off', 'screen_share_stopped', 'screen_not_monitor', 'side_cam_lost', 'voice',
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** Leaving the test counts as a strike; the rest are recorded as flags for review. */
export const STRIKE_TYPES: EventType[] = ['focus_lost', 'fullscreen_exit', 'multi_screen'];
/** One leave fires blur + visibility + fullscreen together: count it once. */
export const STRIKE_DEDUPE_MS = 2_000;

export function strikeCounts(level: 'L0' | 'L1' | 'L2' | 'L3' | 'L4', type: string, lastStrikeAt: Date | null, now: Date): boolean {
  if (level === 'L0' || !STRIKE_TYPES.includes(type as EventType)) return false;
  return !lastStrikeAt || now.getTime() - lastStrikeAt.getTime() >= STRIKE_DEDUPE_MS;
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

export interface SectionScore { key: string; title: string; score: number; max: number; attempted: number; correct: number; total: number }

/**
 * Objective questions are scored here; coding and SQL use `graded`
 * (fraction 0..1 of tests passed / result matched). Unanswered = 0 (no
 * negative marks). Wrong objective answers get the section's negative marks;
 * a partly right multiple choice (when allowed) gets a share of the marks.
 */
export function scoreAttempt(
  ref: PaperRef,
  keys: Map<string, ItemContent>,
  answers: Map<string, unknown>,
  graded: Map<string, number>,
  opts: { partialMulti: boolean }
): { score: number; max: number; sections: SectionScore[]; items: ItemScore[] } {
  let score = 0;
  let max = 0;
  const sections: SectionScore[] = [];
  const items: ItemScore[] = [];
  for (const s of ref.sections) {
    const sec: SectionScore = { key: s.key, title: s.title, score: 0, max: 0, attempted: 0, correct: 0, total: s.items.length };
    for (const it of s.items) {
      sec.max += s.marks.correct;
      const content = keys.get(`${it.item_id}@${it.version}`);
      const resp = answers.get(it.item_id);
      const answered = !isBlank(resp);
      if (answered) sec.attempted++;
      let fraction: number | null;
      // Run (coding, SQL) or marked by people (written, file, audio): the fraction comes from outside.
      const external = it.kind === 'coding' || it.kind === 'sql' || MARKED_KINDS.includes(it.kind);
      const noNegative = external || it.kind === 'typing';
      if (external) fraction = graded.get(it.item_id) ?? 0;
      else fraction = answered && content ? scoreObjective(content, resp, { partialMulti: opts.partialMulti }) : 0;
      const f = fraction ?? 0;
      if (f >= 1) sec.correct++;
      const got = f > 0 ? s.marks.correct * f : answered && !noNegative ? s.marks.wrong : 0;
      sec.score += got;
      items.push({ item_id: it.item_id, version: it.version, section: s.key, score: got, max: s.marks.correct, correct: f >= 1, attempted: answered });
    }
    sec.score = Math.round(sec.score * 100) / 100;
    score += sec.score;
    max += sec.max;
    sections.push(sec);
  }
  return { score: Math.round(score * 100) / 100, max, sections, items };
}

/** E8d: one item's result (for topic scores). */
export interface ItemScore { item_id: string; version: number; section: string; score: number; max: number; correct: boolean; attempted: boolean }
export interface TopicScore { section: string; key: string; score: number; max: number; correct: number; total: number; attempted: number }

/** E8d: scores per (section, topic): the "domains" a cut-off can use (e.g. coding, python_ai, web). */
export function topicScores(items: ItemScore[], topicOf: Map<string, string>): TopicScore[] {
  const out = new Map<string, TopicScore>();
  for (const it of items) {
    const key = topicOf.get(`${it.item_id}@${it.version}`) ?? 'unknown';
    const id = `${it.section}\u0000${key}`;
    const t = out.get(id) ?? { section: it.section, key, score: 0, max: 0, correct: 0, total: 0, attempted: 0 };
    t.score += it.score;
    t.max += it.max;
    t.total++;
    if (it.correct) t.correct++;
    if (it.attempted) t.attempted++;
    out.set(id, t);
  }
  return [...out.values()].map((t) => ({ ...t, score: Math.round(t.score * 100) / 100 }));
}

export function isBlank(r: unknown): boolean {
  if (r === null || r === undefined) return true;
  if (typeof r === 'string') return r.trim() === '';
  if (Array.isArray(r)) return r.length === 0;
  if (typeof r === 'object') {
    const o = r as { code?: unknown; query?: unknown };
    if ('code' in o) return !String(o.code ?? '').trim();
    if ('query' in o) return !String(o.query ?? '').trim();
  }
  return false;
}

/** Receipt: a hash of every final answer, so a candidate can prove what they submitted. */
export function receiptHash(attemptId: string, submittedAt: Date, answers: Array<{ item_id: string; response: unknown }>): string {
  const sorted = [...answers].sort((a, b) => a.item_id.localeCompare(b.item_id));
  return sha256(canonicalJson({ attempt: attemptId, at: submittedAt.toISOString(), answers: sorted }));
}

// ---------------------------------------------------------------------------
// Judge output comparison (same rule as the main site's runner)
// ---------------------------------------------------------------------------

export function normalizeOutput(s: string): string {
  return String(s ?? '').replace(/\r\n/g, '\n').split('\n').map((l) => l.trimEnd()).join('\n').trim();
}

export const outputMatches = (got: string, expected: string) => normalizeOutput(got) === normalizeOutput(expected);

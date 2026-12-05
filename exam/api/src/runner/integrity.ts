/**
 * TiEEdu Exam E4c: integrity rating and review rules (TIEEDU_EXAM_PORTAL_PLAN.md §7.4, §5).
 * Pure: no I/O.
 *
 * The rating only decides WHO LOOKS at an attempt, never the outcome:
 *   green  → released normally;
 *   amber  → one reviewer looks (clearing needs one person);
 *   red    → two reviewers must look.
 * Marking an attempt INVALID always needs two different people to agree. If
 * two reviewers disagree, a Proctor Lead (a third person) decides. The
 * candidate can appeal an invalid decision once; a person who did not vote
 * on it decides the appeal.
 */

export type Rating = 'green' | 'amber' | 'red';
export interface Signal { code: string; label: string; points: number; evidence?: Record<string, unknown> }

export const AMBER_AT = 3;
export const RED_AT = 8;

/** Points per recorded event (only events a proctor did NOT dismiss live), with a cap per type. */
export const EVENT_POINTS: Record<string, { each: number; cap: number; label: string }> = {
  phone_detected: { each: 4, cap: 8, label: 'A phone was seen on camera' },
  multiple_faces: { each: 4, cap: 8, label: 'More than one face on camera' },
  no_face: { each: 1, cap: 4, label: 'No face on camera' },
  voice: { each: 1, cap: 3, label: 'Sustained talking or loud sound' },
  camera_off: { each: 3, cap: 6, label: 'Camera turned off' },
  screen_share_stopped: { each: 3, cap: 6, label: 'Screen sharing stopped' },
  screen_not_monitor: { each: 3, cap: 6, label: 'Shared a window instead of the screen' },
  side_cam_lost: { each: 2, cap: 4, label: 'Phone side camera lost' },
  devtools: { each: 3, cap: 6, label: 'Developer tools seemed open' },
  paste: { each: 1, cap: 3, label: 'Pasted text' },
  print_screen: { each: 2, cap: 4, label: 'Print Screen pressed' },
  invigilator_incident: { each: 5, cap: 10, label: 'Incident written down by the invigilator' },
  text_jump: { each: 3, cap: 9, label: 'Large blocks of text appeared at once (faster than typing)' },
};

export interface IntegrityInput {
  submitReason: string | null;
  strikes: number;
  events: Record<string, number>;
  proctorWarnings: number;
  durationMs: number;
  usedMs: number | null;
  scorePct: number | null;
  pairs: Array<{ kind: 'answers' | 'code' | 'ip'; otherExamId: string; detail: Record<string, unknown> }>;
}

export function rate(i: IntegrityInput): { rating: Rating; points: number; signals: Signal[] } {
  const s: Signal[] = [];
  if (i.submitReason === 'terminated') s.push({ code: 'terminated', label: 'Ended by the proctoring team (two people agreed)', points: RED_AT + 4 });
  if (i.submitReason === 'strike_limit') s.push({ code: 'strike_limit', label: 'Submitted automatically at the warning limit', points: RED_AT });
  if (i.strikes > 0) s.push({ code: 'strikes', label: `${i.strikes} warning(s) for leaving the exam`, points: 2 * i.strikes, evidence: { strikes: i.strikes } });
  for (const [type, n] of Object.entries(i.events)) {
    const rule = EVENT_POINTS[type];
    if (!rule || n <= 0) continue;
    s.push({ code: `event:${type}`, label: `${rule.label} (${n}×)`, points: Math.min(rule.cap, rule.each * n), evidence: { type, count: n } });
  }
  if (i.proctorWarnings > 0) s.push({ code: 'proctor_warnings', label: `${i.proctorWarnings} warning(s) from a live proctor`, points: 2 * i.proctorWarnings });
  for (const p of i.pairs) {
    if (p.kind === 'answers') s.push({ code: 'pair:answers', label: `Several identical unusual wrong answers with ${p.otherExamId}`, points: 5, evidence: { other: p.otherExamId, ...p.detail } });
    if (p.kind === 'code') s.push({ code: 'pair:code', label: `Code almost the same as ${p.otherExamId}`, points: 6, evidence: { other: p.otherExamId, ...p.detail } });
  }
  // The same network address is a hint only (hostels, homes): one signal, whatever the number of others.
  const ips = i.pairs.filter((p) => p.kind === 'ip');
  if (ips.length) s.push({ code: 'pair:ip', label: `Same network address as ${ips.map((p) => p.otherExamId).join(', ')}`, points: 2, evidence: { others: ips.map((p) => p.otherExamId), ...ips[0].detail } });
  if (i.usedMs !== null && i.scorePct !== null && i.durationMs > 0 && i.usedMs < 0.25 * i.durationMs && i.scorePct >= 80) {
    s.push({ code: 'fast_high', label: `Scored ${Math.round(i.scorePct)}% using ${Math.round((100 * i.usedMs) / i.durationMs)}% of the time`, points: 3 });
  }
  const points = Math.round(s.reduce((n, x) => n + x.points, 0) * 10) / 10;
  return { rating: points >= RED_AT ? 'red' : points >= AMBER_AT ? 'amber' : 'green', points, signals: s };
}

// ---------------------------------------------------------------------------
// Pair checks after the exam
// ---------------------------------------------------------------------------

/** Pairs sharing several identical UNUSUAL wrong answers (at least 4, and half of the smaller one's wrong answers). */
export const SHARED_WRONG_MIN = 4;
export const SHARED_WRONG_SHARE = 0.5;

export function sharedWrong(a: Map<string, string>, b: Map<string, string>): { same: number; share: number } {
  let same = 0;
  for (const [item, resp] of a) if (b.get(item) === resp) same++;
  const smaller = Math.min(a.size, b.size);
  return { same, share: smaller ? same / smaller : 0 };
}
export const isAnswerPair = (r: { same: number; share: number }) => r.same >= SHARED_WRONG_MIN && r.share >= SHARED_WRONG_SHARE;

/**
 * Code fingerprint: comments and spacing removed, names replaced by "v", then
 * 5-token shingles. Renaming variables or reformatting does not hide a copy.
 */
const KEYWORDS = new Set('if else for while do return int long float double char bool boolean void string str def class public private static new import from include using namespace std print printf cout cin input range len in and or not true false True False None null auto const let var function'.split(' '));
export function codeShingles(code: string): Set<string> {
  const clean = code.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ').replace(/#[^\n]*/g, ' ');
  const toks = (clean.match(/[A-Za-z_]\w*|\d+|\S/g) || []).map((t) => (/^[A-Za-z_]/.test(t) && !KEYWORDS.has(t) ? 'v' : t));
  const out = new Set<string>();
  for (let i = 0; i + 5 <= toks.length; i++) out.add(toks.slice(i, i + 5).join(' '));
  return out;
}
/** Short programs are not compared: everyone writes the same few lines for a simple task. */
export const CODE_MIN_SHINGLES = 40;
export const CODE_SIMILAR_AT = 0.85;
export function codeSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size < CODE_MIN_SHINGLES || b.size < CODE_MIN_SHINGLES) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

// ---------------------------------------------------------------------------
// Review outcome
// ---------------------------------------------------------------------------

export interface Vote { staffId: string; vote: 'clear' | 'invalid'; escalation: boolean }
export type Outcome = 'needs_review' | 'needs_second' | 'escalated' | 'cleared' | 'invalid';

export function outcome(rating: Rating, votes: Vote[]): Outcome {
  const esc = votes.find((v) => v.escalation);
  if (esc) return esc.vote === 'clear' ? 'cleared' : 'invalid';
  const regular = votes.filter((v) => !v.escalation);
  if (rating === 'green' && regular.length === 0) return 'cleared';
  if (regular.length === 0) return 'needs_review';
  if (regular.length === 1) {
    if (rating === 'amber' && regular[0].vote === 'clear') return 'cleared';
    return 'needs_second';
  }
  const [a, b] = regular;
  if (a.vote === b.vote) return a.vote === 'clear' ? 'cleared' : 'invalid';
  return 'escalated';
}

/** Can this person vote now? Never twice, never as the escalation if they already voted. */
export function canVote(votes: Vote[], staffId: string, isLead: boolean, state: Outcome): { ok: boolean; escalation: boolean; why?: string } {
  if (state === 'cleared' || state === 'invalid') return { ok: false, escalation: false, why: 'This review is finished.' };
  if (votes.some((v) => v.staffId === staffId)) return { ok: false, escalation: false, why: 'You have already reviewed this attempt; a different person must take the next step.' };
  if (state === 'escalated') return isLead ? { ok: true, escalation: true } : { ok: false, escalation: false, why: 'The two reviewers disagreed: a Proctor Lead decides.' };
  return { ok: true, escalation: false };
}

export const APPEAL_DAYS = 14;
export const RETENTION_DAYS = 90;
export const AFTER_APPEAL_DAYS = 30;

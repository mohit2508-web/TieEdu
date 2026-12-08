/**
 * AIQ India 2027 — the rules, with no database (AIQ_INDIA_2026_PLAN.md).
 *
 * Everything here is pure so the test suite can pin the dates, the scoring and
 * the ranking without a server. The store (store.ts) and the routes only move
 * rows in and out of these functions.
 */

export const AIQ = {
  id: 'aiq-2026',
  name: 'AIQ India 2027',
  registration_opens: '2026-11-26T00:00:00+05:30',
  registration_closes: '2027-01-01T13:00:00+05:30',
  daily_from: '2026-11-26',
  daily_to: '2026-12-31',
  test_opens: '2027-01-01T11:00:00+05:30',
  last_start: '2027-01-01T13:35:00+05:30',
  test_closes: '2027-01-01T14:00:00+05:30',
  questions: 25,
  minutes: 25,
  points_each: 8,
  practice_questions: 10,
} as const;

export const MAX_SCORE = AIQ.questions * AIQ.points_each;

/**
 * A submit carries the student's full answer list, so an answer whose own save
 * was still on the way (slow network, a retry) is not lost when the submit
 * overtakes it. Accepted only up to this long after the deadline.
 */
export const SUBMIT_GRACE_MS = 10_000;

/**
 * The answers from a submit that should be written: valid indexes and options,
 * different from what is stored. Null when the list is missing or malformed.
 */
export function lateAnswers(sent: unknown, stored: (number | null)[], optionCounts: number[]): { index: number; choice: number | null }[] | null {
  if (!Array.isArray(sent) || sent.length !== stored.length) return null;
  const out: { index: number; choice: number | null }[] = [];
  for (let i = 0; i < sent.length; i++) {
    const raw = sent[i];
    const c = raw === null || raw === undefined ? null : Number(raw);
    if (c !== null && (!Number.isInteger(c) || c < 0 || c >= optionCounts[i])) return null;
    // Never clear a stored answer from the submit list; only fill or change.
    if (c !== null && c !== stored[i]) out.push({ index: i, choice: c });
  }
  return out;
}

/**
 * The AIQ Scale (AIQ_NEXT_LEVEL_PLAN.md §1.1): a name for every score, so a
 * student shares "I'm an AI Thinker", not just a number. Fixed cut-offs, not
 * percentiles, so they can be shown before the results. The frontend keeps the
 * same table in lib/aiqScale.ts; change both together.
 */
export const AIQ_BANDS = [
  { id: 'explorer', name: 'AI Explorer', min: 0, line: 'You have started the journey' },
  { id: 'builder', name: 'AI Builder', min: 80, line: 'You know how AI works' },
  { id: 'thinker', name: 'AI Thinker', min: 120, line: 'You use AI with judgement' },
  { id: 'pioneer', name: 'AI Pioneer', min: 160, line: 'You are ahead of most of India' },
  { id: 'visionary', name: 'AI Visionary', min: 192, line: 'Near perfect' },
] as const;
export type AiqBand = (typeof AIQ_BANDS)[number];

export function bandOf(score: number): AiqBand {
  const s = Number.isFinite(score) ? score : 0;
  let band: AiqBand = AIQ_BANDS[0];
  for (const b of AIQ_BANDS) if (s >= b.min) band = b;
  return band;
}

export const TRACKS = ['junior', 'senior', 'college'] as const;
export type Track = (typeof TRACKS)[number];
export const TRACK_LABEL: Record<Track, string> = {
  junior: 'Junior · Class 8–10',
  senior: 'Senior · Class 11–12',
  college: 'College · UG/PG',
};
export const isTrack = (t: unknown): t is Track => TRACKS.includes(t as Track);
/** School tracks are for under-18s: a parent must consent. */
export const isMinorTrack = (t: Track) => t !== 'college';

export const GRADES: Record<Track, string[]> = {
  junior: ['Class 8', 'Class 9', 'Class 10'],
  senior: ['Class 11', 'Class 12'],
  college: ['1st year', '2nd year', '3rd year', '4th year', '5th year', 'PG', 'Graduated'],
};

export const STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
  'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Outside India',
];

// ---------------------------------------------------------------------------
// Settings and phase
// ---------------------------------------------------------------------------

export type Switch = 'auto' | 'on' | 'off';

export interface AiqSettings {
  registration: Switch;
  test: Switch;
  results_published: boolean;
  /** Staff who may take the test outside the window (dry run). Lower-case emails. */
  dry_run_emails: string[];
  /** Reminder emails (AIQ_NEXT_LEVEL_PLAN.md §2.3). Off until the owner says go. */
  emails: 'on' | 'off';
  /** Test day war room (§3.4): minutes added to the last start and the close. 0–60. */
  extend_minutes: number;
  /** Test day war room: no new starts for now; running tests carry on. */
  starts_paused: boolean;
  /** One line shown to every student on the AIQ pages; null for none. */
  banner: { text: string; level: 'info' | 'warn' } | null;
}

export const DEFAULT_SETTINGS: AiqSettings = {
  registration: 'auto', test: 'auto', results_published: false, dry_run_emails: [], emails: 'off',
  extend_minutes: 0, starts_paused: false, banner: null,
};

const asSwitch = (v: unknown): Switch => (v === 'on' || v === 'off' ? v : 'auto');

export function readSettings(db: any): AiqSettings {
  const s = db?.settings?.aiq || {};
  return {
    registration: asSwitch(s.registration),
    test: asSwitch(s.test),
    results_published: s.results_published === true,
    dry_run_emails: Array.isArray(s.dry_run_emails)
      ? s.dry_run_emails.map((e: unknown) => String(e).trim().toLowerCase()).filter(Boolean)
      : [],
    emails: s.emails === 'on' ? 'on' : 'off',
    extend_minutes: clampMinutes(s.extend_minutes, 60),
    starts_paused: s.starts_paused === true,
    banner: readBanner(s.banner),
  };
}

export const clampMinutes = (v: unknown, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0;
};

export function readBanner(v: any): AiqSettings['banner'] {
  const text = String(v?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 240);
  if (!text) return null;
  return { text, level: v?.level === 'warn' ? 'warn' : 'info' };
}

const ms = (iso: string) => new Date(iso).getTime();

export function registrationOpen(s: AiqSettings, now = Date.now()): boolean {
  if (s.registration === 'off') return false;
  if (s.registration === 'on') return true;
  return now >= ms(AIQ.registration_opens) && now < ms(AIQ.registration_closes);
}

/** Whether a NEW attempt may start now (resuming an open one is separate). */
/** Last start and close, moved by the war-room extension. */
export const lastStartMs = (s: AiqSettings) => ms(AIQ.last_start) + s.extend_minutes * 60_000;
export const testClosesMs = (s: AiqSettings) => ms(AIQ.test_closes) + s.extend_minutes * 60_000;

export function testStartOpen(s: AiqSettings, now = Date.now()): boolean {
  if (s.test === 'off') return false;
  if (s.test === 'on') return true;
  return now >= ms(AIQ.test_opens) && now <= lastStartMs(s);
}

export type Phase = 'before' | 'registration' | 'test_live' | 'scoring' | 'results';

export function phaseOf(s: AiqSettings, now = Date.now()): Phase {
  if (s.results_published) return 'results';
  if (testStartOpen(s, now) || (s.test !== 'off' && now >= ms(AIQ.test_opens) && now < testClosesMs(s))) return 'test_live';
  if (now >= testClosesMs(s)) return 'scoring';
  if (registrationOpen(s, now)) return 'registration';
  return 'before';
}

/** "2026-11-26" in IST. */
export const istDay = (now = Date.now()) => new Date(now + 330 * 60 * 1000).toISOString().slice(0, 10);

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Indian mobile → 10 digits starting 6–9, else null. Accepts +91 / 91 / 0 prefixes and spaces. */
export function normalizePhone(raw: unknown): string | null {
  let d = String(raw ?? '').replace(/[^\d]/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

export interface RegistrationInput {
  track: Track;
  grade: string;
  phone: string;
  institution_code: string | null;
  institution_name: string;
  state: string;
  city: string;
  referred_by_code: string | null;
  source: string;
  consent_contact: boolean;
  show_name: boolean;
  parent_name: string;
  parent_email: string;
  parent_consent: boolean;
}

const clean = (v: unknown, max = 120) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
export const cleanCode = (v: unknown) => String(v ?? '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);

export function validateRegistration(body: any): { ok: true; value: RegistrationInput } | { ok: false; error: string } {
  const track = body?.track;
  if (!isTrack(track)) return { ok: false, error: 'Please choose your track.' };
  const grade = clean(body?.grade, 20);
  if (!GRADES[track].includes(grade)) return { ok: false, error: 'Please choose your class or year.' };
  const phone = normalizePhone(body?.phone);
  if (!phone) return { ok: false, error: 'Please enter a valid 10-digit Indian mobile number.' };
  const institution_name = clean(body?.institution_name, 160);
  if (institution_name.length < 3) return { ok: false, error: 'Please enter your school, college or institute name.' };
  const state = clean(body?.state, 60);
  if (!STATES.includes(state)) return { ok: false, error: 'Please choose your state.' };
  const city = clean(body?.city, 60);
  if (city.length < 2) return { ok: false, error: 'Please enter your city.' };
  const minor = isMinorTrack(track);
  const parent_name = minor ? clean(body?.parent_name, 80) : '';
  const parent_email = minor ? clean(body?.parent_email, 120).toLowerCase() : '';
  const parent_consent = minor ? body?.parent_consent === true : false;
  if (minor) {
    if (parent_name.length < 2) return { ok: false, error: "Please enter your parent's or guardian's name." };
    if (!EMAIL_RE.test(parent_email)) return { ok: false, error: "Please enter your parent's or guardian's email." };
    if (!parent_consent) return { ok: false, error: 'A parent or guardian must agree before a school student can take part.' };
  }
  const inst = cleanCode(body?.institution_code);
  const ref = cleanCode(body?.ref);
  return {
    ok: true,
    value: {
      track,
      grade,
      phone,
      institution_code: inst || null,
      institution_name,
      state,
      city,
      referred_by_code: ref || null,
      source: clean(body?.source, 40).toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'direct',
      consent_contact: body?.consent_contact === true,
      show_name: body?.show_name !== false,
      parent_name,
      parent_email,
      parent_consent,
    },
  };
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** A short shareable code ("AIQ-7KQ2MX"). `rand` is injectable for tests. */
export function newRefCode(rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)];
  return `AIQ-${s}`;
}

/** What a public board shows: minors as "Riya S.", adults full name unless hidden. */
export function displayName(name: string, track: Track, showName: boolean): string {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'AIQ player';
  const first = parts[0];
  const initial = parts.length > 1 ? ` ${parts[parts.length - 1][0].toUpperCase()}.` : '';
  if (isMinorTrack(track)) return `${first}${initial}`;
  if (!showName) return `${first[0].toUpperCase()}. ${parts.length > 1 ? parts[parts.length - 1][0].toUpperCase() + '.' : ''}`.trim();
  return parts.join(' ');
}

/**
 * Who a shared invite link names in its link preview: an adult's first name,
 * and only when they show their name publicly. Minors are never named.
 */
export function inviterFirstName(name: string, track: Track, showName: boolean): string | null {
  if (isMinorTrack(track) || !showName) return null;
  const first = String(name || '').trim().split(/\s+/)[0] || '';
  const clean = first.replace(/[^\p{L}\p{M}'.-]/gu, '').slice(0, 20);
  return clean || null;
}

// ---------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------

export type QuestionKind = 'test' | 'practice' | 'daily' | 'warmup';
export const QUESTION_KINDS: QuestionKind[] = ['test', 'practice', 'daily', 'warmup'];
export const TOPICS = ['basics', 'daily_life', 'prompting', 'ethics', 'news'] as const;

export interface Question {
  id: string;
  /** A track, or 'all' for a question every track gets. */
  track: Track | 'all';
  kind: QuestionKind;
  topic: string;
  text: string;
  options: string[];
  answer: number;
  explanation: string;
  image_url: string;
  /** Daily questions only: the IST day it runs. */
  day: string | null;
  active: boolean;
}

export function validateQuestion(q: any): { ok: true; value: Omit<Question, 'id' | 'active'> } | { ok: false; error: string } {
  const track = q?.track === 'all' ? 'all' : q?.track;
  if (track !== 'all' && !isTrack(track)) return { ok: false, error: 'track must be junior, senior, college or all' };
  const kind = q?.kind;
  if (!QUESTION_KINDS.includes(kind)) return { ok: false, error: 'kind must be test, practice, daily or warmup' };
  const text = String(q?.text ?? '').trim();
  if (text.length < 5) return { ok: false, error: 'text is too short' };
  const options = Array.isArray(q?.options) ? q.options.map((o: unknown) => String(o ?? '').trim()) : [];
  if (options.length < 2 || options.length > 6 || options.some((o: string) => !o)) return { ok: false, error: 'options must be 2 to 6 non-empty strings' };
  if (new Set(options.map((o: string) => o.toLowerCase())).size !== options.length) return { ok: false, error: 'options must be different' };
  const answer = Number(q?.answer);
  if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) return { ok: false, error: 'answer must be the index of the right option' };
  let day: string | null = null;
  if (kind === 'daily') {
    day = String(q?.day ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: false, error: 'a daily question needs day as YYYY-MM-DD' };
  }
  return {
    ok: true,
    value: {
      track,
      kind,
      topic: String(q?.topic ?? 'basics').trim().toLowerCase().slice(0, 30) || 'basics',
      text: text.slice(0, 2000),
      options: options.map((o: string) => o.slice(0, 400)),
      answer,
      explanation: String(q?.explanation ?? '').trim().slice(0, 2000),
      image_url: String(q?.image_url ?? '').trim().slice(0, 500),
      day,
    },
  };
}

/** Deterministic 32-bit hash → PRNG, so a resumed attempt sees the same order. */
function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededRandom(seed: string): () => number {
  let a = hash32(seed) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: T[], rand: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Questions a track may draw: its own plus 'all'. */
export const bankFor = (bank: Question[], track: Track, kind: QuestionKind) =>
  bank.filter((q) => q.active && q.kind === kind && (q.track === track || q.track === 'all'));

export interface Paper {
  question_ids: string[];
  /** option_orders[i][shown] = original option index. */
  option_orders: number[][];
}

/**
 * The paper a student sits: `n` questions drawn from the bank, spread across
 * topics as evenly as the bank allows, each with its options shuffled.
 */
export function buildPaper(bank: Question[], seed: string, n: number): Paper {
  const rand = seededRandom(seed);
  const byTopic = new Map<string, Question[]>();
  for (const q of shuffle(bank, rand)) {
    const list = byTopic.get(q.topic) || [];
    list.push(q);
    byTopic.set(q.topic, list);
  }
  const topics = shuffle([...byTopic.keys()].sort(), rand);
  const picked: Question[] = [];
  while (picked.length < n && topics.some((t) => (byTopic.get(t) || []).length)) {
    for (const t of topics) {
      const list = byTopic.get(t)!;
      if (list.length && picked.length < n) picked.push(list.shift()!);
    }
  }
  const ordered = shuffle(picked, rand);
  return {
    question_ids: ordered.map((q) => q.id),
    option_orders: ordered.map((q) => shuffle(q.options.map((_, i) => i), rand)),
  };
}

/** A question as the student sees it: shuffled options, no answer. */
export function presentQuestion(q: Question, order: number[]) {
  return { id: q.id, topic: q.topic, text: q.text, image_url: q.image_url || null, options: order.map((i) => q.options[i]) };
}

export interface Scored {
  correct: number;
  score: number;
  correct_last10: number;
  /** Per question: shown choice, whether right. */
  marks: { choice: number | null; correct: boolean }[];
}

/** `answers[i]` is the SHOWN option index the student picked (null = skipped). */
export function scorePaper(paper: Paper, answers: (number | null)[], byId: Map<string, Question>): Scored {
  const marks = paper.question_ids.map((id, i) => {
    const q = byId.get(id);
    const shown = answers[i];
    const original = shown === null || shown === undefined ? null : paper.option_orders[i]?.[shown];
    return { choice: shown ?? null, correct: !!q && original !== null && original !== undefined && original === q.answer };
  });
  const correct = marks.filter((m) => m.correct).length;
  const last = marks.slice(-10);
  return { correct, score: correct * AIQ.points_each, correct_last10: last.filter((m) => m.correct).length, marks };
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

export interface RankInput {
  user_id: string;
  score: number;
  time_ms: number;
  correct_last10: number;
  state: string;
  institution_key: string;
}

export interface RankOutput {
  rank_national: number;
  rank_state: number;
  rank_institution: number;
  /** Share of the track this student scored at or above, 0–100. */
  percentile: number;
  badge: Badge;
}

export type Badge = 'elite' | 'star' | 'certified';

const better = (a: RankInput, b: RankInput) =>
  b.score - a.score || a.time_ms - b.time_ms || b.correct_last10 - a.correct_last10;

/** Standard competition ranking: equal on all three keys share a rank (1, 2, 2, 4). */
function rankWithin(rows: RankInput[]): Map<string, number> {
  const sorted = rows.slice().sort(better);
  const out = new Map<string, number>();
  sorted.forEach((r, i) => {
    const prev = sorted[i - 1];
    out.set(r.user_id, prev && better(prev, r) === 0 ? out.get(prev.user_id)! : i + 1);
  });
  return out;
}

function groupBy<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    const list = m.get(k) || [];
    list.push(r);
    m.set(k, list);
  }
  return m;
}

/** Rank ONE track. Badges: top 1% elite, top 10% star, everyone else certified. */
export function rankTrack(rows: RankInput[]): Map<string, RankOutput> {
  const n = rows.length;
  const national = rankWithin(rows);
  const state = new Map<string, number>();
  for (const list of groupBy(rows, (r) => r.state).values()) for (const [k, v] of rankWithin(list)) state.set(k, v);
  const inst = new Map<string, number>();
  for (const list of groupBy(rows, (r) => r.institution_key).values()) for (const [k, v] of rankWithin(list)) inst.set(k, v);
  const out = new Map<string, RankOutput>();
  for (const r of rows) {
    const rank = national.get(r.user_id)!;
    const percentile = n ? Math.round(((n - rank + 1) / n) * 1000) / 10 : 0;
    const badge: Badge = rank <= Math.max(1, Math.ceil(n * 0.01)) ? 'elite' : rank <= Math.max(1, Math.ceil(n * 0.1)) ? 'star' : 'certified';
    out.set(r.user_id, { rank_national: rank, rank_state: state.get(r.user_id)!, rank_institution: inst.get(r.user_id)!, percentile, badge });
  }
  return out;
}

/** Institution key for grouping: the tracking code when present, else the typed name normalised. */
export const institutionKey = (code: string | null, name: string) =>
  code ? `code:${code}` : `name:${String(name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;

// ---------------------------------------------------------------------------
// Daily question streak
// ---------------------------------------------------------------------------

/** Consecutive answered days ending today (or yesterday, if today is not answered yet). */
export function streakOf(days: string[], today: string): number {
  const set = new Set(days);
  let d = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export const STREAK_BADGE_DAYS = 7;
export const SQUAD_BADGE_FRIENDS = 5;
export const EARLY_BIRD_UNTIL = '2026-12-02T23:59:59+05:30';

// ---------------------------------------------------------------------------
// Phase 2 (AIQ_NEXT_LEVEL_PLAN.md): daily streak freeze, calendar, warm-ups,
// ambassadors and the reminder-email schedule.
// ---------------------------------------------------------------------------

/**
 * Streak with a freeze: one missed day in any 7-day stretch is forgiven, so a
 * single slip does not wipe out a long streak. Missed days do not add to the
 * count. Today not answered yet is not a miss.
 */
export function streakWithFreeze(days: string[], today: string, from: string = AIQ.daily_from): { streak: number; frozen: string[] } {
  const set = new Set(days);
  let d = set.has(today) ? today : addDays(today, -1);
  let streak = 0;
  const frozen: string[] = [];
  while (d >= from) {
    if (set.has(d)) { streak++; d = addDays(d, -1); continue; }
    const last = frozen[frozen.length - 1];
    // A freeze needs answered days on both sides, and the last freeze a week away.
    if (streak > 0 && set.has(addDays(d, -1)) && (!last || last >= addDays(d, 7))) {
      frozen.push(d);
      d = addDays(d, -1);
      continue;
    }
    break;
  }
  return { streak, frozen };
}

export type DayState = 'right' | 'wrong' | 'missed' | 'frozen' | 'today' | 'upcoming';

/** One dot per daily-question day, for the dashboard calendar. */
export function dailyCalendar(answers: { day: string; correct: boolean }[], today: string, frozen: string[] = []): { day: string; state: DayState }[] {
  const by = new Map(answers.map((a) => [a.day, a.correct]));
  const fz = new Set(frozen);
  const out: { day: string; state: DayState }[] = [];
  for (let d: string = AIQ.daily_from; d <= AIQ.daily_to; d = addDays(d, 1)) {
    let state: DayState;
    if (by.has(d)) state = by.get(d) ? 'right' : 'wrong';
    else if (d > today) state = 'upcoming';
    else if (d === today) state = 'today';
    else state = fz.has(d) ? 'frozen' : 'missed';
    out.push({ day: d, state });
  }
  return out;
}

/** Warm-up Sundays (§2.2): a 10-question, 10-minute mini test, 7–9 pm IST. */
export const WARMUP = { questions: 10, minutes: 10, points_each: 10 } as const;
export const WARMUP_ROUNDS = [
  { id: 'w1', label: 'Warm-up 1', opens: '2026-12-13T19:00:00+05:30', closes: '2026-12-13T21:00:00+05:30' },
  { id: 'w2', label: 'Warm-up 2', opens: '2026-12-20T19:00:00+05:30', closes: '2026-12-20T21:00:00+05:30' },
  { id: 'w3', label: 'Warm-up 3', opens: '2026-12-27T19:00:00+05:30', closes: '2026-12-27T21:00:00+05:30' },
] as const;
export type WarmupRound = (typeof WARMUP_ROUNDS)[number];
export const WARMUP_TOPPER_RANK = 10;

export const warmupRound = (id: unknown): WarmupRound | null => WARMUP_ROUNDS.find((r) => r.id === id) || null;

export function warmupStatus(r: WarmupRound, now = Date.now()): 'upcoming' | 'live' | 'closed' {
  if (now < ms(r.opens)) return 'upcoming';
  return now < ms(r.closes) ? 'live' : 'closed';
}

/** The round open right now, if any. */
export const liveWarmup = (now = Date.now()): WarmupRound | null => WARMUP_ROUNDS.find((r) => warmupStatus(r, now) === 'live') || null;

/**
 * Campus Ambassadors (§2.4): friends count only when they are active (answered
 * 3+ daily questions, finished a warm-up or took the test), so sign-ups made
 * just to farm the title earn nothing.
 */
export const AMBASSADOR_MIN_FRIENDS = 10;
export const ACTIVE_FRIEND_DAILY = 3;

/**
 * Reminder emails (§2.3). Each kind goes to a student at most once, only while
 * its window is open. `welcome` and `parent` follow registration and only reach
 * students who registered in the last 48 hours, so switching emails on late
 * does not send a stale welcome.
 */
export type EmailKind = 'welcome' | 'parent' | 'd7' | 'd1' | 't15' | 'nonstarter' | 'results' | 'results_parent';
export const EMAIL_WINDOWS: Record<Exclude<EmailKind, 'results' | 'results_parent'>, { from: string; to: string }> = {
  welcome: { from: AIQ.registration_opens, to: AIQ.registration_closes },
  parent: { from: AIQ.registration_opens, to: AIQ.registration_closes },
  // "Five days to go", on the morning of the last warm-up.
  d7: { from: '2026-12-27T10:00:00+05:30', to: '2026-12-28T10:00:00+05:30' },
  d1: { from: '2026-12-31T18:00:00+05:30', to: '2027-01-01T09:00:00+05:30' },
  t15: { from: '2027-01-01T10:45:00+05:30', to: '2027-01-01T11:30:00+05:30' },
  nonstarter: { from: '2027-01-01T12:30:00+05:30', to: '2027-01-01T13:15:00+05:30' },
};
export const WELCOME_FRESH_MS = 48 * 60 * 60 * 1000;

/** Kinds whose window is open now. `results` is open once results are published, until 8 Jan. */
export function dueEmailKinds(s: AiqSettings, now = Date.now()): EmailKind[] {
  if (s.emails !== 'on') return [];
  const out: EmailKind[] = [];
  for (const [k, w] of Object.entries(EMAIL_WINDOWS) as [EmailKind, { from: string; to: string }][]) {
    if (now >= ms(w.from) && now < ms(w.to)) out.push(k);
  }
  if (s.results_published && now < ms('2027-01-08T23:59:00+05:30')) out.push('results', 'results_parent');
  return out;
}

// ---------------------------------------------------------------------------
// Phase 3 (AIQ_NEXT_LEVEL_PLAN.md): extra time and integrity flags
// ---------------------------------------------------------------------------

/** Extra minutes an admin may grant one student (accessibility, §3.6). */
export const MAX_EXTRA_MINUTES = 30;

/** Seconds for one question: the student's whole time split evenly (60 s without extra time). */
export const perQuestionSeconds = (totalMs: number, questions: number) => Math.max(30, Math.floor(totalMs / 1000 / Math.max(1, questions)));

export interface FlagInput {
  user_id: string;
  /** Institution key + track: only students in the same group are compared. */
  group: string;
  started_at: string;
  correct: number;
  total: number;
  time_ms: number;
  tab_switches: number;
  /** question id -> ORIGINAL option index chosen (shuffles undone), or null. */
  choices: Record<string, number | null>;
  /** question id -> right original index. */
  key: Record<string, number>;
}

export const FLAG_RULES = {
  /** Two students in the same group who started within this many minutes… */
  pair_start_minutes: 3,
  /** …and share at least this many identical answers… */
  pair_same_answers: 20,
  /** …of which at least this many are the same WRONG answer. Same right answers prove nothing. */
  pair_same_wrong: 4,
  /** A perfect paper in under this many minutes. */
  fast_perfect_minutes: 5,
  /** Left the test page this many times or more. */
  tab_switches: 5,
} as const;

/**
 * Reasons to look again at a submitted test, for an admin to review before
 * results go out (§3.3). A flag never changes a score or rank by itself.
 */
export function integrityFlags(rows: FlagInput[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const add = (u: string, why: string) => { const l = out.get(u) || []; if (!l.includes(why)) l.push(why); out.set(u, l); };
  for (const r of rows) {
    if (r.total > 0 && r.correct === r.total && r.time_ms < FLAG_RULES.fast_perfect_minutes * 60_000) {
      add(r.user_id, `perfect score in ${Math.round(r.time_ms / 1000)} s`);
    }
    if (r.tab_switches >= FLAG_RULES.tab_switches) add(r.user_id, `left the test page ${r.tab_switches} times`);
  }
  const groups = new Map<string, FlagInput[]>();
  for (const r of rows) (groups.get(r.group) || groups.set(r.group, []).get(r.group)!).push(r);
  for (const list of groups.values()) {
    list.sort((a, b) => a.started_at.localeCompare(b.started_at));
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const ta = new Date(a.started_at).getTime();
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (new Date(b.started_at).getTime() - ta > FLAG_RULES.pair_start_minutes * 60_000) break;
        let same = 0;
        let sameWrong = 0;
        for (const [q, ca] of Object.entries(a.choices)) {
          if (ca === null || ca === undefined || b.choices[q] !== ca) continue;
          same++;
          if (a.key[q] !== ca) sameWrong++;
        }
        if (same >= FLAG_RULES.pair_same_answers && sameWrong >= FLAG_RULES.pair_same_wrong) {
          add(a.user_id, `answers match another student closely (${same} same, ${sameWrong} same wrong)`);
          add(b.user_id, `answers match another student closely (${same} same, ${sameWrong} same wrong)`);
        }
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Phase 4 (AIQ_NEXT_LEVEL_PLAN.md): results-day numbers
// ---------------------------------------------------------------------------

export interface StatRow {
  track: Track;
  state: string;
  score: number;
  question_ids: string[];
  option_orders: number[][];
  answers: (number | null)[];
}

export interface TrackStats {
  n: number;
  avg_score: number;
  /** topic -> right answers and questions, over every student of the track. */
  topics: Record<string, { correct: number; total: number }>;
  /** AIQ Scale band id -> students. */
  bands: Record<string, number>;
  /** state -> students who took the test. */
  states: Record<string, number>;
}

/** Aggregates for the report's "you vs India" (§4.2). Computed once when results are computed. */
export function trackStats(rows: StatRow[], byId: Map<string, Question>): Record<Track, TrackStats> {
  const out = {} as Record<Track, TrackStats>;
  for (const t of TRACKS) out[t] = { n: 0, avg_score: 0, topics: {}, bands: {}, states: {} };
  const sums: Record<string, number> = {};
  for (const r of rows) {
    const s = out[r.track];
    if (!s) continue;
    s.n++;
    sums[r.track] = (sums[r.track] || 0) + r.score;
    const b = bandOf(r.score).id;
    s.bands[b] = (s.bands[b] || 0) + 1;
    s.states[r.state] = (s.states[r.state] || 0) + 1;
    r.question_ids.forEach((id, i) => {
      const q = byId.get(id);
      if (!q) return;
      const t = (s.topics[q.topic] = s.topics[q.topic] || { correct: 0, total: 0 });
      t.total++;
      const shown = r.answers[i];
      if (shown !== null && shown !== undefined && r.option_orders[i]?.[shown] === q.answer) t.correct++;
    });
  }
  for (const t of TRACKS) out[t].avg_score = out[t].n ? Math.round((sums[t] || 0) / out[t].n) : 0;
  return out;
}

/** "You did better than X% of students in your state": 0–100, or null with no one to compare. */
export function beatPercent(rank: number | null, of: number | null | undefined): number | null {
  if (!rank || !of || of < 2) return null;
  return Math.round(((of - rank) / (of - 1)) * 100);
}

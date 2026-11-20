/**
 * Fellowship HQ phase 4 — grading rules (FELLOWSHIP_PORTAL_PLAN.md §4.8;
 * GLA plan Pillar 3 "Milestone evaluation", Gap doc "Grading consistency").
 * Pure: rubric and final score, samples for double marking and vivas, grader
 * agreement, commit-pattern flags, multi-language copy detection, viva
 * questions drawn from the student's own code, appeal window, up-move check.
 */

import crypto from 'crypto';

// ---------------------------------------------------------------------------
// Rubric: works 40 · meets the brief 20 · code and design 20 · can explain 20
// ---------------------------------------------------------------------------

export const RUBRIC = [
  { key: 'works', label: 'It works', max: 40, how: 'Automatic tests in the repo, or the mentor runs the acceptance list' },
  { key: 'brief', label: 'Meets the brief', max: 20, how: 'Mentor checks against the scenario’s acceptance list' },
  { key: 'quality', label: 'Code and design quality', max: 20, how: 'Mentor review using the 5-point checklist' },
] as const;
export const VIVA_MAX = 20;
export type RubricScores = { works: number; brief: number; quality: number };

export function validateScores(s: any): string | null {
  for (const r of RUBRIC) {
    const v = Number(s?.[r.key]);
    if (!Number.isFinite(v) || v < 0 || v > r.max) return `${r.label} must be 0 to ${r.max}.`;
    if (Math.round(v * 2) !== v * 2) return `${r.label}: use whole or half points.`;
  }
  return null;
}

export const rubricTotal = (s: RubricScores) => s.works + s.brief + s.quality;

/**
 * Final milestone score out of 100. With a viva, the four parts add up. Without
 * one (75% of students on ordinary milestones), the three graded parts are
 * scaled from 80 to 100, so a viva neither helps nor hurts on average.
 */
export function finalScore(s: RubricScores, viva: number | null): number {
  const base = rubricTotal(s);
  const v = viva === null ? null : Math.max(0, Math.min(VIVA_MAX, viva));
  return Math.round((v === null ? (base * 100) / 80 : base + v) * 10) / 10;
}

// ---------------------------------------------------------------------------
// Samples (deterministic from a seed, so they can be re-derived and audited)
// ---------------------------------------------------------------------------

function seededOrder(ids: string[], seed: string): string[] {
  return [...ids].sort((a, b) => {
    const ha = crypto.createHash('sha256').update(`${seed}|${a}`).digest('hex');
    const hb = crypto.createHash('sha256').update(`${seed}|${b}`).digest('hex');
    return ha < hb ? -1 : ha > hb ? 1 : 0;
  });
}

export const DOUBLE_MARK_SHARE = 0.1;
export const VIVA_SHARE = 0.25;

export function sample(ids: string[], share: number, seed: string): string[] {
  if (!ids.length) return [];
  const n = Math.max(1, Math.ceil(ids.length * share));
  return seededOrder(ids, seed).slice(0, n);
}

// ---------------------------------------------------------------------------
// Grader agreement
// ---------------------------------------------------------------------------

export const AGREE_WITHIN = 10;
export const MODERATE_ABOVE = 15;

export function agreement(pairs: Array<{ first: number; second: number; grader: string }>) {
  const n = pairs.length;
  const within = pairs.filter((p) => Math.abs(p.first - p.second) <= AGREE_WITHIN).length;
  const byGrader: Record<string, { n: number; mean_diff: number }> = {};
  for (const p of pairs) {
    const g = (byGrader[p.grader] ||= { n: 0, mean_diff: 0 });
    g.mean_diff = (g.mean_diff * g.n + (p.first - p.second)) / (g.n + 1);
    g.n++;
  }
  for (const g of Object.values(byGrader)) g.mean_diff = Math.round(g.mean_diff * 10) / 10;
  return {
    pairs: n,
    within_10: n ? Math.round((1000 * within) / n) / 10 : null,
    target_met: n ? within / n >= 0.9 : null,
    to_moderate: pairs.filter((p) => Math.abs(p.first - p.second) > MODERATE_ABOVE).length,
    by_grader: byGrader,
  };
}

// ---------------------------------------------------------------------------
// Commit patterns
// ---------------------------------------------------------------------------

export interface CommitLite {
  sha: string;
  at: string;
  message: string;
}

/** Flags for a mentor to look at; never a verdict on their own. */
export function commitFlags(commits: CommitLite[], opensAt: Date, dueAt: Date, submittedAt: Date): string[] {
  const flags: string[] = [];
  const inWindow = commits.filter((c) => {
    const t = new Date(c.at).getTime();
    return t >= opensAt.getTime() - 3_600_000 && t <= submittedAt.getTime() + 60_000;
  });
  if (!inWindow.length) flags.push('No commits since the milestone opened.');
  else {
    const days = new Set(inWindow.map((c) => c.at.slice(0, 10))).size;
    // "At the end" = the two hours before the student submitted, or before the due time if that came first.
    const end = Math.min(dueAt.getTime(), submittedAt.getTime());
    const last = inWindow.filter((c) => end - new Date(c.at).getTime() <= 2 * 3_600_000);
    if (inWindow.length <= 2 && last.length === inWindow.length) flags.push('All work arrived in the last two hours in one or two commits.');
    else if (days === 1 && (dueAt.getTime() - opensAt.getTime()) > 5 * 86_400_000) flags.push('All commits on a single day of a two-week milestone.');
  }
  const authors = new Set(inWindow.map((c) => (c as any).author).filter(Boolean));
  if (authors.size > 1) flags.push(`Commits from ${authors.size} different authors.`);
  return flags;
}

// ---------------------------------------------------------------------------
// Copy detection for Python, JS/TS, Java, C/C++, Go, SQL (winnowing, like Pulse)
// ---------------------------------------------------------------------------

const KEYWORDS = new Set(
  (
    'if else elif for while do return break continue switch case default try catch except finally throw raise class def function func ' +
    'import from export package public private protected static final const let var new this self super null None true false True False ' +
    'int long float double char bool boolean string void struct interface extends implements async await yield lambda in is not and or ' +
    'select insert update delete where join group order by having into values create table'
  ).split(' ')
);
const K = 10;
const W = 4;
export const SIMILAR_AT = 70;
export const CODE_RE = /\.(py|js|jsx|ts|tsx|java|c|h|cpp|cc|hpp|go|sql|kt|cs|rb|php)$/i;

export function tokens(src: string): string[] {
  const s = String(src || '')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/("""|''')[\s\S]*?\1/g, ' S ')
    .replace(/\/\/.*$/gm, ' ')
    .replace(/(^|\s)#.*$/gm, ' ')
    .replace(/--.*$/gm, ' ')
    .replace(/`(\\.|[^`\\])*`/g, ' S ')
    .replace(/"(\\.|[^"\\])*"/g, ' S ')
    .replace(/'(\\.|[^'\\])*'/g, ' S ');
  return (s.match(/[A-Za-z_]\w*|\d[\w.]*|[^\s\w]/g) || []).map((t) => (KEYWORDS.has(t) ? t.toLowerCase() : /^\d/.test(t) ? 'N' : /^[A-Za-z_]/.test(t) ? 'I' : t));
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

export function fingerprints(src: string): number[] {
  const t = tokens(src);
  const grams: number[] = [];
  for (let i = 0; i + K <= t.length; i++) grams.push(hash(t.slice(i, i + K).join(' ')));
  const out = new Set<number>();
  if (grams.length && grams.length < W) grams.forEach((g) => out.add(g));
  for (let i = 0; i + W <= grams.length; i++) out.add(Math.min(...grams.slice(i, i + W)));
  return [...out];
}

export function similarPairs(subs: Array<{ id: string; fp: number[] }>, starter: number[] = []): Array<{ a: string; b: string; score: number }> {
  const s = new Set(starter);
  const prints = subs.map((x) => ({ id: x.id, fp: new Set(x.fp.filter((v) => !s.has(v))) })).filter((x) => x.fp.size >= 20);
  const out: Array<{ a: string; b: string; score: number }> = [];
  for (let i = 0; i < prints.length; i++)
    for (let k = i + 1; k < prints.length; k++) {
      const a = prints[i].fp;
      const b = prints[k].fp;
      let inter = 0;
      for (const x of a) if (b.has(x)) inter++;
      const score = Math.round((100 * inter) / (a.size + b.size - inter));
      if (score >= SIMILAR_AT) out.push({ a: prints[i].id, b: prints[k].id, score });
    }
  return out.sort((x, y) => y.score - x.score);
}

// ---------------------------------------------------------------------------
// Viva questions from the student's own code (no AI: names and structure)
// ---------------------------------------------------------------------------

const FN_RES = [/\bdef\s+([A-Za-z_]\w*)\s*\(/g, /\bfunction\s+([A-Za-z_]\w*)\s*\(/g, /\b(?:const|let)\s+([A-Za-z_]\w*)\s*=\s*(?:async\s*)?\(/g, /\b(?:public|private|protected|static)[\w<>\[\]\s]*\s([A-Za-z_]\w*)\s*\([^)]*\)\s*\{/g, /\bfunc\s+([A-Za-z_]\w*)\s*\(/g];

export function vivaQuestions(files: Array<{ path: string; code: string }>, seed: string, n = 5): string[] {
  const code = files.filter((f) => CODE_RE.test(f.path)).sort((a, b) => b.code.length - a.code.length);
  const fns: Array<{ name: string; path: string }> = [];
  for (const f of code.slice(0, 12))
    for (const re of FN_RES) {
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(f.code)) && fns.length < 60) if (!/^(main|init|__init__|constructor|toString|get|set)$/.test(m[1])) fns.push({ name: m[1], path: f.path });
    }
  const picked = seededOrder([...new Set(fns.map((x) => `${x.name}@${x.path}`))], seed).slice(0, 3);
  const qs = picked.map((k, i) => {
    const [name, path] = k.split('@');
    return [
      `Walk me through \`${name}\` in ${path}: what goes in, what comes out, and why it is written this way.`,
      `What breaks if \`${name}\` (${path}) gets empty or wrong input? Show how you would handle it.`,
      `Change \`${name}\` in ${path} live so that it also logs what it does. Where does that line go?`,
    ][i % 3];
  });
  if (code[0]) qs.push(`${code[0].path} is your largest file. If you had another day, what would you split out of it, and why?`);
  qs.push('Which acceptance item from the brief was hardest, and how did you check it works?');
  while (qs.length < n) qs.push('Show one commit you are proud of and explain the change.');
  return qs.slice(0, n);
}

// ---------------------------------------------------------------------------
// Appeals and up-moves
// ---------------------------------------------------------------------------

export const APPEAL_DAYS = 7;
export const appealOpen = (releasedAt: Date | null, now = new Date()) => !!releasedAt && now.getTime() - releasedAt.getTime() <= APPEAL_DAYS * 86_400_000;

/** Up-move (GLA plan Pillar 2): the last two released milestones at 85 or more, and an upgrade test at 60 or more. */
export function upMoveReady(lastScores: number[], upgradeTest: number | null): string | null {
  const two = lastScores.slice(-2);
  if (two.length < 2) return 'Needs two released milestone scores.';
  if (two.some((s) => s < 85)) return `The last two milestones must both be 85 or more (they are ${two.join(' and ')}).`;
  if (upgradeTest === null || !Number.isFinite(upgradeTest)) return 'Enter the upgrade test score.';
  if (upgradeTest < 60) return `The upgrade test needs 60 or more (scored ${upgradeTest}).`;
  return null;
}

/**
 * Eight milestones, one every two weeks from the lab start. Each opens at 09:00
 * IST and is due 12 days later at 18:00 IST (the second Saturday when the lab
 * starts on a Monday). M4 and M8 have a viva for everyone.
 */
export function milestoneSchedule(labStart: string, count = 8): Array<{ number: number; opens_at: string; due_at: string; viva_all: boolean }> {
  return Array.from({ length: count }, (_, i) => {
    const opensDay = new Date(Date.parse(`${labStart}T00:00:00Z`) + i * 14 * 86_400_000).toISOString().slice(0, 10);
    const dueDay = new Date(Date.parse(`${opensDay}T00:00:00Z`) + 12 * 86_400_000).toISOString().slice(0, 10);
    return { number: i + 1, opens_at: new Date(`${opensDay}T09:00:00+05:30`).toISOString(), due_at: new Date(`${dueDay}T18:00:00+05:30`).toISOString(), viva_all: i + 1 === 4 || i + 1 === 8 };
  });
}

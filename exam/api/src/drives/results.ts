import { canonicalJson, sha256 } from '../lib/crypto';

/**
 * TiEEdu Exam E3c: results and shortlists (TIEEDU_EXAM_PORTAL_PLAN.md §4.3,
 * §4.6). Pure. Every decision carries a reason a candidate can understand.
 */

export interface ShortlistRule {
  type: 'cutoff' | 'top_n' | 'top_percent';
  /** cutoff: marks; top_n: people; top_percent: % of those who qualify on the other rules. */
  value: number;
  /** Section key → minimum marks in that section. */
  section_minimums: Record<string, number>;
  /** Leave out attempts submitted automatically at the warning limit (until reviewed, E4). */
  exclude_flagged: boolean;
}

export const DEFAULT_RULE: ShortlistRule = { type: 'cutoff', value: 0, section_minimums: {}, exclude_flagged: true };

export function cleanRule(raw: unknown, sections: { key: string; max: number }[]): { rule: ShortlistRule; errors: string[] } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const errors: string[] = [];
  const type = r.type === 'top_n' || r.type === 'top_percent' ? r.type : r.type === 'cutoff' ? 'cutoff' : null;
  if (!type) errors.push('Choose how to shortlist: cut-off marks, top N, or top percent.');
  const value = Number(r.value);
  const maxTotal = sections.reduce((a, s) => a + s.max, 0);
  if (!Number.isFinite(value) || value < 0) errors.push('Enter a number for the rule.');
  else if (type === 'top_n' && (!Number.isInteger(value) || value < 1)) errors.push('Top N must be a whole number of at least 1.');
  else if (type === 'top_percent' && (value <= 0 || value > 100)) errors.push('Top percent must be between 0 and 100.');
  else if (type === 'cutoff' && maxTotal > 0 && value > maxTotal) errors.push(`The cut-off cannot be above the maximum marks (${maxTotal}).`);
  const mins: Record<string, number> = {};
  const rawMins = (r.section_minimums && typeof r.section_minimums === 'object' ? r.section_minimums : {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(rawMins)) {
    if (v === '' || v === null || v === undefined) continue;
    const sec = sections.find((s) => s.key === k);
    const n = Number(v);
    if (!sec) errors.push(`Unknown section ${k}.`);
    else if (!Number.isFinite(n) || n < 0 || n > sec.max) errors.push(`The minimum for ${k} must be between 0 and ${sec.max}.`);
    else if (n > 0) mins[k] = n;
  }
  return { rule: { type: type ?? 'cutoff', value: Number.isFinite(value) ? value : 0, section_minimums: mins, exclude_flagged: r.exclude_flagged !== false }, errors };
}

/** Percentile rank: share of those who appeared who scored lower, counting ties as half. */
export function percentiles(scores: number[]): number[] {
  const n = scores.length;
  return scores.map((s) => {
    if (n <= 1) return 100;
    const below = scores.filter((x) => x < s).length;
    const equal = scores.filter((x) => x === s).length - 1;
    return Math.round(((below + equal / 2) / (n - 1)) * 1000) / 10;
  });
}

/** Standard competition ranking: 1, 2, 2, 4. */
export function ranks(scores: number[]): number[] {
  return scores.map((s) => 1 + scores.filter((x) => x > s).length);
}

export interface ResultRow {
  candidate_id: string;
  appeared: boolean;
  score: number | null;
  section_scores: { key: string; title: string; score: number }[] | null;
  flagged: boolean;
  /** E4c: 'review' = an integrity review is not finished; 'invalid' = two people marked it invalid. */
  integrity?: 'clear' | 'review' | 'invalid' | null;
  override: 'include' | 'exclude' | null;
  override_reason: string | null;
  interview: 'pass' | 'fail' | null;
}

export interface Decision { candidate_id: string; decision: 'shortlisted' | 'rejected' | null; reason: string }

export function decide(rows: ResultRow[], rule: ShortlistRule, kind: 'assessment' | 'interview'): Decision[] {
  const out = new Map<string, Decision>();
  const pool: ResultRow[] = [];
  for (const r of rows) {
    // An attempt two reviewers marked invalid never goes forward, whatever else applies.
    if (r.integrity === 'invalid') {
      out.set(r.candidate_id, { candidate_id: r.candidate_id, decision: 'rejected', reason: 'Marked invalid after an integrity review (two people agreed). The candidate can appeal once.' });
      continue;
    }
    if (r.override === 'include') {
      out.set(r.candidate_id, { candidate_id: r.candidate_id, decision: 'shortlisted', reason: `Included by the organisation: ${r.override_reason}` });
      continue;
    }
    if (r.override === 'exclude') {
      out.set(r.candidate_id, { candidate_id: r.candidate_id, decision: 'rejected', reason: `Not taken forward by the organisation: ${r.override_reason}` });
      continue;
    }
    if (kind === 'interview') {
      out.set(r.candidate_id, r.interview === 'pass' ? { candidate_id: r.candidate_id, decision: 'shortlisted', reason: 'Cleared the interview.' } : r.interview === 'fail' ? { candidate_id: r.candidate_id, decision: 'rejected', reason: 'Did not clear the interview.' } : { candidate_id: r.candidate_id, decision: null, reason: 'Interview result not entered yet.' });
      continue;
    }
    if (!r.appeared) {
      out.set(r.candidate_id, { candidate_id: r.candidate_id, decision: 'rejected', reason: 'Did not take the exam.' });
      continue;
    }
    if (r.flagged && rule.exclude_flagged) {
      out.set(r.candidate_id, { candidate_id: r.candidate_id, decision: 'rejected', reason: 'Held back: the integrity review of this attempt is not finished.' });
      continue;
    }
    const below = Object.entries(rule.section_minimums).find(([k, min]) => (r.section_scores?.find((s) => s.key === k)?.score ?? 0) < min);
    if (below) {
      const title = r.section_scores?.find((s) => s.key === below[0])?.title ?? below[0];
      out.set(r.candidate_id, { candidate_id: r.candidate_id, decision: 'rejected', reason: `Below the minimum marks in ${title}.` });
      continue;
    }
    pool.push(r);
  }
  if (kind === 'assessment') {
    if (rule.type === 'cutoff') {
      for (const r of pool) out.set(r.candidate_id, (r.score ?? 0) >= rule.value ? { candidate_id: r.candidate_id, decision: 'shortlisted', reason: `Scored at or above the cut-off (${rule.value}).` } : { candidate_id: r.candidate_id, decision: 'rejected', reason: `Below the cut-off (${rule.value}).` });
    } else {
      const n = rule.type === 'top_n' ? rule.value : Math.ceil((pool.length * rule.value) / 100);
      const sorted = [...pool].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
      // Ties at the boundary all go through: nobody is cut by alphabetical luck.
      const boundary = sorted[Math.min(n, sorted.length) - 1]?.score ?? Infinity;
      const label = rule.type === 'top_n' ? `the top ${rule.value}` : `the top ${rule.value}%`;
      for (const r of sorted) out.set(r.candidate_id, n > 0 && (r.score ?? 0) >= boundary ? { candidate_id: r.candidate_id, decision: 'shortlisted', reason: `In ${label}.` } : { candidate_id: r.candidate_id, decision: 'rejected', reason: `Not in ${label}.` });
    }
  }
  return rows.map((r) => out.get(r.candidate_id)!);
}

/** What a release freezes: if anything changes after proposing, the second person must look again. */
export const decisionsHash = (ds: Decision[]) => sha256(canonicalJson([...ds].sort((a, b) => a.candidate_id.localeCompare(b.candidate_id)).map((d) => [d.candidate_id, d.decision])));

/** Score buckets for the report (0–10%, 10–20% … 90–100%). */
export function histogram(fractions: number[]): number[] {
  const b = Array(10).fill(0);
  for (const f of fractions) b[Math.min(9, Math.max(0, Math.floor(f * 10)))]++;
  return b;
}

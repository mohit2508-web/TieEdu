import { SKILL_BY_ID } from './skills';
import type { BranchFamily, CompanyDnaSeed, ReqTuple } from '../data/companyDna2026';

/**
 * Match engine (TPO_PLACEMENT_CLOUD_PLAN.md M4). Pure: student facts + one
 * company's DNA (+ the college's own cut-offs) → band, fit and the reasons.
 *
 * Bands, in order:
 *  - not_eligible: fails a hard rule the company publishes (or the college set).
 *  - not_started: eligible, but no verified level for any skill the company tests.
 *  - ready: every must-have skill at the required level and fit ≥ 85.
 *  - almost: fit ≥ 65, at most two must-have gaps, none of them more than one level.
 *  - building: everyone else who is eligible and has some evidence.
 *
 * Unknown facts never fail a student: if the 12th % is not on record the
 * student is not excluded, and the reasons say "12th % not on record".
 */

export type Band = 'ready' | 'almost' | 'building' | 'not_started' | 'not_eligible';
export const BANDS: Band[] = ['ready', 'almost', 'building', 'not_started', 'not_eligible'];

export const LANG_SKILLS = ['c', 'cpp', 'java', 'python'];

export interface Eligibility {
  min_cgpa: number | null;
  min_pct_10: number | null;
  min_pct_12: number | null;
  max_live_backlogs: number | null;
  max_gap_years: number | null;
  branches: BranchFamily[] | 'all';
}

export interface StudentFacts {
  roll_no: string;
  branch: string | null;
  cgpa: number | null;
  backlogs: number | null;
  gap_years: number | null;
  pct_10: number | null;
  pct_12: number | null;
  levels: Record<string, number>;
}

export interface Requirement {
  skill: string;
  name: string;
  need: number;
  weight: number;
  must: boolean;
}

export interface Gap {
  skill: string;
  name: string;
  have: number;
  need: number;
  must: boolean;
  /** For 'lang' the best language counted; otherwise the skill itself. */
  via?: string;
}

export interface MatchResult {
  band: Band;
  fit: number | null;
  ineligible: string[];
  unknown: string[];
  gaps: Gap[];
  met: number;
  total: number;
}

export const reqName = (skill: string) => (skill === 'lang' ? 'Programming language (best of C, C++, Java, Python)' : SKILL_BY_ID.get(skill)?.name || skill);

export const requirementsOf = (reqs: ReqTuple[]): Requirement[] =>
  reqs.map(([skill, need, weight, must]) => ({ skill, name: reqName(skill), need, weight, must }));

/** CSE, IT, CSE-AI, Data Science… → cs; ECE, EEE, EI → circuit; ME → mech; CE → civil. */
export function branchFamily(branch: string | null | undefined): BranchFamily | null {
  if (!branch) return null;
  const b = branch.toUpperCase().replace(/[^A-Z&]/g, ' ');
  if (/\b(CSE?|CS|COMPUTER|IT|INFORMATION|AI|ML|AIML|AI&ML|DATA|DS|CYBER|MCA|BCA)\b/.test(b) || /COMPUTER|INFORMATION|ARTIFICIAL|DATA SCIENCE|CYBER/.test(b)) return 'cs';
  if (/\b(ECE|EC|EEE|EE|EI|EIE|ETC|ELECTRONICS?|ELECTRICAL|INSTRUMENTATION)\b/.test(b) || /ELECTRONIC|ELECTRICAL|INSTRUMENT/.test(b)) return 'circuit';
  if (/\b(ME|MECH|MECHANICAL|AUTOMOBILE|PRODUCTION)\b/.test(b) || /MECHANICAL/.test(b)) return 'mech';
  if (/\b(CE|CIVIL)\b/.test(b) || /CIVIL/.test(b)) return 'civil';
  return 'other';
}

const levelFor = (skill: string, levels: Record<string, number>): { have: number; via?: string } => {
  if (skill !== 'lang') return { have: levels[skill] ?? 0 };
  let best = 0;
  let via: string | undefined;
  for (const l of LANG_SKILLS) {
    if ((levels[l] ?? 0) > best) {
      best = levels[l];
      via = l;
    }
  }
  return { have: best, via };
};

export function checkEligibility(s: StudentFacts, e: Eligibility): { ineligible: string[]; unknown: string[] } {
  const ineligible: string[] = [];
  const unknown: string[] = [];
  if (e.min_cgpa != null) {
    if (s.cgpa == null) unknown.push('CGPA not on record');
    else if (s.cgpa < e.min_cgpa) ineligible.push(`CGPA ${s.cgpa.toFixed(2)} is below ${e.min_cgpa.toFixed(1)}`);
  }
  if (e.min_pct_10 != null) {
    if (s.pct_10 == null) unknown.push('10th % not on record');
    else if (s.pct_10 < e.min_pct_10) ineligible.push(`10th ${Math.round(s.pct_10)}% is below ${e.min_pct_10}%`);
  }
  if (e.min_pct_12 != null) {
    if (s.pct_12 == null) unknown.push('12th % not on record');
    else if (s.pct_12 < e.min_pct_12) ineligible.push(`12th ${Math.round(s.pct_12)}% is below ${e.min_pct_12}%`);
  }
  if (e.max_live_backlogs != null && s.backlogs != null && s.backlogs > e.max_live_backlogs) {
    ineligible.push(`${s.backlogs} live backlog${s.backlogs > 1 ? 's' : ''}; allowed ${e.max_live_backlogs}`);
  }
  if (e.max_gap_years != null && s.gap_years != null && s.gap_years > e.max_gap_years) {
    ineligible.push(`${s.gap_years}-year gap; allowed ${e.max_gap_years}`);
  }
  if (e.branches !== 'all') {
    const fam = branchFamily(s.branch);
    if (!fam) unknown.push('Branch not on record');
    else if (!e.branches.includes(fam)) ineligible.push(`${s.branch} is not among the branches this company takes`);
  }
  return { ineligible, unknown };
}

export function matchStudent(s: StudentFacts, e: Eligibility, reqs: Requirement[]): MatchResult {
  const { ineligible, unknown } = checkEligibility(s, e);
  const gaps: Gap[] = [];
  let wSum = 0;
  let fSum = 0;
  let met = 0;
  let anyEvidence = false;
  for (const r of reqs) {
    const { have, via } = levelFor(r.skill, s.levels);
    if (have > 0 || (r.skill !== 'lang' && r.skill in s.levels) || (r.skill === 'lang' && LANG_SKILLS.some((l) => l in s.levels))) anyEvidence = true;
    wSum += r.weight;
    fSum += r.weight * Math.min(1, have / r.need);
    if (have >= r.need) met++;
    else gaps.push({ skill: r.skill, name: r.name, have, need: r.need, must: r.must, ...(via ? { via } : {}) });
  }
  const fit = wSum ? Math.round((fSum / wSum) * 100) : 0;
  if (ineligible.length) return { band: 'not_eligible', fit, ineligible, unknown, gaps, met, total: reqs.length };
  if (!anyEvidence) return { band: 'not_started', fit: null, ineligible, unknown, gaps, met, total: reqs.length };
  const mustGaps = gaps.filter((g) => g.must);
  let band: Band;
  if (mustGaps.length === 0 && fit >= 85) band = 'ready';
  else if (fit >= 65 && mustGaps.length <= 2 && mustGaps.every((g) => g.need - g.have <= 1)) band = 'almost';
  else band = 'building';
  // must-have gaps first, then the biggest gap
  gaps.sort((a, b) => Number(b.must) - Number(a.must) || b.need - b.have - (a.need - a.have));
  return { band, fit, ineligible, unknown, gaps, met, total: reqs.length };
}

/** The college's own cut-offs win over the company's published ones, field by field. */
export function effectiveEligibility(base: CompanyDnaSeed['eligibility'], override: Partial<Eligibility> | null | undefined): Eligibility {
  const out: Eligibility = { ...base };
  if (!override) return out;
  for (const k of ['min_cgpa', 'min_pct_10', 'min_pct_12', 'max_live_backlogs', 'max_gap_years'] as const) {
    if (override[k] !== undefined && override[k] !== null) out[k] = override[k] as number;
  }
  if (override.branches) out.branches = override.branches;
  return out;
}

export const emptyCounts = (): Record<Band, number> => ({ ready: 0, almost: 0, building: 0, not_started: 0, not_eligible: 0 });

/**
 * Fellowship HQ phase 2b — scoring, track rule, release checks, pilot
 * statistics (FELLOWSHIP_PORTAL_PLAN.md §4.6, §7.2; GLA plan Pillars 1–2).
 *
 * Two scorers on purpose: `scoreAttempt` (section by section) and
 * `rescoreFlat` (one flat pass, written separately). Results are released
 * only when both agree to the last decimal for every attempt.
 */

import type { BlueprintSpec, ItemContent, SectionCode } from './assessment';

export interface PaperSection {
  code: SectionCode;
  minutes: number;
  weight: number;
  passage_id: string | null;
  items: Array<{ item_id: string; version: number }>;
}

export interface FrozenItem extends Pick<ItemContent, 'kind' | 'answer' | 'domain' | 'section'> {
  item_id: string;
}

export interface Response {
  item_id: string;
  answer?: unknown;
  /** For coding: share of hidden tests passed, 0..1, filled by the code-scoring job. */
  coding_share?: number | null;
}

// ---------------------------------------------------------------------------
// Item scoring: +1 correct, 0 otherwise (no negative marking); coding = share of hidden tests
// ---------------------------------------------------------------------------

export function scoreItem(it: FrozenItem, r: Response | undefined): number {
  if (!r) return 0;
  if (it.kind === 'coding') {
    const s = Number(r.coding_share);
    return Number.isFinite(s) ? Math.max(0, Math.min(1, s)) : 0;
  }
  if (it.kind === 'numeric') {
    const a = it.answer as { value: number; tolerance: number };
    if (r.answer === null || r.answer === undefined || r.answer === '') return 0;
    const n = Number(r.answer);
    return Number.isFinite(n) && Math.abs(n - a.value) <= a.tolerance + 1e-9 ? 1 : 0;
  }
  const key = [...((it.answer as string[]) || [])].sort();
  const given = Array.isArray(r.answer) ? [...new Set((r.answer as unknown[]).map(String))].sort() : [];
  return key.length === given.length && key.every((k, i) => k === given[i]) ? 1 : 0;
}

const round2 = (x: number) => Math.round(x * 100) / 100;

export interface ScoreResult {
  sections: Record<string, { score: number; max: number; pct: number; weight: number }>;
  domains: Record<string, { score: number; max: number; pct: number }>;
  track_score: number;
}

export function scoreAttempt(paper: PaperSection[], items: Map<string, FrozenItem>, responses: Response[]): ScoreResult {
  const byItem = new Map(responses.map((r) => [r.item_id, r]));
  const sections: ScoreResult['sections'] = {};
  const domains: ScoreResult['domains'] = {};
  let track = 0;
  for (const s of paper) {
    let got = 0;
    for (const ref of s.items) {
      const it = items.get(ref.item_id);
      if (!it) throw new Error(`Item ${ref.item_id} missing from the frozen set`);
      const v = scoreItem(it, byItem.get(ref.item_id));
      got += v;
      if (s.code === 'B1' || s.code === 'B2') {
        const d = (domains[it.domain] ||= { score: 0, max: 0, pct: 0 });
        d.score += v;
        d.max += 1;
      }
    }
    const max = s.items.length;
    const pct = max ? (100 * got) / max : 0;
    sections[s.code] = { score: round2(got), max, pct: round2(pct), weight: s.weight };
    track += (s.weight * pct) / 100;
  }
  for (const d of Object.values(domains)) {
    d.pct = round2(d.max ? (100 * d.score) / d.max : 0);
    d.score = round2(d.score);
  }
  return { sections, domains, track_score: round2(track) };
}

/** Independent second scorer: one flat pass, no shared helpers except scoreItem's rules re-derived inline. */
export function rescoreFlat(paper: PaperSection[], items: Map<string, FrozenItem>, responses: Response[]): number {
  const given: Record<string, Response> = {};
  for (const r of responses) given[r.item_id] = r;
  const perSection: Record<string, [number, number, number]> = {};
  for (const s of paper)
    for (const ref of s.items) {
      const it = items.get(ref.item_id)!;
      const r = given[ref.item_id];
      let v = 0;
      if (r) {
        if (it.kind === 'coding') v = Math.min(1, Math.max(0, Number(r.coding_share) || 0));
        else if (it.kind === 'numeric') {
          const a = it.answer as any;
          const n = r.answer === '' || r.answer === null || r.answer === undefined ? NaN : Number(r.answer);
          v = !Number.isNaN(n) && Math.abs(n - a.value) <= a.tolerance + 1e-9 ? 1 : 0;
        } else {
          const k = new Set((it.answer as string[]) || []);
          const g = new Set(Array.isArray(r.answer) ? (r.answer as unknown[]).map(String) : []);
          v = k.size === g.size && [...k].every((x) => g.has(x)) ? 1 : 0;
        }
      }
      const acc = (perSection[s.code] ||= [0, 0, s.weight]);
      acc[0] += v;
      acc[1] += 1;
    }
  let total = 0;
  for (const [got, n, w] of Object.values(perSection)) total += n ? (w * (100 * got)) / n / 100 : 0;
  return Math.round(total * 100) / 100;
}

// ---------------------------------------------------------------------------
// Track rule (GLA plan Pillar 2; cut-offs replaced after the Angoff panel)
// ---------------------------------------------------------------------------

export const TRACK_RULE_VERSION = 'gla-v1';
export type Track = 'standard' | 'development' | 'fde';

export const TRACK_RULE = {
  fde: { track: 70, coding: 60, python_ai: 60 },
  development: { track: 50, coding: 40, web: 50 },
};

export function placeTrack(s: Pick<ScoreResult, 'sections' | 'domains' | 'track_score'>): { track: Track; reasons: string[] } {
  const coding = s.sections.B2?.pct ?? 0;
  const py = s.domains.python_ai?.pct ?? 0;
  const web = s.domains.web?.pct ?? 0;
  const t = s.track_score;
  const f = TRACK_RULE.fde;
  const d = TRACK_RULE.development;
  if (t >= f.track && coding >= f.coding && py >= f.python_ai) {
    return { track: 'fde', reasons: [`TRACK ${t} ≥ ${f.track}`, `Coding ${coding} ≥ ${f.coding}`, `Python and AI ${py} ≥ ${f.python_ai}`] };
  }
  const why: string[] = [];
  if (t < f.track) why.push(`FDE needs TRACK ${f.track} (yours ${t})`);
  else if (coding < f.coding) why.push(`FDE needs coding ${f.coding} (yours ${coding})`);
  else why.push(`FDE needs Python and AI ${f.python_ai} (yours ${py})`);
  if (t >= d.track && coding >= d.coding && web >= d.web) {
    return { track: 'development', reasons: [`TRACK ${t} ≥ ${d.track}`, `Coding ${coding} ≥ ${d.coding}`, `Web ${web} ≥ ${d.web}`, ...why] };
  }
  if (t < d.track) why.push(`Development needs TRACK ${d.track} (yours ${t})`);
  else if (coding < d.coding) why.push(`Development needs coding ${d.coding} (yours ${coding})`);
  else why.push(`Development needs web ${d.web} (yours ${web})`);
  return { track: 'standard', reasons: why };
}

// ---------------------------------------------------------------------------
// Release checks
// ---------------------------------------------------------------------------

export interface AttemptForRelease {
  attempt_id: string;
  slot_id: string;
  status: string;
  stored_track: number | null;
  recomputed: number | null;
  coding_pending: boolean;
  /** E8d-2: taken on TiEEdu Exam and its integrity review is not decided yet. */
  integrity_pending?: boolean;
}

export const SLOT_GAP_POINTS = 8;
export const ZERO_SHARE_LIMIT = 0.05;

export function releaseChecks(attempts: AttemptForRelease[]): { blockers: string[]; warnings: string[] } {
  const blockers: string[] = [];
  const warnings: string[] = [];
  const done = attempts.filter((a) => a.status === 'submitted' || a.status === 'auto_submitted');
  const open = attempts.filter((a) => a.status === 'in_progress');
  if (open.length) blockers.push(`${open.length} attempts are still in progress.`);
  const pending = done.filter((a) => a.coding_pending);
  if (pending.length) blockers.push(`${pending.length} attempts still have coding answers waiting to be scored.`);
  const unscored = done.filter((a) => a.stored_track === null && !a.coding_pending);
  if (unscored.length) blockers.push(`${unscored.length} attempts are not scored yet.`);
  const mismatch = done.filter((a) => a.stored_track !== null && a.recomputed !== null && Math.abs(a.stored_track - a.recomputed) > 0.005);
  if (mismatch.length) blockers.push(`${mismatch.length} attempts score differently on the second scorer. Investigate before release.`);
  const reviewing = done.filter((a) => a.integrity_pending);
  if (reviewing.length) blockers.push(`${reviewing.length} attempts are still in TiEEdu Exam's integrity review.`);
  const scored = done.filter((a) => a.stored_track !== null);
  if (scored.length) {
    const mean = scored.reduce((x, a) => x + a.stored_track!, 0) / scored.length;
    const bySlot = new Map<string, number[]>();
    for (const a of scored) bySlot.set(a.slot_id, [...(bySlot.get(a.slot_id) || []), a.stored_track!]);
    for (const [slot, xs] of bySlot) {
      const m = xs.reduce((x, y) => x + y, 0) / xs.length;
      if (xs.length >= 10 && Math.abs(m - mean) > SLOT_GAP_POINTS) warnings.push(`Slot ${slot.slice(0, 8)} averages ${m.toFixed(1)} against ${mean.toFixed(1)} overall (more than ${SLOT_GAP_POINTS} points apart): check for a leak or a disrupted slot.`);
    }
    const zeros = scored.filter((a) => a.stored_track === 0).length;
    if (zeros / scored.length > ZERO_SHARE_LIMIT) warnings.push(`${zeros} attempts scored 0 (${Math.round((100 * zeros) / scored.length)}%): check for login or submission problems.`);
  }
  return { blockers, warnings };
}

// ---------------------------------------------------------------------------
// Pilot statistics: p-value and point-biserial discrimination (rest score)
// ---------------------------------------------------------------------------

export const PILOT_RULES = { min_n: 30, p_min: 0.2, p_max: 0.9, d_min: 0.2 };

export function itemStatistics(matrix: Array<Record<string, number>>, itemIds: string[]) {
  return itemIds.map((id) => {
    const rows = matrix.filter((m) => id in m);
    const n = rows.length;
    if (n < 2) return { item_id: id, n, p_value: null as number | null, discrimination: null as number | null, ok: false };
    const xs = rows.map((m) => m[id]);
    const rest = rows.map((m) => Object.entries(m).reduce((a, [k, v]) => (k === id ? a : a + v), 0));
    const p = xs.reduce((a, b) => a + b, 0) / n;
    const mx = p;
    const my = rest.reduce((a, b) => a + b, 0) / n;
    let sxy = 0;
    let sxx = 0;
    let syy = 0;
    for (let i = 0; i < n; i++) {
      sxy += (xs[i] - mx) * (rest[i] - my);
      sxx += (xs[i] - mx) ** 2;
      syy += (rest[i] - my) ** 2;
    }
    const d = sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;
    const pr = Math.round(p * 1000) / 1000;
    const dr = Math.round(d * 1000) / 1000;
    const ok = n >= PILOT_RULES.min_n && pr >= PILOT_RULES.p_min && pr <= PILOT_RULES.p_max && dr >= PILOT_RULES.d_min;
    return { item_id: id, n, p_value: pr, discrimination: dr, ok };
  });
}

/** Builds the paper from a published blueprint and a drawn set (with section minutes and weights). */
export function paperFrom(spec: BlueprintSpec, drawn: Array<{ code: SectionCode; item_ids: string[]; passage_id: string | null }>, versions: Map<string, number>): PaperSection[] {
  return spec.sections.map((s) => {
    const d = drawn.find((x) => x.code === s.code)!;
    return { code: s.code, minutes: s.minutes, weight: s.weight, passage_id: d?.passage_id ?? null, items: (d?.item_ids || []).map((id) => ({ item_id: id, version: versions.get(id) ?? 1 })) };
  });
}

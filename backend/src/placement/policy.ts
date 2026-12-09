/**
 * Placement policy engine (TPO_PLACEMENT_CLOUD_PLAN.md wave 2, decision D14).
 * Pure. The college's own rules, applied the same way to every student:
 *
 *  - one_offer: once a student holds an offer, further drives are closed…
 *  - …except a "dream" drive: CTC at least dream_factor × their best offer AND
 *    at least dream_min_ctc, at most dream_upgrades times per season.
 *  - no_show_block: a student who registered and did not turn up sits out the
 *    next N drives.
 *
 * Defaults (D14): one offer, one dream upgrade, dream = 1.5× and 6 LPA+, a
 * no-show sits out one drive. The TPO Head can change them.
 */

export interface Policy {
  one_offer: boolean;
  dream_upgrades: number;
  dream_min_ctc: number;
  dream_factor: number;
  no_show_block: number;
}

export const DEFAULT_POLICY: Policy = {
  one_offer: true,
  dream_upgrades: 1,
  dream_min_ctc: 6,
  dream_factor: 1.5,
  no_show_block: 1,
};

export interface StudentHistory {
  /** CTCs (LPA) of offers this season; null when the package was not recorded. */
  offers: Array<number | null>;
  /** Drives held after the student's most recent no-show (0 if none since, Infinity if never). */
  drives_since_no_show: number;
}

export interface PolicyDecision {
  allowed: boolean;
  dream: boolean;
  reason: string | null;
}

export function policyCheck(p: Policy, h: StudentHistory, driveCtc: number | null): PolicyDecision {
  if (p.no_show_block > 0 && h.drives_since_no_show < p.no_show_block) {
    return { allowed: false, dream: false, reason: `Missed a drive after registering; sits out ${p.no_show_block} drive${p.no_show_block > 1 ? 's' : ''}` };
  }
  if (!p.one_offer || h.offers.length === 0) return { allowed: true, dream: false, reason: null };
  const upgradesUsed = h.offers.length - 1;
  const best = h.offers.reduce<number | null>((m, c) => (c != null && (m == null || c > m) ? c : m), null);
  if (upgradesUsed >= p.dream_upgrades) {
    return { allowed: false, dream: false, reason: `Already placed; dream upgrades used (${upgradesUsed} of ${p.dream_upgrades})` };
  }
  if (driveCtc == null) return { allowed: false, dream: false, reason: 'Already placed; this drive has no CTC to judge a dream offer' };
  const bar = Math.max(p.dream_min_ctc, best != null ? best * p.dream_factor : p.dream_min_ctc);
  if (driveCtc >= bar) return { allowed: true, dream: true, reason: null };
  return { allowed: false, dream: false, reason: `Already placed${best != null ? ` at ${best} LPA` : ''}; a dream offer needs ${Math.round(bar * 100) / 100} LPA+` };
}

export function cleanPolicy(raw: any, base: Policy = DEFAULT_POLICY): Policy | { error: string } {
  const num = (v: unknown, lo: number, hi: number, fallback: number, int = false) => {
    if (v === undefined || v === null || v === '') return fallback;
    const x = Number(v);
    if (!Number.isFinite(x) || x < lo || x > hi) throw new Error(`out of range ${lo}–${hi}`);
    return int ? Math.floor(x) : Math.round(x * 100) / 100;
  };
  try {
    return {
      one_offer: raw?.one_offer === undefined ? base.one_offer : raw.one_offer === true,
      dream_upgrades: num(raw?.dream_upgrades, 0, 5, base.dream_upgrades, true),
      dream_min_ctc: num(raw?.dream_min_ctc, 0, 100, base.dream_min_ctc),
      dream_factor: num(raw?.dream_factor, 1, 5, base.dream_factor),
      no_show_block: num(raw?.no_show_block, 0, 10, base.no_show_block, true),
    };
  } catch (e: any) {
    return { error: `Policy value ${e.message}` };
  }
}

/** Placement season of a date: Jul–Dec → YYYY-(YY+1), Jan–Jun → (YYYY-1)-YY (same rule as the GLA import). */
export function seasonOf(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date + (date.length === 10 ? 'T00:00:00Z' : '')) : date;
  const y = d.getUTCFullYear();
  const start = d.getUTCMonth() >= 6 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

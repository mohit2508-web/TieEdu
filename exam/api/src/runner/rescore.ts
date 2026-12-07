import type { PaperRef } from './rules';
import type { ItemContent } from '../content/rules';

/**
 * TiEEdu Exam E8d-1: an independent second scorer (pure).
 *
 * The live scorer (runner/rules.ts scoreAttempt → content/rules.ts
 * scoreObjective) and this one are written separately on purpose: this one
 * shares no helper with them, re-derives every rule in one flat pass, and is
 * used only to compare. When the two totals differ, the score is not final
 * (no result is sent) and a person looks at it. Same idea as the Fellowship
 * entry test's double scoring.
 *
 * Rules re-derived here:
 * - single choice: exactly the one right option;
 * - multiple choice: all-or-nothing, or with partial marks
 *   max(0, (right picked − wrong picked) / number right);
 * - numeric: within the tolerance (commas ignored);
 * - fill: one accepted answer after trimming and collapsing spaces (case as set);
 * - typing, coding, SQL, written/file/audio: the fraction already decided
 *   (`fixed`): runs, markers, the typing scorer;
 * - an answered objective question that earns nothing gets the section's
 *   negative marks; unanswered gets 0.
 */
export function rescoreFlat(
  ref: PaperRef,
  keys: Map<string, ItemContent>,
  answers: Map<string, unknown>,
  fixed: Map<string, number>,
  partialMulti: boolean
): number {
  let total = 0;
  for (const sec of ref.sections) {
    for (const it of sec.items) {
      const r = answers.get(it.item_id);
      const blank =
        r === null || r === undefined ||
        (typeof r === 'string' && r.trim() === '') ||
        (Array.isArray(r) && r.length === 0) ||
        (typeof r === 'object' && !Array.isArray(r) && r !== null && (('code' in (r as object) && !String((r as { code?: unknown }).code ?? '').trim()) || ('query' in (r as object) && !String((r as { query?: unknown }).query ?? '').trim())));
      const c = keys.get(`${it.item_id}@${it.version}`);
      let f = 0;
      let objective = false;
      if (it.kind === 'mcq_single' || it.kind === 'mcq_multi') {
        objective = true;
        if (!blank && c) {
          const right = new Set(((c.answer as string[]) || []).map(String));
          const picked = Array.isArray(r) ? Array.from(new Set(r.map(String))) : [String(r)];
          if (it.kind === 'mcq_single') f = picked.length === 1 && right.has(picked[0]) ? 1 : 0;
          else {
            let good = 0;
            for (const p of picked) if (right.has(p)) good++;
            const bad = picked.length - good;
            f = partialMulti ? Math.max(0, (good - bad) / right.size) : good === right.size && bad === 0 ? 1 : 0;
          }
        }
      } else if (it.kind === 'numeric') {
        objective = true;
        if (!blank && c) {
          const want = c.answer as { value: number; tolerance: number };
          const got = Number(String(r).split(',').join('').trim());
          f = Number.isFinite(got) && Math.abs(got - want.value) <= want.tolerance + 1e-9 ? 1 : 0;
        }
      } else if (it.kind === 'fill') {
        objective = true;
        if (!blank && c) {
          const want = c.answer as { accepted: string[]; case_sensitive: boolean };
          const norm = (x: unknown) => {
            const t = String(x ?? '').trim().split(/\s+/).join(' ');
            return want.case_sensitive ? t : t.toLowerCase();
          };
          const g = norm(r);
          f = g !== '' && want.accepted.some((x) => norm(x) === g) ? 1 : 0;
        }
      } else {
        f = fixed.get(it.item_id) ?? 0;
      }
      if (f > 0) total += sec.marks.correct * f;
      else if (objective && !blank) total += sec.marks.wrong;
    }
  }
  return Math.round(total * 100) / 100;
}

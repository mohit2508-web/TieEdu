/**
 * TiEEdu Exam E8d-1: timed sections (pure, no I/O).
 *
 * When a blueprint has `timed_sections`, each section has its own server
 * deadline. The stored state is (section_index, section_started_at); the
 * section that is current NOW is worked out from it on every call:
 * - a section ends at its start + its minutes; the next one starts AT that
 *   deadline, so being offline or idle gains nothing;
 * - moving on early starts the next section at that moment;
 * - extra time and paused time move the current section's start later, which
 *   extends it;
 * - every deadline is capped by the attempt's overall end (ends_at).
 * Answers are accepted only for the current section, plus the section that
 * just ended within the usual network grace (an answer in flight at the bell).
 */
export interface SectionClock {
  /** Index of the current section. */
  index: number;
  startedAt: Date;
  endsAt: Date;
  /** True when this is the last section. */
  last: boolean;
}

export function currentSection(planMinutes: number[], storedIndex: number, storedStart: Date, overallEnd: Date, now: Date): SectionClock {
  const n = planMinutes.length;
  let index = Math.max(0, Math.min(n - 1, storedIndex));
  let start = storedStart;
  let end = new Date(start.getTime() + planMinutes[index] * 60_000);
  while (index < n - 1 && now.getTime() >= end.getTime()) {
    index++;
    start = end;
    end = new Date(start.getTime() + planMinutes[index] * 60_000);
  }
  return { index, startedAt: start, endsAt: new Date(Math.min(end.getTime(), overallEnd.getTime())), last: index === n - 1 };
}

/**
 * May an answer (or a code run) for an item in section `itemSection` be
 * accepted now? `movedOnByChoice`: the candidate finished the previous
 * section themselves, so it is locked at once (the grace is only for an
 * answer in flight when the time ran out).
 */
export function sectionWritable(itemSection: number, clock: SectionClock, now: Date, graceMs: number, movedOnByChoice = false): boolean {
  if (itemSection === clock.index) return true;
  if (movedOnByChoice) return false;
  // The section that just ended: its deadline is the current section's start.
  return itemSection === clock.index - 1 && now.getTime() <= clock.startedAt.getTime() + graceMs;
}

/** The overall end after moving on early to section `nextIndex` at `now`: never later than before. */
export function endAfterMovingOn(planMinutes: number[], nextIndex: number, now: Date, overallEnd: Date): Date {
  const remaining = planMinutes.slice(nextIndex).reduce((a, b) => a + b, 0);
  return new Date(Math.min(overallEnd.getTime(), now.getTime() + remaining * 60_000));
}

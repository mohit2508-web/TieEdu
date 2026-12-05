import crypto from 'node:crypto';

/**
 * TiEEdu Exam E6a: double marking of written, file and audio answers
 * (TIEEDU_EXAM_PORTAL_PLAN.md §4.5, E6). Pure: no I/O.
 *
 * - Two markers mark each answer on their own: neither sees the other's mark
 *   nor who the candidate is.
 * - If the two marks are within MARK_GAP of the maximum, the average counts.
 * - Otherwise a third marker marks it, and the average of the two closest
 *   marks counts (the odd one out is dropped).
 * - Marks are in steps of 0.5 between 0 and the question's marks.
 */

export const MARK_GAP = 0.2;

export interface Mark { markerId: string; points: number; max: number }
export type MarkState = 'needs_first' | 'needs_second' | 'needs_third' | 'final';

export function markState(marks: Mark[]): { state: MarkState; fraction: number | null } {
  const ms = marks.slice(0, 3);
  if (ms.length === 0) return { state: 'needs_first', fraction: null };
  if (ms.length === 1) return { state: 'needs_second', fraction: null };
  const max = ms[0].max || 1;
  const f = (p: number) => Math.round((p / max) * 10000) / 10000;
  if (ms.length === 2) {
    const [a, b] = ms;
    if (Math.abs(a.points - b.points) <= MARK_GAP * max + 1e-9) return { state: 'final', fraction: f((a.points + b.points) / 2) };
    return { state: 'needs_third', fraction: null };
  }
  const p = ms.map((m) => m.points).sort((x, y) => x - y);
  const low = p[1] - p[0];
  const high = p[2] - p[1];
  return { state: 'final', fraction: f(low <= high ? (p[0] + p[1]) / 2 : (p[1] + p[2]) / 2) };
}

export function validPoints(points: unknown, max: number): number | null {
  const n = Number(points);
  if (!Number.isFinite(n) || n < 0 || n > max) return null;
  if (Math.abs(n * 2 - Math.round(n * 2)) > 1e-9) return null;
  return n;
}

/** What a marker sees instead of the candidate: a short code, the same for one answer. */
export const answerCode = (attemptId: string, itemId: string) => crypto.createHash('sha256').update(`${attemptId}|${itemId}`).digest('hex').slice(0, 8).toUpperCase();

/** Words in a written answer (for the limit shown to markers). */
export const wordCount = (s: string) => (String(s).trim().match(/\S+/g) || []).length;

/**
 * TiEEdu Exam E7a: contest rules (TIEEDU_EXAM_PORTAL_PLAN.md §4.7). Pure: no I/O.
 *
 * - Ranking: higher score first; on a tie, less time used; equal both = same rank.
 *   Coding contests are IOI-style (part marks from tests), not ICPC-style.
 * - Teams: the team's score is the sum of its members' scores (time: the sum too).
 * - The public board freezes for the last N minutes: it shows only what was
 *   submitted before the freeze. Staff always see the live board.
 * - Final ranks only after the integrity check: invalid attempts are removed,
 *   and results are published only when no review is open.
 * - Certificates: winners (top N ranks), merit (top X% after winners),
 *   participation (everyone else who submitted and was not invalid).
 */

export const CONTEST_FORMATS = ['quiz', 'coding'] as const;
export type ContestFormat = (typeof CONTEST_FORMATS)[number];
export const CERT_KINDS = ['winner', 'merit', 'participation'] as const;
export type CertKind = (typeof CERT_KINDS)[number];

export interface EntryResult {
  candidateId: string;
  teamId: string | null;
  board: string; // the public leaderboard name
  submittedAt: Date | null;
  score: number | null; // null = did not submit (or not final yet)
  timeMs: number | null;
  integrity: 'clear' | 'review' | 'invalid' | null;
}
export interface Row { key: string; board: string; members: string[]; score: number; timeMs: number; rank: number; underReview: boolean }

export function freezeAt(endsAt: Date, freezeMinutes: number): Date {
  return new Date(endsAt.getTime() - Math.max(0, freezeMinutes) * 60_000);
}

/** Builds the board. `upTo` = only submissions up to that moment (the frozen view). */
export function leaderboard(entries: EntryResult[], teams: Map<string, string>, opts: { upTo?: Date | null; final?: boolean } = {}): Row[] {
  const counted = entries.filter((e) => e.score !== null && e.submittedAt && (!opts.upTo || e.submittedAt <= opts.upTo) && e.integrity !== 'invalid');
  const groups = new Map<string, { board: string; members: string[]; score: number; timeMs: number; underReview: boolean }>();
  for (const e of counted) {
    const key = e.teamId ? `team:${e.teamId}` : `solo:${e.candidateId}`;
    const g = groups.get(key) ?? { board: e.teamId ? teams.get(e.teamId) ?? 'Team' : e.board, members: [], score: 0, timeMs: 0, underReview: false };
    g.members.push(e.board);
    g.score += e.score!;
    g.timeMs += e.timeMs ?? 0;
    g.underReview ||= e.integrity === 'review';
    groups.set(key, g);
  }
  const rows = [...groups].map(([key, g]) => ({ key, ...g, score: Math.round(g.score * 100) / 100, rank: 0 }));
  rows.sort((a, b) => b.score - a.score || a.timeMs - b.timeMs || a.board.localeCompare(b.board));
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    r.rank = prev && prev.score === r.score && prev.timeMs === r.timeMs ? prev.rank : i + 1;
  });
  return rows;
}

/** Who gets which certificate, from the final board. */
export function certificates(rows: Row[], winners: number, meritPercent: number): Map<string, { kind: CertKind; rank: number }> {
  const out = new Map<string, { kind: CertKind; rank: number }>();
  const meritCut = Math.ceil((rows.length * Math.max(0, meritPercent)) / 100);
  for (const r of rows) {
    const kind: CertKind = r.rank <= winners ? 'winner' : r.rank <= meritCut ? 'merit' : 'participation';
    out.set(r.key, { kind, rank: r.rank });
  }
  return out;
}

/** Public leaderboard names: 3–30 letters, digits, spaces, . _ - (no e-mails or links). */
export function cleanBoardName(raw: unknown): string | null {
  const s = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (s.length < 3 || s.length > 30) return null;
  // \p{M}: vowel signs in Indian scripts (रवि, ਗੁਰ) are marks, not letters.
  if (!/^[\p{L}\p{M}\p{N} ._-]+$/u.test(s)) return null;
  if (/@|https?:|www\./i.test(s)) return null;
  return s;
}

export const slugOk = (s: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && s.length >= 3 && s.length <= 60;

// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Classrooms for schools (AGENTIC_PLAYGROUND_PLAN.md §10.1, phase 4 part 1).
 * Children join with a class code and a picture password: no email, no
 * phone, first name only. Shared by the server and the browser.
 */

/** Twelve pictures; a password is three of them in order. */
export const PICTURES = [
  { id: 0, emoji: '🐶', label: 'dog' },
  { id: 1, emoji: '🐱', label: 'cat' },
  { id: 2, emoji: '🦁', label: 'lion' },
  { id: 3, emoji: '🐘', label: 'elephant' },
  { id: 4, emoji: '🍎', label: 'apple' },
  { id: 5, emoji: '🍌', label: 'banana' },
  { id: 6, emoji: '⚽', label: 'ball' },
  { id: 7, emoji: '🚀', label: 'rocket' },
  { id: 8, emoji: '🌈', label: 'rainbow' },
  { id: 9, emoji: '⭐', label: 'star' },
  { id: 10, emoji: '🌻', label: 'sunflower' },
  { id: 11, emoji: '🚲', label: 'bicycle' },
] as const;

export const PASSWORD_LENGTH = 3;

export const CLASS_LIMITS = {
  classesPerTeacher: 10,
  studentsPerClass: 40,
  className: 40,
  studentName: 24,
  assignments: 30,
  /** Wrong picture passwords before the student is locked for a while. */
  maxFails: 5,
  lockMinutes: 5,
  workBytes: 64_000,
};

export const GRADES = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

/** Codes avoid look-alike characters (0/O, 1/I/L). */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
export const normalizeCode = (raw: unknown) =>
  String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, CODE_LENGTH);
export const isCode = (c: string) => c.length === CODE_LENGTH && [...c].every((ch) => CODE_ALPHABET.includes(ch));
/** Shown as ABC-123 so children can read it off the board. */
export const prettyCode = (c: string) => `${c.slice(0, 3)}-${c.slice(3)}`;

/**
 * A child's display name: a first name and maybe an initial, letters only.
 * Returns the cleaned name, or an error in plain words.
 */
export function cleanStudentName(raw: unknown): { name?: string; error?: string } {
  const name = String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!name) return { error: 'Type a name.' };
  if (name.length > CLASS_LIMITS.studentName) return { error: `"${name.slice(0, 30)}" is too long. Use a first name and an initial.` };
  if (!/^[\p{L}][\p{L}\p{M} .'-]*$/u.test(name)) return { error: `"${name}" can only have letters, spaces, dots and dashes.` };
  if (/@|\d{4,}/.test(name)) return { error: 'Use a first name only: no email or phone.' };
  return { name };
}

export const isPassword = (p: unknown): p is number[] =>
  Array.isArray(p) && p.length === PASSWORD_LENGTH && p.every((x) => Number.isInteger(x) && x >= 0 && x < PICTURES.length);

/** A child's progress on one mission, as the teacher sees it. */
export interface MissionProgress {
  mission_id: string;
  stars: number;
  runs: number;
  /** Runs since the best stars last went up. */
  runs_since_best: number;
  hints: number;
  last_run_at: string | null;
}

/** Stuck: still no star after a few tries or a few hints. */
export const isStuck = (p: Pick<MissionProgress, 'stars' | 'runs' | 'hints'>) => p.stars === 0 && (p.runs >= 3 || p.hints >= 3);

export interface LiveState {
  mission_id: string | null;
  paused: boolean;
  started_at: string;
}

export interface Assignment {
  mission_id: string;
  due: string | null;
  added_at: string;
}

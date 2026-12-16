// ============================================================================
// Reading settings for the lesson reader (COURSE_READING_REDESIGN_PLAN.md §3,
// phase 2): font, text size, line spacing, page colour, lite mode and the
// read-aloud speed. Kept per device in localStorage under the same key the old
// toolbar used, so a learner's choices carry over; the old shape is converted.
// ============================================================================

import React from 'react';

export type ReaderFont = 'mukta' | 'literata' | 'source' | 'atkinson';
export type ReaderSpacing = 'compact' | 'normal' | 'relaxed';
export type ReaderPaper = 'paper' | 'white' | 'night';

export interface ReaderPrefs {
  font: ReaderFont;
  /** Lesson text size in px. */
  size: number;
  spacing: ReaderSpacing;
  paper: ReaderPaper;
  /** Hide images, video and embeds to save data. */
  lite: boolean;
  /** Read-aloud speed. */
  rate: number;
}

export const READER_SIZE_MIN = 16;
export const READER_SIZE_MAX = 24;

export const READER_DEFAULTS: ReaderPrefs = {
  font: 'mukta',
  size: 18,
  spacing: 'normal',
  paper: 'paper',
  lite: false,
  rate: 1,
};

export const READER_FONTS: { id: ReaderFont; label: string; cssVar: string }[] = [
  { id: 'mukta', label: 'Mukta', cssVar: 'var(--font-body)' },
  { id: 'literata', label: 'Literata', cssVar: 'var(--font-read-serif)' },
  { id: 'source', label: 'Source Sans', cssVar: 'var(--font-read-sans)' },
  { id: 'atkinson', label: 'Easy to read', cssVar: 'var(--font-read-easy)' },
];

export const READER_SPACINGS: { id: ReaderSpacing; label: string; value: number }[] = [
  { id: 'compact', label: 'Compact', value: 1.5 },
  { id: 'normal', label: 'Normal', value: 1.7 },
  { id: 'relaxed', label: 'Relaxed', value: 1.9 },
];

export const READER_PAPERS: { id: ReaderPaper; label: string }[] = [
  { id: 'paper', label: 'Paper' },
  { id: 'white', label: 'White' },
  { id: 'night', label: 'Night' },
];

const KEY = 'tieedu.reader.v1';
const RATES = [0.8, 1, 1.25];

const clampSize = (n: number) => Math.min(READER_SIZE_MAX, Math.max(READER_SIZE_MIN, Math.round(n)));

/**
 * Read a stored value in either shape. The first toolbar stored
 * `{ size: 'md'|'lg'|'xl', contrast, easyFont, lite, rate }`; its zoom steps
 * (1, 1.15, 1.3 of 16px body text) map to 18, 20 and 22px, the easy font to
 * Atkinson, and high contrast to the White page, whose muted text is darker.
 */
export function parseReaderPrefs(raw: unknown): ReaderPrefs {
  if (!raw || typeof raw !== 'object') return READER_DEFAULTS;
  const p = raw as Record<string, unknown>;
  const legacySize = { md: 18, lg: 20, xl: 22 } as Record<string, number>;
  const size =
    typeof p.size === 'number' ? clampSize(p.size) : legacySize[String(p.size)] ?? READER_DEFAULTS.size;
  const font: ReaderFont = READER_FONTS.some((f) => f.id === p.font)
    ? (p.font as ReaderFont)
    : p.easyFont
      ? 'atkinson'
      : 'mukta';
  const spacing: ReaderSpacing = READER_SPACINGS.some((s) => s.id === p.spacing)
    ? (p.spacing as ReaderSpacing)
    : 'normal';
  const paper: ReaderPaper = READER_PAPERS.some((s) => s.id === p.paper)
    ? (p.paper as ReaderPaper)
    : p.contrast
      ? 'white'
      : 'paper';
  return {
    font,
    size,
    spacing,
    paper,
    lite: !!p.lite,
    rate: RATES.includes(Number(p.rate)) ? Number(p.rate) : 1,
  };
}

function load(): ReaderPrefs {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? parseReaderPrefs(JSON.parse(raw)) : READER_DEFAULTS;
  } catch {
    return READER_DEFAULTS;
  }
}

function save(p: ReaderPrefs) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage blocked: settings last for this page only */
  }
}

/** The settings, starting from the defaults on the server and loaded after mount. */
export function useReaderPrefs(): [ReaderPrefs, (patch: Partial<ReaderPrefs>) => void] {
  const [prefs, setPrefs] = React.useState<ReaderPrefs>(READER_DEFAULTS);
  React.useEffect(() => setPrefs(load()), []);
  const update = React.useCallback((patch: Partial<ReaderPrefs>) => {
    setPrefs((p) => {
      const next = { ...p, ...patch, size: clampSize(patch.size ?? p.size) };
      save(next);
      return next;
    });
  }, []);
  return [prefs, update];
}

/** CSS variables and data attributes for the element that holds the lesson. */
export function readerScopeProps(prefs: ReaderPrefs): {
  style: React.CSSProperties;
  'data-paper': ReaderPaper;
  'data-lite'?: 'on';
} {
  const font = READER_FONTS.find((f) => f.id === prefs.font) ?? READER_FONTS[0];
  const lh = READER_SPACINGS.find((s) => s.id === prefs.spacing)?.value ?? 1.7;
  return {
    style: {
      ['--reader-size' as string]: `${prefs.size}px`,
      ['--reader-lh' as string]: String(lh),
      ['--reader-font' as string]: font.cssVar,
    },
    'data-paper': prefs.paper,
    ...(prefs.lite ? { 'data-lite': 'on' as const } : {}),
  };
}

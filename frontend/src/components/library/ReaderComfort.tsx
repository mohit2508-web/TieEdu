// ============================================================================
// Reading comfort for lessons (COURSE_LIBRARY_PLAN.md §6.1, §6.2, §10.5).
//
//   • Text size A / A+ / A++ (scales the whole lesson, kept per device)
//   • High contrast, and an easy-to-read font (Atkinson Hyperlegible)
//   • Read aloud — the browser's own speech, no cost, play/pause/stop + speed
//   • Lite mode — images stay hidden until switched back on (slow connections)
//   • Print / save as PDF — prints only the lesson
//   • "In simple words" box and the "Words in this lesson" glossary panel
//
// Settings live in localStorage, wrapped in try/catch: a private window or
// blocked storage just means defaults. Nothing here changes lesson content.
// ============================================================================

import React from 'react';
import { BookA, Contrast, Feather, Pause, Play, Printer, Square, Type, WifiOff } from 'lucide-react';

type Size = 'md' | 'lg' | 'xl';
export interface ReaderPrefs {
  size: Size;
  contrast: boolean;
  easyFont: boolean;
  lite: boolean;
  rate: number;
}
const DEFAULTS: ReaderPrefs = { size: 'md', contrast: false, easyFont: false, lite: false, rate: 1 };
const KEY = 'tieedu.reader.v1';

function loadPrefs(): ReaderPrefs {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const p = JSON.parse(raw);
    return {
      size: p.size === 'lg' || p.size === 'xl' ? p.size : 'md',
      contrast: !!p.contrast,
      easyFont: !!p.easyFont,
      lite: !!p.lite,
      rate: [0.8, 1, 1.25].includes(Number(p.rate)) ? Number(p.rate) : 1,
    };
  } catch {
    return DEFAULTS;
  }
}
function savePrefs(p: ReaderPrefs) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage blocked: settings last for this page only */
  }
}

let fontRequested = false;
function ensureEasyFont() {
  if (fontRequested || typeof document === 'undefined') return;
  fontRequested = true;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&display=swap';
  document.head.appendChild(link);
}

const ZOOM: Record<Size, number> = { md: 1, lg: 1.15, xl: 1.3 };

/** Splits text into speakable chunks (browsers cut very long utterances short). */
function chunks(text: string): string[] {
  const parts = text.replace(/\s+/g, ' ').match(/[^.!?।]+[.!?।]?/g) || [];
  const out: string[] = [];
  let cur = '';
  for (const p of parts) {
    if ((cur + p).length > 220) {
      if (cur) out.push(cur.trim());
      cur = p;
    } else cur += p;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const Btn: React.FC<{ pressed?: boolean; onClick: () => void; label: string; children: React.ReactNode; disabled?: boolean }> = ({
  pressed,
  onClick,
  label,
  children,
  disabled,
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={pressed}
    aria-label={label}
    title={label}
    disabled={disabled}
    className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-full border px-2.5 text-sm font-bold transition-colors disabled:opacity-40 ${
      pressed ? 'border-[var(--brand-sky)] bg-[var(--brand-sky)] text-white' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink)] hover:border-[var(--brand-sky)]'
    }`}
  >
    {children}
  </button>
);

/**
 * Wraps a lesson. Children render inside the scaled, themed reading area; the
 * toolbar sits above it and is left out of read-aloud and print.
 */
export const ReaderComfort: React.FC<{ children: React.ReactNode; extraTools?: React.ReactNode }> = ({ children, extraTools }) => {
  const [prefs, setPrefs] = React.useState<ReaderPrefs>(DEFAULTS);
  const [speaking, setSpeaking] = React.useState<'idle' | 'playing' | 'paused'>('idle');
  const area = React.useRef<HTMLDivElement | null>(null);
  const queue = React.useRef<string[]>([]);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  React.useEffect(() => setPrefs(loadPrefs()), []);
  React.useEffect(() => {
    if (prefs.easyFont) ensureEasyFont();
  }, [prefs.easyFont]);
  React.useEffect(
    () => () => {
      if (canSpeak) window.speechSynthesis.cancel();
    },
    [canSpeak]
  );

  const update = (patch: Partial<ReaderPrefs>) =>
    setPrefs((p) => {
      const next = { ...p, ...patch };
      savePrefs(next);
      return next;
    });

  const speakNext = React.useCallback(() => {
    const text = queue.current.shift();
    if (!text) {
      setSpeaking('idle');
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.rate = prefs.rate;
    u.lang = document.documentElement.lang || 'en-IN';
    u.onend = () => speakNext();
    u.onerror = () => setSpeaking('idle');
    window.speechSynthesis.speak(u);
  }, [prefs.rate]);

  const play = () => {
    if (!canSpeak || !area.current) return;
    if (speaking === 'paused') {
      window.speechSynthesis.resume();
      setSpeaking('playing');
      return;
    }
    window.speechSynthesis.cancel();
    queue.current = chunks(area.current.innerText || '');
    setSpeaking('playing');
    speakNext();
  };
  const pause = () => {
    window.speechSynthesis.pause();
    setSpeaking('paused');
  };
  const stop = () => {
    window.speechSynthesis.cancel();
    queue.current = [];
    setSpeaking('idle');
  };

  const print = () => {
    document.body.classList.add('print-lesson');
    const done = () => {
      document.body.classList.remove('print-lesson');
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    window.print();
  };

  const sizes: Size[] = ['md', 'lg', 'xl'];

  return (
    <div>
      <div role="toolbar" aria-label="Reading options" className="reader-tools mb-5 flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
        <span className="inline-flex items-center gap-1 pl-1 pr-0.5 text-xs font-bold text-[var(--text-muted)]">
          <Type size={14} aria-hidden /> Text
        </span>
        {sizes.map((s, i) => (
          <Btn key={s} pressed={prefs.size === s} onClick={() => update({ size: s })} label={`Text size ${['normal', 'large', 'extra large'][i]}`}>
            <span style={{ fontSize: 12 + i * 3 }}>A{'+'.repeat(i)}</span>
          </Btn>
        ))}
        <span aria-hidden className="mx-1 h-6 w-px bg-[var(--border-subtle)]" />
        <Btn pressed={prefs.contrast} onClick={() => update({ contrast: !prefs.contrast })} label="High contrast">
          <Contrast size={16} aria-hidden />
        </Btn>
        <Btn pressed={prefs.easyFont} onClick={() => update({ easyFont: !prefs.easyFont })} label="Easy-to-read font">
          <BookA size={16} aria-hidden />
        </Btn>
        <Btn pressed={prefs.lite} onClick={() => update({ lite: !prefs.lite })} label="Lite mode: hide images to save data">
          <WifiOff size={16} aria-hidden />
        </Btn>
        <Btn onClick={print} label="Print or save this lesson as PDF">
          <Printer size={16} aria-hidden />
        </Btn>
        {canSpeak && (
          <>
            <span aria-hidden className="mx-1 h-6 w-px bg-[var(--border-subtle)]" />
            {speaking === 'playing' ? (
              <Btn onClick={pause} label="Pause reading aloud" pressed>
                <Pause size={16} aria-hidden /> <span className="hidden sm:inline">Pause</span>
              </Btn>
            ) : (
              <Btn onClick={play} label={speaking === 'paused' ? 'Resume reading aloud' : 'Read this lesson aloud'}>
                <Play size={16} aria-hidden /> <span className="hidden sm:inline">{speaking === 'paused' ? 'Resume' : 'Read aloud'}</span>
              </Btn>
            )}
            {speaking !== 'idle' && (
              <Btn onClick={stop} label="Stop reading aloud">
                <Square size={14} aria-hidden />
              </Btn>
            )}
            <label className="sr-only" htmlFor="reader-rate">
              Reading speed
            </label>
            <select
              id="reader-rate"
              value={prefs.rate}
              onChange={(e) => update({ rate: Number(e.target.value) })}
              className="min-h-[40px] rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-bold text-[var(--ink)]"
            >
              <option value={0.8}>Slow</option>
              <option value={1}>Normal</option>
              <option value={1.25}>Fast</option>
            </select>
          </>
        )}
        {extraTools && <span className="ml-auto">{extraTools}</span>}
      </div>

      <div
        ref={area}
        className="reader-scope"
        data-contrast={prefs.contrast ? 'high' : undefined}
        data-lite={prefs.lite ? 'on' : undefined}
        style={{
          zoom: ZOOM[prefs.size],
          ...(prefs.easyFont ? { fontFamily: "'Atkinson Hyperlegible', system-ui, sans-serif" } : {}),
        }}
      >
        {children}
      </div>
    </div>
  );
};

/** The plain-language summary at the top of a lesson. */
export const SimpleSummary: React.FC<{ text?: string | null }> = ({ text }) => {
  if (!text || !text.trim()) return null;
  return (
    <aside aria-label="In simple words" className="mb-6 rounded-2xl border-l-4 border-[var(--brand-sky)] bg-[var(--bg-sky-soft,rgba(56,132,255,.08))] px-5 py-4">
      <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-link">
        <Feather size={14} aria-hidden /> In simple words
      </p>
      <p className="mt-1.5 text-base leading-relaxed text-[var(--ink)]">{text}</p>
    </aside>
  );
};

/** Glossary terms that actually appear in this lesson's text, with their meaning. */
export const LessonGlossary: React.FC<{ glossary: { term: string; meaning: string }[]; lessonText: string }> = ({ glossary, lessonText }) => {
  const hay = lessonText.toLowerCase();
  const found = glossary.filter((g) => g.term && hay.includes(g.term.toLowerCase())).slice(0, 12);
  if (!found.length) return null;
  return (
    <aside aria-labelledby="lesson-words" className="mb-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <h3 id="lesson-words" className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-[var(--text-muted)]">
        <BookA size={16} aria-hidden /> Words in this lesson
      </h3>
      <dl className="mt-3 space-y-2.5">
        {found.map((g) => (
          <div key={g.term}>
            <dt className="font-bold text-[var(--ink)]">{g.term}</dt>
            <dd className="text-sm leading-relaxed text-[var(--text-body)]">{g.meaning}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
};

/** All text a lesson's blocks carry, for the glossary match. */
export function lessonPlainText(blocks: { payload?: Record<string, any> }[] | undefined, extra: string[] = []): string {
  const out: string[] = [...extra];
  const walk = (v: unknown) => {
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  for (const b of blocks || []) walk(b.payload);
  return out.join(' ');
}

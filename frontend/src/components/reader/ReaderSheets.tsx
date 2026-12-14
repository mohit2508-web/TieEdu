import React from 'react';
import { Flag, Pause, Play, Printer, Square, WifiOff } from 'lucide-react';
import { Sheet } from '@/components/common/Sheet';
import { cn } from '@/lib/cn';
import {
  READER_FONTS,
  READER_PAPERS,
  READER_SIZE_MAX,
  READER_SIZE_MIN,
  READER_SPACINGS,
  type ReaderPrefs,
} from '@/lib/readerPrefs';
import type { SpeakState } from '@/components/reader/useReadAloud';

const choice = (on: boolean) =>
  cn(
    'focus-ring min-h-[48px] rounded-xl border px-3 text-base transition-colors',
    on
      ? 'border-2 border-[var(--brand-ink)] bg-[var(--color-secondary-soft,#D3EAE6)] font-semibold text-[var(--ink)]'
      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink)] hover:border-[var(--border-strong)]'
  );

const PAPER_SWATCH: Record<string, string> = {
  paper: 'bg-[#FFF8EE] text-[#2A1E14]',
  white: 'bg-white text-[#1F1A16]',
  night: 'bg-[#0F1E1C] text-[#F3EBDD]',
};

const FONT_STACK: Record<string, string> = Object.fromEntries(READER_FONTS.map((f) => [f.id, f.cssVar]));

const Label: React.FC<{ children: React.ReactNode; htmlFor?: string }> = ({ children }) => (
  <p className="mb-2 text-[15px] font-semibold text-[var(--ink)]">{children}</p>
);

/** The "Aa" sheet: font, size, line spacing and page colour. */
export const ReaderSettingsSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  prefs: ReaderPrefs;
  onChange: (patch: Partial<ReaderPrefs>) => void;
}> = ({ open, onClose, prefs, onChange }) => (
  <Sheet open={open} onClose={onClose} title="Reading settings" contentClassName="px-5 pb-6">
    <div className="space-y-5">
      <div role="group" aria-label="Font">
        <Label>Font</Label>
        <div className="grid grid-cols-2 gap-2">
          {READER_FONTS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={prefs.font === f.id}
              onClick={() => onChange({ font: f.id })}
              className={choice(prefs.font === f.id)}
              style={{ fontFamily: FONT_STACK[f.id] }}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <p className="flex-1 text-[15px] font-semibold text-[var(--ink)]">Text size</p>
        <button
          type="button"
          aria-label="Smaller text"
          disabled={prefs.size <= READER_SIZE_MIN}
          onClick={() => onChange({ size: prefs.size - 1 })}
          className={cn(choice(false), 'w-12 px-0 font-display text-[15px] font-semibold disabled:opacity-40')}
        >
          A
        </button>
        <output aria-live="polite" className="w-12 text-center text-base text-[var(--ink)]">
          {prefs.size}
        </output>
        <button
          type="button"
          aria-label="Larger text"
          disabled={prefs.size >= READER_SIZE_MAX}
          onClick={() => onChange({ size: prefs.size + 1 })}
          className={cn(choice(false), 'w-12 px-0 font-display text-[21px] font-semibold disabled:opacity-40')}
        >
          A
        </button>
      </div>

      <div role="group" aria-label="Line spacing">
        <Label>Line spacing</Label>
        <div className="grid grid-cols-3 gap-2">
          {READER_SPACINGS.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={prefs.spacing === s.id}
              onClick={() => onChange({ spacing: s.id })}
              className={choice(prefs.spacing === s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div role="group" aria-label="Page colour">
        <Label>Page colour</Label>
        <div className="grid grid-cols-3 gap-2">
          {READER_PAPERS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={prefs.paper === p.id}
              onClick={() => onChange({ paper: p.id })}
              className={cn(
                'focus-ring min-h-[48px] rounded-xl border text-base',
                PAPER_SWATCH[p.id],
                prefs.paper === p.id ? 'border-[3px] border-[var(--brand-sky)] font-semibold' : 'border-[var(--border-subtle)]'
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  </Sheet>
);

const Row: React.FC<{
  icon: React.ReactNode;
  label: string;
  hint?: string;
  onClick: () => void;
  pressed?: boolean;
}> = ({ icon, label, hint, onClick, pressed }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={pressed}
    className="focus-ring flex min-h-[56px] w-full items-center gap-3 rounded-xl px-3 text-left text-base text-[var(--ink)] transition-colors hover:bg-[var(--bg-surface-hover)]"
  >
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface-hover)] text-[var(--ink)]">
      {icon}
    </span>
    <span className="min-w-0 flex-1">
      <span className="block font-semibold">{label}</span>
      {hint && <span className="block text-sm text-[var(--text-muted)]">{hint}</span>}
    </span>
    {pressed !== undefined && (
      <span
        aria-hidden="true"
        className={cn(
          'h-6 w-10 shrink-0 rounded-full p-0.5 transition-colors',
          pressed ? 'bg-[var(--brand-ink)]' : 'bg-[var(--border-strong)]'
        )}
      >
        <span className={cn('block h-5 w-5 rounded-full bg-white transition-transform', pressed && 'translate-x-4')} />
      </span>
    )}
  </button>
);

/** The "⋯" sheet: read aloud, lite mode, print, report a mistake. */
export const ReaderMoreSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  prefs: ReaderPrefs;
  onChange: (patch: Partial<ReaderPrefs>) => void;
  speech: { supported: boolean; state: SpeakState; play: () => void; pause: () => void; stop: () => void };
  onPrint: () => void;
  onReport: () => void;
}> = ({ open, onClose, prefs, onChange, speech, onPrint, onReport }) => (
  <Sheet open={open} onClose={onClose} title="More" contentClassName="px-2 pb-5">
    {speech.supported && (
      <div className="mb-1 rounded-2xl border border-[var(--border-subtle)] p-2">
        <div className="flex items-center gap-2">
          {speech.state === 'playing' ? (
            <Row icon={<Pause size={18} aria-hidden />} label="Pause reading aloud" onClick={speech.pause} />
          ) : (
            <Row
              icon={<Play size={18} aria-hidden />}
              label={speech.state === 'paused' ? 'Resume reading aloud' : 'Read this lesson aloud'}
              hint="Uses your phone's own voice"
              onClick={() => {
                speech.play();
                onClose();
              }}
            />
          )}
          {speech.state !== 'idle' && (
            <button
              type="button"
              onClick={speech.stop}
              aria-label="Stop reading aloud"
              className="focus-ring flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] text-[var(--ink)]"
            >
              <Square size={16} aria-hidden />
            </button>
          )}
        </div>
        <div role="group" aria-label="Reading speed" className="grid grid-cols-3 gap-2 px-1 pb-1 pt-2">
          {[
            { v: 0.8, l: 'Slow' },
            { v: 1, l: 'Normal' },
            { v: 1.25, l: 'Fast' },
          ].map((r) => (
            <button
              key={r.v}
              type="button"
              aria-pressed={prefs.rate === r.v}
              onClick={() => onChange({ rate: r.v })}
              className={cn(choice(prefs.rate === r.v), 'min-h-[44px] text-[15px]')}
            >
              {r.l}
            </button>
          ))}
        </div>
      </div>
    )}
    <Row
      icon={<WifiOff size={18} aria-hidden />}
      label="Lite mode"
      hint="Hide pictures and video to save data"
      pressed={prefs.lite}
      onClick={() => onChange({ lite: !prefs.lite })}
    />
    <Row
      icon={<Printer size={18} aria-hidden />}
      label="Print or save as PDF"
      onClick={() => {
        onClose();
        onPrint();
      }}
    />
    <Row
      icon={<Flag size={18} aria-hidden />}
      label="Report a mistake"
      hint="Tell the author what looks wrong"
      onClick={() => {
        onClose();
        onReport();
      }}
    />
  </Sheet>
);

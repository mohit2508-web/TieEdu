import React, { useEffect, useState } from 'react';
import { timeLeft } from '@/lib/aiqApi';
import { aiqFontVars } from '@/styles/aiqFonts';

/**
 * AIQ India 2027 — shared look: a white, airy event microsite with navy ink
 * and electric blue (#305EFF), pastel section tints, thin display type
 * (TASA Orbiter) and small uppercase CTA chips. The TiEEdu logo keeps its own
 * colours. The AIQ pages keep this look in both the light and dark site themes.
 */

export const AIQ_COLORS = {
  ink: '#021C29',
  body: '#40566D',
  muted: '#5B6B7F',
  blue: '#305EFF',
  blueDeep: '#2950DA',
  blueNight: '#0B1F7A',
  paper: '#FFFFFF',
  mist: '#F4F7FB',
  mint: '#F2FAEE',
  teal: '#E4F1F2',
  sky: '#E8F0FB',
  line: '#E2E8F0',
  gold: '#A16207',
} as const;

/** Kept for older imports: the AIQ ground is now plain white. */
export const dotGrid: React.CSSProperties = { backgroundColor: '#FFFFFF' };

/*
 * Scoped rules for every AIQ page: the AIQ fonts replace the site's display
 * and body faces, and display headings are set thin and tightly tracked (the
 * pages keep their `font-display font-extrabold` classes; this softens them).
 */
const AIQ_SCOPE_CSS = `
.aiq-scope { --font-display: var(--aiq-display), system-ui, sans-serif; font-family: var(--aiq-body), system-ui, sans-serif; }
.aiq-scope .font-display { font-family: var(--aiq-display), system-ui, sans-serif; letter-spacing: -0.03em; }
.aiq-scope :is(h1, h2, h3, h4).font-display { font-weight: 400; }
.aiq-scope .font-display.font-extrabold, .aiq-scope .font-display.font-bold { font-weight: 500; }
.aiq-scope .aiq-serif { font-family: var(--aiq-serif), Georgia, serif; font-weight: 400; letter-spacing: -0.01em; }
.aiq-scope ::selection { background: #305EFF; color: #fff; }
@media (prefers-reduced-motion: reduce) { .aiq-scope *, .aiq-scope *::before, .aiq-scope *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; } }
`;

/** Every AIQ page sits in this: white ground, navy ink, the AIQ fonts. */
export const AiqShell: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  // tk-inherit-p: the global h1–h6 and p rules colour text for site pages; here they inherit the AIQ ink.
  <main className={`aiq-scope tk-inherit-p min-h-screen bg-white text-[#021C29] ${aiqFontVars} ${className}`}>
    <style dangerouslySetInnerHTML={{ __html: AIQ_SCOPE_CSS }} />
    {children}
  </main>
);

/** Primary action: a solid blue chip with small capitals (Razorpay-style CTA), 48px tall for thumbs. */
export const aiqBtn =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[6px] bg-[#305EFF] px-6 py-3 text-sm font-semibold uppercase tracking-[0.06em] text-white transition hover:bg-[#2950DA] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#305EFF] disabled:cursor-not-allowed disabled:opacity-60';
export const aiqBtnGhost =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[6px] border border-[#021C29]/20 bg-white px-6 py-3 text-sm font-semibold uppercase tracking-[0.06em] text-[#021C29] transition hover:border-[#021C29]/50 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#305EFF]';
/** White chip on blue panels. */
export const aiqBtnOnBlue =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[6px] bg-white px-6 py-3 text-sm font-semibold uppercase tracking-[0.06em] text-[#021C29] transition hover:bg-[#E8F0FB] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
export const aiqCard = 'rounded-[20px] border border-[#E2E8F0] bg-white';
/** Slash label, e.g. "/HOW IT WORKS". */
export const aiqEyebrow = "text-xs font-semibold uppercase tracking-[0.08em] text-[#305EFF] before:content-['/']";
export const aiqInput =
  'mt-1 w-full rounded-[10px] border border-[#D7DEE8] bg-white px-4 py-3 text-base text-[#021C29] placeholder:text-[#94A3B8] focus:border-[#305EFF] focus:outline-none focus:ring-2 focus:ring-[#305EFF]/25';

/** Ticks once a second; null on the server and the first client frame (no hydration mismatch). */
export function useNow(intervalMs = 1000): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

const pad = (n: number) => String(n).padStart(2, '0');

export const Countdown: React.FC<{ target: string; size?: 'lg' | 'md'; label?: string }> = ({ target, size = 'lg', label }) => {
  const now = useNow();
  const t = now === null ? null : timeLeft(target, now);
  const units = [
    { v: t ? pad(t.days) : '--', l: 'Days' },
    { v: t ? pad(t.hours) : '--', l: 'Hours' },
    { v: t ? pad(t.minutes) : '--', l: 'Mins' },
    { v: t ? pad(t.seconds) : '--', l: 'Secs' },
  ];
  const big = size === 'lg';
  return (
    <div role="timer" aria-label={label || 'Countdown'}>
      {label && <p className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#5B6B7F]">{label}</p>}
      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        {units.map((u) => (
          <div key={u.l} className={`rounded-[14px] bg-[#F4F7FB] text-center text-[#021C29] ${big ? 'px-2 py-4 sm:py-5' : 'px-1 py-3'}`}>
            <div className={`font-display tabular-nums leading-none tracking-[-0.04em] ${big ? 'text-4xl sm:text-5xl' : 'text-3xl sm:text-4xl'}`}>{u.v}</div>
            <div className="mt-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5B6B7F]">{u.l}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

/** The neural motif from the posters. Decorative. */
export const NeuralArt: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg aria-hidden="true" viewBox="0 0 620 620" className={className}>
    <g stroke="#305EFF" strokeOpacity="0.28" strokeWidth="1.5" fill="none">
      <path d="M310 310 L120 180 M310 310 L230 70 M310 310 L430 90 M310 310 L560 230 M310 310 L540 420 M310 310 L400 560 M310 310 L200 520 M310 310 L70 380 M120 180 L230 70 L430 90 L560 230 L540 420 L400 560 L200 520 L70 380 Z" />
    </g>
    <circle cx="310" cy="310" r="210" stroke="#305EFF" strokeOpacity="0.14" strokeWidth="1.5" fill="none" />
    <circle cx="310" cy="310" r="290" stroke="#021C29" strokeOpacity="0.06" strokeWidth="1.5" fill="none" />
    <g fill="#FFFFFF" stroke="#305EFF" strokeWidth="3">
      {[[120, 180], [230, 70], [430, 90], [560, 230], [540, 420], [400, 560], [200, 520], [70, 380]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="9" />
      ))}
    </g>
    <circle cx="310" cy="310" r="16" fill="#305EFF" />
  </svg>
);

const BADGE_TONE: Record<string, string> = {
  champion: '#A16207', finalist: '#475569', elite: '#6D28D9', star: '#2F6FEB', certified: '#047857',
  early_bird: '#B45309', practice_streak: '#C2410C', squad_leader: '#BE185D', warmup_topper: '#0F766E', ambassador: '#A16207',
};

export const BadgeChip: React.FC<{ id: string; label: string }> = ({ id, label }) => {
  const c = BADGE_TONE[id] || '#5B6B7F';
  return (
    <span className="inline-flex items-center gap-2 rounded-full border-2 px-3 py-1.5 text-sm font-bold" style={{ borderColor: c, color: c }}>
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill={c}><path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z" /></svg>
      {label}
    </span>
  );
};

/** Keeps ?ref, ?inst and ?utm_source across sign-up, so the register form still has them. */
export function rememberCampaignParams(query: Record<string, any>) {
  try {
    const keep = (k: string, v: unknown) => {
      const s = typeof v === 'string' ? v.trim().slice(0, 40) : '';
      if (s) localStorage.setItem(k, s);
    };
    keep('aiq_ref', query.ref);
    keep('aiq_inst', query.inst);
    keep('aiq_src', query.utm_source || query.src);
  } catch { /* private mode */ }
}

export function readCampaignParams(): { ref: string; inst: string; source: string } {
  try {
    return { ref: localStorage.getItem('aiq_ref') || '', inst: localStorage.getItem('aiq_inst') || '', source: localStorage.getItem('aiq_src') || '' };
  } catch {
    return { ref: '', inst: '', source: '' };
  }
}

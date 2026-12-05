import React, { useEffect, useState } from 'react';
import { timeLeft } from '@/lib/aiqApi';

/**
 * AIQ India 2027 — shared look (matches the AIQ design kit): deep ink ground,
 * the TiEEdu brand orange, warm gold for awards. The AIQ pages keep this look
 * in both the light and dark site themes, like an event microsite.
 */

export const AIQ_COLORS = {
  ink: '#0B0D14',
  panel: '#121520',
  text: '#F5F3EE',
  muted: '#A3A8B8',
  orange: '#F84109',
  orangeHover: '#FF6A3D',
  gold: '#F2C14E',
  line: 'rgba(245,243,238,0.16)',
} as const;

export const dotGrid: React.CSSProperties = {
  backgroundColor: AIQ_COLORS.ink,
  backgroundImage: 'radial-gradient(rgba(255,255,255,0.07) 1.3px, transparent 1.3px)',
  backgroundSize: '28px 28px',
};

/** Full-width dark section used by every AIQ page. */
export const AiqShell: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  // tk-inherit-p: the global h1–h6 and p rules colour text for light pages; here it inherits the light ink.
  <main className={`tk-inherit-p min-h-screen text-[#F5F3EE] ${className}`} style={dotGrid}>
    {children}
  </main>
);

export const aiqBtn =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#F84109] px-7 py-3 font-display text-base font-extrabold text-[#0B0D14] transition hover:bg-[#FF6A3D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C14E] disabled:cursor-not-allowed disabled:opacity-60';
export const aiqBtnGhost =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-white/30 px-6 py-3 font-semibold text-[#F5F3EE] transition hover:border-white/60 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C14E]';
export const aiqCard = 'rounded-2xl border border-white/15 bg-[#121520]';
export const aiqEyebrow = 'text-xs font-bold uppercase tracking-[0.22em] text-[#F84109]';
export const aiqInput =
  'mt-1 w-full rounded-xl border border-white/20 bg-[#0B0D14] px-4 py-3 text-base text-[#F5F3EE] placeholder:text-[#7D8396] focus:border-[#F84109] focus:outline-none focus:ring-2 focus:ring-[#F84109]/40';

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
      {label && <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-[#A3A8B8]">{label}</p>}
      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        {units.map((u) => (
          <div key={u.l} className={`${aiqCard} text-center ${big ? 'px-2 py-4 sm:py-5' : 'px-1 py-3'}`}>
            <div className={`font-display font-extrabold tabular-nums leading-none ${big ? 'text-4xl sm:text-5xl' : 'text-2xl sm:text-3xl'}`}>{u.v}</div>
            <div className="mt-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#A3A8B8]">{u.l}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

/** The neural motif from the posters. Decorative. */
export const NeuralArt: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg aria-hidden="true" viewBox="0 0 620 620" className={className}>
    <g stroke="#F84109" strokeOpacity="0.32" strokeWidth="1.5" fill="none">
      <path d="M310 310 L120 180 M310 310 L230 70 M310 310 L430 90 M310 310 L560 230 M310 310 L540 420 M310 310 L400 560 M310 310 L200 520 M310 310 L70 380 M120 180 L230 70 L430 90 L560 230 L540 420 L400 560 L200 520 L70 380 Z" />
    </g>
    <circle cx="310" cy="310" r="210" stroke="#F84109" strokeOpacity="0.16" strokeWidth="1.5" fill="none" />
    <circle cx="310" cy="310" r="290" stroke="#F5F3EE" strokeOpacity="0.06" strokeWidth="1.5" fill="none" />
    <g fill="#0B0D14" stroke="#F84109" strokeWidth="3">
      {[[120, 180], [230, 70], [430, 90], [560, 230], [540, 420], [400, 560], [200, 520], [70, 380]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="9" />
      ))}
    </g>
    <circle cx="310" cy="310" r="16" fill="#F84109" />
  </svg>
);

const BADGE_TONE: Record<string, string> = {
  champion: '#F2C14E', finalist: '#D9DCE3', elite: '#B69CFF', star: '#6FA8FF', certified: '#3CC8B4',
  early_bird: '#FFB547', practice_streak: '#F84109', squad_leader: '#FF7AB6', warmup_topper: '#9EE8DD', ambassador: '#F2C14E',
};

export const BadgeChip: React.FC<{ id: string; label: string }> = ({ id, label }) => {
  const c = BADGE_TONE[id] || '#A3A8B8';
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

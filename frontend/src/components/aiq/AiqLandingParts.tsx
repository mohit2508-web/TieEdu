import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow, useNow } from '@/components/aiq/AiqUi';
import { AIQ_SAMPLE_QUESTIONS, AIQ_TEASER_YOUTUBE_ID } from '@/components/aiq/aiqContent';
import { AIQ_SPEAKER_SLOTS } from '@/components/aiq/speakers';
import { aiqStateBoard } from '@/lib/aiqApi';
import { countdownPhrase, googleCalendarUrl, icsText, istDay } from '@/lib/aiqCalendar';

/**
 * Landing-page pieces for AIQ India 2026 (AIQ_NEXT_LEVEL_PLAN.md Phase 1).
 */

// ---------------------------------------------------------------------------
// §1.5 countdown line and Add to calendar
// ---------------------------------------------------------------------------

export const CountdownPhrase: React.FC<{ className?: string }> = ({ className = '' }) => {
  const now = useNow(60_000);
  const line = now === null ? null : countdownPhrase(now);
  if (!line) return null;
  return <p className={`font-display font-extrabold text-[#F2C14E] ${className}`}>{line}</p>;
};

export const AddToCalendar: React.FC<{ className?: string }> = ({ className = '' }) => {
  const saveIcs = () => {
    const url = URL.createObjectURL(new Blob([icsText()], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'AIQ-India-2026.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 text-sm ${className}`}>
      <span className="font-semibold text-[#A3A8B8]">Add to calendar:</span>
      <a href={googleCalendarUrl()} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#FF6A3D] underline underline-offset-2">Google</a>
      <button type="button" onClick={saveIcs} className="font-semibold text-[#FF6A3D] underline underline-offset-2">Apple / Outlook (.ics)</button>
    </div>
  );
};

// ---------------------------------------------------------------------------
// §1.5 teaser video (only when an id is set)
// ---------------------------------------------------------------------------

export const TeaserButton: React.FC = () => {
  const [open, setOpen] = useState(false);
  if (!AIQ_TEASER_YOUTUBE_ID) return null;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={aiqBtnGhost}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
        Watch the 30-second teaser
      </button>
    );
  }
  return (
    <div className="mt-4 w-full overflow-hidden rounded-2xl border border-white/15" style={{ aspectRatio: '16 / 9' }}>
      <iframe
        className="h-full w-full"
        src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(AIQ_TEASER_YOUTUBE_ID)}?autoplay=1&rel=0`}
        title="AIQ India 2026 teaser"
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// §1.2 Try one now
// ---------------------------------------------------------------------------

export const TryOneNow: React.FC<{ ctaHref: string; ctaLabel: string }> = ({ ctaHref, ctaLabel }) => {
  const qs = AIQ_SAMPLE_QUESTIONS;
  const [i, setI] = useState(0);
  const [picks, setPicks] = useState<(number | null)[]>(() => qs.map(() => null));
  const done = i >= qs.length;
  const right = picks.filter((p, k) => p === qs[k]?.answer).length;

  if (!qs.length) return null;
  if (done) {
    return (
      <div className={`${aiqCard} p-6 text-center sm:p-8`}>
        <p className={aiqEyebrow}>Your sample score</p>
        <p className="mt-3 font-display text-6xl font-extrabold">{right}<span className="text-2xl text-[#A3A8B8]"> / {qs.length}</span></p>
        <p className="mt-3 text-lg text-[#C9CCD6]">{right === qs.length ? 'All right! You are ready for the real thing.' : 'Good start. The daily question and the practice test will get you ready.'}</p>
        <p className="mt-1 text-[#C9CCD6]">Find your real AIQ on Sunday 20 December.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href={ctaHref} className={aiqBtn}>{ctaLabel}</Link>
          <button type="button" onClick={() => { setPicks(qs.map(() => null)); setI(0); }} className={aiqBtnGhost}>Try again</button>
        </div>
      </div>
    );
  }

  const q = qs[i];
  const picked = picks[i];
  const answered = picked !== null;
  return (
    <div className={`${aiqCard} p-6 sm:p-8`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-[#A3A8B8]">{q.track}</p>
        <p className="text-sm tabular-nums text-[#A3A8B8]">Question {i + 1} of {qs.length}</p>
      </div>
      <h3 className="mt-3 font-display text-xl font-extrabold sm:text-2xl">{q.text}</h3>
      <div className="mt-5 grid gap-2" role="group" aria-label="Choose an answer">
        {q.options.map((o, k) => {
          const tone = !answered
            ? 'border-white/20 hover:border-[#F84109]'
            : k === q.answer ? 'border-[#3CC8B4] bg-[#3CC8B4]/10' : k === picked ? 'border-[#F84109] bg-[#F84109]/10' : 'border-white/10 opacity-70';
          return (
            <button
              key={k}
              type="button"
              disabled={answered}
              aria-pressed={picked === k}
              onClick={() => setPicks((p) => p.map((v, n) => (n === i ? k : v)))}
              className={`min-h-[48px] rounded-xl border-2 px-4 py-3 text-left transition ${tone}`}
            >
              <span className="mr-2 font-bold text-[#A3A8B8]">{String.fromCharCode(65 + k)}.</span>{o}
            </button>
          );
        })}
      </div>
      {answered && (
        <div className="mt-4" role="status">
          <p className="text-[#C9CCD6]"><b className={picked === q.answer ? 'text-[#3CC8B4]' : 'text-[#FFB59A]'}>{picked === q.answer ? 'Correct!' : 'Not quite.'}</b> {q.explanation}</p>
          <button type="button" onClick={() => setI(i + 1)} className={`${aiqBtn} mt-4`}>{i + 1 < qs.length ? 'Next question' : 'See my score'}</button>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// §1.5 speaker reveal, one slot at a time
// ---------------------------------------------------------------------------

const fmtDay = (day: string) => new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

export const SpeakerSlots: React.FC = () => {
  const now = useNow(60_000);
  const today = now === null ? null : istDay(now);
  return (
    <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {AIQ_SPEAKER_SLOTS.map((s) => {
        const due = today !== null && today >= s.reveal;
        const shown = due && s.speaker;
        return (
          <div key={s.slot} className={`${aiqCard} p-5 text-center`}>
            {shown ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.speaker!.photo} alt={s.speaker!.name} className="mx-auto h-32 w-32 rounded-full object-cover ring-2 ring-[#F84109]" />
                <h3 className="mt-4 font-display text-lg font-extrabold">{s.speaker!.name}</h3>
                <p className="text-sm text-[#A3A8B8]">{s.speaker!.title}</p>
              </>
            ) : (
              <>
                <div className="mx-auto grid h-32 w-32 place-items-center rounded-full border-2 border-dashed border-white/25 bg-white/5" aria-hidden="true">
                  <svg width="56" height="56" viewBox="0 0 24 24" fill="rgba(245,243,238,0.25)"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z" /></svg>
                </div>
                <h3 className="mt-4 font-display text-lg font-extrabold text-[#C9CCD6]">{due ? 'Coming soon' : `Revealed on ${fmtDay(s.reveal)}`}</h3>
                <p className="text-sm text-[#A3A8B8]">International speaker · APD Academy</p>
              </>
            )}
            <p className="mt-2 text-sm font-semibold text-[#F2C14E]">{s.slot}</p>
          </div>
        );
      })}
    </div>
  );
};

// ---------------------------------------------------------------------------
// §1.3 India map: one tile per state, shaded by registrations
// ---------------------------------------------------------------------------

/** [state, short label, column, row] on a 9 × 7 tile grid, roughly where each state sits. */
const TILES: [string, string, number, number][] = [
  ['Jammu and Kashmir', 'JK', 1, 0], ['Ladakh', 'LA', 2, 0],
  ['Punjab', 'PB', 1, 1], ['Himachal Pradesh', 'HP', 2, 1], ['Uttarakhand', 'UK', 3, 1],
  ['Chandigarh', 'CH', 0, 2], ['Haryana', 'HR', 1, 2], ['Delhi', 'DL', 2, 2], ['Uttar Pradesh', 'UP', 3, 2], ['Bihar', 'BR', 4, 2], ['Sikkim', 'SK', 5, 2], ['Arunachal Pradesh', 'AR', 8, 2],
  ['Gujarat', 'GJ', 0, 3], ['Rajasthan', 'RJ', 1, 3], ['Madhya Pradesh', 'MP', 2, 3], ['Chhattisgarh', 'CG', 3, 3], ['Jharkhand', 'JH', 4, 3], ['West Bengal', 'WB', 5, 3], ['Meghalaya', 'ML', 6, 3], ['Assam', 'AS', 7, 3], ['Nagaland', 'NL', 8, 3],
  ['Dadra and Nagar Haveli and Daman and Diu', 'DD', 1, 4], ['Maharashtra', 'MH', 2, 4], ['Telangana', 'TG', 3, 4], ['Odisha', 'OD', 4, 4], ['Tripura', 'TR', 6, 4], ['Mizoram', 'MZ', 7, 4], ['Manipur', 'MN', 8, 4],
  ['Goa', 'GA', 1, 5], ['Karnataka', 'KA', 2, 5], ['Andhra Pradesh', 'AP', 3, 5],
  ['Lakshadweep', 'LD', 0, 6], ['Kerala', 'KL', 2, 6], ['Tamil Nadu', 'TN', 3, 6], ['Puducherry', 'PY', 4, 6], ['Andaman and Nicobar Islands', 'AN', 6, 6],
];

export const IndiaMap: React.FC = () => {
  const [rows, setRows] = useState<{ state: string; registrations: number }[] | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  useEffect(() => { aiqStateBoard().then((b) => setRows(b.rows)).catch(() => setRows([])); }, []);
  const counts = useMemo(() => new Map((rows || []).map((r) => [r.state, r.registrations])), [rows]);
  const max = Math.max(1, ...Array.from(counts.values()));
  const states = (rows || []).filter((r) => r.state !== 'Outside India' && r.registrations > 0);
  const total = (rows || []).reduce((n, r) => n + r.registrations, 0);
  const S = 56;
  const G = 6;
  const shown = hover ? `${hover}: ${(counts.get(hover) || 0).toLocaleString('en-IN')} registered` : 'Tap a state';

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <div className={`${aiqCard} p-4 sm:p-6`}>
        <svg
          viewBox={`0 0 ${9 * (S + G)} ${7 * (S + G)}`}
          className="w-full"
          role="img"
          aria-label={`Registrations by state. ${states.length} states and union territories have joined so far.`}
        >
          {TILES.map(([name, short, c, r]) => {
            const n = counts.get(name) || 0;
            // Square-root scale so one big state does not wash out the rest.
            const t = n ? 0.18 + 0.82 * Math.sqrt(n / max) : 0;
            return (
              <g
                key={name}
                transform={`translate(${c * (S + G)} ${r * (S + G)})`}
                onMouseEnter={() => setHover(name)}
                onMouseLeave={() => setHover(null)}
                onClick={() => setHover(name)}
                style={{ cursor: 'pointer' }}
              >
                <title>{`${name}: ${n.toLocaleString('en-IN')} registered`}</title>
                <rect width={S} height={S} rx={10} fill={n ? `rgba(248,65,9,${t.toFixed(3)})` : 'rgba(245,243,238,0.06)'} stroke={hover === name ? '#F2C14E' : 'rgba(245,243,238,0.14)'} strokeWidth={hover === name ? 3 : 1} />
                <text x={S / 2} y={S / 2 + 6} textAnchor="middle" fontSize="17" fontWeight="700" fill={t > 0.55 ? '#0B0D14' : '#F5F3EE'}>{short}</text>
              </g>
            );
          })}
        </svg>
        <p className="mt-3 text-center text-sm text-[#C9CCD6]" aria-live="polite">{shown}</p>
      </div>
      <div>
        <p className="font-display text-5xl font-extrabold tabular-nums">{total.toLocaleString('en-IN')}</p>
        <p className="text-[#A3A8B8]">students registered from {states.length} {states.length === 1 ? 'state' : 'states and UTs'}</p>
        {states.length ? (
          <ol className="mt-5 space-y-2">
            {states.slice(0, 5).map((s, i) => (
              <li key={s.state} className="flex items-center gap-3">
                <span className={`w-6 font-display text-lg font-extrabold ${i < 3 ? 'text-[#F2C14E]' : 'text-[#A3A8B8]'}`}>{i + 1}</span>
                <span className="flex-1">{s.state}</span>
                <span className="tabular-nums text-[#C9CCD6]">{s.registrations.toLocaleString('en-IN')}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-5 text-[#C9CCD6]">{rows === null ? 'Loading…' : 'Be the first from your state.'}</p>
        )}
        <p className="mt-5 text-sm text-[#A3A8B8]">Is your state on top? Share your link and pull it up the board.</p>
      </div>
    </div>
  );
};

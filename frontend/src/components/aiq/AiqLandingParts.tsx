import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow, useNow } from '@/components/aiq/AiqUi';
import { AIQ_SAMPLE_QUESTIONS, AIQ_TEASER_YOUTUBE_ID } from '@/components/aiq/aiqContent';
import { AIQ_SPEAKER_SLOTS } from '@/components/aiq/speakers';
import { countdownPhrase, googleCalendarUrl, icsText, istDay } from '@/lib/aiqCalendar';

/**
 * Landing-page pieces for AIQ India 2027 (AIQ_NEXT_LEVEL_PLAN.md Phase 1).
 */

// ---------------------------------------------------------------------------
// §1.5 countdown line and Add to calendar
// ---------------------------------------------------------------------------

export const CountdownPhrase: React.FC<{ className?: string; onBlue?: boolean }> = ({ className = '', onBlue = false }) => {
  const now = useNow(60_000);
  const line = now === null ? null : countdownPhrase(now);
  if (!line) return null;
  return <p className={`font-display font-extrabold ${onBlue ? 'text-white' : 'text-[#305EFF]'} ${className}`}>{line}</p>;
};

export const AddToCalendar: React.FC<{ className?: string }> = ({ className = '' }) => {
  const saveIcs = () => {
    const url = URL.createObjectURL(new Blob([icsText()], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'AIQ-India-2027.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 text-sm ${className}`}>
      <span className="font-semibold text-[#5B6B7F]">Add to calendar:</span>
      <a href={googleCalendarUrl()} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#2950DA] underline underline-offset-2">Google</a>
      <button type="button" onClick={saveIcs} className="font-semibold text-[#2950DA] underline underline-offset-2">Apple / Outlook (.ics)</button>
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
    <div className="mt-4 w-full overflow-hidden rounded-2xl border border-[#E2E8F0]" style={{ aspectRatio: '16 / 9' }}>
      <iframe
        className="h-full w-full"
        src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(AIQ_TEASER_YOUTUBE_ID)}?autoplay=1&rel=0`}
        title="AIQ India 2027 teaser"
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
        <p className="mt-3 font-display text-6xl font-extrabold">{right}<span className="text-2xl text-[#5B6B7F]"> / {qs.length}</span></p>
        <p className="mt-3 text-lg text-[#40566D]">{right === qs.length ? 'All right! You are ready for the real thing.' : 'Good start. The daily question and the practice test will get you ready.'}</p>
        <p className="mt-1 text-[#40566D]">Find your real AIQ on Friday 1 January.</p>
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
        <p className="text-sm font-semibold text-[#5B6B7F]">{q.track}</p>
        <p className="text-sm tabular-nums text-[#5B6B7F]">Question {i + 1} of {qs.length}</p>
      </div>
      <h3 className="mt-3 font-display text-xl font-extrabold sm:text-2xl">{q.text}</h3>
      <div className="mt-5 grid gap-2" role="group" aria-label="Choose an answer">
        {q.options.map((o, k) => {
          const tone = !answered
            ? 'border-[#D7DEE8] hover:border-[#305EFF]'
            : k === q.answer ? 'border-[#059669] bg-[#059669]/10' : k === picked ? 'border-[#305EFF] bg-[#305EFF]/10' : 'border-[#EDF1F6] opacity-70';
          return (
            <button
              key={k}
              type="button"
              disabled={answered}
              aria-pressed={picked === k}
              onClick={() => setPicks((p) => p.map((v, n) => (n === i ? k : v)))}
              className={`min-h-[48px] rounded-xl border-2 px-4 py-3 text-left transition ${tone}`}
            >
              <span className="mr-2 font-bold text-[#5B6B7F]">{String.fromCharCode(65 + k)}.</span>{o}
            </button>
          );
        })}
      </div>
      {answered && (
        <div className="mt-4" role="status">
          <p className="text-[#40566D]"><b className={picked === q.answer ? 'text-[#047857]' : 'text-[#C2410C]'}>{picked === q.answer ? 'Correct!' : 'Not quite.'}</b> {q.explanation}</p>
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
    <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {AIQ_SPEAKER_SLOTS.map((s) => {
        const due = today !== null && today >= s.reveal;
        const shown = due && s.speaker;
        return (
          <div key={s.slot} className={`${aiqCard} p-4 text-center sm:p-5`}>
            {shown ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.speaker!.photo} alt={s.speaker!.name} className="mx-auto h-20 w-20 rounded-full object-cover ring-2 ring-[#305EFF] sm:h-32 sm:w-32" />
                <h3 className="mt-4 font-display text-lg font-extrabold">{s.speaker!.name}</h3>
                <p className="text-sm text-[#5B6B7F]">{s.speaker!.title}</p>
              </>
            ) : (
              <>
                <div className="mx-auto grid h-20 w-20 place-items-center rounded-full border-2 border-dashed border-[#CBD5E1] bg-[#F4F7FB] sm:h-32 sm:w-32" aria-hidden="true">
                  <svg width="56" height="56" viewBox="0 0 24 24" fill="#CBD5E1"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z" /></svg>
                </div>
                <h3 className="mt-3 font-display text-base font-extrabold text-[#40566D] sm:mt-4 sm:text-lg">{due ? 'Coming soon' : `Revealed on ${fmtDay(s.reveal)}`}</h3>
                <p className="text-xs text-[#5B6B7F] sm:text-sm">International speaker · APD Academy</p>
              </>
            )}
            <p className="mt-2 text-xs font-semibold text-[#305EFF] sm:text-sm">{s.slot}</p>
          </div>
        );
      })}
    </div>
  );
};

// §1.3 India map: real state shapes, in AiqIndiaMap.tsx
export { IndiaMap } from '@/components/aiq/AiqIndiaMap';

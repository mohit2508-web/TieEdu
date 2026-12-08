import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, CalendarDays, Check, Clock, Globe2, Linkedin, Mic2, Radio, Share2, Sparkles, Users } from 'lucide-react';
import { cn } from '@/lib/cn';
import {
  TIEEDU_LINKEDIN,
  dateParts,
  eventHref,
  eventStatus,
  fmtDate,
  fmtTime,
  googleCalendarUrl,
  mediaSrc,
  revealedSpeakers,
  type EventSpeaker,
  type EventStatus,
  type TieEvent,
} from '@/lib/events/content';

/**
 * Pieces shared by /events and /events/[slug]. The hero bands are always dark
 * ink with LinkedIn blue and TiEEdu orange light; everything else uses the
 * site tokens so it follows light and dark mode.
 */

export const LI_BLUE = '#0A66C2';
export const wrap = 'mx-auto w-full max-w-[1240px] px-5 sm:px-8';
export const kicker = 'text-[12px] font-bold uppercase tracking-[2.4px]';

/* ───────────── backdrop for the dark bands ───────────── */

export function InkBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-[#070B16]">
      <div className="absolute -left-40 -top-40 h-[560px] w-[560px] rounded-full bg-[#0A66C2] opacity-40 blur-[120px]" />
      <div className="absolute -right-32 top-24 h-[460px] w-[460px] rounded-full bg-[#F84109] opacity-25 blur-[120px]" />
      <div className="absolute bottom-[-200px] left-1/3 h-[420px] w-[620px] rounded-full bg-[#6D4AFF] opacity-25 blur-[130px]" />
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{ backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)', backgroundSize: '56px 56px', maskImage: 'radial-gradient(ellipse at 50% 30%, #000 30%, transparent 75%)' }}
      />
    </div>
  );
}

/* ───────────── status + format chips ───────────── */

export function StatusChip({ status, dark }: { status: EventStatus; dark?: boolean }) {
  if (status === 'live')
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E5322D] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
        </span>
        Live now
      </span>
    );
  if (status === 'upcoming')
    return (
      <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider', dark ? 'bg-white/10 text-[#7FC4FF] ring-1 ring-white/15' : 'bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#7FC4FF]')}>
        <span className="h-1.5 w-1.5 rounded-full bg-current" /> Upcoming
      </span>
    );
  return <span className={cn('inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider', dark ? 'bg-white/10 text-white/70' : 'bg-[rgb(var(--rgb-text-muted)/0.12)] text-muted')}>Past event</span>;
}

export function FormatChip({ e, dark }: { e: TieEvent; dark?: boolean }) {
  const li = e.format === 'LinkedIn Live';
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider', dark ? 'bg-white text-[#0A2540]' : 'border border-line text-heading')}>
      {li ? <Linkedin className="h-3.5 w-3.5 text-[#0A66C2]" aria-hidden /> : <Radio className="h-3.5 w-3.5" aria-hidden />}
      {e.format}
    </span>
  );
}

/* ───────────── countdown ───────────── */

function useNow(initial: number) {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function Countdown({ e, serverNow }: { e: TieEvent; serverNow: number }) {
  const now = useNow(serverNow);
  // Without a fixed time we count whole days to the event day (IST).
  const target = e.timeKnown ? new Date(e.start).getTime() : new Date(e.start.slice(0, 10) + 'T00:00:00+05:30').getTime();
  const diff = Math.max(0, target - now);
  const d = Math.floor(diff / 86_400_000);
  const h = Math.floor((diff / 3_600_000) % 24);
  const m = Math.floor((diff / 60_000) % 60);
  const s = Math.floor((diff / 1000) % 60);
  const status = eventStatus(e, now);

  if (status === 'live' || (status === 'upcoming' && diff === 0))
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-[#E5322D]/15 px-5 py-4 text-white ring-1 ring-[#E5322D]/40">
        <Radio className="h-5 w-5 text-[#FF6B66]" aria-hidden />
        <span className="text-[16px] font-semibold">{status === 'live' ? 'We are live on LinkedIn right now' : 'It is today — see you on LinkedIn'}</span>
      </div>
    );
  if (status === 'past') return null;

  const cells = e.timeKnown
    ? [
        [d, 'Days'],
        [h, 'Hours'],
        [m, 'Minutes'],
        [s, 'Seconds'],
      ]
    : [[d, d === 1 ? 'Day to go' : 'Days to go']];
  return (
    <div className="flex flex-wrap gap-2.5" role="timer" aria-label="Time until the event">
      {cells.map(([n, l]) => (
        <div key={l as string} className="flex min-w-[78px] flex-col items-center rounded-2xl border border-white/15 bg-white/[0.06] px-4 py-3 backdrop-blur">
          <span className="font-display text-[34px] font-extrabold leading-none tabular-nums text-white">{String(n).padStart(2, '0')}</span>
          <span className="mt-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/60">{l}</span>
        </div>
      ))}
    </div>
  );
}

/* ───────────── join / calendar / share ───────────── */

export function JoinActions({ e, pageUrl, status }: { e: TieEvent; pageUrl: string; status: EventStatus }) {
  const cal = googleCalendarUrl(e, pageUrl);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const data = { title: `${e.title} · TiEEdu`, text: e.subtitle, url: pageUrl };
    try {
      if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(pageUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      /* closed the share sheet */
    }
  };
  const primary = 'inline-flex min-h-[52px] items-center gap-2 rounded-full px-7 text-[16px] font-semibold transition';
  const ghost = 'inline-flex min-h-[52px] items-center gap-2 rounded-full border border-white/25 px-6 text-[16px] font-semibold text-white transition hover:bg-white hover:text-[#070B16]';

  return (
    <div className="flex flex-wrap gap-3">
      {status === 'past' ? (
        e.recordingUrl && (
          <a href={e.recordingUrl} target="_blank" rel="noreferrer" className={cn(primary, 'bg-white text-[#070B16] hover:bg-white/90')}>
            Watch the recording <ArrowUpRight className="h-4 w-4" aria-hidden />
          </a>
        )
      ) : (
        <a href={e.joinUrl ?? TIEEDU_LINKEDIN} target="_blank" rel="noreferrer" className={cn(primary, 'bg-[#0A66C2] text-white shadow-[0_10px_30px_rgba(10,102,194,.45)] hover:bg-[#0B5CAD]')}>
          <Linkedin className="h-5 w-5" aria-hidden />
          {e.joinUrl ? (status === 'live' ? 'Watch live on LinkedIn' : 'Attend on LinkedIn') : 'Follow TiEEdu on LinkedIn'}
        </a>
      )}
      {cal && status === 'upcoming' && (
        <a href={cal} target="_blank" rel="noreferrer" className={ghost}>
          <CalendarDays className="h-4 w-4" aria-hidden /> Add to calendar
        </a>
      )}
      <button type="button" onClick={share} className={ghost}>
        {copied ? <Check className="h-4 w-4" aria-hidden /> : <Share2 className="h-4 w-4" aria-hidden />}
        {copied ? 'Link copied' : 'Share'}
      </button>
    </div>
  );
}

/* ───────────── facts row ───────────── */

export function EventFacts({ e }: { e: TieEvent }) {
  const items = [
    { icon: CalendarDays, label: 'Date', value: fmtDate(e) },
    { icon: Clock, label: 'Time (IST)', value: e.timeKnown ? fmtTime(e).replace(' IST', '') : 'Announced soon' },
    { icon: e.format === 'LinkedIn Live' ? Linkedin : Globe2, label: 'Where', value: e.format === 'LinkedIn Live' ? 'LinkedIn Live · online' : 'Online' },
    { icon: Users, label: 'Entry', value: 'Free for everyone' },
  ];
  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-3xl border border-white/12 bg-white/[0.04] backdrop-blur lg:grid-cols-4">
      {items.map((it, i) => (
        <div key={it.label} className={cn('flex gap-3 p-5', i % 2 === 1 && 'border-l border-white/10', i >= 2 && 'border-t border-white/10 lg:border-t-0', i === 2 && 'lg:border-l')}>
          <it.icon className="mt-0.5 h-5 w-5 shrink-0 text-[#7FC4FF]" aria-hidden />
          <div className="min-w-0">
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-white/55">{it.label}</dt>
            <dd className="mt-1 text-[15px] font-semibold leading-snug text-white">{it.value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

/* ───────────── speakers ───────────── */

const RINGS = ['from-[#0A66C2] to-[#6D4AFF]', 'from-[#F84109] to-[#FFB020]', 'from-[#00A884] to-[#0A66C2]', 'from-[#6D4AFF] to-[#E5322D]', 'from-[#FFB020] to-[#00A884]'];

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

export function SpeakerCard({ s, i }: { s: EventSpeaker; i: number }) {
  const ring = RINGS[i % RINGS.length];
  const revealed = Boolean(s.name);
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-[28px] border border-line bg-card shadow-edge-neutral transition duration-300 hover:-translate-y-1 hover:shadow-float">
      <div className={cn('relative aspect-[4/5] overflow-hidden bg-gradient-to-br', ring)}>
        {revealed && s.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- speaker photo from /public or the speaker's own URL
          <img src={mediaSrc(s.photo)!} alt={s.name ?? ''} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
        ) : (
          <div className="absolute inset-0 grid place-items-center">
            <div className="absolute inset-0 opacity-25" style={{ backgroundImage: 'radial-gradient(circle at 30% 20%, #fff 0, transparent 45%)' }} aria-hidden />
            {revealed ? (
              <span className="font-display text-[64px] font-extrabold text-white/95">{initials(s.name!)}</span>
            ) : (
              <svg viewBox="0 0 80 80" className="-mt-16 h-24 w-24 text-white opacity-90" aria-hidden>
                <circle cx="40" cy="28" r="15" fill="rgba(255,255,255,.85)" />
                <path d="M10 78c2-17 15-28 30-28s28 11 30 28" fill="rgba(255,255,255,.85)" />
              </svg>
            )}
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" aria-hidden />
        <div className="absolute left-4 top-4 flex gap-2">
          <span className="rounded-full bg-black/35 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">{s.host ? 'Host' : `Speaker ${String(i + 1).padStart(2, '0')}`}</span>
        </div>
        {!revealed && <span className="absolute right-4 top-4 hidden rounded-full sm:inline bg-white/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[1.5px] text-[#070B16]">Revealing soon</span>}
        {s.country && (
          <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-[#070B16]">
            <Globe2 className="h-3 w-3" aria-hidden /> {s.country}
          </span>
        )}
        <div className="absolute inset-x-0 bottom-0 p-4 text-white sm:p-5">
          <h3 className="font-display text-[17px] font-extrabold leading-tight text-white sm:text-[20px]">{s.name ?? 'Guest speaker'}</h3>
          <p className="mt-1 text-[14px] text-white/80">{revealed ? [s.role, s.org].filter(Boolean).join(' · ') : 'Announced soon'}</p>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
        <p className="flex-1 text-[14px] leading-relaxed text-body">{s.topic ?? 'Talk topic will be shared with the speaker reveal.'}</p>
        {s.linkedin && (
          <a href={s.linkedin} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 self-start text-[14px] font-semibold text-[#0A66C2] hover:underline dark:text-[#7FC4FF]">
            <Linkedin className="h-4 w-4" aria-hidden /> View profile
          </a>
        )}
      </div>
    </article>
  );
}

/** Overlapping avatars for event cards. */
export function SpeakerStack({ e }: { e: TieEvent }) {
  if (!e.speakers.length) return null;
  return (
    <div className="flex items-center gap-3">
      <div className="flex -space-x-2.5">
        {e.speakers.slice(0, 5).map((s, i) => (
          <span key={i} className={cn('relative grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-gradient-to-br text-[12px] font-bold text-white ring-2 ring-[var(--bg-surface,#fff)]', RINGS[i % RINGS.length])}>
            {s.photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- small speaker avatar
              <img src={mediaSrc(s.photo)!} alt="" className="h-full w-full object-cover" />
            ) : s.name ? (
              initials(s.name)
            ) : (
              '?'
            )}
          </span>
        ))}
      </div>
      <span className="text-[13px] text-muted">
        {e.speakers.length} speakers{revealedSpeakers(e) < e.speakers.length ? ' · reveal soon' : ''}
      </span>
    </div>
  );
}

/* ───────────── event card (lists) ───────────── */

export function EventCard({ e, status }: { e: TieEvent; status: EventStatus }) {
  const dp = dateParts(e);
  const href = eventHref(e);
  return (
    <Link href={href} className="group relative flex h-full flex-col overflow-hidden rounded-[28px] border border-line bg-card shadow-edge-neutral transition duration-300 hover:-translate-y-1 hover:shadow-float focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">
      <div className="relative isolate flex min-h-[170px] items-start justify-between gap-4 overflow-hidden p-6 text-white" style={{ background: `linear-gradient(135deg, #070B16 0%, ${e.accent} 140%)` }}>
        {e.cover && (
          // eslint-disable-next-line @next/next/no-img-element -- event cover from /public
          <img src={mediaSrc(e.cover)!} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-40" />
        )}
        <div aria-hidden className="absolute -right-10 -top-10 -z-10 h-40 w-40 rounded-full opacity-50 blur-3xl" style={{ background: e.accent }} />
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <StatusChip status={status} dark />
          </div>
          <h3 className="font-display text-[28px] font-extrabold leading-[1.05] tracking-tight text-white">{e.title}</h3>
          <p className="max-w-[340px] text-[14px] text-white/75">{e.subtitle}</p>
        </div>
        <div className="flex shrink-0 flex-col items-center rounded-2xl bg-white px-3.5 py-2.5 text-center text-[#070B16] shadow-lg">
          <span className="text-[11px] font-bold tracking-wider" style={{ color: e.accent }}>
            {dp.month}
          </span>
          <span className="font-display text-[30px] font-extrabold leading-none">{dp.day}</span>
          <span className="mt-0.5 text-[11px] font-semibold text-[#5A6170]">{dp.weekday}</span>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-4 p-6">
        <p className="line-clamp-3 text-[15px] leading-relaxed text-body">{e.tagline}</p>
        <div className="flex flex-wrap gap-2">
          <FormatChip e={e} />
          {e.tags.slice(0, 2).map((t) => (
            <span key={t} className="rounded-full bg-[rgb(var(--rgb-text-muted)/0.1)] px-3 py-1 text-[12px] font-semibold text-body">
              {t}
            </span>
          ))}
        </div>
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4">
          <SpeakerStack e={e} />
          <span className="ml-auto inline-flex items-center gap-1 text-[14px] font-semibold text-heading">
            {status === 'past' ? (e.recordingUrl ? 'Recording' : 'Details') : 'View event'}
            <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" aria-hidden />
          </span>
        </div>
      </div>
    </Link>
  );
}

export function SectionHead({ k, title, text, id }: { k: string; title: string; text?: string; id?: string }) {
  return (
    <div className="flex max-w-[760px] flex-col gap-3">
      <span className={cn(kicker, 'inline-flex items-center gap-2 text-[#0A66C2] dark:text-[#7FC4FF]')}>
        <Sparkles className="h-3.5 w-3.5" aria-hidden /> {k}
      </span>
      <h2 id={id} className="font-display text-[34px] font-extrabold leading-[1.05] tracking-tight text-heading sm:text-[46px]">
        {title}
      </h2>
      {text && <p className="text-[17px] leading-relaxed text-body">{text}</p>}
    </div>
  );
}

/* ───────────── closing band ───────────── */

export function ClosingBand() {
  return (
    <section className="pb-20 sm:pb-24">
      <div className={wrap}>
        <div className="relative isolate grid gap-8 overflow-hidden rounded-[36px] p-8 text-white sm:p-14 lg:grid-cols-[1.3fr_1fr] lg:items-center">
          <InkBackdrop />
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-[36px] font-extrabold leading-[1.02] tracking-tight text-white sm:text-[52px]">Never miss a TiEEdu Live.</h2>
            <p className="max-w-[560px] text-[17px] text-white/70">Follow TiEEdu on LinkedIn. Every new Live, speaker reveal and recording is posted there first.</p>
            <div className="flex flex-wrap gap-3">
              <a href={TIEEDU_LINKEDIN} target="_blank" rel="noreferrer" className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-[#0A66C2] px-7 text-[16px] font-semibold text-white shadow-[0_10px_30px_rgba(10,102,194,.45)] hover:bg-[#0B5CAD]">
                <Linkedin className="h-5 w-5" aria-hidden /> Follow on LinkedIn
              </a>
            </div>
          </div>
          <div className="flex flex-col gap-3 rounded-[28px] border border-white/15 bg-white/[0.06] p-6 backdrop-blur">
            <Mic2 className="h-7 w-7 text-[#FFB020]" aria-hidden />
            <h3 className="font-display text-[22px] font-extrabold text-white">Want to speak at a TiEEdu Live?</h3>
            <p className="text-[15px] text-white/70">We invite engineers, founders and hiring leaders to share their work with India’s students.</p>
            <Link href="/contact" className="inline-flex items-center gap-1.5 self-start text-[15px] font-semibold text-white underline underline-offset-4">
              Write to us <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

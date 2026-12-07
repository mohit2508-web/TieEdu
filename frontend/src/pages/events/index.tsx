import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSideProps } from 'next';
import { ArrowRight, Globe2, Linkedin, MessageSquareText, Mic2, PlayCircle, Radio, Ticket } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { ClosingBand, Countdown, EventCard, EventFacts, FormatChip, InkBackdrop, JoinActions, SectionHead, SpeakerCard, StatusChip, kicker, wrap } from '@/components/events/EventParts';
import { TIEEDU_LINKEDIN, eventStatus, mediaSrc, revealedSpeakers, type EventStatus, type TieEvent } from '@/lib/events/content';
import { fetchPublicEvents } from '@/lib/events/server';
import { LEGAL } from '@/lib/legal';
import { cn } from '@/lib/cn';

/**
 * /events — every TiEEdu event in one place: the next LinkedIn Live up top
 * with its countdown and speakers, then upcoming and past events as cards.
 * Events are edited in Admin → Content → Events.
 */

const TITLE = 'Events & LinkedIn Lives | TiEEdu';
const DESC = 'TiEEdu Live: free LinkedIn Lives with international speakers on careers, AI and placements. See upcoming events, speakers, agendas and recordings of past events.';

type Tab = 'upcoming' | 'past' | 'all';

export default function EventsPage({ events: EVENTS, now: serverNow }: { events: TieEvent[]; now: number }) {
  // The build time renders first; the browser's clock takes over after mount.
  const [now, setNow] = useState(serverNow);
  useEffect(() => setNow(Date.now()), []);

  const withStatus = useMemo(() => EVENTS.map((e) => ({ e, status: eventStatus(e, now) as EventStatus })), [EVENTS, now]);
  const upcoming = withStatus.filter((x) => x.status !== 'past').sort((a, b) => a.e.start.localeCompare(b.e.start));
  const past = withStatus.filter((x) => x.status === 'past').sort((a, b) => b.e.start.localeCompare(a.e.start));
  // Featured: a live event first, else the next upcoming LinkedIn Live, else the next anything.
  const featured = upcoming.find((x) => x.status === 'live') ?? upcoming.find((x) => x.e.format === 'LinkedIn Live') ?? upcoming[0] ?? null;

  const [tab, setTab] = useState<Tab>('upcoming');
  const list = tab === 'upcoming' ? upcoming : tab === 'past' ? past : [...upcoming, ...past];

  const totalSpeakers = EVENTS.reduce((n, e) => n + e.speakers.filter((s) => !s.host).length, 0);
  const lives = EVENTS.filter((e) => e.format === 'LinkedIn Live').length;

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: EVENTS.filter((e) => !e.externalPage).map((e, i) => ({ '@type': 'ListItem', position: i + 1, url: `${LEGAL.siteUrl}/events/${e.slug}`, name: e.title })),
  };

  return (
    <>
      <Head>
        <title>{TITLE}</title>
        <meta name="description" content={DESC} />
        <link key="canonical" rel="canonical" href={`${LEGAL.siteUrl}/events`} />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={DESC} />
        <meta property="og:url" content={`${LEGAL.siteUrl}/events`} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      </Head>

      <main>
        {/* ───── featured event ───── */}
        {featured ? <FeaturedHero e={featured.e} status={featured.status} serverNow={serverNow} /> : <EmptyHero />}

        {/* ───── numbers from the data, nothing invented ───── */}
        <section className="border-b border-line bg-card">
          <div className={cn(wrap, 'grid grid-cols-2 gap-6 py-8 md:grid-cols-4')}>
            {[
              { icon: Radio, n: String(EVENTS.length), l: 'Events on TiEEdu Live' },
              { icon: Linkedin, n: String(lives), l: lives === 1 ? 'LinkedIn Live' : 'LinkedIn Lives' },
              { icon: Mic2, n: String(totalSpeakers), l: 'Speakers lined up' },
              { icon: Ticket, n: 'Free', l: 'For every learner' },
            ].map((s) => (
              <div key={s.l} className="flex items-center gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#7FC4FF]">
                  <s.icon className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <div className="font-display text-[30px] font-extrabold leading-none text-heading">{s.n}</div>
                  <div className="mt-1 text-[13px] text-muted">{s.l}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ───── speakers of the featured event ───── */}
        {featured && featured.e.speakers.length > 0 && (
          <section className="py-20 sm:py-24">
            <div className={cn(wrap, 'flex flex-col gap-10')}>
              <div className="flex flex-wrap items-end justify-between gap-6">
                <SectionHead
                  k={`${featured.e.title} · Speakers`}
                  title={`${featured.e.speakers.length} speakers, from around the world.`}
                  text={revealedSpeakers(featured.e) < featured.e.speakers.length ? 'We are revealing the line-up one by one. Follow TiEEdu on LinkedIn so you see each speaker first.' : 'Meet the people you will hear from, live.'}
                />
                <Link href={`/events/${featured.e.slug}#speakers`} className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-heading underline underline-offset-4">
                  Full event details <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-5">
                {featured.e.speakers.map((s, i) => (
                  <SpeakerCard key={i} s={s} i={i} />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ───── all events ───── */}
        <section id="all" className="scroll-mt-20 border-t border-line bg-[rgb(var(--rgb-bg-app-warm))] py-20 sm:py-24">
          <div className={cn(wrap, 'flex flex-col gap-10')}>
            <div className="flex flex-wrap items-end justify-between gap-6">
              <SectionHead k="Calendar" title="All TiEEdu events" text="LinkedIn Lives, national events and workshops — upcoming dates and everything we have run before." />
              <div role="tablist" aria-label="Filter events" className="inline-flex rounded-full border border-line bg-card p-1">
                {(
                  [
                    ['upcoming', `Upcoming (${upcoming.length})`],
                    ['past', `Past (${past.length})`],
                    ['all', 'All'],
                  ] as [Tab, string][]
                ).map(([t, l]) => (
                  <button
                    key={t}
                    role="tab"
                    aria-selected={tab === t}
                    onClick={() => setTab(t)}
                    className={cn('min-h-[44px] rounded-full px-5 text-[14px] font-semibold transition', tab === t ? 'bg-[#070B16] text-white dark:bg-white dark:text-[#070B16]' : 'text-body hover:text-heading')}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            {list.length ? (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {list.map(({ e, status }) => (
                  <EventCard key={e.slug} e={e} status={status} />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-4 rounded-[28px] border border-dashed border-line bg-card px-6 py-16 text-center">
                <PlayCircle className="h-10 w-10 text-[#0A66C2] dark:text-[#7FC4FF]" strokeWidth={1.5} aria-hidden />
                <h3 className="font-display text-[24px] font-extrabold text-heading">{tab === 'past' ? 'Past events will appear here' : 'New events are on the way'}</h3>
                <p className="max-w-[460px] text-[15px] text-body">
                  {tab === 'past' ? 'After each LinkedIn Live we add it here with its speakers and the recording.' : 'Follow TiEEdu on LinkedIn to hear about the next Live first.'}
                </p>
                <a href={TIEEDU_LINKEDIN} target="_blank" rel="noreferrer" className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#0A66C2] px-6 text-[15px] font-semibold text-white hover:bg-[#0B5CAD]">
                  <Linkedin className="h-4 w-4" aria-hidden /> Follow TiEEdu
                </a>
              </div>
            )}
          </div>
        </section>

        {/* ───── what TiEEdu Live is ───── */}
        <section className="py-20 sm:py-24">
          <div className={cn(wrap, 'flex flex-col gap-10')}>
            <SectionHead k="TiEEdu Live" title="Learn from people who do the work." text="Every TiEEdu Live brings practitioners from India and abroad to talk honestly about careers, AI and getting hired." />
            <div className="grid gap-5 md:grid-cols-3">
              {[
                { icon: Globe2, title: 'International speakers', text: 'Engineers, founders and hiring leaders from companies around the world.', c: '#0A66C2' },
                { icon: MessageSquareText, title: 'Ask your question live', text: 'Comment during the Live; the host brings the best questions to the panel.', c: '#F84109' },
                { icon: PlayCircle, title: 'Free, and kept for later', text: 'Watch from anywhere. Recordings stay on our LinkedIn page and are linked here.', c: '#00A884' },
              ].map((c) => (
                <div key={c.title} className="relative overflow-hidden rounded-[28px] border border-line bg-card p-7">
                  <div aria-hidden className="absolute -right-12 -top-12 h-36 w-36 rounded-full opacity-15 blur-2xl" style={{ background: c.c }} />
                  <span className="grid h-12 w-12 place-items-center rounded-2xl text-white" style={{ background: c.c }}>
                    <c.icon className="h-5 w-5" aria-hidden />
                  </span>
                  <h3 className="mt-5 font-display text-[22px] font-extrabold text-heading">{c.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-body">{c.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <ClosingBand />
      </main>
      <Footer />
    </>
  );
}

function FeaturedHero({ e, status, serverNow }: { e: TieEvent; status: EventStatus; serverNow: number }) {
  const pageUrl = `${LEGAL.siteUrl}/events/${e.slug}`;
  return (
    <section className="relative isolate overflow-hidden text-white">
      <InkBackdrop />
      <div className={cn(wrap, 'flex flex-col gap-10 pb-14 pt-12 sm:pb-20 sm:pt-16')}>
        <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className={cn(kicker, 'text-white/60')}>TiEEdu Live · Next event</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <FormatChip e={e} dark />
              <StatusChip status={status} dark />
            </div>
            <div>
              <h1 className="font-display text-[56px] font-extrabold leading-[0.95] tracking-[-0.04em] sm:text-[84px] lg:text-[96px]">
                <span className="bg-gradient-to-r from-white via-[#CFE6FF] to-[#7FC4FF] bg-clip-text text-transparent">{e.title}</span>
              </h1>
              <p className="mt-4 max-w-[620px] text-[19px] font-semibold text-white/90 sm:text-[22px]">{e.subtitle}</p>
            </div>
            <p className="max-w-[600px] text-[17px] leading-relaxed text-white/70">{e.tagline}</p>
            <Countdown e={e} serverNow={serverNow} />
            <JoinActions e={e} pageUrl={pageUrl} status={status} />
            <Link href={`/events/${e.slug}`} className="inline-flex items-center gap-1.5 self-start text-[15px] font-semibold text-[#7FC4FF] underline-offset-4 hover:underline">
              Agenda, speakers and FAQ <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          <SpeakerOrbit e={e} />
        </div>
        <EventFacts e={e} />
      </div>
    </section>
  );
}

/** The hero's right side: a glass "poster" with the line-up. */
function SpeakerOrbit({ e }: { e: TieEvent }) {
  const n = e.speakers.length;
  return (
    <div className="relative mx-auto w-full max-w-[460px]">
      <div className="absolute -inset-6 rounded-[40px] bg-gradient-to-br from-[#0A66C2]/40 via-transparent to-[#F84109]/30 blur-2xl" aria-hidden />
      <div className="relative overflow-hidden rounded-[32px] border border-white/15 bg-white/[0.06] p-7 backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-white/80">
            <Linkedin className="h-4 w-4 text-[#7FC4FF]" aria-hidden /> LinkedIn Live
          </span>
          <span className="text-[13px] font-semibold text-white/60">{new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(e.start))}</span>
        </div>
        <div className="mt-8 font-display text-[60px] font-extrabold leading-none text-white">{n}</div>
        <div className="mt-1 text-[16px] font-semibold text-white/85">international speakers</div>
        <div className="mt-8 grid grid-cols-5 gap-2.5">
          {e.speakers.map((s, i) => (
            <div key={i} className="flex flex-col items-center gap-2">
              <div className={cn('relative aspect-square w-full overflow-hidden rounded-2xl bg-gradient-to-br ring-1 ring-white/20', ['from-[#0A66C2] to-[#6D4AFF]', 'from-[#F84109] to-[#FFB020]', 'from-[#00A884] to-[#0A66C2]', 'from-[#6D4AFF] to-[#E5322D]', 'from-[#FFB020] to-[#00A884]'][i % 5])}>
                {s.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- speaker photo
                  <img src={mediaSrc(s.photo)!} alt={s.name ?? ''} className="h-full w-full object-cover" />
                ) : (
                  <svg viewBox="0 0 80 80" className="absolute inset-0 h-full w-full p-2 opacity-80" aria-hidden>
                    <circle cx="40" cy="30" r="14" fill="rgba(255,255,255,.85)" />
                    <path d="M12 80c2-16 14-26 28-26s26 10 28 26" fill="rgba(255,255,255,.85)" />
                  </svg>
                )}
              </div>
              <span className="w-full truncate text-center text-[11px] text-white/70">{s.name?.split(' ')[0] ?? 'Soon'}</span>
            </div>
          ))}
        </div>
        <div className="mt-8 border-t border-white/10 pt-5 text-[14px] leading-relaxed text-white/70">
          {e.learn.slice(0, 3).map((l) => (
            <div key={l} className="flex gap-2 py-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F84109]" aria-hidden />
              {l}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function EmptyHero() {
  return (
    <section className="relative isolate overflow-hidden text-white">
      <InkBackdrop />
      <div className={cn(wrap, 'flex flex-col gap-6 py-24')}>
        <span className={cn(kicker, 'text-white/60')}>TiEEdu Live</span>
        <h1 className="max-w-[820px] text-white font-display text-[56px] font-extrabold leading-[0.95] tracking-[-0.04em] sm:text-[84px]">Events & LinkedIn Lives</h1>
        <p className="max-w-[600px] text-[18px] text-white/70">Our next Live is being planned. Follow TiEEdu on LinkedIn to hear first.</p>
      </div>
    </section>
  );
}

export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  // Admin edits show within a minute; the CDN serves the rest.
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  return { props: { events: await fetchPublicEvents(), now: Date.now() } };
};

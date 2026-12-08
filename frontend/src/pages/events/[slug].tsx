import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSideProps } from 'next';
import { ArrowLeft, Check, ChevronDown, UserRound } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { ClosingBand, Countdown, EventCard, EventFacts, FormatChip, InkBackdrop, JoinActions, SectionHead, SpeakerCard, StatusChip, kicker, wrap } from '@/components/events/EventParts';
import { eventEnd, eventStatus, fmtDate, mediaSrc, type TieEvent } from '@/lib/events/content';
import { fetchPublicEvents } from '@/lib/events/server';
import { LEGAL } from '@/lib/legal';
import { cn } from '@/lib/cn';

/** /events/[slug] — one event in full: about, speakers, agenda, FAQ. */

export default function EventPage({ event: e, others, now: serverNow }: { event: TieEvent; others: TieEvent[]; now: number }) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => setNow(Date.now()), []);
  const status = eventStatus(e, now);
  const url = `${LEGAL.siteUrl}/events/${e.slug}`;
  const title = `${e.title}: ${e.subtitle} | TiEEdu ${e.format}`;

  const sections = [
    ['about', 'About'],
    e.speakers.length ? ['speakers', 'Speakers'] : null,
    e.agenda.length ? ['agenda', 'Agenda'] : null,
    e.faq.length ? ['faq', 'FAQ'] : null,
  ].filter(Boolean) as [string, string][];

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: `${e.title}: ${e.subtitle}`,
    description: e.tagline,
    startDate: e.start,
    endDate: new Date(eventEnd(e)).toISOString(),
    eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
    eventStatus: 'https://schema.org/EventScheduled',
    location: { '@type': 'VirtualLocation', url: e.joinUrl ?? url },
    organizer: { '@type': 'Organization', name: 'TiEEdu', url: LEGAL.siteUrl },
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'INR', availability: 'https://schema.org/InStock', url },
    performer: e.speakers.filter((s) => s.name).map((s) => ({ '@type': 'Person', name: s.name })),
  };

  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content={e.tagline} />
        <link key="canonical" rel="canonical" href={url} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={e.tagline} />
        <meta property="og:url" content={url} />
        {e.cover && <meta property="og:image" content={mediaSrc(e.cover)!.startsWith('/') ? `${LEGAL.siteUrl}${mediaSrc(e.cover)}` : mediaSrc(e.cover)!} />}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      </Head>

      <main>
        {/* hero */}
        <section className="relative isolate overflow-hidden text-white">
          <InkBackdrop />
          <div className={cn(wrap, 'flex flex-col gap-8 pb-14 pt-10 sm:pb-20 sm:pt-14')}>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[14px] text-white/60">
              <Link href="/events" className="inline-flex items-center gap-1.5 hover:text-white">
                <ArrowLeft className="h-4 w-4" aria-hidden /> All events
              </Link>
              <span aria-hidden>/</span>
              <span className="text-white/90">{e.title}</span>
            </nav>
            <div className="flex flex-wrap gap-2">
              <FormatChip e={e} dark />
              <StatusChip status={status} dark />
              {e.tags.map((t) => (
                <span key={t} className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white/75 ring-1 ring-white/10">
                  {t}
                </span>
              ))}
            </div>
            <div className="max-w-[980px]">
              <h1 className="font-display text-[56px] font-extrabold leading-[0.95] tracking-[-0.04em] sm:text-[88px] lg:text-[104px]">
                <span className="bg-gradient-to-r from-white via-[#CFE6FF] to-[#7FC4FF] bg-clip-text text-transparent">{e.title}</span>
              </h1>
              <p className="mt-4 text-[20px] font-semibold text-white/90 sm:text-[24px]">{e.subtitle}</p>
              <p className="mt-4 max-w-[680px] text-[17px] leading-relaxed text-white/70">{e.tagline}</p>
            </div>
            <Countdown e={e} serverNow={serverNow} />
            <JoinActions e={e} pageUrl={url} status={status} />
            <EventFacts e={e} />
          </div>
        </section>

        {/* in-page nav */}
        <nav aria-label="On this page" className="sticky top-[var(--header-h,64px)] z-30 border-b border-line bg-[rgb(var(--rgb-bg-app)/0.9)] backdrop-blur">
          <div className={cn(wrap, 'flex gap-1 overflow-x-auto py-2 [scrollbar-width:none]')}>
            {sections.map(([id, l]) => (
              <a key={id} href={`#${id}`} className="shrink-0 rounded-full px-4 py-2 text-[14px] font-semibold text-body hover:bg-[rgb(var(--rgb-text-muted)/0.1)] hover:text-heading">
                {l}
              </a>
            ))}
          </div>
        </nav>

        {/* about */}
        <section id="about" className="scroll-mt-32 py-20 sm:py-24">
          <div className={cn(wrap, 'grid gap-12 lg:grid-cols-[1.25fr_0.75fr]')}>
            <div className="flex flex-col gap-8">
              <SectionHead k="About the event" title={e.subtitle} />
              <div className="flex flex-col gap-4 text-[17px] leading-relaxed text-body">
                {e.about.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
              {e.learn.length > 0 && (
                <div className="rounded-[28px] border border-line bg-card p-7">
                  <h3 className="font-display text-[22px] font-extrabold text-heading">What you will take away</h3>
                  <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                    {e.learn.map((l) => (
                      <li key={l} className="flex gap-3 text-[15px] leading-relaxed text-body">
                        <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#0A66C2] text-white">
                          <Check className="h-3.5 w-3.5" aria-hidden />
                        </span>
                        {l}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <aside className="flex flex-col gap-5 lg:sticky lg:top-36 lg:self-start">
              {e.forWho.length > 0 && (
                <div className="rounded-[28px] bg-[#070B16] p-7 text-white">
                  <span className={cn(kicker, 'text-[#FFB020]')}>Who should attend</span>
                  <ul className="mt-5 flex flex-col gap-4">
                    {e.forWho.map((w) => (
                      <li key={w} className="flex gap-3 text-[15px] leading-relaxed text-white/85">
                        <UserRound className="mt-0.5 h-5 w-5 shrink-0 text-[#7FC4FF]" aria-hidden />
                        {w}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="rounded-[28px] border border-line bg-card p-7">
                <span className={cn(kicker, 'text-muted')}>Save the date</span>
                <p className="mt-3 font-display text-[26px] font-extrabold leading-tight text-heading">{fmtDate(e)}</p>
                <p className="mt-1 text-[15px] text-body">{e.timeKnown ? 'IST · online' : 'Time announced soon · online'}</p>
              </div>
            </aside>
          </div>
        </section>

        {/* speakers */}
        {e.speakers.length > 0 && (
          <section id="speakers" className="scroll-mt-32 border-t border-line bg-[rgb(var(--rgb-bg-app-warm))] py-20 sm:py-24">
            <div className={cn(wrap, 'flex flex-col gap-10')}>
              <SectionHead k="Speakers" title="The line-up" text="Practitioners from India and abroad, live in one session." />
              <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-5">
                {e.speakers.map((s, i) => (
                  <SpeakerCard key={i} s={s} i={i} />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* agenda */}
        {e.agenda.length > 0 && (
          <section id="agenda" className="scroll-mt-32 py-20 sm:py-24">
            <div className={cn(wrap, 'grid gap-12 lg:grid-cols-[0.8fr_1.2fr]')}>
              <SectionHead k="Agenda" title="How the session runs" text={e.timeKnown ? 'All times are IST.' : 'Exact times will be added once the schedule is fixed.'} />
              <ol className="relative flex flex-col gap-4 before:absolute before:bottom-6 before:left-[23px] before:top-6 before:w-px before:bg-line">
                {e.agenda.map((a, i) => (
                  <li key={a.title} className="relative flex gap-5">
                    <span className="relative z-10 grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#070B16] font-display text-[17px] font-extrabold text-white dark:bg-white dark:text-[#070B16]">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <div className="flex-1 rounded-[22px] border border-line bg-card p-5">
                      {a.time && <span className="text-[13px] font-bold text-[#0A66C2] dark:text-[#7FC4FF]">{a.time}</span>}
                      <h3 className="text-[18px] font-bold text-heading">{a.title}</h3>
                      <p className="mt-1 text-[15px] leading-relaxed text-body">{a.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        )}

        {/* faq */}
        {e.faq.length > 0 && (
          <section id="faq" className="scroll-mt-32 border-t border-line py-20 sm:py-24">
            <div className={cn(wrap, 'grid gap-12 lg:grid-cols-[0.8fr_1.2fr]')}>
              <SectionHead k="FAQ" title="Good to know" />
              <div className="flex flex-col gap-3">
                {e.faq.map(([q, a]) => (
                  <details key={q} className="group rounded-[22px] border border-line bg-card px-6 py-5 open:shadow-edge-neutral">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-semibold text-heading [&::-webkit-details-marker]:hidden">
                      {q}
                      <ChevronDown className="h-5 w-5 shrink-0 text-muted transition group-open:rotate-180" aria-hidden />
                    </summary>
                    <p className="mt-3 text-[15px] leading-relaxed text-body">{a}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* more */}
        {others.length > 0 && (
          <section className="border-t border-line bg-[rgb(var(--rgb-bg-app-warm))] py-20">
            <div className={cn(wrap, 'flex flex-col gap-8')}>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <SectionHead k="More from TiEEdu Live" title="Other events" />
                <Link href="/events#all" className="text-[15px] font-semibold text-heading underline underline-offset-4">
                  See all events
                </Link>
              </div>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {others.map((o) => (
                  <EventCard key={o.slug} e={o} status={eventStatus(o, now)} />
                ))}
              </div>
            </div>
          </section>
        )}

        <div className="pt-20">
          <ClosingBand />
        </div>
      </main>
      <Footer />
    </>
  );
}

export const getServerSideProps: GetServerSideProps = async ({ params, res }) => {
  const slug = String(params?.slug ?? '');
  const events = await fetchPublicEvents();
  const event = events.find((e) => e.slug === slug && !e.externalPage);
  if (!event) return { notFound: true };
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  return { props: { event, others: events.filter((x) => x.slug !== slug).slice(0, 3), now: Date.now() } };
};

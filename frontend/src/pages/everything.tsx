import React from 'react';
import fs from 'fs';
import path from 'path';
import type { GetStaticProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarDays,
  Eye,
  FileText,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquareWarning,
  Phone,
  Receipt,
  Search,
  ShieldCheck,
  UserSearch,
} from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { Accordion, Button, SectionHead } from '@/components/ui';
import { Reveal } from '@/components/home/Reveal';
import { AudienceView } from '@/components/everything/AudienceView';
import { CompanyWall, CourseShelf } from '@/components/everything/Catalog';
import { FeatureDrawer } from '@/components/everything/FeatureDrawer';
import { FeatureUniverse } from '@/components/everything/FeatureUniverse';
import { AUDIENCE_SHORT, PricePill } from '@/components/everything/FeatureCard';
import { Journey } from '@/components/everything/Journey';
import { SectionNav } from '@/components/everything/SectionNav';
import { ShareBar } from '@/components/everything/Share';
import { ThreeTEngine, ThreeTRing } from '@/components/everything/ThreeT';
import { AUDIENCE_ICON, featureIcon } from '@/components/everything/icons';
import { atlas as sourceAtlas } from '@/lib/atlas/tieeduAtlas';
import type { Atlas, AudienceId, Feature } from '@/lib/atlas/types';
import { publicAtlas, stripFills, validateAtlas } from '@/lib/atlas/validate';
import { SITE_ORIGIN } from '@/lib/seo';

interface Props {
  atlas: Atlas;
}

const PATH = '/everything';
const TITLE = 'Everything TiEEdu — what we do, and who it is for';
const DESCRIPTION =
  'Every TiEEdu feature in one place: courses, company prep, practice, mock drives, skill tests and certificates for students, plus portals for parents, colleges, teachers, schools and recruiters.';

const NAV = [
  { id: 'for-you', label: 'For you' },
  { id: 'engine', label: 'The 3T method' },
  { id: 'journey', label: 'Year 1 → offer' },
  { id: 'universe', label: 'Every feature' },
  { id: 'companies', label: 'Companies' },
  { id: 'courses', label: 'Courses' },
  { id: 'portals', label: 'Portals' },
  { id: 'trust', label: 'Trust' },
  { id: 'events', label: 'Events' },
  { id: 'downloads', label: 'Downloads' },
  { id: 'faq', label: 'FAQ' },
];

const TRUST = [
  { icon: BadgeCheck, title: 'Certificates anyone can check', text: 'Every certificate has a serial. Anyone can verify who earned it, for what and when.', href: '/verify', cta: 'Verify a certificate' },
  { icon: MessageSquareWarning, title: 'Protection from fake offers', text: 'The offer checker looks for fees, UPI requests and look-alike domains, and runs on your phone.', href: '/offer-check', cta: 'Check an offer' },
  { icon: ShieldCheck, title: 'Accuracy guarantee', text: 'If a round’s pattern was different from what we showed, claim within 30 days and get that company’s content refunded.', href: '/guarantee', cta: 'Read the guarantee' },
  { icon: Building2, title: 'Colleges see aggregates', text: 'College report PDFs carry batch numbers only, and nudges to students need the TPO Head’s approval.', href: '/colleges', cta: 'For colleges' },
  { icon: UserSearch, title: 'Students stay anonymous', text: 'Only verified recruiters can search, and a student’s contact is shared only when the student accepts.', href: '/talent', cta: 'How it works' },
  { icon: Receipt, title: 'Honest prices', text: 'The price you see is the price you pay. Refunds follow a written policy.', href: '/refund-policy', cta: 'Refund policy' },
  { icon: Lock, title: 'Your data is yours', text: 'We never sell it. Optional cookies and marketing stay off until you say yes.', href: '/privacy', cta: 'Privacy policy' },
  { icon: Eye, title: 'Parents only by invitation', text: 'A parent sees progress only through a private link the student creates, and the student can switch it off.', href: '', cta: '' },
];

const SHARE_TEXT: Record<AudienceId | 'all', string> = {
  all: 'Everything TiEEdu does, in one page:',
  student: 'Placement prep, company by company — here is everything TiEEdu has for students:',
  fresher: 'Preparing for your next test? Everything TiEEdu has for freshers:',
  parent: 'How TiEEdu helps your child prepare for placements:',
  college: 'TiEEdu for colleges and placement cells — everything in one page:',
  teacher: 'TiEEdu for teachers and trainers:',
  school: 'TiEEdu for schools:',
  recruiter: 'Hire on tested skills with TiEEdu:',
  fellowship: 'The GLA Fellowship on TiEEdu:',
};

const AIQ_DATE = new Date('2026-12-20T00:00:00+05:30');
/** Matches pages/aiq/register.tsx: registration opens Thursday 26 November 2026. */
const AIQ_REG_OPENS = new Date('2026-11-26T00:00:00+05:30');

function useAiqClock(): { days: number | null; regOpen: boolean } {
  // Client-only so the static HTML never disagrees with the visitor's clock.
  const [state, setState] = React.useState<{ days: number | null; regOpen: boolean }>({ days: null, regOpen: false });
  React.useEffect(() => {
    const now = Date.now();
    setState({ days: Math.ceil((AIQ_DATE.getTime() - now) / 86_400_000), regOpen: now >= AIQ_REG_OPENS.getTime() });
  }, []);
  return state;
}

export default function EverythingPage({ atlas }: Props) {
  const router = useRouter();
  const ids = atlas.audiences.map((a) => a.id);
  const [aud, setAud] = React.useState<AudienceId>('student');
  const [open, setOpen] = React.useState<Feature | null>(null);
  const [query, setQuery] = React.useState('');
  const { days: aiqDays, regOpen } = useAiqClock();

  // ?for=college opens that audience; picking one writes it back for sharing.
  React.useEffect(() => {
    if (!router.isReady) return;
    const q = String(router.query.for || '');
    if ((ids as string[]).includes(q)) setAud(q as AudienceId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.for]);

  const pick = (id: AudienceId) => {
    setAud(id);
    router.replace({ pathname: PATH, query: { for: id } }, undefined, { shallow: true, scroll: false });
  };

  const goSearch = (e: React.FormEvent) => {
    e.preventDefault();
    document.getElementById('universe')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const catLabel = (f: Feature | null) => (f ? atlas.categories.find((c) => c.id === f.category)?.label : undefined);
  const portals = atlas.features.filter((f) => f.category === 'portals' && f.id !== 'app');
  const aiq = atlas.features.find((f) => f.id === 'aiq');
  const shareUrl = `${SITE_ORIGIN}${PATH}?for=${aud}`;
  const asOf = new Date(`${atlas.asOf}T00:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: atlas.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
  const listLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Everything TiEEdu',
    itemListElement: atlas.features
      .filter((f) => f.status !== 'coming-soon')
      .map((f, i) => ({ '@type': 'ListItem', position: i + 1, name: f.name, url: `${SITE_ORIGIN}${f.href}` })),
  };

  return (
    <>
      <Head>
        <title>{TITLE}</title>
        <meta name="description" content={DESCRIPTION} />
        <link key="canonical" rel="canonical" href={`${SITE_ORIGIN}${PATH}`} />
        <meta property="og:type" content="website" key="og:type" />
        <meta property="og:title" content="Everything TiEEdu" key="og:title" />
        <meta property="og:description" content={DESCRIPTION} key="og:description" />
        <meta property="og:url" content={`${SITE_ORIGIN}${PATH}`} key="og:url" />
        <meta property="og:image" content={`${SITE_ORIGIN}/og/everything.png`} key="og:image" />
        <meta property="og:image:width" content="1200" key="og:image:width" />
        <meta property="og:image:height" content="630" key="og:image:height" />
        <meta property="og:image:alt" content="Everything TiEEdu does, in one place" key="og:image:alt" />
        <meta name="twitter:image" content={`${SITE_ORIGIN}/og/everything.png`} key="twitter:image" />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(listLd) }} />
      </Head>

      <main className="mx-auto w-full max-w-6xl px-4 pb-20 pt-6 sm:px-6 sm:pt-10">
        {/* ---------------------------------------------------------------- Hero */}
        <header className="relative isolate overflow-hidden rounded-[2rem] bg-[var(--brand-ink)] px-6 py-10 text-white shadow-float sm:px-10 sm:py-14">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_88%_12%,rgb(var(--rgb-money)/0.32),transparent_45%),radial-gradient(circle_at_8%_95%,rgb(var(--rgb-secondary)/0.35),transparent_45%)]"
          />
          <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
            <div>
              <p className="font-mono text-eyebrow uppercase text-white/65">Everything {atlas.brand.name} · updated {asOf}</p>
              <h1 className="mt-3 font-display text-headline-sm font-extrabold tracking-tight text-white sm:text-headline">
                Everything {atlas.brand.name} does,{' '}
                <span className="relative whitespace-nowrap text-[rgb(var(--rgb-signal))]">in one place.</span>
              </h1>
              <p className="mt-5 max-w-2xl text-body-lg text-white/80">
                Courses, company prep, practice, mock drives, skill tests and certificates for students — and a portal for
                every parent, college, teacher, school and recruiter. Pick who you are, and see exactly what to do next.
              </p>

              <form onSubmit={goSearch} className="mt-7 max-w-xl" role="search">
                <label className="relative block">
                  <span className="sr-only">Find any feature</span>
                  <Search size={18} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/60" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Find any feature — try “mock test” or “parent”"
                    className="h-14 w-full rounded-2xl border border-white/15 bg-white/10 pl-11 pr-28 text-body-md text-white placeholder:text-white/55 focus:border-white/40 focus:outline-none focus:ring-2 focus:ring-[rgb(var(--rgb-signal))]"
                  />
                  <button
                    type="submit"
                    className="absolute right-2 top-1/2 h-10 -translate-y-1/2 rounded-xl bg-[rgb(var(--rgb-signal))] px-4 text-label text-[var(--accent-ink)] transition hover:brightness-105"
                  >
                    Search
                  </button>
                </label>
              </form>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button href="#for-you" icon={ArrowRight} iconEnd size="lg">
                  Find what is for you
                </Button>
                <Link href="/signup" className="inline-flex min-h-[48px] items-center rounded-full px-5 text-label text-white/90 underline-offset-4 hover:underline">
                  Start free
                </Link>
              </div>
            </div>
            <div className="flex justify-center lg:justify-end">
              <ThreeTRing />
            </div>
          </div>

          <div className="mt-10 flex flex-col gap-4 border-t border-white/10 pt-6 lg:flex-row lg:items-center lg:justify-between">
            <ul className="flex flex-wrap gap-2" aria-label="Jump to your view">
              {atlas.audiences.map((a) => {
                const Icon = AUDIENCE_ICON[a.id];
                return (
                  <li key={a.id}>
                    <a
                      href="#for-you"
                      onClick={() => pick(a.id)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white/10 px-3 text-chip text-white/90 transition hover:bg-white/20"
                    >
                      <Icon size={14} aria-hidden /> {AUDIENCE_SHORT[a.id]}
                    </a>
                  </li>
                );
              })}
            </ul>
            <ShareBar url={`${SITE_ORIGIN}${PATH}`} text={SHARE_TEXT.all} onInk />
          </div>
        </header>

        <div className="mt-6">
          <SectionNav items={NAV} />
        </div>

        {/* ------------------------------------------------------------ For you */}
        <section id="for-you" aria-labelledby="for-you-h" className="scroll-mt-32 pt-12">
          <SectionHead id="for-you-h" eyebrow="Start here" title="Who are you?" description="Pick one. You will see what TiEEdu has for you, and your first three steps." />
          <div className="mt-6">
            <AudienceView
              audiences={atlas.audiences}
              features={atlas.features}
              downloads={atlas.downloads}
              active={aud}
              onPick={pick}
              onOpen={setOpen}
            />
          </div>
          <div className="mt-5 flex flex-col gap-3 rounded-3xl border border-line bg-paper p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-body-md text-heading">Send this view to someone who needs it.</p>
            <ShareBar url={shareUrl} text={SHARE_TEXT[aud]} />
          </div>
        </section>

        {/* ------------------------------------------------------------- Engine */}
        <section id="engine" aria-labelledby="engine-h" className="scroll-mt-32 pt-20">
          <Reveal>
            <SectionHead
              id="engine-h"
              eyebrow="How it works"
              title="Plan · Train · Test · Track"
              description="Every feature sits on one route. Plan your target, train the skills, test under real conditions, track what to fix — then prove it."
            />
            <div className="mt-6">
              <ThreeTEngine categories={atlas.categories} features={atlas.features} onOpen={setOpen} />
            </div>
          </Reveal>
        </section>

        {/* ------------------------------------------------------------ Journey */}
        <section id="journey" aria-labelledby="journey-h" className="scroll-mt-32 pt-20">
          <Reveal>
            <SectionHead id="journey-h" eyebrow="For students" title="From first year to offer letter" description="What to do in each year, and the TiEEdu features that help." />
            <div className="mt-8">
              <Journey stages={atlas.journey} features={atlas.features} onOpen={setOpen} />
            </div>
          </Reveal>
        </section>

        {/* ----------------------------------------------------------- Universe */}
        <section id="universe" aria-labelledby="universe-h" className="scroll-mt-32 pt-20">
          <SectionHead id="universe-h" eyebrow="The full list" title="Every feature" description="Filter by group, by who it is for, or show only what is free. Tap any card for the steps." />
          <div className="mt-6">
            <FeatureUniverse
              categories={atlas.categories}
              features={atlas.features}
              audienceIds={ids}
              query={query}
              onQuery={setQuery}
              onOpen={setOpen}
            />
          </div>
        </section>

        {/* ---------------------------------------------------------- Companies */}
        <section id="companies" aria-labelledby="companies-h" className="scroll-mt-32 pt-20">
          <Reveal>
            <SectionHead
              id="companies-h"
              eyebrow="Company prep"
              title="Know every round before you walk into it"
              description="Seven full prep hubs with modules and tests, and detailed guides for the rest — every figure marked as checked or still being verified."
              action={
                <Button kind="text" href="/companies" icon={ArrowRight} iconEnd>
                  All companies
                </Button>
              }
            />
            <div className="mt-6">
              <CompanyWall companies={atlas.companies} />
            </div>
          </Reveal>
        </section>

        {/* ------------------------------------------------------------ Courses */}
        <section id="courses" aria-labelledby="courses-h" className="scroll-mt-32 pt-20">
          <Reveal>
            <SectionHead
              id="courses-h"
              eyebrow="Courses"
              title="A course for every branch"
              description="Most are free. Every course ends in a certificate with a serial anyone can verify."
              action={
                <Button kind="text" href="/courses" icon={ArrowRight} iconEnd>
                  Course catalogue
                </Button>
              }
            />
            <div className="mt-6">
              <CourseShelf courses={atlas.courses} />
            </div>
          </Reveal>
        </section>

        {/* ------------------------------------------------------------ Portals */}
        <section id="portals" aria-labelledby="portals-h" className="scroll-mt-32 pt-20">
          <Reveal>
            <SectionHead id="portals-h" eyebrow="For institutions" title="A portal for every role" description="Each one has its own sign-in and shows only what that person should see." />
            <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {portals.map((f) => {
                const Icon = featureIcon(f.id);
                return (
                  <article key={f.id} className="flex flex-col rounded-3xl border border-line bg-card p-6 shadow-edge-neutral">
                    <div className="flex items-center gap-3">
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-ink)] text-white">
                        <Icon size={22} aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-h2 text-heading">{f.name}</h3>
                        <p className="text-caption text-muted">For {f.for.map((a) => AUDIENCE_SHORT[a].toLowerCase()).join(', ')}</p>
                      </div>
                    </div>
                    <p className="mt-4 text-body-md text-body">{f.what}</p>
                    {f.detail && <p className="mt-2 text-body-md text-muted">{f.detail}</p>}
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5">
                      <PricePill pricing={f.pricing} full />
                      <Button kind="secondary" href={f.href} icon={ArrowRight} iconEnd size="sm">
                        Open
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          </Reveal>
        </section>

        {/* -------------------------------------------------------------- Trust */}
        <section id="trust" aria-labelledby="trust-h" className="scroll-mt-32 pt-20">
          <Reveal>
            <SectionHead id="trust-h" eyebrow="Trust and safety" title="Built so you can check us" description="No invented numbers, no hidden fees, and privacy rules that hold for every portal." />
            <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {TRUST.map((t) => (
                <li key={t.title} className="flex flex-col rounded-3xl border border-line bg-paper p-5">
                  <t.icon size={22} aria-hidden className="text-track" />
                  <h3 className="mt-3 text-h3 text-heading">{t.title}</h3>
                  <p className="mt-1.5 flex-1 text-body-md text-body">{t.text}</p>
                  {t.cta && (
                    <Link href={t.href} className="mt-3 inline-flex items-center gap-1 text-chip font-semibold text-link hover:underline">
                      {t.cta} <ArrowRight size={14} aria-hidden />
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </Reveal>
        </section>

        {/* ------------------------------------------------------------- Events */}
        {aiq && (aiqDays === null || aiqDays >= 0) && (
          <section id="events" aria-labelledby="events-h" className="scroll-mt-32 pt-20">
            <Reveal>
              <div className="relative isolate overflow-hidden rounded-[2rem] border border-line bg-card p-6 shadow-raised sm:p-10">
                <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 -z-10 h-64 w-64 rounded-full bg-highlight/60 blur-3xl" />
                <div className="grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_auto]">
                  <div>
                    <p className="eyebrow">Coming up</p>
                    <h2 id="events-h" className="mt-1 font-display text-section font-extrabold tracking-tight text-heading">
                      {aiq.name}
                    </h2>
                    <p className="mt-3 max-w-2xl text-body-lg text-body">{aiq.what}</p>
                    <div className="mt-6 flex flex-wrap items-center gap-3">
                      {regOpen ? (
                        <Button href="/aiq/register" icon={ArrowRight} iconEnd size="lg">
                          Register free
                        </Button>
                      ) : (
                        <>
                          <Button href="/aiq" icon={ArrowRight} iconEnd size="lg">
                            Learn more
                          </Button>
                          <span className="text-body-md text-muted">Registration opens Thursday 26 November.</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-4 rounded-3xl bg-[var(--brand-ink)] px-6 py-5 text-white md:flex-col md:px-8 md:py-7 md:text-center">
                    <CalendarDays size={28} aria-hidden className="text-[rgb(var(--rgb-signal))]" />
                    <div>
                      <p className="font-display text-4xl font-extrabold leading-none text-white">20 Dec</p>
                      <p className="mt-1 text-caption text-white/70">
                        Sunday · 2026
                        {aiqDays !== null && aiqDays > 0 ? ` · ${aiqDays} day${aiqDays === 1 ? '' : 's'} to go` : aiqDays === 0 ? ' · today' : ''}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </Reveal>
          </section>
        )}

        {/* ---------------------------------------------------------- Downloads */}
        {atlas.downloads.length > 0 && (
          <section id="downloads" aria-labelledby="downloads-h" className="scroll-mt-32 pt-20">
            <Reveal>
              <SectionHead id="downloads-h" eyebrow="Take it with you" title="Guides to download" description="A short PDF guide for each role. Free to print and share." />
              <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {atlas.downloads.map((d) => (
                  <li key={d.id}>
                    <a
                      href={d.href}
                      download
                      className="group flex h-full items-center gap-4 rounded-3xl border border-line bg-card p-5 shadow-edge-neutral transition hover:border-line-strong hover:shadow-raised"
                    >
                      <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-rose-soft text-rose">
                        <FileText size={22} aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-label text-heading">{d.title}</span>
                        <span className="block text-caption text-muted">PDF · for {d.for.map((a) => AUDIENCE_SHORT[a].toLowerCase()).join(', ')}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </Reveal>
          </section>
        )}

        {/* ---------------------------------------------------------------- FAQ */}
        <section id="faq" aria-labelledby="faq-h" className="scroll-mt-32 pt-20">
          <Reveal>
            <SectionHead id="faq-h" eyebrow="Questions" title="Frequently asked" />
            <div className="mt-6">
              <Accordion items={atlas.faq.map((f, i) => ({ id: `faq-${i}`, question: f.q, answer: f.a }))} />
            </div>
          </Reveal>
        </section>

        {/* ---------------------------------------------------------- Final CTA */}
        <section aria-labelledby="cta-h" className="pt-20">
          <div className="relative isolate overflow-hidden rounded-[2rem] bg-[var(--brand-ink)] p-8 text-white sm:p-12">
            <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_90%_100%,rgb(var(--rgb-money)/0.3),transparent_50%)]" />
            <h2 id="cta-h" className="max-w-2xl font-display text-section font-extrabold tracking-tight text-white">
              Pick your first step.
            </h2>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button href="/signup" icon={ArrowRight} iconEnd size="lg">
                Start free as a student
              </Button>
              <Link href="/colleges" className="inline-flex min-h-[48px] items-center rounded-full bg-white/10 px-5 text-label text-white transition hover:bg-white/20">
                Book a college demo
              </Link>
              <Link href="/contact" className="inline-flex min-h-[48px] items-center rounded-full bg-white/10 px-5 text-label text-white transition hover:bg-white/20">
                Contact us
              </Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/10 pt-6 text-body-md text-white/80">
              <li>
                <a href={`mailto:${atlas.contact.email}`} className="inline-flex items-center gap-2 hover:text-white">
                  <Mail size={16} aria-hidden /> {atlas.contact.email}
                </a>
              </li>
              {atlas.contact.phone && (
                <li className="inline-flex items-center gap-2">
                  <Phone size={16} aria-hidden /> {atlas.contact.phone}
                </li>
              )}
              {atlas.contact.whatsapp && (
                <li className="inline-flex items-center gap-2">
                  <MessageCircle size={16} aria-hidden /> {atlas.contact.whatsapp}
                </li>
              )}
              {atlas.contact.address && (
                <li className="inline-flex items-center gap-2">
                  <MapPin size={16} aria-hidden /> {atlas.contact.address}
                </li>
              )}
            </ul>
          </div>
        </section>
      </main>
      <Footer />

      <FeatureDrawer feature={open} categoryLabel={catLabel(open)} onClose={() => setOpen(null)} />
    </>
  );
}

export const getStaticProps: GetStaticProps<Props> = async () => {
  const report = validateAtlas(sourceAtlas);
  if (report.errors.length) {
    throw new Error(`TiEEdu atlas has errors:\n${report.errors.join('\n')}`);
  }
  const pub = stripFills(publicAtlas(sourceAtlas));
  // Offer only the files that are really in public/downloads.
  const publicDir = path.join(process.cwd(), 'public');
  pub.downloads = pub.downloads.filter((d) => fs.existsSync(path.join(publicDir, d.href)));
  return { props: { atlas: pub } };
};

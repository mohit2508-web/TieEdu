import React, { useEffect, useRef, useState } from 'react';
import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import { Footer } from '@/components/layout/Footer';
import { useAuth } from '@/context/AuthContext';
import {
  AiqShell, BadgeChip, Countdown, aiqBtn, aiqBtnGhost, aiqBtnOnBlue, aiqCard, aiqEyebrow, rememberCampaignParams,
} from '@/components/aiq/AiqUi';
import { AIQ_CHALLENGES } from '@/components/aiq/aiqContent';
import { AddToCalendar, CountdownPhrase, IndiaMap, SpeakerSlots, TeaserButton, TryOneNow } from '@/components/aiq/AiqLandingParts';
import { AsciiField, Marquee, Reveal, ScrollGrow, SlideLine, WordReveal } from '@/components/aiq/AiqMotion';
import { AiqScale } from '@/components/aiq/AiqScale';
import { AIQ_DATES, AiqInfo, aiqInfo, aiqInstitutionBoard, aiqMe } from '@/lib/aiqApi';
import { AiqInvite, lookupInvite, ogQuery } from '@/lib/aiqInvite';
import { isRootDepth } from '@/lib/navConfig';

/**
 * AIQ India 2027 landing (/aiq). An editorial, scroll-led event page: a blue
 * hero with a live ASCII "AIQ", big thin type, a manifesto that lights up word
 * by word, a sticky "how it works" story, shapes that grow into sections, and
 * stacked track panels. Phone first; every motion has a still fallback.
 */

const SITE = 'https://tieedu.in';
const DEFAULT_OG_IMAGE = `${SITE}/aiq/og-card.png`;

interface Props { invite: AiqInvite }

export const getServerSideProps: GetServerSideProps<Props> = async ({ query }) => {
  const invite: AiqInvite = query.inst || query.ref
    ? await lookupInvite(query)
    : { instCode: '', refCode: '', institution: null, inviter: null };
  return { props: { invite } };
};

const TRACKS = [
  { id: 'junior', name: 'Junior', who: 'Class 8 – 10', big: '8–10', line: 'Simple words, picture questions and big ideas. Your first national rank.', tint: '#F2FAEE' },
  { id: 'senior', name: 'Senior', who: 'Class 11 – 12', big: '11–12', line: 'AI in daily life, in careers and in the news. The track for the boards generation.', tint: '#E4F1F2' },
  { id: 'college', name: 'College', who: 'UG / PG, any stream', big: 'UG·PG', line: 'Engineering, commerce, arts and science. Using AI at work, with judgement.', tint: '#E8F0FB' },
];

const DAY: [string, string][] = [
  ['10:00 am', 'Opening ceremony, live'],
  ['10:15 am', 'Keynote by an APD Academy chief guest'],
  ['11:00 am', 'Test opens: start any time till 1:35 pm'],
  ['12:00 pm', 'Live masterclass: Prompting like a pro'],
  ['2:00 pm', 'Test closes'],
  ['3:30 pm', 'Results: every student gets their AIQ'],
  ['4:30 pm', 'Grand Finale: the top 15 go live'],
  ['7:15 pm', 'Winners crowned'],
];

const STEPS = [
  { n: '01', lead: 'Register free.', rest: 'One minute: pick your track and your school or college. Students under 18 add a parent.' },
  { n: '02', lead: 'Practise every day.', rest: 'A new AI question daily till 31 December, a free practice test, and Warm-up Sundays on 13, 20 and 27 December.' },
  { n: '03', lead: 'Take the test on New Year’s Day.', rest: 'Friday 1 January 2027, start any time from 11:00 am to 1:35 pm. 25 questions, 25 minutes, from your phone.' },
];

const BADGES: [string, string][] = [
  ['champion', 'AIQ Champion'], ['finalist', 'AIQ Finalist'], ['elite', 'AIQ Elite · Top 1%'], ['star', 'AIQ Star · Top 10%'],
  ['certified', 'AIQ Certified'], ['warmup_topper', 'Warm-up Topper'], ['practice_streak', '7-Day Streak'], ['squad_leader', 'Squad Leader'],
];

const FAQ: [string, string][] = [
  ['Is it really free?', 'Yes. Registration, the daily AI question, the practice test, the warm-ups and the final test are all free.'],
  ['Do I need to know coding?', 'No. AIQ is about understanding and using AI: what it is, where it is used, how to ask it good questions and how to use it safely.'],
  ['When is the test?', 'Friday 1 January 2027, New Year’s Day. Start any time between 11:00 am and 1:35 pm IST. Once you start, you have 25 minutes for 25 questions.'],
  ['Can I take it on my phone?', 'Yes. Any phone, tablet or computer with a browser works. Your answers are kept on your phone even if the internet drops for a moment.'],
  ['Who can take part?', 'Students from Class 8 to college (UG or PG), in any stream, anywhere in India. Students under 18 need a parent or guardian to agree on the form.'],
  ['How is the AIQ score worked out?', 'Each right answer is 8 points, out of 200. There is no negative marking. If two students tie, the one who finished faster ranks higher.'],
  ['How are the winners chosen?', 'The top 5 in each track play a live Grand Finale the same evening with APD Academy speakers. The finale decides the Champions.'],
  ['Will my details be shared?', 'Only if you tick the box to hear from our partners. Your phone number and email are never shared otherwise.'],
];

/** Phones only: a Register bar once the hero button scrolls away, hidden again at the closing CTA. */
const StickyCta: React.FC<{ href: string; label: string; heroRef: React.RefObject<HTMLElement>; endRef: React.RefObject<HTMLElement> }> = ({ href, label, heroRef, endRef }) => {
  const router = useRouter();
  const [heroSeen, setHeroSeen] = useState(true);
  const [endSeen, setEndSeen] = useState(false);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const watch = (el: HTMLElement | null, set: (v: boolean) => void, pastCounts: boolean) => {
      if (!el) return null;
      const o = new IntersectionObserver(([e]) => set(e.isIntersecting || (pastCounts && e.boundingClientRect.top < 0)));
      o.observe(el);
      return o;
    };
    const a = watch(heroRef.current, setHeroSeen, false);
    const b = watch(endRef.current, setEndSeen, true);
    return () => { a?.disconnect(); b?.disconnect(); };
  }, [heroRef, endRef]);
  const show = !heroSeen && !endSeen;
  const bottom = isRootDepth(router.pathname) ? 'var(--tabbar-total)' : 'var(--safe-bottom, 0px)';
  return (
    <div
      aria-hidden={!show}
      className={`fixed inset-x-0 z-30 border-t border-[#E2E8F0] bg-white/95 px-4 py-3 backdrop-blur transition-transform duration-200 motion-reduce:transition-none md:hidden ${show ? 'translate-y-0' : 'pointer-events-none translate-y-[150%]'}`}
      style={{ bottom }}
    >
      <div className="mx-auto flex max-w-md items-center gap-3">
        <p className="flex-1 text-sm leading-tight text-[#40566D]"><b className="text-[#021C29]">Free</b> · Fri 1 Jan · 25 min</p>
        <Link href={href} tabIndex={show ? 0 : -1} className={`${aiqBtn} min-h-[44px] px-4 py-2`}>{label}</Link>
      </div>
    </div>
  );
};

/** §How it works: the step in view lights up; on wide screens a sticky visual follows it. */
const StepVisual: React.FC<{ i: number }> = ({ i }) => {
  if (i === 0) {
    return (
      <div className={`${aiqCard} w-full max-w-sm p-6 shadow-[0_30px_60px_-30px_rgba(2,28,41,0.25)]`}>
        <p className={aiqEyebrow}>Register</p>
        <div className="mt-4 space-y-3">
          {['Riya Sharma', 'Senior · Class 11', 'Delhi Public School, Pune'].map((v) => (
            <div key={v} className="rounded-[10px] border border-[#E2E8F0] bg-[#F7F9FC] px-4 py-3 text-sm text-[#021C29]">{v}</div>
          ))}
          <div className="flex items-center gap-2 text-sm text-[#40566D]"><span className="grid h-5 w-5 place-items-center rounded bg-[#305EFF] text-xs text-white">✓</span>My parent agrees</div>
        </div>
        <div className={`${aiqBtn} mt-5 w-full`}>Register free</div>
      </div>
    );
  }
  if (i === 1) {
    return (
      <div className={`${aiqCard} w-full max-w-sm p-6 shadow-[0_30px_60px_-30px_rgba(2,28,41,0.25)]`}>
        <div className="flex items-center justify-between"><p className={aiqEyebrow}>Today’s AI question</p><span className="text-sm font-semibold text-[#C2410C]">9-day streak</span></div>
        <p className="mt-3 font-display text-xl">Which of these uses AI?</p>
        <div className="mt-4 space-y-2 text-sm">
          {['A calculator', 'Face unlock on your phone', 'A light switch'].map((v, k) => (
            <div key={v} className={`rounded-[10px] border-2 px-4 py-2.5 ${k === 1 ? 'border-[#059669] bg-[#059669]/10' : 'border-[#E2E8F0]'}`}>{v}</div>
          ))}
        </div>
        <p className="mt-3 text-sm font-semibold text-[#305EFF]">63% of students got this right.</p>
      </div>
    );
  }
  return (
    <div className="w-full max-w-sm rounded-[20px] bg-[#021C29] p-6 text-white shadow-[0_30px_60px_-30px_rgba(2,28,41,0.5)]">
      <div className="flex items-center justify-between text-sm"><span className="text-white/70">Question 7 of 25</span><span className="rounded-full bg-white/10 px-3 py-1 font-display text-lg tabular-nums">18:42</span></div>
      <div className="mt-3 h-1.5 rounded-full bg-white/10"><div className="h-full w-[62%] rounded-full bg-[#305EFF]" /></div>
      <p className="mt-5 font-display text-xl">A chatbot quotes a book that does not exist. This is called…</p>
      <div className="mt-4 space-y-2 text-sm">
        {['Overfitting', 'Hallucination', 'Encryption'].map((v, k) => (
          <div key={v} className={`rounded-[10px] border px-4 py-2.5 ${k === 1 ? 'border-[#305EFF] bg-[#305EFF]/25' : 'border-white/15'}`}>{v}</div>
        ))}
      </div>
      <p className="mt-3 text-xs text-[#6EE7B7]">All answers saved ✓</p>
    </div>
  );
};

const Step: React.FC<{ s: (typeof STEPS)[number]; i: number; onActive: (i: number) => void; active: boolean }> = ({ s, i, onActive, active }) => {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: '-45% 0px -45% 0px' });
  useEffect(() => { if (inView) onActive(i); }, [inView, i, onActive]);
  return (
    <div ref={ref} className="py-10 lg:min-h-[62vh] lg:py-24">
      <p className={`font-display text-[28px] leading-[1.15] transition-colors duration-500 sm:text-[40px] lg:text-[52px] ${active ? 'text-[#021C29]' : 'text-[#021C29]/20'}`}>
        <sup className="mr-2 align-super text-[0.4em] tracking-normal text-[#305EFF]">({s.n})</sup>
        <span className={active ? 'text-[#305EFF]' : ''}>{s.lead}</span> {s.rest}
      </p>
      <div className="mt-8 flex justify-center lg:hidden"><StepVisual i={i} /></div>
    </div>
  );
};

/** Inline pill in the big type. */
const Pill: React.FC<{ children: React.ReactNode; tint: string; wide?: boolean }> = ({ children, tint, wide }) => (
  <span className={`mx-[0.12em] inline-flex h-[0.78em] items-center justify-center overflow-hidden rounded-full align-[-0.06em] ${wide ? 'w-[1.9em]' : 'w-[1.45em]'}`} style={{ backgroundColor: tint }} aria-hidden="true">
    {children}
  </span>
);

export default function AiqLanding({ invite }: Props) {
  const router = useRouter();
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const [info, setInfo] = useState<AiqInfo | null>(null);
  const [registered, setRegistered] = useState<boolean | null>(null);
  const [board, setBoard] = useState<{ name: string; city: string; registrations: number }[]>([]);
  const [step, setStep] = useState(0);
  const heroCtaRef = useRef<HTMLDivElement>(null);
  const endCtaRef = useRef<HTMLElement>(null);
  const inst = invite.institution || '';

  useEffect(() => {
    aiqInfo().then(setInfo).catch(() => {});
    aiqInstitutionBoard().then((b) => setBoard(b.rows)).catch(() => {});
  }, []);
  useEffect(() => { if (router.isReady) rememberCampaignParams(router.query); }, [router.isReady, router.query]);
  useEffect(() => {
    if (!user) { setRegistered(null); return; }
    aiqMe().then((m) => setRegistered(m.registered)).catch(() => setRegistered(null));
  }, [user]);

  const cta = registered
    ? { href: '/aiq/dashboard', label: 'My AIQ dashboard' }
    : info && !info.registration_open && info.phase !== 'before'
      ? { href: '/aiq/leaderboard', label: 'See the leaderboard' }
      : { href: '/aiq/register', label: 'Register free' };

  const eventLd = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: 'AIQ India 2027 — National AI Quiz for Students',
    description: "India's national AI quiz for students from Class 8 to college, on New Year's Day 2027. Free, online, 25 minutes. Find your AIQ and your national rank.",
    startDate: AIQ_DATES.test_opens,
    endDate: '2027-01-01T19:45:00+05:30',
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
    location: { '@type': 'VirtualLocation', url: `${SITE}/aiq` },
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR', url: `${SITE}/aiq/register`, availability: 'https://schema.org/InStock', validFrom: AIQ_DATES.registration_opens },
    organizer: { '@type': 'Organization', name: 'TiEEdu', url: SITE },
    image: [DEFAULT_OG_IMAGE],
  };

  const cardQuery = ogQuery(invite);
  const ogImage = cardQuery ? `${SITE}/aiq/og.png${cardQuery}` : DEFAULT_OG_IMAGE;
  const ogTitle = invite.inviter
    ? `${invite.inviter} invited you to AIQ India 2027. What's your AIQ?`
    : invite.institution
      ? `${invite.institution} invites you to AIQ India 2027. What's your AIQ?`
      : "AIQ India 2027 — What's your AIQ?";
  const ogDescription = "India's national AI quiz for students, Class 8 to college. Free. 25 minutes on your phone. Friday 1 January 2027, New Year's Day.";
  const ogAlt = "AIQ India 2027: What's your AIQ? Free national AI quiz, Friday 1 January 2027, 25 minutes, Class 8 to college.";

  return (
    <>
      <Head>
        <title>AIQ India 2027 — What&apos;s your AIQ? National AI Quiz on New Year&apos;s Day | TiEEdu</title>
        <meta name="description" content="AIQ India 2027: a free national AI quiz for Class 8 to college students on New Year's Day, Friday 1 January 2027. 25 minutes, from your phone. Get your AIQ score, national rank and a signed certificate." />
        <link rel="canonical" href={`${SITE}/aiq`} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="TiEEdu" key="og:site_name" />
        <meta property="og:title" content={ogTitle} />
        <meta property="og:description" content={ogDescription} />
        <meta property="og:url" content={`${SITE}/aiq`} />
        <meta property="og:image" content={ogImage} />
        <meta property="og:image:type" content="image/png" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content={ogAlt} />
        <meta name="twitter:card" content="summary_large_image" key="twitter:card" />
        <meta name="twitter:title" content={ogTitle} />
        <meta name="twitter:description" content={ogDescription} />
        <meta name="twitter:image" content={ogImage} />
        <meta name="twitter:image:alt" content={ogAlt} />
        <meta name="theme-color" content="#305EFF" />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(eventLd) }} />
      </Head>

      <AiqShell>
        {/* Hero: blue field, live ASCII "AIQ", big thin type */}
        <section className="relative overflow-hidden bg-[#305EFF] text-white">
          <AsciiField word="AIQ" color="rgba(255,255,255,0.20)" className="absolute inset-0" cell={14} contrast={0.8} />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#305EFF]/0 via-[#305EFF]/30 to-[#305EFF]" aria-hidden="true" />
          {/* Desktop: the photo fills the right of the hero and fades into the blue on its left and bottom. */}
          <motion.img
            src="/aiq/hero-people.webp"
            alt=""
            aria-hidden="true"
            width={1656}
            height={950}
            fetchPriority="high"
            decoding="async"
            className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[62%] object-cover object-right lg:block"
            style={{
              WebkitMaskImage: 'linear-gradient(to right, transparent 0%, #000 38%), linear-gradient(to bottom, #000 72%, transparent 100%)',
              maskImage: 'linear-gradient(to right, transparent 0%, #000 38%), linear-gradient(to bottom, #000 72%, transparent 100%)',
              WebkitMaskComposite: 'source-in',
              maskComposite: 'intersect',
            }}
            initial={reduce ? false : { opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
          />
          <div className="relative mx-auto flex min-h-[calc(100svh-var(--header-total,64px)-var(--tabbar-total,0px))] max-w-7xl flex-col justify-end px-4 pb-8 pt-10 sm:px-6 sm:pb-12 lg:min-h-[86vh]">
            <motion.div initial={reduce ? false : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}>
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-white/80">/India’s national AI quiz · New Year’s Day 2027</p>
              {(invite.inviter || inst) && (
                <p className="mt-3 inline-block rounded-full bg-white/15 px-3 py-1 text-sm font-semibold backdrop-blur">
                  {invite.inviter ? `${invite.inviter} invited you` : `Invited by ${inst}`}
                </p>
              )}
              <h1 className="mt-4 font-display font-normal leading-[0.86] tracking-[-0.05em]">
                <span className="block text-[13vw] sm:text-[9vw] lg:text-[120px]">What’s your</span>
                <span className="block text-[38vw] sm:text-[28vw] lg:text-[300px]">AIQ?</span>
              </h1>
            </motion.div>
            <motion.div
              className="mt-6 grid gap-6 lg:mt-2 lg:grid-cols-[1.1fr_1fr] lg:items-end"
              initial={reduce ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
            >
              <div>
                <p className="max-w-xl text-lg leading-snug text-white/90 sm:text-xl">
                  A free 25-minute AI quiz for students from Class 8 to college. Your AI Quotient, your national rank and a signed certificate, on the first day of 2027.
                </p>
                <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold uppercase tracking-[0.06em]">
                  {['Fri · 1 Jan 2027', '11:00 am – 1:35 pm IST', 'Free', '₹1 Lakh+ prizes'].map((c) => (
                    <span key={c} className="rounded-[6px] border border-white/30 px-3 py-1.5">{c}</span>
                  ))}
                </div>
                <div ref={heroCtaRef} className="mt-6 flex flex-wrap gap-3">
                  <Link href={cta.href} className={aiqBtnOnBlue}>{cta.label}</Link>
                  <a href="#try" className="inline-flex min-h-[48px] items-center rounded-[6px] border border-white/50 px-6 text-sm font-semibold uppercase tracking-[0.06em] text-white transition hover:bg-white/10">Try a question</a>
                </div>
                {info?.registrations ? (
                  <p className="mt-4 text-sm text-white/80"><b className="text-white">{info.registrations.toLocaleString('en-IN')}</b> {info.registrations === 1 ? 'student has' : 'students have'} registered</p>
                ) : null}
                <div className="mt-4"><TeaserButton /></div>
              </div>
              <div>
              {/* Phones and tablets: the people from the photo, right above the timer. */}
              <img
                src="/aiq/hero-people-m.webp"
                alt="Students, a parent and a teacher with phones and tablets, looking ahead"
                width={900}
                height={706}
                loading="eager"
                decoding="async"
                className="mb-4 block h-auto w-full rounded-[20px] object-cover lg:hidden"
              />
              <div className="rounded-[20px] bg-white p-4 text-[#021C29] shadow-[0_30px_60px_-30px_rgba(2,28,41,0.45)] sm:p-5">
                <CountdownPhrase className="mb-3 text-lg" />
                <Countdown target={AIQ_DATES.test_opens} size="md" label="The test opens in" />
              </div>
              </div>
            </motion.div>
          </div>
        </section>

        <div className="border-y border-[#E2E8F0] bg-white py-4 font-display text-lg uppercase tracking-[-0.01em] text-[#021C29] sm:text-2xl">
          <Marquee items={['25 questions', '25 minutes', 'Three tracks', 'National rank', 'Signed certificate', '₹1 Lakh+ in prizes', 'Live Grand Finale', 'New Year’s Day']} />
        </div>

        {/* Manifesto */}
        <section className="mx-auto max-w-5xl px-4 py-20 sm:px-6 sm:py-32">
          <WordReveal
            className="text-center font-display text-[30px] leading-[1.12] tracking-[-0.03em] text-[#021C29] sm:text-[48px] lg:text-[60px]"
            text="Every year starts with a resolution. 2027 starts with a question. Not what you want to change, but how well you understand the technology changing everything. What’s your AIQ?"
            highlight={['AIQ', 'question']}
          />
        </section>

        {/* How it works: sticky story */}
        <section id="how" className="scroll-mt-24 bg-[#F7F9FC]">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:grid lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-10">
            <div>
              <p className={`${aiqEyebrow} pt-6 lg:pt-20`}>How it works</p>
              {STEPS.map((s, i) => <Step key={s.n} s={s} i={i} active={step === i} onActive={setStep} />)}
            </div>
            <div className="relative hidden lg:block">
              <div className="sticky top-[calc(var(--header-total,64px)+10vh)] flex h-[70vh] items-center justify-center">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={step}
                    className="flex w-full justify-center"
                    initial={reduce ? false : { opacity: 0, y: 40, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={reduce ? undefined : { opacity: 0, y: -30, scale: 0.98 }}
                    transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <StepVisual i={step} />
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </section>

        {/* Big type with inline pills */}
        <section className="overflow-hidden px-4 py-20 sm:px-6 sm:py-28">
          <div className="mx-auto max-w-7xl text-center font-display text-[12vw] uppercase leading-[0.92] tracking-[-0.05em] text-[#021C29] sm:text-[11vw] lg:text-[150px]">
            <SlideLine from="left">What’s<Pill tint="#E1F7C8"><svg viewBox="0 0 40 20" className="h-[55%] w-[70%]" fill="none" stroke="#305EFF" strokeWidth="2.5" strokeLinecap="round"><path d="M4 10h30M26 3l8 7-8 7" /></svg></Pill>your</SlideLine>
            <SlideLine from="right">( <Pill tint="#E4F1F2" wide><span className="flex items-center gap-[0.09em]">{[0, 1, 2].map((d) => <span key={d} className="h-[0.13em] w-[0.13em] animate-bounce rounded-full bg-[#305EFF] motion-reduce:animate-none" style={{ animationDelay: `${d * 0.15}s` }} />)}</span></Pill> AI )</SlideLine>
            <SlideLine from="left"><span className="text-[#305EFF]">/ Quotient? /</span></SlideLine>
            <SlideLine from="right"><span className="text-[#34D399]">✳</span> Find out</SlideLine>
          </div>
        </section>

        {/* AIQ Scale grows out of a pill */}
        <section className="px-3 pb-16 sm:px-6">
          <ScrollGrow tint="#F2FAEE" className="mx-auto max-w-7xl">
            <div className="px-5 py-12 sm:px-10 sm:py-16">
              <p className={aiqEyebrow}>The AIQ Scale</p>
              <h2 className="mt-3 font-display text-[40px] leading-[1] tracking-[-0.04em] sm:text-[64px]">Your score gets a name.</h2>
              <p className="mt-3 max-w-2xl text-lg text-[#40566D]">Every student gets an AIQ out of 200 and one of five titles. Which one will you share on 1 January?</p>
              <div className="mt-8"><AiqScale /></div>
            </div>
          </ScrollGrow>
        </section>

        {/* Three tracks: stacked panels */}
        <section className="mx-auto max-w-7xl px-3 pb-10 sm:px-6">
          <p className={`${aiqEyebrow} px-2`}>Three tracks, one national leaderboard each</p>
          <div className="mt-4">
            {TRACKS.map((t, i) => (
              <div
                key={t.id}
                className="sticky mb-6 overflow-hidden rounded-[28px] px-6 py-10 shadow-[0_-20px_40px_-30px_rgba(2,28,41,0.25)] sm:px-12 sm:py-14"
                style={{ backgroundColor: t.tint, top: `calc(var(--header-total, 64px) + ${16 + i * 22}px)` }}
              >
                <div className="grid items-end gap-6 lg:grid-cols-[1fr_auto]">
                  <div>
                    <p className="text-sm font-semibold uppercase tracking-[0.08em] text-[#305EFF]">/{t.who}</p>
                    <h3 className="mt-2 font-display text-[64px] leading-[0.9] tracking-[-0.05em] sm:text-[110px]">{t.name}</h3>
                    <p className="mt-4 max-w-md text-lg text-[#40566D]">{t.line}</p>
                  </div>
                  <p className="font-display text-[80px] leading-none tracking-[-0.06em] text-[#305EFF]/15 sm:text-[180px]" aria-hidden="true">{t.big}</p>
                </div>
              </div>
            ))}
          </div>
          <Reveal className="px-2 pt-10">
            <p className={aiqEyebrow}>Five challenges</p>
            <h3 className="mt-3 font-display text-[36px] leading-[1] tracking-[-0.04em] sm:text-[56px]">One test. Five AI challenges.</h3>
            <p className="mt-3 max-w-3xl text-lg text-[#40566D]">Every track’s 25 questions come from these five, and your result shows how you did in each.</p>
            <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {AIQ_CHALLENGES.map((c, n) => (
                <li key={c.id}>
                  <Link
                    href={`/aiq/syllabus#${c.id}`}
                    className="group flex h-full flex-col rounded-[20px] p-5 transition hover:-translate-y-1 hover:shadow-[0_20px_40px_-24px_rgba(2,28,41,0.45)]"
                    style={{ background: c.tint }}
                  >
                    <span className="font-display text-sm" style={{ color: c.ink }}>({String(n + 1).padStart(2, '0')})</span>
                    <span className="mt-3 font-display text-[26px] leading-[1.02] tracking-[-0.03em] text-[#021C29] lg:mt-6">{c.short}</span>
                    <span className="text-xs font-semibold uppercase tracking-[0.08em]" style={{ color: c.ink }}>Challenge</span>
                    <span className="mt-3 text-sm text-[#40566D]">{c.tagline}</span>
                    <span className="mt-auto pt-3 text-xs font-semibold text-[#5B6B7F] lg:pt-5">{c.topic} <span aria-hidden="true" className="inline-block transition group-hover:translate-x-1">→</span></span>
                  </Link>
                </li>
              ))}
            </ol>
            <Link href="/aiq/syllabus" className={`${aiqBtnGhost} mt-6`}>Key ideas and sample questions</Link>
          </Reveal>
        </section>

        {/* Try one now: dark ASCII card */}
        <section id="try" className="scroll-mt-24 px-3 py-16 sm:px-6">
          <div className="mx-auto max-w-7xl overflow-hidden rounded-[28px] bg-[#04121B]">
            <div className="grid lg:grid-cols-[1fr_1.1fr]">
              <div className="p-7 pb-14 sm:p-12">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#6EE7B7]">/Try one now</p>
                <h2 className="aiq-serif mt-4 text-[52px] leading-[0.95] text-white sm:text-[76px]"><i>Three questions.</i><br />No sign-in.</h2>
                <p className="mt-5 max-w-md text-lg text-white/70">One from each track, against AIQ Bot. Every question hides a trap, and the options shuffle each time you play.</p>
              </div>
              <AsciiField word="?" color="rgba(110,231,183,0.85)" className="hidden h-80 sm:block lg:h-auto" cell={11} contrast={0.9} label="An animated question mark drawn in text characters" />
            </div>
          </div>
          <div className="mx-auto -mt-8 max-w-3xl px-1 sm:-mt-10 sm:px-2">
            <TryOneNow ctaHref={cta.href} ctaLabel={cta.label} registrations={info?.registrations} />
          </div>
        </section>

        {/* New Year's Day, live */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
          <p className={aiqEyebrow}>1 January 2027</p>
          <h2 className="mt-3 font-display text-[48px] leading-[0.95] tracking-[-0.05em] sm:text-[96px]">New Year’s Day, live.</h2>
          <ol className="mt-10 grid gap-x-10 sm:grid-cols-2">
            {DAY.map(([t, d], i) => (
              <Reveal as="li" key={t} delay={(i % 2) * 0.08} className="flex items-baseline gap-5 border-b border-[#E2E8F0] py-4">
                <span className="w-24 shrink-0 font-display text-2xl tabular-nums tracking-[-0.03em] text-[#305EFF]">{t}</span>
                <span className="text-lg text-[#021C29]">{d}</span>
              </Reveal>
            ))}
          </ol>
          <AddToCalendar className="mt-8" />
        </section>

        {/* Prizes */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
          <h2 className="font-display text-[22vw] leading-[0.85] tracking-[-0.07em] sm:text-[180px]">₹1 Lakh+.</h2>
          <p className="mt-2 font-display text-2xl tracking-[-0.02em] text-[#40566D] sm:text-4xl">In prizes, and a live national stage.</p>
          <div className="mt-12 grid gap-8 md:grid-cols-3 md:gap-0">
            {[
              ['Champions', 'One per track: cash prize, trophy, a live spot on APD Academy and 1:1 mentoring with an international speaker. Runners-up win cash prizes and trophies.'],
              ['Grand Finalists', 'The top 15 play live on the national stream on New Year’s evening, with medals and a place in the Hall of Fame.'],
              ['Everyone else', 'Top 1%: free AI.FIRST course and a closed-door masterclass. Top 10%: merit certificate. Everyone who finishes: AIQ score, national rank and a signed certificate.'],
            ].map(([h, d], i) => (
              <Reveal key={h} delay={i * 0.1} className="md:border-l md:border-[#E2E8F0] md:px-8 md:first:border-l-0 md:first:pl-0">
                <h3 className="font-display text-[34px] tracking-[-0.03em]">{h}</h3>
                <p className="mt-3 text-[#40566D]">{d}</p>
              </Reveal>
            ))}
          </div>
          <div className="mt-10 flex flex-wrap gap-2">
            {BADGES.map(([id, label]) => <BadgeChip key={id} id={id} label={label} />)}
          </div>
        </section>

        {/* Speakers */}
        <section className="bg-[#F7F9FC] px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-7xl">
            <p className={aiqEyebrow}>Knowledge Partner · APD Academy</p>
            <h2 className="mt-3 font-display text-[40px] leading-[1] tracking-[-0.04em] sm:text-[72px]">International AI speakers, live.</h2>
            <p className="mt-3 text-[#40566D]">One new speaker revealed every few days from 15 December.</p>
            <SpeakerSlots />
          </div>
        </section>

        {/* India map and campuses */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
          <p className={aiqEyebrow}>India is taking AIQ</p>
          <h2 className="mt-3 font-display text-[40px] leading-[1] tracking-[-0.04em] sm:text-[72px]">Which state is most AI-ready?</h2>
          <div className="mt-10"><IndiaMap /></div>

          <div className="mt-16 grid gap-6 lg:grid-cols-2">
            <div className={`${aiqCard} p-6 sm:p-8`}>
              <p className={aiqEyebrow}>AI-ready institutions</p>
              <h3 className="mt-3 font-display text-3xl tracking-[-0.03em]">Is yours India’s most AI-ready campus?</h3>
              {board.length ? (
                <ol className="mt-5 divide-y divide-[#EDF1F6]">
                  {board.slice(0, 6).map((b, i) => (
                    <li key={`${b.name}-${i}`} className="flex items-center gap-4 py-2.5">
                      <span className={`w-6 font-display text-lg ${i < 3 ? 'text-[#305EFF]' : 'text-[#5B6B7F]'}`}>{i + 1}</span>
                      <span className="flex-1"><b>{b.name}</b>{b.city ? <span className="text-[#5B6B7F]"> · {b.city}</span> : null}</span>
                      <span className="tabular-nums text-[#40566D]">{b.registrations.toLocaleString('en-IN')}</span>
                    </li>
                  ))}
                </ol>
              ) : <p className="mt-4 text-[#40566D]">The board fills up as schools and colleges join.</p>}
              <Link href="/aiq/leaderboard" className={`${aiqBtnGhost} mt-6`}>Full leaderboard</Link>
            </div>
            <div className="rounded-[20px] bg-[#E8F0FB] p-6 sm:p-8">
              <p className={aiqEyebrow}>For teachers and TPOs</p>
              <h3 className="mt-3 font-display text-3xl tracking-[-0.03em]">Bring your whole campus.</h3>
              <p className="mt-3 text-[#40566D]">Get your institution link, a QR poster for the notice board, a WhatsApp message for class groups and live counts in the partner kit.</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/aiq/partner" className={aiqBtn}>Open the partner kit</Link>
                <a href="mailto:contact@tieedu.in?subject=AIQ%20India%202027%20institution%20link" className={aiqBtnGhost}>Ask for a link</a>
              </div>
              <a href="/aiq/AIQ-India-2027-for-Schools.pdf" download className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#305EFF] underline-offset-4 hover:underline">
                ↓ Download the school brochure (PDF, 8 pages)
              </a>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
          <h2 className="font-display text-[40px] leading-[1] tracking-[-0.04em] sm:text-[64px]">Questions.</h2>
          <div className="mt-8 border-t border-[#E2E8F0]">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group border-b border-[#E2E8F0] py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold marker:hidden">
                  {q}
                  <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[#D7DEE8] text-[#305EFF] transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 max-w-3xl text-[#40566D]">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Closing */}
        <section ref={endCtaRef} className="px-3 pb-16 sm:px-6">
          <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[28px] bg-[#305EFF] px-6 py-16 text-center text-white sm:py-24">
            <AsciiField word="2027" color="rgba(255,255,255,0.14)" className="absolute inset-0" cell={13} contrast={0.85} />
            <div className="relative">
              <h2 className="font-display text-[15vw] leading-[0.9] tracking-[-0.05em] sm:text-[120px]">Start 2027<br />smarter.</h2>
              <p className="mx-auto mt-5 max-w-xl text-lg text-white/90">Friday 1 January · Free · 25 minutes · Class 8 to college</p>
              <Link href={cta.href} className={`${aiqBtnOnBlue} mt-8`}>{cta.label}</Link>
            </div>
          </div>
        </section>
      </AiqShell>
      {!registered && <StickyCta href={cta.href} label={cta.label} heroRef={heroCtaRef} endRef={endCtaRef} />}
      <Footer />
    </>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Footer } from '@/components/layout/Footer';
import { useAuth } from '@/context/AuthContext';
import {
  AiqShell, BadgeChip, Countdown, NeuralArt, aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow, rememberCampaignParams,
} from '@/components/aiq/AiqUi';
import { AddToCalendar, CountdownPhrase, IndiaMap, SpeakerSlots, TeaserButton, TryOneNow } from '@/components/aiq/AiqLandingParts';
import { AiqScale } from '@/components/aiq/AiqScale';
import { AIQ_DATES, AiqInfo, aiqInfo, aiqInstitutionBoard, aiqMe } from '@/lib/aiqApi';
import { AiqInvite, lookupInvite, ogQuery } from '@/lib/aiqInvite';
import { isRootDepth } from '@/lib/navConfig';

const SITE = 'https://tieedu.in';
const DEFAULT_OG_IMAGE = `${SITE}/aiq/og-card.png`;

interface Props {
  invite: AiqInvite;
}

/**
 * Server-rendered so an invite link's preview (WhatsApp, LinkedIn) can say who
 * it is from and show the matching card (AIQ_NEXT_LEVEL_PLAN.md §0.1, §0.2).
 * A plain /aiq visit makes no backend calls here.
 */
export const getServerSideProps: GetServerSideProps<Props> = async ({ query }) => {
  const invite: AiqInvite = query.inst || query.ref
    ? await lookupInvite(query)
    : { instCode: '', refCode: '', institution: null, inviter: null };
  return { props: { invite } };
};

/** Phones only: a Register bar once the hero button scrolls away, hidden again at the closing CTA. */
const StickyCta: React.FC<{ href: string; label: string; heroRef: React.RefObject<HTMLElement>; endRef: React.RefObject<HTMLElement> }> = ({ href, label, heroRef, endRef }) => {
  const router = useRouter();
  const [heroSeen, setHeroSeen] = useState(true);
  const [endSeen, setEndSeen] = useState(false);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    // "Seen" also counts a section already scrolled past, so the bar stays away from the footer.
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
  // Sit above the site's bottom tab bar when this route shows it.
  const bottom = isRootDepth(router.pathname) ? 'var(--tabbar-total)' : 'var(--safe-bottom, 0px)';
  return (
    <div
      aria-hidden={!show}
      className={`fixed inset-x-0 z-30 border-t border-white/10 bg-[#0B0D14]/95 px-4 py-3 backdrop-blur transition-transform duration-200 motion-reduce:transition-none md:hidden ${show ? 'translate-y-0' : 'pointer-events-none translate-y-[150%]'}`}
      style={{ bottom }}
    >
      <div className="mx-auto flex max-w-md items-center gap-3">
        <p className="flex-1 text-sm leading-tight text-[#C9CCD6]"><b className="font-display text-[#F5F3EE]">Free</b> · 20 Dec · 25 min</p>
        <Link href={href} tabIndex={show ? 0 : -1} className={`${aiqBtn} min-h-[44px] px-5 py-2 text-sm`}>{label}</Link>
      </div>
    </div>
  );
};

const TRACKS = [
  { id: 'junior', name: 'Junior', who: 'Class 8–10', line: 'Simple words, picture questions, big ideas.' },
  { id: 'senior', name: 'Senior', who: 'Class 11–12', line: 'AI in daily life, careers and the news.' },
  { id: 'college', name: 'College', who: 'UG / PG, any stream', line: 'Engineering, commerce, arts, science: all welcome.' },
];

const DAY = [
  ['10:00 am', 'Opening ceremony, live'],
  ['10:15 am', 'Keynote by an APD Academy chief guest'],
  ['11:00 am', 'Test opens: start any time till 1:35 pm'],
  ['12:00 pm', 'Live masterclass: Prompting like a pro'],
  ['2:00 pm', 'Test closes'],
  ['3:30 pm', 'Results: every student gets their AIQ'],
  ['4:30 pm', 'Grand Finale: top 15 go live'],
  ['7:15 pm', 'Winners crowned'],
];

const PRIZES = [
  ['AIQ Champion (each track)', 'Cash prize, trophy, a live spot on APD Academy and 1:1 mentoring with an international speaker'],
  ['Runners-up', 'Cash prizes, trophies and the APD Live episode'],
  ['Grand Finalists', 'Live on the national stream, medals, Hall of Fame on tieedu.in'],
  ['Top 1% of India', 'Free AI.FIRST course and a closed-door APD masterclass'],
  ['Top 10% of India', 'Merit certificate and the AIQ Star badge'],
  ['Every student who finishes', 'AIQ score, national rank, certificate and badge'],
];

const BADGES: [string, string][] = [
  ['champion', 'AIQ Champion'], ['finalist', 'AIQ Finalist'], ['elite', 'AIQ Elite · Top 1%'], ['star', 'AIQ Star · Top 10%'],
  ['certified', 'AIQ Certified'], ['early_bird', 'Early Bird'], ['practice_streak', '7-Day Streak'], ['squad_leader', 'Squad Leader'],
];

const FAQ: [string, string][] = [
  ['Is it really free?', 'Yes. Registration, the practice test, the daily AI question and the final test are all free.'],
  ['Do I need to know coding?', 'No. AIQ is about understanding and using AI: what it is, where it is used, how to ask it good questions and how to use it safely.'],
  ['When is the test?', 'Sunday 20 December 2026. Start any time between 11:00 am and 1:35 pm IST. Once you start, you have 25 minutes for 25 questions.'],
  ['Can I take it on my phone?', 'Yes. Any phone, tablet or computer with a browser works. Keep 25 quiet minutes and a charged battery.'],
  ['Who can take part?', 'Students from Class 8 to college (UG or PG), in any stream, anywhere in India. Students under 18 need a parent or guardian to agree on the form.'],
  ['How is the AIQ score worked out?', 'Each right answer is 8 points, out of 200. There is no negative marking. If two students tie, the one who finished faster ranks higher.'],
  ['How are the winners chosen?', 'The top 5 in each track play a live Grand Finale the same evening with APD Academy speakers. The finale decides the Champions.'],
  ['Will my details be shared?', 'Only if you tick the box to hear from our partners. Your phone number and email are never shared otherwise.'],
];

export default function AiqLanding({ invite }: Props) {
  const router = useRouter();
  const { user } = useAuth();
  const [info, setInfo] = useState<AiqInfo | null>(null);
  const [registered, setRegistered] = useState<boolean | null>(null);
  const [board, setBoard] = useState<{ name: string; city: string; registrations: number }[]>([]);
  const heroCtaRef = useRef<HTMLDivElement>(null);
  const endCtaRef = useRef<HTMLElement>(null);
  const inst = invite.institution || '';

  useEffect(() => {
    aiqInfo().then(setInfo).catch(() => {});
    aiqInstitutionBoard().then((b) => setBoard(b.rows)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!router.isReady) return;
    rememberCampaignParams(router.query);
  }, [router.isReady, router.query]);

  useEffect(() => {
    if (!user) { setRegistered(null); return; }
    aiqMe().then((m) => setRegistered(m.registered)).catch(() => setRegistered(null));
  }, [user]);

  const cta = registered
    ? { href: '/aiq/dashboard', label: 'Go to my AIQ dashboard' }
    : info && !info.registration_open && info.phase !== 'before'
      ? { href: '/aiq/leaderboard', label: 'See the leaderboard' }
      : { href: '/aiq/register', label: 'Register free' };

  const eventLd = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: 'AIQ India 2026 — National AI Quiz for Students',
    description: "India's national AI quiz for students from Class 8 to college. Free, online, 25 minutes. Find your AIQ and your national rank.",
    startDate: AIQ_DATES.test_opens,
    endDate: '2026-12-20T19:45:00+05:30',
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
    location: { '@type': 'VirtualLocation', url: 'https://tieedu.in/aiq' },
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR', url: 'https://tieedu.in/aiq/register', availability: 'https://schema.org/InStock', validFrom: AIQ_DATES.registration_opens },
    organizer: { '@type': 'Organization', name: 'TiEEdu', url: 'https://tieedu.in' },
    image: [DEFAULT_OG_IMAGE],
  };

  // Link previews: an invite link names who it is from and gets its own card.
  const cardQuery = ogQuery(invite);
  const ogImage = cardQuery ? `${SITE}/aiq/og.png${cardQuery}` : DEFAULT_OG_IMAGE;
  const ogTitle = invite.inviter
    ? `${invite.inviter} invited you to AIQ India 2026. What's your AIQ?`
    : invite.institution
      ? `${invite.institution} invites you to AIQ India 2026. What's your AIQ?`
      : "AIQ India 2026 — What's your AIQ?";
  const ogDescription = "India's national AI quiz for students, Class 8 to college. Free. 25 minutes on your phone. Sunday 20 December 2026.";
  const ogAlt = "AIQ India 2026: What's your AIQ? Free national AI quiz, Sunday 20 December, 25 minutes, Class 8 to college.";

  return (
    <>
      <Head>
        <title>AIQ India 2026 — What&apos;s your AIQ? National AI Quiz for Students | TiEEdu</title>
        <meta name="description" content="AIQ India 2026: a free national AI quiz for Class 8 to college students on Sunday 20 December. 25 minutes, from your phone. Get your AIQ score and national rank. Top 15 go live with APD Academy's international speakers." />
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
        <meta name="theme-color" content="#0B0D14" />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(eventLd) }} />
      </Head>

      <AiqShell>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <NeuralArt className="pointer-events-none absolute -right-40 top-10 hidden w-[620px] md:block" />
          <div className="relative mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-12 sm:px-6 md:grid-cols-[1.15fr_1fr] md:pt-20">
            <div>
              <p className={aiqEyebrow}>India&apos;s national AI quiz · 2026</p>
              {(invite.inviter || inst) && (
                <p className="mt-3 inline-block rounded-full border border-[#F2C14E]/60 px-3 py-1 text-sm font-semibold text-[#F2C14E]">
                  {invite.inviter ? `${invite.inviter} invited you` : `Invited by ${inst}`}
                </p>
              )}
              <h1 className="mt-4 font-display font-extrabold leading-[0.95] tracking-tight">
                <span className="block text-5xl sm:text-6xl">What&apos;s your</span>
                <span className="block text-[6.5rem] text-[#F84109] sm:text-[9rem]">AIQ?</span>
              </h1>
              <p className="mt-5 max-w-xl text-lg text-[#C9CCD6]">
                A free 25-minute AI quiz for students from Class 8 to college. Get your AI Quotient, your national rank and a certificate.
                The top 15 go live with APD Academy&apos;s international speakers.
              </p>
              <div ref={heroCtaRef} className="mt-7 flex flex-wrap gap-3">
                <Link href={cta.href} className={aiqBtn}>{cta.label}</Link>
                <a href="#try" className={aiqBtnGhost}>Try a question</a>
              </div>
              <TeaserButton />
              {info?.registrations ? (
                <p className="mt-5 text-sm text-[#A3A8B8]"><b className="text-[#F5F3EE]">{info.registrations.toLocaleString('en-IN')}</b> {info.registrations === 1 ? 'student' : 'students'} registered so far</p>
              ) : null}
            </div>
            <div className="self-end">
              <div className={`${aiqCard} p-5 sm:p-6`}>
                <CountdownPhrase className="mb-3 text-lg" />
                <Countdown target={AIQ_DATES.test_opens} label="Test opens in" />
                <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
                  {[['20 DEC', 'Sunday, 2026'], ['25 MIN', '25 questions'], ['FREE', 'Class 8 to College']].map(([a, b]) => (
                    <div key={a} className="rounded-xl bg-white/5 px-2 py-3">
                      <dt className="font-display text-xl font-extrabold">{a}</dt>
                      <dd className="mt-1 text-xs text-[#A3A8B8]">{b}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-4 text-center text-sm text-[#F2C14E]">₹1 Lakh+ in prizes · Knowledge Partner: APD Academy</p>
                <AddToCalendar className="mt-4 justify-center border-t border-white/10 pt-4" />
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14 sm:px-6">
          <p className={aiqEyebrow}>How it works</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold sm:text-4xl">Three steps to your AIQ</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              ['Register free', 'One minute. Pick your track and your school or college. Students under 18 add a parent.'],
              ['Practise daily', 'A new AI question every day and a free practice test. Build your 7-day streak.'],
              ['Take the test', 'Sunday 20 December, any time 11:00 am – 1:35 pm. 25 questions, 25 minutes.'],
            ].map(([t, d], i) => (
              <li key={t} className={`${aiqCard} p-6`}>
                <span className="font-display text-4xl font-extrabold text-[#F84109]">0{i + 1}</span>
                <h3 className="mt-3 font-display text-xl font-extrabold">{t}</h3>
                <p className="mt-2 text-[#C9CCD6]">{d}</p>
              </li>
            ))}
          </ol>
          <div className={`${aiqCard} mt-6 p-6`}>
            <h3 className="font-display text-xl font-extrabold">20 December, live all day</h3>
            <ul className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
              {DAY.map(([t, d]) => (
                <li key={t} className="flex gap-4 border-b border-white/10 py-2">
                  <span className="w-20 shrink-0 font-semibold tabular-nums text-[#F2C14E]">{t}</span>
                  <span className="text-[#E3E5EB]">{d}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Try one now */}
        <section id="try" className="mx-auto max-w-3xl scroll-mt-24 px-4 py-14 sm:px-6">
          <p className={aiqEyebrow}>Try one now</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold sm:text-4xl">Three sample questions. No sign-in.</h2>
          <p className="mt-2 text-[#C9CCD6]">One from each track, so you know what the real test feels like.</p>
          <div className="mt-6"><TryOneNow ctaHref={cta.href} ctaLabel={cta.label} /></div>
        </section>

        {/* AIQ Scale */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <p className={aiqEyebrow}>The AIQ Scale</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold sm:text-4xl">Your score gets a name</h2>
          <p className="mt-2 max-w-2xl text-[#C9CCD6]">Every student gets an AIQ out of 200 and one of five titles. Which one will you share?</p>
          <div className="mt-8"><AiqScale /></div>
        </section>

        {/* Tracks */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <p className={aiqEyebrow}>Three tracks</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold sm:text-4xl">One national leaderboard for each</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {TRACKS.map((t) => (
              <div key={t.id} className={`${aiqCard} p-6`}>
                <p className="text-sm font-semibold text-[#A3A8B8]">{t.who}</p>
                <h3 className="mt-1 font-display text-3xl font-extrabold">{t.name}</h3>
                <p className="mt-3 text-[#C9CCD6]">{t.line}</p>
              </div>
            ))}
          </div>
          <p className="mt-5 text-[#C9CCD6]">Questions cover AI basics, AI in daily life and in India, using and prompting AI tools, AI safety and ethics, and recent AI news.</p>
          <Link href="/aiq/syllabus" className={`${aiqBtnGhost} mt-6`}>See the syllabus and prepare</Link>
        </section>

        {/* India map */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <p className={aiqEyebrow}>India is taking AIQ</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold sm:text-4xl">Which state is most AI-ready?</h2>
          <div className="mt-8"><IndiaMap /></div>
        </section>

        {/* Prizes */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <p className={aiqEyebrow}>Prizes and opportunities</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold sm:text-4xl">₹1 Lakh+ in prizes, and a live stage</h2>
          <div className="mt-8 grid gap-3 md:grid-cols-2">
            {PRIZES.map(([who, what], i) => (
              <div key={who} className={`${aiqCard} flex gap-4 p-5`}>
                <span className={`mt-1 h-3 w-3 shrink-0 rounded-full ${i < 2 ? 'bg-[#F2C14E]' : 'bg-[#F84109]'}`} aria-hidden="true" />
                <div>
                  <h3 className="font-display text-lg font-extrabold">{who}</h3>
                  <p className="mt-1 text-[#C9CCD6]">{what}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap gap-2">
            {BADGES.map(([id, label]) => <BadgeChip key={id} id={id} label={label} />)}
          </div>
        </section>

        {/* Speakers */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <p className={aiqEyebrow}>Knowledge Partner · APD Academy</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold sm:text-4xl">International AI speakers, live on 20 December</h2>
          <p className="mt-2 text-[#C9CCD6]">One new speaker revealed every two days from 30 November.</p>
          <SpeakerSlots />
        </section>

        {/* Institutions */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <p className={aiqEyebrow}>AI-Ready Institutions</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold sm:text-4xl">Is yours India&apos;s most AI-ready campus?</h2>
          {board.length ? (
            <ol className={`${aiqCard} mt-8 divide-y divide-white/10`}>
              {board.slice(0, 10).map((b, i) => (
                <li key={`${b.name}-${i}`} className="flex items-center gap-4 px-5 py-3">
                  <span className={`w-8 font-display text-xl font-extrabold ${i < 3 ? 'text-[#F2C14E]' : 'text-[#A3A8B8]'}`}>{i + 1}</span>
                  <span className="flex-1"><b>{b.name}</b>{b.city ? <span className="text-[#A3A8B8]"> · {b.city}</span> : null}</span>
                  <span className="tabular-nums text-[#C9CCD6]">{b.registrations.toLocaleString('en-IN')} students</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-4 text-[#C9CCD6]">The board fills up as schools and colleges join.</p>
          )}
          <p className="mt-4 text-sm text-[#C9CCD6]">Teachers and TPOs: get your institution link, a QR poster and live counts in the <Link href="/aiq/partner" className="font-semibold text-[#FF6A3D] underline">partner kit</Link>. Not set up yet? <a href="mailto:contact@tieedu.in?subject=AIQ%20India%202026%20institution%20link" className="font-semibold text-[#FF6A3D] underline">Ask for your institution link</a>.</p>
          <Link href="/aiq/leaderboard" className={`${aiqBtnGhost} mt-6`}>Full leaderboard</Link>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
          <h2 className="font-display text-3xl font-extrabold">Questions</h2>
          <div className="mt-6 space-y-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className={`${aiqCard} group p-5`}>
                <summary className="cursor-pointer list-none font-semibold marker:hidden">
                  <span className="flex items-center justify-between gap-4">{q}<span aria-hidden="true" className="text-[#F84109] transition group-open:rotate-45">+</span></span>
                </summary>
                <p className="mt-3 text-[#C9CCD6]">{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section ref={endCtaRef} className="mx-auto max-w-6xl px-4 pb-20 pt-6 text-center sm:px-6">
          <h2 className="font-display text-4xl font-extrabold sm:text-5xl">What&apos;s <span className="text-[#F84109]">your</span> AIQ?</h2>
          <p className="mt-3 text-[#C9CCD6]">Sunday 20 December 2026 · Free · 25 minutes</p>
          <Link href={cta.href} className={`${aiqBtn} mt-6`}>{cta.label}</Link>
        </section>
      </AiqShell>
      {!registered && <StickyCta href={cta.href} label={cta.label} heroRef={heroCtaRef} endRef={endCtaRef} />}
      <Footer />
    </>
  );
}

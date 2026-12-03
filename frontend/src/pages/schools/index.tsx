import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { ArrowRight, BadgeCheck, Check, Clock, Download, GraduationCap, Laptop, Lock, MessageCircle, Minus, Phone, School, ShieldCheck, Sparkles, Users, X } from 'lucide-react';
import { HeroDemo } from '@/components/playground/HeroDemo';
import { Tiko } from '@/components/playground/Tiko';
import { SchoolLeadForm } from '@/components/schools/SchoolLeadForm';
import { SchoolSitePreview } from '@/components/schools/SchoolSitePreview';
import { serif } from '@/lib/agentlab/fonts';
import { ADMISSION_FLOW, COMPARE, EVERYTHING, FAQ, LADDER, PERIOD, SAFETY, SCHOOLS_CONTACT, SCHOOL_STATS, STEPS, type Status } from '@/lib/schools/content';
import { cn } from '@/lib/cn';

/**
 * /schools — TiEEdu for Schools (SCHOOLS_LANDING_PAGE_PLAN.md §3).
 * For the principal who decides: what is in it for the school (admissions,
 * pride, a ready programme), proof it is real (a live demo), safety, and one
 * clear action — book a free demo. Light only; emerald, gold and ivory.
 */

const SITE = 'https://tieedu.in';
const TITLE = 'AI Lab for Schools, Class 3–12 | Grow admissions with TiEEdu';
const DESC = 'India’s agent-building AI Lab for schools: children from Class 3 to 12 design, test and launch real AI helpers, safely. Lesson plans, teacher tools, parent updates and signed certificates. Book a free demo.';

const NAV = [
  { href: '#admissions', label: 'Admissions' },
  { href: '#programme', label: 'Programme' },
  { href: '#teachers', label: 'Teachers' },
  { href: '#safety', label: 'Safety' },
  { href: '#faq', label: 'FAQ' },
];

const eyebrow = 'text-[12px] font-semibold uppercase tracking-[2.4px]';
const h2 = 'al-serif text-[40px] leading-[1.02] tracking-[-0.5px] text-[#16201B] sm:text-[56px]';
const wrap = 'mx-auto w-full max-w-[1240px] px-5 sm:px-8';

function Pill({ status }: { status: Status }) {
  return status === 'live' ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#E3EFE8] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0E4D3C]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#0E4D3C]" aria-hidden /> Live
    </span>
  ) : (
    <span className="inline-flex items-center rounded-full bg-[#F6ECD6] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#7A5A12]">Coming this term</span>
  );
}

function Mark({ v }: { v: boolean | 'some' }) {
  if (v === true) return <Check className="mx-auto h-5 w-5 text-[#0E4D3C]" aria-label="Yes" />;
  if (v === 'some') return <Minus className="mx-auto h-5 w-5 text-[#9A8A64]" aria-label="Sometimes" />;
  return <X className="mx-auto h-5 w-5 text-[#B9AFA0]" aria-label="No" />;
}

export default function SchoolsPage() {
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };

  return (
    <div className={cn(serif.variable, 'min-h-[100dvh] bg-[#FAF6EE] text-[#16201B]')}>
      <Head>
        <title>{TITLE}</title>
        <meta name="description" content={DESC} />
        <link rel="canonical" href={`${SITE}/schools`} />
        <meta property="og:title" content="Make your school the AI school of your city — TiEEdu for Schools" />
        <meta property="og:description" content={DESC} />
        <meta property="og:url" content={`${SITE}/schools`} />
        <meta property="og:type" content="website" />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      </Head>

      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-[#FFFFFF] focus:px-3 focus:py-2">
        Skip to content
      </a>

      {/* top bar */}
      <header className="sticky top-0 z-40 border-b border-[#E7DDCB] bg-[#FAF6EE]/90 backdrop-blur" style={{ paddingTop: 'var(--safe-top)' }}>
        <div className={cn(wrap, 'flex items-center gap-4 py-3')}>
          <Link href="/" className="flex shrink-0 items-baseline gap-2" aria-label="TiEEdu home">
            <span className="text-[22px] font-extrabold tracking-tight text-[#F84109]">TiEEdu</span>
            <span className="al-serif hidden text-[22px] leading-none text-[#16201B] min-[420px]:inline">for Schools</span>
          </Link>
          <nav aria-label="On this page" className="ml-6 hidden gap-6 lg:flex">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="border-b border-transparent py-1 text-[15px] text-[#4F5A54] hover:border-[#16201B] hover:text-[#16201B]">
                {n.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <a href={SCHOOLS_CONTACT.tel} className="hidden min-h-[44px] items-center gap-2 rounded-full px-3 text-[15px] font-semibold text-[#16201B] hover:bg-[#EFE7D8] md:inline-flex">
              <Phone className="h-4 w-4" aria-hidden /> {SCHOOLS_CONTACT.phone}
            </a>
            <a href="#demo" className="inline-flex min-h-[44px] items-center rounded-full bg-[#0E4D3C] px-5 text-[15px] font-semibold text-[#FAF6EE] hover:bg-[#0A3A2D]" data-testid="schools-top-cta">
              Book a free demo
            </a>
          </div>
        </div>
      </header>

      <main id="main">
        {/* S1 hero */}
        <section className="relative overflow-hidden border-b border-[#E7DDCB]">
          <div className={cn(wrap, 'grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-[1.05fr_1fr]')}>
            <div className="flex flex-col gap-7">
              <span className={cn(eyebrow, 'text-[#0E4D3C]')}>TiEEdu for Schools · Class 3–12</span>
              <h1 className="al-serif text-[52px] leading-[0.98] tracking-[-1px] sm:text-[76px] lg:text-[84px]">
                Your school, the <i className="text-[#0E4D3C]">AI school</i> of your city.
              </h1>
              <p className="max-w-[560px] text-[18px] leading-relaxed text-[#4F5A54] sm:text-[20px]">
                More admissions, prouder parents, future-ready students. Your children design, test and launch real AI helpers — safely, in one 40-minute period a week.
              </p>
              <div className="flex flex-wrap gap-3">
                <a href="#demo" className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-[#0E4D3C] px-7 text-[16px] font-semibold text-[#FAF6EE] hover:bg-[#0A3A2D]">
                  Book a free demo <ArrowRight className="h-4 w-4" aria-hidden />
                </a>
                <a href="/books/agent-lab-for-schools.pdf" download className="inline-flex min-h-[52px] items-center gap-2 rounded-full border border-[#16201B] px-6 text-[16px] font-semibold hover:bg-[#16201B] hover:text-[#FAF6EE]">
                  <Download className="h-4 w-4" aria-hidden /> School book (PDF)
                </a>
              </div>
              <dl className="grid max-w-[560px] grid-cols-2 gap-x-6 gap-y-4 border-t border-[#E7DDCB] pt-6 sm:grid-cols-4" data-testid="school-stats">
                {SCHOOL_STATS.map((s) => (
                  <div key={s.label} className="flex flex-col">
                    <dt className="order-2 text-[13px] text-[#4F5A54]">{s.label}</dt>
                    <dd className="al-serif order-1 text-[40px] leading-none text-[#16201B]">{s.n}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="relative flex flex-col gap-3">
              <div className="absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full bg-[#E9DDC2] opacity-60 blur-3xl" aria-hidden />
              <div className="relative flex items-center justify-between gap-3">
                <span className={cn(eyebrow, 'text-[#7A5A12]')}>Try it yourself · 10 seconds</span>
                <span className="-mb-6 -mr-2 hidden sm:block">
                  <Tiko mood="win" size={92} tool="none" title="Tiko, the Agent Lab mascot" />
                </span>
              </div>
              <div className="relative">
                <HeroDemo lang="en" />
              </div>
              <p className="relative text-[14px] text-[#4F5A54]">
                This is a real Class 3 mission. Press a button and watch the agent decide.{' '}
                <Link href="/playground/start" className="font-semibold text-[#0E4D3C] underline underline-offset-4">
                  Play the full first mission
                </Link>
              </p>
            </div>
          </div>
        </section>

        {/* S2b admissions */}
        <section id="admissions" className="scroll-mt-20 bg-[#0E4D3C] text-[#FAF6EE]">
          <div className={cn(wrap, 'flex flex-col gap-12 py-20 sm:py-24')}>
            <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-end">
              <div className="flex flex-col gap-5">
                <span className={cn(eyebrow, 'text-[#E2BF6E]')}>What is in it for your school</span>
                <h2 className="al-serif text-[42px] leading-[1.02] tracking-[-0.5px] sm:text-[60px]">How TiEEdu helps you grow admissions.</h2>
              </div>
              <p className="text-[18px] leading-relaxed text-[#D6E4DC]">Parents choose schools that are clearly ready for the future. We help you show it — and bring those parents to your campus.</p>
            </div>
            <ol className="grid gap-4 md:grid-cols-5">
              {ADMISSION_FLOW.map((s, i) => (
                <li key={s.n} className="relative flex flex-col gap-3 rounded-[22px] border border-[#2C6B57] bg-[#125A46] p-5">
                  <span className="al-serif text-[38px] leading-none text-[#E2BF6E]">{s.n}</span>
                  <span className="text-[17px] font-semibold">{s.title}</span>
                  <span className="text-[14px] leading-relaxed text-[#CFE0D7]">{s.text}</span>
                  {i < ADMISSION_FLOW.length - 1 && <ArrowRight className="absolute -right-3.5 top-1/2 hidden h-6 w-6 -translate-y-1/2 rounded-full bg-[#0E4D3C] p-1 text-[#E2BF6E] md:block" aria-hidden />}
                </li>
              ))}
            </ol>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { icon: Users, title: 'We bring parents to you', text: 'Free AI workshops on your campus for children of your area.' },
                { icon: Sparkles, title: 'Your school on social media', text: 'Ready weekly posts from real student work, with your logo.' },
                { icon: Laptop, title: 'Wow on admission day', text: 'A live AI Lab screen at reception and an Open House kit.' },
                { icon: BadgeCheck, title: 'AI-Ready School badge', text: 'A verifiable badge for your gate, brochure and website.' },
              ].map((c) => (
                <div key={c.title} className="flex flex-col gap-3 rounded-[22px] bg-[#FAF6EE] p-6 text-[#16201B]">
                  <c.icon className="h-8 w-8 text-[#0E4D3C]" strokeWidth={1.5} aria-hidden />
                  <span className="text-[18px] font-semibold">{c.title}</span>
                  <span className="text-[15px] leading-relaxed text-[#4F5A54]">{c.text}</span>
                </div>
              ))}
            </div>
            <p className="text-[14px] text-[#BFD5C9]">The admission tools are rolling out to partner schools this term. We will never promise you a number we cannot show.</p>
          </div>
        </section>

        {/* S2c school website */}
        <section className="border-b border-[#E7DDCB]">
          <div className={cn(wrap, 'grid gap-12 py-20 sm:py-24 lg:grid-cols-[0.8fr_1.2fr] lg:items-center')}>
            <div className="flex flex-col gap-5">
              <span className={cn(eyebrow, 'text-[#0E4D3C]')}>
                Your own website <span className="ml-2 align-middle">{<Pill status="coming" />}</span>
              </span>
              <h2 className={h2}>A premium website for your school, made by us.</h2>
              <p className="text-[18px] leading-relaxed text-[#4F5A54]">Admissions form that sends every enquiry to your phone. A live AI Lab wall that updates by itself. Gallery, events, notices, map and WhatsApp — fast on every phone.</p>
              <ul className="grid gap-2.5 text-[16px]">
                {['Your name, logo and colours — your own web address', 'Admission enquiries straight to your leads list', 'Edit text, photos and notices yourself, no coding', 'Made to show up when parents search for schools near them'].map((t) => (
                  <li key={t} className="flex gap-3">
                    <Check className="mt-0.5 h-5 w-5 shrink-0 text-[#0E4D3C]" aria-hidden /> {t}
                  </li>
                ))}
              </ul>
            </div>
            <SchoolSitePreview />
          </div>
        </section>

        {/* S5 ladder */}
        <section id="programme" className="scroll-mt-20 border-b border-[#E7DDCB]">
          <div className={cn(wrap, 'flex flex-col gap-12 py-20 sm:py-24')}>
            <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
              <div className="flex flex-col gap-5">
                <span className={cn(eyebrow, 'text-[#0E4D3C]')}>The programme</span>
                <h2 className={h2}>One ladder, Class 3 to 12.</h2>
              </div>
              <p className="text-[18px] leading-relaxed text-[#4F5A54]">Every child starts at the right level after a short placement check and climbs one step at a time — from drag-and-drop blocks to flow diagrams to real code.</p>
            </div>
            <ol className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {LADDER.map((b, i) => (
                <li
                  key={b.id}
                  className={cn('flex flex-col gap-3 rounded-[24px] border p-6', b.id === 'pro' ? 'border-[#0E4D3C] bg-[#0E4D3C] text-[#FAF6EE]' : 'border-[#E7DDCB] bg-[#FFFDF8]')}
                  style={{ minHeight: 220 + i * 34 }}
                >
                  <span className={cn('text-[12px] font-bold uppercase tracking-wider', b.id === 'pro' ? 'text-[#E2BF6E]' : 'text-[#7A5A12]')}>{b.who}</span>
                  <span className="al-serif text-[34px] leading-none">{b.label}</span>
                  <span className={cn('text-[15px] leading-relaxed', b.id === 'pro' ? 'text-[#D6E4DC]' : 'text-[#4F5A54]')}>{b.builds}</span>
                  <span className={cn('mt-auto border-t pt-3 text-[13px] font-semibold', b.id === 'pro' ? 'border-[#2C6B57] text-[#E2BF6E]' : 'border-[#EFE7D8] text-[#0E4D3C]')}>{b.skills}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* S6 period + S7 child outcomes */}
        <section className="border-b border-[#E7DDCB] bg-[#F3ECDF]">
          <div className={cn(wrap, 'grid gap-12 py-20 sm:py-24 lg:grid-cols-2')}>
            <div className="flex flex-col gap-6">
              <span className={cn(eyebrow, 'text-[#0E4D3C]')}>
                <Clock className="mr-2 inline h-4 w-4 align-[-2px]" aria-hidden />
                Fits your timetable
              </span>
              <h2 className={h2}>A 40-minute period, minute by minute.</h2>
              <ol className="flex flex-col">
                {PERIOD.map((p) => (
                  <li key={p.title} className="grid grid-cols-[84px_1fr] gap-4 border-t border-[#DDD1BC] py-4">
                    <span className="al-serif text-[34px] leading-none text-[#0E4D3C]">
                      {p.min}
                      <span className="ml-1 font-sans text-[13px] text-[#4F5A54]">min</span>
                    </span>
                    <span className="flex flex-col gap-1">
                      <span className="text-[17px] font-semibold">{p.title}</span>
                      <span className="text-[15px] text-[#4F5A54]">{p.text}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="flex flex-col gap-6">
              <span className={cn(eyebrow, 'text-[#0E4D3C]')}>
                <GraduationCap className="mr-2 inline h-4 w-4 align-[-2px]" aria-hidden />
                What every child walks away with
              </span>
              <h2 className={h2}>Confidence to build, and to question, AI.</h2>
              <ul className="grid gap-3">
                {[
                  '“I can make an agent that asks a grown-up before spending money.”',
                  '“I can spot when an AI is being tricked — and fix it.”',
                  '“I can test my own work before I call it done.”',
                  '“I can explain how my agent decides, step by step.”',
                ].map((t) => (
                  <li key={t} className="al-serif rounded-[18px] bg-[#FFFDF8] px-5 py-4 text-[22px] leading-snug">
                    {t}
                  </li>
                ))}
              </ul>
              <p className="text-[15px] leading-relaxed text-[#4F5A54]">Plus an Agent Passport of badges, a portfolio of agents in the Gallery, and signed certificates with a QR code anyone can verify.</p>
            </div>
          </div>
        </section>

        {/* S9 teachers */}
        <section id="teachers" className="scroll-mt-20 border-b border-[#E7DDCB]">
          <div className={cn(wrap, 'grid gap-12 py-20 sm:py-24 lg:grid-cols-2 lg:items-center')}>
            <div className="order-2 flex flex-col gap-4 rounded-[28px] border border-[#E7DDCB] bg-[#FFFDF8] p-6 shadow-[0_30px_60px_-40px_rgba(22,32,27,.45)] lg:order-1" aria-label="Example of the teacher’s live class view (sample names)">
              <div className="flex items-center justify-between">
                <span className="text-[16px] font-semibold">Class 6B · live</span>
                <span className="rounded-full bg-[#E3EFE8] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0E4D3C]">Sample</span>
              </div>
              {[
                { n: 'Aarav S.', s: 3, w: 'Canteen helper' },
                { n: 'Diya K.', s: 3, w: 'Canteen helper' },
                { n: 'Kabir M.', s: 2, w: 'Canteen helper' },
                { n: 'Meera J.', s: 1, w: 'Stuck on “ask first”', stuck: true },
                { n: 'Zoya R.', s: 2, w: 'Canteen helper' },
              ].map((r) => (
                <div key={r.n} className={cn('flex items-center gap-3 rounded-xl px-3 py-2.5', r.stuck ? 'bg-[#FBEFD9]' : 'bg-[#F6F1E7]')}>
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-[#0E4D3C] text-[13px] font-bold text-[#FAF6EE]">{r.n[0]}</span>
                  <span className="flex flex-1 flex-col">
                    <span className="text-[15px] font-semibold">{r.n}</span>
                    <span className={cn('text-[13px]', r.stuck ? 'font-semibold text-[#7A5A12]' : 'text-[#4F5A54]')}>{r.w}</span>
                  </span>
                  <span className="text-[15px] tracking-widest text-[#B98A2E]" aria-label={`${r.s} of 3 stars`}>
                    {'★'.repeat(r.s)}
                    <span className="text-[#D8CDB8]">{'★'.repeat(3 - r.s)}</span>
                  </span>
                </div>
              ))}
            </div>
            <div className="order-1 flex flex-col gap-5 lg:order-2">
              <span className={cn(eyebrow, 'text-[#0E4D3C]')}>For teachers</span>
              <h2 className={h2}>No AI expert needed.</h2>
              <p className="text-[18px] leading-relaxed text-[#4F5A54]">Your computer teacher runs it from day one. We onboard them, and every mission comes ready to teach.</p>
              <ul className="grid gap-3 text-[16px]">
                {[
                  'Make a class in two minutes and print picture login cards',
                  'Children join with a class code and three pictures — no email, no phone',
                  'See every child’s stars live, and who is stuck',
                  'A lesson plan, slides and printables for every mission',
                ].map((t) => (
                  <li key={t} className="flex gap-3">
                    <Check className="mt-0.5 h-5 w-5 shrink-0 text-[#0E4D3C]" aria-hidden /> {t}
                  </li>
                ))}
              </ul>
              <Link href="/teach/lessons" className="self-start text-[15px] font-semibold text-[#0E4D3C] underline underline-offset-4">
                See the lesson plans
              </Link>
            </div>
          </div>
        </section>

        {/* S10 safety + S11 parents */}
        <section id="safety" className="scroll-mt-20 border-b border-[#E7DDCB] bg-[#16201B] text-[#FAF6EE]">
          <div className={cn(wrap, 'flex flex-col gap-12 py-20 sm:py-24')}>
            <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
              <div className="flex flex-col gap-5">
                <span className={cn(eyebrow, 'text-[#E2BF6E]')}>
                  <ShieldCheck className="mr-2 inline h-4 w-4 align-[-2px]" aria-hidden />
                  Safe for every child
                </span>
                <h2 className="al-serif text-[42px] leading-[1.02] tracking-[-0.5px] sm:text-[60px]">Built for children first.</h2>
              </div>
              <p className="text-[18px] leading-relaxed text-[#C9D2CC]">Parents trust you with their children. We built the Lab so you never have to worry about what happens inside it.</p>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {SAFETY.map((s) => (
                <li key={s.title} className="flex flex-col gap-2 rounded-[22px] border border-[#2D3A33] bg-[#1D2A23] p-6">
                  <Lock className="h-6 w-6 text-[#E2BF6E]" strokeWidth={1.6} aria-hidden />
                  <span className="text-[18px] font-semibold">{s.title}</span>
                  <span className="text-[15px] leading-relaxed text-[#C9D2CC]">{s.text}</span>
                </li>
              ))}
            </ul>
            <div className="grid gap-6 rounded-[28px] bg-[#FAF6EE] p-7 text-[#16201B] sm:p-10 lg:grid-cols-[1fr_1.1fr] lg:items-center">
              <div className="flex flex-col gap-4">
                <span className={cn(eyebrow, 'text-[#0E4D3C]')}>For parents</span>
                <h3 className="al-serif text-[36px] leading-[1.05] sm:text-[44px]">Parents see the progress every Sunday.</h3>
                <p className="text-[16px] leading-relaxed text-[#4F5A54]">A short weekly email (parents choose to get it), 10-second replay videos of their child’s agent, and certificates they can share — so parents see the value every week.</p>
              </div>
              <div className="rounded-[20px] border border-[#E7DDCB] bg-[#FFFDF8] p-5 shadow-sm" aria-label="Example of the weekly parent email (sample)">
                <p className="text-[12px] font-bold uppercase tracking-wider text-[#7A5A12]">Sample · Sunday email</p>
                <p className="al-serif mt-2 text-[26px] leading-tight">Aarav’s week in the Agent Lab</p>
                <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                  {[
                    ['4', 'days played'],
                    ['9', 'stars'],
                    ['2', 'new badges'],
                  ].map(([n, l]) => (
                    <span key={l} className="rounded-xl bg-[#F3ECDF] py-3">
                      <span className="al-serif block text-[30px] leading-none">{n}</span>
                      <span className="text-[12px] text-[#4F5A54]">{l}</span>
                    </span>
                  ))}
                </div>
                <p className="mt-4 text-[14px] text-[#4F5A54]">Best moment: the canteen helper asked a grown-up before a ₹150 order.</p>
              </div>
            </div>
          </div>
        </section>

        {/* S4c everything */}
        <section className="border-b border-[#E7DDCB]">
          <div className={cn(wrap, 'flex flex-col gap-12 py-20 sm:py-24')}>
            <div className="flex flex-col gap-5">
              <span className={cn(eyebrow, 'text-[#0E4D3C]')}>Everything your school gets</span>
              <h2 className={h2}>One partner for students, teachers, parents and the school.</h2>
            </div>
            <div className="grid gap-8 lg:grid-cols-2">
              {EVERYTHING.map((g) => (
                <div key={g.group} className="flex flex-col gap-3">
                  <h3 className="al-serif text-[30px] leading-none">{g.group}</h3>
                  <ul className="flex flex-col">
                    {g.items.map((it) => (
                      <li key={it.title} className="flex items-start justify-between gap-4 border-t border-[#E7DDCB] py-3.5">
                        <span className="flex flex-col gap-0.5">
                          <span className="text-[16px] font-semibold">{it.title}</span>
                          <span className="text-[14px] text-[#4F5A54]">{it.text}</span>
                        </span>
                        <span className="shrink-0 pt-0.5">
                          <Pill status={it.status} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="text-[15px] text-[#4F5A54]">
              And your students never outgrow us: after school, TiEEdu prepares them for college placements — <b className="text-[#16201B]">one platform from Class 3 to their first job.</b>
            </p>
          </div>
        </section>

        {/* S14 compare */}
        <section className="border-b border-[#E7DDCB] bg-[#F3ECDF]">
          <div className={cn(wrap, 'flex flex-col gap-10 py-20 sm:py-24')}>
            <h2 className={h2}>Why not just a coding class?</h2>
            <div className="overflow-x-auto rounded-[24px] border border-[#E7DDCB] bg-[#FFFDF8]">
              <table className="w-full min-w-[640px] border-collapse text-left text-[15px]">
                <thead>
                  <tr className="border-b border-[#E7DDCB]">
                    <th scope="col" className="p-4 font-semibold text-[#4F5A54]">
                      <span className="sr-only">Feature</span>
                    </th>
                    <th scope="col" className="w-[150px] bg-[#0E4D3C] p-4 text-center font-semibold text-[#FAF6EE]">
                      TiEEdu AI Lab
                    </th>
                    <th scope="col" className="w-[150px] p-4 text-center font-semibold">
                      A typical coding class
                    </th>
                    <th scope="col" className="w-[150px] p-4 text-center font-semibold">
                      Doing nothing
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARE.map((r) => (
                    <tr key={r.row} className="border-b border-[#EFE7D8] last:border-0">
                      <th scope="row" className="p-4 font-normal">
                        {r.row}
                      </th>
                      <td className="bg-[#EEF5F1] p-4">
                        <Mark v={r.us} />
                      </td>
                      <td className="p-4">
                        <Mark v={r.coding} />
                      </td>
                      <td className="p-4">
                        <Mark v={r.none} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* S13 steps */}
        <section className="border-b border-[#E7DDCB]">
          <div className={cn(wrap, 'flex flex-col gap-12 py-20 sm:py-24')}>
            <div className="flex flex-col gap-5">
              <span className={cn(eyebrow, 'text-[#0E4D3C]')}>How we start</span>
              <h2 className={h2}>Four simple steps.</h2>
            </div>
            <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s) => (
                <li key={s.n} className="flex flex-col gap-3">
                  <span className="al-serif grid h-16 w-16 place-items-center rounded-full border-2 border-[#B98A2E] text-[30px] text-[#7A5A12]">{s.n}</span>
                  <span className="text-[19px] font-semibold">{s.title}</span>
                  <span className="text-[15px] leading-relaxed text-[#4F5A54]">{s.text}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* demo form */}
        <section id="demo" className="scroll-mt-20 border-b border-[#E7DDCB] bg-[#0E4D3C]">
          <div className={cn(wrap, 'grid gap-12 py-20 sm:py-24 lg:grid-cols-[0.9fr_1.1fr] lg:items-start')}>
            <div className="flex flex-col gap-6 text-[#FAF6EE] lg:sticky lg:top-28">
              <span className={cn(eyebrow, 'text-[#E2BF6E]')}>Free demo · no obligation</span>
              <h2 className="al-serif text-[44px] leading-[1.02] tracking-[-0.5px] sm:text-[60px]">See it running in your school.</h2>
              <p className="text-[18px] leading-relaxed text-[#D6E4DC]">Tell us a little about your school. We call within one working day and fix a 30-minute demo for you and your computer teacher.</p>
              <ul className="grid gap-3 text-[16px] text-[#E8F0EB]">
                {['A live demo of the Lab, teacher tools and parent updates', 'A plan for your classes and timetable', 'A proposal made for your school'].map((t) => (
                  <li key={t} className="flex gap-3">
                    <Check className="mt-0.5 h-5 w-5 shrink-0 text-[#E2BF6E]" aria-hidden /> {t}
                  </li>
                ))}
              </ul>
              <div className="flex flex-col gap-2 border-t border-[#2C6B57] pt-6 text-[15px]">
                <a href={SCHOOLS_CONTACT.tel} className="inline-flex items-center gap-2 hover:underline">
                  <Phone className="h-4 w-4 text-[#E2BF6E]" aria-hidden /> {SCHOOLS_CONTACT.phone}
                </a>
                <a href={`mailto:${SCHOOLS_CONTACT.email}`} className="inline-flex items-center gap-2 hover:underline">
                  <School className="h-4 w-4 text-[#E2BF6E]" aria-hidden /> {SCHOOLS_CONTACT.email}
                </a>
              </div>
            </div>
            <SchoolLeadForm source="page" />
          </div>
        </section>

        {/* S16 FAQ */}
        <section id="faq" className="scroll-mt-20 border-b border-[#E7DDCB]">
          <div className={cn(wrap, 'grid gap-10 py-20 sm:py-24 lg:grid-cols-[0.8fr_1.2fr]')}>
            <div className="flex flex-col gap-5">
              <span className={cn(eyebrow, 'text-[#0E4D3C]')}>Questions</span>
              <h2 className={h2}>What principals ask us.</h2>
            </div>
            <div className="flex flex-col">
              {FAQ.map((f) => (
                <details key={f.q} className="group border-t border-[#E7DDCB] py-5 last:border-b">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[18px] font-semibold [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#D8CDB8] text-[20px] leading-none transition group-open:rotate-45" aria-hidden>
                      +
                    </span>
                  </summary>
                  <p className="mt-3 max-w-[680px] text-[16px] leading-relaxed text-[#4F5A54]">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* S17 final CTA */}
        <section>
          <div className={cn(wrap, 'py-20 sm:py-24')}>
            <div className="flex flex-col items-start gap-6 rounded-[32px] bg-[#16201B] p-8 text-[#FAF6EE] sm:p-14">
              <h2 className="al-serif max-w-[820px] text-[42px] leading-[1.02] sm:text-[64px]">Give your students the skill of the decade.</h2>
              <p className="max-w-[620px] text-[18px] text-[#C9D2CC]">Start with a free demo — and watch your own students build their first agent.</p>
              <div className="flex flex-wrap gap-3">
                <a href="#demo" className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-[#E2BF6E] px-7 text-[16px] font-semibold text-[#16201B] hover:bg-[#EBCB80]">
                  Book a free demo <ArrowRight className="h-4 w-4" aria-hidden />
                </a>
                <a href={SCHOOLS_CONTACT.whatsapp} target="_blank" rel="noreferrer" className="inline-flex min-h-[52px] items-center gap-2 rounded-full border border-[#FAF6EE] px-6 text-[16px] font-semibold hover:bg-[#FAF6EE] hover:text-[#16201B]">
                  <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp us
                </a>
                <a href="/books/agent-lab-for-schools.pdf" download className="inline-flex min-h-[52px] items-center gap-2 rounded-full px-4 text-[16px] font-semibold text-[#E2BF6E] underline underline-offset-4">
                  <Download className="h-4 w-4" aria-hidden /> School book (PDF)
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E7DDCB]">
        <div className={cn(wrap, 'flex flex-wrap items-center justify-between gap-4 py-8 text-[14px] text-[#4F5A54]')}>
          <span>
            <span className="font-extrabold text-[#F84109]">TiEEdu</span> for Schools · {SCHOOLS_CONTACT.email} · {SCHOOLS_CONTACT.phone}
          </span>
          <span className="flex flex-wrap gap-5">
            <Link href="/playground" className="hover:text-[#16201B]">
              Agent Lab
            </Link>
            <Link href="/books" className="hover:text-[#16201B]">
              Books
            </Link>
            <Link href="/privacy" className="hover:text-[#16201B]">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-[#16201B]">
              Terms
            </Link>
          </span>
        </div>
      </footer>

      {/* WhatsApp on phones */}
      <a
        href={SCHOOLS_CONTACT.whatsapp}
        target="_blank"
        rel="noreferrer"
        aria-label="WhatsApp the TiEEdu schools team"
        className="fixed bottom-5 right-5 z-40 grid h-14 w-14 place-items-center rounded-full bg-[#1F8F4E] text-white shadow-[0_12px_30px_rgba(0,0,0,.25)] md:hidden"
        style={{ marginBottom: 'var(--safe-bottom, 0px)' }}
      >
        <MessageCircle className="h-7 w-7" aria-hidden />
      </a>
    </div>
  );
}

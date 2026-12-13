import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowRight, Check, Download, MessageCircle, Phone } from 'lucide-react';
import { serif } from '@/lib/agentlab/fonts';
import { SCHOOLS_CONTACT, type Status } from '@/lib/schools/content';
import { cn } from '@/lib/cn';

/**
 * The frame every /schools page shares (SCHOOLS_LANDING_PAGE_PLAN.md §4–5):
 * its own top bar with the pages, a scrolling page strip on phones, the
 * footer and the WhatsApp button. Light only; emerald, gold and ivory.
 */

const SITE = 'https://tieedu.in';

export const SCHOOL_PAGES = [
  { href: '/schools/agent-lab', label: 'Agent Lab' },
  { href: '/schools/admissions', label: 'Admissions' },
  { href: '/schools/website', label: 'School website' },
  { href: '/schools/teachers', label: 'Teachers' },
  { href: '/schools/parents', label: 'Parents' },
  { href: '/schools/safety', label: 'Safety' },
  { href: '/schools/pilot', label: 'Pilot' },
];

export const eyebrow = 'text-[12px] font-semibold uppercase tracking-[2.4px]';
export const h2 = 'al-serif text-[40px] leading-[1.02] tracking-[-0.5px] text-[#16201B] sm:text-[56px]';
export const wrap = 'mx-auto w-full max-w-[1240px] px-5 sm:px-8';
export const lead = 'text-[18px] leading-relaxed text-[#4F5A54]';

/** Where the "Book a free demo" buttons on a page go; the page name rides along as the lead's source. */
export const demoHref = (src: string) => `/schools/demo?src=${encodeURIComponent(src)}`;

export function Pill({ status }: { status: Status }) {
  return status === 'live' ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#E3EFE8] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0E4D3C]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#0E4D3C]" aria-hidden /> Live
    </span>
  ) : (
    <span className="inline-flex items-center rounded-full bg-[#F6ECD6] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#7A5A12]">Coming this term</span>
  );
}

export function Ticks({ items, tone = 'light' }: { items: string[]; tone?: 'light' | 'dark' }) {
  return (
    <ul className="grid gap-3 text-[16px]">
      {items.map((t) => (
        <li key={t} className="flex gap-3">
          <Check className={cn('mt-0.5 h-5 w-5 shrink-0', tone === 'dark' ? 'text-[#E2BF6E]' : 'text-[#0E4D3C]')} aria-hidden /> <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

/** The opening of a detail page: eyebrow, serif headline, one paragraph, two actions, and an optional picture. */
export function PageHero({ kicker, title, text, src, status, aside }: { kicker: string; title: React.ReactNode; text: string; src: string; status?: Status; aside?: React.ReactNode }) {
  return (
    <section className="border-b border-[#E7DDCB]">
      <div className={cn(wrap, 'grid items-center gap-12 py-14 sm:py-20', aside && 'lg:grid-cols-[1.05fr_1fr]')}>
        <div className="flex flex-col gap-6">
          <nav aria-label="Breadcrumb" className="text-[14px] text-[#4F5A54]">
            <Link href="/schools" className="underline-offset-4 hover:underline">
              TiEEdu for Schools
            </Link>{' '}
            / <span className="text-[#16201B]">{kicker}</span>
          </nav>
          <span className="flex flex-wrap items-center gap-3">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>{kicker}</span>
            {status && <Pill status={status} />}
          </span>
          <h1 className="al-serif max-w-[860px] text-[48px] leading-[0.98] tracking-[-1px] sm:text-[68px] lg:text-[76px]">{title}</h1>
          <p className="max-w-[600px] text-[18px] leading-relaxed text-[#4F5A54] sm:text-[20px]">{text}</p>
          <div className="flex flex-wrap gap-3">
            <Link href={demoHref(src)} className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-[#0E4D3C] px-7 text-[16px] font-semibold text-[#FAF6EE] hover:bg-[#0A3A2D]">
              Book a free demo <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <a href="/books/agent-lab-for-schools.pdf" download className="inline-flex min-h-[52px] items-center gap-2 rounded-full border border-[#16201B] px-6 text-[16px] font-semibold hover:bg-[#16201B] hover:text-[#FAF6EE]">
              <Download className="h-4 w-4" aria-hidden /> School book (PDF)
            </a>
          </div>
        </div>
        {aside && <div className="min-w-0">{aside}</div>}
      </div>
    </section>
  );
}

/** The dark closing band with the main action. */
export function CtaBand({ title, text, src }: { title: string; text: string; src: string }) {
  return (
    <section>
      <div className={cn(wrap, 'py-20 sm:py-24')}>
        <div className="flex flex-col items-start gap-6 rounded-[32px] bg-[#16201B] p-8 text-[#FAF6EE] sm:p-14">
          <h2 className="al-serif max-w-[820px] text-[40px] leading-[1.02] sm:text-[60px]">{title}</h2>
          <p className="max-w-[620px] text-[18px] text-[#C9D2CC]">{text}</p>
          <div className="flex flex-wrap gap-3">
            <Link href={demoHref(src)} className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-[#E2BF6E] px-7 text-[16px] font-semibold text-[#16201B] hover:bg-[#EBCB80]">
              Book a free demo <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <a href={SCHOOLS_CONTACT.whatsapp} target="_blank" rel="noreferrer" className="inline-flex min-h-[52px] items-center gap-2 rounded-full border border-[#FAF6EE] px-6 text-[16px] font-semibold hover:bg-[#FAF6EE] hover:text-[#16201B]">
              <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp us
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/** "More for your school" — links to the other detail pages. */
export function MorePages({ current }: { current: string }) {
  return (
    <section className="border-t border-[#E7DDCB]">
      <div className={cn(wrap, 'flex flex-col gap-6 py-14')}>
        <h2 className="al-serif text-[32px] leading-none sm:text-[40px]">More for your school</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SCHOOL_PAGES.filter((p) => p.href !== current).map((p) => (
            <li key={p.href}>
              <Link href={p.href} className="group flex items-center justify-between rounded-[18px] border border-[#E7DDCB] bg-[#FFFDF8] px-5 py-4 text-[17px] font-semibold hover:border-[#0E4D3C]">
                {p.label}
                <ArrowRight className="h-5 w-5 text-[#0E4D3C] transition group-hover:translate-x-1" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function SchoolsShell({ title, description, path, children, jsonLd }: { title: string; description: string; path: string; children: React.ReactNode; jsonLd?: object }) {
  const { pathname } = useRouter();
  return (
    <div className={cn(serif.variable, 'min-h-[100dvh] bg-[#FAF6EE] text-[#16201B]')}>
      <Head>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={`${SITE}${path}`} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={`${SITE}${path}`} />
        <meta property="og:type" content="website" />
        {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />}
      </Head>

      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-[#FFFFFF] focus:px-3 focus:py-2">
        Skip to content
      </a>

      <header className="sticky top-0 z-40 border-b border-[#E7DDCB] bg-[#FAF6EE]/90 backdrop-blur" style={{ paddingTop: 'var(--safe-top)' }}>
        <div className={cn(wrap, 'flex items-center gap-4 py-3')}>
          <Link href="/schools" className="flex shrink-0 items-baseline gap-2" aria-label="TiEEdu for Schools home">
            <span className="text-[22px] font-extrabold tracking-tight text-[#F84109]">TiEEdu</span>
            <span className="al-serif hidden text-[22px] leading-none text-[#16201B] min-[420px]:inline">for Schools</span>
          </Link>
          <nav aria-label="TiEEdu for Schools" className="ml-4 hidden gap-5 xl:flex">
            {SCHOOL_PAGES.map((n) => (
              <Link key={n.href} href={n.href} aria-current={pathname === n.href ? 'page' : undefined} className={cn('border-b py-1 text-[15px]', pathname === n.href ? 'border-[#16201B] font-semibold text-[#16201B]' : 'border-transparent text-[#4F5A54] hover:border-[#16201B] hover:text-[#16201B]')}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <a href={SCHOOLS_CONTACT.tel} className="hidden min-h-[44px] items-center gap-2 rounded-full px-3 text-[15px] font-semibold text-[#16201B] hover:bg-[#EFE7D8] md:inline-flex">
              <Phone className="h-4 w-4" aria-hidden /> {SCHOOLS_CONTACT.phone}
            </a>
            <Link href={pathname === '/schools' ? '#demo' : demoHref(pathname.replace('/schools/', '') || 'home')} className="inline-flex min-h-[44px] items-center rounded-full bg-[#0E4D3C] px-5 text-[15px] font-semibold text-[#FAF6EE] hover:bg-[#0A3A2D]" data-testid="schools-top-cta">
              Book a free demo
            </Link>
          </div>
        </div>
        {/* phones and tablets: the pages as a scrolling strip */}
        <nav aria-label="Pages" className="border-t border-[#EFE7D8] xl:hidden">
          <div className={cn(wrap, 'flex gap-2 overflow-x-auto py-2 [scrollbar-width:none]')}>
            {SCHOOL_PAGES.map((n) => (
              <Link key={n.href} href={n.href} aria-current={pathname === n.href ? 'page' : undefined} className={cn('shrink-0 rounded-full px-3.5 py-2 text-[14px] font-semibold', pathname === n.href ? 'bg-[#16201B] text-[#FAF6EE]' : 'bg-[#EFE7D8] text-[#16201B]')}>
                {n.label}
              </Link>
            ))}
          </div>
        </nav>
      </header>

      <main id="main">{children}</main>

      <footer className="border-t border-[#E7DDCB] bg-[#F3ECDF]">
        <div className={cn(wrap, 'grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-5')}>
          <div className="flex flex-col gap-3 lg:col-span-2">
            <Link href="/schools" className="flex items-baseline gap-2">
              <span className="text-[22px] font-extrabold tracking-tight text-[#F84109]">TiEEdu</span>
              <span className="al-serif text-[22px] leading-none">for Schools</span>
            </Link>
            <p className="max-w-[420px] text-[15px] text-[#4F5A54]">An AI Lab for Class 3–12, teacher tools, parent updates and the tools to grow your admissions.</p>
            <a href={`mailto:${SCHOOLS_CONTACT.email}`} className="text-[15px] font-semibold hover:underline">
              {SCHOOLS_CONTACT.email}
            </a>
            <a href={SCHOOLS_CONTACT.tel} className="text-[15px] font-semibold hover:underline">
              {SCHOOLS_CONTACT.phone}
            </a>
          </div>
          <div className="flex flex-col gap-2 text-[15px]">
            <span className="font-semibold">For schools</span>
            {SCHOOL_PAGES.map((p) => (
              <Link key={p.href} href={p.href} className="text-[#4F5A54] hover:text-[#16201B]">
                {p.label}
              </Link>
            ))}
          </div>
          <div className="flex flex-col gap-2 text-[15px]">
            <span className="font-semibold">Sign in</span>
            <Link href="/principal" className="text-[#4F5A54] hover:text-[#16201B]">
              Principal: your school
            </Link>
            <Link href="/teach" className="text-[#4F5A54] hover:text-[#16201B]">
              Teacher: your classes
            </Link>
            <Link href="/playground/parent" className="text-[#4F5A54] hover:text-[#16201B]">
              Parent: with a parent code
            </Link>
            <Link href="/playground/join" className="text-[#4F5A54] hover:text-[#16201B]">
              Student: join a class
            </Link>
          </div>
          <div className="flex flex-col gap-2 text-[15px]">
            <span className="font-semibold">TiEEdu</span>
            <a href="/agents" className="text-[#4F5A54] hover:text-[#16201B]">
              Agent Lab tour
            </a>
            <Link href="/playground" className="text-[#4F5A54] hover:text-[#16201B]">
              Agent Lab for learners
            </Link>
            <Link href="/books" className="text-[#4F5A54] hover:text-[#16201B]">
              Books and brochures
            </Link>
            <Link href="/privacy" className="text-[#4F5A54] hover:text-[#16201B]">
              Privacy
            </Link>
            <Link href="/terms" className="text-[#4F5A54] hover:text-[#16201B]">
              Terms
            </Link>
          </div>
        </div>
      </footer>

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

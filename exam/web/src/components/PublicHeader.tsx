import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Briefcase, ChevronDown, House, LayoutGrid, ShieldCheck, Trophy, X } from 'lucide-react';
import PhoneDock from '@/components/PhoneDock';
import { Wordmark } from '@/components/ui';

type MegaKey = 'exams' | 'orgs' | 'trust';
type MegaCol = { title: string; links: { label: string; href: string; note?: string }[] };
const MEGA: Record<MegaKey, { cols: MegaCol[]; feat: { title: string; text: string; href: string; cta: string } }> = {
  exams: {
    cols: [
      { title: 'Take exams', links: [{ label: 'Get your Exam ID', href: '/signup' }, { label: 'Candidate sign in', href: '/login' }, { label: 'System check', href: '/system-check' }] },
      { title: 'More', links: [{ label: 'Contests', href: '/contests', note: 'Quizzes and coding' }, { label: 'Certificates', href: '/certificates', note: 'Yours, ready to share' }] },
    ],
    feat: { title: 'Have an exam coming up?', text: 'Run the system check on the device you will use. It takes a few minutes.', href: '/system-check', cta: 'Run the system check' },
  },
  orgs: {
    cols: [
      { title: 'Hire and assess', links: [{ label: 'Hiring drives', href: '/drives' }, { label: 'Verified organisations', href: '/companies' }] },
      { title: 'Your organisation', links: [{ label: 'Organisation sign in', href: '/org/login', note: 'Companies and colleges' }] },
    ],
    feat: { title: 'Run your exams on TiEEdu Exam', text: 'Your own questions, the right level of checks, and results that two people approve.', href: '/org/login', cta: 'Sign in to your organisation' },
  },
  trust: {
    cols: [
      { title: 'Trust', links: [{ label: 'Security', href: '/security' }, { label: 'Privacy notice', href: '/privacy' }] },
      { title: 'Something wrong?', links: [{ label: 'Report a security issue', href: '/security#report' }] },
    ],
    feat: { title: 'People decide, not software', text: 'Flags are reviewed by a person before any decision about a candidate.', href: '/security', cta: 'How we check exams' },
  },
};
const TOP: ({ mega: MegaKey; label: string } | { href: string; label: string })[] = [
  { mega: 'exams', label: 'Exams' },
  { href: '/contests', label: 'Contests' },
  { href: '/drives', label: 'Hiring drives' },
  { mega: 'orgs', label: 'For organisations' },
  { mega: 'trust', label: 'Trust' },
];
const ALL: [string, string][] = [
  ['Contests', '/contests'],
  ['Hiring drives', '/drives'],
  ['Verified organisations', '/companies'],
  ['System check', '/system-check'],
  ['Security', '/security'],
  ['Privacy notice', '/privacy'],
  ['Organisation sign in', '/org/login'],
];

/**
 * The header of public pages (chosen by the owner, Dec 2026): on laptops a
 * thin Apple-style bar whose sections open a large menu panel and dim the
 * page; on phones a slim top bar plus the floating dock at the bottom.
 */
export default function PublicHeader({ transparent = false }: { transparent?: boolean }) {
  const router = useRouter();
  const [mega, setMega] = useState<MegaKey | null>(null);
  const [shown, setShown] = useState<MegaKey>('exams');
  const [sheet, setSheet] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const closeT = useRef<ReturnType<typeof setTimeout>>();
  const triggers = useRef<Partial<Record<MegaKey, HTMLButtonElement | null>>>({});
  const megaBox = useRef<HTMLDivElement>(null);
  const sheetBox = useRef<HTMLDivElement>(null);
  // closed panels stay out of the tab order and away from screen readers
  useEffect(() => {
    megaBox.current?.toggleAttribute('inert', !mega);
    sheetBox.current?.toggleAttribute('inert', !sheet);
  }, [mega, sheet]);

  useEffect(() => {
    setMega(null);
    setSheet(false);
  }, [router.asPath]);
  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 8);
    f();
    window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, []);
  useEffect(() => {
    if (!mega && !sheet) return;
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (mega) triggers.current[mega]?.focus();
      setMega(null);
      setSheet(false);
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [mega, sheet]);

  const open = (k: MegaKey) => {
    clearTimeout(closeT.current);
    setShown(k);
    setMega(k);
  };
  const later = () => {
    clearTimeout(closeT.current);
    closeT.current = setTimeout(() => setMega(null), 160);
  };
  const here = (href: string) => router.pathname === href || router.pathname.startsWith(`${href}/`);
  const topLinks = TOP.flatMap((t) => ('href' in t ? [t.href] : []));
  const megaHere = (k: MegaKey) => [...MEGA[k].cols.flatMap((c) => c.links.map((l) => l.href.split('#')[0])), MEGA[k].feat.href].some((h) => !topLinks.includes(h) && here(h));
  const solid = !transparent || scrolled || !!mega || sheet;
  const m = MEGA[shown];

  return (
    <>
      <header
        onMouseLeave={later}
        onMouseEnter={() => clearTimeout(closeT.current)}
        className={`sticky top-0 z-40 transition-colors duration-300 ${
          solid ? 'border-b border-white/[0.07] bg-navy-950/95 backdrop-blur-xl backdrop-saturate-150' : 'border-b border-transparent bg-transparent'
        } ${mega ? '!bg-navy-950/95' : ''}`}
      >
        <div className="relative mx-auto flex h-12 max-w-6xl items-center justify-between gap-4 px-5">
          <Link href="/" aria-label="TiEEdu Exam home" className="shrink-0" onMouseEnter={later}>
            <Wordmark small light />
          </Link>
          <nav aria-label="Main" className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-0.5 lg:flex">
            {TOP.map((t) =>
              'mega' in t ? (
                <button
                  key={t.label}
                  type="button"
                  ref={(el) => {
                    triggers.current[t.mega] = el;
                  }}
                  aria-expanded={mega === t.mega}
                  aria-controls="public-mega"
                  onMouseEnter={() => open(t.mega)}
                  onClick={() => (mega === t.mega ? setMega(null) : open(t.mega))}
                  className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-[13px] font-medium transition ${
                    mega === t.mega ? 'bg-white/[0.09] text-white' : megaHere(t.mega) ? 'text-brass-light hover:text-white' : 'text-[#C5CDDA] hover:text-white'
                  }`}
                >
                  {t.label}
                  <ChevronDown aria-hidden className={`h-3.5 w-3.5 opacity-60 transition-transform duration-300 ${mega === t.mega ? 'rotate-180' : ''}`} />
                </button>
              ) : (
                <Link
                  key={t.href}
                  href={t.href}
                  onMouseEnter={later}
                  aria-current={here(t.href) ? 'page' : undefined}
                  className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition ${here(t.href) ? 'text-brass-light' : 'text-[#C5CDDA] hover:text-white'}`}
                >
                  {t.label}
                </Link>
              )
            )}
          </nav>
          <div className="flex items-center gap-1.5" onMouseEnter={later}>
            <Link href="/login" className="hidden rounded-full px-3 py-1.5 text-[13px] font-medium text-[#C5CDDA] transition hover:bg-white/[0.07] hover:text-white sm:inline-flex">
              Sign in
            </Link>
            <Link href="/signup" className="btn-primary !min-h-0 !rounded-full !px-3.5 !py-1.5 !text-[13px]">
              Get your Exam ID
            </Link>
          </div>
        </div>

        <div
          id="public-mega"
          className={`absolute inset-x-0 top-full hidden overflow-hidden border-white/[0.07] bg-navy-950/95 backdrop-blur-xl transition-[grid-template-rows,border-color] duration-[450ms] ease-[cubic-bezier(.2,.8,.2,1)] lg:grid ${
            mega ? 'grid-rows-[1fr] border-b' : 'grid-rows-[0fr] border-transparent'
          }`}
          ref={megaBox}
        >
          <div className="min-h-0">
            <div
              key={shown}
              className={`mx-auto grid max-w-6xl grid-cols-[1fr_1fr_1.35fr] gap-10 px-5 pb-10 pt-8 transition duration-300 ${mega ? 'translate-y-0 opacity-100 delay-100' : '-translate-y-1.5 opacity-0'}`}
            >
              {m.cols.map((c) => (
                <div key={c.title}>
                  <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#8D9BB3]">{c.title}</p>
                  <ul className="mt-3 space-y-1.5">
                    {c.links.map((l, i) => (
                      <li key={l.href}>
                        <Link href={l.href} className={`group block transition ${i === 0 ? 'font-display text-[22px] leading-snug text-white hover:text-brass-light' : 'text-[17px] text-[#D5DCE7] hover:text-white'}`}>
                          {l.label}
                          {l.note && <span className="mt-0.5 block font-sans text-[13px] text-[#8D9BB3]">{l.note}</span>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <Link
                href={m.feat.href}
                className="group rounded-2xl border border-brass-light/25 bg-[linear-gradient(150deg,rgba(201,148,52,0.22),rgba(29,58,110,0.45))] p-5 transition hover:border-brass-light/50"
              >
                <p className="font-display text-xl text-white">{m.feat.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-[#C5CDDA]">{m.feat.text}</p>
                <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brass-light">
                  {m.feat.cta}
                  <ArrowRight aria-hidden className="h-4 w-4 transition group-hover:translate-x-0.5" />
                </p>
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div
        aria-hidden
        onClick={() => setMega(null)}
        className={`fixed inset-0 z-30 hidden bg-navy-950/45 backdrop-blur-[2px] transition-opacity duration-300 lg:block ${mega ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      />

      {/* Phones: the "More" sheet above the dock */}
      <div aria-hidden onClick={() => setSheet(false)} className={`fixed inset-0 z-40 bg-navy-950/55 transition-opacity duration-300 lg:hidden ${sheet ? 'opacity-100' : 'pointer-events-none opacity-0'}`} />
      <div
        id="public-sheet"
        role="dialog"
        aria-label="All pages"
        ref={sheetBox}
        className={`fixed inset-x-0 bottom-0 z-50 rounded-t-[26px] border-t border-white/[0.12] bg-[linear-gradient(170deg,#13264A,#0C1A2E)] px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-20px_50px_-10px_rgba(3,8,18,0.7)] transition-transform duration-500 ease-[cubic-bezier(.2,.9,.2,1)] lg:hidden ${
          sheet ? 'translate-y-0' : 'translate-y-[105%]'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="mx-auto h-1.5 w-10 rounded-full bg-white/25" />
          <button type="button" onClick={() => setSheet(false)} className="absolute right-4 top-3 rounded-full p-2 text-[#C5CDDA] hover:bg-white/10 hover:text-white">
            <X aria-hidden className="h-5 w-5" />
            <span className="sr-only">Close</span>
          </button>
        </div>
        <nav aria-label="All pages" className="mt-4 grid">
          {ALL.map(([label, href]) => (
            <Link key={href} href={href} className="flex items-center justify-between border-b border-white/[0.07] py-3 font-display text-[19px] text-white">
              {label}
              <ArrowRight aria-hidden className="h-4 w-4 text-[#8D9BB3]" />
            </Link>
          ))}
        </nav>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Link href="/login" className="btn border border-white/15 text-white">
            Sign in
          </Link>
          <Link href="/signup" className="btn-primary">
            Get your Exam ID
          </Link>
        </div>
      </div>

      <PhoneDock
        items={[
          { href: '/', label: 'Home', icon: House },
          { href: '/contests', label: 'Contests', icon: Trophy },
          { href: '/drives', label: 'Drives', icon: Briefcase },
          { href: '/security', label: 'Trust', icon: ShieldCheck, match: (p) => p === '/security' || p === '/privacy' },
          { label: 'More', icon: LayoutGrid, onClick: () => setSheet((v) => !v), active: sheet },
        ]}
      />
    </>
  );
}

export function PublicFooter() {
  const cols: [string, [string, string][]][] = [
    ['Take exams', [['Get your Exam ID', '/signup'], ['Candidate sign in', '/login'], ['System check', '/system-check'], ['Contests', '/contests']]],
    ['Hire and assess', [['Hiring drives', '/drives'], ['Verified organisations', '/companies'], ['Organisation sign in', '/org/login']]],
    ['Trust', [['Security', '/security'], ['Privacy notice', '/privacy'], ['Report a security issue', '/security#report']]],
  ];
  return (
    <footer className="mt-20 bg-navy-950 text-[#B9C4D6]">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Wordmark small light />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#8D9BB3]">Fair, well-run exams for hiring, colleges and contests. Every attempt is recorded, and every doubt is checked by a person.</p>
        </div>
        {cols.map(([title, links]) => (
          <div key={title}>
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-brass-light">{title}</p>
            <ul className="mt-3 space-y-2 text-sm">
              {links.map(([label, href]) => (
                <li key={href}>
                  <Link href={href} className="text-[#B9C4D6] transition hover:text-white">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/[0.07]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 pb-28 pt-5 text-xs text-[#7D8BA3] lg:pb-5">
          <p>
            TiEEdu Exam is part of{' '}
            <a href="https://tieedu.in" className="font-medium text-[#B9C4D6] underline decoration-white/20 underline-offset-2 hover:text-white">
              TiEEdu
            </a>
            .
          </p>
          <p>exam.tieedu.in</p>
        </div>
      </div>
    </footer>
  );
}

/** A whole public page: header, content, footer. */
export function PublicPage({ title, description, children, width = 'max-w-6xl', noindex = false }: { title?: string; description?: string; children: ReactNode; width?: string; noindex?: boolean }) {
  return (
    <>
      {(title || description || noindex) && (
        <Head>
          {title && <title>{title}</title>}
          {description && <meta name="description" content={description} />}
          {noindex && <meta name="robots" content="noindex" />}
        </Head>
      )}
      <div className="flex min-h-screen flex-col">
        <PublicHeader />
        <main className={`mx-auto w-full flex-1 px-5 py-10 sm:py-14 ${width}`}>{children}</main>
        <PublicFooter />
      </div>
    </>
  );
}

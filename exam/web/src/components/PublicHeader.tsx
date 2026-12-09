import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState, type ReactNode } from 'react';
import { Menu, X } from 'lucide-react';
import { Wordmark } from '@/components/ui';

const NAV = [
  { href: '/contests', label: 'Contests' },
  { href: '/drives', label: 'Hiring drives' },
  { href: '/companies', label: 'Organisations' },
  { href: '/security', label: 'Trust & security' },
];

/** The header of public pages (home, contests, drives, organisations, trust pages). */
export default function PublicHeader() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [router.asPath]);
  const here = (href: string) => router.pathname === href || router.pathname.startsWith(`${href}/`);
  return (
    <header className="sticky top-0 z-30 border-b border-rule/70 bg-paper/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
        <Link href="/" aria-label="TiEEdu Exam home" className="shrink-0">
          <Wordmark />
        </Link>
        <nav className="hidden items-center gap-1 text-sm font-medium lg:flex" aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={here(n.href) ? 'page' : undefined} className={`rounded-lg px-3 py-2 transition ${here(n.href) ? 'text-teal' : 'text-ink-soft hover:bg-sand hover:text-ink'}`}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          <Link href="/org/login" className="btn-quiet">
            For organisations
          </Link>
          <Link href="/login" className="btn-ghost">
            Candidate sign in
          </Link>
          <Link href="/signup" className="btn-primary">
            Get your Exam ID
          </Link>
        </div>
        <button type="button" className="btn-ghost px-3 lg:hidden" aria-expanded={open} aria-controls="public-menu" onClick={() => setOpen((v) => !v)}>
          {open ? <X aria-hidden className="h-5 w-5" /> : <Menu aria-hidden className="h-5 w-5" />}
          <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
        </button>
      </div>
      {open && (
        <div id="public-menu" className="border-t border-rule/70 bg-paper px-5 pb-5 pt-3 lg:hidden">
          <nav className="grid gap-1 text-base font-medium" aria-label="Main (mobile)">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-lg px-3 py-2.5 text-ink hover:bg-sand">
                {n.label}
              </Link>
            ))}
            <Link href="/org/login" className="rounded-lg px-3 py-2.5 text-ink hover:bg-sand">
              For organisations
            </Link>
          </nav>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link href="/login" className="btn-ghost">
              Sign in
            </Link>
            <Link href="/signup" className="btn-primary">
              Get your Exam ID
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

export function PublicFooter() {
  const cols: [string, [string, string][]][] = [
    ['Take exams', [['Get your Exam ID', '/signup'], ['Candidate sign in', '/login'], ['System check', '/system-check'], ['Contests', '/contests']]],
    ['Hire and assess', [['Hiring drives', '/drives'], ['Verified organisations', '/companies'], ['Organisation sign in', '/org/login']]],
    ['Trust', [['Security', '/security'], ['Privacy notice', '/privacy'], ['Report a security issue', '/security#report']]],
  ];
  return (
    <footer className="mt-20 border-t border-rule/80 bg-sand/50">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Wordmark small />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-ink-soft">Fair, well-run exams for hiring, colleges and contests. Every attempt is recorded, and every doubt is checked by a person.</p>
        </div>
        {cols.map(([title, links]) => (
          <div key={title}>
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-faint">{title}</p>
            <ul className="mt-3 space-y-2 text-sm">
              {links.map(([label, href]) => (
                <li key={href}>
                  <Link href={href} className="text-ink-soft transition hover:text-teal">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-rule/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 py-5 text-xs text-ink-faint">
          <p>
            TiEEdu Exam is part of{' '}
            <a href="https://tieedu.in" className="font-medium text-ink-soft underline decoration-rule underline-offset-2 hover:text-teal">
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

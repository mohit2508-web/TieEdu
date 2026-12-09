import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Award, ChevronDown, ClipboardList, Gauge, LogOut, Settings, Trophy, UserRound, type LucideIcon } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { Avatar, Skeleton, Wordmark } from './ui';

export interface Candidate { examId: string; name: string; email: string; phone: string | null }

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: '/exams', label: 'My exams', icon: ClipboardList },
  { href: '/contests', label: 'Contests', icon: Trophy },
  { href: '/certificates', label: 'Certificates', icon: Award },
  { href: '/profile', label: 'Profile', icon: UserRound },
];

/** Candidate pages: checks the session, shows the header (and a tab bar on phones). */
export default function CandidateShell({ title, children, width = 'max-w-5xl' }: { title: string; children: (c: Candidate) => ReactNode; width?: string }) {
  const router = useRouter();
  const [c, setC] = useState<Candidate | null>(null);
  const [menu, setMenu] = useState(false);
  const checked = useRef(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!router.isReady || checked.current) return;
    checked.current = true;
    api<{ candidate: Candidate }>('/candidate/me').then(
      (r) => setC(r.candidate),
      (e) => e instanceof ApiError && e.status === 401 && router.replace(`/login?next=${encodeURIComponent(router.asPath)}`)
    );
  }, [router.isReady, router]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [menu]);
  const logout = async () => {
    await api('/candidate/auth/logout', { body: {} }).catch(() => {});
    router.replace('/login');
  };
  const here = (href: string) => router.pathname === href || router.pathname.startsWith(`${href}/`);
  return (
    <>
      <Head>
        <title>{`${title} · TiEEdu Exam`}</title>
      </Head>
      <header className="sticky top-0 z-30 border-b border-rule/70 bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5">
          <div className="flex items-center gap-6">
            <Link href="/exams" aria-label="TiEEdu Exam: my exams">
              <Wordmark small />
            </Link>
            <nav className="hidden items-center gap-1 text-sm font-medium md:flex" aria-label="Main">
              {NAV.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={here(n.href) ? 'page' : undefined}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 transition ${here(n.href) ? 'bg-teal-soft text-teal' : 'text-ink-soft hover:bg-sand hover:text-ink'}`}
                >
                  <n.icon aria-hidden className="h-4 w-4" />
                  {n.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/system-check" className="btn-quiet hidden sm:inline-flex">
              <Gauge aria-hidden className="h-4 w-4" />
              System check
            </Link>
            {c && (
              <div className="relative" ref={menuRef}>
                <button type="button" onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-haspopup="menu" className="flex items-center gap-2 rounded-full border border-rule/80 bg-card py-1 pl-1 pr-2.5 shadow-card transition hover:border-[#dcc9ad]">
                  <Avatar name={c.name} size="sm" />
                  <span className="hidden max-w-[9rem] truncate text-sm font-medium text-ink sm:inline">{c.name.split(' ')[0]}</span>
                  <ChevronDown aria-hidden className={`h-4 w-4 text-ink-faint transition ${menu ? 'rotate-180' : ''}`} />
                  <span className="sr-only">Account menu</span>
                </button>
                {menu && (
                  <div role="menu" className="absolute right-0 top-12 z-40 w-72 animate-fade-up overflow-hidden rounded-2xl border border-rule/80 bg-card shadow-lift">
                    <div className="flex items-center gap-3 border-b border-rule/70 px-4 py-4">
                      <Avatar name={c.name} />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink">{c.name}</p>
                        <p className="truncate text-xs text-ink-soft">{c.email}</p>
                        <p className="mt-1 inline-block rounded-md bg-teal-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold text-teal">{c.examId}</p>
                      </div>
                    </div>
                    <div className="p-1.5 text-sm">
                      <Link role="menuitem" href="/system-check" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-ink hover:bg-sand sm:hidden">
                        <Gauge aria-hidden className="h-4 w-4 text-ink-faint" /> System check
                      </Link>
                      <Link role="menuitem" href="/account" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-ink hover:bg-sand">
                        <Settings aria-hidden className="h-4 w-4 text-ink-faint" /> Account and your data
                      </Link>
                      <button role="menuitem" onClick={logout} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-ink hover:bg-sand">
                        <LogOut aria-hidden className="h-4 w-4 text-ink-faint" /> Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>
      <main className={`mx-auto px-5 pb-28 pt-8 sm:pt-10 md:pb-16 ${width}`}>{c ? <div className="animate-fade-up">{children(c)}</div> : <Skeleton />}</main>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-rule/80 bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Main (phone)">
        <div className="mx-auto grid max-w-md grid-cols-4">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={here(n.href) ? 'page' : undefined} className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${here(n.href) ? 'text-teal' : 'text-ink-faint'}`}>
              <n.icon aria-hidden className="h-5 w-5" strokeWidth={here(n.href) ? 2.4 : 2} />
              {n.label}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}

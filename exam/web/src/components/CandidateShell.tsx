import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiError } from '@/lib/api';
import { Wordmark } from './ui';

export interface Candidate { examId: string; name: string; email: string; phone: string | null }

/** Candidate pages: checks the session, shows the header. */
export default function CandidateShell({ title, children }: { title: string; children: (c: Candidate) => ReactNode }) {
  const router = useRouter();
  const [c, setC] = useState<Candidate | null>(null);
  const checked = useRef(false);
  useEffect(() => {
    if (!router.isReady || checked.current) return;
    checked.current = true;
    api<{ candidate: Candidate }>('/candidate/me').then(
      (r) => setC(r.candidate),
      (e) => e instanceof ApiError && e.status === 401 && router.replace(`/login?next=${encodeURIComponent(router.asPath)}`)
    );
  }, [router.isReady, router]);
  const logout = async () => {
    await api('/candidate/auth/logout', { body: {} }).catch(() => {});
    router.replace('/login');
  };
  return (
    <>
      <Head>
        <title>{`${title} · TiEEdu Exam`}</title>
      </Head>
      <header className="border-b border-rule bg-card">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <Link href="/exams">
            <Wordmark small />
          </Link>
          <nav className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-semibold" aria-label="Main">
            <Link href="/exams" className="text-teal underline">
              My exams
            </Link>
            <Link href="/contests" className="text-teal underline">
              Contests
            </Link>
            <Link href="/certificates" className="text-teal underline">
              Certificates
            </Link>
            <Link href="/profile" className="text-teal underline">
              Profile
            </Link>
            <Link href="/system-check" className="text-teal underline">
              System check
            </Link>
            <Link href="/account" className="text-teal underline">
              Account
            </Link>
            <button onClick={logout} className="text-ink-soft underline">
              Sign out
            </button>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-5 py-8">{c ? children(c) : <p className="text-sm text-ink-soft">Loading…</p>}</main>
    </>
  );
}

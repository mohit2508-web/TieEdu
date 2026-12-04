import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { Wordmark } from '@/components/ui';

interface Candidate {
  examId: string;
  name: string;
  email: string;
  phone: string | null;
}

/** E0 candidate home: the Exam ID. Drives, admit cards and results arrive in E2/E3. */
export default function Account() {
  const router = useRouter();
  const [c, setC] = useState<Candidate | null>(null);

  useEffect(() => {
    api<{ candidate: Candidate }>('/candidate/me').then(
      (r) => setC(r.candidate),
      (e) => e instanceof ApiError && e.status === 401 && router.replace('/login')
    );
  }, [router]);

  const logout = async () => {
    await api('/candidate/auth/logout', { body: {} }).catch(() => {});
    router.replace('/login');
  };

  return (
    <>
      <Head>
        <title>My account · TiEEdu Exam</title>
      </Head>
      <header className="border-b border-rule bg-card">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Wordmark small />
          <button onClick={logout} className="text-sm font-semibold text-teal underline">
            Sign out
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10">
        {!c ? (
          <p className="text-sm text-ink-soft">Loading…</p>
        ) : (
          <div className="space-y-6">
            <h1 className="text-2xl font-bold">Hello, {c.name.split(' ')[0]}</h1>
            <div className="card">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Your Exam ID</p>
              <p className="mt-1 font-mono text-3xl font-bold text-teal">{c.examId}</p>
              <p className="mt-2 text-sm text-ink-soft">Use this ID for every drive, exam and contest on TiEEdu Exam. It will be printed on your admit cards.</p>
            </div>
            <div className="card text-sm">
              <p>
                <span className="text-ink-soft">Email:</span> {c.email}
              </p>
              {c.phone && (
                <p className="mt-1">
                  <span className="text-ink-soft">Mobile:</span> {c.phone}
                </p>
              )}
            </div>
            <Link href="/exams" className="btn-primary">
              Go to my exams
            </Link>
          </div>
        )}
      </main>
    </>
  );
}

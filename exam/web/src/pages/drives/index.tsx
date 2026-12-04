import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { Empty, Wordmark } from '@/components/ui';
import { serverGet } from '@/lib/server';

interface Drive { slug: string; title: string; roleTitle: string; location: string; ctc: string; orgName: string; orgSlug: string; registrationClosesAt: string; eligibility: { batch_years: number[]; branches: string[]; min_cgpa: number | null } }

export const getServerSideProps: GetServerSideProps<{ drives: Drive[]; q: string }> = async ({ query, res }) => {
  const q = typeof query.q === 'string' ? query.q.slice(0, 60) : '';
  const r = await serverGet<{ drives: Drive[] }>(`/public/drives${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  return { props: { drives: r.data?.drives ?? [], q } };
};

const date = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** Open hiring drives from verified organisations (plan §4.1). */
export default function Drives({ drives, q }: { drives: Drive[]; q: string }) {
  return (
    <>
      <Head>
        <title>Open hiring drives · TiEEdu Exam</title>
        <meta name="description" content="Open fresher hiring drives from organisations verified by TiEEdu. Registering is free." />
      </Head>
      <header className="border-b border-rule bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Link href="/">
            <Wordmark />
          </Link>
          <Link href="/exams" className="text-sm font-semibold text-teal underline">
            My exams
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-10">
        <h1 className="text-3xl font-bold">Open hiring drives</h1>
        <p className="mt-2 text-ink-soft">From organisations checked by TiEEdu. Registering is always free.</p>
        <form className="mt-6" action="/drives">
          <input className="input max-w-sm" name="q" defaultValue={q} aria-label="Search drives" placeholder="Search role, company or city" />
        </form>
        <div className="mt-6 space-y-4">
          {drives.length === 0 && <Empty>No open drives right now. Check back soon.</Empty>}
          {drives.map((d) => (
            <Link key={d.slug} href={`/drives/${d.slug}`} className="card block hover:ring-2 hover:ring-signal/40">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-bold">{d.title}</p>
                  <p className="text-sm text-ink-soft">
                    {d.orgName} · {d.roleTitle}
                    {d.location && ` · ${d.location}`}
                    {d.ctc && ` · ${d.ctc}`}
                  </p>
                  <p className="mt-1 text-xs text-ink-soft">
                    {[d.eligibility.batch_years.length ? `Batch ${d.eligibility.batch_years.join('/')}` : '', d.eligibility.branches.join(', '), d.eligibility.min_cgpa !== null ? `CGPA ${d.eligibility.min_cgpa}+` : ''].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <span className="text-xs font-semibold text-danger">Closes {date(d.registrationClosesAt)}</span>
              </div>
            </Link>
          ))}
        </div>
      </main>
    </>
  );
}

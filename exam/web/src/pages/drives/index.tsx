import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { Empty, Tag } from '@/components/ui';
import { serverGet } from '@/lib/server';
import PublicHeader, { PublicFooter } from '@/components/PublicHeader';
import { Briefcase, Clock, IndianRupee, MapPin, Search } from 'lucide-react';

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
      <PublicHeader />
      <main className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
        <p className="eyebrow">Jobs</p>
        <h1 className="mt-1 text-4xl font-semibold">Open hiring drives</h1>
        <p className="mt-2 text-ink-soft">From organisations checked by TiEEdu. Registering is always free.</p>
        <form className="relative mt-6 max-w-md" action="/drives">
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <input className="input pl-10" name="q" defaultValue={q} aria-label="Search drives" placeholder="Search role, company or city" />
        </form>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {drives.length === 0 && (
            <div className="md:col-span-2">
              <Empty icon={Briefcase}>No open drives right now. Check back soon.</Empty>
            </div>
          )}
          {drives.map((d) => (
            <Link key={d.slug} href={`/drives/${d.slug}`} className="group flex flex-col rounded-2xl border border-rule/80 bg-card p-6 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
              <div className="flex items-start gap-4">
                <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal text-base font-bold text-white">
                  {d.orgName.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-lg font-semibold leading-snug text-ink group-hover:text-teal">{d.title}</p>
                  <p className="mt-0.5 text-sm text-ink-soft">
                    {d.orgName} · {d.roleTitle}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {d.location && <Tag><MapPin aria-hidden className="h-3 w-3" /> {d.location}</Tag>}
                {d.ctc && <Tag tone="ok"><IndianRupee aria-hidden className="h-3 w-3" /> {d.ctc}</Tag>}
                {d.eligibility.batch_years.length > 0 && <Tag>Batch {d.eligibility.batch_years.join('/')}</Tag>}
                {d.eligibility.min_cgpa !== null && <Tag>CGPA {d.eligibility.min_cgpa}+</Tag>}
              </div>
              {d.eligibility.branches.length > 0 && <p className="mt-2 text-xs text-ink-faint">{d.eligibility.branches.join(', ')}</p>}
              <p className="mt-auto flex items-center gap-1.5 pt-4 text-xs font-semibold text-danger">
                <Clock aria-hidden className="h-3.5 w-3.5" /> Closes {date(d.registrationClosesAt)}
              </p>
            </Link>
          ))}
        </div>
      </main>
      <PublicFooter />
    </>
  );
}

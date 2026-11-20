import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSideProps } from 'next';
import { Footer } from '@/components/layout/Footer';
import { serverApiBase } from '@/lib/companyPagesApi';
import { LEGAL } from '@/lib/legal';

/**
 * /fellowship/outcomes — published results per cohort (plan §5). Shown only
 * after a cohort ends and the programme head publishes it. Counts are
 * students who confirmed the outcome themselves; numbers under 5 are hidden.
 */

interface Cohort {
  college: string | null;
  cohort: string;
  ended: string | null;
  published_at: string | null;
  totals: { certified: number | null; interviewed: number | null; offered: number | null; joined: number | null; gig_students: number | null; gig_value_inr: number | null; joined_by_band: Record<string, number | null> };
}

const BAND: Record<string, string> = { under_3: 'Under ₹3 LPA', '3_5': '₹3–5 LPA', '5_8': '₹5–8 LPA', '8_12': '₹8–12 LPA', '12_plus': '₹12 LPA and above' };
const n = (v: number | null) => (v === null ? 'fewer than 5' : v.toLocaleString('en-IN'));

export default function OutcomesPage({ cohorts, note }: { cohorts: Cohort[]; note: string }) {
  return (
    <>
      <Head>
        <title>{`Fellowship outcomes · ${LEGAL.brand}`}</title>
        <meta name="description" content="Published results of the TiEEdu Final Year Fellowship, cohort by cohort, from outcomes the students confirmed themselves." />
        <link key="canonical" rel="canonical" href={`${LEGAL.siteUrl}/fellowship/outcomes`} />
      </Head>
      <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <p className="text-sm">
          <Link href="/fellowship" className="font-semibold text-link focus-ring rounded">
            ← The Fellowship
          </Link>
        </p>
        <header className="mt-3 max-w-3xl">
          <p className="eyebrow">Outcomes</p>
          <h1 className="mt-1 font-display text-4xl font-extrabold tracking-tight text-heading sm:text-5xl">What happened after each cohort</h1>
          <p className="mt-3 text-lg leading-relaxed text-body">We publish a cohort’s results only after it ends. {note}</p>
        </header>

        {cohorts.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-line bg-[var(--bg-surface)] p-6">
            <h2 className="font-display text-xl font-bold text-heading">No cohort has finished yet</h2>
            <p className="mt-2 text-body">The first results appear here when the first cohort ends. Until then there are no numbers to show, and we will not show estimates.</p>
          </div>
        ) : (
          <div className="mt-10 space-y-6">
            {cohorts.map((c) => (
              <section key={`${c.college}-${c.cohort}`} className="rounded-2xl border border-line bg-[var(--bg-surface)] p-5 sm:p-6">
                <h2 className="font-display text-xl font-bold text-heading">
                  {c.college || 'College'} · {c.cohort}
                </h2>
                <p className="text-sm text-[--text-muted]">Cohort ended {c.ended || '—'}</p>
                <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {[
                    ['Certified Fellows', c.totals.certified],
                    ['Interviewed', c.totals.interviewed],
                    ['Offered', c.totals.offered],
                    ['Joined', c.totals.joined],
                    ['Paid gigs', c.totals.gig_students],
                  ].map(([k, v]) => (
                    <div key={k as string} className="rounded-xl border border-line p-3">
                      <dt className="text-xs text-[--text-muted]">{k}</dt>
                      <dd className="font-display text-lg font-bold tabular-nums">{n(v as number | null)}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 text-sm text-body">Joinings by pay band: {Object.entries(c.totals.joined_by_band).map(([b, v]) => `${BAND[b] || b} ${n(v)}`).join(' · ')}</p>
              </section>
            ))}
          </div>
        )}
        <p className="mt-8 text-sm text-[--text-muted]">Outcomes depend on each student and on employers. TiEEdu makes no promise of any job, placement or salary.</p>
      </main>
      <Footer />
    </>
  );
}

export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await fetch(`${serverApiBase()}/fellowship/outcomes`, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`fellowship outcomes API ${r.status}`);
    const j = await r.json();
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=86400');
    return { props: { cohorts: j.cohorts || [], note: j.note || '' } };
  } finally {
    clearTimeout(timer);
  }
};

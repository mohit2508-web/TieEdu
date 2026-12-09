import React from 'react';
import Head from 'next/head';
import type { GetServerSideProps } from 'next';
import { BadgeCheck } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { Card, SectionHead } from '@/components/ui';
import { serverApiBase } from '@/lib/companyPagesApi';

/**
 * /placement-record/<college> — a college's published placement record.
 *
 * Exists only for a season the college's TPO Head published. The numbers are
 * a frozen snapshot with its date, counted from offers the placement cell
 * checked (offer letter or company result). Aggregates only; groups under 5
 * students are combined. We state counts next to every rate so nobody reads a
 * percentage without its base.
 */

interface SeasonStats {
  season: string;
  as_of: string;
  students: number;
  opted_out: number;
  seeking: number;
  placed: number;
  rate: number | null;
  offers_verified: number;
  median_ctc: number | null;
  highest_ctc: number | null;
  recruiters: number;
  top_recruiters: { name: string; offers: number }[];
  branches: { branch: string; seeking: number; placed: number; rate: number | null }[];
}
interface PublicRecord {
  college: { name: string; short_name: string | null; slug: string; theme_color: string | null };
  seasons: SeasonStats[];
}

export const getServerSideProps: GetServerSideProps<{ page: PublicRecord }> = async ({ params, res }) => {
  try {
    const r = await fetch(`${serverApiBase()}/placement/public/stats/${encodeURIComponent(String(params?.slug || ''))}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return { notFound: true };
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    return { props: { page: (await r.json()) as PublicRecord } };
  } catch {
    return { notFound: true };
  }
};

export default function PlacementRecordPage({ page }: { page: PublicRecord }) {
  const { college } = page;
  const latest = page.seasons[0];
  const accent = /^#[0-9a-f]{6}$/i.test(college.theme_color || '') ? (college.theme_color as string) : '#0B4F4A';
  const title = `${college.name} placement record ${latest.season}`;

  return (
    <>
      <Head>
        <title>{`${title} · TiEEdu`}</title>
        <meta
          name="description"
          content={`${latest.placed} of ${latest.seeking} students seeking placement at ${college.name} had a checked offer in ${latest.season}. Published by the college's placement cell.`}
        />
      </Head>
      <div className="flex min-h-screen flex-col bg-paper">
        <main className="flex-1">
          <section className="bg-brand-ink text-white">
            <div className="h-2" style={{ background: accent }} aria-hidden />
            <div className="mx-auto max-w-[1000px] px-4 py-12 sm:px-6 sm:py-16">
              <p className="eyebrow text-money">Placement record</p>
              <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">{college.name}</h1>
              <p className="mt-6 font-display text-3xl font-bold tabular-nums text-white sm:text-4xl">
                {latest.placed} of {latest.seeking} students placed
              </p>
              <p className="mt-2 text-lg text-white/80">
                {latest.season}
                {latest.rate != null ? ` · ${latest.rate}%` : ''}
                {latest.median_ctc != null ? ` · median ${latest.median_ctc} LPA` : ''}
              </p>
              <p className="mt-6 inline-flex items-center gap-2 text-sm text-white/80">
                <BadgeCheck className="h-4 w-4" aria-hidden />
                Counted from offers the placement cell checked · published {latest.as_of}
              </p>
            </div>
          </section>

          <div className="mx-auto max-w-[1000px] space-y-12 px-4 py-12 sm:px-6">
            {page.seasons.map((st) => (
              <section key={st.season} aria-labelledby={`s-${st.season}`}>
                <SectionHead id={`s-${st.season}`} title={`Batch ${st.season}`} description={`As published on ${st.as_of}.`} />
                <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {(
                    [
                      ['Placed', `${st.placed} of ${st.seeking}`],
                      ['Median salary', st.median_ctc != null ? `${st.median_ctc} LPA` : 'Not shown'],
                      ['Highest', st.highest_ctc != null ? `${st.highest_ctc} LPA` : 'Not shown'],
                      ['Recruiters', String(st.recruiters)],
                    ] as const
                  ).map(([k, v]) => (
                    <Card key={k}>
                      <dt className="text-sm text-muted">{k}</dt>
                      <dd className="mt-1 font-display text-2xl font-bold tabular-nums text-heading">{v}</dd>
                    </Card>
                  ))}
                </dl>
                <p className="mt-3 text-sm text-muted">
                  {st.students} final-year students. {st.opted_out} chose higher studies, a start-up or not to sit placements, so {st.seeking} sought a job.
                  Only offers with a checked offer letter or company result are counted ({st.offers_verified} offers).
                </p>

                {st.branches.length > 0 && (
                  <div className="mt-6 overflow-x-auto">
                    <table className="w-full min-w-[420px] text-left text-sm">
                      <caption className="sr-only">Placed by branch, {st.season}</caption>
                      <thead>
                        <tr className="border-b border-line text-muted">
                          <th className="py-2 pr-4 font-semibold">Branch</th>
                          <th className="py-2 pr-4 text-right font-semibold">Sought a job</th>
                          <th className="py-2 pr-4 text-right font-semibold">Placed</th>
                          <th className="py-2 text-right font-semibold">Rate</th>
                        </tr>
                      </thead>
                      <tbody>
                        {st.branches.map((b) => (
                          <tr key={b.branch} className="border-b border-line">
                            <td className="py-2 pr-4 text-heading">{b.branch}</td>
                            <td className="py-2 pr-4 text-right tabular-nums">{b.seeking}</td>
                            <td className="py-2 pr-4 text-right tabular-nums">{b.placed}</td>
                            <td className="py-2 text-right tabular-nums">{b.rate != null ? `${b.rate}%` : '–'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {st.top_recruiters.length > 0 && (
                  <div className="mt-6">
                    <h3 className="font-display text-lg font-bold text-heading">Recruiters</h3>
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {st.top_recruiters.map((r) => (
                        <li key={r.name} className="rounded-full border border-line bg-card px-3 py-1 text-sm text-body">
                          {r.name} <span className="tabular-nums text-muted">· {r.offers}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            ))}

            <Card>
              <h2 className="font-display text-xl font-bold text-heading">How these numbers are made</h2>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-body">
                <li>The college&apos;s placement cell keeps its records on TiEEdu Placement Cloud and published this page.</li>
                <li>An offer counts only after the placement cell recorded the proof it checked: an offer letter, or the company&apos;s result list.</li>
                <li>The numbers are frozen on the date shown. Later offers appear only when the college publishes again.</li>
                <li>Branches with fewer than 5 students are combined, and salaries are shown only when at least 5 checked offers have one.</li>
                <li>Past placements do not promise future ones.</li>
              </ul>
            </Card>
          </div>
        </main>
        <Footer />
      </div>
    </>
  );
}

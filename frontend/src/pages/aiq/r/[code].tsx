import React from 'react';
import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { Footer } from '@/components/layout/Footer';
import { AiqShell, BadgeChip, aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow } from '@/components/aiq/AiqUi';
import { BADGE_LABEL, PublicResult } from '@/lib/aiqApi';
import { bandById } from '@/lib/aiqScale';
import { serverApiBase } from '@/lib/companyPagesApi';

/**
 * A student's public AIQ result (AIQ_NEXT_LEVEL_PLAN.md §4.3). Exists only when
 * the student switched it on, after results are out. Server-rendered so the
 * link preview shows their score card. Not indexed: it is a personal page.
 */

interface Props { code: string; r: PublicResult }

const SITE = 'https://tieedu.in';
const TRACK: Record<string, string> = { junior: 'Junior · Class 8–10', senior: 'Senior · Class 11–12', college: 'College' };
const AWARD: Record<string, string> = { champion: 'AIQ Champion', runner_up_1: '1st Runner-up', runner_up_2: '2nd Runner-up', finalist: 'AIQ Finalist' };

export const getServerSideProps: GetServerSideProps<Props> = async ({ params }) => {
  const code = String(params?.code || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
  if (!code) return { notFound: true };
  try {
    const res = await fetch(`${serverApiBase()}/aiq/r/${encodeURIComponent(code)}`);
    if (!res.ok) return { notFound: true };
    return { props: { code, r: (await res.json()) as PublicResult } };
  } catch {
    return { notFound: true };
  }
};

export default function AiqPublicResult({ code, r }: Props) {
  const band = bandById(r.band);
  const award = r.award ? AWARD[r.award] : null;
  const title = `${r.name} is an ${band?.name || 'AIQ'}: AIQ ${r.score}/${r.max_score} in AIQ India 2027`;
  const ogImage = `${SITE}/aiq/og.png?r=${encodeURIComponent(code)}`;
  const ring = 2 * Math.PI * 88;
  return (
    <>
      <Head>
        <title>{`${title} | TiEEdu`}</title>
        <meta name="robots" content="noindex" />
        <meta name="description" content={`${r.name} of ${r.institution} scored ${r.score} out of ${r.max_score} in AIQ India 2027, India's national AI quiz for students.`} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content="What's your AIQ? India's national AI quiz for students." />
        <meta property="og:image" content={ogImage} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:url" content={`${SITE}/aiq/r/${code}`} />
        <meta name="twitter:card" content="summary_large_image" key="twitter:card" />
        <meta name="twitter:image" content={ogImage} />
        <meta name="theme-color" content="#0B0D14" />
      </Head>
      <AiqShell>
        <div className="mx-auto max-w-3xl px-4 pb-20 pt-10 sm:px-6">
          <p className={aiqEyebrow}>AIQ India 2027 · result</p>
          <div className={`${aiqCard} mt-4 grid items-center gap-6 p-6 sm:grid-cols-[auto_1fr] sm:p-8`}>
            <div className="relative mx-auto h-48 w-48">
              <svg viewBox="0 0 200 200" className="h-48 w-48 -rotate-90" aria-hidden="true">
                <circle cx="100" cy="100" r="88" fill="none" stroke="rgba(245,243,238,0.1)" strokeWidth="14" />
                <circle cx="100" cy="100" r="88" fill="none" stroke={band?.color || '#F84109'} strokeWidth="14" strokeLinecap="round" strokeDasharray={`${(r.score / r.max_score) * ring} ${ring}`} />
              </svg>
              <div className="absolute inset-0 grid place-items-center text-center">
                <div><p className="font-display text-6xl font-extrabold leading-none">{r.score}</p><p className="mt-1 text-sm text-[#A3A8B8]">AIQ out of {r.max_score}</p></div>
              </div>
            </div>
            <div>
              <h1 className="font-display text-3xl font-extrabold">{r.name}</h1>
              <p className="text-[#A3A8B8]">{r.institution} · {r.state}</p>
              <p className="text-sm text-[#A3A8B8]">{TRACK[r.track] || r.track}</p>
              {band && <p className="mt-3 font-display text-2xl font-extrabold" style={{ color: band.color }}>{band.name}</p>}
              <dl className="mt-4 grid grid-cols-2 gap-2 text-center">
                <div className="rounded-xl bg-white/5 px-2 py-3"><dt className="text-xs uppercase tracking-wider text-[#A3A8B8]">Rank in India</dt><dd className="font-display text-2xl font-extrabold">{r.rank_national ? `#${r.rank_national.toLocaleString('en-IN')}` : '—'}</dd></div>
                <div className="rounded-xl bg-white/5 px-2 py-3"><dt className="text-xs uppercase tracking-wider text-[#A3A8B8]">Track</dt><dd className="font-display text-2xl font-extrabold">{r.top_percent !== null ? `Top ${r.top_percent}%` : '—'}</dd></div>
              </dl>
              <div className="mt-3 flex flex-wrap gap-2">
                {award && <BadgeChip id="champion" label={award} />}
                {r.badge && BADGE_LABEL[r.badge] && <BadgeChip id={r.badge} label={BADGE_LABEL[r.badge]} />}
              </div>
              {r.verify_url && <a href={r.verify_url} className="mt-4 inline-block text-sm font-semibold text-[#FF6A3D] underline">Verify the certificate</a>}
            </div>
          </div>
          <div className={`${aiqCard} mt-6 p-6 text-center`}>
            <p className="font-display text-2xl font-extrabold">What&apos;s <span className="text-[#F84109]">your</span> AIQ?</p>
            <p className="mt-2 text-[#C9CCD6]">AIQ India is the national AI quiz for students from Class 8 to college, run by TiEEdu with APD Academy.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link href="/aiq" className={aiqBtn}>About AIQ</Link>
              <Link href="/aiq/hall-of-fame" className={aiqBtnGhost}>Hall of Fame</Link>
            </div>
          </div>
        </div>
      </AiqShell>
      <Footer />
    </>
  );
}

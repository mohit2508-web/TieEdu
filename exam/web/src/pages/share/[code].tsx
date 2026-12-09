import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { useState } from 'react';
import PublicHeader, { PublicFooter } from '@/components/PublicHeader';
import { fmtDate } from '@/lib/api';
import { serverGet } from '@/lib/server';
import { SITE_URL } from '@/lib/site';

interface Card { code: string; boardName: string; team: string | null; kind: 'winner' | 'merit' | 'participation'; rank: number; ofTotal: number; topPercent: number; score: number; contest: string; slug: string; format: string; org: string; issuedAt: string }
const KIND = { winner: 'Winner', merit: 'Merit', participation: 'Participant' };

export const getServerSideProps: GetServerSideProps<{ c: Card }> = async ({ params, res }) => {
  const r = await serverGet<Card>(`/public/share/${encodeURIComponent(String(params?.code ?? '').slice(0, 20))}`);
  if (!r.data) return { notFound: true };
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  return { props: { c: r.data } };
};

/**
 * A contest result to share (plan §4.7, E7): the leaderboard name, rank and
 * contest, checked against our records by its code. No real name, no score
 * details beyond what the public leaderboard already shows.
 */
export default function Share({ c }: { c: Card }) {
  const url = `${SITE_URL}/share/${c.code}`;
  const headline = c.kind === 'winner' ? `${c.boardName} won ${c.contest}` : `${c.boardName}: rank ${c.rank} of ${c.ofTotal} in ${c.contest}`;
  const text = `${headline} (top ${c.topPercent}%) on TiEEdu Exam`;
  const [copied, setCopied] = useState(false);
  return (
    <>
      <Head>
        <title>{`${headline} · TiEEdu Exam`}</title>
        <meta name="description" content={`${text}. Verified result, code ${c.code}.`} />
        <link rel="canonical" href={url} />
        <meta property="og:type" content="article" />
        <meta property="og:title" content={headline} />
        <meta property="og:description" content={`Top ${c.topPercent}% · ${c.org} · verified by TiEEdu Exam`} />
        <meta property="og:url" content={url} />
        <meta property="og:site_name" content="TiEEdu Exam" />
        <meta name="twitter:card" content="summary" />
      </Head>
      <PublicHeader />
      <main className="mx-auto max-w-xl space-y-6 px-5 py-10">
        <article className="space-y-3 rounded-xl border-2 border-teal bg-card p-8 text-center" aria-label="Result">
          <p className="text-sm uppercase tracking-[0.2em] text-ink-soft">{KIND[c.kind]}</p>
          <p className="text-3xl font-bold">{c.boardName}</p>
          {c.team && <p className="text-sm">Team {c.team}</p>}
          <p className="text-5xl font-bold text-teal">#{c.rank}</p>
          <p className="text-sm">
            of {c.ofTotal} · <strong>top {c.topPercent}%</strong>
          </p>
          <p>
            <Link className="font-semibold text-teal underline" href={`/contests/${c.slug}`}>
              {c.contest}
            </Link>{' '}
            by {c.org}
          </p>
          <p className="text-xs text-ink-soft">
            ✓ Verified result · {fmtDate(c.issuedAt)} · code {c.code}
          </p>
        </article>
        <section className="space-y-2 text-center" aria-label="Share">
          <p className="text-sm font-semibold">Share</p>
          <div className="flex flex-wrap justify-center gap-2">
            <a className="btn-ghost" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noopener noreferrer">
              WhatsApp
            </a>
            <a className="btn-ghost" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer">
              LinkedIn
            </a>
            <a className="btn-ghost" href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer">
              X
            </a>
            <button
              className="btn-ghost"
              onClick={async () => {
                await navigator.clipboard.writeText(url).catch(() => {});
                setCopied(true);
              }}
            >
              {copied ? 'Link copied' : 'Copy link'}
            </button>
          </div>
        </section>
        <p className="text-center text-sm">
          <Link className="text-teal underline" href={`/contests/${c.slug}/leaderboard`}>
            See the full leaderboard
          </Link>
        </p>
      </main>
      <PublicFooter />
    </>
  );
}

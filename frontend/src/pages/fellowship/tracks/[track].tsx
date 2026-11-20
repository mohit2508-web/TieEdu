import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSideProps } from 'next';
import { Bot, CheckCircle2 } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { serverApiBase } from '@/lib/companyPagesApi';
import { LEGAL } from '@/lib/legal';

/**
 * /fellowship/tracks/[track] — one track: who it fits, how students are
 * placed on it, the syllabus by 4-week block, the agents, a sample brief and
 * the capstone. Server-rendered from /api/fellowship/public/tracks/:track.
 */

interface Track {
  slug: string;
  title: string;
  short: string;
  fits: string;
  entry_rule: string;
  blocks: Array<{ weeks: string; text: string }>;
  agents: Array<{ key: string; title: string; summary: string }>;
  agent_pass_mark: number;
  capstone: string;
  sample_brief: { title: string; story: string; acceptance: string[] };
}

const OTHERS: Record<string, string> = { standard: 'Standard', development: 'Development', fde: 'Forward Deployed Engineer' };

export default function TrackPage({ t }: { t: Track }) {
  const url = `${LEGAL.siteUrl}/fellowship/tracks/${t.slug}`;
  return (
    <>
      <Head>
        <title>{`${t.title} · Final Year Fellowship · ${LEGAL.brand}`}</title>
        <meta name="description" content={`${t.title} of the TiEEdu Final Year Fellowship: ${t.short}`} />
        <link key="canonical" rel="canonical" href={url} />
      </Head>
      <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <p className="text-sm">
          <Link href="/fellowship" className="font-semibold text-link focus-ring rounded">
            ← The Fellowship
          </Link>
        </p>
        <header className="mt-3 max-w-3xl">
          <p className="eyebrow">Final Year Fellowship</p>
          <h1 className="mt-1 font-display text-4xl font-extrabold tracking-tight text-heading sm:text-5xl">{t.title}</h1>
          <p className="mt-3 text-lg leading-relaxed text-body">{t.short}</p>
          <p className="mt-2 text-body">
            <span className="font-semibold text-heading">It fits</span> {t.fits.charAt(0).toLowerCase() + t.fits.slice(1)}
          </p>
          <p className="mt-2 text-sm text-[--text-muted]">How students are placed here: {t.entry_rule}</p>
        </header>

        <section className="mt-10" aria-labelledby="blocks">
          <h2 id="blocks" className="font-display text-2xl font-bold text-heading">16 weeks, four blocks</h2>
          <ol className="mt-4 space-y-3">
            {t.blocks.map((b, i) => (
              <li key={b.weeks} className="rounded-2xl border border-line bg-[var(--bg-surface)] p-4 sm:flex sm:gap-6">
                <p className="w-32 shrink-0 font-mono text-sm text-[--text-muted]">
                  Block {i + 1}
                  <span className="block">{b.weeks}</span>
                </p>
                <p className="mt-1 text-body sm:mt-0">{b.text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-[--text-muted]">Work is graded at 8 milestones, one every two weeks: it works, it meets the brief, it is well built, and you can explain it.</p>
        </section>

        <section className="mt-10" aria-labelledby="agents">
          <h2 id="agents" className="font-display text-2xl font-bold text-heading">The agents you build</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {t.agents.map((a) => (
              <div key={a.key} className="rounded-2xl border border-line bg-[var(--bg-surface)] p-5">
                <p className="flex items-center gap-2 font-display font-bold text-heading">
                  <Bot className="h-4 w-4" /> {a.title}
                </p>
                <p className="mt-2 text-sm text-body">{a.summary}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-[--text-muted]">Each agent is evaluated against hidden test cases, three times each: task success, correct use of tools and data, grounding, safety and hand-off to a person, reliability and cost, and client readiness. The pass mark is {t.agent_pass_mark}, and leaking another person’s data fails the evaluation outright.</p>
        </section>

        <section className="mt-10 grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-line bg-[var(--bg-surface)] p-5">
            <p className="eyebrow">A sample brief</p>
            <h2 className="mt-1 font-display text-xl font-bold text-heading">{t.sample_brief.title}</h2>
            <p className="mt-2 text-body">{t.sample_brief.story}</p>
            <p className="mt-3 text-sm font-semibold text-heading">Accepted when</p>
            <ul className="mt-1 space-y-1 text-sm text-body">
              {t.sample_brief.acceptance.map((x) => (
                <li key={x} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> {x}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-line bg-app-warm p-5">
            <p className="eyebrow">Capstone and certificate</p>
            <p className="mt-2 text-body">{t.capstone}</p>
            <p className="mt-3 text-body">
              The certificate is issued only against the published{' '}
              <Link href="/fellowship" className="font-semibold text-link underline">
                seven-condition bar
              </Link>{' '}
              and lists the hours, the milestone average, the capstone and every agent’s score.
            </p>
            <p className="mt-4 text-sm text-[--text-muted]">
              Other tracks:{' '}
              {Object.entries(OTHERS)
                .filter(([k]) => k !== t.slug)
                .map(([k, v], i) => (
                  <React.Fragment key={k}>
                    {i > 0 && ' · '}
                    <Link href={`/fellowship/tracks/${k}`} className="font-semibold text-link underline">
                      {v}
                    </Link>
                  </React.Fragment>
                ))}
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}

export const getServerSideProps: GetServerSideProps = async ({ params, res }) => {
  const track = String(params?.track || '');
  if (!['standard', 'development', 'fde'].includes(track)) return { notFound: true };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await fetch(`${serverApiBase()}/fellowship/public/tracks/${track}`, { signal: ctrl.signal });
    if (r.status === 404) return { notFound: true };
    if (!r.ok) throw new Error(`fellowship track API ${r.status}`);
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=86400');
    return { props: { t: await r.json() } };
  } finally {
    clearTimeout(timer);
  }
};

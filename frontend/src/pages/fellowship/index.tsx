import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSideProps } from 'next';
import { ArrowRight, CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { serverApiBase } from '@/lib/companyPagesApi';
import { LEGAL } from '@/lib/legal';

/**
 * /fellowship — the public page (plan §5). Server-rendered from
 * /api/fellowship/public, which reads the same rules the system enforces, so
 * what this page says about tracks, the bar and the agents is what happens.
 */

interface Pub {
  pillars: Array<{ title: string; text: string }>;
  lab_day: Array<[string, string]>;
  tracks: Array<{ slug: string; title: string; short: string; entry_rule: string; agents: string[] }>;
  bar: string[];
  grades: string;
  agent_layer: string;
  ladder: Array<{ level: string; items: string[]; note?: string }>;
  faq: Array<{ q: string; a: string }>;
}

const ld = (x: unknown) => JSON.stringify(x).replace(/</g, '\\u003c');

export default function FellowshipPage({ p }: { p: Pub }) {
  const url = `${LEGAL.siteUrl}/fellowship`;
  return (
    <>
      <Head>
        <title>{`The Final Year Fellowship · ${LEGAL.brand}`}</title>
        <meta name="description" content="A structured final year run in your college lab: an entry assessment, three tracks, about 500 hours of practice with AI agents, and a certificate against a published bar." />
        <link key="canonical" rel="canonical" href={url} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: ld({
              '@context': 'https://schema.org',
              '@type': 'EducationalOccupationalProgram',
              name: 'TiEEdu Final Year Fellowship',
              url,
              provider: { '@type': 'Organization', name: LEGAL.brand, url: LEGAL.siteUrl },
              timeToComplete: 'P16W',
              educationalProgramMode: 'onsite',
              programType: 'Final-year practical programme',
            }),
          }}
        />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: p.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }) }} />
      </Head>
      <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <header className="max-w-3xl">
          <p className="eyebrow">TiEEdu Final Year Fellowship</p>
          <h1 className="mt-1 font-display text-4xl font-extrabold tracking-tight text-heading sm:text-5xl">A final year spent building real work</h1>
          <p className="mt-3 text-lg leading-relaxed text-body">Run in your college lab for 16 weeks. Every student is tested, placed on the right track, trained for about 500 hours with mentors and AI agents, and certified only against a bar anyone can check.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/fellowship/colleges" className="btn btn-primary px-5 focus-ring">
              For colleges <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
            <Link href="/fellowship/outcomes" className="btn btn-ghost px-5 focus-ring">
              Published outcomes
            </Link>
          </div>
        </header>

        <section className="mt-12" aria-labelledby="pillars">
          <h2 id="pillars" className="font-display text-2xl font-bold text-heading">How it works</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {p.pillars.map((x, i) => (
              <div key={x.title} className="rounded-2xl border border-line bg-[var(--bg-surface)] p-5">
                <p className="font-mono text-xs text-[--text-muted]">0{i + 1}</p>
                <h3 className="mt-1 font-display text-lg font-bold text-heading">{x.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-body">{x.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-12" aria-labelledby="tracks">
          <h2 id="tracks" className="font-display text-2xl font-bold text-heading">Three tracks</h2>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            {p.tracks.map((t) => (
              <Link key={t.slug} href={`/fellowship/tracks/${t.slug}`} className="group rounded-2xl border border-line bg-[var(--bg-surface)] p-5 hover:border-signal focus-ring">
                <h3 className="font-display text-xl font-bold text-heading group-hover:underline">{t.title}</h3>
                <p className="mt-2 text-sm text-body">{t.short}</p>
                <p className="mt-3 text-xs font-semibold text-heading">Agents you build</p>
                <p className="text-sm text-body">{t.agents.join(' · ')}</p>
                <p className="mt-3 text-xs text-[--text-muted]">{t.entry_rule}</p>
              </Link>
            ))}
          </div>
        </section>

        <section className="mt-12 grid gap-8 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-heading">A lab day</h2>
            <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-[var(--bg-surface)]">
              {p.lab_day.map(([time, what]) => (
                <li key={time} className="flex gap-4 px-4 py-2.5 text-sm">
                  <span className="w-28 shrink-0 font-mono text-[--text-muted]">{time}</span>
                  <span className="text-body">{what}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold text-heading">The certification bar</h2>
            <p className="mt-2 text-sm text-body">A certificate is issued only when the system confirms all seven:</p>
            <ol className="mt-3 space-y-2 text-body">
              {p.bar.map((b, i) => (
                <li key={b} className="flex gap-2">
                  <span className="font-mono text-sm text-[--text-muted]">{i + 1}.</span> {b}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-sm text-[--text-muted]">{p.grades}</p>
            <p className="mt-1 text-sm text-[--text-muted]">{p.agent_layer}</p>
            <p className="mt-3 text-sm">
              <Link href="/verify" className="font-semibold text-link underline">
                Check a certificate
              </Link>
            </p>
          </div>
        </section>

        <section className="mt-12" aria-labelledby="ladder">
          <h2 id="ladder" className="font-display text-2xl font-bold text-heading">What we promise, and what we do not</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {p.ladder.map((l, i) => (
              <div key={l.level} className={`rounded-2xl border p-5 ${i === p.ladder.length - 1 ? 'border-danger/30 bg-danger-soft/40' : 'border-line bg-[var(--bg-surface)]'}`}>
                <h3 className="font-display text-base font-bold text-heading">{l.level}</h3>
                <ul className="mt-2 space-y-1.5 text-sm text-body">
                  {l.items.map((x) => (
                    <li key={x} className="flex gap-2">
                      {i === p.ladder.length - 1 ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" /> : i === 0 ? <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[--text-muted]" />}
                      {x}
                    </li>
                  ))}
                </ul>
                {l.note && <p className="mt-3 text-xs text-[--text-muted]">{l.note}</p>}
              </div>
            ))}
          </div>
        </section>

        <section className="mt-12 max-w-3xl" aria-labelledby="faq">
          <h2 id="faq" className="font-display text-2xl font-bold text-heading">Questions</h2>
          <dl className="mt-4 divide-y divide-line">
            {p.faq.map((f) => (
              <div key={f.q} className="py-3">
                <dt className="font-semibold text-heading">{f.q}</dt>
                <dd className="mt-1 text-body">{f.a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-12 rounded-2xl border border-line bg-app-warm p-6 sm:flex sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-heading">Run the Fellowship at your college</h2>
            <p className="mt-1 text-body">Book a call; a College Advisor takes you through the set-up step by step.</p>
          </div>
          <Link href="/fellowship/colleges" className="btn btn-primary mt-4 px-5 focus-ring sm:mt-0">
            Book a call
          </Link>
        </section>
      </main>
      <Footer />
    </>
  );
}

export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await fetch(`${serverApiBase()}/fellowship/public`, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`fellowship public API ${r.status}`);
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=86400');
    return { props: { p: await r.json() } };
  } finally {
    clearTimeout(timer);
  }
};

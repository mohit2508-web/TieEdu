import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Footer } from '@/components/layout/Footer';
import { AiqShell, aiqBtn, aiqCard, aiqEyebrow } from '@/components/aiq/AiqUi';
import { AiqApiError, HallOfFame, aiqHallOfFame } from '@/lib/aiqApi';

/** AIQ India 2026 Hall of Fame (AIQ_NEXT_LEVEL_PLAN.md §4.6). Fills in once results are published. */

const AWARD: Record<string, string> = { champion: 'Champion', runner_up_1: '1st Runner-up', runner_up_2: '2nd Runner-up', finalist: 'Grand Finalist' };
const ORDER = ['champion', 'runner_up_1', 'runner_up_2', 'finalist'];

export default function AiqHallOfFame() {
  const [h, setH] = useState<HallOfFame | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'wait' | 'error'>('loading');
  const [track, setTrack] = useState('college');

  useEffect(() => {
    aiqHallOfFame()
      .then((x) => { setH(x); setState('ready'); })
      .catch((e) => setState(e instanceof AiqApiError && e.code === 'not_published' ? 'wait' : 'error'));
  }, []);

  const t = h?.tracks.find((x) => x.track === track);
  const awards = (t?.awards || []).slice().sort((a, b) => ORDER.indexOf(a.award) - ORDER.indexOf(b.award));

  return (
    <>
      <Head>
        <title>Hall of Fame — AIQ India 2026 | TiEEdu</title>
        <meta name="description" content="AIQ India 2026 Hall of Fame: the national champions, runners-up and finalists of India's national AI quiz for students, the state toppers and the most AI-ready campuses." />
        <link rel="canonical" href="https://tieedu.in/aiq/hall-of-fame" />
        <meta property="og:image" content="https://tieedu.in/aiq/og-card.png" />
        <meta name="theme-color" content="#0B0D14" />
      </Head>
      <AiqShell>
        <div className="mx-auto max-w-5xl px-4 pb-20 pt-10 sm:px-6">
          <Link href="/aiq" className="text-sm font-semibold text-[#A3A8B8] hover:text-[#F5F3EE]">← AIQ India 2026</Link>
          <p className={`${aiqEyebrow} mt-6`}>Hall of Fame</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold sm:text-5xl">AIQ India 2026 winners</h1>

          {state === 'loading' && <div className={`${aiqCard} mt-8 h-64 animate-pulse`} />}
          {state === 'wait' && (
            <div className={`${aiqCard} mt-8 p-8 text-center`}>
              <p className="font-display text-2xl font-extrabold">The winners are crowned on 20 December</p>
              <p className="mt-2 text-[#C9CCD6]">Results are out at 3:30 pm and the Grand Finale decides the Champions live in the evening.</p>
              <Link href="/aiq" className={`${aiqBtn} mt-6`}>About AIQ</Link>
            </div>
          )}
          {state === 'error' && <p role="alert" className="mt-8 text-[#FFB59A]">Could not load the Hall of Fame. Please try again.</p>}

          {state === 'ready' && h && (
            <>
              <div className="mt-8 flex flex-wrap gap-2" role="tablist" aria-label="Track">
                {h.tracks.map((x) => (
                  <button key={x.track} type="button" role="tab" aria-selected={track === x.track} onClick={() => setTrack(x.track)}
                    className={`rounded-full px-4 py-1.5 text-sm font-semibold ${track === x.track ? 'bg-[#F84109] text-[#0B0D14]' : 'border border-white/20'}`}>{x.label}</button>
                ))}
              </div>

              <section className="mt-6" aria-labelledby="hof-awards">
                <h2 id="hof-awards" className="font-display text-2xl font-extrabold">Grand Finale</h2>
                {awards.length ? (
                  <ul className="mt-4 grid gap-3 md:grid-cols-3">
                    {awards.map((a, i) => (
                      <li key={`${a.name}-${i}`} className={`${aiqCard} p-5 ${a.award === 'champion' ? 'ring-2 ring-[#F2C14E] md:col-span-3' : ''}`}>
                        <p className={`text-sm font-bold uppercase tracking-wider ${a.award === 'champion' ? 'text-[#F2C14E]' : 'text-[#A3A8B8]'}`}>{AWARD[a.award] || a.award}</p>
                        <p className={`mt-1 font-display font-extrabold ${a.award === 'champion' ? 'text-4xl' : 'text-xl'}`}>{a.name}</p>
                        <p className="text-sm text-[#A3A8B8]">{a.institution} · {a.state}</p>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-3 text-[#C9CCD6]">The finale results appear here after the Grand Finale.</p>}
              </section>

              <div className="mt-10 grid gap-6 lg:grid-cols-2">
                <section className={`${aiqCard} p-6`} aria-labelledby="hof-top">
                  <h2 id="hof-top" className="font-display text-xl font-extrabold">Top 10 in India</h2>
                  <ol className="mt-3 divide-y divide-white/10">
                    {(t?.top10 || []).map((r) => (
                      <li key={r.rank} className="flex items-center gap-3 py-2">
                        <span className={`w-7 font-display font-extrabold ${r.rank <= 3 ? 'text-[#F2C14E]' : 'text-[#A3A8B8]'}`}>{r.rank}</span>
                        <span className="flex-1"><b>{r.name}</b><span className="text-sm text-[#A3A8B8]"> · {r.institution}</span></span>
                        <span className="tabular-nums">{r.score}</span>
                      </li>
                    ))}
                  </ol>
                </section>
                <section className={`${aiqCard} p-6`} aria-labelledby="hof-states">
                  <h2 id="hof-states" className="font-display text-xl font-extrabold">State toppers</h2>
                  {t?.state_toppers.length ? (
                    <ul className="mt-3 max-h-96 divide-y divide-white/10 overflow-auto">
                      {t.state_toppers.map((r, i) => (
                        <li key={`${r.state}-${i}`} className="flex items-center gap-3 py-2">
                          <span className="w-32 shrink-0 text-sm font-semibold text-[#F2C14E]">{r.state}</span>
                          <span className="flex-1"><b>{r.name}</b><span className="text-sm text-[#A3A8B8]"> · {r.institution}</span></span>
                          <span className="tabular-nums">{r.score}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="mt-3 text-[#C9CCD6]">No state toppers yet.</p>}
                </section>
              </div>

              <section className={`${aiqCard} mt-6 p-6`} aria-labelledby="hof-campus">
                <h2 id="hof-campus" className="font-display text-xl font-extrabold">Most AI-ready campuses</h2>
                <p className="mt-1 text-sm text-[#A3A8B8]">By average AIQ, all tracks, for schools and colleges with at least {h.campus_min_tested} students who took the test.</p>
                {h.campuses.length ? (
                  <ol className="mt-3 divide-y divide-white/10">
                    {h.campuses.map((c, i) => (
                      <li key={`${c.name}-${i}`} className="flex items-center gap-3 py-2">
                        <span className={`w-7 font-display font-extrabold ${i < 3 ? 'text-[#F2C14E]' : 'text-[#A3A8B8]'}`}>{i + 1}</span>
                        <span className="flex-1"><b>{c.name}</b>{c.city ? <span className="text-sm text-[#A3A8B8]"> · {c.city}</span> : null}</span>
                        <span className="tabular-nums text-sm text-[#C9CCD6]">avg {c.avg_aiq} · {c.tested.toLocaleString('en-IN')} students</span>
                      </li>
                    ))}
                  </ol>
                ) : <p className="mt-3 text-[#C9CCD6]">No campus has {h.campus_min_tested} students tested yet.</p>}
              </section>
            </>
          )}
        </div>
      </AiqShell>
      <Footer />
    </>
  );
}

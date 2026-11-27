import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Star } from 'lucide-react';
import { MISSIONS } from '@/lib/agentkit';
import { Tiko } from '@/components/playground/Tiko';
import { ClassLive, ClassStrip, useClassHome } from '@/components/playground/ClassBar';
import { UI, readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { getStars } from '@/lib/playground/progress';
import { cn } from '@/lib/cn';

/** /playground: the Agent Playground home (AGENTIC_PLAYGROUND_PLAN.md §3, phase 1). */
export default function PlaygroundHome() {
  const [lang, setLang] = useState<Lang>('en');
  const [stars, setStars] = useState<Record<string, number>>({});
  const { session, home } = useClassHome();
  useEffect(() => {
    setLang(readLang());
    setStars(getStars());
  }, [session]);
  // In a class, stars come from the server (scored there), merged with this device's.
  const merged = useMemo(() => {
    if (!home) return stars;
    const out = { ...stars };
    for (const [k, v] of Object.entries(home.stars)) out[k] = Math.max(out[k] || 0, v);
    return out;
  }, [stars, home]);
  const t = UI[lang];
  const explorer = useMemo(() => MISSIONS.filter((m) => m.band === 'explorer'), []);
  const nextUp = explorer.find((m) => !merged[m.id]) || explorer[0];
  const total = explorer.reduce((s, m) => s + (merged[m.id] || 0), 0);

  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };

  const soon = [
    { name: lang === 'hi' ? 'बिल्डर · कक्षा 6 से 8' : 'Builder · Class 6 to 8', text: lang === 'hi' ? 'स्कूल लाइब्रेरी में टूल, मेमोरी और AI दिमाग।' : 'Tools, memory and a toy AI brain in the school library.' },
    { name: lang === 'hi' ? 'मेकर · कक्षा 9 से 12' : 'Maker · Class 9 to 12', text: lang === 'hi' ? 'असली AI दिमाग, ज्ञान और टेस्ट।' : 'A real AI brain, knowledge and testing.' },
    { name: lang === 'hi' ? 'प्रो · कॉलेज' : 'Pro · College', text: lang === 'hi' ? '9 ट्रैक के 90 एजेंट, Pro Studio में।' : '90 agents across 9 tracks, in Pro Studio.' },
  ];

  return (
    <>
      <Head>
        <title>Agent Playground for Kids | TiEEdu</title>
        <meta name="description" content="Kids from class 3 learn to build AI agents with drag-and-drop blocks. Teach Tiko the robot to help at home, in English and Hindi." />
      </Head>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6">
        <ClassLive home={home} lang={lang} />
        <ClassStrip session={session} home={home} lang={lang} />
        <section className="grid items-center gap-6 rounded-3xl border border-line bg-card p-6 sm:grid-cols-[auto_1fr] sm:p-8">
          <div className="mx-auto">
            <Tiko size={176} mood="idle" tool="none" title="Tiko the tiffin robot" />
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-signal-soft px-3 py-1 text-xs font-bold uppercase tracking-wide text-signal-ink">{t.explorer}</span>
              <button type="button" onClick={toggle} className="rounded-full border border-line px-3 py-1 text-xs font-bold text-heading hover:bg-surface-hover">
                {t.language}
              </button>
            </div>
            <h1 className="text-3xl font-extrabold leading-tight text-heading sm:text-4xl">{t.playground}</h1>
            <p className="max-w-2xl text-body-md text-body">{t.tagline}</p>
            <div className="flex flex-wrap items-center gap-3">
              <Link href={`/playground/m/${nextUp.id}`} className="rounded-xl bg-signal px-5 py-2.5 font-bold text-on-primary shadow-[0_2px_0_rgb(var(--rgb-signal-hover))]">
                {total ? t.continue : t.start} →
              </Link>
              {total > 0 && (
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-heading">
                  <Star className="h-4 w-4 fill-signal text-signal-hover" aria-hidden /> {total} / {explorer.length * 3}
                </span>
              )}
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-3" aria-labelledby="pg-missions">
          <h2 id="pg-missions" className="text-xl font-extrabold text-heading">
            {t.missions}
          </h2>
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {explorer.map((m, i) => {
              const got = merged[m.id] || 0;
              return (
                <li key={m.id}>
                  <Link href={`/playground/m/${m.id}`} className={cn('flex h-full flex-col gap-2 rounded-2xl border bg-card p-4 transition hover:-translate-y-0.5 hover:shadow-md', m.id === nextUp.id ? 'border-signal' : 'border-line')}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="grid h-8 w-8 place-items-center rounded-full bg-heading text-sm font-extrabold text-card">{i + 1}</span>
                      <span className="rounded-full bg-secondary-soft px-2.5 py-1 text-xs font-bold text-heading">
                        {t.concept}: {m.concept?.[lang]}
                      </span>
                    </div>
                    <h3 className="text-lg font-extrabold text-heading">{lang === 'hi' && m.hi ? m.hi.title : m.title}</h3>
                    <p className="text-sm text-body">{lang === 'hi' && m.hi ? m.hi.pitch : m.pitch}</p>
                    <div className="mt-auto flex items-center justify-between pt-1">
                      <span className="flex gap-0.5" aria-label={`${got} ${t.stars}`}>
                        {[1, 2, 3].map((s) => (
                          <Star key={s} className={cn('h-5 w-5', s <= got ? 'fill-signal text-signal-hover' : 'text-line')} aria-hidden />
                        ))}
                      </span>
                      <span className="text-sm font-bold text-link">{got ? t.replay : t.start} →</span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="grid gap-3 sm:grid-cols-3" aria-label="Coming next">
          {soon.map((s) => (
            <div key={s.name} className="rounded-2xl border border-dashed border-line bg-app-warm p-4">
              <p className="text-sm font-extrabold text-heading">{s.name}</p>
              <p className="text-sm text-muted">{s.text}</p>
              <p className="mt-1 text-xs font-bold uppercase tracking-wide text-muted">{lang === 'hi' ? 'जल्द आ रहा है' : 'Coming soon'}</p>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

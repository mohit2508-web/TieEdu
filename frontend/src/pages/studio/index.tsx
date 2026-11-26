import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { CheckCircle2, CircleDashed } from 'lucide-react';
import { LABS, type Lab } from '@/lib/agentkit';
import { fetchPublishedLabs } from '@/lib/studio/labsApi';
import { loadLevels, type LevelState } from '@/lib/studio/runtime';
import { cn } from '@/lib/cn';

const TRACKS = ['Full Stack', 'Data Science', 'CSF', 'BI', 'Cloud', 'Gaming', 'Robotics', 'AIML', 'CSE Honours'];

/** /studio: Pro Studio home (AGENTIC_PLAYGROUND_PLAN.md §5, phase 2). */
export default function StudioHome() {
  const [labs, setLabs] = useState<Lab[]>(LABS);
  const [levels, setLevels] = useState<Record<string, LevelState>>({});
  useEffect(() => {
    let live = true;
    fetchPublishedLabs().then((extra) => live && extra.length && setLabs([...LABS, ...extra]));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => setLevels(Object.fromEntries(labs.map((l) => [l.id, loadLevels(l.id)]))), [labs]);

  return (
    <>
      <Head>
        <title>Pro Studio: Build AI Agents | TiEEdu</title>
        <meta name="description" content="Build real AI agents with tools, knowledge and SQL. Test them on hidden questions, safety cases and a cost cap. Export to Python or TypeScript." />
      </Head>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6">
        <section className="flex flex-col gap-3 rounded-3xl bg-hero p-6 text-hero-on sm:p-8">
          <p className="text-xs font-bold uppercase tracking-wide text-hero-muted">Pro Studio · College and professionals</p>
          <h1 className="text-3xl font-extrabold leading-tight text-hero-on sm:text-4xl">Build agents that work, stay safe and cost little</h1>
          <p className="max-w-2xl text-body-md text-hero-muted">Each lab gives you a brief, a sandbox with real data, and test cases. Write the instructions, choose the tools and model, try it, then check it: L1 on public questions, L2 on hidden questions, safety and cost. Export the agent as Python or TypeScript when it passes.</p>
        </section>

        <section className="flex flex-col gap-6" aria-labelledby="st-labs">
          <h2 id="st-labs" className="text-xl font-extrabold text-heading">
            Labs
          </h2>
          {[...new Set(labs.map((l) => l.track))].map((track) => (
            <div key={track} className="flex flex-col gap-3">
              <h3 className="text-sm font-bold uppercase tracking-wide text-muted">{track}</h3>
              <ul className="grid gap-3 md:grid-cols-2">
                {labs.filter((l) => l.track === track).map((lab) => {
                  const lv = levels[lab.id] || {};
                  return (
                    <li key={lab.id}>
                      <Link href={`/studio/lab/${lab.id}`} className="flex h-full flex-col gap-2 rounded-2xl border border-line bg-card p-5 transition hover:-translate-y-0.5 hover:shadow-md">
                        <h4 className="text-lg font-extrabold text-heading">{lab.title}</h4>
                        <p className="text-sm text-body">{lab.pitch}</p>
                        <p className="text-xs text-muted">Tools: {lab.tools.join(', ')}</p>
                        <div className="mt-auto flex gap-2 pt-2">
                          {(['L1', 'L2'] as const).map((l) => (
                            <span key={l} className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold', lv[l]?.passed ? 'bg-success text-white' : 'bg-surface-hover text-muted')}>
                              {lv[l]?.passed ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <CircleDashed className="h-3.5 w-3.5" aria-hidden />} {l}
                            </span>
                          ))}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>

        <section className="rounded-2xl border border-dashed border-line bg-app-warm p-5" aria-label="Coming next">
          <p className="text-sm font-extrabold text-heading">{labs.length} of 90 labs are live. The rest of the 9 tracks are on the way</p>
          <p className="mt-1 text-sm text-muted">{TRACKS.join(' · ')}</p>
        </section>
      </div>
    </>
  );
}

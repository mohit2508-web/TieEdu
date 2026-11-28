import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { CheckCircle2, CircleDashed, Code2, Plus, Trash2 } from 'lucide-react';
import { LABS, type Lab } from '@/lib/agentkit';
import { fetchPublishedLabs } from '@/lib/studio/labsApi';
import { deleteOpenAgent, listOpenAgents, syncOpenAgents, type OpenAgent } from '@/lib/studio/openAgents';
import { useAuth } from '@/context/AuthContext';
import { loadLevels, type LevelState } from '@/lib/studio/runtime';
import { cn } from '@/lib/cn';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { serif } from '@/lib/agentlab/fonts';

const TRACKS = ['Full Stack', 'Data Science', 'CSF', 'BI', 'Cloud', 'Gaming', 'Robotics', 'AIML', 'CSE Honours'];

/** /studio: Pro Studio home (AGENTIC_PLAYGROUND_PLAN.md §5, phase 2). */
/** One cover colour per Pro track (cream text passes 4.5:1 on each). */
const TRACK_COLORS: Record<string, string> = { AIML: '#0F4C45', BI: '#2C3A85', 'Full Stack': '#B5482A', 'Data Science': '#8A5A10', 'CSE Honours': '#6A2C55' };
const trackColor = (t: string) => TRACK_COLORS[t] || '#4F6B55';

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
  const { user, loading } = useAuth();
  const [mine, setMine] = useState<OpenAgent[]>([]);
  const [confirm, setConfirm] = useState<OpenAgent | null>(null);
  useEffect(() => setMine(listOpenAgents()), []);
  useEffect(() => {
    if (loading || !user) return;
    void syncOpenAgents().then(() => setMine(listOpenAgents()));
  }, [loading, user]);

  return (
    <div className={cn(serif.variable, 'al-light al-paper min-h-[100dvh] pb-24 md:pb-0')}>
      <Head>
        <title>Pro Studio: Build AI Agents | TiEEdu</title>
        <meta name="description" content="Build real AI agents with tools, knowledge and SQL. Test them on hidden questions, safety cases and a cost cap. Export to Python or TypeScript." />
      </Head>
      <AgentLabBar variant="store" label="Pro Studio" />
      <div id="al-main" tabIndex={-1} className="outline-none" />
      <main className="mx-auto flex w-full max-w-[1280px] flex-col px-4 pb-24 text-[#1C1712] sm:px-8">
        {/* editorial hero */}
        <section className="flex flex-wrap items-end gap-10 border-b border-[#E6DDCF] py-12 sm:py-16">
          <div className="flex min-w-0 flex-[2_1_520px] flex-col gap-6">
            <span className="text-[13px] font-semibold uppercase tracking-[2px] text-[#776A5C]">Pro Studio · College and professionals</span>
            <h1 className="al-serif text-[48px] leading-[.98] tracking-[-1px] text-[#1C1712] sm:text-[72px]">
              Build agents that <i className="text-[#B5482A]">work, stay safe and cost little.</i>
            </h1>
            <p className="max-w-2xl text-lg leading-relaxed text-[#4A4037]">Each lab gives you a brief, a sandbox with real data and test cases. Write the instructions, choose the tools and model, try it, then check it: L1 on public questions, L2 on hidden questions, safety and cost. Export it as Python or TypeScript when it passes.</p>
            <div className="flex flex-wrap items-center gap-4">
              {labs[0] && (
                <Link href={`/studio/lab/${labs[0].id}`} className="rounded-full bg-[#1C1712] px-7 py-4 font-semibold text-[#FAF6EF] hover:bg-[#3A2F25]">
                  Start with {labs[0].title}
                </Link>
              )}
              <Link href="/studio/new" className="rounded-full border border-[#1C1712] px-7 py-4 font-semibold text-[#1C1712] hover:bg-[#1C1712]/5">
                Build your own agent
              </Link>
            </div>
          </div>
          <dl className="grid flex-[1_1_280px] grid-cols-3 border-y border-[#E6DDCF]">
            <div className="py-5">
              <dt className="text-[13px] text-[#776A5C]">Labs live</dt>
              <dd className="al-serif mt-1 text-[44px] leading-none">{labs.length}</dd>
            </div>
            <div className="border-l border-[#E6DDCF] py-5 pl-5">
              <dt className="text-[13px] text-[#776A5C]">L2 passed</dt>
              <dd className="al-serif mt-1 text-[44px] leading-none">{labs.filter((l) => levels[l.id]?.L2?.passed).length}</dd>
            </div>
            <div className="border-l border-[#E6DDCF] py-5 pl-5">
              <dt className="text-[13px] text-[#776A5C]">Tracks</dt>
              <dd className="al-serif mt-1 text-[44px] leading-none">{TRACKS.length}</dd>
            </div>
          </dl>
        </section>

        {/* my agents */}
        <section id="my-agents" className="flex scroll-mt-24 flex-col gap-6 border-b border-[#E6DDCF] py-14" aria-labelledby="st-mine">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="st-mine" className="al-serif text-[44px] leading-none text-[#1C1712]">
              My agents
            </h2>
            <Link href="/agent-store" className="al-u text-[15px] text-[#1C1712]">
              Passed L2? Sell it in the Agent Store
            </Link>
          </div>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <li>
              <Link href="/studio/new" className="flex h-full min-h-[150px] flex-col justify-between gap-6 rounded-[24px] bg-[#1C1712] p-6 text-[#FAF6EF] transition hover:-translate-y-0.5">
                <Plus className="h-8 w-8" strokeWidth={1.6} aria-hidden />
                <span>
                  <span className="al-serif block text-[30px] leading-none">New agent</span>
                  <span className="mt-1 block text-sm text-[#D9CFC0]">Your own tools, data and prompt</span>
                </span>
              </Link>
            </li>
            {mine.map((a) => (
              <li key={a.id} className="group relative">
                <Link href={`/studio/lab/${a.id}`} className="al-item flex h-full min-h-[150px] flex-col justify-end gap-1 rounded-[24px] border border-[#E6DDCF] bg-[#FFFFFF] p-6">
                  <span className="al-title al-serif truncate text-[28px] leading-none text-[#1C1712]">{a.name}</span>
                  <span className="text-sm text-[#776A5C]">{a.world === 'blank' ? 'Blank agent' : a.world}</span>
                </Link>
                <button type="button" onClick={() => setConfirm(a)} className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full text-[#776A5C] hover:bg-[#F6E3D8] hover:text-[#9A3412]" aria-label={`Delete ${a.name}`}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
        {confirm && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-[#1C1712]/40 p-4" role="dialog" aria-modal="true" aria-labelledby="st-del">
            <div className="flex w-full max-w-sm flex-col gap-4 rounded-[28px] bg-[#FAF6EF] p-7 shadow-xl">
              <p id="st-del" className="font-semibold text-[#1C1712]">
                Delete &quot;{confirm.name}&quot;? Its saved versions go too. This cannot be undone.
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" autoFocus onClick={() => setConfirm(null)} className="rounded-full border border-[#1C1712] px-5 py-2.5 font-semibold text-[#1C1712]">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const c = confirm;
                    setConfirm(null);
                    void deleteOpenAgent(c.id, !!user).then(() => setMine(listOpenAgents()));
                  }}
                  className="rounded-full bg-[#9A3412] px-5 py-2.5 font-semibold text-white"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}

        {/* labs by track */}
        <section className="flex flex-col gap-12 py-14" aria-labelledby="st-labs">
          <h2 id="st-labs" className="al-serif text-[44px] leading-none text-[#1C1712] sm:text-[52px]">
            Labs
          </h2>
          {[...new Set(labs.map((l) => l.track))].map((track) => (
            <div key={track} className="flex flex-col gap-5">
              <h3 className="flex items-center gap-3 text-[13px] font-semibold uppercase tracking-[2px] text-[#776A5C]">
                <span className="h-3 w-3 rounded-full" style={{ background: trackColor(track) }} aria-hidden /> {track}
              </h3>
              <ul className="grid gap-6 md:grid-cols-2">
                {labs.filter((l) => l.track === track).map((lab) => {
                  const lv = levels[lab.id] || {};
                  return (
                    <li key={lab.id}>
                      <Link href={`/studio/lab/${lab.id}`} className="al-item flex h-full flex-col overflow-hidden rounded-[24px] border border-[#E6DDCF] bg-[#FFFFFF]">
                        <span className="al-cover flex h-24 items-end justify-between px-6 pb-4 text-[#FAF6EF]" style={{ background: trackColor(track) }}>
                          <span className="text-xs font-semibold uppercase tracking-[1.5px] opacity-90">{track}</span>
                          <Code2 className="h-8 w-8" strokeWidth={1.2} aria-hidden />
                        </span>
                        <span className="flex flex-1 flex-col gap-2 p-6">
                          <h4 className="al-title al-serif text-[30px] leading-[1.05] text-[#1C1712]">{lab.title}</h4>
                          <p className="text-[15px] leading-relaxed text-[#4A4037]">{lab.pitch}</p>
                          <p className="font-mono text-xs text-[#776A5C]">{lab.tools.join(' · ')}</p>
                          <span className="mt-auto flex gap-2 pt-3">
                            {(['L1', 'L2'] as const).map((l) => (
                              <span key={l} className={cn('inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold', lv[l]?.passed ? 'bg-[#DCEBE6] text-[#0F4C45]' : 'bg-[#F4EEE3] text-[#776A5C]')}>
                                {lv[l]?.passed ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <CircleDashed className="h-3.5 w-3.5" aria-hidden />} {l} {lv[l]?.passed ? 'passed' : ''}
                              </span>
                            ))}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>

        <section className="rounded-[28px] border border-[#DCD1C0] p-8" aria-label="Coming next">
          <p className="al-serif text-[30px] leading-tight text-[#1C1712]">{labs.length} of 90 labs are live.</p>
          <p className="mt-2 text-[15px] text-[#5C5046]">The rest of the 9 tracks are on the way: {TRACKS.join(' · ')}.</p>
        </section>
      </main>
    </div>
  );
}

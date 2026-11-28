import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { CheckCircle2, CircleDashed, Plus, Trash2 } from 'lucide-react';
import { LABS, type Lab } from '@/lib/agentkit';
import { fetchPublishedLabs } from '@/lib/studio/labsApi';
import { deleteOpenAgent, listOpenAgents, syncOpenAgents, type OpenAgent } from '@/lib/studio/openAgents';
import { useAuth } from '@/context/AuthContext';
import { loadLevels, type LevelState } from '@/lib/studio/runtime';
import { cn } from '@/lib/cn';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';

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
  const { user, loading } = useAuth();
  const [mine, setMine] = useState<OpenAgent[]>([]);
  const [confirm, setConfirm] = useState<OpenAgent | null>(null);
  useEffect(() => setMine(listOpenAgents()), []);
  useEffect(() => {
    if (loading || !user) return;
    void syncOpenAgents().then(() => setMine(listOpenAgents()));
  }, [loading, user]);

  return (
    <div className="al-light min-h-[100dvh] bg-[#FAF6EF] pb-24 md:pb-0">
      <Head>
        <title>Pro Studio: Build AI Agents | TiEEdu</title>
        <meta name="description" content="Build real AI agents with tools, knowledge and SQL. Test them on hidden questions, safety cases and a cost cap. Export to Python or TypeScript." />
      </Head>
      <AgentLabBar variant="store" label="Pro Studio" />
      <div id="al-main" tabIndex={-1} className="outline-none" />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6">
        <section className="flex flex-col gap-3 rounded-3xl bg-hero p-6 text-hero-on sm:p-8">
          <p className="text-xs font-bold uppercase tracking-wide text-hero-muted">Pro Studio · College and professionals</p>
          <h1 className="text-3xl font-extrabold leading-tight text-hero-on sm:text-4xl">Build agents that work, stay safe and cost little</h1>
          <p className="max-w-2xl text-body-md text-hero-muted">Each lab gives you a brief, a sandbox with real data, and test cases. Write the instructions, choose the tools and model, try it, then check it: L1 on public questions, L2 on hidden questions, safety and cost. Export the agent as Python or TypeScript when it passes.</p>
          <Link href="/agent-store" className="mt-1 self-start rounded-xl bg-hero-on/10 px-4 py-2 text-sm font-bold text-hero-on hover:bg-hero-on/20">
            Passed L2? Sell it in the Agent Store →
          </Link>
        </section>

        <section id="my-agents" className="flex scroll-mt-24 flex-col gap-3" aria-labelledby="st-mine">
          <h2 id="st-mine" className="text-xl font-extrabold text-heading">
            My agents
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <li>
              <Link href="/studio/new" className="flex h-full min-h-[120px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-heading p-5 text-center text-card transition hover:-translate-y-0.5">
                <Plus className="h-8 w-8" strokeWidth={3} aria-hidden />
                <span className="text-lg font-extrabold">New agent</span>
                <span className="text-xs opacity-80">Your own tools, data and prompt</span>
              </Link>
            </li>
            {mine.map((a) => (
              <li key={a.id} className="group relative">
                <Link href={`/studio/lab/${a.id}`} className="flex h-full flex-col gap-1 rounded-2xl border border-line bg-card p-5 transition hover:-translate-y-0.5 hover:shadow-md">
                  <span className="truncate text-lg font-extrabold text-heading">{a.name}</span>
                  <span className="text-xs text-muted">{a.world === 'blank' ? 'Blank agent' : a.world}</span>
                </Link>
                <button type="button" onClick={() => setConfirm(a)} className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-surface-hover hover:text-danger" aria-label={`Delete ${a.name}`}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
        {confirm && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-heading/40 p-4" role="dialog" aria-modal="true" aria-labelledby="st-del">
            <div className="flex w-full max-w-sm flex-col gap-4 rounded-2xl bg-card p-6 shadow-xl">
              <p id="st-del" className="font-semibold text-heading">
                Delete &quot;{confirm.name}&quot;? Its saved versions go too. This cannot be undone.
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" autoFocus onClick={() => setConfirm(null)} className="rounded-xl border border-line px-4 py-2 font-semibold text-heading">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const c = confirm;
                    setConfirm(null);
                    void deleteOpenAgent(c.id, !!user).then(() => setMine(listOpenAgents()));
                  }}
                  className="rounded-xl bg-danger px-4 py-2 font-bold text-white"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}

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
    </div>
  );
}

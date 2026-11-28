import React, { useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowLeft, Check, Sparkles } from 'lucide-react';
import { OPEN_WORLDS } from '@/lib/agentkit';
import { createOpenAgent } from '@/lib/studio/openAgents';
import { cn } from '@/lib/cn';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';

/** /studio/new: a Pro agent of your own, no lab (plan §17, phase B part 2). */

const ICON: Record<string, string> = { blank: '✨', knowledge: '📚', kirana: '🛒', dataset: '📊', tracker: '🐞', repo: '🔀', reviews: '⭐', tutor: '🎓', codebase: '🧑‍💻' };

export default function NewStudioAgent() {
  const router = useRouter();
  const [world, setWorld] = useState('blank');
  const [name, setName] = useState('');
  const nameBox = useRef<HTMLInputElement>(null);
  // The draft survives the page being mounted again (the site shell can remount pages as sign-in loads).
  useEffect(() => {
    try {
      const d = JSON.parse(sessionStorage.getItem('tieedu.studio.newagent') || 'null');
      if (d) {
        setWorld(d.world || 'blank');
        setName(d.name || '');
        if (nameBox.current && !nameBox.current.value) nameBox.current.value = d.name || '';
      }
    } catch {
      /* no draft */
    }
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem('tieedu.studio.newagent', JSON.stringify({ world, name }));
    } catch {
      /* storage off */
    }
  }, [world, name]);
  return (
    <div className="al-light min-h-[100dvh] bg-[#FAF6EF] pb-24 md:pb-0">
      <Head>
        <title>New agent | Pro Studio | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AgentLabBar variant="store" label="Pro Studio" />
      <div id="al-main" tabIndex={-1} className="outline-none" />
      <form
        className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6"
        onSubmit={(e) => {
          e.preventDefault();
          const typed = (e.currentTarget as HTMLFormElement).querySelector<HTMLInputElement>('#st-new-name')?.value.trim() || name;
          const a = createOpenAgent(world, typed || 'My agent');
          try {
            sessionStorage.removeItem('tieedu.studio.newagent');
          } catch {
            /* storage off */
          }
          void router.push(`/studio/lab/${a.id}`);
        }}
      >
        <Link href="/studio" className="inline-flex items-center gap-1 self-start text-sm font-semibold text-link">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Pro Studio
        </Link>
        <header>
          <h1 className="text-3xl font-extrabold text-heading sm:text-4xl">New agent</h1>
          <p className="max-w-2xl text-body">Build your own agent with no brief and no tests. Start blank and bring your own tools and documents, or start in one of the Studio worlds and use its tools and data.</p>
        </header>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-lg font-extrabold text-heading">Where does it start?</legend>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {OPEN_WORLDS.map((w) => {
              const on = world === w.sandbox.id;
              return (
                <label key={w.sandbox.id} className={cn('relative flex cursor-pointer flex-col gap-1 rounded-2xl border-2 bg-card p-4 transition hover:-translate-y-0.5', on ? 'border-signal' : 'border-line', w.sandbox.id === 'blank' && 'sm:col-span-2 lg:col-span-1')}>
                  <input type="radio" name="world" value={w.sandbox.id} checked={on} onChange={() => setWorld(w.sandbox.id)} className="sr-only" />
                  <span className="text-3xl" aria-hidden>
                    {ICON[w.sandbox.id] || '🧩'}
                  </span>
                  <span className="font-extrabold text-heading">{w.sandbox.id === 'blank' ? 'Blank agent' : w.sandbox.title}</span>
                  <span className="text-sm text-body">{w.blurb}</span>
                  {on && (
                    <span className="absolute right-3 top-3 grid h-7 w-7 place-items-center rounded-full bg-signal text-on-primary">
                      <Check className="h-4 w-4" aria-hidden />
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>
        <label className="flex max-w-xl flex-col gap-1.5">
          <span className="text-lg font-extrabold text-heading">Name</span>
          <input ref={nameBox} id="st-new-name" name="agent-name" defaultValue="" onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Support triage bot" autoComplete="off" className="rounded-xl border-2 border-line bg-card px-4 py-2.5 text-lg font-bold text-heading focus:border-signal" />
        </label>
        <button type="submit" className="inline-flex items-center gap-2 self-start rounded-xl bg-signal px-6 py-3 text-lg font-extrabold text-on-primary shadow-[0_3px_0_rgb(var(--rgb-signal-hover))]">
          <Sparkles className="h-5 w-5" aria-hidden /> Create agent
        </button>
      </form>
    </div>
  );
}

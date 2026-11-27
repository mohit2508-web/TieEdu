import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { BadgeCheck, Handshake, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { STORE_CATEGORIES } from '@/lib/agentkit';
import { listListings, type StoreListing } from '@/lib/agentStore';
import { StoreCard } from '@/components/agentStore/StoreCard';
import { cn } from '@/lib/cn';

/** /agent-store: tested agents built by TiEEdu learners, for companies (plan §17, phase E). */

const KINDS = [
  { id: '', label: 'All makers' },
  { id: 'pro', label: 'Professionals' },
  { id: 'kid', label: 'Young makers' },
];

const STEPS = [
  { icon: Search, title: 'Find an agent', text: 'Every agent here passed TiEEdu’s tests, and a person checked it before it was listed.' },
  { icon: Handshake, title: 'Request it', text: 'Tell us what your business needs. TiEEdu replies within two working days with a quote.' },
  { icon: ShieldCheck, title: 'We set it up', text: 'TiEEdu handles the contract, sets the agent up for you, and pays its maker.' },
];

export default function AgentStore() {
  const [category, setCategory] = useState('');
  const [kind, setKind] = useState('');
  const [q, setQ] = useState('');
  const [items, setItems] = useState<StoreListing[] | null>(null);
  useEffect(() => {
    let live = true;
    const h = setTimeout(() => {
      listListings({ category, kind, q: q.trim() || undefined })
        .then((x) => live && setItems(x))
        .catch(() => live && setItems([]));
    }, q ? 250 : 0);
    return () => {
      live = false;
      clearTimeout(h);
    };
  }, [category, kind, q]);

  return (
    <>
      <Head>
        <title>Agent Store | AI agents built and tested by learners | TiEEdu</title>
        <meta name="description" content="Tested AI agents built by TiEEdu learners, from support desks to data reports. Request one and TiEEdu sets it up for your business." />
      </Head>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-6 sm:px-6 sm:py-10">
        <section className="as-hero relative overflow-hidden rounded-[32px] px-6 py-10 sm:px-10 sm:py-14">
          <div className="relative z-10 flex max-w-3xl flex-col gap-4">
            <p className="inline-flex items-center gap-1.5 self-start rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
              <Sparkles className="h-3.5 w-3.5" aria-hidden /> TiEEdu Agent Store
            </p>
            <h1 className="text-4xl font-extrabold leading-[1.1] text-white sm:text-5xl">AI agents for your business, built by India’s learners</h1>
            <p className="max-w-2xl text-lg text-white/90">Each agent passed TiEEdu’s tests before it was listed. Pick one, tell us what you need, and we handle the rest.</p>
            <div className="mt-2 flex flex-wrap gap-3 text-sm font-semibold text-white">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5">
                <BadgeCheck className="h-4 w-4" aria-hidden /> Tested on hidden questions
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5">
                <ShieldCheck className="h-4 w-4" aria-hidden /> Checked by a person
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5">
                <Handshake className="h-4 w-4" aria-hidden /> TiEEdu handles the deal
              </span>
            </div>
          </div>
          <span className="as-hero-orb" aria-hidden />
          <span className="pointer-events-none absolute bottom-4 right-8 hidden select-none text-[110px] leading-none opacity-90 lg:block" aria-hidden>
            🤖
          </span>
        </section>

        <section className="flex flex-col gap-5" aria-labelledby="as-shelf">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="as-shelf" className="text-2xl font-extrabold text-heading sm:text-3xl">
              Browse agents
            </h2>
            <label className="relative w-full sm:w-72">
              <span className="sr-only">Search agents</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search agents" className="w-full rounded-2xl border border-line bg-card py-2.5 pl-9 pr-3 text-heading" />
            </label>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
            <Chip on={!category} onClick={() => setCategory('')}>
              All
            </Chip>
            {STORE_CATEGORIES.map((c) => (
              <Chip key={c.id} on={category === c.id} onClick={() => setCategory(c.id)}>
                {c.emoji} {c.label}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap gap-1 self-start rounded-2xl bg-surface-hover p-1" role="group" aria-label="Maker">
            {KINDS.map((k) => (
              <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)} className={cn('rounded-xl px-3 py-1.5 text-sm font-bold', kind === k.id ? 'bg-card text-heading shadow-sm' : 'text-muted')}>
                {k.label}
              </button>
            ))}
          </div>
          {items === null ? (
            <p className="text-muted">Loading…</p>
          ) : items.length ? (
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {items.map((l) => (
                <li key={l.id}>
                  <StoreCard l={l} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-3xl border border-dashed border-line p-8 text-center text-body">{q || category || kind ? 'No agents match. Try another search or category.' : 'The first agents are being checked. Come back soon, or list yours.'}</p>
          )}
        </section>

        <section className="grid gap-4 sm:grid-cols-3" aria-label="How it works">
          {STEPS.map((s, i) => (
            <div key={s.title} className="flex flex-col gap-2 rounded-3xl border border-line bg-card p-6">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-signal/10 text-signal-hover">
                <s.icon className="h-5 w-5" aria-hidden />
              </span>
              <p className="text-xs font-bold text-muted">Step {i + 1}</p>
              <h3 className="text-lg font-extrabold text-heading">{s.title}</h3>
              <p className="text-sm text-body">{s.text}</p>
            </div>
          ))}
        </section>

        <section className="flex flex-col items-start gap-4 rounded-3xl border border-line bg-card p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="flex flex-col gap-1">
            <h2 className="text-2xl font-extrabold text-heading">Built an agent?</h2>
            <p className="text-body">Pass the L2 test in the Agent Studio, or publish one from the Playground, then list it here.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/studio" className="rounded-2xl bg-signal px-5 py-3 font-bold text-on-primary shadow-[0_3px_0_rgb(var(--rgb-signal-hover))]">
              Agent Studio
            </Link>
            <Link href="/playground" className="rounded-2xl border border-line px-5 py-3 font-bold text-heading">
              Playground
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cn('rounded-full border px-3.5 py-1.5 text-sm font-semibold transition', on ? 'border-heading bg-heading text-card' : 'border-line bg-card text-heading hover:border-heading/40')}>
      {children}
    </button>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowLeft, Check, Sparkles } from 'lucide-react';
import { AGENT_EMOJI, AGENT_TINTS, FREE_WORLDS, FREE_WORLD_TEXT, type AgentTint } from '@/lib/agentkit';
import { createAgent } from '@/lib/playground/agents';
import { readLang, type Lang } from '@/lib/playground/i18n';
import { WORLDS } from '@/lib/playground/art';
import { Tiko } from '@/components/playground/Tiko';
import { cn } from '@/lib/cn';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';

/** /playground/new: make your own agent: world, name, icon, colour (plan §17, phase B). */

const T = {
  en: {
    title: 'Make a new agent',
    sub: 'Pick a world for your agent to live in, give it a name and a look. You can build anything.',
    world: '1. Where does it live?',
    name: '2. What is it called?',
    look: '3. How does it look?',
    placeholder: 'My helper',
    create: 'Create and start building',
    back: 'Playground',
  },
  hi: {
    title: 'नया एजेंट बनाओ',
    sub: 'अपने एजेंट के लिए एक दुनिया चुनो, उसे नाम और रूप दो। तुम कुछ भी बना सकते हो।',
    world: '1. यह कहाँ रहेगा?',
    name: '2. इसका नाम क्या है?',
    look: '3. यह कैसा दिखेगा?',
    placeholder: 'मेरा सहायक',
    create: 'बनाओ और शुरू करो',
    back: 'प्लेग्राउंड',
  },
};

const DRAFT = 'tieedu.pg.newagent';

export default function NewAgent() {
  const router = useRouter();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [world, setWorld] = useState('home');
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState<string>('🤖');
  const [tint, setTint] = useState<AgentTint>('sky');
  const [error, setError] = useState('');
  const nameBox = useRef<HTMLInputElement>(null);
  // The draft survives the page being mounted again (the site shell can remount pages as sign-in loads).
  useEffect(() => {
    setLang(readLang());
    try {
      const d = JSON.parse(sessionStorage.getItem(DRAFT) || 'null');
      if (d) {
        setWorld(d.world || 'home');
        setEmoji(d.emoji || '🤖');
        setTint(d.tint || 'sky');
        setName(d.name || '');
        if (nameBox.current && !nameBox.current.value) nameBox.current.value = d.name || '';
      }
    } catch {
      /* no draft */
    }
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT, JSON.stringify({ world, emoji, tint, name }));
    } catch {
      /* storage off */
    }
  }, [world, emoji, tint, name]);

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    // Read the box itself: text typed before the page finished loading is not in state yet.
    const typed = (e.currentTarget as HTMLFormElement).querySelector<HTMLInputElement>('#pg-new-name')?.value.trim() || name;
    const made = createAgent({ name: typed || t.placeholder, emoji, tint, world });
    if ('error' in made) return setError(made.error);
    try {
      sessionStorage.removeItem(DRAFT);
    } catch {
      /* storage off */
    }
    void router.push(`/playground/a/${made.id}`);
  };

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-24 md:pb-0">
      <Head>
        <title>Make a new agent | Agent Playground | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AgentLabBar variant="play" lang={lang} />
      <div id="al-main" tabIndex={-1} className="outline-none" />
      <form onSubmit={create} className="pg2 mx-auto flex w-full max-w-4xl flex-col gap-7 px-4 py-8 sm:px-6">
        <Link href="/playground" className="inline-flex items-center gap-1 self-start text-sm font-semibold text-link">
          <ArrowLeft className="h-4 w-4" aria-hidden /> {t.back}
        </Link>
        <header className="flex items-center gap-4">
          <div className={cn('grid h-24 w-24 shrink-0 place-items-center rounded-3xl text-5xl shadow-sm transition-colors', `pg2-tint-${tint}`)} aria-hidden>
            {emoji}
          </div>
          <div>
            <h1 className="text-3xl font-extrabold text-heading sm:text-4xl">{t.title}</h1>
            <p className="text-body">{t.sub}</p>
          </div>
        </header>
        {error && (
          <p role="alert" className="rounded-xl bg-warning-soft p-3 text-sm font-semibold text-heading">
            {error}
          </p>
        )}

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-lg font-extrabold text-heading">{t.world}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {FREE_WORLDS.map((w) => {
              const info = WORLDS.find((x) => x.id === w.id);
              const on = world === w.id;
              return (
                <label key={w.id} className={cn('pg2-card relative flex cursor-pointer flex-col overflow-hidden rounded-3xl border-2 bg-card', on ? 'border-signal' : 'border-line')}>
                  <input type="radio" name="world" value={w.id} checked={on} onChange={() => setWorld(w.id)} className="sr-only" />
                  <span className={cn('pg2-art flex h-28 items-center justify-center gap-3 text-5xl', `pg2-tint-${info?.tint || 'sun'}`)} aria-hidden>
                    <span className="pg2-emoji">{info?.emoji || '🌍'}</span>
                    <Tiko size={80} mood="idle" tool="none" />
                  </span>
                  <span className="flex flex-col gap-1 p-4">
                    <span className="text-lg font-extrabold text-heading">{FREE_WORLD_TEXT[w.id].title[lang]}</span>
                    <span className="text-sm text-body">{FREE_WORLD_TEXT[w.id].blurb[lang]}</span>
                  </span>
                  {on && (
                    <span className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-signal text-on-primary">
                      <Check className="h-5 w-5" aria-hidden />
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>

        <label className="flex flex-col gap-2">
          <span className="text-lg font-extrabold text-heading">{t.name}</span>
          <input ref={nameBox} id="pg-new-name" name="agent-name" defaultValue="" onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={t.placeholder} autoComplete="off" className="rounded-2xl border-2 border-line bg-card px-4 py-3 text-lg font-bold text-heading focus:border-signal" />
        </label>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-lg font-extrabold text-heading">{t.look}</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Icon">
            {AGENT_EMOJI.map((e) => (
              <button key={e} type="button" role="radio" aria-checked={emoji === e} onClick={() => setEmoji(e)} className={cn('grid h-12 w-12 place-items-center rounded-2xl border-2 bg-card text-2xl transition hover:-translate-y-0.5', emoji === e ? 'border-signal' : 'border-line')}>
                <span aria-hidden>{e}</span>
                <span className="sr-only">{e}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
            {AGENT_TINTS.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={tint === c} aria-label={c} onClick={() => setTint(c)} className={cn('h-10 w-10 rounded-full border-2 transition hover:scale-110', `pg2-tint-${c}`, tint === c ? 'border-heading ring-2 ring-signal ring-offset-2' : 'border-line')} />
            ))}
          </div>
        </fieldset>

        <button type="submit" className="inline-flex items-center justify-center gap-2 self-start rounded-2xl bg-signal px-7 py-3.5 text-lg font-extrabold text-on-primary shadow-[0_4px_0_rgb(var(--rgb-signal-hover))] transition hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none">
          <Sparkles className="h-5 w-5" aria-hidden /> {t.create}
        </button>
      </form>
    </div>
  );
}

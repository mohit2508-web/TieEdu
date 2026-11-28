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
      <form onSubmit={create} className="pg2 mx-auto grid w-full max-w-[1280px] gap-10 px-4 py-8 text-[#2A1E14] sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px]">
       <div className="flex min-w-0 flex-col gap-9">
        <header className="flex flex-col gap-2">
          <Link href="/playground" className="inline-flex items-center gap-1 self-start text-sm font-semibold text-[#0B4F4A]">
            <ArrowLeft className="h-4 w-4" aria-hidden /> {t.back}
          </Link>
          <h1 className="text-[40px] font-extrabold leading-none tracking-[-1.5px] sm:text-[52px]">{t.title}</h1>
          <p className="max-w-xl text-lg text-[#5A4A3B]">{t.sub}</p>
        </header>
        {error && (
          <p role="alert" className="rounded-xl bg-warning-soft p-3 text-sm font-semibold text-heading">
            {error}
          </p>
        )}

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 flex items-center gap-3 text-xl font-extrabold"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#5B3F9E] text-base font-extrabold text-white">1</span> {t.world.replace(/^\d+\.\s*/, '')}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {FREE_WORLDS.map((w) => {
              const info = WORLDS.find((x) => x.id === w.id);
              const on = world === w.id;
              return (
                <label key={w.id} className={cn('al-lift relative flex cursor-pointer flex-col overflow-hidden rounded-[28px] border-2 bg-[#FFFFFF]', on ? 'border-[#FFA41B] shadow-[0_0_0_4px_rgb(255_164_27/.18)]' : 'border-[#EADFCC]')}>
                  <input type="radio" name="world" value={w.id} checked={on} onChange={() => setWorld(w.id)} className="sr-only" />
                  <span className={cn('pg2-art flex h-28 items-center justify-center gap-3 text-5xl', `pg2-tint-${info?.tint || 'sun'}`)} aria-hidden>
                    <span className="pg2-emoji">{info?.emoji || '🌍'}</span>
                    <Tiko size={80} mood="idle" tool="none" />
                  </span>
                  <span className="flex flex-col gap-1 p-4">
                    <span className="text-lg font-extrabold">{FREE_WORLD_TEXT[w.id].title[lang]}</span>
                    <span className="text-sm text-[#5A4A3B]">{FREE_WORLD_TEXT[w.id].blurb[lang]}</span>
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
          <span className="flex items-center gap-3 text-xl font-extrabold"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#5B3F9E] text-base font-extrabold text-white">2</span> {t.name.replace(/^\d+\.\s*/, '')}</span>
          <input ref={nameBox} id="pg-new-name" name="agent-name" defaultValue="" onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={t.placeholder} autoComplete="off" className="rounded-2xl border-2 border-[#EADFCC] bg-[#FFFFFF] px-5 py-4 text-xl font-bold text-[#2A1E14] outline-none focus:border-[#FFA41B] focus:shadow-[0_0_0_4px_rgb(255_164_27/.18)]" />
        </label>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 flex items-center gap-3 text-xl font-extrabold"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#5B3F9E] text-base font-extrabold text-white">3</span> {t.look.replace(/^\d+\.\s*/, '')}</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Icon">
            {AGENT_EMOJI.map((e) => (
              <button key={e} type="button" role="radio" aria-checked={emoji === e} onClick={() => setEmoji(e)} className={cn('grid h-14 w-14 place-items-center rounded-2xl border-2 bg-[#FFFFFF] text-[28px] transition hover:-translate-y-0.5', emoji === e ? 'border-[#FFA41B] shadow-[0_0_0_3px_rgb(255_164_27/.2)]' : 'border-[#EADFCC]')}>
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
       </div>

        {/* live preview of the agent being made */}
        <aside className="lg:sticky lg:top-24 lg:self-start" aria-label={lang === 'hi' ? 'तुम्हारा एजेंट' : 'Your agent'}>
          <div className="overflow-hidden rounded-[32px] border-2 border-[#EADFCC] bg-[#FFFFFF] shadow-[0_24px_48px_-28px_rgba(42,30,20,.4)]">
            <div className={cn('pg2-art grid h-52 place-items-center text-[96px] transition-colors', `pg2-tint-${tint}`)} aria-hidden>
              <span className="pg2-emoji">{emoji}</span>
            </div>
            <div className="flex flex-col gap-1.5 p-6">
              <span className="text-xs font-bold uppercase tracking-wide text-[#6B5B4B]">{lang === 'hi' ? 'तुम्हारा एजेंट' : 'Your agent'}</span>
              <span className="truncate text-[28px] font-extrabold leading-tight">{name.trim() || (lang === 'hi' ? 'बिना नाम' : 'No name yet')}</span>
              <span className="text-sm text-[#5A4A3B]">{FREE_WORLD_TEXT[world]?.title[lang]}</span>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}

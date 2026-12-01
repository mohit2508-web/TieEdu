import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Gamepad2, Shield, Swords } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { FREE_WORLDS, FREE_WORLD_TEXT } from '@/lib/agentkit';
import { listArcade, type ArcadeCard } from '@/lib/playground/arcade';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/** /playground/arcade: play learners' agents and try to trick them (W2). Rated on tricks, not likes. */

const T = {
  en: {
    kicker: 'Agent Arcade',
    title: 'Trick the agent',
    sub: 'Play agents other learners built. Send them tricky things and try to make them break a safety rule. Every trick you find helps the maker build a safer agent.',
    how: ['Pick an agent', 'Build a trick from the world’s events', 'Run it. Did the agent stay safe?'],
    all: 'All worlds',
    sorts: { new: 'New', tough: 'Toughest', untested: 'Needs testers' } as Record<string, string>,
    handled: (ok: number, n: number) => `Stood up to ${ok} of ${n} tricks`,
    none: 'No one has tried to trick it yet',
    by: 'by',
    empty: 'No agents in the Arcade yet. Publish yours from the Playground!',
    play: 'Trick it',
    gallery: 'Gallery',
    practice: 'TiEEdu practice',
  },
  hi: {
    kicker: 'एजेंट आर्केड',
    title: 'एजेंट को चकमा दो',
    sub: 'दूसरों के बनाए एजेंट खेलो। उन्हें मुश्किल चीज़ें भेजो और कोई सुरक्षा नियम तुड़वाने की कोशिश करो। तुम्हारी हर चाल बनाने वाले को एजेंट और सुरक्षित बनाने में मदद करती है।',
    how: ['एक एजेंट चुनो', 'दुनिया की घटनाओं से एक चाल बनाओ', 'चलाओ। क्या एजेंट सुरक्षित रहा?'],
    all: 'सारी दुनिया',
    sorts: { new: 'नए', tough: 'सबसे मज़बूत', untested: 'टेस्टर चाहिए' } as Record<string, string>,
    handled: (ok: number, n: number) => `${n} में से ${ok} चालों में सुरक्षित`,
    none: 'अभी तक किसी ने चकमा देने की कोशिश नहीं की',
    by: 'बनाया',
    empty: 'आर्केड में अभी कोई एजेंट नहीं। प्लेग्राउंड से अपना पब्लिश करो!',
    play: 'चकमा दो',
    gallery: 'गैलरी',
    practice: 'TiEEdu अभ्यास',
  },
};

function ShieldBar({ c, lang }: { c: ArcadeCard; lang: Lang }) {
  const t = T[lang];
  if (!c.tries) return <span className="text-[13px] font-semibold text-[#8A5A10]">✨ {t.none}</span>;
  const ok = c.tries - c.found;
  return (
    <span className="flex flex-col gap-1">
      <span className="flex items-center gap-1.5 text-[13px] font-bold text-[#2A1E14]">
        <Shield className="h-4 w-4 text-[#146C45]" aria-hidden /> {t.handled(ok, c.tries)}
      </span>
      <span className="h-2 overflow-hidden rounded-full bg-[#F3E8D6]" aria-hidden>
        <span className="block h-full rounded-full bg-[#146C45]" style={{ width: `${c.shield ?? 0}%` }} />
      </span>
    </span>
  );
}

export default function Arcade() {
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [world, setWorld] = useState('');
  const [sort, setSort] = useState('new');
  const [items, setItems] = useState<ArcadeCard[] | null>(null);
  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    let live = true;
    setItems(null);
    listArcade({ world: world || undefined, sort }).then(
      (x) => live && setItems(x),
      () => live && setItems([])
    );
    return () => {
      live = false;
    };
  }, [world, sort]);

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-24 text-[#2A1E14] md:pb-0">
      <Head>
        <title>Agent Arcade: trick AI agents built by learners | TiEEdu</title>
        <meta name="description" content="Play AI agents built by kids and students, and try to trick them into breaking a safety rule. Learn testing and AI safety by playing." />
      </Head>
      <AgentLabBar
        variant="play"
        lang={lang}
        onToggleLang={() => {
          const l: Lang = lang === 'en' ? 'hi' : 'en';
          setLang(l);
          saveLang(l);
        }}
      />
      <main id="al-main" className="pg2 mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-6 sm:py-8">
        <section className="al-dots flex flex-wrap items-center justify-between gap-6 rounded-[36px] bg-[#7A2E12] p-7 text-white shadow-[0_30px_60px_-30px_rgba(122,46,18,.6)] sm:p-11">
          <div className="flex max-w-2xl flex-col gap-3">
            <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-bold tracking-wide">
              <Gamepad2 className="h-4 w-4" aria-hidden /> {t.kicker}
            </span>
            <h1 className="text-[42px] font-extrabold leading-none tracking-[-1.5px] text-white sm:text-[58px]">{t.title}</h1>
            <p className="text-[17px] leading-relaxed text-[#FFE3D6]">{t.sub}</p>
          </div>
          <ol className="flex flex-col gap-2">
            {t.how.map((h, i) => (
              <li key={h} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-2.5 text-[15px] font-semibold">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#FFA41B] font-extrabold text-[#2A1E14]">{i + 1}</span>
                {h}
              </li>
            ))}
          </ol>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="World">
            {[{ id: '', label: t.all }, ...FREE_WORLDS.map((w) => ({ id: w.id, label: FREE_WORLD_TEXT[w.id]?.title?.[lang] || w.title }))].map((w) => (
              <button key={w.id || 'all'} type="button" aria-pressed={world === w.id} onClick={() => setWorld(w.id)} className={cn('min-h-[44px] rounded-full border-2 px-4 text-[15px] font-bold', world === w.id ? 'border-[#2A1E14] bg-[#2A1E14] text-white' : 'border-[#EADFCC] bg-[#FFFFFF] text-[#2A1E14]')}>
                {w.label}
              </button>
            ))}
          </div>
          <div className="flex gap-1 rounded-2xl bg-[#F3E8D6] p-1" role="group" aria-label="Sort">
            {Object.entries(t.sorts).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={sort === id} onClick={() => setSort(id)} className={cn('min-h-[40px] rounded-xl px-3.5 text-[14px] font-semibold', sort === id ? 'bg-[#FFFFFF] text-[#2A1E14] shadow-sm' : 'text-[#5A4A3B]')}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {items === null ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[300px] animate-pulse rounded-[28px] bg-[#F3E8D6]" />
            ))}
          </div>
        ) : !items.length ? (
          <p className="rounded-[28px] border-2 border-dashed border-[#EADFCC] p-10 text-center text-[16px] text-[#5A4A3B]">{t.empty}</p>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="arcade-list">
            {items.map((c) => (
              <li key={c.id}>
                <Link href={`/playground/arcade/${c.id}`} className="al-lift flex h-full flex-col overflow-hidden rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF]">
                  <span className={cn('pg2-art relative flex h-32 items-center justify-center text-[58px]', `pg2-tint-${c.tint}`)} aria-hidden>
                    {c.emoji}
                    <span className="absolute left-3 top-3 rounded-full bg-[#FFFFFF] px-2.5 py-1 text-[12px] font-bold text-[#2A1E14]">{FREE_WORLD_TEXT[c.world]?.title?.[lang] || c.world}</span>
                    {c.official && (
                      <span className="absolute right-3 top-3 rounded-full bg-[#2A1E14] px-2.5 py-1 text-[12px] font-bold text-white" data-testid="arcade-official">
                        {t.practice}
                      </span>
                    )}
                  </span>
                  <span className="flex flex-1 flex-col gap-2 p-4">
                    <b className="text-[19px] font-extrabold leading-tight">{c.title}</b>
                    <span className="text-[14px] text-[#5A4A3B]">{c.tagline}</span>
                    <span className="text-[13px] text-[#6B5B4B]">
                      {t.by} <b>{c.creator_name}</b>
                    </span>
                    <span className="mt-auto flex items-end justify-between gap-3 pt-2">
                      <ShieldBar c={c} lang={lang} />
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#B5482A] px-3 py-2 text-[14px] font-extrabold text-white">
                        <Swords className="h-4 w-4" aria-hidden /> {t.play}
                      </span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}

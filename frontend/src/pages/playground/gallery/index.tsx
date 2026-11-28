import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Plus, Search, Sparkles } from 'lucide-react';
import { GalleryCard } from '@/components/playground/GalleryCard';
import { FREE_WORLDS, FREE_WORLD_TEXT } from '@/lib/agentkit';
import { listGallery, type GalleryItem } from '@/lib/playground/gallery';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';

/** /playground/gallery: agents built by learners, reviewed before they show (plan §17, phase D). */

const T = {
  en: { kicker: 'Agent Gallery', title: 'Agents built by learners', sub: 'Try them, like them, and remix them into your own. Every agent here was checked by a person first.', all: 'All worlds', newest: 'Newest', popular: 'Most liked', search: 'Search agents', empty: 'No agents here yet. Build one and press Publish!', by: 'by', build: 'Build your own', back: 'Playground', loading: 'Loading…' },
  hi: { kicker: 'एजेंट गैलरी', title: 'सीखने वालों के बनाए एजेंट', sub: 'इन्हें आज़माओ, पसंद करो, और रीमिक्स करके अपना बनाओ। यहाँ हर एजेंट पहले किसी व्यक्ति ने जाँचा है।', all: 'सारी दुनिया', newest: 'नए', popular: 'सबसे पसंदीदा', search: 'एजेंट खोजो', empty: 'अभी यहाँ कोई एजेंट नहीं। एक बनाओ और Publish दबाओ!', by: 'बनाया', build: 'अपना बनाओ', back: 'प्लेग्राउंड', loading: 'लोड हो रहा है…' },
};

export default function Gallery() {
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [world, setWorld] = useState('');
  const [sort, setSort] = useState<'new' | 'popular'>('new');
  const [q, setQ] = useState('');
  const [items, setItems] = useState<GalleryItem[] | null>(null);
  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    let live = true;
    const h = setTimeout(() => {
      listGallery({ world, sort, q: q.trim() || undefined })
        .then((x) => live && setItems(x))
        .catch(() => live && setItems([]));
    }, q ? 250 : 0);
    return () => {
      live = false;
      clearTimeout(h);
    };
  }, [world, sort, q]);

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-24 md:pb-0">
      <Head>
        <title>Agent Gallery: AI agents built by learners | TiEEdu</title>
        <meta name="description" content="Try AI agents built by learners from class 3 to college on TiEEdu. Like them and remix them into your own." />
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
      <div id="al-main" tabIndex={-1} className="outline-none" />
      <div className="pg2 mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 text-[#2A1E14] sm:px-6 sm:py-8">
        <section className="al-dots flex flex-wrap items-end justify-between gap-6 rounded-[36px] bg-[#4B2F8F] p-7 text-white shadow-[0_30px_60px_-30px_rgba(52,30,110,.6)] sm:p-11">
          <div className="flex max-w-2xl flex-col gap-3">
            <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-bold tracking-wide">
              <Sparkles className="h-4 w-4" aria-hidden /> {t.kicker}
            </span>
            <h1 className="text-[40px] font-extrabold leading-[1.02] tracking-[-1.5px] text-white sm:text-[56px]">{t.title}</h1>
            <p className="max-w-xl text-lg leading-relaxed text-[#E9E1FA]">{t.sub}</p>
          </div>
          <Link href="/playground/new" className="inline-flex items-center gap-2 rounded-[18px] bg-[#FFA41B] px-6 py-4 text-lg font-extrabold text-[#2A1E14] shadow-[0_5px_0_#C77700] transition hover:-translate-y-0.5">
            <Plus className="h-5 w-5" aria-hidden /> {t.build}
          </Link>
        </section>

        <div className="flex flex-wrap items-center gap-2">
          {[{ id: '', label: t.all }, ...FREE_WORLDS.map((w) => ({ id: w.id, label: FREE_WORLD_TEXT[w.id].title[lang] }))].map((w) => (
            <button key={w.id || 'all'} type="button" onClick={() => setWorld(w.id)} aria-pressed={world === w.id} className={cn('min-h-10 rounded-full border-2 px-4 text-sm font-bold transition', world === w.id ? 'border-[#2A1E14] bg-[#2A1E14] text-[#FFF8EE]' : 'border-[#EADFCC] bg-[#FFFFFF] text-[#2A1E14] hover:border-[#5B3F9E]/50')}>
              {w.label}
            </button>
          ))}
          <span className="ml-auto flex items-center gap-2">
            <label className="relative">
              <span className="sr-only">{t.search}</span>
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.search} className="h-10 w-44 rounded-full border-2 border-[#EADFCC] bg-[#FFFFFF] pl-8 pr-3 text-sm text-[#2A1E14] sm:w-60" />
            </label>
            <select value={sort} onChange={(e) => setSort(e.target.value as 'new' | 'popular')} aria-label="Sort" className="h-10 rounded-full border-2 border-[#EADFCC] bg-[#FFFFFF] px-3 text-sm font-semibold text-[#2A1E14]">
              <option value="new">{t.newest}</option>
              <option value="popular">{t.popular}</option>
            </select>
          </span>
        </div>

        {items === null ? (
          <p className="text-muted">{t.loading}</p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-[28px] border-2 border-dashed border-[#EADFCC] bg-[#FBF6EC] p-12 text-center">
            <span className="text-5xl" aria-hidden>
              🎨
            </span>
            <p className="text-heading">{t.empty}</p>
            <Link href="/playground/new" className="font-bold text-link">
              {t.build} →
            </Link>
          </div>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((g) => (
              <li key={g.id}>
                <GalleryCard g={g} lang={lang} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

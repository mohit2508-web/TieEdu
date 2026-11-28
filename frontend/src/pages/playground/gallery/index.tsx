import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { ArrowLeft, Search, Sparkles } from 'lucide-react';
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
      <AgentLabBar variant="play" lang={lang} />
      <div id="al-main" tabIndex={-1} className="outline-none" />
      <div className="pg2 mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <Link href="/playground" className="inline-flex items-center gap-1 self-start text-sm font-semibold text-link">
          <ArrowLeft className="h-4 w-4" aria-hidden /> {t.back}
        </Link>
        <section className="pg2-hero relative overflow-hidden rounded-[28px] p-6 sm:p-10">
          <div className="pg2-dots absolute inset-0" aria-hidden />
          <div className="relative flex flex-wrap items-end justify-between gap-4">
            <div className="flex max-w-2xl flex-col gap-2">
              <span className="pg2-chip self-start bg-white/15 text-white">
                <Sparkles className="h-4 w-4" aria-hidden /> {t.kicker}
              </span>
              <h1 className="text-3xl font-extrabold leading-tight sm:text-5xl">{t.title}</h1>
              <p className="text-white/90">{t.sub}</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const l: Lang = lang === 'en' ? 'hi' : 'en';
                  setLang(l);
                  saveLang(l);
                }}
                className="pg2-chip bg-white/15 text-white"
              >
                {lang === 'en' ? 'हिंदी' : 'English'}
              </button>
              <Link href="/playground/new" className="inline-flex items-center gap-1.5 rounded-2xl bg-signal px-5 py-3 font-extrabold text-on-primary shadow-[0_4px_0_rgb(var(--rgb-signal-hover))]">
                + {t.build}
              </Link>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center gap-2">
          {[{ id: '', label: t.all }, ...FREE_WORLDS.map((w) => ({ id: w.id, label: FREE_WORLD_TEXT[w.id].title[lang] }))].map((w) => (
            <button key={w.id || 'all'} type="button" onClick={() => setWorld(w.id)} aria-pressed={world === w.id} className={cn('rounded-full border px-3.5 py-1.5 text-sm font-bold', world === w.id ? 'border-heading bg-heading text-card' : 'border-line bg-card text-heading hover:bg-surface-hover')}>
              {w.label}
            </button>
          ))}
          <span className="ml-auto flex items-center gap-2">
            <label className="relative">
              <span className="sr-only">{t.search}</span>
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.search} className="w-44 rounded-full border border-line bg-card py-1.5 pl-8 pr-3 text-sm text-heading sm:w-56" />
            </label>
            <select value={sort} onChange={(e) => setSort(e.target.value as 'new' | 'popular')} aria-label="Sort" className="rounded-full border border-line bg-card px-3 py-1.5 text-sm font-semibold text-heading">
              <option value="new">{t.newest}</option>
              <option value="popular">{t.popular}</option>
            </select>
          </span>
        </div>

        {items === null ? (
          <p className="text-muted">{t.loading}</p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line bg-app-warm p-10 text-center">
            <span className="text-5xl" aria-hidden>
              🎨
            </span>
            <p className="text-heading">{t.empty}</p>
            <Link href="/playground/new" className="font-bold text-link">
              {t.build} →
            </Link>
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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

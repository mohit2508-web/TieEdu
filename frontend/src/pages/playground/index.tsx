import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { ArrowRight, Check, GraduationCap, Play, Sparkles, Star } from 'lucide-react';
import { MISSIONS } from '@/lib/agentkit';
import type { Mission } from '@/lib/agentkit';
import { Tiko } from '@/components/playground/Tiko';
import { ClassLive, ClassStrip, useClassHome } from '@/components/playground/ClassBar';
import { MyAgents } from '@/components/playground/MyAgents';
import { GalleryCard } from '@/components/playground/GalleryCard';
import { listGallery, type GalleryItem } from '@/lib/playground/gallery';
import { UI, readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { getStars } from '@/lib/playground/progress';
import { WORLDS, missionArt } from '@/lib/playground/art';
import { cn } from '@/lib/cn';

/**
 * /playground: the Agent Playground home (plan §3, redesigned in §17 phase A).
 * A big welcoming hero, "continue where you left off", then each world with
 * illustrated mission cards, then the levels from Explorer to Pro.
 */

const H = {
  en: {
    kicker: 'Agent Playground',
    title: 'Build your own AI agent',
    sub: 'Snap blocks together, press Run, and watch Tiko the robot sense, think and act. No typing needed.',
    start: 'Start your first mission',
    cont: (t: string) => `Continue: ${t}`,
    pro: 'College? Open Pro Studio',
    stars: 'Your stars',
    next: 'Next up',
    done: 'done',
    startHere: 'Start here',
    levels: 'From class 3 to college',
    lv: [
      { name: 'Explorer', who: 'Class 3 to 5', text: 'Events, steps, if/else and safety with Tiko at home.', href: '#world-home', emoji: '🌱' },
      { name: 'Builder', who: 'Class 6 to 8', text: 'Tools, privacy and calling a grown-up in the school library.', href: '#world-school', emoji: '🔧' },
      { name: 'Maker', who: 'Class 9 to 12', text: 'A real AI brain, knowledge and tests.', href: '', emoji: '🚀' },
      { name: 'Pro', who: 'College', text: 'Real agents with tools, data and hidden tests in Pro Studio.', href: '/studio', emoji: '💼' },
    ],
    soon: 'Coming soon',
    open: 'Open',
    missionsCount: (n: number) => `${n} missions`,
    gallery: 'From the gallery',
    store: 'TiEEdu Agent Store',
    storeSub: 'Real companies can ask for agents that learners built. Grown-ups can list theirs today.',
    seeAll: 'See all',
  },
  hi: {
    kicker: 'एजेंट प्लेग्राउंड',
    title: 'अपना खुद का AI एजेंट बनाओ',
    sub: 'ब्लॉक जोड़ो, Run दबाओ, और देखो टिको रोबोट कैसे समझता, सोचता और काम करता है। टाइप करने की ज़रूरत नहीं।',
    start: 'पहला मिशन शुरू करो',
    cont: (t: string) => `जारी रखो: ${t}`,
    pro: 'कॉलेज में हो? Pro Studio खोलो',
    stars: 'तुम्हारे स्टार',
    next: 'अगला',
    done: 'पूरे',
    startHere: 'यहाँ से शुरू',
    levels: 'कक्षा 3 से कॉलेज तक',
    lv: [
      { name: 'एक्सप्लोरर', who: 'कक्षा 3 से 5', text: 'घर पर टिको के साथ घटनाएँ, कदम, अगर/नहीं तो और सुरक्षा।', href: '#world-home', emoji: '🌱' },
      { name: 'बिल्डर', who: 'कक्षा 6 से 8', text: 'स्कूल लाइब्रेरी में टूल, निजता और बड़ों को बुलाना।', href: '#world-school', emoji: '🔧' },
      { name: 'मेकर', who: 'कक्षा 9 से 12', text: 'असली AI दिमाग, ज्ञान और टेस्ट।', href: '', emoji: '🚀' },
      { name: 'प्रो', who: 'कॉलेज', text: 'Pro Studio में टूल, डेटा और छिपे टेस्ट वाले असली एजेंट।', href: '/studio', emoji: '💼' },
    ],
    soon: 'जल्द आ रहा है',
    open: 'खोलो',
    missionsCount: (n: number) => `${n} मिशन`,
    gallery: 'गैलरी से',
    store: 'TiEEdu एजेंट स्टोर',
    storeSub: 'असली कंपनियाँ सीखने वालों के बनाए एजेंट माँग सकती हैं। बड़े आज ही अपने एजेंट लिस्ट कर सकते हैं।',
    seeAll: 'सब देखो',
  },
};

function MissionCard({ m, n, got, isNext, lang }: { m: Mission; n: number; got: number; isNext: boolean; lang: Lang }) {
  const art = missionArt(m.id);
  const t = UI[lang];
  return (
    <Link href={`/playground/m/${m.id}`} className={cn('pg2-card group relative flex h-full flex-col overflow-hidden rounded-3xl border-2 bg-card', isNext ? 'border-signal' : 'border-line')}>
      <div className={cn('pg2-art flex h-32 items-center justify-center gap-3', `pg2-tint-${art.tint}`)} aria-hidden>
        {art.emoji.map((e, i) => (
          <span key={i} className="pg2-emoji text-5xl drop-shadow-sm" style={{ transitionDelay: `${i * 40}ms` }}>
            {e}
          </span>
        ))}
        <span className="absolute bottom-2 right-3 grid h-8 w-8 place-items-center rounded-full bg-card text-sm font-extrabold text-heading shadow-sm">{n}</span>
      </div>
      {isNext && !got && <span className="pg2-ribbon bg-signal text-on-primary">{H[lang].startHere}</span>}
      {got > 0 && (
        <span className="pg2-ribbon inline-flex items-center gap-1 bg-success text-white">
          <Check className="h-3.5 w-3.5" aria-hidden /> {H[lang].done}
        </span>
      )}
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        {m.concept && <span className="self-start rounded-full bg-secondary-soft px-2.5 py-0.5 text-xs font-bold text-heading">{m.concept[lang]}</span>}
        <h3 className="text-lg font-extrabold leading-snug text-heading">{lang === 'hi' && m.hi ? m.hi.title : m.title}</h3>
        <p className="text-sm text-body">{lang === 'hi' && m.hi ? m.hi.pitch : m.pitch}</p>
        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="flex gap-0.5" aria-label={`${got} ${t.stars}`}>
            {[1, 2, 3].map((s) => (
              <Star key={s} className={cn('h-5 w-5', s <= got ? 'fill-signal text-signal-hover' : 'text-line')} aria-hidden />
            ))}
          </span>
          <span className="inline-flex items-center gap-1 text-sm font-bold text-link transition group-hover:gap-2">
            {got ? t.replay : t.start} <ArrowRight className="h-4 w-4" aria-hidden />
          </span>
        </div>
      </div>
    </Link>
  );
}

export default function PlaygroundHome() {
  const [lang, setLang] = useState<Lang>('en');
  const [stars, setStars] = useState<Record<string, number>>({});
  const { session, home } = useClassHome();
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  useEffect(() => {
    listGallery({ sort: 'popular' }).then(setGallery, () => setGallery([]));
  }, []);
  useEffect(() => {
    setLang(readLang());
    setStars(getStars());
  }, [session]);
  // In a class, stars come from the server (scored there), merged with this device's.
  const merged = useMemo(() => {
    if (!home) return stars;
    const out = { ...stars };
    for (const [k, v] of Object.entries(home.stars)) out[k] = Math.max(out[k] || 0, v);
    return out;
  }, [stars, home]);
  const h = H[lang];
  const t = UI[lang];

  const worlds = useMemo(() => WORLDS.map((w) => ({ w, missions: MISSIONS.filter((m) => m.sandbox === w.id) })).filter((x) => x.missions.length), []);
  const all = worlds.flatMap((x) => x.missions);
  const nextUp = all.find((m) => !merged[m.id]) || all[0];
  const total = all.reduce((s, m) => s + (merged[m.id] || 0), 0);
  const started = total > 0;

  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };

  return (
    <>
      <Head>
        <title>Agent Playground: Build AI Agents with Blocks | TiEEdu</title>
        <meta name="description" content="Kids from class 3 to college build AI agents with drag-and-drop blocks. Teach Tiko the robot to help at home and at school, in English and Hindi." />
      </Head>
      <div className="pg2 mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-6 sm:px-6 sm:py-8">
        <ClassLive home={home} lang={lang} />
        {session && <ClassStrip session={session} home={home} lang={lang} />}

        {/* hero */}
        <section className="pg2-hero relative overflow-hidden rounded-[28px] shadow-[0_20px_50px_-24px_rgb(43_63_179/.7)]">
          <div className="pg2-dots absolute inset-0" aria-hidden />
          <div className="relative grid items-center gap-6 p-6 sm:p-10 lg:grid-cols-[1.15fr_1fr]">
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="pg2-chip bg-white/15 text-white">
                  <Sparkles className="h-4 w-4" aria-hidden /> {h.kicker}
                </span>
                <button type="button" onClick={toggle} className="pg2-chip bg-white/15 text-white hover:bg-white/25" aria-label={lang === 'en' ? 'हिंदी में देखें' : 'View in English'}>
                  {t.language}
                </button>
              </div>
              <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">{h.title}</h1>
              <p className="max-w-xl text-lg leading-relaxed text-white/90">{h.sub}</p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link href={`/playground/m/${nextUp.id}`} className="inline-flex items-center gap-2 rounded-2xl bg-signal px-6 py-3.5 text-lg font-extrabold text-on-primary shadow-[0_4px_0_rgb(var(--rgb-signal-hover))] transition hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none">
                  <Play className="h-5 w-5 fill-current" aria-hidden /> {started ? h.cont(lang === 'hi' && nextUp.hi ? nextUp.hi.title : nextUp.title) : h.start}
                </Link>
                <Link href="/studio" className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-white/40 px-5 py-3 font-bold text-white transition hover:bg-white/10">
                  <GraduationCap className="h-5 w-5" aria-hidden /> {h.pro}
                </Link>
              </div>
            </div>
            <div className="relative mx-auto h-[230px] w-full max-w-[420px] sm:h-[300px]" aria-hidden>
              <span className="pg2-block hat pg2-float absolute left-0 top-4 bg-[#FFA41B] text-[#2A1E14]" style={{ ['--r' as string]: '-4deg' }}>
                ⚡ {lang === 'hi' ? 'जब संदेश आए' : 'when a message comes'}
              </span>
              <span className="pg2-block pg2-float d1 absolute right-0 top-16 bg-[#146C45] text-[#FFF8EE]" style={{ ['--r' as string]: '3deg' }}>
                🔧 {lang === 'hi' ? 'रसोई जाओ' : 'go to kitchen'}
              </span>
              <span className="pg2-block pg2-float d2 absolute bottom-10 left-2 hidden bg-[#5B3F9E] text-[#FFF8EE] sm:inline-flex" style={{ ['--r' as string]: '2deg' }}>
                💬 {lang === 'hi' ? 'बोलो "खाना तैयार!"' : 'say "Food is ready!"'}
              </span>
              <span className="pg2-block pg2-float d3 absolute bottom-0 right-4 hidden bg-[#B42318] text-[#FFF8EE] sm:inline-flex" style={{ ['--r' as string]: '-3deg' }}>
                🛡️ {lang === 'hi' ? 'अनजान के लिए कभी नहीं' : 'never for strangers'}
              </span>
              <div className="absolute left-1/2 top-[58%] origin-center -translate-x-1/2 -translate-y-1/2 scale-[.8] sm:top-1/2 sm:scale-100">
                <Tiko size={190} mood="idle" tool="none" title="Tiko the tiffin robot" />
              </div>
            </div>
          </div>
        </section>

        <MyAgents lang={lang} />

        {gallery.length > 0 && (
          <section className="flex flex-col gap-4" aria-labelledby="pg-gallery">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h2 id="pg-gallery" className="text-2xl font-extrabold text-heading sm:text-3xl">
                {h.gallery}
              </h2>
              <Link href="/playground/gallery" className="font-bold text-link">
                {h.seeAll} →
              </Link>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {gallery.slice(0, 4).map((g) => (
                <li key={g.id}>
                  <GalleryCard g={g} lang={lang} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <Link href="/agent-store" className="pg2-card flex flex-wrap items-center gap-4 rounded-3xl border-2 border-line bg-card p-5" data-testid="pg-store-link">
          <span className="text-5xl" aria-hidden>
            🏪
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-xl font-extrabold text-heading">{h.store}</span>
            <span className="text-sm text-body">{h.storeSub}</span>
          </span>
          <span className="font-bold text-link">→</span>
        </Link>

        {/* progress */}
        {started && (
          <section className="grid gap-3 sm:grid-cols-[auto_1fr]" aria-label={h.stars}>
            <div className="flex items-center gap-4 rounded-3xl border border-line bg-card px-5 py-4">
              <Star className="h-10 w-10 fill-signal text-signal-hover" aria-hidden />
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-muted">{h.stars}</p>
                <p className="text-2xl font-extrabold text-heading">
                  {total} <span className="text-base font-bold text-muted">/ {all.length * 3}</span>
                </p>
              </div>
            </div>
            <Link href={`/playground/m/${nextUp.id}`} className="pg2-card flex items-center gap-4 rounded-3xl border border-line bg-card px-5 py-4">
              <span className={cn('grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-3xl', `pg2-tint-${missionArt(nextUp.id).tint}`)} aria-hidden>
                {missionArt(nextUp.id).emoji[0]}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-bold uppercase tracking-wide text-muted">{h.next}</span>
                <span className="block truncate text-lg font-extrabold text-heading">{lang === 'hi' && nextUp.hi ? nextUp.hi.title : nextUp.title}</span>
              </span>
              <ArrowRight className="h-5 w-5 text-link" aria-hidden />
            </Link>
          </section>
        )}

        {/* worlds */}
        {worlds.map(({ w, missions }) => {
          const done = missions.filter((m) => merged[m.id]).length;
          return (
            <section key={w.id} id={`world-${w.id}`} className="flex scroll-mt-24 flex-col gap-4" aria-labelledby={`wt-${w.id}`}>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className={cn('grid h-14 w-14 place-items-center rounded-2xl text-3xl', `pg2-tint-${w.tint}`)} aria-hidden>
                    {w.emoji}
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-muted">
                      {w.band[lang]} · {h.missionsCount(missions.length)}
                    </p>
                    <h2 id={`wt-${w.id}`} className="text-2xl font-extrabold text-heading sm:text-3xl">
                      {w.title[lang]}
                    </h2>
                    <p className="text-sm text-body">{w.blurb[lang]}</p>
                  </div>
                </div>
                <div className="flex min-w-[160px] flex-col gap-1">
                  <span className="text-right text-sm font-bold text-heading">
                    {done} / {missions.length} {h.done}
                  </span>
                  <div className="h-2.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={missions.length} aria-valuenow={done} aria-label={`${w.title[lang]}: ${done} / ${missions.length}`}>
                    <div className="h-full rounded-full bg-success transition-all" style={{ width: `${(done / missions.length) * 100}%` }} />
                  </div>
                </div>
              </div>
              <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {missions.map((m, i) => (
                  <li key={m.id}>
                    <MissionCard m={m} n={i + 1} got={merged[m.id] || 0} isNext={m.id === nextUp.id} lang={lang} />
                  </li>
                ))}
              </ol>
            </section>
          );
        })}

        {/* levels */}
        <section className="flex flex-col gap-4" aria-labelledby="pg-levels">
          <h2 id="pg-levels" className="text-2xl font-extrabold text-heading">
            {h.levels}
          </h2>
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {h.lv.map((l, i) => {
              const inner = (
                <>
                  <span className="text-3xl" aria-hidden>
                    {l.emoji}
                  </span>
                  <span className="text-lg font-extrabold text-heading">{l.name}</span>
                  <span className="text-xs font-bold uppercase tracking-wide text-muted">{l.who}</span>
                  <span className="text-sm text-body">{l.text}</span>
                  <span className={cn('mt-auto pt-2 text-sm font-bold', l.href ? 'text-link' : 'text-muted')}>{l.href ? `${h.open} →` : h.soon}</span>
                </>
              );
              return (
                <li key={i}>
                  {l.href ? (
                    <Link href={l.href} className="pg2-card flex h-full flex-col gap-1 rounded-3xl border border-line bg-card p-5">
                      {inner}
                    </Link>
                  ) : (
                    <div className="flex h-full flex-col gap-1 rounded-3xl border border-dashed border-line bg-app-warm p-5">{inner}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </>
  );
}

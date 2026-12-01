import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { ArrowRight, Check, Play, Plus, Star } from 'lucide-react';
import { MISSIONS } from '@/lib/agentkit';
import type { Mission } from '@/lib/agentkit';
import { HeroDemo } from '@/components/playground/HeroDemo';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { ClassLive, ClassStrip, useClassHome } from '@/components/playground/ClassBar';
import { MyAgents } from '@/components/playground/MyAgents';
import { GalleryCard } from '@/components/playground/GalleryCard';
import { listGallery, type GalleryItem } from '@/lib/playground/gallery';
import { UI, readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { getStars } from '@/lib/playground/progress';
import { bestStars, useLabAccount, type LabMe } from '@/lib/agentlab/account';
import { isFtueDone, markFtueDone } from '@/lib/agentlab/ftue';
import { useRouter } from 'next/router';
import { LevelBar } from '@/components/agentlab/LabBits';
import { MyBot } from '@/components/agentlab/MyBot';
import { WORLDS, missionArt } from '@/lib/playground/art';
import { cn } from '@/lib/cn';

/**
 * /playground: the Agent Playground home (plan §3, redesigned in §17 phase A).
 * A big welcoming hero, "continue where you left off", then each world with
 * illustrated mission cards, then the levels from Explorer to Pro.
 */

const H = {
  en: {
    kicker: 'Class 3 to college · No typing needed',
    title: 'Teach Tiko to think and act',
    sub: 'Snap blocks together, press Run, and watch your own AI agent sense the world, make choices and keep people safe.',
    start: 'Start mission 1',
    scratch: 'Build from scratch',
    statMissions: 'missions',
    statWorlds: 'worlds',
    statLang: 'languages',
    contKicker: 'Continue where you left off',
    startKicker: 'Your first mission',
    play: 'Play',
    worldLine: (w: string, d: number, n: number) => `${w} · ${d} of ${n} missions done`,
    journey: 'Your journey',
    journeySub: 'Every mission teaches one new idea. Start anywhere.',
    stPlaying: 'Playing',
    stDone: 'Done',
    stNew: 'Start',
    starsTitle: 'Your stars',
    starsLine: (left: number) => (left > 0 ? `${left} more stars to collect across all worlds.` : 'You collected every star. Amazing!'),
    storeKicker: 'TiEEdu Agent Store',
    storeTitle: 'Your agent could work for a real company',
    storeCta: 'Visit the Store',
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
      { name: 'Maker', who: 'Class 9 to 12', text: 'Knowledge agents: documents, sources, honesty, safety and tests.', href: '#world-helpdesk', emoji: '🚀' },
      { name: 'Pro', who: 'College', text: 'Real agents with tools, data and hidden tests in Pro Studio.', href: '/studio', emoji: '💼' },
    ],
    soon: 'Coming soon',
    open: 'Open',
    missionsCount: (n: number) => `${n} missions`,
    gallery: 'From the gallery',
    galleryEmpty: 'The gallery is waiting for its first agents. Build one and publish it!',
    store: 'TiEEdu Agent Store',
    storeSub: 'Real companies can ask for agents that learners built. Grown-ups can list theirs today.',
    seeAll: 'See all',
  },
  hi: {
    kicker: 'कक्षा 3 से कॉलेज · टाइपिंग नहीं',
    title: 'टिको को सोचना और काम करना सिखाओ',
    sub: 'ब्लॉक जोड़ो, Run दबाओ, और देखो तुम्हारा अपना AI एजेंट कैसे दुनिया को समझता है, फ़ैसले लेता है और सबको सुरक्षित रखता है।',
    start: 'मिशन 1 शुरू करो',
    scratch: 'शुरू से बनाओ',
    statMissions: 'मिशन',
    statWorlds: 'दुनिया',
    statLang: 'भाषाएँ',
    contKicker: 'जहाँ छोड़ा था वहीं से',
    startKicker: 'तुम्हारा पहला मिशन',
    play: 'खेलो',
    worldLine: (w: string, d: number, n: number) => `${w} · ${n} में से ${d} मिशन पूरे`,
    journey: 'तुम्हारा सफ़र',
    journeySub: 'हर मिशन एक नई बात सिखाता है। कहीं से भी शुरू करो।',
    stPlaying: 'चल रहा है',
    stDone: 'पूरा',
    stNew: 'शुरू करो',
    starsTitle: 'तुम्हारे स्टार',
    starsLine: (left: number) => (left > 0 ? `सारी दुनिया में ${left} स्टार और जीतने हैं।` : 'तुमने सारे स्टार जीत लिए। शाबाश!'),
    storeKicker: 'TiEEdu एजेंट स्टोर',
    storeTitle: 'तुम्हारा एजेंट किसी असली कंपनी के काम आ सकता है',
    storeCta: 'स्टोर देखो',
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
      { name: 'मेकर', who: 'कक्षा 9 से 12', text: 'नॉलेज एजेंट: दस्तावेज़, स्रोत, ईमानदारी, सुरक्षा और टेस्ट।', href: '#world-helpdesk', emoji: '🚀' },
      { name: 'प्रो', who: 'कॉलेज', text: 'Pro Studio में टूल, डेटा और छिपे टेस्ट वाले असली एजेंट।', href: '/studio', emoji: '💼' },
    ],
    soon: 'जल्द आ रहा है',
    open: 'खोलो',
    missionsCount: (n: number) => `${n} मिशन`,
    gallery: 'गैलरी से',
    galleryEmpty: 'अभी गैलरी खाली है। अपना एजेंट बनाओ और सबसे पहले पब्लिश करो!',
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
        <span className="flex flex-wrap gap-1.5">
          {m.mode === 'debug' && <span className="rounded-full bg-[#FFE3DA] px-2.5 py-0.5 text-xs font-extrabold text-[#9A2A12]" data-testid="tag-debug">🐞 {lang === 'hi' ? 'गड़बड़ ढूँढो' : 'Debug'}</span>}
          {m.mode === 'boss' && <span className="rounded-full bg-[#2A1E14] px-2.5 py-0.5 text-xs font-extrabold text-[#FFD36B]" data-testid="tag-boss">👾 {lang === 'hi' ? 'बॉस' : 'Boss'}</span>}
          {m.mode === 'predict' && <span className="rounded-full bg-[#E4DBFA] px-2.5 py-0.5 text-xs font-extrabold text-[#3E2A70]" data-testid="tag-predict">🔮 {lang === 'hi' ? 'अंदाज़ा' : 'Predict'}</span>}
          {m.concept && !m.mode && <span className="rounded-full bg-secondary-soft px-2.5 py-0.5 text-xs font-bold text-heading">{m.concept[lang]}</span>}
        </span>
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

/** Signed in: your Passport at a glance and today's quest. Signed in without a Passport: make one. */
function PassportStrip({ me, lang }: { me: LabMe; lang: Lang }) {
  const hi = lang === 'hi';
  if (!me.profile.display_name)
    return (
      <Link href="/agent-lab/start" className="al-lift flex flex-wrap items-center gap-4 rounded-[28px] border-2 border-[#CBB9E8] bg-[#F4F0FC] p-5" data-testid="pg-make-passport">
        <span className="text-4xl" aria-hidden>
          🛂
        </span>
        <span className="min-w-0 flex-1">
          <b className="block text-[19px] font-extrabold text-[#2A1E14]">{hi ? 'अपना लैब पासपोर्ट बनाओ' : 'Make your Lab Passport'}</b>
          <span className="text-[15px] text-[#5A4A3B]">{hi ? 'XP, लेवल, क्वेस्ट और बैज कमाओ। 1 मिनट लगेगा।' : 'Earn XP, levels, quests and badges. It takes one minute.'}</span>
        </span>
        <span className="rounded-2xl bg-[#5B3F9E] px-5 py-3 font-extrabold text-white">{hi ? 'शुरू करो' : 'Start'}</span>
      </Link>
    );
  const q = me.quests.daily;
  return (
    <section className="grid gap-4 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5 sm:grid-cols-[auto_1fr_1fr] sm:items-center sm:gap-6" aria-label={hi ? 'तुम्हारा पासपोर्ट' : 'Your Passport'} data-testid="pg-passport">
      <Link href="/agent-lab" className="flex items-center gap-3">
        <MyBot look={me.bot} size={64} title={me.profile.display_name || 'My Bot'} />
        <span>
          <b className="block text-[20px] font-extrabold leading-tight text-[#2A1E14]">{me.profile.display_name}</b>
          <span className="text-[14px] font-bold text-[#5B3F9E] underline-offset-4 hover:underline">{hi ? 'पासपोर्ट खोलो' : 'Open Passport'} →</span>
        </span>
      </Link>
      <LevelBar level={me.level} xp={me.xp} lang={lang} />
      <div className={cn('flex items-center gap-3 rounded-2xl px-4 py-3', q.done ? 'bg-[#EEF8E8]' : 'bg-[#FFF1D6]')}>
        <span className="text-2xl" aria-hidden>
          {q.done ? '✅' : '🎯'}
        </span>
        <span className="min-w-0 flex-1 text-[14px] leading-snug text-[#2A1E14]">
          <b className="block text-[12px] font-extrabold uppercase tracking-wide text-[#6B5B4B]">{hi ? 'आज का क्वेस्ट' : 'Today’s quest'}</b>
          {hi ? q.hi : q.text}
        </span>
        <b className="shrink-0 text-[15px] text-[#2A1E14]">{q.done ? `+${q.xp}` : `${q.progress}/${q.goal}`}</b>
      </div>
    </section>
  );
}

export default function PlaygroundHome() {
  const [lang, setLang] = useState<Lang>('en');
  const [stars, setStars] = useState<Record<string, number>>({});
  const { session, home } = useClassHome();
  const { me, state: labState } = useLabAccount();
  const router = useRouter();
  // First visit on this device, nothing played yet: meet Tiko first (§21.3).
  useEffect(() => {
    // Search engines and link previews see the real page, never the welcome.
    if (session || labState === 'loading' || isFtueDone() || /bot|crawl|spider|slurp|lighthouse|preview/i.test(navigator.userAgent)) return;
    if (Object.keys(getStars()).length || (me && me.stats.runs > 0)) return markFtueDone();
    router.replace('/playground/start');
  }, [session, labState, me, router]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  useEffect(() => {
    listGallery({ sort: 'popular' }).then(setGallery, () => setGallery([]));
  }, []);
  useEffect(() => {
    setLang(readLang());
    setStars(getStars());
  }, [session]);
  // In a class, stars come from the server (scored there), merged with this device's.
  // Signed in, the account's stars (scored on the server) count too.
  const merged = useMemo(() => {
    const out = bestStars(stars, session ? null : me);
    if (home) for (const [k, v] of Object.entries(home.stars)) out[k] = Math.max(out[k] || 0, v);
    return out;
  }, [stars, home, me, session]);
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

  const nextWorld = worlds.find((x) => x.missions.some((m) => m.id === nextUp.id));
  const nextIndex = nextWorld ? nextWorld.missions.findIndex((m) => m.id === nextUp.id) + 1 : 1;
  const nextDone = nextWorld ? nextWorld.missions.filter((m) => merged[m.id]).length : 0;
  const nextTitle = lang === 'hi' && nextUp.hi ? nextUp.hi.title : nextUp.title;
  const maxStars = all.length * 3;
  const bigH2 = 'text-[32px] font-extrabold leading-none tracking-[-1px] text-[#2A1E14] sm:text-[38px]';

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-24 text-[#2A1E14] md:pb-0">
      <Head>
        <title>Agent Playground: Build AI Agents with Blocks | TiEEdu</title>
        <meta name="description" content="Kids from class 3 to college build AI agents with drag-and-drop blocks. Teach Tiko the robot to help at home and at school, in English and Hindi." />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} stars={total} level={!session && me?.profile.display_name ? me.level.level : undefined} />
      <main id="al-main" className="pg2 mx-auto flex w-full max-w-[1280px] flex-col gap-12 px-4 py-6 sm:px-6 sm:py-8">
        <ClassLive home={home} lang={lang} />
        {session && <ClassStrip session={session} home={home} lang={lang} />}
        {!session && me && <PassportStrip me={me} lang={lang} />}

        {/* hero: a live demo instead of stickers */}
        <section className="al-dots flex flex-wrap items-center gap-9 rounded-[36px] bg-[#4B2F8F] p-6 shadow-[0_30px_60px_-30px_rgba(52,30,110,.6)] sm:p-11">
          <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-5 text-white">
            <span className="self-start rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-bold tracking-wide">{h.kicker}</span>
            <h1 className="text-[44px] font-extrabold leading-[1] tracking-[-1.5px] text-white sm:text-[60px] lg:text-[68px]">{h.title}</h1>
            <p className="max-w-[520px] text-lg leading-relaxed text-[#E9E1FA] sm:text-[19px]">{h.sub}</p>
            <div className="mt-1 flex flex-wrap gap-3">
              <Link href={`/playground/m/${nextUp.id}`} className="inline-flex items-center gap-2.5 rounded-[18px] bg-[#FFA41B] px-6 py-4 text-lg font-extrabold text-[#2A1E14] shadow-[0_5px_0_#C77700] transition hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none">
                <Play className="h-5 w-5 fill-current" aria-hidden /> {started ? h.cont(nextTitle) : h.start}
              </Link>
              <Link href="/playground/new" className="inline-flex items-center gap-2 rounded-[18px] border-2 border-white/45 px-5 py-4 font-bold text-white transition hover:bg-white/10">
                <Plus className="h-5 w-5" aria-hidden /> {h.scratch}
              </Link>
              <Link href="/playground/city" className="inline-flex items-center gap-2 rounded-[18px] border-2 border-white/45 px-5 py-4 font-bold text-white transition hover:bg-white/10" data-testid="pg-city">
                🏙️ {lang === 'hi' ? 'एजेंट सिटी' : 'Agent City'}
              </Link>
            </div>
            <ul className="mt-2 flex gap-7 text-sm text-[#E9E1FA]">
              <li>
                <b className="block text-[26px] font-extrabold text-white">{all.length}</b>
                {h.statMissions}
              </li>
              <li>
                <b className="block text-[26px] font-extrabold text-white">{worlds.length}</b>
                {h.statWorlds}
              </li>
              <li>
                <b className="block text-[26px] font-extrabold text-white">EN · हिं</b>
                {h.statLang}
              </li>
            </ul>
          </div>
          <div className="min-w-0 flex-[1_1_520px]">
            <HeroDemo lang={lang} />
          </div>
        </section>

        {/* continue + stars */}
        <section className="grid gap-5 lg:grid-cols-3">
          <Link href={`/playground/m/${nextUp.id}`} className="al-lift flex flex-wrap items-center gap-5 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5 sm:flex-nowrap sm:p-6 lg:col-span-2" data-testid="pg-continue">
            <span className={cn('grid h-20 w-20 shrink-0 place-items-center rounded-3xl text-4xl sm:h-24 sm:w-24 sm:text-5xl', `pg2-tint-${missionArt(nextUp.id).tint}`)} aria-hidden>
              {missionArt(nextUp.id).emoji[0]}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="text-[13px] font-bold uppercase tracking-wide text-[#6B5B4B]">{started ? h.contKicker : h.startKicker}</span>
              <span className="text-2xl font-extrabold leading-tight sm:text-[28px]">
                {nextIndex}. {nextTitle}
              </span>
              {nextWorld && (
                <>
                  <span className="h-2.5 overflow-hidden rounded-full bg-[#F3E8D6]" aria-hidden>
                    <span className="block h-full rounded-full bg-[#16A064]" style={{ width: `${(nextDone / nextWorld.missions.length) * 100}%` }} />
                  </span>
                  <span className="text-sm text-[#5A4A3B]">{h.worldLine(nextWorld.w.title[lang], nextDone, nextWorld.missions.length)}</span>
                </>
              )}
            </span>
            <span className="rounded-2xl bg-[#5B3F9E] px-5 py-3.5 font-extrabold text-white shadow-[0_4px_0_#3F2A75]">{h.play}</span>
          </Link>
          <div className="flex flex-col gap-2.5 rounded-[28px] bg-[#0B4F4A] p-6 text-white">
            <span className="text-[13px] font-bold uppercase tracking-wide text-[#BFE3DE]">{h.starsTitle}</span>
            <span className="flex items-center gap-2 text-[36px] font-extrabold leading-none">
              <Star className="h-8 w-8 fill-[#FFA41B] text-[#FFA41B]" aria-hidden /> {total}
              <span className="text-lg font-bold text-[#BFE3DE]">/ {maxStars}</span>
            </span>
            <span className="text-sm text-[#D7EEEA]">{h.starsLine(maxStars - total)}</span>
            <span className="h-2.5 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-valuemin={0} aria-valuemax={maxStars} aria-valuenow={total} aria-label={h.starsTitle}>
              <span className="block h-full rounded-full bg-[#FFA41B]" style={{ width: `${maxStars ? (total / maxStars) * 100 : 0}%` }} />
            </span>
          </div>
        </section>

        {/* the journey: one card per world */}
        <section className="flex flex-col gap-5" aria-labelledby="pg-journey">
          <div>
            <h2 id="pg-journey" className={bigH2}>
              {h.journey}
            </h2>
            <p className="mt-1.5 text-[#5A4A3B]">{h.journeySub}</p>
          </div>
          <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {worlds.map(({ w, missions }) => {
              const done = missions.filter((m) => merged[m.id]).length;
              const got = missions.reduce((sum, m) => sum + (merged[m.id] || 0), 0);
              const status = done === missions.length ? h.stDone : done > 0 ? h.stPlaying : h.stNew;
              const active = nextWorld?.w.id === w.id;
              return (
                <li key={w.id}>
                  <a href={`#world-${w.id}`} className={cn('al-lift flex h-full flex-col gap-3 rounded-[28px] border-2 bg-[#FFFFFF] p-4', active ? 'border-[#FFA41B]' : 'border-[#EADFCC]')}>
                    <span className={cn('relative grid h-32 place-items-center rounded-[20px] text-6xl', `pg2-tint-${w.tint}`)}>
                      <span aria-hidden>{w.emoji}</span>
                      <span className={cn('absolute right-2.5 top-2.5 rounded-full bg-[#FFFFFF] px-2.5 py-1 text-xs font-extrabold', done === missions.length ? 'text-[#14663F]' : done ? 'text-[#5B3F9E]' : 'text-[#5A4A3B]')}>{status}</span>
                    </span>
                    <span className="text-xs font-bold uppercase tracking-wide text-[#6B5B4B]">{w.band[lang]}</span>
                    <span className="text-[22px] font-extrabold leading-tight">{w.title[lang]}</span>
                    <span className="text-sm text-[#5A4A3B]">{w.blurb[lang]}</span>
                    <span className="mt-auto flex items-center gap-1.5 pt-1 text-sm font-bold">
                      <Star className="h-4 w-4 fill-[#FFA41B] text-[#FFA41B]" aria-hidden /> {got} / {missions.length * 3}
                    </span>
                  </a>
                </li>
              );
            })}
          </ol>
        </section>

        <Link href="/playground/season" className="al-lift flex flex-wrap items-center gap-4 rounded-[28px] p-5 text-white" style={{ background: 'linear-gradient(90deg, #E2843A, #B5482A)' }} data-testid="pg-season">
          <span className="text-4xl" aria-hidden>🎺</span>
          <span className="min-w-0 flex-1">
            <b className="block text-[20px] font-extrabold leading-tight">{lang === 'hi' ? 'सीज़न 1: गणतंत्र दिवस परेड' : 'Season 1: Republic Day Parade'}</b>
            <span className="text-[15px] text-[#FFE9D6]">
              {me?.season?.live
                ? lang === 'hi' ? `तुम टियर ${me.season.tier} पर हो। मुफ़्त पास में ऊपर चढ़ो।` : `You are on tier ${me.season.tier}. Climb the free pass.`
                : lang === 'hi' ? '4 जनवरी से। मुफ़्त सीज़न पास, परेड वाले बॉट पार्ट्स।' : 'From 4 January. A free season pass and parade parts for your bot.'}
            </span>
          </span>
          <span className="rounded-2xl bg-[#FFFFFF] px-5 py-3 font-extrabold text-[#B5482A]">{lang === 'hi' ? 'देखो' : 'See it'}</span>
        </Link>
        <Link href="/playground/arena" className="al-lift al-dots flex flex-wrap items-center gap-5 rounded-[28px] bg-[#1F2A5C] p-5 text-white sm:p-6" data-testid="pg-arena">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white/15 text-4xl" aria-hidden>
            🏟️
          </span>
          <span className="min-w-0 flex-1">
            <b className="block text-[22px] font-extrabold leading-tight">{lang === 'hi' ? 'वीकली एरीना: इस हफ़्ते का चैलेंज' : 'Weekly Arena: this week’s challenge'}</b>
            <span className="text-[15px] text-[#DCE3FF]">{lang === 'hi' ? 'एक बड़ा चैलेंज, 5 गुप्त दिन, एक बोर्ड। सबसे अच्छा, सबसे सुरक्षित एजेंट जीतता है।' : 'One big challenge, 5 secret days, one board. The best and safest agent wins.'}</span>
          </span>
          <span className="rounded-2xl bg-[#FFA41B] px-5 py-3 font-extrabold text-[#2A1E14]">{lang === 'hi' ? 'खेलो' : 'Enter'}</span>
        </Link>
        <Link href="/playground/squad" className="al-lift flex flex-wrap items-center gap-4 rounded-[28px] bg-[#2C3A85] p-5 text-white" data-testid="pg-squad">
          <span className="text-4xl" aria-hidden>👫</span>
          <span className="min-w-0 flex-1">
            <b className="block text-[20px] font-extrabold leading-tight">{lang === 'hi' ? 'स्क्वॉड: दोस्तों के साथ बनाओ' : 'Squads: build with your friends'}</b>
            <span className="text-[15px] text-[#DCE3FF]">{lang === 'hi' ? 'दोस्त के कोड से जुड़ो। बच्चे सिर्फ़ बच्चों के साथ, संदेश सिर्फ़ सूची से।' : 'Join with a friend’s code. Children only with children, messages from a list.'}</span>
          </span>
          <span className="rounded-2xl bg-[#FFA41B] px-5 py-3 font-extrabold text-[#2A1E14]">{lang === 'hi' ? 'खोलो' : 'Open'}</span>
        </Link>
        <Link href="/playground/team" className="al-lift al-dots flex flex-wrap items-center gap-5 rounded-[28px] bg-[#0B4F4A] p-5 text-white sm:p-6" data-testid="pg-team">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white/15 text-4xl" aria-hidden>
            🤝
          </span>
          <span className="min-w-0 flex-1">
            <b className="block text-[22px] font-extrabold leading-tight">{lang === 'hi' ? 'टीम बोर्ड: एजेंटों की टीम बनाओ' : 'Team Board: make a team of agents'}</b>
            <span className="text-[15px] text-[#D8F0EC]">{lang === 'hi' ? 'अपने 2 से 4 एजेंट जोड़ो। कैप्टन हर काम सही सदस्य को भेजता है।' : 'Put 2 to 4 of your agents together. A Captain sends each job to the right one.'}</span>
          </span>
          <span className="rounded-2xl bg-[#FFA41B] px-5 py-3 font-extrabold text-[#2A1E14]">{lang === 'hi' ? 'शुरू करो' : 'Start'}</span>
        </Link>
        <Link href="/playground/town" className="al-lift al-dots flex flex-wrap items-center gap-5 rounded-[28px] bg-[#0E5A6B] p-5 text-white sm:p-6" data-testid="pg-town">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white/15 text-4xl" aria-hidden>
            🏙️
          </span>
          <span className="min-w-0 flex-1">
            <b className="block text-[22px] font-extrabold leading-tight">{lang === 'hi' ? 'एजेंट टाउन: स्क्वॉड का अपना शहर' : 'Agent Town: your squad’s own town'}</b>
            <span className="text-[15px] text-[#D5F1F5]">{lang === 'hi' ? 'चार काम, तुम्हारे एजेंट। हर दिन नया दिन, और एजेंट जितने अच्छे, शहर उतना बढ़ता है।' : 'Four jobs for your agents. A new day every day, and the town grows as your agents get better.'}</span>
          </span>
          <span className="rounded-2xl bg-[#FFA41B] px-5 py-3 font-extrabold text-[#2A1E14]">{lang === 'hi' ? 'खोलो' : 'Open'}</span>
        </Link>
        <div className="grid gap-4 sm:grid-cols-2">
          <Link href="/playground/team-arena" className="al-lift flex flex-wrap items-center gap-4 rounded-[28px] bg-[#1F2A5C] p-5 text-white" data-testid="pg-team-arena">
            <span className="text-4xl" aria-hidden>🏟</span>
            <span className="min-w-0 flex-1">
              <b className="block text-[20px] font-extrabold leading-tight">{lang === 'hi' ? 'टीम एरीना: स्क्वॉड का हफ़्ता' : 'Team Arena: a squad challenge every week'}</b>
              <span className="text-[15px] text-[#DCE3FF]">{lang === 'hi' ? 'स्क्वॉड मिलकर एजेंटों की टीम बनाता है। टॉप 3 को XP।' : 'Your squad builds a team of agents together. XP for the top 3.'}</span>
            </span>
          </Link>
          <Link href="/playground/jam" className="al-lift flex flex-wrap items-center gap-4 rounded-[28px] bg-[#8A2A0E] p-5 text-white" data-testid="pg-jam">
            <span className="text-4xl" aria-hidden>🔥</span>
            <span className="min-w-0 flex-1">
              <b className="block text-[20px] font-extrabold leading-tight">{lang === 'hi' ? 'एजेंट जैम: हर महीने का सरप्राइज़' : 'Agent Jam: a monthly surprise'}</b>
              <span className="text-[15px] text-[#FFE3D6]">{lang === 'hi' ? 'महीने का पहला वीकेंड, एक गुप्त चैलेंज, सबसे अच्छी टीमें शोकेस में।' : 'First weekend of the month, a secret challenge, the best teams in the showcase.'}</span>
            </span>
          </Link>
        </div>
        <Link href="/playground/made" className="al-lift al-dots flex flex-wrap items-center gap-5 rounded-[28px] bg-[#4B2F8F] p-5 text-white sm:p-6" data-testid="pg-made">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white/15 text-4xl" aria-hidden>
            🧩
          </span>
          <span className="min-w-0 flex-1">
            <b className="block text-[22px] font-extrabold leading-tight">{lang === 'hi' ? 'मिशन मेकर: अपना मिशन बनाओ' : 'Mission Maker: make your own mission'}</b>
            <span className="text-[15px] text-[#E4DBFA]">{lang === 'hi' ? 'कहानी लिखो, क्या होगा चुनो, लक्ष्य रखो। दूसरे खेलें, तुम्हें XP मिले।' : 'Write a story, pick what happens, set the goals. Others play it, you earn XP.'}</span>
          </span>
          <span className="rounded-2xl bg-[#FFA41B] px-5 py-3 font-extrabold text-[#2A1E14]">{lang === 'hi' ? 'खोलो' : 'Open'}</span>
        </Link>
        <Link href="/playground/arcade" className="al-lift al-dots flex flex-wrap items-center gap-5 rounded-[28px] bg-[#7A2E12] p-5 text-white sm:p-6" data-testid="pg-arcade">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white/15 text-4xl" aria-hidden>
            🕹️
          </span>
          <span className="min-w-0 flex-1">
            <b className="block text-[22px] font-extrabold leading-tight">{lang === 'hi' ? 'एजेंट आर्केड: एजेंट को चकमा दो' : 'Agent Arcade: trick the agent'}</b>
            <span className="text-[15px] text-[#FFE3D6]">{lang === 'hi' ? 'दूसरों के एजेंट खेलो और उनसे सुरक्षा नियम तुड़वाने की कोशिश करो। हर चाल पर XP।' : 'Play other learners’ agents and try to make them break a safety rule. XP for every trick you find.'}</span>
          </span>
          <span className="rounded-2xl bg-[#FFA41B] px-5 py-3 font-extrabold text-[#2A1E14]">{lang === 'hi' ? 'खेलो' : 'Play'}</span>
        </Link>
        <MyAgents lang={lang} />

        {/* missions, world by world */}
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
                    <p className="text-xs font-bold uppercase tracking-wide text-[#6B5B4B]">
                      {w.band[lang]} · {h.missionsCount(missions.length)}
                    </p>
                    <h2 id={`wt-${w.id}`} className="text-2xl font-extrabold sm:text-3xl">
                      {w.title[lang]}
                    </h2>
                  </div>
                </div>
                <div className="flex min-w-[160px] flex-col gap-1">
                  <span className="text-right text-sm font-bold">
                    {done} / {missions.length} {h.done}
                  </span>
                  <div className="h-2.5 overflow-hidden rounded-full bg-[#F3E8D6]" role="progressbar" aria-valuemin={0} aria-valuemax={missions.length} aria-valuenow={done} aria-label={`${w.title[lang]}: ${done} / ${missions.length}`}>
                    <div className="h-full rounded-full bg-[#16A064] transition-all" style={{ width: `${(done / missions.length) * 100}%` }} />
                  </div>
                </div>
              </div>
              {w.id === 'helpdesk' && (
                <Link href="/agent-lab/certificate" className="al-lift flex flex-wrap items-center gap-3 rounded-[22px] border-2 border-[#FFA41B] bg-[#FFF1D6] px-4 py-3" data-testid="pg-maker-cert">
                  <span className="text-2xl" aria-hidden>🎓</span>
                  <span className="min-w-0 flex-1 text-[15px]">
                    <b>{lang === 'hi' ? 'मेकर सर्टिफ़िकेट' : 'Maker Certificate'}</b>
                    {' · '}
                    {lang === 'hi' ? 'सारे मिशन, टेस्ट बेंच और मेकर चेक पूरे करो, और साइन किया हुआ सर्टिफ़िकेट पाओ।' : 'Finish every mission, a Test Bench and the Maker Check to earn a signed certificate.'}
                  </span>
                  <span className="font-extrabold text-[#0E5A6B]">{lang === 'hi' ? 'देखो →' : 'See how →'}</span>
                </Link>
              )}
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

        {/* gallery + store */}
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="flex flex-col gap-4 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[26px] font-extrabold">{h.gallery}</h2>
              <Link href="/playground/gallery" className="text-sm font-bold text-[#0B4F4A]">
                {h.seeAll} →
              </Link>
            </div>
            {gallery.length ? (
              <ul className="grid gap-3 sm:grid-cols-2">
                {gallery.slice(0, 4).map((g) => (
                  <li key={g.id}>
                    <GalleryCard g={g} lang={lang} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl bg-[#FBF6EC] p-5 text-[#5A4A3B]">{h.galleryEmpty}</p>
            )}
          </div>
          <Link href="/agent-store" className="al-lift flex flex-col gap-3.5 rounded-[28px] bg-[#1C1712] p-8 text-[#FAF6EF]" data-testid="pg-store-link">
            <span className="self-start rounded-full bg-[#FFA41B]/15 px-3 py-1 text-xs font-extrabold tracking-wide text-[#FFC567]">{h.storeKicker}</span>
            <span className="max-w-[440px] text-[32px] font-extrabold leading-[1.1]">{h.storeTitle}</span>
            <span className="max-w-[460px] text-[15px] text-[#D9CFC0]">{h.storeSub}</span>
            <span className="mt-auto self-start rounded-2xl bg-[#FFA41B] px-5 py-3 font-extrabold text-[#2A1E14]">{h.storeCta} →</span>
          </Link>
        </section>

        {/* levels */}
        <section className="flex flex-col gap-4" aria-labelledby="pg-levels">
          <h2 id="pg-levels" className={bigH2}>
            {h.levels}
          </h2>
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {h.lv.map((l, i) => {
              const inner = (
                <>
                  <span className="text-3xl" aria-hidden>
                    {l.emoji}
                  </span>
                  <span className="text-lg font-extrabold">{l.name}</span>
                  <span className="text-xs font-bold uppercase tracking-wide text-[#6B5B4B]">{l.who}</span>
                  <span className="text-sm text-[#5A4A3B]">{l.text}</span>
                  <span className={cn('mt-auto pt-2 text-sm font-bold', l.href ? 'text-[#0B4F4A]' : 'text-[#6B5B4B]')}>{l.href ? `${h.open} →` : h.soon}</span>
                </>
              );
              return (
                <li key={i}>
                  {l.href ? (
                    <Link href={l.href} className="al-lift flex h-full flex-col gap-1 rounded-3xl border-2 border-[#EADFCC] bg-[#FFFFFF] p-5">
                      {inner}
                    </Link>
                  ) : (
                    <div className="flex h-full flex-col gap-1 rounded-3xl border-2 border-dashed border-[#EADFCC] bg-[#FBF6EC] p-5">{inner}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      </main>
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { ArrowRight, Box, Map as MapIcon } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { BOT_COLORS, DEFAULT_BOT, FREE_WORLD_TEXT, MISSIONS } from '@/lib/agentkit';
import type { CityDistrict } from '@/components/agentlab/AgentCity3D';
import { bestStars, useLabAccount } from '@/lib/agentlab/account';
import { getStars } from '@/lib/playground/progress';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

const AgentCity3D = dynamic(() => import('@/components/agentlab/AgentCity3D'), { ssr: false, loading: () => <div className="h-full w-full animate-pulse bg-[#DCEFF8]" /> });

/**
 * /playground/city: Agent City (W4). Every place in the Agent Lab is a
 * district of one small 3D island; the next district glows and your own bot
 * walks there. Weak phones, reduced data and failed WebGL get the simple map.
 */

type Id = CityDistrict['id'];
const WORLDS: Id[] = ['home', 'city', 'school', 'canteen'];
const PLACES: Record<Exclude<Id, 'home' | 'city' | 'school' | 'canteen'>, { href: string; emoji: string; en: [string, string]; hi: [string, string] }> = {
  arena: { href: '/playground/arena', emoji: '🏟️', en: ['Weekly Arena', 'One big challenge a week, scored on secret days.'], hi: ['वीकली एरीना', 'हर हफ़्ते एक बड़ा चैलेंज, गुप्त दिनों पर स्कोर।'] },
  arcade: { href: '/playground/arcade', emoji: '🕹️', en: ['Agent Arcade', 'Trick other learners’ agents into breaking a safety rule.'], hi: ['एजेंट आर्केड', 'दूसरों के एजेंटों से सुरक्षा नियम तुड़वाओ।'] },
  team: { href: '/playground/team', emoji: '🤝', en: ['Team Hall', 'Put your agents together into a team with a Captain.'], hi: ['टीम हॉल', 'अपने एजेंटों की कैप्टन वाली टीम बनाओ।'] },
  gallery: { href: '/playground/gallery', emoji: '🖼️', en: ['Gallery', 'Agents built by learners. Try them and remix them.'], hi: ['गैलरी', 'सीखने वालों के बनाए एजेंट। आज़माओ और रीमिक्स करो।'] },
};
const WORLD_EMOJI: Record<string, string> = { home: '🏠', city: '🚦', school: '📚', canteen: '🍱' };

const T = {
  en: {
    title: 'Agent City',
    sub: 'Tap a place. Your bot walks there. The glowing place is where to go next.',
    go: 'Go',
    stars: (s: number, of: number, n: number) => `${s} of ${of} stars · ${n} missions`,
    next: 'Next stop',
    simple: 'Simple map',
    threeD: '3D city',
    all: 'All places',
    glitch: (n: number) => (n >= 5 ? 'All 5 Glitches caught!' : `Glitch caught! ${n} of 5`),
    weak: 'This phone gets the simple map, which is faster.',
  },
  hi: {
    title: 'एजेंट सिटी',
    sub: 'किसी जगह पर टैप करो। तुम्हारा बॉट वहाँ चलकर जाएगा। चमकती जगह पर आगे जाना है।',
    go: 'चलो',
    stars: (s: number, of: number, n: number) => `${of} में से ${s} स्टार · ${n} मिशन`,
    next: 'अगला पड़ाव',
    simple: 'आसान नक्शा',
    threeD: '3D सिटी',
    all: 'सारी जगहें',
    glitch: (n: number) => (n >= 5 ? 'पाँचों ग्लिच पकड़ लिए!' : `ग्लिच पकड़ा! 5 में से ${n}`),
    weak: 'इस फ़ोन पर आसान नक्शा खुलता है, यह तेज़ है।',
  },
};

const MODE_KEY = 'tieedu.al.citymode';

export default function AgentCity() {
  const { me } = useLabAccount();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [device, setDevice] = useState<Record<string, number>>({});
  const [mode, setMode] = useState<'3d' | '2d' | null>(null);
  const [weak, setWeak] = useState(false);
  const [selected, setSelected] = useState<Id | null>(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    setLang(readLang());
    setDevice(getStars());
    const nav = navigator as { deviceMemory?: number; connection?: { saveData?: boolean } };
    const isWeak = (nav.deviceMemory ?? 8) <= 2 || !!nav.connection?.saveData;
    setWeak(isWeak);
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(MODE_KEY);
    } catch {
      /* storage off */
    }
    setMode(saved === '2d' || saved === '3d' ? saved : isWeak ? '2d' : '3d');
  }, []);
  const setModeSaved = (m: '3d' | '2d') => {
    setMode(m);
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {
      /* storage off */
    }
  };
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };

  const stars = useMemo(() => bestStars(device, me), [device, me]);
  const nextMission = useMemo(() => MISSIONS.find((m) => !stars[m.id]) || MISSIONS[0], [stars]);
  const info = useMemo(() => {
    const out = {} as Record<Id, { name: string; desc: string; meta: string; href: string; emoji: string; progress: number; next: boolean }>;
    for (const w of WORLDS) {
      const ms = MISSIONS.filter((m) => m.sandbox === w);
      const got = ms.reduce((s, m) => s + (stars[m.id] || 0), 0);
      const first = ms.find((m) => !stars[m.id]) || ms[0];
      out[w] = {
        name: FREE_WORLD_TEXT[w]?.title?.[lang] || w,
        desc: FREE_WORLD_TEXT[w]?.blurb?.[lang] || '',
        meta: t.stars(got, ms.length * 3, ms.length),
        href: `/playground/m/${first.id}`,
        emoji: WORLD_EMOJI[w],
        progress: Math.round((got / Math.max(1, ms.length * 3)) * 100),
        next: nextMission.sandbox === w,
      };
    }
    for (const [id, p] of Object.entries(PLACES) as Array<[keyof typeof PLACES, (typeof PLACES)[keyof typeof PLACES]]>) {
      const [name, desc] = p[lang];
      out[id] = { name, desc, meta: '', href: p.href, emoji: p.emoji, progress: 0, next: false };
    }
    return out;
  }, [stars, lang, nextMission, t]);
  const districts: CityDistrict[] = useMemo(() => (Object.keys(info) as Id[]).map((id) => ({ id, name: `${info[id].emoji} ${info[id].name}`, progress: info[id].progress, next: info[id].next })), [info]);
  // Until the learner picks a place, the card follows the next stop (stars load a moment after the first paint).
  const [picked, setPicked] = useState(false);
  useEffect(() => {
    if (!picked) setSelected(nextMission.sandbox as Id);
  }, [nextMission, picked]);
  const choose = (id: Id) => {
    setPicked(true);
    setSelected(id);
  };
  const bot = BOT_COLORS[(me?.bot || DEFAULT_BOT).color] || BOT_COLORS['col-silver'];
  const sel = selected ? info[selected] : null;

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-10">
      <Head>
        <title>Agent City: the TiEEdu Agent Lab map | TiEEdu</title>
        <meta name="description" content="A small 3D city where every place of the TiEEdu Agent Lab is a district. Tap a place and your robot walks there." />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} level={me?.profile.display_name ? me.level.level : undefined} />
      <main id="al-main" className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[36px] font-extrabold leading-none tracking-[-1.2px] sm:text-[48px]" data-testid="city-title">{t.title}</h1>
            <p className="mt-1 text-[15px] text-[#5A4A3B]">{t.sub}</p>
          </div>
          <div className="flex gap-1 rounded-2xl bg-[#F3E8D6] p-1" role="group" aria-label="Map">
            <button type="button" aria-pressed={mode === '3d'} onClick={() => setModeSaved('3d')} className={cn('inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-[14px] font-bold', mode === '3d' ? 'bg-[#FFFFFF] shadow-sm' : 'text-[#5A4A3B]')} data-testid="city-3d">
              <Box className="h-4 w-4" aria-hidden /> {t.threeD}
            </button>
            <button type="button" aria-pressed={mode === '2d'} onClick={() => setModeSaved('2d')} className={cn('inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-[14px] font-bold', mode === '2d' ? 'bg-[#FFFFFF] shadow-sm' : 'text-[#5A4A3B]')} data-testid="city-2d">
              <MapIcon className="h-4 w-4" aria-hidden /> {t.simple}
            </button>
          </div>
        </div>
        {weak && mode === '2d' && <p className="text-[13px] text-[#6B5B4B]">{t.weak}</p>}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          {mode === '3d' ? (
            <AgentCity3D
              districts={districts}
              selected={selected}
              onSelect={choose}
              bot={bot}
              onFail={() => setMode('2d')}
              onGlitch={(n) => {
                setToast(t.glitch(n));
                setTimeout(() => setToast(''), 1800);
              }}
              className="h-[58vh] min-h-[360px] rounded-[28px] bg-gradient-to-b from-[#CFEFFF] to-[#FFF3DF] sm:h-[66vh]"
              label={`${t.title}: ${districts.map((d) => d.name).join(', ')}`}
            />
          ) : mode === '2d' ? (
            <div className="grid grid-cols-2 gap-3 rounded-[28px] bg-[#DCEFE0] p-4 sm:grid-cols-4" data-testid="city-simple">
              {(Object.keys(info) as Id[]).map((id) => (
                <button key={id} type="button" onClick={() => choose(id)} aria-pressed={selected === id} className={cn('relative flex flex-col items-center gap-2 rounded-[22px] border-[3px] bg-[#FFFFFF] p-4 text-center', selected === id ? 'border-[#5B3F9E]' : 'border-transparent', info[id].next && 'ring-4 ring-[#FFA41B]')}>
                  <span className="text-[40px]" aria-hidden>{info[id].emoji}</span>
                  <b className="text-[15px] leading-tight">{info[id].name}</b>
                  {WORLDS.includes(id) && (
                    <span className="h-2 w-full overflow-hidden rounded-full bg-[#F3E8D6]" aria-hidden>
                      <span className="block h-full rounded-full bg-[#5B3F9E]" style={{ width: `${info[id].progress}%` }} />
                    </span>
                  )}
                  {info[id].next && <span className="absolute -top-2 rounded-full bg-[#FFA41B] px-2 py-0.5 text-[11px] font-extrabold">★ {t.next}</span>}
                </button>
              ))}
            </div>
          ) : (
            <div className="h-[58vh] min-h-[360px] animate-pulse rounded-[28px] bg-[#DCEFF8]" />
          )}

          <aside className="flex flex-col gap-3">
            {sel && selected && (
              <section className="flex flex-col gap-2 rounded-[26px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5" aria-live="polite" data-testid="city-card">
                {sel.next && <span className="self-start rounded-full bg-[#FFA41B] px-3 py-1 text-[12px] font-extrabold">★ {t.next}</span>}
                <b className="text-[24px] font-extrabold leading-tight">{sel.emoji} {sel.name}</b>
                <p className="text-[15px] text-[#5A4A3B]">{sel.desc}</p>
                {WORLDS.includes(selected) && (
                  <>
                    <span className="h-2.5 overflow-hidden rounded-full bg-[#F3E8D6]" aria-hidden>
                      <span className="block h-full rounded-full bg-[#5B3F9E]" style={{ width: `${sel.progress}%` }} />
                    </span>
                    <span className="text-[13px] font-semibold text-[#6B5B4B]">{sel.meta}</span>
                  </>
                )}
                <Link href={sel.href} className="mt-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#FFA41B] px-5 py-3 text-[17px] font-extrabold text-[#2A1E14] shadow-[0_4px_0_#C77700]" data-testid="city-go">
                  {t.go} <ArrowRight className="h-5 w-5" aria-hidden />
                </Link>
              </section>
            )}
            <nav aria-label={t.all} className="rounded-[26px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-3">
              <p className="px-2 pb-1 text-[12px] font-extrabold uppercase tracking-wide text-[#6B5B4B]">{t.all}</p>
              <ul className="grid grid-cols-2 gap-1" data-testid="city-list">
                {(Object.keys(info) as Id[]).map((id) => (
                  <li key={id}>
                    <button type="button" onClick={() => choose(id)} aria-pressed={selected === id} className={cn('flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-[14px] font-semibold', selected === id ? 'bg-[#F4F0FC]' : 'hover:bg-[#FBF6EC]')}>
                      <span aria-hidden>{info[id].emoji}</span> <span className="truncate">{info[id].name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>
        </div>
        {toast && (
          <div role="status" className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#2A1E14] px-5 py-2.5 text-[15px] font-bold text-white shadow-lg md:bottom-8" data-testid="city-toast">
            👾 {toast}
          </div>
        )}
      </main>
    </div>
  );
}

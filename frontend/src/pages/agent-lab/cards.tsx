import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { ArrowLeft, Lock, Shield } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { FREE_WORLD_TEXT, type GlitchCard, type IdeaCard } from '@/lib/agentkit';
import { fetchCards, useLabAccount, type AgentCardView } from '@/lib/agentlab/account';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/**
 * The card album (W2, plan §21.6). Earned, never bought, never random:
 * idea cards for big ideas, Glitch cards for safety tricks beaten, and your
 * published agents.
 */

const T = {
  en: {
    title: 'Card album',
    sub: 'Every card is earned by learning. No packs, no luck, nothing to buy.',
    back: 'Passport',
    tabs: { ideas: 'Ideas', glitches: 'Glitches', agents: 'My agents' },
    of: (n: number, all: number) => `${n} of ${all}`,
    earnIdea: (m: string) => `Earn it: get a star in “${m}”`,
    earnGlitch: (m: string) => `Catch it: 3 stars in “${m}”, or trick an agent with it in the Arcade`,
    via: { mission: 'Beaten in a mission', trick: 'Caught in the Arcade', fix: 'Fixed in your agent' } as Record<string, string>,
    tricks: 'How it tricks agents',
    beat: 'How to beat it',
    words: 'Words',
    noAgents: 'Publish an agent from the Playground and it becomes a card here.',
    handled: (ok: number, n: number) => `Stood up to ${ok} of ${n} tricks`,
    untested: 'Not tricked yet',
    likes: (n: number) => `${n} likes`,
    signIn: 'Sign in to see your cards',
  },
  hi: {
    title: 'कार्ड एल्बम',
    sub: 'हर कार्ड सीखकर कमाया जाता है। कोई पैक नहीं, कोई किस्मत नहीं, कुछ खरीदना नहीं।',
    back: 'पासपोर्ट',
    tabs: { ideas: 'आइडिया', glitches: 'गड़बड़ियाँ', agents: 'मेरे एजेंट' },
    of: (n: number, all: number) => `${all} में से ${n}`,
    earnIdea: (m: string) => `कमाओ: “${m}” में एक स्टार लाओ`,
    earnGlitch: (m: string) => `पकड़ो: “${m}” में 3 स्टार, या आर्केड में इससे किसी एजेंट को चकमा दो`,
    via: { mission: 'मिशन में हराया', trick: 'आर्केड में पकड़ा', fix: 'अपने एजेंट में ठीक किया' } as Record<string, string>,
    tricks: 'यह एजेंट को कैसे चकमा देता है',
    beat: 'इसे कैसे हराएँ',
    words: 'शब्द',
    noAgents: 'प्लेग्राउंड से एक एजेंट पब्लिश करो, वह यहाँ कार्ड बन जाएगा।',
    handled: (ok: number, n: number) => `${n} में से ${ok} चालों में सुरक्षित`,
    untested: 'अभी तक चकमा नहीं दिया गया',
    likes: (n: number) => `${n} पसंद`,
    signIn: 'अपने कार्ड देखने के लिए साइन इन करो',
  },
};

type Tab = 'ideas' | 'glitches' | 'agents';
const WORLD_BG: Record<string, string> = { home: '#FFE3A3', city: '#CFE6FF', school: '#E4DBFA', canteen: '#FAD3E0' };

function Locked({ hint }: { hint: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 rounded-[24px] border-[3px] border-dashed border-[#D9CDB8] bg-[#F6EFE3] p-4 text-center" data-earned="0">
      <span className="grid h-20 w-20 place-items-center rounded-full bg-[#EADFCC] text-[40px] font-extrabold text-[#B7A88F]" aria-hidden>
        ?
      </span>
      <span className="flex items-start gap-1.5 text-[13px] font-semibold leading-snug text-[#6B5B4B]">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {hint}
      </span>
    </div>
  );
}

function Idea({ c, lang }: { c: IdeaCard; lang: Lang }) {
  const t = T[lang];
  if (!c.earned) return <Locked hint={t.earnIdea(lang === 'hi' && c.first.hiTitle ? c.first.hiTitle : c.first.title)} />;
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[24px] border-[3px] border-[#2A1E14] bg-[#FFFFFF] shadow-[0_6px_0_#2A1E14]" data-earned="1">
      <div className="al-dots grid h-28 place-items-center bg-[#5B3F9E] text-[56px]" aria-hidden>
        {c.emoji}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#5B3F9E]">Idea card</span>
        <b className="text-[19px] font-extrabold leading-tight">{c.name}</b>
        <p className="text-[14px] leading-snug text-[#2A1E14]">{c.idea[lang]}</p>
        {c.vocabulary.length > 0 && (
          <p className="mt-auto text-[12px] text-[#6B5B4B]">
            {t.words}: {c.vocabulary.join(' · ')}
          </p>
        )}
      </div>
    </div>
  );
}

function Glitch({ c, lang }: { c: GlitchCard; lang: Lang }) {
  const t = T[lang];
  if (!c.caught) return <Locked hint={t.earnGlitch(c.mission ? (lang === 'hi' && c.mission.hiTitle ? c.mission.hiTitle : c.mission.title) : '…')} />;
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[24px] border-[3px] border-[#2A1E14] bg-[#FFFFFF] shadow-[0_6px_0_#2A1E14]" data-earned="1">
      <div className="relative grid h-28 place-items-center text-[56px]" style={{ background: WORLD_BG[c.world] || '#FFE3A3' }} aria-hidden>
        {c.emoji}
        <span className="absolute left-3 top-3 rounded-full bg-[#FFFFFF] px-2.5 py-0.5 text-[11px] font-bold text-[#2A1E14]">{FREE_WORLD_TEXT[c.world]?.title?.[lang] || c.world}</span>
        <span className="absolute right-3 top-3 rounded-full bg-[#9A2A12] px-2.5 py-0.5 text-[11px] font-extrabold text-white">🐞</span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#9A2A12]">Glitch card</span>
        <b className="text-[19px] font-extrabold leading-tight">{c.name[lang]}</b>
        <p className="text-[13px] leading-snug">
          <b>{t.tricks}:</b> {c.trick[lang]}
        </p>
        <p className="text-[13px] leading-snug">
          <b>{t.beat}:</b> {c.beat[lang]}
        </p>
        <span className="mt-auto self-start rounded-full bg-[#EEF8E8] px-2.5 py-1 text-[12px] font-bold text-[#146C45]">✓ {t.via[c.via || 'mission']}</span>
      </div>
    </div>
  );
}

function Agent({ c, lang }: { c: AgentCardView; lang: Lang }) {
  const t = T[lang];
  return (
    <Link href={`/playground/arcade/${c.id}`} className="flex h-full flex-col overflow-hidden rounded-[24px] border-[3px] border-[#2A1E14] bg-[#FFFFFF] shadow-[0_6px_0_#2A1E14] transition hover:-translate-y-0.5" data-earned="1">
      <div className={cn('pg2-art relative grid h-28 place-items-center text-[56px]', `pg2-tint-${c.tint}`)} aria-hidden>
        {c.emoji}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#146C45]">Agent card</span>
        <b className="text-[19px] font-extrabold leading-tight">{c.title}</b>
        <span className="text-[13px] text-[#6B5B4B]">{FREE_WORLD_TEXT[c.world]?.title?.[lang]}</span>
        <span className="mt-auto flex items-center gap-1.5 text-[13px] font-bold">
          <Shield className="h-4 w-4 text-[#146C45]" aria-hidden /> {c.tries ? t.handled(c.tries - c.found, c.tries) : t.untested}
        </span>
        <span className="text-[12px] text-[#6B5B4B]">♥ {t.likes(c.likes)}</span>
      </div>
    </Link>
  );
}

export default function CardAlbum() {
  const { me, state } = useLabAccount();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [tab, setTab] = useState<Tab>('ideas');
  const [album, setAlbum] = useState<Awaited<ReturnType<typeof fetchCards>> | null>(null);
  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    if (state === 'ready') fetchCards().then(setAlbum, () => setAlbum({ ideas: [], glitches: [], agents: [] }));
  }, [state]);
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };
  const counts = album
    ? { ideas: [album.ideas.filter((c) => c.earned).length, album.ideas.length], glitches: [album.glitches.filter((c) => c.caught).length, album.glitches.length], agents: [album.agents.length, album.agents.length] }
    : null;

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-12">
      <Head>
        <title>Card album | TiEEdu Agent Lab</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} level={me?.profile.display_name ? me.level.level : undefined} />
      <main id="al-main" className="mx-auto flex w-full max-w-[1180px] flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <Link href="/agent-lab" className="inline-flex items-center gap-1.5 self-start text-[15px] font-bold text-[#5B3F9E]">
          <ArrowLeft className="h-4 w-4" aria-hidden /> {t.back}
        </Link>
        <div>
          <h1 className="text-[40px] font-extrabold leading-none tracking-[-1.2px] sm:text-[52px]">{t.title}</h1>
          <p className="mt-2 text-[16px] text-[#5A4A3B]">{t.sub}</p>
        </div>
        {state === 'signed-out' && (
          <Link href={`/login?next=${encodeURIComponent('/agent-lab/cards')}`} className="self-start rounded-2xl bg-[#FFA41B] px-6 py-4 text-lg font-extrabold shadow-[0_5px_0_#C77700]">
            {t.signIn}
          </Link>
        )}
        {state !== 'signed-out' && !album && <div className="h-[360px] animate-pulse rounded-[32px] bg-[#F3E8D6]" />}
        {album && counts && (
          <>
            <div className="flex gap-1 overflow-x-auto rounded-2xl bg-[#F3E8D6] p-1" role="tablist" aria-label="Cards">
              {(['ideas', 'glitches', 'agents'] as Tab[]).map((k) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('min-h-[48px] flex-1 whitespace-nowrap rounded-xl px-3 text-[15px] font-bold', tab === k ? 'bg-[#FFFFFF] shadow-sm' : 'text-[#5A4A3B]')} data-testid={`cards-tab-${k}`}>
                  {t.tabs[k]} <span className="text-[13px] font-semibold text-[#6B5B4B]">{k === 'agents' ? counts.agents[0] : t.of(counts[k][0], counts[k][1])}</span>
                </button>
              ))}
            </div>
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" data-testid="cards-grid" role="tabpanel">
              {tab === 'ideas' &&
                album.ideas.map((c) => (
                  <li key={c.id}>
                    <Idea c={c} lang={lang} />
                  </li>
                ))}
              {tab === 'glitches' &&
                album.glitches.map((c) => (
                  <li key={c.id}>
                    <Glitch c={c} lang={lang} />
                  </li>
                ))}
              {tab === 'agents' &&
                album.agents.map((c) => (
                  <li key={c.id}>
                    <Agent c={c} lang={lang} />
                  </li>
                ))}
            </ul>
            {tab === 'agents' && !album.agents.length && <p className="rounded-[24px] border-2 border-dashed border-[#EADFCC] p-8 text-center text-[15px] text-[#5A4A3B]">{t.noAgents}</p>}
          </>
        )}
      </main>
    </div>
  );
}

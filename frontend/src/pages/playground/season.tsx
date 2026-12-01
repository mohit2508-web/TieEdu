import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Calendar, Lock, Sparkles } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { MyBot } from '@/components/agentlab/MyBot';
import { DEFAULT_BOT, botPart } from '@/lib/agentkit';
import { fetchSeason, useLabAccount, type SeasonView } from '@/lib/agentlab/account';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/** /playground/season: the season, the free pass (30 tiers) and the weekly story (W3). */

const T = {
  en: {
    free: 'Free season pass',
    starts: (d: string) => `Starts ${d}`,
    ends: (d: string) => `Ends ${d}`,
    in: (n: number) => `in ${n} day${n === 1 ? '' : 's'}`,
    tier: (t: number, of: number) => `Tier ${t} of ${of}`,
    xp: (into: number, need: number) => `${into} / ${need} XP to the next tier`,
    how: 'Earn XP anywhere in the Agent Lab (missions, quests, Arcade, Arena, teams) to climb. Every reward is free. Nothing is for sale.',
    rewards: 'Rewards',
    story: 'The story',
    week: (n: number) => `Week ${n}`,
    soon: 'Opens later in the season',
    signIn: 'Sign in to climb the season pass',
    play: 'Play now',
    none: 'No season is planned right now.',
    titleNow: (t: string) => `Your title: ${t}`,
  },
  hi: {
    free: 'मुफ़्त सीज़न पास',
    starts: (d: string) => `${d} से शुरू`,
    ends: (d: string) => `${d} को खत्म`,
    in: (n: number) => `${n} दिन में`,
    tier: (t: number, of: number) => `${of} में से टियर ${t}`,
    xp: (into: number, need: number) => `अगले टियर तक ${into} / ${need} XP`,
    how: 'एजेंट लैब में कहीं भी XP कमाओ (मिशन, क्वेस्ट, आर्केड, एरीना, टीम) और ऊपर चढ़ो। हर इनाम मुफ़्त है। कुछ भी बिकाऊ नहीं।',
    rewards: 'इनाम',
    story: 'कहानी',
    week: (n: number) => `हफ़्ता ${n}`,
    soon: 'सीज़न में आगे खुलेगा',
    signIn: 'सीज़न पास में चढ़ने के लिए साइन इन करो',
    play: 'अभी खेलो',
    none: 'अभी कोई सीज़न तय नहीं है।',
    titleNow: (t: string) => `तुम्हारी उपाधि: ${t}`,
  },
};

const fmt = (iso: string, lang: Lang) => new Date(iso).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });

export default function SeasonPage() {
  const { me, state } = useLabAccount();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [pub, setPub] = useState<SeasonView | null | undefined>(undefined);
  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    if (state === 'signed-out' || state === 'error') fetchSeason().then(setPub, () => setPub(null));
  }, [state]);
  const s = me?.season ?? pub;
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };
  const days = s ? Math.max(0, Math.ceil((Date.parse(s.live ? s.ends_at : s.starts_at) - Date.now()) / 864e5)) : 0;
  const look = me?.bot || DEFAULT_BOT;

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-12">
      <Head>
        <title>Season 1: Republic Day Parade | TiEEdu Agent Lab</title>
        <meta name="description" content="A free season pass for the TiEEdu Agent Lab. Build AI agents, earn XP and unlock parade parts for your robot." />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} level={me?.profile.display_name ? me.level.level : undefined} />
      <main id="al-main" className="mx-auto flex w-full max-w-[1180px] flex-col gap-7 px-4 py-6 sm:px-6 sm:py-8">
        {s === undefined && <div className="h-[320px] animate-pulse rounded-[36px] bg-[#F3E8D6]" />}
        {s === null && <p className="rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-8 text-center">{t.none}</p>}
        {s && (
          <>
            <section className="flex flex-wrap items-center justify-between gap-6 rounded-[36px] p-7 text-white sm:p-11" style={{ background: 'linear-gradient(135deg, #E2843A 0%, #B5482A 50%, #1F2A5C 100%)' }} data-testid="season-hero">
              <div className="flex max-w-2xl flex-col gap-3">
                <span className="inline-flex items-center gap-2 self-start rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-bold">
                  <Sparkles className="h-4 w-4" aria-hidden /> {t.free}
                </span>
                <h1 className="text-[36px] font-extrabold leading-none tracking-[-1.2px] text-white sm:text-[52px]" data-testid="season-title">
                  {s.emoji} {s.title[lang]}
                </h1>
                <p className="text-[16px] leading-relaxed text-[#FFE9D6]">{s.blurb[lang]}</p>
                <span className="inline-flex items-center gap-2 text-[15px] font-bold text-[#FFD36B]" data-testid="season-when">
                  <Calendar className="h-4 w-4" aria-hidden /> {s.live ? `${t.ends(fmt(s.ends_at, lang))} · ${t.in(days)}` : `${t.starts(fmt(s.starts_at, lang))} · ${t.in(days)}`}
                </span>
              </div>
              <div className="grid place-items-center rounded-[28px] bg-white/10 px-5 py-3">
                <MyBot look={{ ...look, antenna: 'ant-plume', extra: 'x-drum' }} size={150} wave title="Parade bot" />
              </div>
            </section>

            <section className="flex flex-col gap-3 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5" aria-labelledby="se-tier" data-testid="season-tier">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="se-tier" className="text-[24px] font-extrabold">{t.tier(s.tier, s.tiers)}</h2>
                {s.title_now && <span className="rounded-full bg-[#FFF1D6] px-3 py-1 text-[14px] font-bold">🎖️ {t.titleNow(s.title_now)}</span>}
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-[#F3E8D6]" role="progressbar" aria-valuemin={0} aria-valuemax={s.tiers} aria-valuenow={s.tier}>
                <div className="h-full rounded-full bg-[#E2843A]" style={{ width: `${(s.tier / s.tiers) * 100}%` }} />
              </div>
              {s.live && s.tier < s.tiers && <span className="text-[13px] text-[#6B5B4B]">{t.xp(s.into, s.xp_per_tier)}</span>}
              <p className="text-[14px] text-[#5A4A3B]">{t.how}</p>
              {state === 'signed-out' ? (
                <Link href={`/login?next=${encodeURIComponent('/playground/season')}`} className="self-start rounded-2xl bg-[#FFA41B] px-5 py-3 font-extrabold shadow-[0_4px_0_#C77700]">{t.signIn}</Link>
              ) : (
                <Link href="/playground" className="self-start rounded-2xl bg-[#FFA41B] px-5 py-3 font-extrabold shadow-[0_4px_0_#C77700]">{t.play}</Link>
              )}
            </section>

            <section className="flex flex-col gap-3" aria-labelledby="se-rewards">
              <h2 id="se-rewards" className="text-[26px] font-extrabold tracking-[-0.6px]">{t.rewards}</h2>
              <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" data-testid="season-rewards">
                {s.rewards.map((r) => {
                  const got = s.tier >= r.tier;
                  const part = r.kind === 'part' ? botPart(r.id) : undefined;
                  return (
                    <li key={`${r.tier}-${r.id}`} className={cn('flex flex-col items-center gap-2 rounded-[22px] border-2 p-3 text-center', got ? 'border-[#E2843A] bg-[#FFF4EA]' : 'border-[#EADFCC] bg-[#FFFFFF]')} data-got={got ? '1' : '0'}>
                      <span className="rounded-full bg-[#2A1E14] px-2.5 py-0.5 text-[12px] font-extrabold text-white">{lang === 'hi' ? `टियर ${r.tier}` : `Tier ${r.tier}`}</span>
                      {part ? (
                        <span className={cn(!got && 'opacity-50 grayscale')}>
                          <MyBot look={{ ...look, [part.kind]: part.id }} size={70} title={part.name[lang]} />
                        </span>
                      ) : (
                        <span className="grid h-[77px] place-items-center text-[40px]" aria-hidden>{r.kind === 'badge' ? '🏅' : '🎖️'}</span>
                      )}
                      <b className="text-[13px] leading-tight">{r.name[lang]}</b>
                      {!got && <Lock className="h-4 w-4 text-[#A89880]" aria-label="Locked" />}
                    </li>
                  );
                })}
              </ol>
            </section>

            <section className="flex flex-col gap-3" aria-labelledby="se-story">
              <h2 id="se-story" className="text-[26px] font-extrabold tracking-[-0.6px]">{t.story}</h2>
              <ol className="flex flex-col gap-2" data-testid="season-episodes">
                {s.episodes.map((e, i) => {
                  const open = i < s.episodes_open;
                  return (
                    <li key={i} className={cn('flex gap-3 rounded-[20px] border-2 p-4', open ? 'border-[#EADFCC] bg-[#FFFFFF]' : 'border-dashed border-[#E2D6C2] bg-[#FBF6EC]')} data-open={open ? '1' : '0'}>
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FFE3A3] text-[14px] font-extrabold">{i + 1}</span>
                      <span>
                        <span className="text-[12px] font-extrabold uppercase tracking-wide text-[#8A5A10]">{t.week(i + 1)}</span>
                        <b className="block text-[17px]">{e.title[lang]}</b>
                        <span className="text-[14px] text-[#5A4A3B]">{open ? e.story[lang] : t.soon}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

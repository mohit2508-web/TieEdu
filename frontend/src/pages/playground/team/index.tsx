import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Star, Users } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { FREE_WORLD_TEXT, TEAM_MISSIONS } from '@/lib/agentkit';
import { useLabAccount } from '@/lib/agentlab/account';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/** /playground/team: team missions for the Team Board (W3). */

const T = {
  en: {
    kicker: 'Team Board',
    title: 'Agents work better as a team',
    sub: 'One agent cannot do everything. Put 2 to 4 agents together, and a Captain sends each job to the right one. This is how real multi-agent systems work.',
    members: (n: number) => `Needs at least ${n} team members`,
    open: 'Build the team',
  },
  hi: {
    kicker: 'टीम बोर्ड',
    title: 'एजेंट टीम में बेहतर काम करते हैं',
    sub: 'एक एजेंट सब कुछ नहीं कर सकता। 2 से 4 एजेंट साथ रखो, और एक कैप्टन हर काम सही सदस्य को भेजता है। असली मल्टी-एजेंट सिस्टम ऐसे ही चलते हैं।',
    members: (n: number) => `कम से कम ${n} सदस्य चाहिए`,
    open: 'टीम बनाओ',
  },
};

export default function TeamMissions() {
  const { me } = useLabAccount();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  useEffect(() => setLang(readLang()), []);
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };
  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-12">
      <Head>
        <title>Team Board: multi-agent missions for kids | TiEEdu</title>
        <meta name="description" content="Kids combine their own AI agents into a team with a Captain that routes each job. Learn how multi-agent systems work." />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} level={me?.profile.display_name ? me.level.level : undefined} />
      <main id="al-main" className="pg2 mx-auto flex w-full max-w-[1180px] flex-col gap-7 px-4 py-6 sm:px-6 sm:py-8">
        <section className="al-dots flex flex-col gap-3 rounded-[36px] bg-[#0B4F4A] p-7 text-white sm:p-11">
          <span className="inline-flex items-center gap-2 self-start rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-bold">
            <Users className="h-4 w-4" aria-hidden /> {t.kicker}
          </span>
          <h1 className="text-[38px] font-extrabold leading-none tracking-[-1.4px] text-white sm:text-[54px]">{t.title}</h1>
          <p className="max-w-3xl text-[17px] leading-relaxed text-[#D8F0EC]">{t.sub}</p>
        </section>
        <ul className="grid gap-5 sm:grid-cols-2" data-testid="team-list">
          {TEAM_MISSIONS.map((m) => {
            const got = me?.stars[m.id] || 0;
            return (
              <li key={m.id}>
                <Link href={`/playground/team/${m.id}`} className="al-lift flex h-full flex-col gap-3 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5">
                  <span className="text-[13px] font-bold text-[#6B5B4B]">{FREE_WORLD_TEXT[m.sandbox]?.title?.[lang]}</span>
                  <b className="text-[24px] font-extrabold leading-tight">{lang === 'hi' && m.hi ? m.hi.title : m.title}</b>
                  <span className="text-[15px] text-[#5A4A3B]">{lang === 'hi' && m.hi ? m.hi.pitch : m.pitch}</span>
                  <span className="flex flex-wrap gap-2">
                    {m.team!.starters.map((s) => (
                      <span key={s.name} className="rounded-full bg-[#EAF4F1] px-3 py-1 text-[13px] font-bold">
                        {s.emoji} {s.name}
                      </span>
                    ))}
                  </span>
                  <span className="mt-auto flex items-center justify-between pt-2">
                    <span className="flex gap-0.5" aria-label={`${got} stars`}>
                      {[1, 2, 3].map((i) => <Star key={i} className={cn('h-5 w-5', i <= got ? 'fill-[#FFA41B] text-[#C77700]' : 'text-[#EADFCC]')} aria-hidden />)}
                    </span>
                    <span className="rounded-xl bg-[#0B4F4A] px-4 py-2 text-[14px] font-extrabold text-white">{t.open}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </main>
    </div>
  );
}

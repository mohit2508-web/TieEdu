import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { Users } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { ContestBoard, ContestMineCard, ContestScenarioCard, timeLeft } from '@/components/agentlab/ContestBits';
import { useAuth } from '@/context/AuthContext';
import { useLabAccount } from '@/lib/agentlab/account';
import { getTeamArena, type TeamArenaNow } from '@/lib/playground/contests';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';

/** /playground/team-arena (W5): one team scenario a week for squads, scored on secret days. */

const T = {
  en: {
    kicker: 'Team Arena',
    title: 'Squads, build your best team',
    sub: 'Every week one big job needs a team of agents. Your squad builds it together and enters up to 5 times. The best entry counts.',
    rules: ['Use agents your squad built: no ready-made starters.', 'Scored on 5 secret days, so the team must work on any day.', 'The top 3 squads: every member gets 80 XP.'],
    closes: (s: string) => `Closes in ${s}`,
    last: (r: number, t: number) => `Last week your squad finished #${r} of ${t}.`,
    lastTop: 'Top 3! Every member got 80 XP.',
    error: 'The Team Arena could not be loaded. Try again.',
  },
  hi: {
    kicker: 'टीम एरीना',
    title: 'स्क्वॉड, अपनी सबसे अच्छी टीम बनाओ',
    sub: 'हर हफ़्ते एक बड़े काम के लिए एजेंटों की टीम चाहिए। तुम्हारा स्क्वॉड मिलकर बनाता है और 5 बार तक भेज सकता है। सबसे अच्छी एंट्री गिनी जाती है।',
    rules: ['अपने स्क्वॉड के बनाए एजेंट लो: तैयार स्टार्टर नहीं।', '5 गुप्त दिनों पर जाँच होती है, इसलिए टीम हर दिन काम करनी चाहिए।', 'टॉप 3 स्क्वॉड: हर सदस्य को 80 XP।'],
    closes: (s: string) => `${s} में बंद`,
    last: (r: number, t: number) => `पिछले हफ़्ते तुम्हारा स्क्वॉड ${t} में #${r} रहा।`,
    lastTop: 'टॉप 3! हर सदस्य को 80 XP मिले।',
    error: 'टीम एरीना नहीं खुल पाया। फिर कोशिश करो।',
  },
};

export default function TeamArena() {
  const { user } = useAuth();
  const { me } = useLabAccount();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [data, setData] = useState<TeamArenaNow | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    getTeamArena().then(setData, () => setErr(true));
  }, [user]);
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };
  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-12">
      <Head>
        <title>Team Arena: squads of AI agents | TiEEdu Agent Lab</title>
        <meta name="description" content="A weekly challenge where squads of young learners build a team of AI agents together, scored on secret days." />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} level={me?.profile.display_name ? me.level.level : undefined} />
      <main id="al-main" className="mx-auto flex w-full max-w-[1080px] flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <section className="al-dots flex flex-col gap-3 rounded-[36px] p-7 text-white sm:p-10" style={{ background: '#1F2A5C' }}>
          <span className="inline-flex items-center gap-2 self-start rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-bold">
            <Users className="h-4 w-4" aria-hidden /> {t.kicker}
            {data && <span className="ml-1 rounded-full bg-[#FFA41B] px-2 text-[#2A1E14]">{t.closes(timeLeft(data.closes_at, lang))}</span>}
          </span>
          <h1 className="text-[36px] font-extrabold leading-none tracking-[-1.2px] text-white sm:text-[50px]">{t.title}</h1>
          <p className="max-w-2xl text-[17px] text-[#DCE3FF]">{t.sub}</p>
          <ul className="mt-1 grid gap-2 sm:grid-cols-3">
            {t.rules.map((x) => (
              <li key={x} className="rounded-2xl bg-white/10 px-3 py-2 text-[14px]">
                {x}
              </li>
            ))}
          </ul>
        </section>
        {err && <p role="alert" className="rounded-2xl bg-[#FFE3DA] px-4 py-3 font-semibold text-[#9A2A12]">{t.error}</p>}
        {!data && !err && <div className="h-64 animate-pulse rounded-[28px] bg-[#F3EADB]" />}
        {data && (
          <>
            {data.last && (
              <p className="rounded-2xl bg-[#EEF8E8] px-4 py-3 text-[15px] font-bold text-[#146C45]" data-testid="contest-last">
                {t.last(data.last.rank, data.last.total)} {data.last.top && t.lastTop}
              </p>
            )}
            <ContestMineCard mine={data.mine} squad={data.squad} signedIn={!!user} lang={lang} next="/playground/team-arena" />
            <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
              <ContestScenarioCard s={data.scenario} lang={lang} tint="#1F2A5C" />
              <ContestBoard rows={data.board} squad={data.squad} lang={lang} />
            </div>
          </>
        )}
      </main>
    </div>
  );
}

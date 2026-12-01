import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { Flame, Gift } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { ContestBoard, ContestMineCard, ContestScenarioCard, timeLeft } from '@/components/agentlab/ContestBits';
import { useAuth } from '@/context/AuthContext';
import { useLabAccount } from '@/lib/agentlab/account';
import { getJam, type JamNow } from '@/lib/playground/contests';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';

/** /playground/jam (W5): the Agent Jam, the first weekend of every month, with a surprise team challenge. */

const T = {
  en: {
    kicker: 'Agent Jam',
    title: 'One weekend. One surprise. Your squad.',
    sub: 'On the first weekend of every month, a surprise challenge opens. Squads have two days to build a team of agents for it. The best teams go to the showcase.',
    soon: 'The next Jam opens in',
    soonSub: 'The challenge stays a secret until then. Get your squad ready and build agents in every world.',
    open: 'The Jam is open!',
    closes: (s: string) => `Closes in ${s}`,
    rules: ['Squads only, with agents your squad built.', 'Up to 5 entries, scored on 5 secret days.', 'The top 3 squads: every member gets 120 XP and a place in the showcase.'],
    showcase: 'Showcase',
    showcaseEmpty: 'The best teams of every Jam appear here.',
    month: (m: string) => new Date(`${m}-15T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
    error: 'The Agent Jam could not be loaded. Try again.',
  },
  hi: {
    kicker: 'एजेंट जैम',
    title: 'एक वीकेंड। एक सरप्राइज़। तुम्हारा स्क्वॉड।',
    sub: 'हर महीने के पहले वीकेंड पर एक सरप्राइज़ चैलेंज खुलता है। स्क्वॉड के पास उसके लिए एजेंटों की टीम बनाने को दो दिन होते हैं। सबसे अच्छी टीमें शोकेस में जाती हैं।',
    soon: 'अगला जैम खुलेगा',
    soonSub: 'तब तक चैलेंज गुप्त रहता है। अपने स्क्वॉड को तैयार करो और हर दुनिया में एजेंट बनाओ।',
    open: 'जैम खुला है!',
    closes: (s: string) => `${s} में बंद`,
    rules: ['सिर्फ़ स्क्वॉड, अपने बनाए एजेंटों के साथ।', '5 एंट्री तक, 5 गुप्त दिनों पर जाँच।', 'टॉप 3 स्क्वॉड: हर सदस्य को 120 XP और शोकेस में जगह।'],
    showcase: 'शोकेस',
    showcaseEmpty: 'हर जैम की सबसे अच्छी टीमें यहाँ दिखेंगी।',
    month: (m: string) => new Date(`${m}-15T00:00:00Z`).toLocaleDateString('hi-IN', { month: 'long', year: 'numeric' }),
    error: 'एजेंट जैम नहीं खुल पाया। फिर कोशिश करो।',
  },
};

export default function AgentJam() {
  const { user } = useAuth();
  const { me } = useLabAccount();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [data, setData] = useState<JamNow | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    getJam().then(setData, () => setErr(true));
  }, [user]);
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };
  const open = data?.state === 'open';
  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-12">
      <Head>
        <title>Agent Jam: a monthly AI agent challenge for squads | TiEEdu</title>
        <meta name="description" content="On the first weekend of every month, squads of young learners build a team of AI agents for a surprise challenge." />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} level={me?.profile.display_name ? me.level.level : undefined} />
      <main id="al-main" className="mx-auto flex w-full max-w-[1080px] flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <section className="al-dots flex flex-col gap-3 rounded-[36px] p-7 text-white sm:p-10" style={{ background: '#8A2A0E' }}>
          <span className="inline-flex items-center gap-2 self-start rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-bold">
            <Flame className="h-4 w-4" aria-hidden /> {t.kicker}
          </span>
          <h1 className="text-[36px] font-extrabold leading-none tracking-[-1.2px] text-white sm:text-[50px]">{t.title}</h1>
          <p className="max-w-2xl text-[17px] text-[#FFE3D6]">{t.sub}</p>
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
        {data && !open && (
          <section className="flex flex-col items-center gap-2 rounded-[28px] border-2 border-dashed border-[#E8B9A5] bg-[#FFFFFF] p-8 text-center" data-testid="jam-soon">
            <Gift className="h-10 w-10 text-[#8A2A0E]" aria-hidden />
            <p className="text-[15px] font-bold text-[#6B5B4B]">{t.soon}</p>
            <b className="text-[34px] font-extrabold leading-none">{timeLeft(data.opens_at, lang)}</b>
            <p className="text-[14px] text-[#6B5B4B]">
              {new Date(data.opens_at).toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}
            </p>
            <p className="max-w-md text-[15px] text-[#5A4A3B]">{t.soonSub}</p>
          </section>
        )}
        {data && (open || !user || !data.squad) && <ContestMineCard mine={data.mine} squad={data.squad} signedIn={!!user} lang={lang} next="/playground/jam" />}
        {data && open && data.scenario && (
          <>
            <p className="self-start rounded-full bg-[#FFA41B] px-4 py-1.5 text-[15px] font-extrabold" data-testid="jam-open">
              🎉 {t.open} {t.closes(timeLeft(data.closes_at, lang))}
            </p>
            <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
              <ContestScenarioCard s={data.scenario} lang={lang} tint="#8A2A0E" />
              <ContestBoard rows={data.board} squad={data.squad} lang={lang} />
            </div>
          </>
        )}
        {data && (
          <section className="flex flex-col gap-3" aria-labelledby="jam-show">
            <h2 id="jam-show" className="text-[24px] font-extrabold">
              🏆 {t.showcase}
            </h2>
            {!data.showcase.length ? (
              <p className="rounded-[24px] border-2 border-dashed border-[#EADFCC] p-5 text-center text-[15px] text-[#6B5B4B]">{t.showcaseEmpty}</p>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2" data-testid="jam-showcase">
                {data.showcase.map((s) => (
                  <li key={s.month} className="flex flex-col gap-2 rounded-[24px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-4">
                    <span className="text-[13px] font-bold text-[#6B5B4B]">
                      {t.month(s.month)} · {s.scenario}
                    </span>
                    <ol className="flex flex-col gap-1">
                      {s.winners.map((w) => (
                        <li key={w.rank} className="flex items-center gap-2 text-[15px]">
                          <span>{['🥇', '🥈', '🥉'][w.rank - 1] || w.rank}</span>
                          <span aria-hidden>{w.emoji}</span>
                          <b className="flex-1">{w.name}</b>
                          <span className="tabular-nums">{w.score}</span>
                        </li>
                      ))}
                    </ol>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

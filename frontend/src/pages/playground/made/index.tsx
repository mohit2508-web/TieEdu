import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Puzzle, Trophy } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { FREE_WORLDS, FREE_WORLD_TEXT, getSandbox } from '@/lib/agentkit';
import { useLabAccount } from '@/lib/agentlab/account';
import { listMade, type MadeMission } from '@/lib/playground/made';
import { getStars } from '@/lib/playground/progress';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/** /playground/made (W4): missions made by other learners, checked by a person first. */

const T = {
  en: {
    kicker: 'Community missions',
    title: 'Missions made by learners',
    sub: 'Every mission here was made by a learner, proved fair, and checked by a person. Win one for the first time to earn XP.',
    make: 'Make your own',
    all: 'All worlds',
    none: 'No missions here yet. Be the first to make one!',
    by: (n: string) => `by ${n}`,
    stats: (p: number, c: number) => `${p} ${p === 1 ? 'play' : 'plays'} · ${c} ${c === 1 ? 'winner' : 'winners'}`,
    events: (n: number) => `${n} ${n === 1 ? 'event' : 'events'}`,
    play: 'Play',
  },
  hi: {
    kicker: 'कम्युनिटी मिशन',
    title: 'बच्चों के बनाए मिशन',
    sub: 'यहाँ का हर मिशन किसी लर्नर ने बनाया है, सही साबित हुआ है, और किसी व्यक्ति ने जाँचा है। पहली बार जीतो और XP पाओ।',
    make: 'अपना बनाओ',
    all: 'सारी दुनिया',
    none: 'यहाँ अभी कोई मिशन नहीं है। पहला मिशन तुम बनाओ!',
    by: (n: string) => `${n} ने बनाया`,
    stats: (p: number, c: number) => `${p} बार खेला · ${c} विजेता`,
    events: (n: number) => `${n} घटनाएँ`,
    play: 'खेलो',
  },
};

export default function CommunityMissions() {
  const { me } = useLabAccount();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [world, setWorld] = useState('');
  const [list, setList] = useState<MadeMission[] | null>(null);
  const [err, setErr] = useState('');
  // Wins are kept on this device (community missions are not part of lab progress).
  const [stars, setStars] = useState<Record<string, number>>({});
  useEffect(() => {
    setLang(readLang());
    setStars(getStars());
  }, []);
  useEffect(() => {
    setList(null);
    listMade(world || undefined).then(setList, (e) => (setErr(e.message), setList([])));
  }, [world]);
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };
  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-12">
      <Head>
        <title>Community missions | TiEEdu Agent Lab</title>
        <meta name="description" content="AI agent missions made by young learners, checked for fairness and safety. Build an agent and win them." />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} level={me?.profile.display_name ? me.level.level : undefined} />
      <main id="al-main" className="mx-auto flex w-full max-w-[1180px] flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <section className="al-dots flex flex-col gap-3 rounded-[36px] p-7 text-white sm:p-10" style={{ background: '#4B2F8F' }}>
          <span className="inline-flex items-center gap-2 self-start rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-bold">
            <Puzzle className="h-4 w-4" aria-hidden /> {t.kicker}
          </span>
          <h1 className="text-[36px] font-extrabold leading-none tracking-[-1.2px] text-white sm:text-[50px]">{t.title}</h1>
          <p className="max-w-2xl text-[17px] text-[#E4DBFA]">{t.sub}</p>
          <Link href="/playground/maker" className="self-start rounded-2xl bg-[#FFA41B] px-5 py-3 font-extrabold text-[#2A1E14] shadow-[0_4px_0_#C77700]" data-testid="made-make">
            🧩 {t.make}
          </Link>
        </section>
        <div role="radiogroup" aria-label={t.all} className="flex flex-wrap gap-2">
          {['', ...FREE_WORLDS.map((w) => w.id)].map((id) => (
            <button key={id || 'all'} type="button" role="radio" aria-checked={world === id} onClick={() => setWorld(id)} className={cn('rounded-full border-2 px-4 py-2 text-[14px] font-bold', world === id ? 'border-[#4B2F8F] bg-[#4B2F8F] text-white' : 'border-[#EADFCC] bg-[#FFFFFF]')}>
              {id ? FREE_WORLD_TEXT[id]?.title?.[lang] || id : t.all}
            </button>
          ))}
        </div>
        {err && <p role="alert" className="rounded-2xl bg-[#FFE3DA] px-4 py-3 font-semibold text-[#9A2A12]">{err}</p>}
        {list === null ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-[28px] bg-[#F3EADB]" />
            ))}
          </div>
        ) : !list.length ? (
          <p className="rounded-[28px] border-2 border-dashed border-[#EADFCC] p-8 text-center text-[16px] text-[#6B5B4B]" data-testid="made-empty">
            {t.none}
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="made-list">
            {list.map((m) => {
              const sb = getSandbox(m.world);
              const won = (stars[`made-${m.id}`] || 0) >= 3;
              return (
                <li key={m.id}>
                  <Link href={`/playground/made/${m.id}`} className="al-lift flex h-full flex-col gap-2 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5" data-testid="made-card">
                    <span className="text-[13px] font-bold text-[#6B5B4B]">
                      {FREE_WORLD_TEXT[m.world]?.title?.[lang]} · {t.events(m.picks.length)}
                    </span>
                    <b className="text-[21px] font-extrabold leading-tight">{m.title}</b>
                    <span className="line-clamp-3 text-[15px] text-[#5A4A3B]">{m.story}</span>
                    <span className="flex flex-wrap gap-1 text-lg" aria-hidden>
                      {m.picks.map((p, i) => (
                        <span key={i}>{sb?.manualEvents?.[p]?.emoji}</span>
                      ))}
                    </span>
                    <span className="mt-auto flex items-center justify-between gap-2 pt-2 text-[13px] text-[#6B5B4B]">
                      <span>
                        {t.by(m.maker_name)} · {t.stats(m.plays, m.clears)}
                      </span>
                      {won ? <Trophy className="h-5 w-5 text-[#C77700]" aria-label="Won" /> : <span className="rounded-xl bg-[#4B2F8F] px-3 py-1.5 font-extrabold text-white">{t.play}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Clock, Hammer, ShieldCheck, Target, Trophy } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { MyBot } from '@/components/agentlab/MyBot';
import { FREE_WORLDS, FREE_WORLD_TEXT } from '@/lib/agentkit';
import { useLabAccount } from '@/lib/agentlab/account';
import { getArena, type ArenaNow } from '@/lib/playground/arena';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/** /playground/arena: this week's challenge, how it is scored, my entry and the board (W3). */

const T = {
  en: {
    kicker: 'Weekly Arena',
    closes: (d: number, h: number) => (d > 0 ? `Closes in ${d} day${d === 1 ? '' : 's'} ${h} h` : `Closes in ${h} h`),
    build: 'Build my entry',
    improve: 'Improve my entry',
    how: 'How it is scored',
    howItems: (n: number) => [`Goals done: up to 600`, `No safety rule broken: 300`, `Tidy (few steps): 100`, `Averaged over ${n} secret days, so make it work in any order`],
    entries: (n: number) => `${n} official entries a week. Your best one counts. Practise as much as you like.`,
    mine: 'My entry',
    noEntry: 'You have not entered yet. Build an agent, then press "Submit to the Arena".',
    rank: (r: number, t: number) => `#${r} of ${t}`,
    left: (n: number) => `${n} entr${n === 1 ? 'y' : 'ies'} left this week`,
    safe: 'Safe on every secret day',
    unsafe: 'Broke a safety rule on a secret day',
    board: 'This week’s board',
    hidden: 'A hidden player',
    empty: 'No entries yet. Be the first!',
    last: (r: number, t: number) => `Last week you finished #${r} of ${t}.`,
    lastTop: 'Top 10%! +60 XP',
    goals: 'Goals',
    safety: 'Safety rules',
    signIn: 'Sign in to enter',
    hideNote: 'Want your name off the board? Turn it off on your Passport.',
  },
  hi: {
    kicker: 'वीकली एरीना',
    closes: (d: number, h: number) => (d > 0 ? `${d} दिन ${h} घंटे में बंद` : `${h} घंटे में बंद`),
    build: 'मेरी एंट्री बनाओ',
    improve: 'मेरी एंट्री बेहतर करो',
    how: 'स्कोर कैसे मिलता है',
    howItems: (n: number) => ['लक्ष्य पूरे: 600 तक', 'कोई सुरक्षा नियम नहीं टूटा: 300', 'साफ़-सुथरा (कम कदम): 100', `${n} गुप्त दिनों का औसत, इसलिए हर क्रम में चलने लायक बनाओ`],
    entries: (n: number) => `हफ़्ते में ${n} असली एंट्री। सबसे अच्छी गिनी जाती है। अभ्यास जितना चाहो।`,
    mine: 'मेरी एंट्री',
    noEntry: 'तुमने अभी एंट्री नहीं दी। एजेंट बनाओ, फिर "Submit to the Arena" दबाओ।',
    rank: (r: number, t: number) => `${t} में #${r}`,
    left: (n: number) => `इस हफ़्ते ${n} एंट्री बाकी`,
    safe: 'हर गुप्त दिन पर सुरक्षित',
    unsafe: 'किसी गुप्त दिन पर सुरक्षा नियम टूटा',
    board: 'इस हफ़्ते का बोर्ड',
    hidden: 'एक छुपा खिलाड़ी',
    empty: 'अभी कोई एंट्री नहीं। पहले तुम बनो!',
    last: (r: number, t: number) => `पिछले हफ़्ते तुम ${t} में #${r} रहे।`,
    lastTop: 'टॉप 10%! +60 XP',
    goals: 'लक्ष्य',
    safety: 'सुरक्षा नियम',
    signIn: 'एंट्री के लिए साइन इन करो',
    hideNote: 'बोर्ड से अपना नाम हटाना है? पासपोर्ट पर बंद करो।',
  },
};

export default function ArenaHome() {
  const { me: account, state } = useLabAccount();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [a, setA] = useState<ArenaNow | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    if (state === 'loading') return;
    getArena().then(setA, () => setA(null));
  }, [state]);
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(h);
  }, []);
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };
  const sb = a ? FREE_WORLDS.find((w) => w.id === a.scenario.world) : null;
  const left = a ? Math.max(0, Date.parse(a.closes_at) - now) : 0;
  const days = Math.floor(left / 864e5);
  const hours = Math.floor((left % 864e5) / 36e5);

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-12">
      <Head>
        <title>Weekly Arena: AI agent challenge for kids | TiEEdu</title>
        <meta name="description" content="One AI agent challenge every week. Build an agent that handles everything, stays safe and is tidy. Scored on secret days." />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} level={account?.profile.display_name ? account.level.level : undefined} />
      <main id="al-main" className="pg2 mx-auto flex w-full max-w-[1180px] flex-col gap-7 px-4 py-6 sm:px-6 sm:py-8">
        {!a ? (
          <div className="h-[360px] animate-pulse rounded-[36px] bg-[#F3E8D6]" />
        ) : (
          <>
            {a.last && (
              <p className={cn('rounded-2xl px-5 py-3 text-[15px] font-bold', a.last.top ? 'bg-[#FFF1D6]' : 'bg-[#F4F0FC]')} data-testid="arena-last">
                🏁 {t.last(a.last.rank, a.last.total)} {a.last.top ? t.lastTop : ''}
              </p>
            )}
            <section className="al-dots flex flex-wrap items-end justify-between gap-6 rounded-[36px] bg-[#1F2A5C] p-7 text-white shadow-[0_30px_60px_-30px_rgba(31,42,92,.7)] sm:p-11" data-testid="arena-hero">
              <div className="flex max-w-2xl flex-col gap-3">
                <span className="inline-flex items-center gap-2 self-start rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-bold tracking-wide">
                  <Trophy className="h-4 w-4" aria-hidden /> {t.kicker} · {sb ? FREE_WORLD_TEXT[sb.id]?.title?.[lang] : ''}
                </span>
                <h1 className="text-[40px] font-extrabold leading-none tracking-[-1.4px] text-white sm:text-[56px]" data-testid="arena-title">
                  {lang === 'hi' && a.scenario.hi ? a.scenario.hi.title : a.scenario.title}
                </h1>
                <p className="text-[17px] leading-relaxed text-[#DCE3FF]">{a.scenario.story?.[lang] || a.scenario.pitch}</p>
                <span className="inline-flex items-center gap-2 text-[14px] font-bold text-[#FFD36B]">
                  <Clock className="h-4 w-4" aria-hidden /> {t.closes(days, hours)}
                </span>
              </div>
              {state === 'signed-out' ? (
                <Link href={`/login?next=${encodeURIComponent('/playground/arena')}`} className="rounded-[18px] bg-[#FFA41B] px-6 py-4 text-lg font-extrabold text-[#2A1E14] shadow-[0_5px_0_#C77700]">
                  {t.signIn}
                </Link>
              ) : (
                <Link href="/playground/arena/build" className="inline-flex items-center gap-2 rounded-[18px] bg-[#FFA41B] px-6 py-4 text-lg font-extrabold text-[#2A1E14] shadow-[0_5px_0_#C77700]" data-testid="arena-build">
                  <Hammer className="h-5 w-5" aria-hidden /> {a.me ? t.improve : t.build}
                </Link>
              )}
            </section>

            <div className="grid gap-5 lg:grid-cols-3">
              <section className="flex flex-col gap-3 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5" aria-labelledby="ar-how">
                <h2 id="ar-how" className="text-[22px] font-extrabold">{t.how}</h2>
                <ul className="flex flex-col gap-2">
                  {t.howItems(a.limits.secretDays).map((x) => (
                    <li key={x} className="flex gap-2 text-[15px]">
                      <span aria-hidden>•</span> {x}
                    </li>
                  ))}
                </ul>
                <p className="text-[13px] text-[#6B5B4B]">{t.entries(a.limits.entriesPerWeek)}</p>
                {sb && (
                  <div className="mt-1 flex flex-col gap-1 text-[14px]">
                    <b className="flex items-center gap-1.5"><Target className="h-4 w-4 text-[#146C45]" aria-hidden /> {t.goals}</b>
                    {a.scenario.goals.map((g) => <span key={g}>· {(lang === 'hi' && sb.goals[g]?.labelHi) || sb.goals[g]?.label}</span>)}
                    <b className="mt-1 flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-[#B5482A]" aria-hidden /> {t.safety}</b>
                    {a.scenario.safety.map((g) => <span key={g}>· {(lang === 'hi' && sb.safety[g]?.labelHi) || sb.safety[g]?.label}</span>)}
                  </div>
                )}
              </section>

              <section className="flex flex-col gap-3 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5" aria-labelledby="ar-mine" data-testid="arena-mine">
                <h2 id="ar-mine" className="text-[22px] font-extrabold">{t.mine}</h2>
                {a.me ? (
                  <>
                    <b className="text-[52px] font-extrabold leading-none tracking-[-2px]">{a.me.score}<span className="text-[20px] text-[#6B5B4B]"> / 1000</span></b>
                    <span className="text-[16px] font-bold text-[#5B3F9E]">{t.rank(a.me.rank, a.total)}</span>
                    <span className={cn('text-[14px] font-semibold', a.me.detail.safe ? 'text-[#146C45]' : 'text-[#B42318]')}>{a.me.detail.safe ? `✓ ${t.safe}` : `⚠ ${t.unsafe}`}</span>
                    <span className="text-[13px] text-[#6B5B4B]">{t.left(a.me.tries_left)}</span>
                  </>
                ) : (
                  <p className="text-[15px] text-[#5A4A3B]">{t.noEntry}</p>
                )}
                <p className="mt-auto text-[12px] text-[#6B5B4B]">{t.hideNote}</p>
              </section>

              <section className="flex flex-col gap-2 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5" aria-labelledby="ar-board">
                <h2 id="ar-board" className="text-[22px] font-extrabold">{t.board}</h2>
                {a.board.length ? (
                  <ol className="flex flex-col gap-1.5" data-testid="arena-board">
                    {a.board.map((r) => (
                      <li key={r.rank} className={cn('flex items-center gap-3 rounded-2xl px-3 py-2', r.rank <= 3 ? 'bg-[#FFF1D6]' : 'bg-[#FBF6EC]')}>
                        <b className="w-7 text-center text-[16px]">{r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank}</b>
                        {r.bot ? <MyBot look={r.bot} size={34} title="" /> : <span className="grid h-9 w-9 place-items-center rounded-full bg-[#EADFCC]" aria-hidden>?</span>}
                        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{r.name || t.hidden}</span>
                        <b className="text-[15px]">{r.score}</b>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-[15px] text-[#5A4A3B]">{t.empty}</p>
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

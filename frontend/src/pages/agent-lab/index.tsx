import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Coins, Flame, Pencil, Play, Share2, ShieldCheck, Star, Trophy, Zap } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { Avatar, BadgeTile, GuardianForm, LevelBar, QuestRow } from '@/components/agentlab/LabBits';
import { BADGES, BANDS, isMinorBand } from '@/lib/agentkit';
import { saveLabProfile, useLabAccount } from '@/lib/agentlab/account';
import { TrickNotes } from '@/components/agentlab/TrickNotes';
import { MyBot } from '@/components/agentlab/MyBot';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/**
 * The Lab Passport (AGENT_LAB_MASTER_PLAN.md W1): who you are in the Lab,
 * your level and XP, today's and this week's quest, your badges and whether
 * you may share. Everything here comes from the server.
 */

const T = {
  en: {
    kicker: 'LAB PASSPORT',
    play: 'Play a mission',
    edit: 'Edit',
    stars: 'Stars',
    perfect: 'Perfect missions',
    runs: 'Agent runs',
    streak: 'Day streak',
    quests: 'Your quests',
    daily: 'Today',
    weekly: 'This week',
    badges: 'Badges',
    earned: (n: number, of: number) => `${n} of ${of} earned`,
    share: 'Sharing',
    shareOn: 'You can share your agents in the Gallery and with your class.',
    shareAdult: 'No grown-up is needed for your account.',
    shareOff: 'To share an agent, a parent or guardian must say yes. You can keep playing while you wait.',
    signIn: 'Your Lab Passport',
    signInSub: 'Sign in to keep your stars on your account and earn XP, quests and badges on any phone or computer.',
    signInBtn: 'Sign in',
    loadErr: 'We could not load your Passport. Check your internet and try again.',
    retry: 'Try again',
  },
  hi: {
    kicker: 'लैब पासपोर्ट',
    play: 'मिशन खेलो',
    edit: 'बदलो',
    stars: 'स्टार',
    perfect: 'परफ़ेक्ट मिशन',
    runs: 'एजेंट रन',
    streak: 'दिन की स्ट्रीक',
    quests: 'तुम्हारे क्वेस्ट',
    daily: 'आज',
    weekly: 'इस हफ़्ते',
    badges: 'बैज',
    earned: (n: number, of: number) => `${of} में से ${n} मिले`,
    share: 'शेयर करना',
    shareOn: 'तुम गैलरी और अपनी क्लास में एजेंट शेयर कर सकते हो।',
    shareAdult: 'तुम्हारे अकाउंट के लिए किसी बड़े की ज़रूरत नहीं।',
    shareOff: 'एजेंट शेयर करने के लिए माता-पिता को हाँ कहना होगा। तब तक खेलते रहो।',
    signIn: 'तुम्हारा लैब पासपोर्ट',
    signInSub: 'साइन इन करो ताकि तुम्हारे स्टार, XP, क्वेस्ट और बैज हर फ़ोन पर साथ रहें।',
    signInBtn: 'साइन इन',
    loadErr: 'पासपोर्ट नहीं खुला। इंटरनेट देखो और फिर कोशिश करो।',
    retry: 'फिर कोशिश करो',
  },
};

export default function LabPassport() {
  const router = useRouter();
  const { me, state, refresh } = useLabAccount();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  // The board switch answers at once; the server catches up.
  const [boardHidden, setBoardHidden] = useState<boolean | null>(null);
  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    if (state === 'ready' && me && (!me.profile.band || !me.profile.display_name)) router.replace('/agent-lab/start');
  }, [state, me, router]);
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };
  const earned = useMemo(() => new Set(me?.badges || []), [me]);
  const fresh = useMemo(() => new Set(me?.new_badges || []), [me]);
  const band = BANDS.find((b) => b.id === me?.profile.band);

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-12">
      <Head>
        <title>Lab Passport | TiEEdu Agent Lab</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} stars={me?.stats.stars} level={me?.profile.display_name ? me.level.level : undefined} />
      <main id="al-main" className="mx-auto flex w-full max-w-[1080px] flex-col gap-8 px-4 py-6 sm:px-6 sm:py-10">
        {state === 'signed-out' && (
          <section className="al-dots flex flex-col items-start gap-4 rounded-[36px] bg-[#4B2F8F] p-7 text-white sm:p-11">
            <span className="rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-bold tracking-wide">{t.kicker}</span>
            <h1 className="text-[40px] font-extrabold leading-none tracking-[-1.5px] text-white sm:text-[56px]">{t.signIn}</h1>
            <p className="max-w-[520px] text-[18px] leading-relaxed text-[#E9E1FA]">{t.signInSub}</p>
            <Link href={`/login?next=${encodeURIComponent('/agent-lab')}`} className="rounded-[18px] bg-[#FFA41B] px-6 py-4 text-lg font-extrabold text-[#2A1E14] shadow-[0_5px_0_#C77700]">
              {t.signInBtn}
            </Link>
          </section>
        )}

        {state === 'error' && (
          <section className="flex flex-col items-start gap-3 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-6">
            <p className="text-[16px] font-semibold text-[#2A1E14]">{t.loadErr}</p>
            <button type="button" onClick={() => void refresh()} className="rounded-2xl bg-[#5B3F9E] px-5 py-3 font-bold text-white">
              {t.retry}
            </button>
          </section>
        )}

        {state === 'loading' && <div className="h-[260px] animate-pulse rounded-[36px] bg-[#F3E8D6]" aria-label="Loading" />}

        {me && me.profile.display_name && (
          <>
            {/* the passport card */}
            <section className="al-dots relative flex flex-wrap items-center gap-6 overflow-hidden rounded-[36px] bg-[#4B2F8F] p-6 text-white shadow-[0_30px_60px_-30px_rgba(52,30,110,.6)] sm:p-10" data-testid="passport-card">
              <Link href="/agent-lab/bot" className="group relative grid place-items-center rounded-[28px] bg-white/10 px-2 pt-1" aria-label="Edit My Bot" data-testid="passport-bot">
                <MyBot look={me.bot} size={120} title={me.profile.display_name || 'My Bot'} />
                <span className="absolute -bottom-2 rounded-full bg-[#FFA41B] px-2.5 py-0.5 text-[12px] font-extrabold text-[#2A1E14] shadow">{lang === 'hi' ? 'बॉट बदलो' : 'Edit bot'}</span>
              </Link>
              <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-3">
                <span className="self-start rounded-full bg-white/15 px-3 py-1 text-[12px] font-bold tracking-wide">
                  {t.kicker} · {band ? `${band.label} · ${lang === 'hi' ? band.hi : band.who}` : ''}
                </span>
                <h1 className="text-[38px] font-extrabold leading-none tracking-[-1.2px] text-white sm:text-[52px]" data-testid="passport-name">
                  {me.profile.display_name}
                </h1>
                <LevelBar level={me.level} xp={me.xp} lang={lang} dark />
              </div>
              <div className="flex flex-[1_1_200px] flex-col gap-3 sm:items-end">
                <Link href={`/playground`} className="inline-flex items-center gap-2 rounded-[18px] bg-[#FFA41B] px-5 py-3.5 text-[17px] font-extrabold text-[#2A1E14] shadow-[0_5px_0_#C77700]">
                  <Play className="h-5 w-5 fill-current" aria-hidden /> {t.play}
                </Link>
                {me.season && (
                  <Link href="/playground/season" className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-[15px] font-bold text-white hover:bg-white/25" data-testid="passport-season">
                    {me.season.emoji} {me.season.live ? `${lang === 'hi' ? 'टियर' : 'Tier'} ${me.season.tier}/${me.season.tiers}${me.season.title_now ? ` · ${me.season.title_now}` : ''}` : lang === 'hi' ? 'सीज़न 1 जल्द' : 'Season 1 soon'}
                  </Link>
                )}
                <Link href="/agent-lab/cards" className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-[15px] font-bold text-white hover:bg-white/25" data-testid="passport-cards">
                  🃏 {lang === 'hi' ? 'कार्ड एल्बम' : 'Card album'}
                </Link>
                <Link href="/agent-lab/start" className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[14px] font-bold text-[#E9E1FA] hover:text-white">
                  <Pencil className="h-4 w-4" aria-hidden /> {t.edit}
                </Link>
              </div>
            </section>

            {/* stats */}
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-5" aria-label="Your numbers">
              {[
                { icon: Star, n: me.stats.stars, l: t.stars, c: '#C77700', bg: '#FFF1D6' },
                { icon: Trophy, n: me.stats.perfect, l: t.perfect, c: '#5B3F9E', bg: '#F4F0FC' },
                { icon: Zap, n: me.stats.runs, l: t.runs, c: '#2B3FB3', bg: '#EEF5FF' },
                { icon: Flame, n: me.stats.streak, l: t.streak, c: '#D2380F', bg: '#FFEDE6' },
                { icon: Coins, n: me.coins, l: lang === 'hi' ? 'TiE कॉइन' : 'TiE Coins', c: '#8A5A10', bg: '#FFF1D6' },
              ].map((s) => (
                <div key={s.l} className="flex items-center gap-3 rounded-[24px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-4">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ background: s.bg, color: s.c }} aria-hidden>
                    <s.icon className="h-6 w-6" />
                  </span>
                  <span>
                    <b className="block text-[26px] font-extrabold leading-none text-[#2A1E14]">{s.n}</b>
                    <span className="text-[13px] font-semibold text-[#6B5B4B]">{s.l}</span>
                  </span>
                </div>
              ))}
            </section>

            <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
              {/* quests */}
              <section className="flex flex-col gap-3" aria-labelledby="pp-quests">
                <h2 id="pp-quests" className="text-[28px] font-extrabold tracking-[-0.8px] text-[#2A1E14]">
                  {t.quests}
                </h2>
                <QuestRow q={me.quests.daily} label={t.daily} lang={lang} />
                <QuestRow q={me.quests.weekly} label={t.weekly} lang={lang} />
              </section>

              {/* sharing */}
              <section className="flex flex-col gap-3" aria-labelledby="pp-share">
                <h2 id="pp-share" className="text-[28px] font-extrabold tracking-[-0.8px] text-[#2A1E14]">
                  {t.share}
                </h2>
                <div className={cn('flex flex-col gap-4 rounded-[26px] border-2 p-5', me.can_share ? 'border-[#B9DFA8] bg-[#EEF8E8]' : 'border-[#EADFCC] bg-[#FFFFFF]')} data-testid="share-card" data-can-share={me.can_share ? '1' : '0'}>
                  <div className="flex items-start gap-3">
                    <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-2xl', me.can_share ? 'bg-[#146C45] text-white' : 'bg-[#FFF1D6] text-[#8A5A10]')} aria-hidden>
                      {me.can_share ? <ShieldCheck className="h-6 w-6" /> : <Share2 className="h-6 w-6" />}
                    </span>
                    <p className="text-[15px] leading-relaxed text-[#2A1E14]">{me.can_share ? (me.profile.band && !isMinorBand(me.profile.band) ? t.shareAdult : t.shareOn) : t.shareOff}</p>
                  </div>
                  {!me.can_share && <GuardianForm me={me} lang={lang} onSent={() => void refresh()} />}
                  <label className="flex items-center gap-3 text-[14px] text-[#2A1E14]">
                    <input
                      type="checkbox"
                      checked={!(boardHidden ?? me.board_hidden)}
                      onChange={(e) => {
                        const hide = !e.target.checked;
                        setBoardHidden(hide);
                        saveLabProfile({ board_hidden: hide }).catch(() => setBoardHidden(null));
                      }}
                      className="h-5 w-5 accent-[#5B3F9E]"
                      data-testid="board-visible"
                    />
                    {lang === 'hi' ? 'एरीना बोर्ड पर मेरा लैब नाम और बॉट दिखाओ' : 'Show my Lab name and bot on the Arena board'}
                  </label>
                  {me.summary_on && (
                    <p className="text-[14px] text-[#2A1E14]" data-testid="summary-note">
                      📬 {lang === 'hi' ? 'तुम्हारे बड़े को हर रविवार तुम्हारे लैब हफ़्ते का छोटा सा सारांश मिलता है।' : 'Your grown-up gets a short summary of your Lab week every Sunday.'}
                    </p>
                  )}
                </div>
              </section>
            </div>

            <TrickNotes lang={lang} onChange={() => void refresh()} />

            {/* badges */}
            <section className="flex flex-col gap-4" aria-labelledby="pp-badges">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="pp-badges" className="text-[28px] font-extrabold tracking-[-0.8px] text-[#2A1E14]">
                  {t.badges}
                </h2>
                <span className="text-[15px] font-semibold text-[#6B5B4B]">{t.earned(earned.size, BADGES.length)}</span>
              </div>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" data-testid="badge-grid">
                {[...BADGES].sort((a, b) => Number(earned.has(b.id)) - Number(earned.has(a.id))).map((b) => (
                  <BadgeTile key={b.id} b={b} earned={earned.has(b.id)} fresh={fresh.has(b.id)} />
                ))}
              </ul>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

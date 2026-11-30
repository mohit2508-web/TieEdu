import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { ArrowLeft, Check, Lock } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { MyBot } from '@/components/agentlab/MyBot';
import { BOT_KINDS, BOT_PARTS, badgeById, partOpen, type BotPart, type BotPartKind, type MyBotLook } from '@/lib/agentkit';
import { buyBotPart, saveBotLook, useLabAccount } from '@/lib/agentlab/account';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/**
 * The My Bot editor (W2). Parts open with badges and levels, or with TiE
 * Coins earned by playing. Nothing here can be bought with money, and no part
 * changes stars, XP or scores.
 */

const T = {
  en: {
    title: 'My Bot',
    sub: 'Build your own robot. Earn parts by learning, or buy some with the TiE Coins you earned.',
    back: 'Passport',
    coins: (n: number) => `${n} coins`,
    save: 'Save my bot',
    saved: 'Saved!',
    badge: (name: string) => `Earn the “${name}” badge`,
    level: (n: number) => `Reach level ${n}`,
    buy: (n: number) => `Buy for ${n}`,
    sure: (n: number) => `Spend ${n} coins?`,
    yes: 'Yes, buy',
    short: (n: number) => `Needs ${n} coins`,
    note: 'Coins are earned by playing (3 stars, quests, fixing tricks). They are never sold for money.',
    signIn: 'Sign in to build your bot',
  },
  hi: {
    title: 'मेरा बॉट',
    sub: 'अपना रोबोट बनाओ। सीखकर पार्ट्स जीतो, या कमाए हुए TiE Coins से कुछ खरीदो।',
    back: 'पासपोर्ट',
    coins: (n: number) => `${n} कॉइन`,
    save: 'मेरा बॉट सेव करो',
    saved: 'सेव हो गया!',
    badge: (name: string) => `“${name}” बैज जीतो`,
    level: (n: number) => `लेवल ${n} तक पहुँचो`,
    buy: (n: number) => `${n} में खरीदो`,
    sure: (n: number) => `${n} कॉइन खर्च करें?`,
    yes: 'हाँ, खरीदो',
    short: (n: number) => `${n} कॉइन चाहिए`,
    note: 'कॉइन खेलकर कमाए जाते हैं (3 स्टार, क्वेस्ट, चाल ठीक करना)। ये पैसों से कभी नहीं बिकते।',
    signIn: 'अपना बॉट बनाने के लिए साइन इन करो',
  },
};

export default function BotEditor() {
  const { me, state, refresh } = useLabAccount();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [kind, setKind] = useState<BotPartKind>('head');
  const [look, setLook] = useState<MyBotLook | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    if (me && !look) setLook(me.bot);
  }, [me, look]);
  const ctx = useMemo(() => ({ badges: me?.badges || [], level: me?.level.level || 1, owned: me?.bot_owned || [], seasons: me?.seasons || {} }), [me]);
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };

  const why = (p: BotPart) => {
    if (p.unlock.by === 'badge') return t.badge(badgeById(p.unlock.badge)?.name || p.unlock.badge);
    if (p.unlock.by === 'level') return t.level(p.unlock.level);
    if (p.unlock.by === 'season') return lang === 'hi' ? `सीज़न 1 का टियर ${p.unlock.tier}` : `Season 1, tier ${p.unlock.tier}`;
    if (p.unlock.by === 'coins') return (me?.coins || 0) >= p.unlock.coins ? t.buy(p.unlock.coins) : t.short(p.unlock.coins);
    return '';
  };
  const save = async () => {
    if (!look) return;
    setBusy(true);
    setMsg(null);
    try {
      await saveBotLook(look);
      setMsg({ ok: true, text: t.saved });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const buy = async (p: BotPart) => {
    setBusy(true);
    setMsg(null);
    try {
      await buyBotPart(p.id);
      await refresh();
      setLook((l) => (l ? { ...l, [p.kind]: p.id } : l));
      setAsking(null);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-12">
      <Head>
        <title>My Bot | TiEEdu Agent Lab</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} level={me?.profile.display_name ? me.level.level : undefined} />
      <main id="al-main" className="mx-auto flex w-full max-w-[1080px] flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <Link href="/agent-lab" className="inline-flex items-center gap-1.5 self-start text-[15px] font-bold text-[#5B3F9E]">
          <ArrowLeft className="h-4 w-4" aria-hidden /> {t.back}
        </Link>
        {state === 'signed-out' && (
          <Link href={`/login?next=${encodeURIComponent('/agent-lab/bot')}`} className="self-start rounded-2xl bg-[#FFA41B] px-6 py-4 text-lg font-extrabold text-[#2A1E14] shadow-[0_5px_0_#C77700]">
            {t.signIn}
          </Link>
        )}
        {state === 'loading' && <div className="h-[420px] animate-pulse rounded-[36px] bg-[#F3E8D6]" />}
        {me && look && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <section className="al-dots flex flex-col items-center gap-4 rounded-[36px] bg-[#4B2F8F] p-6 text-white lg:sticky lg:top-24 lg:self-start" aria-label="Preview">
              <div className="flex w-full items-center justify-between gap-3">
                <h1 className="text-[34px] font-extrabold leading-none tracking-[-1px] text-white">{t.title}</h1>
                <span className="rounded-full bg-white/15 px-3 py-1.5 text-[14px] font-extrabold" data-testid="bot-coins">
                  🪙 {t.coins(me.coins)}
                </span>
              </div>
              <p className="text-[15px] text-[#E9E1FA]">{t.sub}</p>
              <div className="grid place-items-center rounded-[28px] bg-white/10 px-6 py-4" data-testid="bot-preview">
                <MyBot look={look} size={220} wave title={me.profile.display_name || 'My Bot'} />
              </div>
              <b className="text-[22px] font-extrabold">{me.profile.display_name}</b>
              <button type="button" onClick={() => void save()} disabled={busy} className="h-14 w-full rounded-2xl bg-[#FFA41B] text-[18px] font-extrabold text-[#2A1E14] shadow-[0_5px_0_#C77700] disabled:opacity-60" data-testid="bot-save">
                {t.save}
              </button>
              {msg && (
                <p role="status" className={cn('text-[15px] font-bold', msg.ok ? 'text-[#B9F2C9]' : 'text-[#FFD2C2]')}>
                  {msg.text}
                </p>
              )}
            </section>

            <section className="flex flex-col gap-4">
              <div className="flex gap-1 overflow-x-auto rounded-2xl bg-[#F3E8D6] p-1" role="tablist" aria-label="Parts">
                {BOT_KINDS.map((k) => (
                  <button key={k.kind} type="button" role="tab" aria-selected={kind === k.kind} onClick={() => setKind(k.kind)} className={cn('min-h-[44px] flex-1 rounded-xl px-3 text-[15px] font-bold', kind === k.kind ? 'bg-[#FFFFFF] shadow-sm' : 'text-[#5A4A3B]')}>
                    {k.name[lang]}
                  </button>
                ))}
              </div>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="bot-parts">
                {BOT_PARTS.filter((p) => p.kind === kind).map((p) => {
                  const open = partOpen(p, ctx);
                  const on = look[p.kind] === p.id;
                  const forSale = p.unlock.by === 'coins' && !open;
                  const canBuy = forSale && me.coins >= (p.unlock as { coins: number }).coins;
                  return (
                    <li key={p.id}>
                      <div className={cn('relative flex h-full flex-col items-center gap-1.5 rounded-[22px] border-[3px] p-3 text-center', on ? 'border-[#5B3F9E] bg-[#F4F0FC]' : 'border-[#EADFCC] bg-[#FFFFFF]')} data-part={p.id} data-open={open ? '1' : '0'}>
                        <button type="button" disabled={!open} onClick={() => setLook({ ...look, [p.kind]: p.id })} aria-pressed={on} className="flex flex-col items-center gap-1 disabled:cursor-not-allowed" aria-label={`${p.name[lang]}${open ? '' : ` (${why(p)})`}`}>
                          <span className={cn(!open && 'opacity-40 grayscale')}>
                            <MyBot look={{ ...look, [p.kind]: p.id }} size={84} title={p.name[lang]} />
                          </span>
                          <b className="text-[14px] leading-tight">{p.name[lang]}</b>
                        </button>
                        {on && (
                          <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-[#5B3F9E] text-white">
                            <Check className="h-4 w-4" aria-hidden />
                          </span>
                        )}
                        {!open && !forSale && (
                          <span className="flex items-center gap-1 text-[12px] font-semibold text-[#6B5B4B]">
                            <Lock className="h-3.5 w-3.5" aria-hidden /> {why(p)}
                          </span>
                        )}
                        {forSale &&
                          (asking === p.id ? (
                            <span className="flex flex-col items-center gap-1">
                              <span className="text-[12px] font-bold">{t.sure((p.unlock as { coins: number }).coins)}</span>
                              <button type="button" disabled={busy} onClick={() => void buy(p)} className="rounded-xl bg-[#146C45] px-3 py-1.5 text-[13px] font-extrabold text-white" data-testid="bot-buy-yes">
                                {t.yes}
                              </button>
                            </span>
                          ) : (
                            <button type="button" disabled={!canBuy || busy} onClick={() => setAsking(p.id)} className="rounded-xl bg-[#FFF1D6] px-3 py-1.5 text-[13px] font-extrabold text-[#8A5A10] disabled:opacity-60" data-testid="bot-buy">
                              🪙 {why(p)}
                            </button>
                          ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="text-[13px] text-[#6B5B4B]">{t.note}</p>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

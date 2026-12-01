import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Copy, LogOut, RefreshCw, Share2, ShieldCheck, Users } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { MyBot } from '@/components/agentlab/MyBot';
import { SQUAD_EMOJI, SQUAD_MESSAGES, eventKindLabel, getSandbox, type TeamUp } from '@/lib/agentkit';
import { syncAgents } from '@/lib/playground/agents';
import { useLabAccount } from '@/lib/agentlab/account';
import { borrowAgent, joinSquad, leaveSquad, makeSquad, mySquad, newSquadCode, squadMessage, squadTeamUps, type SquadResponse } from '@/lib/playground/squads';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/**
 * /playground/squad (W4): build and play with friends. Joined only with a
 * code from a friend; children only with children; a grown-up's yes first;
 * messages are picked from a list (no typing).
 */

const T = {
  en: {
    kicker: 'Squads',
    title: 'Build with your friends',
    sub: 'A squad is 2 to 5 friends who build agents together, enter team missions and climb the Arena.',
    safe: ['Joined only with a code from a friend: there is no public list.', 'Children are only in squads with children.', 'A grown-up says yes first.', 'Messages are picked from a list. No typing, so no personal details.'],
    make: 'Make a squad',
    pickName: 'Pick a name',
    pickBadge: 'Pick a badge',
    create: 'Make my squad',
    join: 'Join with a code',
    joinSub: 'Ask a friend in your squad for the 6-letter code.',
    joinBtn: 'Join',
    code: 'Invite code',
    codeSub: 'Share it only with friends you know. Anyone with it can join.',
    copy: 'Copy',
    copied: 'Copied!',
    share: 'Share',
    newCode: 'New code',
    members: (n: number, max: number) => `${n} of ${max} members`,
    xpWeek: (n: number) => `${n} XP this week together`,
    you: 'you',
    roleWeek: 'This week',
    board: 'Squad board',
    say: 'Send a message',
    leave: 'Leave squad',
    leaveSure: 'Leave this squad? Your friends get a new code.',
    yes: 'Yes, leave',
    no: 'Stay',
    passport: 'Make your Lab Passport first',
    grownUp: 'Ask a grown-up to say yes first. Open your Passport to send them a link.',
    open: 'Open Passport',
    signIn: 'Sign in to make or join a squad',
    teamGo: 'Do a team mission together',
    empty: 'No messages yet. Say hi!',
    ideas: 'Team-up ideas',
    ideasSub: 'Your agent and a friend’s could win a team mission together.',
    noIdeas: 'No team-ups yet. Build agents in the same world as your friends (save them while signed in).',
    borrow: (n: string) => `Borrow a copy of ${n}`,
    borrowed: 'Copied to My Agents!',
    tryIt: 'Try it on the Team Board',
    ready: 'Ready to win',
    needs: (w: string) => `Still needs: when ${w}`,
  },
  hi: {
    kicker: 'स्क्वॉड',
    title: 'दोस्तों के साथ बनाओ',
    sub: 'स्क्वॉड 2 से 5 दोस्तों की टोली है जो साथ एजेंट बनाते हैं, टीम मिशन करते हैं और एरीना में चढ़ते हैं।',
    safe: ['सिर्फ़ दोस्त के दिए कोड से जुड़ते हैं: कोई सार्वजनिक सूची नहीं।', 'बच्चे सिर्फ़ बच्चों वाले स्क्वॉड में होते हैं।', 'पहले कोई बड़ा हाँ कहता है।', 'संदेश सूची से चुने जाते हैं। टाइपिंग नहीं, इसलिए निजी जानकारी नहीं।'],
    make: 'स्क्वॉड बनाओ',
    pickName: 'नाम चुनो',
    pickBadge: 'बैज चुनो',
    create: 'मेरा स्क्वॉड बनाओ',
    join: 'कोड से जुड़ो',
    joinSub: 'स्क्वॉड वाले दोस्त से 6 अक्षरों का कोड माँगो।',
    joinBtn: 'जुड़ो',
    code: 'इनवाइट कोड',
    codeSub: 'सिर्फ़ जान-पहचान वाले दोस्तों को दो। जिसके पास कोड है वह जुड़ सकता है।',
    copy: 'कॉपी',
    copied: 'कॉपी हो गया!',
    share: 'शेयर',
    newCode: 'नया कोड',
    members: (n: number, max: number) => `${max} में से ${n} सदस्य`,
    xpWeek: (n: number) => `इस हफ़्ते साथ में ${n} XP`,
    you: 'तुम',
    roleWeek: 'इस हफ़्ते',
    board: 'स्क्वॉड बोर्ड',
    say: 'संदेश भेजो',
    leave: 'स्क्वॉड छोड़ो',
    leaveSure: 'यह स्क्वॉड छोड़ना है? दोस्तों को नया कोड मिलेगा।',
    yes: 'हाँ, छोड़ो',
    no: 'रुको',
    passport: 'पहले अपना लैब पासपोर्ट बनाओ',
    grownUp: 'पहले किसी बड़े से हाँ कहलवाओ। उन्हें लिंक भेजने के लिए अपना पासपोर्ट खोलो।',
    open: 'पासपोर्ट खोलो',
    signIn: 'स्क्वॉड बनाने या जुड़ने के लिए साइन इन करो',
    teamGo: 'साथ में टीम मिशन करो',
    empty: 'अभी कोई संदेश नहीं। हाय बोलो!',
    ideas: 'टीम-अप के आइडिया',
    ideasSub: 'तुम्हारा और दोस्त का एजेंट मिलकर टीम मिशन जीत सकते हैं।',
    noIdeas: 'अभी कोई टीम-अप नहीं। दोस्तों वाली दुनिया में एजेंट बनाओ (साइन इन करके सेव करो)।',
    borrow: (n: string) => `${n} की कॉपी लो`,
    borrowed: 'मेरे एजेंट में कॉपी हो गया!',
    tryIt: 'टीम बोर्ड पर आज़माओ',
    ready: 'जीतने को तैयार',
    needs: (w: string) => `अभी चाहिए: जब ${w}`,
  },
};

export default function SquadPage() {
  const { me, state } = useLabAccount();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [data, setData] = useState<SquadResponse | null>(null);
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState<string>(SQUAD_EMOJI[0]);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [ideas, setIdeas] = useState<TeamUp[] | null>(null);
  const [borrowedKeys, setBorrowedKeys] = useState<string[]>([]);
  useEffect(() => {
    if (data?.squad) squadTeamUps().then(setIdeas, () => setIdeas([]));
  }, [data?.squad?.size, data?.squad]);
  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    if (state === 'ready' && me?.profile.display_name && me.can_share) mySquad().then(setData, (e) => setErr(e.message));
  }, [state, me?.profile.display_name, me?.can_share]);
  useEffect(() => {
    if (data && !name) setName(data.name_choices[0] || '');
  }, [data, name]);
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };
  const act = async (fn: () => Promise<SquadResponse>) => {
    setBusy(true);
    setErr('');
    try {
      setData(await fn());
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const sq = data?.squad;
  const shareText = sq ? `Join my squad "${sq.name}" in the TiEEdu Agent Lab. Code: ${sq.code}` : '';

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-12">
      <Head>
        <title>Squads | TiEEdu Agent Lab</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} level={me?.profile.display_name ? me.level.level : undefined} />
      <main id="al-main" className="mx-auto flex w-full max-w-[1080px] flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        {!sq && (
          <section className="al-dots flex flex-col gap-3 rounded-[36px] bg-[#2C3A85] p-7 text-white sm:p-10">
            <span className="inline-flex items-center gap-2 self-start rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-bold">
              <Users className="h-4 w-4" aria-hidden /> {t.kicker}
            </span>
            <h1 className="text-[38px] font-extrabold leading-none tracking-[-1.2px] text-white sm:text-[52px]">{t.title}</h1>
            <p className="max-w-2xl text-[17px] text-[#DCE3FF]">{t.sub}</p>
            <ul className="mt-1 grid gap-2 sm:grid-cols-2" data-testid="squad-safety">
              {t.safe.map((x) => (
                <li key={x} className="flex items-start gap-2 rounded-2xl bg-white/10 px-3 py-2 text-[14px]">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#9FE3B5]" aria-hidden /> {x}
                </li>
              ))}
            </ul>
          </section>
        )}

        {state === 'signed-out' && (
          <Link href={`/login?next=${encodeURIComponent('/playground/squad')}`} className="self-start rounded-2xl bg-[#FFA41B] px-6 py-4 text-lg font-extrabold shadow-[0_5px_0_#C77700]">{t.signIn}</Link>
        )}
        {me && (!me.profile.display_name || !me.can_share) && (
          <div className="flex flex-wrap items-center gap-3 rounded-[24px] bg-[#FFF1D6] p-5" data-testid="squad-gate">
            <p className="flex-1 text-[16px] font-semibold">{!me.profile.display_name ? t.passport : t.grownUp}</p>
            <Link href={me.profile.display_name ? '/agent-lab' : '/agent-lab/start'} className="rounded-2xl bg-[#5B3F9E] px-5 py-3 font-extrabold text-white">{t.open}</Link>
          </div>
        )}
        {err && <p role="alert" className="rounded-2xl bg-[#FFE3DA] px-4 py-3 text-[15px] font-semibold text-[#9A2A12]">{err}</p>}

        {data && !sq && (
          <div className="grid gap-5 md:grid-cols-2">
            <section className="flex flex-col gap-3 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5" aria-labelledby="sq-make">
              <h2 id="sq-make" className="text-[24px] font-extrabold">{t.make}</h2>
              <p className="text-[14px] font-bold text-[#6B5B4B]">{t.pickName}</p>
              <div role="radiogroup" aria-label={t.pickName} className="grid grid-cols-2 gap-2">
                {data.name_choices.map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={name === n} onClick={() => setName(n)} className={cn('min-h-[48px] rounded-2xl border-[3px] px-2 text-[15px] font-bold', name === n ? 'border-[#2C3A85] bg-[#EEF1FF]' : 'border-[#EADFCC] bg-[#FFFFFF]')} data-testid="squad-name">
                    {n}
                  </button>
                ))}
              </div>
              <p className="text-[14px] font-bold text-[#6B5B4B]">{t.pickBadge}</p>
              <div role="radiogroup" aria-label={t.pickBadge} className="grid grid-cols-6 gap-2">
                {SQUAD_EMOJI.map((e) => (
                  <button key={e} type="button" role="radio" aria-checked={emoji === e} aria-label={e} onClick={() => setEmoji(e)} className={cn('grid aspect-square place-items-center rounded-2xl border-[3px] text-2xl', emoji === e ? 'border-[#2C3A85] bg-[#EEF1FF]' : 'border-transparent bg-[#FBF6EC]')}>
                    {e}
                  </button>
                ))}
              </div>
              <button type="button" disabled={busy || !name} onClick={() => void act(() => makeSquad(name, emoji))} className="h-12 rounded-2xl bg-[#2C3A85] font-extrabold text-white disabled:opacity-50" data-testid="squad-create">
                {t.create}
              </button>
            </section>
            <section className="flex flex-col gap-3 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5" aria-labelledby="sq-join">
              <h2 id="sq-join" className="text-[24px] font-extrabold">{t.join}</h2>
              <p className="text-[14px] text-[#5A4A3B]">{t.joinSub}</p>
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} placeholder="ABC234" inputMode="text" autoCapitalize="characters" aria-label={t.code} className="h-14 rounded-2xl border-2 border-[#EADFCC] px-4 text-center text-[26px] font-extrabold tracking-[0.3em]" data-testid="squad-code-input" />
              <button type="button" disabled={busy || code.length !== 6} onClick={() => void act(() => joinSquad(code))} className="h-12 rounded-2xl bg-[#FFA41B] font-extrabold disabled:opacity-50" data-testid="squad-join">
                {t.joinBtn}
              </button>
            </section>
          </div>
        )}

        {sq && (
          <>
            <section className="flex flex-wrap items-center gap-5 rounded-[32px] bg-[#2C3A85] p-6 text-white sm:p-8" data-testid="squad-home">
              <span className="grid h-20 w-20 place-items-center rounded-3xl bg-white/15 text-5xl" aria-hidden>{sq.emoji}</span>
              <div className="min-w-0 flex-1">
                <h1 className="text-[34px] font-extrabold leading-tight tracking-[-1px] text-white sm:text-[44px]" data-testid="squad-name-title">{sq.name}</h1>
                <p className="text-[15px] text-[#DCE3FF]">{t.members(sq.size, sq.max)} · {t.xpWeek(sq.xp_week)}</p>
              </div>
              <Link href="/playground/team" className="rounded-2xl bg-[#FFA41B] px-5 py-3 font-extrabold text-[#2A1E14]">🤝 {t.teamGo}</Link>
            </section>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
              <div className="flex flex-col gap-5">
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="squad-members">
                  {sq.members.map((m, i) => (
                    <li key={i} className={cn('flex flex-col items-center gap-1 rounded-[22px] border-2 p-3 text-center', m.you ? 'border-[#2C3A85] bg-[#EEF1FF]' : 'border-[#EADFCC] bg-[#FFFFFF]')}>
                      <MyBot look={m.bot} size={70} title={m.name} />
                      <b className="text-[15px] leading-tight">{m.name}{m.you ? ` (${t.you})` : ''}</b>
                      <span className="rounded-full bg-[#FFF1D6] px-2.5 py-0.5 text-[12px] font-extrabold">{t.roleWeek}: {m.role.name[lang]}</span>
                      <span className="text-[12px] text-[#6B5B4B]">{m.role.job[lang]}</span>
                      <span className="text-[12px] font-bold text-[#5B3F9E]">{m.xp_week} XP</span>
                    </li>
                  ))}
                </ul>
                <section className="flex flex-col gap-2 rounded-[24px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-4" aria-labelledby="sq-code">
                  <h2 id="sq-code" className="text-[18px] font-extrabold">{t.code}</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="rounded-2xl bg-[#FBF6EC] px-4 py-2 text-[28px] tracking-[0.3em]" data-testid="squad-code">{sq.code}</b>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(sq.code).then(() => {
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1500);
                        }, () => {});
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#EADFCC] px-3 py-2 text-[14px] font-bold"
                    >
                      <Copy className="h-4 w-4" aria-hidden /> {copied ? t.copied : t.copy}
                    </button>
                    <button type="button" onClick={() => void navigator.share?.({ text: shareText }).catch(() => {})} className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#EADFCC] px-3 py-2 text-[14px] font-bold">
                      <Share2 className="h-4 w-4" aria-hidden /> {t.share}
                    </button>
                    {sq.mine && (
                      <button type="button" disabled={busy} onClick={() => void act(newSquadCode)} className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#EADFCC] px-3 py-2 text-[14px] font-bold" data-testid="squad-newcode">
                        <RefreshCw className="h-4 w-4" aria-hidden /> {t.newCode}
                      </button>
                    )}
                  </div>
                  <p className="text-[13px] text-[#6B5B4B]">{t.codeSub}</p>
                </section>
                {leaving ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#FFE3DA] p-3">
                    <span className="flex-1 text-[14px] font-semibold">{t.leaveSure}</span>
                    <button type="button" onClick={() => void act(leaveSquad).then(() => setLeaving(false))} className="rounded-xl bg-[#9A2A12] px-4 py-2 font-bold text-white" data-testid="squad-leave-yes">{t.yes}</button>
                    <button type="button" onClick={() => setLeaving(false)} className="rounded-xl border-2 border-[#EADFCC] bg-[#FFFFFF] px-4 py-2 font-bold">{t.no}</button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setLeaving(true)} className="inline-flex items-center gap-1.5 self-start text-[14px] font-bold text-[#9A2A12]" data-testid="squad-leave">
                    <LogOut className="h-4 w-4" aria-hidden /> {t.leave}
                  </button>
                )}
              </div>

              <section className="flex flex-col gap-3 rounded-[24px] border-2 border-[#9FD8C9] bg-[#EAF7F3] p-4 lg:col-span-2" aria-labelledby="sq-ideas" data-testid="squad-ideas">
                <h2 id="sq-ideas" className="text-[20px] font-extrabold">🤝 {t.ideas}</h2>
                <p className="-mt-2 text-[14px] text-[#5A4A3B]">{t.ideasSub}</p>
                {ideas && !ideas.length && <p className="text-[14px]">{t.noIdeas}</p>}
                <ul className="grid gap-3 md:grid-cols-2">
                  {(ideas || []).map((u) => {
                    const sbx = getSandbox(u.world)!;
                    return (
                      <li key={u.mission_id} className="flex flex-col gap-2 rounded-2xl bg-[#FFFFFF] p-3" data-testid="squad-idea">
                        <b className="text-[16px]">{u.title[lang]} {u.complete ? <span className="ml-1 rounded-full bg-[#146C45] px-2 py-0.5 text-[11px] text-white">{t.ready}</span> : null}</b>
                        <ul className="flex flex-col gap-1 text-[14px]">
                          {u.picks.map((p) => (
                            <li key={p.key} className="flex flex-wrap items-center gap-2">
                              <span>{p.emoji} <b>{p.name}</b> · {p.mine ? t.you : p.owner} · {p.handles.map((k) => eventKindLabel(sbx, k)[lang]).join(', ')}</span>
                              {!p.mine && (borrowedKeys.includes(p.key) ? (
                                <span className="text-[13px] font-bold text-[#146C45]">{t.borrowed}</span>
                              ) : (
                                <button type="button" onClick={() => void borrowAgent(p.key).then(() => syncAgents(true)).then(() => setBorrowedKeys((k) => [...k, p.key]), (e) => setErr((e as Error).message))} className="rounded-lg border-2 border-[#9FD8C9] px-2 py-0.5 text-[12px] font-bold" data-testid="squad-borrow">
                                  {t.borrow(p.name)}
                                </button>
                              ))}
                            </li>
                          ))}
                        </ul>
                        {u.missing.length > 0 && <span className="text-[13px] text-[#8A5A10]">{t.needs(u.missing.map((k) => eventKindLabel(sbx, k)[lang]).join(', '))}</span>}
                        <Link href={`/playground/team/${u.mission_id}?suggest=1`} className="self-start rounded-xl bg-[#0B4F4A] px-3 py-1.5 text-[13px] font-extrabold text-white">{t.tryIt}</Link>
                      </li>
                    );
                  })}
                </ul>
              </section>

              <section className="flex flex-col gap-3 rounded-[24px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-4" aria-labelledby="sq-board">
                <h2 id="sq-board" className="text-[20px] font-extrabold">{t.board}</h2>
                <ol className="flex max-h-[340px] flex-col gap-2 overflow-y-auto" aria-live="polite" data-testid="squad-feed">
                  {!sq.feed.length && <li className="text-[14px] text-[#6B5B4B]">{t.empty}</li>}
                  {sq.feed.map((f, i) => (
                    <li key={i} className={cn('max-w-[90%] rounded-2xl px-3 py-2 text-[14px]', f.you ? 'self-end bg-[#EEF1FF]' : 'self-start bg-[#FBF6EC]')}>
                      <b className="block text-[12px] text-[#6B5B4B]">{f.name}</b>
                      {f.emoji} {f.text[lang]}
                    </li>
                  ))}
                </ol>
                <p className="text-[12px] font-extrabold uppercase tracking-wide text-[#6B5B4B]">{t.say}</p>
                <div className="grid grid-cols-2 gap-2" data-testid="squad-presets">
                  {SQUAD_MESSAGES.map((m) => (
                    <button key={m.id} type="button" disabled={busy} onClick={() => void act(() => squadMessage(m.id))} className="rounded-xl border-2 border-[#EADFCC] bg-[#FBF6EC] px-2 py-2 text-left text-[13px] font-semibold hover:border-[#2C3A85] disabled:opacity-50">
                      {m.emoji} {m.text[lang]}
                    </button>
                  ))}
                </div>
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

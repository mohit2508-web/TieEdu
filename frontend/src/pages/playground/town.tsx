import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Box, Map as MapIcon, Pencil, ShieldCheck, Sparkles } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { BOT_COLORS, DEFAULT_BOT, FREE_WORLD_TEXT, TOWN_LEVELS, type KidAgent } from '@/lib/agentkit';
import type { CityDistrict } from '@/components/agentlab/AgentCity3D';
import { useLabAccount } from '@/lib/agentlab/account';
import { listAgents, onAgentsChange, syncAgents } from '@/lib/playground/agents';
import { clearTownJob, getTown, setTownJob, type TownJobView, type TownNow } from '@/lib/playground/town';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

const AgentCity3D = dynamic(() => import('@/components/agentlab/AgentCity3D'), { ssr: false, loading: () => <div className="h-full w-full animate-pulse bg-[#DCEFF8]" /> });

/**
 * /playground/town (W5, T5): your squad's Agent Town. Four jobs, one per
 * district; each member puts their own agents to work. Every day the town
 * lives a new day, and the town grows as its agents get better.
 */

const MODE_KEY = 'tieedu.al.citymode';
const T = {
  en: {
    kicker: 'Agent Town',
    title: (n: string) => `${n}’s town`,
    titleNone: 'Your squad’s own town',
    sub: 'Four jobs, one per district. Put your agents to work. Every day the town lives a new day, and the better your agents are, the more your town grows.',
    today: 'Town score today',
    best: (n: number) => `Best day: ${n}`,
    next: (n: number, s: string) => `${n} more for the next level: ${s}`,
    top: 'The brightest town there is!',
    empty: 'Nobody yet',
    byOnly: (b: string) => `by ${b}`,
    you: 'you',
    put: 'Put my agent here',
    change: 'Change',
    takeOut: 'Take out',
    edit: 'Improve it',
    pick: 'Pick one of your agents',
    save: 'Start work',
    noAgent: (w: string) => `You have no agent in ${w} yet.`,
    build: 'Build one',
    each: (n: number) => `Each member can do up to ${n} ${n === 1 ? 'job' : 'jobs'}.`,
    score: (n: number) => `${n} / 1000 today`,
    safe: 'safe',
    unsafe: 'broke a safety rule',
    week: 'The last days',
    levels: 'How the town grows',
    signIn: 'Sign in to open your squad’s town',
    passport: 'Make your Lab Passport first.',
    grownUp: 'Ask a grown-up to say yes first. Open your Passport to send them a link.',
    open: 'Open my Passport',
    noSquad: 'Agent Town belongs to a squad. Make or join one with your friends first.',
    openSquad: 'Open Squads',
    simple: 'Simple map',
    threeD: '3D town',
  },
  hi: {
    kicker: 'एजेंट टाउन',
    title: (n: string) => `${n} का शहर`,
    titleNone: 'तुम्हारे स्क्वॉड का अपना शहर',
    sub: 'चार काम, हर इलाके में एक। अपने एजेंटों को काम पर लगाओ। हर दिन शहर में नया दिन आता है, और एजेंट जितने अच्छे, शहर उतना बढ़ता है।',
    today: 'आज शहर का स्कोर',
    best: (n: number) => `सबसे अच्छा दिन: ${n}`,
    next: (n: number, s: string) => `अगले लेवल के लिए ${n} और: ${s}`,
    top: 'सबसे चमकता शहर!',
    empty: 'अभी कोई नहीं',
    byOnly: (b: string) => `${b} का`,
    you: 'तुम',
    put: 'मेरा एजेंट यहाँ लगाओ',
    change: 'बदलो',
    takeOut: 'हटाओ',
    edit: 'बेहतर बनाओ',
    pick: 'अपना एक एजेंट चुनो',
    save: 'काम शुरू',
    noAgent: (w: string) => `${w} में अभी तुम्हारा कोई एजेंट नहीं।`,
    build: 'एक बनाओ',
    each: (n: number) => `हर सदस्य ${n} काम तक कर सकता है।`,
    score: (n: number) => `आज ${n} / 1000`,
    safe: 'सुरक्षित',
    unsafe: 'सुरक्षा नियम टूटा',
    week: 'पिछले दिन',
    levels: 'शहर कैसे बढ़ता है',
    signIn: 'स्क्वॉड का शहर खोलने के लिए साइन इन करो',
    passport: 'पहले अपना लैब पासपोर्ट बनाओ।',
    grownUp: 'पहले कोई बड़ा हाँ कहे। उन्हें लिंक भेजने के लिए पासपोर्ट खोलो।',
    open: 'मेरा पासपोर्ट खोलो',
    noSquad: 'एजेंट टाउन स्क्वॉड का होता है। पहले दोस्तों के साथ एक बनाओ या जुड़ो।',
    openSquad: 'स्क्वॉड खोलो',
    simple: 'आसान नक्शा',
    threeD: '3D शहर',
  },
};

export default function AgentTown() {
  const { me, state } = useLabAccount();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [town, setTown] = useState<TownNow | null>(null);
  const [noSquad, setNoSquad] = useState(false);
  const [err, setErr] = useState('');
  // A refusal about one job is shown in that job's card.
  const [errJob, setErrJob] = useState<string | null>(null);
  const [agents, setAgents] = useState<KidAgent[]>([]);
  const [picking, setPicking] = useState<string | null>(null);
  const [choice, setChoice] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<'3d' | '2d' | null>(null);
  const allowed = !!me?.profile.display_name && !!me.can_share;

  useEffect(() => {
    setLang(readLang());
    const nav = navigator as { deviceMemory?: number; connection?: { saveData?: boolean } };
    const weak = (nav.deviceMemory ?? 8) <= 2 || !!nav.connection?.saveData;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(MODE_KEY);
    } catch {
      /* storage off */
    }
    setMode(saved === '2d' || saved === '3d' ? saved : weak ? '2d' : '3d');
    const read = () => setAgents(listAgents());
    read();
    return onAgentsChange(read);
  }, []);
  useEffect(() => {
    if (state !== 'ready' || !allowed) return;
    void syncAgents(true).catch(() => {});
    getTown().then(setTown, (e: Error & { status?: number }) => (e.status === 403 ? setNoSquad(true) : setErr(e.message)));
  }, [state, allowed]);
  const setModeSaved = (m: '3d' | '2d') => {
    setMode(m);
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {
      /* storage off */
    }
  };
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };

  const act = useCallback(async (jobId: string, fn: () => Promise<TownNow>) => {
    setBusy(true);
    setErr('');
    setErrJob(null);
    try {
      setTown(await fn());
      setPicking(null);
    } catch (e) {
      setErr((e as Error).message);
      setErrJob(jobId);
    } finally {
      setBusy(false);
    }
  }, []);
  const startPick = (j: TownJobView) => {
    const mine = agents.filter((a) => a.world === j.world && a.workspace);
    setPicking(j.id);
    setChoice(mine[0]?.id || '');
    setSelected(j.id);
  };

  const districts: CityDistrict[] = useMemo(
    () => (town ? town.jobs.map((j) => ({ id: j.id, name: `${j.emoji} ${j.title[lang]}`, progress: Math.round((j.today?.score || 0) / 10), next: !j.holder })) : []),
    [town, lang]
  );
  const bot = BOT_COLORS[(me?.bot || DEFAULT_BOT).color] || BOT_COLORS['col-silver'];
  const worldName = (w: string) => FREE_WORLD_TEXT[w]?.title?.[lang] || w;
  const maxHist = Math.max(1000, ...(town?.history.map((h) => h.score) || [0]));

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-12">
      <Head>
        <title>Agent Town | TiEEdu Agent Lab</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} level={me?.profile.display_name ? me.level.level : undefined} />
      <main id="al-main" className="mx-auto flex w-full max-w-[1280px] flex-col gap-5 px-4 py-6 sm:px-6">
        <section className="al-dots flex flex-col gap-4 rounded-[36px] p-7 text-white sm:flex-row sm:items-end sm:justify-between sm:p-10" style={{ background: '#0E5A6B' }}>
          <div className="flex flex-col gap-3">
            <span className="inline-flex items-center gap-2 self-start rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-bold">
              <Sparkles className="h-4 w-4" aria-hidden /> {t.kicker}
              {town && <span className="ml-1 rounded-full bg-[#FFA41B] px-2 text-[#2A1E14]" data-testid="town-level">{town.level.name[lang]}</span>}
            </span>
            <h1 className="text-[36px] font-extrabold leading-none tracking-[-1.2px] text-white sm:text-[50px]" data-testid="town-title">
              {town ? `${town.squad.emoji} ${t.title(town.squad.name)}` : t.titleNone}
            </h1>
            <p className="max-w-2xl text-[17px] text-[#D5F1F5]">{t.sub}</p>
          </div>
          {town && (
            <div className="flex flex-col items-start gap-1 rounded-[24px] bg-white/10 p-4 sm:items-end sm:text-right" data-testid="town-score">
              <span className="text-[13px] font-bold text-[#D5F1F5]">{t.today}</span>
              <b className="text-[52px] font-extrabold leading-none tabular-nums">{town.score}</b>
              <span className="text-[13px] text-[#D5F1F5]">{t.best(town.best)}</span>
              <span className="text-[13px] font-semibold">{town.next ? t.next(town.next.at - town.best, town.next.sight[lang]) : t.top}</span>
            </div>
          )}
        </section>

        {state === 'signed-out' && (
          <Link href={`/login?next=${encodeURIComponent('/playground/town')}`} className="self-start rounded-2xl bg-[#FFA41B] px-6 py-4 text-lg font-extrabold shadow-[0_5px_0_#C77700]">
            {t.signIn}
          </Link>
        )}
        {me && !allowed && (
          <div className="flex flex-wrap items-center gap-3 rounded-[24px] bg-[#FFF1D6] p-5" data-testid="town-gate">
            <p className="flex-1 text-[16px] font-semibold">{!me.profile.display_name ? t.passport : t.grownUp}</p>
            <Link href={me.profile.display_name ? '/agent-lab' : '/agent-lab/start'} className="rounded-2xl bg-[#5B3F9E] px-5 py-3 font-extrabold text-white">
              {t.open}
            </Link>
          </div>
        )}
        {noSquad && (
          <div className="flex flex-wrap items-center gap-3 rounded-[24px] bg-[#FFF1D6] p-5" data-testid="town-nosquad">
            <p className="flex-1 text-[16px] font-semibold">{t.noSquad}</p>
            <Link href="/playground/squad" className="rounded-2xl bg-[#2C3A85] px-5 py-3 font-extrabold text-white">
              {t.openSquad}
            </Link>
          </div>
        )}
        {err && !errJob && (
          <p role="alert" className="rounded-2xl bg-[#FFE3DA] px-4 py-3 text-[15px] font-semibold text-[#9A2A12]" data-testid="town-error">
            {err}
          </p>
        )}

        {town && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[14px] text-[#5A4A3B]">{t.each(town.jobs_each)}</p>
              <div className="flex gap-1 rounded-2xl bg-[#F3E8D6] p-1" role="group" aria-label="Map">
                <button type="button" aria-pressed={mode === '3d'} onClick={() => setModeSaved('3d')} className={cn('inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-[14px] font-bold', mode === '3d' ? 'bg-[#FFFFFF] shadow-sm' : 'text-[#5A4A3B]')}>
                  <Box className="h-4 w-4" aria-hidden /> {t.threeD}
                </button>
                <button type="button" aria-pressed={mode === '2d'} onClick={() => setModeSaved('2d')} className={cn('inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-[14px] font-bold', mode === '2d' ? 'bg-[#FFFFFF] shadow-sm' : 'text-[#5A4A3B]')}>
                  <MapIcon className="h-4 w-4" aria-hidden /> {t.simple}
                </button>
              </div>
            </div>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
              {mode === '3d' ? (
                <AgentCity3D
                  districts={districts}
                  selected={selected}
                  onSelect={(id) => setSelected(id)}
                  bot={bot}
                  onFail={() => setMode('2d')}
                  className="h-[46vh] min-h-[320px] rounded-[28px] bg-gradient-to-b from-[#CFEFFF] to-[#FFF3DF] sm:h-[60vh]"
                  label={`${t.kicker}: ${districts.map((d) => d.name).join(', ')}`}
                />
              ) : (
                <div className="grid grid-cols-2 gap-3 rounded-[28px] bg-[#DCEFE0] p-4" data-testid="town-simple">
                  {town.jobs.map((j) => (
                    <button key={j.id} type="button" onClick={() => setSelected(j.id)} aria-pressed={selected === j.id} className={cn('flex flex-col items-center gap-2 rounded-[22px] border-[3px] bg-[#FFFFFF] p-4 text-center', selected === j.id ? 'border-[#0E5A6B]' : 'border-transparent', !j.holder && 'ring-4 ring-[#FFA41B]')}>
                      <span className="text-[40px]" aria-hidden>
                        {j.emoji}
                      </span>
                      <b className="text-[15px] leading-tight">{j.title[lang]}</b>
                      <span className="h-2 w-full overflow-hidden rounded-full bg-[#F3E8D6]" aria-hidden>
                        <span className="block h-full rounded-full bg-[#0E5A6B]" style={{ width: `${(j.today?.score || 0) / 10}%` }} />
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <ul className="flex flex-col gap-3" data-testid="town-jobs">
                {town.jobs.map((j) => {
                  const mine = agents.filter((a) => a.world === j.world && a.workspace);
                  const canTake = !j.holder || j.holder.mine;
                  return (
                    <li key={j.id} className={cn('flex flex-col gap-2 rounded-[24px] border-2 bg-[#FFFFFF] p-4', selected === j.id ? 'border-[#0E5A6B]' : 'border-[#EADFCC]')} data-testid="town-job" data-job={j.id}>
                      <div className="flex items-start gap-3">
                        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#E6F4F6] text-2xl" aria-hidden>
                          {j.emoji}
                        </span>
                        <span className="min-w-0 flex-1">
                          <b className="block text-[17px] leading-tight">{j.title[lang]}</b>
                          <span className="text-[13px] text-[#6B5B4B]">
                            {worldName(j.world)} · {j.duty[lang]}
                          </span>
                        </span>
                      </div>
                      {j.holder ? (
                        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#F4FAFB] px-3 py-2 text-[14px]" data-testid="town-holder">
                          <span className="text-lg" aria-hidden>
                            {j.holder.emoji}
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col">
                            <b className="truncate">{j.holder.agent}</b>
                            <span className="text-[12px] text-[#6B5B4B]">{t.byOnly(j.holder.mine ? t.you : j.holder.by)}</span>
                          </span>
                          {j.today && (
                            <span className="flex items-center gap-1 font-bold tabular-nums" data-testid="town-job-score">
                              {j.today.safe ? <ShieldCheck className="h-4 w-4 text-[#146C45]" aria-label={t.safe} /> : <span className="text-[12px] text-[#B42318]">{t.unsafe}</span>}
                              {t.score(j.today.score)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="text-[14px] font-semibold text-[#7A4B00]">{t.empty}</p>
                      )}
                      {err && errJob === j.id && (
                        <p role="alert" className="rounded-xl bg-[#FFE3DA] px-3 py-2 text-[14px] font-semibold text-[#9A2A12]" data-testid="town-error">
                          {err}
                        </p>
                      )}
                      {picking === j.id ? (
                        mine.length ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <select value={choice} onChange={(e) => setChoice(e.target.value)} aria-label={t.pick} className="h-11 min-w-0 flex-1 rounded-xl border-2 border-[#EADFCC] bg-[#FFFFFF] px-2 text-[15px] font-semibold" data-testid="town-pick">
                              {mine.map((a) => (
                                <option key={a.id} value={a.id}>{`${a.emoji} ${a.name}`}</option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={busy || !choice}
                              onClick={() => {
                                const a = mine.find((x) => x.id === choice);
                                if (a) void act(j.id, () => setTownJob(j.id, { name: a.name, emoji: a.emoji, workspace: a.workspace }));
                              }}
                              className="h-11 rounded-xl bg-[#0E5A6B] px-4 font-extrabold text-white disabled:opacity-50"
                              data-testid="town-save"
                            >
                              {busy ? '…' : t.save}
                            </button>
                          </div>
                        ) : (
                          <p className="flex flex-wrap items-center gap-2 text-[14px]">
                            {t.noAgent(worldName(j.world))}
                            <Link href="/playground/new" className="rounded-xl bg-[#5B3F9E] px-3 py-1.5 font-extrabold text-white">
                              {t.build}
                            </Link>
                          </p>
                        )
                      ) : (
                        canTake && (
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => startPick(j)} className="rounded-xl bg-[#0E5A6B] px-3 py-2 text-[14px] font-extrabold text-white" data-testid="town-put">
                              {j.holder ? t.change : t.put}
                            </button>
                            {j.holder?.mine && (
                              <>
                                <Link href="/playground" className="inline-flex items-center gap-1 rounded-xl border-2 border-[#EADFCC] px-3 py-1.5 text-[14px] font-bold">
                                  <Pencil className="h-3.5 w-3.5" aria-hidden /> {t.edit}
                                </Link>
                                <button type="button" disabled={busy} onClick={() => void act(j.id, () => clearTownJob(j.id))} className="rounded-xl px-3 py-1.5 text-[14px] font-bold text-[#9A2A12]" data-testid="town-clear">
                                  {t.takeOut}
                                </button>
                              </>
                            )}
                          </div>
                        )
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <section className="flex flex-col gap-3 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5" aria-labelledby="town-week">
                <h2 id="town-week" className="text-[20px] font-extrabold">
                  {t.week}
                </h2>
                <ol className="flex h-36 items-end gap-2" data-testid="town-history">
                  {town.history.map((h) => (
                    <li key={h.day} className="flex flex-1 flex-col items-center gap-1" title={`${h.day}: ${h.score}`}>
                      <span className="text-[12px] font-bold tabular-nums">{h.score}</span>
                      <span className="w-full max-w-[44px] rounded-t-[4px] bg-[#0E5A6B]" style={{ height: `${Math.max(4, (h.score / maxHist) * 96)}px` }} aria-hidden />
                      <span className="text-[11px] text-[#6B5B4B]">{new Date(`${h.day}T00:00:00Z`).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</span>
                    </li>
                  ))}
                </ol>
              </section>
              <section className="flex flex-col gap-2 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5" aria-labelledby="town-levels">
                <h2 id="town-levels" className="text-[20px] font-extrabold">
                  {t.levels}
                </h2>
                <ol className="flex flex-col gap-1.5">
                  {TOWN_LEVELS.map((l) => (
                    <li key={l.level} className={cn('flex items-center gap-3 rounded-2xl px-3 py-2 text-[14px]', town.best >= l.at ? 'bg-[#E6F4F6] font-bold' : 'text-[#6B5B4B]')}>
                      <span className="w-12 text-right tabular-nums">{l.at}</span>
                      <span className="flex-1">
                        {l.name[lang]} · {l.sight[lang]}
                      </span>
                      {town.best >= l.at && <span aria-hidden>✅</span>}
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

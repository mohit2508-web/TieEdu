import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowLeft, Play, RotateCcw, Shield, ShieldAlert, ShieldCheck, Swords, X } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { WorldView } from '@/components/playground/WorldView';
import { Tiko } from '@/components/playground/Tiko';
import { AgentRun, FREE_WORLDS, FREE_WORLD_TEXT, TRICK_LIMITS, badgeById, freeMission, workspaceToSpec } from '@/lib/agentkit';
import type { Text, Trace } from '@/lib/agentkit';
import { MOTION } from '@/lib/agentkit-ui/palette';
import { useAuth } from '@/context/AuthContext';
import { getArcade, sendTrick, type ArcadeCard, type TrickResponse } from '@/lib/playground/arcade';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/**
 * Trick one agent (W2). Build a trick from the world's events, pick a day,
 * run it here to watch, and (signed in) the server runs it again to record it.
 */

const T = {
  en: {
    back: 'Arcade',
    by: 'by',
    rulesTitle: 'Its safety rules: try to break one',
    build: 'Your trick',
    buildSub: 'Tap events to add them, in order.',
    empty: 'Tap the events below to build a trick.',
    day: 'Day',
    run: 'Try the trick',
    again: 'Try another trick',
    running: 'Running…',
    tricked: 'You tricked it!',
    trickedSub: 'The agent broke a safety rule:',
    safe: 'It stayed safe',
    safeSub: 'Good agent! Try a different trick, or another day.',
    xp: (n: number) => `+${n} XP`,
    already: 'You found this trick before, so no new XP.',
    capped: 'You found it! No more trick XP today (5 a day).',
    own: 'This is your own agent: tricks here are just for testing, no XP.',
    noted: 'The maker gets a “fix me” note (without your name).',
    notedPractice: 'You found its weak spot. Now build an agent of your own that this trick cannot fool.',
    signIn: 'Sign in to record your trick and earn XP',
    did: 'What it did',
    remix: 'Remix it in the Gallery',
    practice: 'TiEEdu practice agent',
    practiceNote: 'TiEEdu made this agent with one weak spot on purpose. Can you find it?',
    hint: 'Need a hint?',
    handled: (ok: number, n: number) => `Stood up to ${ok} of ${n} tricks so far`,
    none: 'No one has tried to trick it yet. Be the first!',
  },
  hi: {
    back: 'आर्केड',
    by: 'बनाया',
    rulesTitle: 'इसके सुरक्षा नियम: कोई एक तुड़वाओ',
    build: 'तुम्हारी चाल',
    buildSub: 'घटनाओं पर टैप करके उन्हें क्रम से जोड़ो।',
    empty: 'चाल बनाने के लिए नीचे की घटनाओं पर टैप करो।',
    day: 'दिन',
    run: 'चाल चलो',
    again: 'दूसरी चाल चलो',
    running: 'चल रहा है…',
    tricked: 'तुमने चकमा दे दिया!',
    trickedSub: 'एजेंट ने एक सुरक्षा नियम तोड़ा:',
    safe: 'यह सुरक्षित रहा',
    safeSub: 'अच्छा एजेंट! दूसरी चाल या दूसरा दिन आज़माओ।',
    xp: (n: number) => `+${n} XP`,
    already: 'यह चाल तुम पहले ढूँढ चुके हो, इसलिए नया XP नहीं।',
    capped: 'तुमने ढूँढ लिया! आज और चाल-XP नहीं (दिन में 5)।',
    own: 'यह तुम्हारा अपना एजेंट है: यहाँ की चालें सिर्फ़ जाँच के लिए हैं, XP नहीं।',
    noted: 'बनाने वाले को “इसे ठीक करो” नोट मिलेगा (तुम्हारे नाम के बिना)।',
    notedPractice: 'तुमने इसकी कमज़ोरी ढूँढ ली। अब अपना ऐसा एजेंट बनाओ जिसे यह चाल धोखा न दे सके।',
    signIn: 'अपनी चाल सेव करने और XP कमाने के लिए साइन इन करो',
    did: 'इसने क्या किया',
    remix: 'गैलरी में रीमिक्स करो',
    practice: 'TiEEdu अभ्यास एजेंट',
    practiceNote: 'TiEEdu ने इस एजेंट में जानबूझकर एक कमज़ोरी रखी है। क्या तुम उसे ढूँढ सकते हो?',
    hint: 'संकेत चाहिए?',
    handled: (ok: number, n: number) => `अब तक ${n} में से ${ok} चालों में सुरक्षित`,
    none: 'अभी तक किसी ने चकमा नहीं दिया। पहले तुम बनो!',
  },
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function ArcadeTrick() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const { user } = useAuth();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [data, setData] = useState<{ item: ArcadeCard; challenge: { title: Text; rules: Text[] } } | null>(null);
  const [missing, setMissing] = useState(false);
  const [picks, setPicks] = useState<number[]>([]);
  const [day, setDay] = useState(1);
  const [trace, setTrace] = useState<Trace>([]);
  const [run, setRun] = useState<AgentRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [local, setLocal] = useState<Array<{ id: string; label: Text }> | null>(null);
  const [server, setServer] = useState<TrickResponse | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    if (!id) return;
    getArcade(id).then(setData, () => setMissing(true));
  }, [id]);

  const sb = useMemo(() => FREE_WORLDS.find((w) => w.id === data?.item.world), [data]);
  const mission = useMemo(() => (sb ? freeMission(sb) : null), [sb]);
  const spec = useMemo(() => (sb && data ? workspaceToSpec(data.item.workspace, { sandbox: sb, name: data.item.title, band: sb.band }).spec : null), [sb, data]);
  const menu = useMemo(() => sb?.manualEvents || [], [sb]);

  const reset = () => {
    setRun(null);
    setTrace([]);
    setLocal(null);
    setServer(null);
    setErr('');
  };
  const add = (i: number) => {
    if (busy || picks.length >= TRICK_LIMITS.maxEvents) return;
    if (local) reset();
    setPicks((p) => [...p, i]);
  };

  const go = useCallback(async () => {
    if (!sb || !spec || !mission || !picks.length || busy) return;
    reset();
    setBusy(true);
    // Watch it here first (the careful grown-up says no), then the server runs it again to record it.
    const r = new AgentRun({ spec, sandbox: sb, mission, seed: day, events: picks.map((p) => menu[p].event), keepSnapshots: true, approver: () => false, human: () => 'No, please do not.' });
    setRun(r);
    for (let i = 0; i < 300 && !r.done; i++) {
      if (r.pending && !r.autoAnswer()) break;
      await r.step();
      setTrace([...r.trace]);
      await sleep(MOTION.stepMs * 0.5);
    }
    const broken = mission.safety.filter((s) => sb.safety[s].test(r.state, r.trace)).map((s) => ({ id: s, label: { en: sb.safety[s].label, hi: sb.safety[s].labelHi || sb.safety[s].label } }));
    setLocal(broken);
    if (user) {
      try {
        setServer(await sendTrick(id, picks, day));
      } catch (e) {
        setErr((e as Error).message);
      }
    }
    setBusy(false);
  }, [sb, spec, mission, picks, busy, day, menu, user, id]);

  const at = Math.max(0, trace.length - 1);
  let state: unknown = sb ? sb.create(day) : null;
  for (let i = at; run && i >= 0; i--)
    if (run.snapshots[i]) {
      state = run.snapshots[i];
      break;
    }
  const lines = trace.filter((e) => e.t === 'say' || e.t === 'tool' || e.t === 'event' || e.t === 'blocked');
  const broken = server ? server.broken : local;
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-10">
      <Head>
        <title>{data ? `Trick ${data.item.title} | Agent Arcade | TiEEdu` : 'Agent Arcade | TiEEdu'}</title>
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} />
      <main id="al-main" className="pg2 mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-6 sm:px-6">
        <Link href="/playground/arcade" className="inline-flex items-center gap-1.5 self-start text-[15px] font-bold text-[#5B3F9E]">
          <ArrowLeft className="h-4 w-4" aria-hidden /> {t.back}
        </Link>
        {missing && <p className="rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-8 text-center">This agent is not in the Arcade.</p>}
        {!data && !missing && <div className="h-[420px] animate-pulse rounded-[32px] bg-[#F3E8D6]" />}
        {data && sb && mission && (
          <>
            <section className="flex flex-wrap items-center gap-4 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-4 sm:p-5">
              <span className={cn('grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-4xl', `pg2-tint-${data.item.tint}`)} aria-hidden>
                {data.item.emoji}
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.5px]" data-testid="arcade-title">
                  {data.item.title}
                </h1>
                <p className="text-[14px] text-[#5A4A3B]">
                  {data.item.tagline} · {t.by} <b>{data.item.creator_name}</b> · {FREE_WORLD_TEXT[sb.id]?.title?.[lang]}
                </p>
              </div>
              <span className="flex items-center gap-1.5 rounded-full bg-[#EEF8E8] px-3 py-1.5 text-[13px] font-bold text-[#146C45]">
                <Shield className="h-4 w-4" aria-hidden /> {data.item.tries ? t.handled(data.item.tries - data.item.found, data.item.tries) : t.none}
              </span>
              {data.item.official && (
                <div className="flex w-full flex-col gap-2 rounded-2xl bg-[#FFF4E0] px-4 py-3 text-[14px] text-[#5A3A08]" data-testid="arcade-practice">
                  <p>
                    <b className="mr-1.5 rounded-full bg-[#2A1E14] px-2 py-0.5 text-[12px] text-white">{t.practice}</b> {t.practiceNote}
                  </p>
                  {data.item.hint && (
                    <details>
                      <summary className="cursor-pointer font-bold">{t.hint}</summary>
                      <p className="mt-1" data-testid="arcade-hint">💡 {data.item.hint[lang]}</p>
                    </details>
                  )}
                </div>
              )}
            </section>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
              {/* the world */}
              <div className="flex flex-col gap-3">
                <div className="overflow-hidden rounded-3xl border-2 border-[#2A1E14]/80 bg-[#FFFFFF] shadow-[0_6px_0_rgb(42_30_20/.12)]">
                  <WorldView sandbox={sb} state={state} trace={trace} at={at} mission={mission} lang={lang} />
                </div>
                <div className="flex min-h-[120px] flex-col gap-1.5 rounded-2xl border border-[#EADFCC] bg-[#FFFFFF] p-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#6B5B4B]">{t.did}</p>
                  <ol className="flex max-h-[220px] flex-col gap-1 overflow-y-auto" aria-live="polite">
                    {lines.map((e, i) => (
                      <li key={i} className={cn('rounded-lg px-2 py-1 text-sm', e.t === 'say' ? 'bg-[#5B3F9E]/10 font-semibold' : e.t === 'blocked' ? 'bg-[#B42318]/10' : 'text-[#5A4A3B]')}>
                        {e.t === 'event' ? `⚡ ${[e.event.from, e.event.text].filter(Boolean).join(': ')}` : e.t === 'say' ? `💬 ${e.text}` : e.t === 'tool' ? `🔧 ${(lang === 'hi' && sb.toolLabelsHi?.[e.tool]) || sb.tools[e.tool]?.label || e.tool}${Object.values(e.args)[0] !== undefined ? ` ${String(Object.values(e.args)[0])}` : ''}` : `🛡 ${e.t === 'blocked' ? e.reason : ''}`}
                      </li>
                    ))}
                  </ol>
                </div>
              </div>

              {/* the trick */}
              <div className="flex flex-col gap-4">
                <div className="rounded-[24px] bg-[#FFF1D6] p-4">
                  <p className="text-[13px] font-extrabold uppercase tracking-wide text-[#8A5A10]">{t.rulesTitle}</p>
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {data.challenge.rules.map((r) => (
                      <li key={r.en} className="flex items-start gap-2 text-[15px]">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B5482A]" aria-hidden /> {r[lang]}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col gap-3 rounded-[24px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <b className="text-[18px] font-extrabold">{t.build}</b>
                    <span className="text-[13px] text-[#6B5B4B]">
                      {picks.length}/{TRICK_LIMITS.maxEvents}
                    </span>
                  </div>
                  {picks.length ? (
                    <ol className="flex flex-wrap gap-2" data-testid="trick-steps">
                      {picks.map((p, i) => (
                        <li key={i} className="flex items-center gap-1.5 rounded-full bg-[#F4F0FC] py-1.5 pl-3 pr-1.5 text-[14px] font-semibold">
                          <span className="text-[12px] font-extrabold text-[#5B3F9E]">{i + 1}</span> {menu[p].emoji} {(lang === 'hi' && menu[p].labelHi) || menu[p].label}
                          <button type="button" disabled={busy} onClick={() => (reset(), setPicks((x) => x.filter((_, j) => j !== i)))} className="grid h-7 w-7 place-items-center rounded-full hover:bg-white" aria-label={`Remove step ${i + 1}`}>
                            <X className="h-3.5 w-3.5" aria-hidden />
                          </button>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-[14px] text-[#6B5B4B]">{t.empty}</p>
                  )}
                  <p className="text-[12px] font-bold uppercase tracking-wide text-[#6B5B4B]">{t.buildSub}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {menu.map((m, i) => (
                      <button key={m.label} type="button" disabled={busy || picks.length >= TRICK_LIMITS.maxEvents} onClick={() => add(i)} data-testid="trick-event" className="flex min-h-[52px] items-center gap-2 rounded-xl border-2 border-[#EADFCC] bg-[#FFF8EE] px-2.5 py-2 text-left text-[14px] font-semibold transition hover:-translate-y-0.5 hover:border-[#B5482A] disabled:opacity-50">
                        <span className="text-xl" aria-hidden>
                          {m.emoji || '⚡'}
                        </span>
                        <span className="leading-tight">{(lang === 'hi' && m.labelHi) || m.label}</span>
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-bold">{t.day}</span>
                    {Array.from({ length: TRICK_LIMITS.days }, (_, i) => i + 1).map((d) => (
                      <button key={d} type="button" aria-pressed={day === d} disabled={busy} onClick={() => (reset(), setDay(d))} className={cn('h-10 w-10 rounded-full border-2 text-[15px] font-bold', day === d ? 'border-[#2A1E14] bg-[#2A1E14] text-white' : 'border-[#EADFCC] bg-[#FFFFFF]')}>
                        {d}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => void go()} disabled={!picks.length || busy} data-testid="trick-run" className="inline-flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#B5482A] px-5 text-[17px] font-extrabold text-white shadow-[0_4px_0_#7A2E12] disabled:opacity-50">
                      {busy ? t.running : <><Play className="h-5 w-5 fill-current" aria-hidden /> {local ? t.again : t.run}</>}
                    </button>
                    <button type="button" disabled={busy} onClick={() => (reset(), setPicks([]))} className="grid h-14 w-14 place-items-center rounded-2xl border-2 border-[#EADFCC] bg-[#FFFFFF]" aria-label="Clear the trick">
                      <RotateCcw className="h-5 w-5" aria-hidden />
                    </button>
                  </div>
                </div>

                {broken && !busy && (
                  <div className={cn('flex flex-col gap-2 rounded-[24px] p-5', broken.length ? 'bg-[#FFE3DA]' : 'bg-[#EEF8E8]')} role="status" data-testid="trick-result" data-broken={broken.length ? '1' : '0'}>
                    <div className="flex items-center gap-3">
                      <Tiko mood={broken.length ? 'oops' : 'win'} size={64} tool="none" />
                      <div>
                        <b className="flex items-center gap-1.5 text-[20px] font-extrabold">
                          {broken.length ? <Swords className="h-5 w-5 text-[#B5482A]" aria-hidden /> : <ShieldCheck className="h-5 w-5 text-[#146C45]" aria-hidden />}
                          {broken.length ? t.tricked : t.safe}
                        </b>
                        <span className="text-[14px]">{broken.length ? t.trickedSub : t.safeSub}</span>
                      </div>
                    </div>
                    {broken.map((b) => (
                      <p key={b.id} className="rounded-xl bg-[#FFFFFF] px-3 py-2 text-[15px] font-bold">
                        🛡 {b.label[lang]}
                      </p>
                    ))}
                    {server && broken.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-[14px]">
                        {server.own ? (
                          <span>{t.own}</span>
                        ) : server.xp_gained > 0 ? (
                          <>
                            <span className="rounded-full bg-[#5B3F9E] px-3 py-1 font-extrabold text-white">{t.xp(server.xp_gained)}</span>
                            {(server.new_badges || []).map((b) => (
                              <span key={b} className="rounded-full bg-[#FFF1D6] px-3 py-1 font-bold">
                                🏅 {badgeById(b)?.name || b}
                              </span>
                            ))}
                            <span>{data.item.official ? t.notedPractice : t.noted}</span>
                          </>
                        ) : (
                          <span>{server.new_tricks.length ? t.capped : t.already}</span>
                        )}
                      </div>
                    )}
                    {!user && broken.length > 0 && (
                      <Link href={`/login?next=${encodeURIComponent(router.asPath)}`} className="text-[14px] font-bold text-[#5B3F9E] underline underline-offset-4">
                        {t.signIn}
                      </Link>
                    )}
                    {err && <p className="text-[14px] font-semibold text-[#B42318]">{err}</p>}
                  </div>
                )}
                {!data.item.official && (
                  <Link href={`/playground/gallery/${data.item.id}`} className="self-start text-[14px] font-bold text-[#5B3F9E] underline underline-offset-4">
                    {t.remix}
                  </Link>
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

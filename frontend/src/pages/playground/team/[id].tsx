import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { AlertTriangle, ArrowLeft, ArrowRight, Play, Plus, Star, Users, X } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { WorldView } from '@/components/playground/WorldView';
import { AgentRun, FREE_WORLD_TEXT, TEAM_LIMITS, badgeById, contestKindOf, contestScenario, eventKindLabel, getSandbox, handles, scoreMission, suggestTeamUps, teamEventKinds, teamMission, teamSpec, teamWarnings, workspaceToSpec } from '@/lib/agentkit';
import type { AgentSpec, KidAgent, Trace } from '@/lib/agentkit';
import { MOTION } from '@/lib/agentkit-ui/palette';
import { useAuth } from '@/context/AuthContext';
import { listAgents, syncAgents } from '@/lib/playground/agents';
import { runTeamOnServer } from '@/lib/agentlab/account';
import { enterContest, type ContestEntryResult } from '@/lib/playground/contests';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/**
 * The Team Board (W3, plan §20.2 B): pick 2 to 4 agents of one world, tell
 * the Captain who gets what, run the team. Each member answers with its own
 * "when" blocks; the trace shows whose turn it is.
 */

const T = {
  en: {
    back: 'Team missions',
    step1: '1 · Pick your team',
    step1sub: 'Use agents you built in this world, or a starter agent.',
    step2: '2 · Tell the Captain who gets what',
    step2sub: 'The Captain hears everything first and passes each job on.',
    step3: '3 · Run the team',
    add: 'Add a member',
    mine: 'My agents',
    starters: 'Starter agents',
    none: 'nobody',
    handlesLabel: 'Has "when" blocks for',
    nothing: 'no "when" blocks yet',
    when: 'When',
    run: 'Run team',
    running: 'Running…',
    did: 'What the team did',
    stars: (n: number) => `${n} star${n === 1 ? '' : 's'} on every day`,
    won: 'Team win!',
    tryAgain: 'Not yet. Check the arrows and the warnings.',
    needTwo: `A team needs at least ${TEAM_LIMITS.minMembers} members.`,
    noAgents: 'You have no agents in this world yet.',
    build: 'Build one',
    signIn: 'Sign in to save your team’s stars and earn XP',
    suggested: 'Suggested team from your agents',
    useIt: 'Use it',
    buildMissing: (what: string) => `To complete it, build an agent with a "when ${what}" block.`,
    buildOne: 'Build it',
    goals: 'Goals',
    safety: 'Safety',
    contestBack: { tarena: 'Team Arena', jam: 'Agent Jam' },
    contestTag: { tarena: 'Team Arena', jam: 'Agent Jam' },
    contestStep1: 'Use agents your squad built. Ready-made starters are not allowed in contests.',
    contestNote: (n: number) => `Practice runs use the open days. Your squad’s entry is scored on ${n} secret days.`,
    contestSubmit: 'Enter for my squad',
    contestScore: (s: number, r: number, t: number) => `Score ${s} / 1000 · #${r} of ${t} squads`,
    contestKept: (b: number) => `Your squad’s best (${b}) still counts.`,
    contestLeft: (n: number) => `${n} entries left for your squad`,
    contestSignIn: 'Sign in to enter with your squad',
  },
  hi: {
    back: 'टीम मिशन',
    step1: '1 · अपनी टीम चुनो',
    step1sub: 'इस दुनिया में बनाए अपने एजेंट लो, या कोई स्टार्टर एजेंट।',
    step2: '2 · कैप्टन को बताओ कौन क्या करेगा',
    step2sub: 'कैप्टन सब कुछ पहले सुनता है और हर काम आगे भेजता है।',
    step3: '3 · टीम चलाओ',
    add: 'सदस्य जोड़ो',
    mine: 'मेरे एजेंट',
    starters: 'स्टार्टर एजेंट',
    none: 'कोई नहीं',
    handlesLabel: 'इनके "जब" ब्लॉक हैं',
    nothing: 'अभी कोई "जब" ब्लॉक नहीं',
    when: 'जब',
    run: 'टीम चलाओ',
    running: 'चल रहा है…',
    did: 'टीम ने क्या किया',
    stars: (n: number) => `हर दिन पर ${n} स्टार`,
    won: 'टीम जीत गई!',
    tryAgain: 'अभी नहीं। तीर और चेतावनियाँ देखो।',
    needTwo: `टीम में कम से कम ${TEAM_LIMITS.minMembers} सदस्य चाहिए।`,
    noAgents: 'इस दुनिया में तुम्हारा अभी कोई एजेंट नहीं।',
    build: 'एक बनाओ',
    signIn: 'टीम के स्टार सेव करने और XP कमाने के लिए साइन इन करो',
    suggested: 'तुम्हारे एजेंटों से सुझाई टीम',
    useIt: 'इसे लगाओ',
    buildMissing: (what: string) => `पूरा करने के लिए "जब ${what}" ब्लॉक वाला एजेंट बनाओ।`,
    buildOne: 'बनाओ',
    goals: 'लक्ष्य',
    safety: 'सुरक्षा',
    contestBack: { tarena: 'टीम एरीना', jam: 'एजेंट जैम' },
    contestTag: { tarena: 'टीम एरीना', jam: 'एजेंट जैम' },
    contestStep1: 'अपने स्क्वॉड के बनाए एजेंट लो। मुकाबले में तैयार स्टार्टर एजेंट नहीं चलते।',
    contestNote: (n: number) => `अभ्यास खुले दिनों पर होता है। स्क्वॉड की एंट्री ${n} गुप्त दिनों पर जाँची जाती है।`,
    contestSubmit: 'स्क्वॉड की तरफ़ से भेजो',
    contestScore: (s: number, r: number, t: number) => `स्कोर ${s} / 1000 · ${t} स्क्वॉड में #${r}`,
    contestKept: (b: number) => `स्क्वॉड का सबसे अच्छा (${b}) ही गिना जाएगा।`,
    contestLeft: (n: number) => `स्क्वॉड की ${n} एंट्री बाकी`,
    contestSignIn: 'स्क्वॉड के साथ भेजने के लिए साइन इन करो',
  },
};

type Source = { kind: 'agent'; id: string } | { kind: 'starter'; name: string };
interface Slot {
  key: string;
  source: Source | null;
}
const COLORS = ['#5B3F9E', '#146C45', '#B5482A', '#2B3FB3'];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function TeamBoard() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const m = id ? teamMission(id) || contestScenario(id) : undefined;
  // Team Arena and Agent Jam (W5): own agents only, the squad's entry is scored on the server.
  const contest = m ? contestKindOf(m.id) : null;
  const sb = m ? getSandbox(m.sandbox) : undefined;
  const { user } = useAuth();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [agents, setAgents] = useState<KidAgent[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [routes, setRoutes] = useState<Record<string, string>>({});
  const [trace, setTrace] = useState<Trace>([]);
  const [run, setRun] = useState<AgentRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [stars, setStars] = useState<number | null>(null);
  const [gain, setGain] = useState<{ xp_gained: number; new_badges: string[] } | null>(null);
  const [entry, setEntry] = useState<ContestEntryResult | null>(null);
  const [entryErr, setEntryErr] = useState('');
  const [entryBusy, setEntryBusy] = useState(false);

  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    if (!m) return;
    setAgents(listAgents().filter((a) => a.world === m.sandbox));
    // A borrowed copy from the squad may still be on the account only: bring it to this device.
    if (user) void syncAgents(true).then(() => setAgents(listAgents().filter((a) => a.world === m.sandbox)));
    setSlots([
      { key: 's1', source: null },
      { key: 's2', source: null },
    ]);
    setRoutes({});
  }, [m, user]);

  // Members as the engine sees them, with unique names.
  const members = useMemo(() => {
    if (!m || !sb) return [] as Array<{ key: string; name: string; emoji: string; spec: AgentSpec; source: Source; role?: string }>;
    const used = new Set<string>();
    const out: Array<{ key: string; name: string; emoji: string; spec: AgentSpec; source: Source; role?: string }> = [];
    for (const s of slots) {
      if (!s.source) continue;
      let name = '';
      let emoji = '🤖';
      let spec: AgentSpec | null = null;
      let role: string | undefined;
      if (s.source.kind === 'starter') {
        const st = m.team!.starters.find((x) => x.name === (s.source as { name: string }).name);
        if (!st) continue;
        name = st.name;
        emoji = st.emoji;
        spec = st.spec;
        role = st.role[lang];
      } else {
        const a = agents.find((x) => x.id === (s.source as { id: string }).id);
        if (!a) continue;
        name = a.name.trim().slice(0, TEAM_LIMITS.name) || 'My agent';
        emoji = a.emoji;
        spec = workspaceToSpec(a.workspace as never, { sandbox: sb, name, band: m.band }).spec;
      }
      let unique = name;
      for (let i = 2; used.has(unique) || unique === 'Captain'; i++) unique = `${name} ${i}`;
      used.add(unique);
      out.push({ key: s.key, name: unique, emoji, spec: { ...spec!, name: unique }, source: s.source, role });
    }
    return out;
  }, [slots, agents, m, sb, lang]);

  const kinds = useMemo(() => (m ? teamEventKinds(m) : []), [m]);
  // A suggested team from my own agents (W4 team-ups).
  const suggestion = useMemo(() => {
    if (!m || !sb) return null;
    const mine = agents.map((a) => ({ key: a.id, name: a.name, emoji: a.emoji, owner: 'me', mine: true, world: a.world, spec: workspaceToSpec(a.workspace as never, { sandbox: sb, name: a.name, band: m.band }).spec }));
    return suggestTeamUps(mine).find((u) => u.mission_id === m.id) || null;
  }, [agents, m, sb]);
  const [pendingRoutes, setPendingRoutes] = useState<Array<{ on: string; to: string }> | null>(null);
  const applySuggestion = useCallback(() => {
    if (!suggestion) return;
    setSlots(suggestion.picks.map((p, i) => ({ key: `g${i}`, source: { kind: 'agent', id: p.key } })));
    setPendingRoutes(suggestion.routes);
  }, [suggestion]);
  // Routes name members; members get their names once the slots are in.
  useEffect(() => {
    if (!pendingRoutes || !members.length) return;
    const byAgent = new Map(members.filter((x) => x.source.kind === 'agent').map((x) => [(x.source as { id: string }).id, x.name]));
    setRoutes(Object.fromEntries(pendingRoutes.map((r) => [r.on, byAgent.get(r.to) || ''])));
    setPendingRoutes(null);
  }, [pendingRoutes, members]);
  useEffect(() => {
    if (router.query.suggest === '1' && suggestion?.complete && !slots.some((s) => s.source)) applySuggestion();
  }, [router.query.suggest, suggestion, slots, applySuggestion]);
  const routeList = useMemo(() => Object.entries(routes).filter(([, to]) => members.some((x) => x.name === to)).map(([on, to]) => ({ on, to })), [routes, members]);
  const warnings = useMemo(() => (m && sb && members.length ? teamWarnings(sb, m, members, routeList) : []), [m, sb, members, routeList]);
  const color = (name?: string) => (name ? COLORS[members.findIndex((x) => x.name === name) % COLORS.length] || '#6B5B4B' : '#6B5B4B');

  const go = useCallback(async () => {
    if (!m || !sb || members.length < TEAM_LIMITS.minMembers || !routeList.length || busy) return;
    setBusy(true);
    setStars(null);
    setGain(null);
    const spec = teamSpec(sb, members, routeList, m.band);
    const r = new AgentRun({ spec, sandbox: sb, mission: m, seed: 1, keepSnapshots: true, approver: () => true });
    setRun(r);
    setTrace([]);
    for (let i = 0; i < 400 && !r.done; i++) {
      if (r.pending && !r.autoAnswer()) break;
      await r.step();
      setTrace([...r.trace]);
      await sleep(MOTION.stepMs * 0.45);
    }
    setStars(await scoreMission(spec, sb, m));
    setEntry(null);
    setEntryErr('');
    if (user && !contest)
      runTeamOnServer(
        m.id,
        members.map((x) => (x.source.kind === 'starter' ? { name: x.name, starter: x.source.name } : { name: x.name, workspace: agents.find((a) => a.id === (x.source as { id: string }).id)?.workspace })),
        routeList
      ).then(setGain, () => {});
    setBusy(false);
  }, [m, sb, members, routeList, busy, user, agents, contest]);
  const enter = useCallback(async () => {
    if (!m || !contest) return;
    setEntryBusy(true);
    setEntryErr('');
    try {
      setEntry(
        await enterContest(contest, {
          scenario: m.id,
          members: members.map((x) => ({ name: x.name, workspace: agents.find((a) => a.id === (x.source as { id: string }).id)?.workspace })),
          routes: routeList,
        })
      );
    } catch (e) {
      setEntryErr((e as Error).message);
    } finally {
      setEntryBusy(false);
    }
  }, [m, contest, members, agents, routeList]);

  if (!router.isReady) return null;
  if (!m || !sb) return <p className="p-10 text-center">This team mission does not exist.</p>;

  const at = Math.max(0, trace.length - 1);
  let state: unknown = sb.create(1);
  for (let i = at; run && i >= 0; i--)
    if (run.snapshots[i]) {
      state = run.snapshots[i];
      break;
    }
  const lines = trace.filter((e) => e.t === 'event' || e.t === 'handoff' || e.t === 'say' || e.t === 'tool' || e.t === 'blocked' || e.t === 'ask' || e.t === 'reply');
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };
  const pick = (key: string, v: string) =>
    setSlots((ss) => ss.map((s) => (s.key === key ? { ...s, source: !v ? null : v.startsWith('agent:') ? { kind: 'agent', id: v.slice(6) } : { kind: 'starter', name: v.slice(8) } } : s)));

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-10">
      <Head>
        <title>{`${m.title} | Team Board | TiEEdu`}</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} />
      <main id="al-main" className="pg2 mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-6 sm:px-6">
        <Link href={contest ? (contest === 'jam' ? '/playground/jam' : '/playground/team-arena') : '/playground/team'} className="inline-flex items-center gap-1.5 self-start text-[15px] font-bold text-[#5B3F9E]">
          <ArrowLeft className="h-4 w-4" aria-hidden /> {contest ? t.contestBack[contest] : t.back}
        </Link>
        <section className="flex flex-col gap-2 rounded-[28px] bg-[#0B4F4A] p-6 text-white">
          <span className="inline-flex items-center gap-2 self-start rounded-full bg-white/15 px-3 py-1 text-[13px] font-bold">
            <Users className="h-4 w-4" aria-hidden /> {contest ? t.contestTag[contest] : 'Team Board'} · {FREE_WORLD_TEXT[m.sandbox]?.title?.[lang]}
          </span>
          <h1 className="text-[34px] font-extrabold leading-tight tracking-[-1px] text-white sm:text-[44px]" data-testid="team-title">
            {lang === 'hi' && m.hi ? m.hi.title : m.title}
          </h1>
          <p className="max-w-3xl text-[16px] text-[#D8F0EC]">{m.story?.[lang]}</p>
          <p className="text-[14px] text-[#D8F0EC]">
            <b>{t.goals}:</b> {m.goals.map((g) => (lang === 'hi' && sb.goals[g]?.labelHi) || sb.goals[g]?.label).join(' · ')}
          </p>
          <p className="text-[14px] text-[#D8F0EC]">
            <b>{t.safety}:</b> {m.safety.map((g) => (lang === 'hi' && sb.safety[g]?.labelHi) || sb.safety[g]?.label).join(' · ')}
          </p>
        </section>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <div className="flex flex-col gap-5">
            {suggestion && (
              <section className="flex flex-col gap-2 rounded-[26px] border-2 border-[#9FD8C9] bg-[#EAF7F3] p-4" data-testid="team-suggest">
                <b className="text-[16px] font-extrabold">✨ {t.suggested}</b>
                <span className="text-[15px]">{suggestion.picks.map((p) => `${p.emoji} ${p.name}`).join(' + ')}</span>
                {suggestion.missing.length > 0 && (
                  <span className="text-[14px] text-[#5A4A3B]">
                    {t.buildMissing(suggestion.missing.map((k) => eventKindLabel(sb, k)[lang]).join(', '))}{' '}
                    <Link href="/playground/new" className="font-bold text-[#5B3F9E] underline">{t.buildOne}</Link>
                  </span>
                )}
                <button type="button" onClick={applySuggestion} className="self-start rounded-xl bg-[#0B4F4A] px-4 py-2 text-[14px] font-extrabold text-white" data-testid="team-suggest-use">{t.useIt}</button>
              </section>
            )}

            {/* 1. members */}
            <section className="flex flex-col gap-3 rounded-[26px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-4" aria-labelledby="tb-1">
              <h2 id="tb-1" className="text-[20px] font-extrabold">{t.step1}</h2>
              <p className="-mt-2 text-[14px] text-[#5A4A3B]">{contest ? t.contestStep1 : t.step1sub}</p>
              {!agents.length && (
                <p className="rounded-2xl bg-[#FFF1D6] px-3 py-2 text-[14px]">
                  {t.noAgents}{' '}
                  <Link href="/playground/new" className="font-bold text-[#5B3F9E] underline">{t.build}</Link>
                </p>
              )}
              <ul className="flex flex-col gap-2" data-testid="team-members">
                {slots.map((s, i) => {
                  const mem = members.find((x) => x.key === s.key);
                  const value = s.source ? (s.source.kind === 'agent' ? `agent:${s.source.id}` : `starter:${s.source.name}`) : '';
                  return (
                    <li key={s.key} className="flex flex-col gap-2 rounded-2xl border-2 p-3" style={{ borderColor: mem ? color(mem.name) : '#EADFCC' }}>
                      <div className="flex items-center gap-2">
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#FFF8EE] text-2xl" aria-hidden>{mem?.emoji || '➕'}</span>
                        <select value={value} onChange={(e) => pick(s.key, e.target.value)} className="h-11 min-w-0 flex-1 rounded-xl border-2 border-[#EADFCC] bg-[#FFFFFF] px-2 text-[15px] font-semibold" aria-label={`Team member ${i + 1}`} data-testid={`member-${i}`}>
                          <option value="">{lang === 'hi' ? 'एक सदस्य चुनो' : 'Choose a member'}</option>
                          {agents.length > 0 && (
                            <optgroup label={t.mine}>
                              {agents.map((a) => (
                                <option key={a.id} value={`agent:${a.id}`}>{`${a.emoji} ${a.name}`}</option>
                              ))}
                            </optgroup>
                          )}
                          {!contest && (
                            <optgroup label={t.starters}>
                              {m.team!.starters.map((st) => (
                                <option key={st.name} value={`starter:${st.name}`}>{`${st.emoji} ${st.name}`}</option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                        {slots.length > TEAM_LIMITS.minMembers && (
                          <button type="button" onClick={() => setSlots((ss) => ss.filter((x) => x.key !== s.key))} className="grid h-11 w-11 place-items-center rounded-xl border-2 border-[#EADFCC]" aria-label="Remove this member">
                            <X className="h-4 w-4" aria-hidden />
                          </button>
                        )}
                      </div>
                      {mem && (
                        <p className="text-[13px] text-[#5A4A3B]">
                          {mem.role ? <span className="block font-semibold text-[#2A1E14]">{mem.role}</span> : null}
                          {t.handlesLabel}: {kinds.filter((k) => handles(mem.spec, k)).map((k) => eventKindLabel(sb, k)[lang]).join(', ') || t.nothing}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
              {slots.length < TEAM_LIMITS.maxMembers && (
                <button type="button" onClick={() => setSlots((ss) => [...ss, { key: `s${Date.now()}`, source: null }])} className="inline-flex items-center gap-1.5 self-start rounded-xl px-2 py-1 text-[15px] font-bold text-[#5B3F9E]">
                  <Plus className="h-4 w-4" aria-hidden /> {t.add}
                </button>
              )}
            </section>

            {/* 2. the Captain's arrows */}
            <section className="flex flex-col gap-3 rounded-[26px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-4" aria-labelledby="tb-2">
              <h2 id="tb-2" className="text-[20px] font-extrabold">{t.step2}</h2>
              <p className="-mt-2 text-[14px] text-[#5A4A3B]">{t.step2sub}</p>
              <ul className="flex flex-col gap-2" data-testid="team-routes">
                {kinds.map((k) => (
                  <li key={k} className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#FBF6EC] p-2.5">
                    <span className="rounded-full bg-[#FFE3A3] px-3 py-1 text-[14px] font-bold">{t.when} {eventKindLabel(sb, k)[lang]}</span>
                    <ArrowRight className="h-5 w-5 text-[#6B5B4B]" aria-hidden />
                    <select value={routes[k] || ''} onChange={(e) => setRoutes((r) => ({ ...r, [k]: e.target.value }))} className="h-10 min-w-[150px] flex-1 rounded-xl border-2 border-[#EADFCC] bg-[#FFFFFF] px-2 text-[15px] font-semibold" aria-label={`${t.when} ${eventKindLabel(sb, k).en}`} data-testid={`route-${k}`}>
                      <option value="">{t.none}</option>
                      {members.map((x) => (
                        <option key={x.key} value={x.name}>{`${x.emoji} ${x.name}`}</option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
              {members.length >= TEAM_LIMITS.minMembers && warnings.length > 0 && (
                <ul className="flex flex-col gap-1.5" data-testid="team-warnings">
                  {warnings.map((w) => (
                    <li key={w.en} className="flex items-start gap-2 rounded-xl bg-[#FFF1D6] px-3 py-2 text-[14px]">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B5482A]" aria-hidden /> {w[lang]}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* 3. run */}
          <div className="flex flex-col gap-3">
            <h2 className="text-[20px] font-extrabold">{t.step3}</h2>
            <div className="overflow-hidden rounded-3xl border-2 border-[#2A1E14]/80 bg-[#FFFFFF]">
              <WorldView sandbox={sb} state={state} trace={trace} at={at} mission={m} lang={lang} />
            </div>
            <button type="button" onClick={() => void go()} disabled={busy || members.length < TEAM_LIMITS.minMembers || !routeList.length} className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-[#146C45] text-[18px] font-extrabold text-white shadow-[0_4px_0_rgb(14_79_50)] disabled:opacity-50" data-testid="team-run">
              {busy ? t.running : <><Play className="h-5 w-5 fill-current" aria-hidden /> {t.run}</>}
            </button>
            {members.length < TEAM_LIMITS.minMembers && <p className="text-[14px] text-[#6B5B4B]">{t.needTwo}</p>}
            {stars !== null && (
              <div className={cn('flex flex-col gap-2 rounded-2xl p-4', stars === 3 ? 'bg-[#EEF8E8]' : 'bg-[#FFF1D6]')} data-testid="team-result" data-stars={stars}>
                <b className="text-[20px] font-extrabold">{stars === 3 ? `🎉 ${t.won}` : t.tryAgain}</b>
                <span className="flex items-center gap-1" aria-label={t.stars(stars)}>
                  {[1, 2, 3].map((i) => <Star key={i} className={cn('h-7 w-7', i <= stars ? 'fill-[#FFA41B] text-[#C77700]' : 'text-[#EADFCC]')} aria-hidden />)}
                  <span className="ml-2 text-[14px]">{t.stars(stars)}</span>
                </span>
                {gain && (gain.xp_gained > 0 || gain.new_badges.length > 0) && (
                  <span className="flex flex-wrap gap-2 text-[14px]" data-testid="team-gain">
                    {gain.xp_gained > 0 && <span className="rounded-full bg-[#5B3F9E] px-3 py-1 font-extrabold text-white">+{gain.xp_gained} XP</span>}
                    {gain.new_badges.map((b) => <span key={b} className="rounded-full bg-[#FFF1D6] px-3 py-1 font-bold">🏅 {badgeById(b)?.name || b}</span>)}
                  </span>
                )}
                {!user && !contest && <Link href={`/login?next=${encodeURIComponent(router.asPath)}`} className="text-[14px] font-bold text-[#5B3F9E] underline">{t.signIn}</Link>}
              </div>
            )}
            {contest && (
              <div className="flex flex-col items-start gap-2 rounded-2xl bg-[#EEF1FF] p-4 text-[14px] text-[#1F2A5C]" data-testid="contest-panel">
                <span>🏟 {t.contestNote(5)}</span>
                {entry && (
                  <span className="flex flex-col gap-0.5 font-bold" data-testid="contest-result">
                    <span className="text-[16px]">{t.contestScore(entry.score, entry.rank, entry.total)}</span>
                    {!entry.improved && <span className="font-semibold">{t.contestKept(entry.best)}</span>}
                    <span className="font-semibold">{t.contestLeft(entry.tries_left)}</span>
                    {entry.xp_gained > 0 && <span className="self-start rounded-full bg-[#5B3F9E] px-3 py-0.5 text-white">+{entry.xp_gained} XP</span>}
                  </span>
                )}
                {user ? (
                  <button type="button" onClick={() => void enter()} disabled={entryBusy || members.length < TEAM_LIMITS.minMembers || !routeList.length} className="rounded-xl bg-[#1F2A5C] px-4 py-2.5 font-extrabold text-white disabled:opacity-50" data-testid="contest-submit">
                    {entryBusy ? '…' : t.contestSubmit}
                  </button>
                ) : (
                  <Link href={`/login?next=${encodeURIComponent(router.asPath)}`} className="font-bold underline underline-offset-4">{t.contestSignIn}</Link>
                )}
                {entryErr && <span role="alert" className="font-semibold text-[#B42318]" data-testid="contest-error">{entryErr}</span>}
              </div>
            )}
            <div className="flex min-h-[140px] flex-col gap-1.5 rounded-2xl border border-[#EADFCC] bg-[#FFFFFF] p-3">
              <p className="text-xs font-bold uppercase tracking-wide text-[#6B5B4B]">{t.did}</p>
              <ol className="flex max-h-[320px] flex-col gap-1 overflow-y-auto" aria-live="polite" data-testid="team-trace">
                {lines.map((e, i) => (
                  <li key={i} className="flex items-start gap-2 rounded-lg px-2 py-1 text-sm">
                    <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold text-white" style={{ background: e.agent ? color(e.agent) : '#6B5B4B' }}>{e.agent || 'Captain'}</span>
                    <span>
                      {e.t === 'event' ? `⚡ ${[e.event.from, e.event.text].filter(Boolean).join(': ')}` : e.t === 'handoff' ? `👉 ${lang === 'hi' ? 'भेजा' : 'passes to'} ${e.to}` : e.t === 'say' ? `💬 ${e.text}` : e.t === 'tool' ? `🔧 ${(lang === 'hi' && sb.toolLabelsHi?.[e.tool]) || sb.tools[e.tool]?.label || e.tool}` : e.t === 'ask' ? `❓ ${e.text}` : e.t === 'reply' ? `🙋 ${e.text}` : `🛡 ${e.t === 'blocked' ? e.reason : ''}`}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

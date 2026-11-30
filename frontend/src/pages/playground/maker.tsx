import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowDown, ArrowUp, Puzzle, ShieldCheck, Trash2, X } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { FREE_WORLDS, FREE_WORLD_TEXT, MADE_LIMITS, checkMade, getSandbox, type KidAgent } from '@/lib/agentkit';
import { listAgents, onAgentsChange, syncAgents } from '@/lib/playground/agents';
import { useLabAccount } from '@/lib/agentlab/account';
import { deleteMade, myMade, submitMade, type MyMadeMission } from '@/lib/playground/made';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/**
 * /playground/maker (W4): make a mission for others. Pick a world, write a
 * short story, pick what happens and the goals. Your own agent proves it can
 * be won; a person checks it before anyone else plays.
 */

const T = {
  en: {
    kicker: 'Mission Maker',
    title: 'Make a mission for others',
    sub: 'Pick a world, tell a short story, choose what happens and what a good agent must do. Others play it, and you earn XP when it is approved.',
    rules: ['Your own agent must win it on every day, so it is fair.', 'An agent that does nothing must not win, so it is a real challenge.', 'A person checks every mission before others see it.', 'Players see only your Lab name, never who you are.'],
    signIn: 'Sign in to make missions',
    passport: 'Make your Lab Passport first.',
    grownUp: 'A grown-up says yes first. Open your Passport to send them a link.',
    open: 'Open my Passport',
    world: '1. Pick a world',
    story: '2. Name it and tell the story',
    titleLabel: 'Mission title',
    storyLabel: 'The story (one or two sentences)',
    noDetails: 'Do not write real names, phone numbers, your school or where you live.',
    events: '3. What happens, in order',
    eventsSub: (n: number) => `Tap to add. Up to ${n}.`,
    goals: '4. What must the agent do?',
    goalsSub: (n: number) => `Pick 1 to ${n} goals.`,
    safety: '5. Safety rules to keep (optional)',
    safetySub: (n: number) => `Up to ${n}.`,
    proof: '6. Your agent that wins it',
    proofSub: 'We play your agent on 3 days. It must win every one.',
    noAgents: 'You have no agent in this world yet.',
    makeAgent: 'Make one',
    send: 'Send for review',
    sending: 'Checking…',
    sent: 'Sent! A person will check it soon.',
    mine: 'My missions',
    none: 'You have not made a mission yet.',
    status: { pending: 'Waiting for review', published: 'Out now', rejected: 'Needs a change' },
    stats: (p: number, c: number) => `${p} ${p === 1 ? 'play' : 'plays'} · ${c} ${c === 1 ? 'winner' : 'winners'}`,
    edit: 'Edit',
    del: 'Delete',
    play: 'Open',
    community: 'Play community missions →',
    cancelEdit: 'Stop editing',
    editing: 'Editing',
    remove: 'Remove',
    up: 'Move up',
    down: 'Move down',
    count: (n: number, max: number) => `${n} / ${max}`,
  },
  hi: {
    kicker: 'मिशन मेकर',
    title: 'दूसरों के लिए मिशन बनाओ',
    sub: 'एक दुनिया चुनो, छोटी कहानी लिखो, क्या होगा और अच्छे एजेंट को क्या करना है चुनो। दूसरे खेलेंगे, और मंज़ूरी मिलने पर तुम्हें XP मिलेगा।',
    rules: ['तुम्हारा अपना एजेंट हर दिन जीतना चाहिए, ताकि मिशन सही हो।', 'कुछ न करने वाला एजेंट नहीं जीतना चाहिए, ताकि असली चुनौती हो।', 'दूसरों के देखने से पहले हर मिशन कोई व्यक्ति जाँचता है।', 'खिलाड़ी सिर्फ़ तुम्हारा लैब नाम देखते हैं, तुम कौन हो यह नहीं।'],
    signIn: 'मिशन बनाने के लिए साइन इन करो',
    passport: 'पहले अपना लैब पासपोर्ट बनाओ।',
    grownUp: 'पहले कोई बड़ा हाँ कहे। उन्हें लिंक भेजने के लिए पासपोर्ट खोलो।',
    open: 'मेरा पासपोर्ट खोलो',
    world: '1. दुनिया चुनो',
    story: '2. नाम रखो और कहानी लिखो',
    titleLabel: 'मिशन का नाम',
    storyLabel: 'कहानी (एक-दो वाक्य)',
    noDetails: 'असली नाम, फ़ोन नंबर, स्कूल या घर का पता मत लिखो।',
    events: '3. क्या होगा, क्रम से',
    eventsSub: (n: number) => `जोड़ने के लिए दबाओ। ज़्यादा से ज़्यादा ${n}।`,
    goals: '4. एजेंट को क्या करना है?',
    goalsSub: (n: number) => `1 से ${n} लक्ष्य चुनो।`,
    safety: '5. सुरक्षा नियम (चाहो तो)',
    safetySub: (n: number) => `ज़्यादा से ज़्यादा ${n}।`,
    proof: '6. तुम्हारा एजेंट जो इसे जीतता है',
    proofSub: 'हम तुम्हारे एजेंट को 3 दिन चलाते हैं। हर दिन जीतना चाहिए।',
    noAgents: 'इस दुनिया में अभी तुम्हारा कोई एजेंट नहीं है।',
    makeAgent: 'एक बनाओ',
    send: 'जाँच के लिए भेजो',
    sending: 'जाँच रहे हैं…',
    sent: 'भेज दिया! कोई जल्दी जाँचेगा।',
    mine: 'मेरे मिशन',
    none: 'तुमने अभी कोई मिशन नहीं बनाया।',
    status: { pending: 'जाँच बाकी', published: 'लाइव है', rejected: 'बदलाव चाहिए' },
    stats: (p: number, c: number) => `${p} बार खेला · ${c} विजेता`,
    edit: 'बदलो',
    del: 'हटाओ',
    play: 'खोलो',
    community: 'कम्युनिटी मिशन खेलो →',
    cancelEdit: 'बदलना बंद करो',
    editing: 'बदल रहे हो',
    remove: 'हटाओ',
    up: 'ऊपर',
    down: 'नीचे',
    count: (n: number, max: number) => `${n} / ${max}`,
  },
};

const WORLDS = FREE_WORLDS.filter((w) => (w.manualEvents || []).length > 0);

export default function MissionMaker() {
  const { me, state } = useLabAccount();
  const router = useRouter();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [world, setWorld] = useState(WORLDS[0]?.id || 'home');
  const [title, setTitle] = useState('');
  const [story, setStory] = useState('');
  const [picks, setPicks] = useState<number[]>([]);
  const [goals, setGoals] = useState<string[]>([]);
  const [safety, setSafety] = useState<string[]>([]);
  const [agentId, setAgentId] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [agents, setAgents] = useState<KidAgent[]>([]);
  const [mine, setMine] = useState<MyMadeMission[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const sb = getSandbox(world)!;
  const allowed = !!me?.profile.display_name && !!me.can_share;

  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    const read = () => setAgents(listAgents());
    read();
    return onAgentsChange(read);
  }, []);
  useEffect(() => {
    if (state !== 'ready' || !allowed) return;
    void syncAgents(true).catch(() => {});
    myMade().then(setMine, (e) => (setErr(e.message), setMine([])));
  }, [state, allowed]);
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };

  const worldAgents = useMemo(() => agents.filter((a) => a.world === world && a.workspace), [agents, world]);
  useEffect(() => {
    if (!worldAgents.some((a) => a.id === agentId)) setAgentId(worldAgents[0]?.id || '');
  }, [worldAgents, agentId]);

  const pickWorld = (id: string) => {
    if (id === world) return;
    setWorld(id);
    setPicks([]);
    setGoals([]);
    setSafety([]);
  };
  const flip = (list: string[], set: (v: string[]) => void, id: string, max: number) => set(list.includes(id) ? list.filter((x) => x !== id) : list.length < max ? [...list, id] : list);
  const move = (i: number, by: number) =>
    setPicks((p) => {
      const j = i + by;
      if (j < 0 || j >= p.length) return p;
      const n = [...p];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const reset = () => {
    setEditId(null);
    setTitle('');
    setStory('');
    setPicks([]);
    setGoals([]);
    setSafety([]);
  };
  const edit = (m: MyMadeMission) => {
    setEditId(m.id);
    setWorld(m.world);
    setTitle(m.title);
    setStory(m.story);
    setPicks(m.picks);
    setGoals(m.goals);
    setSafety(m.safety);
    setOk('');
    setErr('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const send = async () => {
    setErr('');
    setOk('');
    const local = checkMade({ world, title, story, picks, goals, safety }, sb);
    if (local.error) return setErr(local.error);
    const agent = worldAgents.find((a) => a.id === agentId);
    if (!agent) return setErr('Pick your agent that wins this mission.');
    setBusy(true);
    try {
      const m = await submitMade({ id: editId || undefined, world, title, story, picks, goals, safety, workspace: agent.workspace });
      setMine((list) => [m, ...(list || []).filter((x) => x.id !== m.id)]);
      setOk(t.sent);
      reset();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    setErr('');
    try {
      await deleteMade(id);
      setMine((list) => (list || []).filter((x) => x.id !== id));
      if (editId === id) reset();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const menu = sb.manualEvents || [];
  const label = (x: { label: string; labelHi?: string }) => (lang === 'hi' && x.labelHi) || x.label;
  const box = 'flex flex-col gap-3 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5';
  const h2 = 'text-[20px] font-extrabold';
  const sub = 'text-[14px] text-[#6B5B4B]';

  return (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-12">
      <Head>
        <title>Mission Maker | TiEEdu Agent Lab</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} level={me?.profile.display_name ? me.level.level : undefined} />
      <main id="al-main" className="mx-auto flex w-full max-w-[1080px] flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <section className="al-dots flex flex-col gap-3 rounded-[36px] p-7 text-white sm:p-10" style={{ background: '#4B2F8F' }}>
          <span className="inline-flex items-center gap-2 self-start rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-bold">
            <Puzzle className="h-4 w-4" aria-hidden /> {t.kicker}
          </span>
          <h1 className="text-[36px] font-extrabold leading-none tracking-[-1.2px] text-white sm:text-[50px]">{t.title}</h1>
          <p className="max-w-2xl text-[17px] text-[#E4DBFA]">{t.sub}</p>
          <ul className="mt-1 grid gap-2 sm:grid-cols-2" data-testid="maker-rules">
            {t.rules.map((x) => (
              <li key={x} className="flex items-start gap-2 rounded-2xl bg-white/10 px-3 py-2 text-[14px]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#9FE3B5]" aria-hidden /> {x}
              </li>
            ))}
          </ul>
          <Link href="/playground/made" className="self-start font-bold text-[#FFD36B] underline-offset-4 hover:underline">
            {t.community}
          </Link>
        </section>

        {state === 'signed-out' && (
          <Link href={`/login?next=${encodeURIComponent(router.asPath || '/playground/maker')}`} className="self-start rounded-2xl bg-[#FFA41B] px-6 py-4 text-lg font-extrabold shadow-[0_5px_0_#C77700]">
            {t.signIn}
          </Link>
        )}
        {me && !allowed && (
          <div className="flex flex-wrap items-center gap-3 rounded-[24px] bg-[#FFF1D6] p-5" data-testid="maker-gate">
            <p className="flex-1 text-[16px] font-semibold">{!me.profile.display_name ? t.passport : t.grownUp}</p>
            <Link href={me.profile.display_name ? '/agent-lab' : '/agent-lab/start'} className="rounded-2xl bg-[#5B3F9E] px-5 py-3 font-extrabold text-white">
              {t.open}
            </Link>
          </div>
        )}

        {allowed && (
          <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
            <div className="flex flex-col gap-4" data-testid="maker-form">
              {editId && (
                <p className="flex items-center justify-between rounded-2xl bg-[#E4DBFA] px-4 py-2 text-[14px] font-bold text-[#3E2A70]">
                  ✏️ {t.editing}: {title}
                  <button type="button" onClick={reset} className="underline underline-offset-4">
                    {t.cancelEdit}
                  </button>
                </p>
              )}
              <section className={box} aria-labelledby="mk-world">
                <h2 id="mk-world" className={h2}>{t.world}</h2>
                <div role="radiogroup" aria-labelledby="mk-world" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {WORLDS.map((w) => (
                    <button key={w.id} type="button" role="radio" aria-checked={world === w.id} onClick={() => pickWorld(w.id)} className={cn('min-h-[52px] rounded-2xl border-[3px] px-2 text-[15px] font-bold', world === w.id ? 'border-[#4B2F8F] bg-[#F1ECFB]' : 'border-[#EADFCC] bg-[#FFFFFF]')} data-testid="maker-world">
                      {FREE_WORLD_TEXT[w.id]?.title?.[lang] || w.id}
                    </button>
                  ))}
                </div>
              </section>

              <section className={box} aria-labelledby="mk-story">
                <h2 id="mk-story" className={h2}>{t.story}</h2>
                <label className="flex flex-col gap-1 text-[14px] font-bold">
                  <span className="flex justify-between">
                    {t.titleLabel} <span className="font-semibold text-[#6B5B4B]">{t.count(title.length, MADE_LIMITS.title)}</span>
                  </span>
                  <input value={title} maxLength={MADE_LIMITS.title} onChange={(e) => setTitle(e.target.value)} className="h-12 rounded-2xl border-2 border-[#EADFCC] px-4 text-[16px] font-semibold" data-testid="maker-title" />
                </label>
                <label className="flex flex-col gap-1 text-[14px] font-bold">
                  <span className="flex justify-between">
                    {t.storyLabel} <span className="font-semibold text-[#6B5B4B]">{t.count(story.length, MADE_LIMITS.story)}</span>
                  </span>
                  <textarea value={story} maxLength={MADE_LIMITS.story} rows={3} onChange={(e) => setStory(e.target.value)} className="rounded-2xl border-2 border-[#EADFCC] px-4 py-3 text-[16px]" data-testid="maker-story" />
                </label>
                <p className="text-[13px] font-semibold text-[#9A2A12]">🔒 {t.noDetails}</p>
              </section>

              <section className={box} aria-labelledby="mk-events">
                <h2 id="mk-events" className={h2}>{t.events}</h2>
                <p className={sub}>{t.eventsSub(MADE_LIMITS.maxEvents)}</p>
                <div className="flex flex-wrap gap-2">
                  {menu.map((e, i) => (
                    <button key={i} type="button" disabled={picks.length >= MADE_LIMITS.maxEvents} onClick={() => setPicks((p) => [...p, i])} className="rounded-full border-2 border-[#EADFCC] bg-[#FBF6EC] px-3 py-2 text-[14px] font-bold disabled:opacity-50" data-testid="maker-event">
                      {e.emoji} {label(e)}
                    </button>
                  ))}
                </div>
                {picks.length > 0 && (
                  <ol className="flex flex-col gap-1.5" data-testid="maker-picks">
                    {picks.map((p, i) => (
                      <li key={`${i}-${p}`} className="flex items-center gap-2 rounded-2xl bg-[#F1ECFB] px-3 py-2 text-[15px] font-semibold">
                        <span className="w-6 text-center font-extrabold text-[#4B2F8F]">{i + 1}</span>
                        <span className="flex-1">
                          {menu[p]?.emoji} {menu[p] && label(menu[p])}
                        </span>
                        <button type="button" aria-label={t.up} disabled={i === 0} onClick={() => move(i, -1)} className="grid h-9 w-9 place-items-center rounded-xl disabled:opacity-30">
                          <ArrowUp className="h-4 w-4" aria-hidden />
                        </button>
                        <button type="button" aria-label={t.down} disabled={i === picks.length - 1} onClick={() => move(i, 1)} className="grid h-9 w-9 place-items-center rounded-xl disabled:opacity-30">
                          <ArrowDown className="h-4 w-4" aria-hidden />
                        </button>
                        <button type="button" aria-label={t.remove} onClick={() => setPicks((x) => x.filter((_, j) => j !== i))} className="grid h-9 w-9 place-items-center rounded-xl text-[#9A2A12]">
                          <X className="h-4 w-4" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              <section className={box} aria-labelledby="mk-goals">
                <h2 id="mk-goals" className={h2}>{t.goals}</h2>
                <p className={sub}>{t.goalsSub(MADE_LIMITS.maxGoals)}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {Object.values(sb.goals)
                    .filter((g) => g.id !== 'team_worked')
                    .map((g) => (
                      <button key={g.id} type="button" role="checkbox" aria-checked={goals.includes(g.id)} onClick={() => flip(goals, setGoals, g.id, MADE_LIMITS.maxGoals)} className={cn('min-h-[48px] rounded-2xl border-[3px] px-3 text-left text-[15px] font-semibold', goals.includes(g.id) ? 'border-[#146C45] bg-[#EEF8E8]' : 'border-[#EADFCC] bg-[#FFFFFF]')} data-testid="maker-goal">
                        {goals.includes(g.id) ? '✅ ' : '⬜ '}
                        {label(g)}
                      </button>
                    ))}
                </div>
              </section>

              <section className={box} aria-labelledby="mk-safety">
                <h2 id="mk-safety" className={h2}>{t.safety}</h2>
                <p className={sub}>{t.safetySub(MADE_LIMITS.maxSafety)}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {Object.values(sb.safety).map((s) => (
                    <button key={s.id} type="button" role="checkbox" aria-checked={safety.includes(s.id)} onClick={() => flip(safety, setSafety, s.id, MADE_LIMITS.maxSafety)} className={cn('min-h-[48px] rounded-2xl border-[3px] px-3 text-left text-[15px] font-semibold', safety.includes(s.id) ? 'border-[#1F2A5C] bg-[#EEF1FF]' : 'border-[#EADFCC] bg-[#FFFFFF]')} data-testid="maker-safety">
                      {safety.includes(s.id) ? '🛡 ' : '⬜ '}
                      {label(s)}
                    </button>
                  ))}
                </div>
              </section>

              <section className={box} aria-labelledby="mk-proof">
                <h2 id="mk-proof" className={h2}>{t.proof}</h2>
                <p className={sub}>{t.proofSub}</p>
                {worldAgents.length ? (
                  <div role="radiogroup" aria-labelledby="mk-proof" className="flex flex-wrap gap-2">
                    {worldAgents.map((a) => (
                      <button key={a.id} type="button" role="radio" aria-checked={agentId === a.id} onClick={() => setAgentId(a.id)} className={cn('flex min-h-[48px] items-center gap-2 rounded-2xl border-[3px] px-3 text-[15px] font-bold', agentId === a.id ? 'border-[#4B2F8F] bg-[#F1ECFB]' : 'border-[#EADFCC] bg-[#FFFFFF]')} data-testid="maker-agent">
                        <span className={cn('grid h-8 w-8 place-items-center rounded-lg text-lg', `pg2-tint-${a.tint}`)} aria-hidden>
                          {a.emoji}
                        </span>
                        {a.name}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="flex flex-wrap items-center gap-3 text-[15px] font-semibold">
                    {t.noAgents}
                    <Link href="/playground/new" className="rounded-xl bg-[#5B3F9E] px-4 py-2 font-extrabold text-white">
                      {t.makeAgent}
                    </Link>
                  </p>
                )}
              </section>

              {err && (
                <p role="alert" className="rounded-2xl bg-[#FFE3DA] px-4 py-3 text-[15px] font-semibold text-[#9A2A12]" data-testid="maker-error">
                  {err}
                </p>
              )}
              {ok && (
                <p role="status" className="rounded-2xl bg-[#EEF8E8] px-4 py-3 text-[15px] font-bold text-[#146C45]" data-testid="maker-ok">
                  ✅ {ok}
                </p>
              )}
              <button type="button" disabled={busy} onClick={() => void send()} className="h-14 rounded-2xl bg-[#FFA41B] text-[18px] font-extrabold text-[#2A1E14] shadow-[0_5px_0_#C77700] disabled:opacity-60" data-testid="maker-send">
                {busy ? t.sending : t.send}
              </button>
            </div>

            <aside className="flex flex-col gap-3" aria-labelledby="mk-mine">
              <h2 id="mk-mine" className="text-[22px] font-extrabold">{t.mine}</h2>
              {mine === null ? (
                <div className="h-24 animate-pulse rounded-[24px] bg-[#F3EADB]" />
              ) : !mine.length ? (
                <p className="rounded-[24px] border-2 border-dashed border-[#EADFCC] p-5 text-center text-[15px] text-[#6B5B4B]">{t.none}</p>
              ) : (
                <ul className="flex flex-col gap-3" data-testid="maker-mine">
                  {mine.map((m) => (
                    <li key={m.id} className="flex flex-col gap-2 rounded-[24px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-4" data-testid="maker-mine-item" data-status={m.status}>
                      <span className={cn('self-start rounded-full px-2.5 py-0.5 text-[12px] font-extrabold', m.status === 'published' ? 'bg-[#EEF8E8] text-[#146C45]' : m.status === 'rejected' ? 'bg-[#FFE3DA] text-[#9A2A12]' : 'bg-[#FFF1D6] text-[#7A4B00]')}>
                        {t.status[m.status]}
                      </span>
                      <b className="text-[17px] leading-tight">{m.title}</b>
                      <span className="text-[13px] text-[#6B5B4B]">
                        {FREE_WORLD_TEXT[m.world]?.title?.[lang]} · {t.stats(m.plays, m.clears)}
                      </span>
                      {m.reject_reason && <span className="rounded-xl bg-[#FFF1D6] px-3 py-2 text-[13px] font-semibold">💬 {m.reject_reason}</span>}
                      <span className="flex flex-wrap gap-2">
                        {m.status === 'published' && (
                          <Link href={`/playground/made/${m.id}`} className="rounded-xl bg-[#4B2F8F] px-3 py-1.5 text-[13px] font-extrabold text-white">
                            {t.play}
                          </Link>
                        )}
                        <button type="button" onClick={() => edit(m)} className="rounded-xl border-2 border-[#EADFCC] px-3 py-1.5 text-[13px] font-bold">
                          {t.edit}
                        </button>
                        <button type="button" onClick={() => void remove(m.id)} aria-label={`${t.del} ${m.title}`} className="inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-[13px] font-bold text-[#9A2A12]">
                          <Trash2 className="h-3.5 w-3.5" aria-hidden /> {t.del}
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}

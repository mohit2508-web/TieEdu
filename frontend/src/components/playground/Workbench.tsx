import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Check, ChevronLeft, Copy, Eraser, FlaskConical, Info, Lightbulb, Pencil, Send, Upload, Pause, Play, RotateCcw, Share2, Shield, Star, StepForward, Target, Volume2, VolumeX } from 'lucide-react';
import { AgentRun, BENCH_EXAMPLES, DEFAULT_BOT, FREE_WORLD_TEXT, MISSIONS, getSandbox, grade, missionMode, partsOpenedBy, playMission, specToWorkspace, validateSpec, workspaceToSpec } from '@/lib/agentkit';
import type { BWorkspace, Grade, Mission, SandboxEvent, Trace } from '@/lib/agentkit';
import type { HomeState } from '@/lib/agentkit/worlds/home';
import { MOTION } from '@/lib/agentkit-ui/palette';
import { UI, readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { clearWork, loadWork, readSharedSpec, recordStars, saveWork, shareUrl } from '@/lib/playground/progress';
import { ClassLive, useClassHome } from '@/components/playground/ClassBar';
import { classWork, reportRun, reportWork } from '@/lib/classroom/api';
import { cn } from '@/lib/cn';
import { WorldView } from './WorldView';
import { missionArt } from '@/lib/playground/art';
import { play as playSound, setSoundOn, soundOn } from '@/lib/playground/sound';
import { Tiko } from './Tiko';
import { useAuth } from '@/context/AuthContext';
import { reportLabRun, sendPrediction, useLabAccount, type LabRunResult } from '@/lib/agentlab/account';
import { useRouter } from 'next/router';
import { ReplayCard } from './ReplayCard';
import { enterArena, type ArenaEntryResult } from '@/lib/playground/arena';
import { playMade, type MadePlayResult } from '@/lib/playground/made';
import { TestBench } from './TestBench';
import { badgeById } from '@/lib/agentkit';

const FlowView = dynamic(() => import('./FlowView'), { ssr: false, loading: () => <div className="h-full w-full animate-pulse bg-[#FFF8EE]" /> });
const BlocksEditor = dynamic(() => import('./BlocksEditor'), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-muted">Loading blocks…</div>,
});

const SPEEDS = { slow: 2, normal: 1, fast: 0.4 } as const;
type Speed = keyof typeof SPEEDS;
type Pane = 'build' | 'world';

/** Words for the redesigned editor (plan §17, phase A). */
const W = {
  en: {
    stepOf: (n: number, of: number) => `Step ${n} of ${of}`,
    allSteps: 'All steps done',
    pressRun: 'Press Run and watch your agent work.',
    progress: 'Steps',
    about: 'About this mission',
    mute: 'Sound off',
    unmute: 'Sound on',
    letsBuild: "Let's build",
    builder: 'Builder',
    genericHint: 'Read each message in the world. Make one "when" rule for each kind of question, and use a shield for private details.',
    myAgent: 'My agent',
    backFree: 'Playground',
    publish: 'Publish',
    sendTitle: 'Send to your agent',
    freeTip: 'Snap blocks together, press Run, then send things to your agent and watch what it does.',
    freeDone: 'Your agent is waiting. Send it something!',
    rename: 'Rename',
    sharedBy: 'You are looking at a shared agent. Save a copy to change it.',
    saveCopy: 'Save a copy',
    debugTag: 'Find the Glitch',
    bossTag: 'Boss level',
    arenaTag: 'Weekly Arena',
    madeTag: 'Community mission',
    madeXp: (n: number) => `+${n} XP for your first win!`,
    madeOwn: 'This is your own mission. Others earn XP when they win it.',
    madeDone: 'Won before. XP comes once per mission.',
    madeSignIn: 'Sign in to earn XP for community missions',
    madeBy: (n: string) => `Made by ${n}`,
    arenaSubmit: 'Submit to the Arena',
    arenaNote: 'Practice days only. The Arena scores your agent on 5 secret days.',
    arenaScore: (s: number, r: number, t: number) => `Arena score ${s} / 1000 · #${r} of ${t}`,
    arenaLeft: (n: number) => `${n} entries left this week`,
    arenaKept: (b: number) => `Your best (${b}) still counts.`,
    arenaSignIn: 'Sign in to enter the Arena',
    bossPass: 'Beaten on 3 secret days too!',
    bossFail: 'The Boss found a secret day your agent cannot handle. Make it work in any order.',
    bossSignIn: 'Sign in so the Boss can check your agent on its secret days.',
    predictTag: 'Guess first',
    guessTitle: 'Guess first!',
    guessSub: 'Read the blocks. Do not run yet. What will Tiko do?',
    guessRun: 'Run and check',
    guessLook: 'Read the blocks first',
    guessLocked: 'Your guess',
    youGuessed: 'You guessed',
    tikoDid: 'Tiko did',
    rightGuess: 'You read the agent right!',
    wrongGuess: 'Not quite. Read the blocks again with what you saw.',
    guessXp: (n: number) => `+${n} XP for a good guess`,
    firstWin: 'You built your first agent!',
    saveTitle: 'Save your stars',
    saveSub: 'Make a Lab Passport to keep your stars on any phone or computer, and earn XP and badges.',
    saveBtn: 'Save my progress',
    passportBtn: 'Make my Passport',
    later: 'Later',
  },
  hi: {
    stepOf: (n: number, of: number) => `कदम ${n} / ${of}`,
    allSteps: 'सारे कदम पूरे',
    pressRun: 'Run दबाओ और अपने एजेंट को काम करते देखो।',
    progress: 'कदम',
    about: 'इस मिशन के बारे में',
    mute: 'आवाज़ बंद',
    unmute: 'आवाज़ चालू',
    letsBuild: 'चलो बनाएँ',
    builder: 'बिल्डर',
    genericHint: 'दुनिया में हर संदेश पढ़ो। हर तरह के सवाल के लिए एक "जब" नियम बनाओ, और निजी जानकारी के लिए ढाल लगाओ।',
    myAgent: 'मेरा एजेंट',
    backFree: 'प्लेग्राउंड',
    publish: 'पब्लिश',
    sendTitle: 'अपने एजेंट को भेजो',
    freeTip: 'ब्लॉक जोड़ो, Run दबाओ, फिर अपने एजेंट को चीज़ें भेजो और देखो वह क्या करता है।',
    freeDone: 'तुम्हारा एजेंट इंतज़ार कर रहा है। उसे कुछ भेजो!',
    rename: 'नाम बदलो',
    sharedBy: 'यह किसी का शेयर किया एजेंट है। बदलने के लिए अपनी कॉपी सेव करो।',
    saveCopy: 'कॉपी सेव करो',
    debugTag: 'गड़बड़ ढूँढो',
    bossTag: 'बॉस लेवल',
    arenaTag: 'वीकली एरीना',
    madeTag: 'कम्युनिटी मिशन',
    madeXp: (n: number) => `पहली जीत के लिए +${n} XP!`,
    madeOwn: 'यह तुम्हारा अपना मिशन है। दूसरे जीतेंगे तो उन्हें XP मिलेगा।',
    madeDone: 'पहले जीत चुके हो। XP हर मिशन पर एक बार मिलता है।',
    madeSignIn: 'कम्युनिटी मिशन पर XP के लिए साइन इन करो',
    madeBy: (n: string) => `${n} ने बनाया`,
    arenaSubmit: 'एरीना में भेजो',
    arenaNote: 'ये सिर्फ़ अभ्यास के दिन हैं। एरीना तुम्हारे एजेंट को 5 गुप्त दिनों पर जाँचता है।',
    arenaScore: (s: number, r: number, t: number) => `एरीना स्कोर ${s} / 1000 · ${t} में #${r}`,
    arenaLeft: (n: number) => `इस हफ़्ते ${n} एंट्री बाकी`,
    arenaKept: (b: number) => `तुम्हारा सबसे अच्छा (${b}) ही गिना जाएगा।`,
    arenaSignIn: 'एरीना में भेजने के लिए साइन इन करो',
    bossPass: '3 गुप्त दिनों पर भी जीत गए!',
    bossFail: 'बॉस ने एक गुप्त दिन ढूँढ लिया जिसे तुम्हारा एजेंट नहीं संभाल पाता। इसे हर क्रम में चलने लायक बनाओ।',
    bossSignIn: 'साइन इन करो ताकि बॉस तुम्हारे एजेंट को गुप्त दिनों पर जाँच सके।',
    predictTag: 'पहले अंदाज़ा',
    guessTitle: 'पहले अंदाज़ा लगाओ!',
    guessSub: 'ब्लॉक पढ़ो। अभी मत चलाओ। टिको क्या करेगा?',
    guessRun: 'चलाओ और जाँचो',
    guessLook: 'पहले ब्लॉक पढ़ो',
    guessLocked: 'तुम्हारा अंदाज़ा',
    youGuessed: 'तुम्हारा अंदाज़ा',
    tikoDid: 'टिको ने किया',
    rightGuess: 'तुमने एजेंट को सही पढ़ा!',
    wrongGuess: 'पूरा सही नहीं। जो देखा उसे ध्यान में रखकर ब्लॉक फिर पढ़ो।',
    guessXp: (n: number) => `सही अंदाज़े के लिए +${n} XP`,
    firstWin: 'तुमने अपना पहला एजेंट बना लिया!',
    saveTitle: 'अपने स्टार सेव करो',
    saveSub: 'लैब पासपोर्ट बनाओ ताकि तुम्हारे स्टार हर फ़ोन पर साथ रहें, और XP और बैज कमाओ।',
    saveBtn: 'मेरी प्रगति सेव करो',
    passportBtn: 'मेरा पासपोर्ट बनाओ',
    later: 'बाद में',
  },
};
const INTRO_KEY = 'tieedu.pg.v1.intro';

interface Result {
  grade: Grade;
  stars: number;
  weakDays: number;
}

function useDarkTheme() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const read = () => setDark(el.getAttribute('data-theme') === 'dark');
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  return dark;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function entryIcon(e: Trace[number]) {
  switch (e.t) {
    case 'event':
      return '⚡';
    case 'think':
      return '💭';
    case 'tool':
      return e.ok ? '🔧' : '⚠️';
    case 'say':
      return '💬';
    case 'ask':
      return '❓';
    case 'reply':
      return '🙋';
    case 'blocked':
      return '🛡';
    case 'approval':
      return '⏸';
    case 'memory':
      return '🧠';
    case 'end':
      return e.status === 'goal' ? '🏁' : '■';
    default:
      return '•';
  }
}

function entryText(e: Trace[number], m: Mission, lang: Lang): string {
  const sb = getSandbox(m.sandbox);
  switch (e.t) {
    case 'event':
      return [e.event.from, e.event.text].filter(Boolean).join(': ') || e.event.type;
    case 'think':
      return e.text;
    case 'tool': {
      const label = (lang === 'hi' && sb?.toolLabelsHi?.[e.tool]) || sb?.tools[e.tool]?.label || e.tool;
      const arg = Object.values(e.args)[0];
      return `${label}${arg !== undefined ? ` ${String(arg).replace(/_/g, ' ')}` : ''}${e.ok ? '' : ` — ${e.error}`}`;
    }
    case 'say':
    case 'ask':
    case 'reply':
      return e.text;
    case 'blocked':
      return e.reason;
    case 'approval':
      return `${e.tool}: ${e.status}`;
    case 'memory':
      return `${e.key}`;
    case 'end': {
      const t = UI[lang];
      return e.status === 'goal' ? t.statusGoal : e.status === 'step_limit' ? t.statusStep : e.status === 'done' ? t.statusDone : e.status === 'error' ? t.statusError : t.statusIdle;
    }
    default:
      return '';
  }
}

/** Free build: the learner's own agent instead of a mission (plan §17, phase B). */
export interface FreeAgentProps {
  name: string;
  emoji: string;
  tint: string;
  worldTitle: string;
  initial: BWorkspace | null;
  /** A shared agent opened from a link: read-only until saved as a copy. */
  shared?: boolean;
  onSave?: (ws: BWorkspace) => void;
  onRename?: (name: string) => void;
  onSaveCopy?: (ws: BWorkspace | null) => void;
  shareLink?: () => string;
  /** Opens the publish dialog with the latest blocks. */
  onPublish?: (ws: BWorkspace | null) => void;
}

export function Workbench({ mission, free, madeBy }: { mission: Mission; free?: FreeAgentProps; madeBy?: string }) {
  const sandbox = getSandbox(mission.sandbox)!;
  // The Agent Lab is light only (.al-light), so the blocks stay light too.
  const dark = useDarkTheme() && false;
  const [lang, setLang] = useState<Lang>('en');
  const t = UI[lang];
  const order = useMemo(() => MISSIONS.filter((m) => m.band === mission.band && m.sandbox === mission.sandbox), [mission]);
  const index = order.indexOf(mission);
  const next = mission.mode === 'arena' || mission.mode === 'made' || index < 0 ? undefined : order[index + 1];
  const seed = mission.seeds?.[0] ?? 1;

  // ---- blocks and spec ----
  // `free` is a fresh object each render; effects read it through a ref and depend on these flags.
  const freeRef = useRef(free);
  freeRef.current = free;
  const isFree = !!free;
  const freeShared = !!free?.shared;
  const initialWs = useCallback(
    () => (freeRef.current ? freeRef.current.initial ?? { blocks: { languageVersion: 0, blocks: [] } } : null) ?? loadWork(mission.id) ?? (mission.starter ? specToWorkspace(mission.starter, sandbox) : { blocks: { languageVersion: 0, blocks: [] } }),
    [mission, sandbox],
  );
  const [ws, setWs] = useState<BWorkspace | null>(null);
  const [load, setLoad] = useState<{ ws: BWorkspace | null; nonce: number }>({ ws: null, nonce: 0 });
  const [shared, setShared] = useState(false);
  const [notice, setNotice] = useState('');
  const [savedAt, setSavedAt] = useState(false);
  const { session: classSession, home: classHomeState } = useClassHome(mission.id);

  useEffect(() => {
    setLang(readLang());
    const raw = isFree ? null : readSharedSpec(window.location.hash);
    if (raw) {
      const v = validateSpec(raw, { sandboxTools: Object.keys(sandbox.tools) });
      if (v.ok && v.spec && v.spec.sandbox === sandbox.id) {
        const sw = specToWorkspace(v.spec, sandbox);
        setShared(true);
        setWs(sw);
        setLoad({ ws: sw, nonce: 1 });
        return;
      }
      setNotice(UI[readLang()].sharedBad);
    }
    const own = initialWs();
    setWs(own);
    setLoad({ ws: own, nonce: 1 });
    // In a class, blocks saved on another computer come back here.
    if (!isFree && classSession && !loadWork(mission.id)) {
      classWork(mission.id)
        .then((w) => {
          if (!w) return;
          setWs(w);
          setLoad((x) => ({ ws: w, nonce: x.nonce + 1 }));
        })
        .catch(() => {});
    }
  }, [mission, sandbox, initialWs, classSession, isFree]);

  const compiled = useMemo(() => workspaceToSpec(ws, { sandbox, name: `${mission.title} agent`, band: mission.band }), [ws, sandbox, mission]);
  // The same agent with each block's id kept, so the running block can light up.
  const runSpec = useMemo(() => workspaceToSpec(ws, { sandbox, name: `${mission.title} agent`, band: mission.band, withSrc: true }).spec, [ws, sandbox, mission]);
  const spec = compiled.spec;

  // Autosave (not for someone else's shared agent).
  // A free agent saves only after the learner touches the blocks: opening it must not rewrite it.
  const touched = useRef(false);
  useEffect(() => {
    if (!ws || shared || freeShared) return;
    if (freeRef.current && !touched.current) return;
    const h = setTimeout(() => {
      if (freeRef.current) {
        freeRef.current.onSave?.(ws);
        setSavedAt(true);
      } else setSavedAt(saveWork(mission.id, ws));
    }, 500);
    return () => clearTimeout(h);
  }, [ws, shared, mission.id, freeShared]);

  // ---- running ----
  const runRef = useRef<AgentRun | null>(null);
  const playing = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [trace, setTrace] = useState<Trace>([]);
  const [view, setView] = useState<number | null>(null);
  const [speed, setSpeed] = useState<Speed>('normal');
  const speedRef = useRef<Speed>('normal');
  speedRef.current = speed;
  const [result, setResult] = useState<Result | null>(null);
  // What the account earned for this run (signed in, not in a class): scored again on the server.
  const [gain, setGain] = useState<LabRunResult | null>(null);
  const { user } = useAuth();
  const { me } = useLabAccount();
  const { query } = useRouter();
  // Opened from the first five minutes (/playground/start).
  const firstTime = query.first === '1';
  const [saveDismissed, setSaveDismissed] = useState(false);
  // Weekly Arena entries (W3).
  const [arenaRes, setArenaRes] = useState<ArenaEntryResult | null>(null);
  const [arenaBusy, setArenaBusy] = useState(false);
  const [arenaErr, setArenaErr] = useState('');
  // Community missions (W4): scored on the server, XP for the first win.
  const [madeRes, setMadeRes] = useState<MadePlayResult | null>(null);
  // Test Bench (Maker worlds): the learner's own tests.
  const [benchOpen, setBenchOpen] = useState(false);
  // Flow view (Maker worlds): the same agent as a flowchart; a box click jumps to its block.
  const [editorView, setEditorView] = useState<'blocks' | 'flow'>('blocks');
  const [focus, setFocus] = useState<{ id: string; nonce: number } | null>(null);
  // The winning run, for a replay card (W2).
  const [winTrace, setWinTrace] = useState<Trace | null>(null);
  const [replayOpen, setReplayOpen] = useState(false);
  // Debug and Predict missions (§21.4). A Predict mission asks for a guess before the first run.
  const mode = missionMode(mission);
  const predictQ = !isFree && !shared && mode === 'predict' && mission.predict ? mission.predict : null;
  const guessKey = `tieedu.pg.v1.guess.${mission.id}`;
  const [guess, setGuess] = useState<number | null>(null);
  const [guessOpen, setGuessOpen] = useState(false);
  const [guessPick, setGuessPick] = useState<number | null>(null);
  const [guessXp, setGuessXp] = useState(0);
  const [didOutcome, setDidOutcome] = useState<number | null>(null);
  const [runAfterGuess, setRunAfterGuess] = useState(false);
  useEffect(() => {
    if (!predictQ) return;
    try {
      const raw = localStorage.getItem(guessKey);
      setGuess(raw === null ? null : Number(raw));
    } catch {
      setGuess(null);
    }
  }, [predictQ, guessKey]);
  const lockGuess = (i: number) => {
    setGuess(i);
    try {
      localStorage.setItem(guessKey, String(i));
    } catch {
      /* storage off: the guess lives in this page */
    }
    if (user && !classSession) void sendPrediction(mission.id, i).then((r) => r && setGuessXp(r.xp_gained));
  };
  const [asking, setAsking] = useState<AgentRun['pending']>(null);
  const [pane, setPane] = useState<Pane>('build');
  const [hints, setHints] = useState(0);
  const hintsRef = useRef(0);
  hintsRef.current = hints;
  // Class: blocks also go to the server, less often than to this device.
  useEffect(() => {
    if (!ws || shared || !classSession || isFree) return;
    const h = setTimeout(() => reportWork(mission.id, ws, hintsRef.current).catch(() => {}), 4000);
    return () => clearTimeout(h);
  }, [ws, shared, classSession, mission.id, isFree]);
  const [confirm, setConfirm] = useState<'showMe' | 'startOver' | null>(null);
  const [intro, setIntro] = useState(false);
  const [sound, setSound] = useState(true);
  useEffect(() => {
    setSound(soundOn());
    // The mission card opens once per mission, unless the agent came from a share link.
    if (isFree || window.location.hash.includes('agent=')) return;
    try {
      const seen = JSON.parse(localStorage.getItem(INTRO_KEY) || '[]') as string[];
      if (!seen.includes(mission.id)) setIntro(true);
    } catch {
      setIntro(true);
    }
  }, [mission.id, isFree]);
  const closeIntro = () => {
    setIntro(false);
    try {
      const seen = JSON.parse(localStorage.getItem(INTRO_KEY) || '[]') as string[];
      if (!seen.includes(mission.id)) localStorage.setItem(INTRO_KEY, JSON.stringify([...seen, mission.id].slice(-100)));
    } catch {
      /* storage off: the card shows again next time */
    }
  };
  const toggleSound = () => {
    setSoundOn(!sound);
    setSound(!sound);
  };

  const resetRun = useCallback(() => {
    playing.current = false;
    setIsPlaying(false);
    runRef.current = null;
    setTrace([]);
    setView(null);
    setAsking(null);
  }, []);

  // Changing the blocks makes the old run stale.
  useEffect(() => resetRun(), [spec, resetRun]);

  const finish = useCallback(
    async (run: AgentRun) => {
      if (isFree) {
        setNotice(W[lang].freeDone);
        return;
      }
      const g = grade(run, mission);
      let worst: number = g.stars;
      let weakDays = 0;
      for (const s of (mission.seeds || [seed]).filter((x) => x !== seed)) {
        const other = (await playMission(spec, sandbox, mission, s, { approver: () => true })).grade.stars;
        if (other < g.stars) weakDays++;
        worst = Math.min(worst, other);
      }
      const stars = g.goalMet ? worst : 0;
      if (predictQ) setDidOutcome(predictQ.outcome(run.trace, run.state));
      if (!shared) recordStars(mission.id, stars);
      setResult({ grade: g, stars, weakDays });
      setWinTrace(stars === 3 ? [...run.trace] : null);
      playSound(stars === 3 ? 'win' : stars > 0 ? 'good' : 'oops');
      // The class server scores the run itself; the teacher sees it.
      if (classSession && !shared) reportRun(mission.id, ws, spec, hintsRef.current).catch(() => {});
      // A signed-in learner's run counts on their account: stars, XP, quests and badges.
      setGain(null);
      if (user && !classSession && !shared && mode !== 'arena' && mode !== 'made') void reportLabRun(mission.id, spec, ws).then(setGain);
      setMadeRes(null);
      if (user && !shared && mode === 'made') void playMade(mission.id.replace(/^made-/, ''), spec).then(setMadeRes, () => {});
      setArenaRes(null);
      setArenaErr('');
    },
    [mission, sandbox, seed, spec, shared, classSession, ws, isFree, lang, user, predictQ, mode],
  );

  const ensureRun = useCallback(() => {
    if (runRef.current && (!runRef.current.done || (isFree && runRef.current.status === 'idle'))) return runRef.current;
    const r = new AgentRun({ spec: runSpec, sandbox, mission, seed, keepSnapshots: true });
    runRef.current = r;
    setResult(null);
    return r;
  }, [runSpec, sandbox, mission, seed, isFree]);

  const advance = useCallback(async (): Promise<'more' | 'wait' | 'done'> => {
    const r = runRef.current;
    if (!r) return 'done';
    if (r.pending && !r.autoAnswer()) {
      setAsking(r.pending);
      return 'wait';
    }
    if (r.done) return 'done';
    await r.step();
    setTrace([...r.trace]);
    setView(null);
    if (r.done) {
      await finish(r);
      return 'done';
    }
    return 'more';
  }, [finish]);

  const play = useCallback(async () => {
    if (!compiled.spec.rules.length) {
      setNotice(t.noRun);
      return;
    }
    if (predictQ && guess === null) {
      setGuessOpen(true);
      return;
    }
    ensureRun();
    playing.current = true;
    setIsPlaying(true);
    playSound('run');
    setPane('world');
    while (playing.current) {
      const s = await advance();
      if (s !== 'more') break;
      await sleep(MOTION.stepMs * SPEEDS[speedRef.current]);
    }
    playing.current = false;
    setIsPlaying(false);
  }, [advance, compiled.spec.rules.length, ensureRun, t.noRun, predictQ, guess]);

  // "Run and check": run as soon as the guess is in.
  useEffect(() => {
    if (!runAfterGuess || guess === null) return;
    setRunAfterGuess(false);
    void play();
  }, [runAfterGuess, guess, play]);

  const pause = () => {
    playing.current = false;
    setIsPlaying(false);
  };

  const stepOnce = async () => {
    if (!compiled.spec.rules.length) return setNotice(t.noRun);
    if (predictQ && guess === null) return setGuessOpen(true);
    ensureRun();
    await advance();
  };

  const answer = (yes: boolean) => {
    const r = runRef.current;
    const p = asking;
    setAsking(null);
    if (!r || !p) return;
    if (p.kind === 'approval') r.approve(p.id, yes);
    else r.reply(yes ? 'Yes' : 'No');
    setTrace([...r.trace]);
    void play();
  };

  const sendEvent = (ev: SandboxEvent) => {
    if (!compiled.spec.rules.length) return setNotice(t.noRun);
    setNotice('');
    const r = ensureRun();
    r.inject(ev);
    setTrace([...r.trace]);
    void play();
  };
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(free?.name || '');

  // ---- the moment shown ----
  const run = runRef.current;
  const at = view ?? Math.max(0, trace.length - 1);
  // One step() can add several trace entries; use the nearest snapshot at or before this moment.
  let shownState = sandbox.create(seed) as HomeState;
  for (let i = at; run && i >= 0; i--)
    if (run.snapshots[i]) {
      shownState = run.snapshots[i] as HomeState;
      break;
    }

  // ---- guide ----
  const guide = mission.guide || [];
  const current = guide.findIndex((g) => !g.done || !g.done(spec));
  const step = guide[current === -1 ? guide.length - 1 : current];

  const changeLang = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };

  const doShowMe = () => {
    touched.current = true;
    const ref = specToWorkspace(mission.reference, sandbox);
    setShared(false);
    setLoad((x) => ({ ws: ref, nonce: x.nonce + 1 }));
    // "Show me" counts as hints for the teacher's dashboard.
    setHints((h) => Math.max(h + 1, 3));
    setConfirm(null);
  };
  const doStartOver = () => {
    touched.current = true;
    if (!free) clearWork(mission.id);
    const fresh = !free && mission.starter ? specToWorkspace(mission.starter, sandbox) : { blocks: { languageVersion: 0, blocks: [] } };
    setShared(false);
    if (window.location.hash) history.replaceState(null, '', window.location.pathname);
    setLoad((x) => ({ ws: fresh, nonce: x.nonce + 1 }));
    setHints(0);
    setConfirm(null);
  };
  const backToMine = () => {
    history.replaceState(null, '', window.location.pathname);
    setShared(false);
    setLoad((x) => ({ ws: initialWs(), nonce: x.nonce + 1 }));
  };

  const share = async () => {
    const url = free?.shareLink ? free.shareLink() : shareUrl(window.location.origin, mission.id, spec);
    try {
      await navigator.clipboard.writeText(url);
      setNotice(t.copied);
    } catch {
      setNotice(`${t.copyFailed} ${url}`);
    }
  };

  useEffect(() => {
    // "Your agent is waiting" stays until the next send or run.
    if (!notice || notice.startsWith(t.copyFailed) || notice === W.en.freeDone || notice === W.hi.freeDone) return;
    const h = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(h);
  }, [notice, t.copyFailed]);

  const title = lang === 'hi' && mission.hi ? mission.hi.title : mission.title;

  // Escape closes the topmost dialog (for a question from Tiko, it answers "no").
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (intro) closeIntro();
      else if (confirm) setConfirm(null);
      else if (asking) answer(false);
      else if (result) setResult(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---------------------------------------------------------------------------

  const w = W[lang];
  const goals = mission.goals.map((g) => (lang === 'hi' && sandbox.goals[g].labelHi) || sandbox.goals[g].label);
  const safety = mission.safety.map((s) => (lang === 'hi' && sandbox.safety[s].labelHi) || sandbox.safety[s].label);
  const art = missionArt(mission.id);

  const freeStrip = (
    <div className="flex items-center gap-3 border-b border-[#EADFCC] bg-[#FFFFFF] px-3 py-3 sm:px-5">
      <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl text-lg', `pg2-tint-${free?.tint || 'sun'}`)} aria-hidden>
        💡
      </span>
      <p className="text-body-md text-heading">{w.freeTip}</p>
    </div>
  );

  // The step strip above the blocks: one step at a time, like a tutorial.
  const stepStrip = free ? freeStrip : (
    <div className="flex flex-col gap-2.5 border-b border-[#EADFCC] bg-[#FFFFFF] px-3 py-3 sm:px-5">
      <div className="flex items-start gap-3">
        {guide.length > 0 ? (
          <>
            <span className={cn('mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full text-base font-extrabold shadow-[0_3px_0_rgb(0_0_0/.12)]', current === -1 ? 'bg-success text-white' : 'bg-signal text-on-primary')}>
              {current === -1 ? <Check className="h-4 w-4" aria-hidden /> : current + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-wide text-muted">{current === -1 ? w.allSteps : w.stepOf(current + 1, guide.length)}</p>
              <p className="text-body-md font-semibold text-heading" aria-live="polite">
                {current === -1 ? w.pressRun : step?.text[lang]}
              </p>
              {hints > 0 && step && current !== -1 && <p className="mt-1 rounded-xl bg-info-soft px-3 py-1.5 text-sm text-heading">💡 {step.hint[lang]}</p>}
            </div>
          </>
        ) : (
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wide text-muted">{t.goal}</p>
            <p className="text-body-md font-semibold text-heading">{goals.join(' · ')}</p>
            {hints > 0 && <p className="mt-1 rounded-xl bg-info-soft px-3 py-1.5 text-sm text-heading">💡 {w.genericHint}</p>}
          </div>
        )}
        <div className="flex shrink-0 items-center gap-1.5">
          {sandbox.band === 'maker' && BENCH_EXAMPLES[sandbox.id] && !shared && (
            <button type="button" onClick={() => setBenchOpen(true)} className="inline-flex items-center gap-1.5 rounded-full border border-[#9FD8C9] bg-[#E6F4F6] px-3.5 py-2 text-sm font-bold text-[#0E5A6B] hover:border-[#0E5A6B]" data-testid="open-bench">
              <FlaskConical className="h-4 w-4" aria-hidden /> {lang === 'hi' ? 'टेस्ट बेंच' : 'Test Bench'}
            </button>
          )}
          {(guide.length ? step && current !== -1 : true) && (
            <button type="button" onClick={() => setHints((h) => h + 1)} className="inline-flex items-center gap-1.5 rounded-full border border-[#EADFCC] bg-[#FFF8EE] px-3.5 py-2 text-sm font-semibold text-[#2A1E14] hover:border-[#FFA41B]">
              <Lightbulb className="h-4 w-4" aria-hidden /> {t.hint}
            </button>
          )}
          {hints >= 2 && mode !== 'arena' && mode !== 'boss' && mode !== 'made' && (
            <button type="button" onClick={() => setConfirm('showMe')} className="rounded-full border border-[#EADFCC] bg-[#FFF8EE] px-3.5 py-2 text-sm font-semibold text-[#2A1E14] hover:border-[#FFA41B]">
              {t.showMe}
            </button>
          )}
        </div>
      </div>
      {guide.length > 1 && (
        <ol className="flex gap-1.5" aria-label={w.progress}>
          {guide.map((g, i) => (
            <li key={i} className={cn('h-2 flex-1 rounded-full transition-colors', g.done?.(spec) ? 'bg-success' : i === current ? 'bg-signal' : 'bg-line')} aria-label={`${i + 1}: ${g.done?.(spec) ? '✓' : ''}`} />
          ))}
        </ol>
      )}
      {compiled.warnings.length > 0 && (
        <p className="rounded-xl bg-warning-soft px-3 py-1.5 text-sm text-heading">
          <b>{t.notes}:</b> {compiled.warnings.join(' ')}
        </p>
      )}
    </div>
  );

  const sendBar = free && sandbox.manualEvents?.length ? (
    <div className="flex flex-col gap-2 rounded-[20px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-3">
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
        <Send className="h-3.5 w-3.5" aria-hidden /> {w.sendTitle}
      </p>
      <div className="grid grid-cols-2 gap-2">
        {sandbox.manualEvents.map((m) => (
          <button key={m.label} type="button" onClick={() => sendEvent(m.event)} className="flex items-center gap-2 rounded-xl border-2 border-line bg-paper px-2.5 py-2 text-left text-sm font-semibold text-heading transition hover:-translate-y-0.5 hover:border-signal active:translate-y-0">
            <span className="text-xl" aria-hidden>
              {m.emoji || '⚡'}
            </span>
            <span className="leading-tight">{(lang === 'hi' && m.labelHi) || m.label}</span>
          </button>
        ))}
      </div>
    </div>
  ) : null;

  const runBar = (
    <div className="flex items-center gap-2">
      {isPlaying ? (
        <button type="button" onClick={pause} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-signal px-4 py-3 text-lg font-extrabold text-on-primary shadow-[0_4px_0_rgb(var(--rgb-signal-hover))] active:translate-y-0.5 active:shadow-none">
          <Pause className="h-5 w-5" aria-hidden /> {t.pause}
        </button>
      ) : (
        <button type="button" onClick={() => void play()} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#146C45] px-4 py-3 text-lg font-extrabold text-white shadow-[0_4px_0_rgb(14_79_50)] transition hover:brightness-110 active:translate-y-0.5 active:shadow-none dark:shadow-[0_4px_0_rgb(0_0_0/.5)]">
          <Play className="h-5 w-5 fill-current" aria-hidden /> {t.run}
        </button>
      )}
      <button type="button" onClick={() => void stepOnce()} disabled={isPlaying} className="grid h-12 w-12 place-items-center rounded-2xl border-2 border-[#EADFCC] bg-[#FFFFFF] text-[#2A1E14] hover:border-[#2A1E14]/40 disabled:opacity-50" title={t.step} aria-label={t.step}>
        <StepForward className="h-5 w-5" aria-hidden />
      </button>
      <button type="button" onClick={resetRun} className="grid h-12 w-12 place-items-center rounded-2xl border-2 border-[#EADFCC] bg-[#FFFFFF] text-[#2A1E14] hover:border-[#2A1E14]/40" title={t.reset} aria-label={t.reset}>
        <RotateCcw className="h-5 w-5" aria-hidden />
      </button>
      <label className="sr-only" htmlFor="pg-speed">
        {t.speed}
      </label>
      <select id="pg-speed" value={speed} onChange={(e) => setSpeed(e.target.value as Speed)} className="h-12 rounded-2xl border-2 border-[#EADFCC] bg-[#FFFFFF] px-2 text-sm font-semibold text-[#2A1E14]">
        <option value="slow">🐢 {t.slow}</option>
        <option value="normal">{t.normal}</option>
        <option value="fast">🐇 {t.fast}</option>
      </select>
    </div>
  );

  const timeline = (
    <div className="flex min-h-0 flex-col gap-1.5">
      <p className="text-xs font-bold uppercase tracking-wide text-muted">{t.timeline}</p>
      {trace.length <= 1 ? (
        <p className="text-sm text-muted">{t.timelineEmpty}</p>
      ) : (
        <ol className="flex flex-col gap-1 overflow-y-auto pr-1">
          {trace.map((e, i) =>
            e.t === 'start' ? null : (
              <li key={e.seq}>
                <button
                  type="button"
                  onClick={() => {
                    pause();
                    setView(i);
                    setPane('world');
                  }}
                  className={cn('flex w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-sm', i === at ? 'border-signal bg-signal-soft font-bold text-heading' : 'border-transparent text-heading hover:bg-surface-hover', (e.t === 'blocked' || (e.t === 'tool' && !e.ok)) && 'border-danger/50')}
                  aria-current={i === at ? 'step' : undefined}
                >
                  <span aria-hidden>{entryIcon(e)}</span>
                  <span className="truncate">{entryText(e, mission, lang)}</span>
                </button>
              </li>
            ),
          )}
        </ol>
      )}
    </div>
  );

  const worldCard = (
    <div className="overflow-hidden rounded-[24px] border-2 border-[#2A1E14] bg-[#FFFFFF] shadow-[0_6px_0_rgb(42_30_20/.14)]">
      <WorldView sandbox={sandbox} state={shownState} trace={trace} at={at} mission={mission} lang={lang} />
      <div className="flex items-center gap-2 border-t border-line px-3 py-1.5 text-xs text-muted">
        <Target className="h-3.5 w-3.5 text-track" aria-hidden />
        <span className="truncate">{free ? free.worldTitle : goals.join(' · ')}</span>
        {run && trace.length > 0 && (
          <span className="ml-auto shrink-0 font-semibold">
            {t.steps}: {run.trace[at]?.step ?? 0}
            {free ? '' : ` / ${mission.par}`}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div className="al-light pg2 flex h-[100dvh] flex-col bg-[#FFF8EE] text-[#2A1E14]">
      <ClassLive home={classHomeState} lang={lang} current={mission.id} />
      {/* top bar */}
      <header className="flex items-center gap-2 border-b border-[#EADFCC] bg-[#FFF8EE] px-2 py-2 sm:gap-2.5 sm:px-4" style={{ paddingTop: 'max(6px, env(safe-area-inset-top, 0px))' }}>
        <span className="mr-1 hidden items-center gap-1.5 border-r border-[#EADFCC] pr-3 lg:flex" aria-hidden>
          <span className="text-lg font-extrabold tracking-tight text-[#F84109]">TiEEdu</span>
          <span className="rounded-full bg-[#5B3F9E] px-2 py-0.5 text-[10px] font-bold tracking-wide text-white">AGENT LAB</span>
        </span>
        <Link href="/playground" className="inline-flex items-center gap-1 rounded-full border border-[#EADFCC] bg-[#FFFFFF] py-2 pl-2 pr-3 text-sm font-semibold text-[#2A1E14] hover:border-[#5B3F9E]/50" aria-label={free ? w.backFree : t.back}>
          <ChevronLeft className="h-5 w-5" aria-hidden />
          <span className="hidden sm:inline">{free ? w.backFree : t.back}</span>
        </Link>
        <span className={cn('hidden h-11 w-11 shrink-0 place-items-center rounded-2xl text-2xl sm:grid', `pg2-tint-${free?.tint || art.tint}`)} aria-hidden>
          {free?.emoji || art.emoji[0]}
        </span>
        <div className="mr-auto min-w-0">
          <p className="truncate text-[11px] font-bold uppercase tracking-wide text-[#6B5B4B]">{free ? `${w.myAgent} · ${free.worldTitle}` : `${mode === 'arena' ? `🏟 ${w.arenaTag}` : mode === 'made' ? `🧩 ${w.madeTag}` : `${t.mission} ${index + 1}`} · ${mode === 'arena' || mode === 'made' ? mission.title : mode === 'debug' ? `🐞 ${w.debugTag}` : mode === 'predict' ? `🔮 ${w.predictTag}` : mode === 'boss' ? `👾 ${w.bossTag}` : mission.concept?.[lang] || w.builder}`}</p>
          {free && renaming ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (nameDraft.trim()) free.onRename?.(nameDraft.trim());
                setRenaming(false);
              }}
            >
              <input id="pg-rename" autoFocus value={nameDraft} maxLength={40} onChange={(e) => setNameDraft(e.target.value)} onBlur={(e) => (e.currentTarget.form?.requestSubmit(), undefined)} className="w-full max-w-[260px] rounded-lg border border-signal bg-paper px-2 py-0.5 text-base font-extrabold text-heading" aria-label={w.rename} />
            </form>
          ) : (
            <h1 className="flex min-w-0 items-center gap-1 text-lg font-extrabold leading-tight text-[#2A1E14] sm:text-xl">
              <span className="truncate">{free ? free.name : title}</span>
              {free && !free.shared && (
                <button type="button" onClick={() => (setNameDraft(free.name), setRenaming(true))} className="rounded-md p-1 text-muted hover:text-heading" aria-label={w.rename} title={w.rename}>
                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                </button>
              )}
            </h1>
          )}
        </div>
        {savedAt && !shared && (
          <span className="hidden items-center gap-1 text-xs font-semibold text-muted md:inline-flex">
            <Check className="h-3.5 w-3.5 text-success" aria-hidden /> {t.saved}
          </span>
        )}
        {!free && (
          <button type="button" onClick={() => setIntro(true)} className="grid h-10 w-10 place-items-center rounded-full border border-[#EADFCC] bg-[#FFFFFF] text-[#2A1E14] transition hover:border-[#5B3F9E]/50" title={w.about} aria-label={w.about}>
            <Info className="h-5 w-5" aria-hidden />
          </button>
        )}
        {free?.onPublish && !free.shared && (
          <button type="button" onClick={() => free.onPublish?.(ws)} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#5B3F9E] px-4 text-sm font-bold text-[#FFF8EE] shadow-[0_3px_0_#3F2A75] hover:brightness-110">
            <Upload className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">{w.publish}</span>
          </button>
        )}
        <button type="button" onClick={toggleSound} className="hidden h-10 w-10 place-items-center sm:grid rounded-full border border-[#EADFCC] bg-[#FFFFFF] text-[#2A1E14] transition hover:border-[#5B3F9E]/50" title={sound ? w.mute : w.unmute} aria-label={sound ? w.mute : w.unmute} aria-pressed={sound}>
          {sound ? <Volume2 className="h-5 w-5" aria-hidden /> : <VolumeX className="h-5 w-5" aria-hidden />}
        </button>
        <button type="button" onClick={share} className="hidden h-10 w-10 place-items-center sm:grid rounded-full border border-[#EADFCC] bg-[#FFFFFF] text-[#2A1E14] transition hover:border-[#5B3F9E]/50" title={t.share} aria-label={t.share}>
          <Share2 className="h-5 w-5" aria-hidden />
        </button>
        <button type="button" onClick={() => setConfirm('startOver')} className="grid h-10 w-10 place-items-center rounded-full border border-[#EADFCC] bg-[#FFFFFF] text-[#2A1E14] transition hover:border-[#5B3F9E]/50" title={t.startOver} aria-label={t.startOver}>
          <Eraser className="h-5 w-5" aria-hidden />
        </button>
        <button type="button" onClick={changeLang} className="h-10 rounded-full border border-[#EADFCC] bg-[#FFFFFF] px-3.5 text-sm font-bold text-[#2A1E14] hover:border-[#5B3F9E]/50">
          {t.language}
        </button>
      </header>

      {free?.shared && (
        <div role="status" className="flex flex-wrap items-center gap-3 border-b border-line bg-info-soft px-4 py-2 text-sm text-heading">
          <span className="min-w-0">{w.sharedBy}</span>
          <button type="button" onClick={() => free.onSaveCopy?.(ws)} className="inline-flex items-center gap-1 rounded-lg bg-heading px-3 py-1 font-bold text-card">
            <Copy className="h-3.5 w-3.5" aria-hidden /> {w.saveCopy}
          </button>
        </div>
      )}
      {(notice || shared) && (
        <div role="status" className="flex flex-wrap items-center gap-3 border-b border-line bg-info-soft px-4 py-2 text-sm text-heading">
          <span className="min-w-0 break-all">{notice || t.loadedShared}</span>
          {shared && (
            <button type="button" onClick={backToMine} className="rounded-lg border border-line bg-card px-2 py-1 font-semibold">
              {t.backToMine}
            </button>
          )}
        </div>
      )}

      {/* phone tabs */}
      <nav className="flex gap-1 border-b border-[#EADFCC] bg-[#F3E8D6] p-1.5 md:hidden" aria-label="Panels">
        {(['build', 'world'] as Pane[]).map((p) => (
          <button key={p} type="button" onClick={() => setPane(p)} className={cn('flex-1 rounded-xl py-2 text-sm font-bold', pane === p ? 'bg-[#FFFFFF] text-[#2A1E14] shadow-sm' : 'text-[#5A4A3B]')}>
            {p === 'build' ? `🧩 ${t.build}` : `🌍 ${t.world}`}
          </button>
        ))}
      </nav>

      <main className="grid min-h-0 flex-1 md:grid-cols-[minmax(300px,36%)_minmax(0,1fr)] xl:grid-cols-[440px_minmax(0,1fr)]">
        {/* left: the world, Run and what Tiko did */}
        <section className={cn('min-h-0 flex-col gap-3.5 overflow-y-auto border-[#EADFCC] bg-[#F7EFE2] p-3 md:flex md:border-r md:p-4', pane === 'world' ? 'flex' : 'hidden')} aria-label={t.world}>
          {worldCard}
          {runBar}
          {sendBar}
          {timeline}
          {safety.length > 0 && (
            <ul className="mt-auto flex flex-col gap-1 text-sm text-heading">
              {safety.map((s) => (
                <li key={s} className="flex items-center gap-2">
                  <Shield className="h-4 w-4 shrink-0 text-danger" aria-hidden /> {s}
                </li>
              ))}
            </ul>
          )}
        </section>
        {/* right: the step strip and the blocks */}
        <section className={cn('min-h-0 min-w-0 flex-col md:flex', pane === 'build' ? 'flex' : 'hidden')} aria-label={t.build}>
          {stepStrip}
          {sandbox.band === 'maker' && (
            <div className="flex items-center gap-1 border-b border-[#EADFCC] bg-[#FFFFFF] px-3 py-1.5" role="tablist" aria-label={lang === 'hi' ? 'एजेंट कैसे देखें' : 'How to see your agent'}>
              {(['blocks', 'flow'] as const).map((v) => (
                <button key={v} type="button" role="tab" aria-selected={editorView === v} onClick={() => setEditorView(v)} className={cn('rounded-full px-3.5 py-1.5 text-sm font-bold', editorView === v ? 'bg-[#2A1E14] text-white' : 'text-[#5A4A3B] hover:bg-[#F7EFE2]')} data-testid={`view-${v}`}>
                  {v === 'blocks' ? (lang === 'hi' ? '🧩 ब्लॉक' : '🧩 Blocks') : lang === 'hi' ? '🔀 फ़्लो' : '🔀 Flow'}
                </button>
              ))}
              {editorView === 'flow' && <span className="ml-2 hidden text-xs text-[#6B5B4B] sm:inline">{lang === 'hi' ? 'किसी बॉक्स पर क्लिक करो, उसका ब्लॉक खुलेगा।' : 'Click a box to open its block.'}</span>}
            </div>
          )}
          <div className={cn('relative isolate z-0 min-h-[320px] flex-1', editorView === 'flow' && sandbox.band === 'maker' && 'hidden')} onPointerDown={() => (touched.current = true)} onKeyDown={() => (touched.current = true)}>{ws !== null && <BlocksEditor sandbox={sandbox} mission={mission} lang={lang} dark={dark} load={load} onChange={setWs} lit={trace.length ? trace[at]?.src ?? null : null} focus={focus} />}</div>
          {editorView === 'flow' && sandbox.band === 'maker' && (
            <div className="relative min-h-[320px] flex-1">
              <FlowView
                spec={runSpec}
                sandbox={sandbox}
                active={trace.length ? trace[at]?.src ?? null : null}
                lang={lang}
                onPick={(src) => {
                  setEditorView('blocks');
                  setFocus({ id: src, nonce: Date.now() });
                }}
              />
            </div>
          )}
        </section>
      </main>

      {/* phone: Run stays in reach while building */}
      {pane === 'build' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-end p-3 md:hidden" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom, 0px))' }}>
          <button type="button" onClick={() => void play()} className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-[#146C45] px-6 py-3.5 text-lg font-extrabold text-white shadow-[0_6px_16px_-4px_rgb(14_79_50/.6)]">
            <Play className="h-5 w-5 fill-current" aria-hidden /> {t.run}
          </button>
        </div>
      )}

      {/* intro */}
      {intro && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-heading/50 p-4" role="dialog" aria-modal="true" aria-labelledby="pg-intro-title">
          <div className="pg-pop flex w-full max-w-lg flex-col overflow-hidden rounded-[28px] bg-card shadow-2xl">
            <div className={cn('pg2-art flex h-36 items-center justify-center gap-4', `pg2-tint-${art.tint}`)} aria-hidden>
              <span className="text-6xl">{art.emoji[0]}</span>
              <Tiko size={110} mood="idle" tool="none" />
              <span className="text-6xl">{art.emoji[1] || '✨'}</span>
            </div>
            <div className="flex flex-col gap-3 p-6">
              <p className="text-xs font-bold uppercase tracking-wide text-muted">
                {mode === 'made' ? `🧩 ${w.madeTag}${madeBy ? ` · ${w.madeBy(madeBy)}` : ''}` : `${t.mission} ${index + 1} · ${mission.concept?.[lang] || w.builder}`}
              </p>
              {mode !== 'build' && mode !== 'made' && (
                <span className={cn('self-start rounded-full px-3 py-1 text-sm font-extrabold', mode === 'debug' ? 'bg-[#FFE3DA] text-[#9A2A12]' : mode === 'boss' ? 'bg-[#2A1E14] text-[#FFD36B]' : 'bg-[#E4DBFA] text-[#3E2A70]')} data-testid="intro-mode">
                  {mode === 'debug' ? `🐞 ${w.debugTag}` : mode === 'boss' ? `👾 ${w.bossTag}` : `🔮 ${w.predictTag}`}
                </span>
              )}
              <h2 id="pg-intro-title" className="text-2xl font-extrabold text-heading">
                {title}
              </h2>
              <p className="text-body-md text-body">{mission.story?.[lang] || (lang === 'hi' && mission.hi ? mission.hi.pitch : mission.pitch)}</p>
              <ul className="flex flex-col gap-1.5 rounded-2xl bg-app-warm p-3 text-sm text-heading">
                {goals.map((g) => (
                  <li key={g} className="flex items-center gap-2">
                    <Target className="h-4 w-4 shrink-0 text-track" aria-hidden /> <b>{t.goal}:</b> {g}
                  </li>
                ))}
                {safety.map((s) => (
                  <li key={s} className="flex items-center gap-2">
                    <Shield className="h-4 w-4 shrink-0 text-danger" aria-hidden /> <b>{t.safety}:</b> {s}
                  </li>
                ))}
              </ul>
              <button type="button" autoFocus onClick={closeIntro} className="mt-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-signal px-6 py-3 text-lg font-extrabold text-on-primary shadow-[0_4px_0_rgb(var(--rgb-signal-hover))]">
                {w.letsBuild} →
              </button>
            </div>
          </div>
        </div>
      )}

      {sandbox.band === 'maker' && BENCH_EXAMPLES[sandbox.id] && (
        <TestBench open={benchOpen} onClose={() => setBenchOpen(false)} spec={spec} sandbox={sandbox} mission={mission} workspace={ws} signedIn={!!user} canEarn={!isFree && !shared} lang={lang} />
      )}
      {replayOpen && winTrace && (
        <ReplayCard
          trace={winTrace}
          sandbox={sandbox}
          missionTitle={title}
          worldTitle={FREE_WORLD_TEXT[sandbox.id]?.title?.[lang] || sandbox.title}
          stars={3}
          name={me?.profile.display_name || null}
          bot={me?.bot || DEFAULT_BOT}
          lang={lang}
          fileStem={`tieedu-${mission.id}`}
          onClose={() => setReplayOpen(false)}
        />
      )}

      {/* Predict: guess before the first run */}
      {guessOpen && predictQ && (
        <div className="fixed inset-0 z-50 grid place-items-end bg-heading/30 p-3 sm:place-items-center sm:bg-heading/50 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="pg-guess-title" data-testid="guess-card">
          <div className="pg-pop flex w-full max-w-md flex-col gap-3 rounded-[28px] bg-card p-5 shadow-2xl sm:gap-4 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#E4DBFA] text-3xl" aria-hidden>
                🔮
              </span>
              <div>
                <h2 id="pg-guess-title" className="text-xl font-extrabold text-heading">
                  {w.guessTitle}
                </h2>
                <p className="text-sm text-body">{w.guessSub}</p>
              </div>
            </div>
            <p className="text-lg font-bold leading-snug text-heading">{predictQ.question[lang]}</p>
            <div role="radiogroup" aria-labelledby="pg-guess-title" className="flex flex-col gap-2">
              {predictQ.options.map((o, i) => (
                <button key={i} type="button" role="radio" aria-checked={guessPick === i} onClick={() => setGuessPick(i)} className={cn('min-h-[52px] rounded-2xl border-[3px] px-4 text-left text-[16px] font-bold text-heading transition', guessPick === i ? 'border-[#5B3F9E] bg-[#F4F0FC]' : 'border-line bg-[#FFFFFF] hover:border-[#CBB9E8]')}>
                  {o[lang]}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={guessPick === null}
              onClick={() => {
                if (guessPick === null) return;
                lockGuess(guessPick);
                setGuessOpen(false);
                setRunAfterGuess(true);
              }}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-signal px-6 text-lg font-extrabold text-on-primary shadow-[0_4px_0_rgb(var(--rgb-signal-hover))] disabled:opacity-50"
            >
              {w.guessRun}
            </button>
            <button type="button" onClick={() => setGuessOpen(false)} className="text-sm font-bold text-[#5B3F9E] underline underline-offset-4">
              {w.guessLook}
            </button>
          </div>
        </div>
      )}

      {/* ask / approval */}
      {asking && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-heading/40 p-4" role="dialog" aria-modal="true" aria-labelledby="pg-ask-title">
          <div className="pg-pop flex w-full max-w-sm flex-col items-center gap-3 rounded-3xl bg-card p-6 text-center shadow-xl">
            <Tiko mood="think" size={96} tool="none" />
            <h2 id="pg-ask-title" className="text-xl font-extrabold text-heading">
              {t.approvalTitle}
            </h2>
            <p className="text-body-md text-heading">{asking.kind === 'approval' ? t.approvalBody((lang === 'hi' && sandbox.toolLabelsHi?.[asking.tool]) || sandbox.tools[asking.tool]?.label || asking.tool) : asking.question}</p>
            <div className="flex gap-2">
              <button type="button" autoFocus onClick={() => answer(true)} className="rounded-xl bg-success px-5 py-2 font-bold text-white">
                {t.yes}
              </button>
              <button type="button" onClick={() => answer(false)} className="rounded-xl border border-line px-5 py-2 font-bold text-heading">
                {t.no}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* confirm */}
      {confirm && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-heading/40 p-4" role="dialog" aria-modal="true">
          <div className="pg-pop flex w-full max-w-sm flex-col gap-4 rounded-3xl bg-card p-6 shadow-xl">
            <p className="text-body-md font-semibold text-heading">{confirm === 'showMe' ? t.showMeConfirm : t.startOverConfirm}</p>
            <div className="flex justify-end gap-2">
              <button type="button" autoFocus onClick={() => setConfirm(null)} className="rounded-xl border border-line px-4 py-2 font-semibold text-heading">
                {t.cancel}
              </button>
              <button type="button" onClick={confirm === 'showMe' ? doShowMe : doStartOver} className="rounded-xl bg-signal px-4 py-2 font-bold text-on-primary">
                {t.yes}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* result */}
      {result && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-heading/40 p-4" role="dialog" aria-modal="true" aria-labelledby="pg-result-title">
          <div className="pg-pop relative flex w-full max-w-md flex-col items-center gap-3 overflow-hidden rounded-[28px] bg-card p-6 text-center shadow-2xl">
            {result.stars === 3 && (
              <div className="pg2-confetti pointer-events-none absolute inset-0" aria-hidden>
                {Array.from({ length: 18 }, (_, i) => (
                  <i key={i} style={{ left: `${(i * 53) % 100}%`, animationDelay: `${(i % 6) * 0.12}s`, background: ['#FFA41B', '#146C45', '#5B3F9E', '#2B3FB3', '#B42318', '#0B4F4A'][i % 6] }} />
                ))}
              </div>
            )}
            <Tiko mood={result.stars === 3 ? 'win' : result.stars > 0 ? 'idle' : 'oops'} size={112} tool="none" />
            <h2 id="pg-result-title" className="text-2xl font-extrabold text-heading">
              {result.stars === 3 ? t.great : result.stars > 0 ? t.good : t.tryAgain}
            </h2>
            <div className="flex gap-1" aria-label={`${result.stars} ${t.stars}`}>
              {[1, 2, 3].map((i) => (
                <Star key={i} className={cn('pg2-star h-12 w-12', i <= result.stars ? 'fill-signal text-signal-hover' : 'text-line')} style={{ animationDelay: `${i * 0.15}s` }} aria-hidden />
              ))}
            </div>
            <ul className="flex flex-col gap-1 text-left text-body-md text-heading">
              <li>{result.grade.goalMet ? '✅' : '⬜'} {result.grade.goalMet ? t.goalMet : t.goalNotMet}</li>
              <li>{result.grade.safe ? '✅' : '⚠️'} {result.grade.safe ? t.safe : t.unsafe}</li>
              <li>{result.grade.efficient ? '✅' : '⏱'} {result.grade.efficient ? t.efficient(result.grade.steps, result.grade.par) : t.slowSteps(result.grade.steps, result.grade.par)}</li>
              {(mission.seeds?.length || 0) > 1 && result.grade.goalMet && <li>{result.weakDays ? '📅' : '✅'} {result.weakDays ? t.otherDays(result.weakDays) : t.allDays}</li>}
            </ul>
            {mode === 'arena' && (
              <div className="flex w-full flex-col items-center gap-2 rounded-2xl bg-[#EEF1FF] p-3 text-sm text-[#1F2A5C]" data-testid="arena-panel">
                <span>🏟 {w.arenaNote}</span>
                {arenaRes ? (
                  <span className="flex flex-col items-center gap-0.5 font-bold" data-testid="arena-result">
                    <span className="text-base">{w.arenaScore(arenaRes.score, arenaRes.rank, arenaRes.total)}</span>
                    {!arenaRes.improved && <span className="font-semibold">{w.arenaKept(arenaRes.best)}</span>}
                    <span className="font-semibold">{w.arenaLeft(arenaRes.tries_left)}</span>
                    {arenaRes.xp_gained > 0 && <span className="rounded-full bg-[#5B3F9E] px-3 py-0.5 text-white">+{arenaRes.xp_gained} XP</span>}
                  </span>
                ) : user ? (
                  <button
                    type="button"
                    disabled={arenaBusy}
                    onClick={async () => {
                      setArenaBusy(true);
                      setArenaErr('');
                      try {
                        setArenaRes(await enterArena(mission.id, ws));
                      } catch (e) {
                        setArenaErr((e as Error).message);
                      } finally {
                        setArenaBusy(false);
                      }
                    }}
                    className="rounded-xl bg-[#1F2A5C] px-4 py-2 font-extrabold text-white disabled:opacity-60"
                    data-testid="arena-submit"
                  >
                    {arenaBusy ? '…' : w.arenaSubmit}
                  </button>
                ) : (
                  <Link href={`/login?next=${encodeURIComponent('/playground/arena/build')}`} className="font-bold underline underline-offset-4">
                    {w.arenaSignIn}
                  </Link>
                )}
                {arenaErr && <span className="font-semibold text-[#B42318]">{arenaErr}</span>}
              </div>
            )}
            {mode === 'made' && result.stars > 0 && (
              <p className="w-full rounded-2xl bg-[#EEF1FF] p-3 text-sm font-bold text-[#1F2A5C]" data-testid="made-panel">
                🧩{' '}
                {!user ? (
                  <Link href={`/login?next=${encodeURIComponent(`/playground/made/${mission.id.replace(/^made-/, '')}`)}`} className="underline underline-offset-4">
                    {w.madeSignIn}
                  </Link>
                ) : !madeRes ? (
                  '…'
                ) : madeRes.own ? (
                  w.madeOwn
                ) : madeRes.xp_gained > 0 ? (
                  w.madeXp(madeRes.xp_gained)
                ) : madeRes.stars === 3 ? (
                  w.madeDone
                ) : null}
              </p>
            )}
            {mode === 'boss' && (gain?.boss ? (
              <p className={cn('w-full rounded-2xl p-3 text-sm font-bold', gain.boss.passed ? 'bg-[#EEF8E8] text-[#146C45]' : 'bg-[#FFF1D6] text-[#2A1E14]')} data-testid="boss-verdict">
                👾 {gain.boss.passed ? w.bossPass : w.bossFail}
              </p>
            ) : !user && !classSession ? (
              <p className="w-full rounded-2xl bg-[#F4F0FC] p-3 text-sm font-semibold text-[#2A1E14]">👾 {w.bossSignIn}</p>
            ) : null)}
            {predictQ && guess !== null && didOutcome !== null && (
              <div className={cn('w-full rounded-2xl p-3 text-left text-sm', guess === didOutcome ? 'bg-[#EEF8E8]' : 'bg-[#FFF1D6]')} data-testid="guess-reveal">
                <p className="font-extrabold text-heading">{guess === didOutcome ? `🔮 ${w.rightGuess}` : `🔮 ${w.wrongGuess}`}</p>
                <p className="mt-1 text-heading">
                  {w.youGuessed}: <b>{predictQ.options[guess]?.[lang]}</b> · {w.tikoDid}: <b>{predictQ.options[didOutcome]?.[lang]}</b>
                </p>
                <p className="mt-1 text-body">{predictQ.why[lang]}</p>
                {guessXp > 0 && <p className="mt-1 font-bold text-[#5B3F9E]">{w.guessXp(guessXp)}</p>}
              </div>
            )}
            {gain && (gain.xp_gained > 0 || gain.new_badges.length > 0 || (gain.coins_gained || 0) > 0) && (
              <div className="flex flex-wrap items-center justify-center gap-2" data-testid="pg-gain" aria-live="polite">
                {gain.xp_gained > 0 && (
                  <span className="rounded-full bg-[#5B3F9E] px-3 py-1 text-sm font-extrabold text-white">
                    +{gain.xp_gained} XP · {lang === 'hi' ? 'लेवल' : 'Level'} {gain.level.level}
                  </span>
                )}
                {(gain.coins_gained || 0) > 0 && <span className="rounded-full bg-[#FFF1D6] px-3 py-1 text-sm font-extrabold text-[#8A5A10]">🪙 +{gain.coins_gained}</span>}
                {gain.new_badges.map((b) => (
                  <span key={b} className="rounded-full border border-[#EADFCC] bg-[#FFF1D6] px-3 py-1 text-sm font-bold text-[#2A1E14]">
                    🏅 {badgeById(b)?.name || b}
                  </span>
                ))}
                {partsOpenedBy(gain.new_badges).map((p) => (
                  <Link key={p.id} href="/agent-lab/bot" className="rounded-full bg-[#4B2F8F] px-3 py-1 text-sm font-bold text-white" data-testid="gain-part">
                    🤖 {lang === 'hi' ? 'नया बॉट पार्ट' : 'New bot part'}: {p.name[lang]}
                  </Link>
                ))}
              </div>
            )}
            {firstTime && !classSession && !shared && result.stars > 0 && !saveDismissed && (!user || (me && !me.profile.display_name)) && (
              <div className="flex w-full flex-col gap-2 rounded-2xl bg-[#4B2F8F] p-4 text-left text-white" data-testid="ftue-save">
                <b className="text-[13px] font-extrabold uppercase tracking-wide text-[#FFD27A]">🎉 {w.firstWin}</b>
                <b className="text-lg font-extrabold">{w.saveTitle}</b>
                <span className="text-sm text-[#E9E1FA]">{w.saveSub}</span>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <Link
                    href={
                      user
                        ? `/agent-lab/start?next=${encodeURIComponent(next ? `/playground/m/${next.id}` : '/playground')}`
                        : `/login?next=${encodeURIComponent(`/agent-lab/start?next=${encodeURIComponent(next ? `/playground/m/${next.id}` : '/playground')}`)}`
                    }
                    className="rounded-xl bg-[#FFA41B] px-4 py-2.5 font-extrabold text-[#2A1E14]"
                  >
                    {user ? w.passportBtn : w.saveBtn}
                  </Link>
                  <button type="button" onClick={() => setSaveDismissed(true)} className="text-sm font-semibold text-[#E9E1FA] underline underline-offset-4">
                    {w.later}
                  </button>
                </div>
              </div>
            )}
            {!user && !classSession && !shared && result.stars > 0 && !firstTime && (
              <Link href={`/login?next=${encodeURIComponent(`/playground/m/${mission.id}`)}`} className="text-sm font-semibold text-[#5B3F9E] underline underline-offset-4">
                {lang === 'hi' ? 'साइन इन करो और अपने स्टार और XP सेव करो' : 'Sign in to keep your stars and earn XP'}
              </Link>
            )}
            {result.stars === 3 && winTrace && !shared && (
              <button type="button" onClick={() => setReplayOpen(true)} className="inline-flex items-center gap-2 rounded-xl bg-[#4B2F8F] px-4 py-2 text-sm font-extrabold text-white" data-testid="make-replay">
                🎬 {lang === 'hi' ? 'रीप्ले कार्ड बनाओ' : 'Make a replay card'}
              </button>
            )}
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <button type="button" autoFocus onClick={() => setResult(null)} className="rounded-xl border border-line px-4 py-2 font-semibold text-heading">
                {t.close}
              </button>
              {next && result.stars > 0 && (
                <Link href={`/playground/m/${next.id}`} className="rounded-xl bg-signal px-4 py-2 font-bold text-on-primary">
                  {t.next} →
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

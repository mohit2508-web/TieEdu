import Head from 'next/head';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle, Camera, CheckCircle2, LayoutGrid, ChevronLeft, ChevronRight, CloudCheck, CloudOff, Eraser, Flag, Lock, Maximize, PauseCircle, RefreshCw, Send, SkipForward, Timer as TimerIcon, type LucideIcon,
} from 'lucide-react';
import { CameraPreview } from '@/components/L2Setup';
import ProctorMessages from '@/components/ProctorMessages';
import { AudioRecorder, FileUpload, WrittenAnswer } from '@/components/MarkedAnswer';
import TypingTest from '@/components/TypingTest';
import { useLive } from '@/lib/live';
import { LogoMark, Notice, Spinner } from '@/components/ui';
import { api, ApiError, errText, setSebHeader } from '@/lib/api';
import { sebJsProof, sebTokenStore } from '@/lib/seb';
import { AnswerSync, EventReporter, decryptPaper, fmtClock, keyStore, serverOffset, type DeliveredItem, type DeliveredPaper, type SyncState } from '@/lib/exam';
import { useExamSecurity } from '@/lib/useExamSecurity';
import { proctor, useProctor } from '@/lib/proctor';

interface StateRes {
  status: 'lobby' | 'in_progress' | 'submitted';
  endsAt: string | null;
  serverNow: string;
  strikes: number;
  strikeLimit: number;
  level: 'L0' | 'L1' | 'L2' | 'L3' | 'L4';
  seb?: boolean;
  proctoring: { snapshotSeconds: number; requireSideCam: boolean } | null;
  examId: string | null;
  answers: { itemId: string; response: unknown; marked: boolean; seq: number }[];
  /** E8d: timed sections (null = one clock for the whole paper). */
  section: { index: number; endsAt: string; last: boolean } | null;
}
type Section = { index: number; endsAt: number; last: boolean };
const toSection = (s: StateRes['section']): Section | null => (s ? { index: s.index, endsAt: new Date(s.endsAt).getTime(), last: s.last } : null);

const SYNC_TEXT: Record<SyncState, string> = {
  saved: 'All answers saved',
  saving: 'Saving…',
  offline: 'Offline: answers are kept on this device and will be sent when you are back online',
  locked: 'Exam closed',
};

function Runner() {
  const router = useRouter();
  const aid = typeof router.query.attemptId === 'string' ? router.query.attemptId : '';
  const [paper, setPaper] = useState<DeliveredPaper | null>(null);
  const [endsAt, setEndsAt] = useState(0);
  const [offset, setOffset] = useState(0);
  const [level, setLevel] = useState<'L0' | 'L1' | 'L2' | 'L3'>('L1');
  const [snapSeconds, setSnapSeconds] = useState(20);
  const [examId, setExamId] = useState('');
  const [reshare, setReshare] = useState('');
  const pr = useProctor();
  const [strikes, setStrikes] = useState({ n: 0, limit: 3 });
  const [warning, setWarning] = useState('');
  const [idx, setIdx] = useState(0);
  const [syncState, setSyncState] = useState<SyncState>('saved');
  const [, setTick] = useState(0);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [finishing, setFinishing] = useState('');
  // E8d: timed sections.
  const [section, setSection] = useState<Section | null>(null);
  const [confirmNext, setConfirmNext] = useState(false);
  const [moving, setMoving] = useState(false);
  const refreshing = useRef(false);
  const sync = useRef<AnswerSync | null>(null);
  const reporter = useRef<EventReporter | null>(null);
  const loaded = useRef(false);
  const finished = useRef(false);

  const goReceipt = useCallback(() => {
    keyStore.clear(aid);
    sync.current?.clearLocal();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    proctor.stopAll();
    router.replace(`/exams/receipt/${aid}`);
  }, [aid, router]);

  const finish = useCallback(
    async (why: 'candidate' | 'time') => {
      if (finished.current) return;
      finished.current = true;
      setFinishing(why === 'time' ? 'Time is up. Sending your answers…' : 'Submitting…');
      await sync.current?.flush();
      try {
        await api(`/candidate/attempts/${aid}/submit`, { body: {} });
      } catch (e) {
        // 409 time_over: the server already submitted it. Anything else: show it and allow a retry.
        if (!(e instanceof ApiError && e.status === 409)) {
          finished.current = false;
          setFinishing('');
          setError(`${errText(e)} Your answers are safe; try submitting again.`);
          return;
        }
      }
      goReceipt();
    },
    [aid, goReceipt]
  );

  // ---- load: state → key → paper ----
  useEffect(() => {
    if (!aid || loaded.current) return;
    loaded.current = true;
    (async () => {
      try {
        const st = await api<StateRes>(`/candidate/attempts/${aid}/state`);
        if (st.status === 'submitted') return goReceipt();
        if (st.status === 'lobby' && st.level === 'L2') return router.replace('/exams');
        let key = keyStore.get(aid);
        let ends = st.endsAt;
        // L3: writes need the token of this Safe Exam Browser session; a reload in SEB asks for a new one.
        const sebTok = st.seb ? sebTokenStore.get(aid) : null;
        if (sebTok) setSebHeader(sebTok);
        if (!key || st.status === 'lobby' || (st.seb && !sebTok)) {
          const r = await api<{ key: string; endsAt: string; serverNow: string; sebToken?: string | null }>(`/candidate/attempts/${aid}/start`, {
            body: { client: { fullscreen: !!document.fullscreenElement }, seb: st.seb ? await sebJsProof() : undefined },
          });
          key = r.key;
          ends = r.endsAt;
          keyStore.set(aid, key);
          if (r.sebToken) {
            sebTokenStore.set(aid, r.sebToken);
            setSebHeader(r.sebToken);
          }
        }
        let blob = sessionStorage.getItem(`exam:blob:${aid}`);
        if (!blob) blob = (await api<{ blob: string }>(`/candidate/attempts/${aid}/paper`)).blob;
        const p = await decryptPaper(blob!, key!);
        const s = new AnswerSync(aid);
        s.onState = setSyncState;
        s.onLocked = () => void finish('time');
        s.loadServer(st.answers);
        s.start();
        sync.current = s;
        const rep = new EventReporter(aid);
        rep.onResult = (r) => {
          setStrikes({ n: r.strikes, limit: r.limit });
          if (r.submitted) {
            finished.current = true;
            goReceipt();
          }
        };
        reporter.current = rep;
        // Security rules: SEB exams (L3, or a centre with SEB) like L3; a centre without SEB like L1.
        setLevel(st.seb ? 'L3' : st.level === 'L4' ? 'L1' : st.level);
        setExamId(st.examId || '');
        if (st.proctoring) setSnapSeconds(st.proctoring.snapshotSeconds);
        setStrikes({ n: st.strikes, limit: st.strikeLimit });
        setOffset(serverOffset(st.serverNow));
        setEndsAt(new Date(ends!).getTime());
        // After the start the server knows the section clock; ask again if the start just happened.
        setSection(toSection(st.status === 'in_progress' ? st.section : (await api<StateRes>(`/candidate/attempts/${aid}/state`)).section));
        setPaper(p);
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return router.replace(`/login?next=${encodeURIComponent(`/exams/run/${aid}`)}`);
        if (e instanceof ApiError && e.status === 409 && /not started/i.test(e.message)) return router.replace('/exams');
        setError(errText(e));
      }
    })();
    return () => sync.current?.stop();
  }, [aid, finish, goReceipt, router]);

  // ---- live: proctor messages, pause, the server's view of the end time (E4b) ----
  const live = useLive(aid, !!paper && !finishing);
  const paused = live.state?.paused ?? null;
  const pausedRef = useRef(false);
  pausedRef.current = !!paused;
  useEffect(() => {
    const st = live.state;
    if (!st) return;
    if (st.status === 'submitted' && !finished.current) {
      finished.current = true;
      goReceipt();
      return;
    }
    if (st.endsAt) {
      setEndsAt(new Date(st.endsAt).getTime());
      setOffset(serverOffset(st.serverNow));
    }
    if (!st.paused) void sync.current?.flush();
  }, [live.state, goReceipt]);

  // E8d: the server moves to the next section at the deadline; follow it.
  const refreshSection = useCallback(async () => {
    if (refreshing.current) return;
    refreshing.current = true;
    try {
      await sync.current?.flush();
      const st = await api<StateRes>(`/candidate/attempts/${aid}/state`);
      if (st.endsAt) setEndsAt(new Date(st.endsAt).getTime());
      setSection((cur) => {
        const next = toSection(st.section);
        if (next && cur && next.index !== cur.index) setIdx(0);
        return next;
      });
    } catch {
      /* try again on the next tick */
    } finally {
      refreshing.current = false;
    }
  }, [aid]);

  // ---- timer (stands still while the proctor has paused the exam) ----
  useEffect(() => {
    if (!endsAt) return;
    const t = setInterval(() => {
      setTick((x) => x + 1);
      if (!pausedRef.current && Date.now() + offset >= endsAt) void finish('time');
      else if (!pausedRef.current && section && !section.last && Date.now() + offset >= section.endsAt) void refreshSection();
    }, 500);
    return () => clearInterval(t);
  }, [endsAt, offset, finish, section, refreshSection]);

  const moveOn = async () => {
    setMoving(true);
    setError('');
    try {
      await sync.current?.flush();
      const r = await api<{ section: { index: number; endsAt: string; last: boolean }; endsAt: string }>(`/candidate/attempts/${aid}/next-section`, { body: {} });
      setSection(toSection(r.section));
      setEndsAt(new Date(r.endsAt).getTime());
      setIdx(0);
      setConfirmNext(false);
    } catch (e) {
      setError(errText(e));
    } finally {
      setMoving(false);
    }
  };

  const report = useCallback((type: string, detail?: Record<string, unknown>) => {
    if (proctor.suppressed(type)) return;
    reporter.current?.report(type, detail);
    if (['focus_lost', 'fullscreen_exit', 'multi_screen'].includes(type)) setWarning(type === 'multi_screen' ? 'A second screen was detected.' : 'You left the exam window.');
  }, []);
  const { fullscreen, enterFullscreen } = useExamSecurity({ active: !!paper && !finishing && !paused, level, report });

  // ---- L2: on-device checks and pictures for as long as the exam runs ----
  const l2Active = !!paper && !finishing && level === 'L2';
  useEffect(() => {
    if (!l2Active) return;
    proctor.bind(aid);
    return proctor.monitor(report, snapSeconds);
  }, [l2Active, aid, report, snapSeconds]);
  const l2Paused = l2Active && (!pr.cameraOn || !pr.micOn || !pr.screenOn);
  const turnBackOn = async (what: 'camera' | 'screen') => {
    setReshare('');
    try {
      if (what === 'camera') await proctor.startCamera();
      else await proctor.startScreen();
      if (!document.fullscreenElement) await enterFullscreen();
    } catch (e) {
      setReshare(errText(e));
    }
  };

  const allItems = useMemo(() => paper?.sections.flatMap((s, si) => s.items.map((it) => ({ ...it, section: s.title, sectionIndex: si }))) ?? [], [paper]);
  // E8d: with timed sections only the current section is shown and can be answered.
  const items = useMemo(() => (section ? allItems.filter((it) => it.sectionIndex === section.index) : allItems), [allItems, section]);

  if (error && !paper) return <div className="mx-auto max-w-xl p-8"><Notice kind="error">{error}</Notice></div>;
  if (!paper || !sync.current)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-sm text-ink-soft">
        <LogoMark className="h-10 w-10" />
        <p className="flex items-center gap-2">
          <Spinner /> Opening your paper…
        </p>
      </div>
    );

  const s = sync.current;
  const remaining = endsAt - (Date.now() + offset);
  const item = items[Math.min(idx, items.length - 1)];
  const sectionLeft = section ? section.endsAt - (Date.now() + offset) : 0;
  const ans = s.get(item.item_id);
  const answered = (it: DeliveredItem) => {
    const r = s.get(it.item_id)?.response as any;
    if (r === null || r === undefined) return false;
    if (Array.isArray(r)) return r.length > 0;
    if (typeof r === 'object') return !!String(r.code ?? r.query ?? r.mediaId ?? r.typed ?? '').trim();
    return String(r).trim() !== '';
  };
  const counts = { answered: allItems.filter(answered).length, marked: allItems.filter((it) => s.get(it.item_id)?.marked).length, total: allItems.length };
  const put = (response: unknown, marked = ans?.marked ?? false) => {
    s.put(item.item_id, response, marked);
    setTick((x) => x + 1);
  };

  const pct = counts.total ? Math.round((counts.answered / counts.total) * 100) : 0;
  const low = remaining < 5 * 60_000;
  const SyncIcon = syncState === 'offline' ? CloudOff : syncState === 'saving' ? RefreshCw : syncState === 'locked' ? Lock : CloudCheck;

  return (
    <div className="min-h-screen bg-paper">
      <Head>
        <title>{`${paper.title} · TiEEdu Exam`}</title>
      </Head>
      <header className="sticky top-0 z-20 bg-navy-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <LogoMark className="h-8 w-8 shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{paper.title}</p>
              <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#8D9BB3]">TiEEdu Exam</p>
            </div>
          </div>
          <p
            className={`hidden items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold md:flex ${syncState === 'offline' ? 'bg-danger text-white' : syncState === 'saving' ? 'bg-white/10 text-[#B9C4D6]' : 'bg-ok-light/10 text-ok-light'}`}
            role="status"
          >
            <SyncIcon aria-hidden className={`h-3.5 w-3.5 shrink-0 ${syncState === 'saving' ? 'animate-spin' : ''}`} />
            <span className="max-w-[22rem] truncate">{SYNC_TEXT[syncState]}</span>
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {section && (
              <div className={`rounded-xl px-3 py-1 text-center ${sectionLeft < 2 * 60_000 ? 'bg-danger-soft text-danger' : 'bg-signal-soft text-ink'}`} aria-label="Time left in this section" data-testid="section-clock">
                <p className="text-[10px] font-semibold uppercase tracking-wide">
                  Section {section.index + 1} of {paper.sections.length}
                </p>
                <p className="font-mono text-base font-bold tabular-nums">{paused ? 'Paused' : fmtClock(sectionLeft)}</p>
              </div>
            )}
            <div className={`flex items-center gap-2 rounded-[10px] border px-3 py-1.5 font-mono text-xl font-bold tabular-nums ${low ? 'animate-pulse border-danger bg-danger text-white' : 'border-white/15 bg-white/[0.05] text-white'}`} aria-label="Time left">
              <TimerIcon aria-hidden className="h-4 w-4" />
              {paused ? 'Paused' : fmtClock(remaining)}
            </div>
            {section && !section.last && (
              <button className="btn border border-white/15 text-white hover:bg-white/10" onClick={() => setConfirmNext(true)} disabled={!!finishing || moving}>
                Finish this section
              </button>
            )}
            <button className="btn-primary" onClick={() => setConfirm(true)} disabled={!!finishing}>
              <Send aria-hidden className="h-4 w-4" />
              Submit
            </button>
          </div>
        </div>
        <div className="h-[3px] w-full bg-white/10" aria-hidden>
          <div className="h-[3px] bg-gradient-to-r from-brass to-brass-pale shadow-[0_0_10px_rgba(243,210,142,0.7)] transition-all duration-700" style={{ width: `${pct}%` }} />
        </div>
        {/* Phones: the save status under the bar */}
        <p className={`flex items-center justify-center gap-1.5 px-4 py-1 text-[11px] font-medium md:hidden ${syncState === 'offline' ? 'bg-danger text-white' : 'text-[#8D9BB3]'}`} aria-hidden>
          <SyncIcon className="h-3 w-3" /> {syncState === 'offline' ? 'Offline: answers kept on this device' : syncState === 'saving' ? 'Saving…' : 'Saved'}
        </p>
        {level !== 'L0' && strikes.n > 0 && (
          <div className="flex items-center justify-center gap-2 bg-danger-soft px-4 py-1.5 text-center text-xs font-semibold text-danger">
            <AlertTriangle aria-hidden className="h-3.5 w-3.5" />
            Warning {strikes.n} of {strikes.limit}. At {strikes.limit} the exam is submitted automatically.
          </div>
        )}
      </header>

      <div className="mx-auto grid max-w-6xl gap-5 px-4 py-5 md:grid-cols-[232px_1fr] md:py-6">
        <nav id="palette" aria-label="Questions" className="order-2 h-fit scroll-mt-28 rounded-2xl border border-rule/80 bg-card p-4 shadow-card md:sticky md:top-28 md:order-1">
          {paper.sections.map((sec, si) => (
            <div key={sec.key} className="mb-4 last:mb-0">
              <p className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-faint">
                <span>
                  {sec.title}
                  {section && si < section.index && ' · finished'}
                  {section && si > section.index && ' · not started'}
                </span>
              </p>
              {section && si !== section.index ? null : (
                <div className="grid grid-cols-5 gap-1.5">
                  {sec.items.map((it) => {
                    const i = items.findIndex((x) => x.item_id === it.item_id);
                    const a = s.get(it.item_id);
                    const cls = i === idx ? 'ring-2 ring-signal ring-offset-1' : '';
                    const fill = a?.marked ? 'bg-signal-soft border-signal text-signal-deep' : answered(it) ? 'bg-teal text-white border-teal' : 'bg-card border-rule text-ink-soft hover:border-teal/40 hover:text-ink';
                    return (
                      <button
                        key={it.item_id}
                        onClick={() => setIdx(i)}
                        className={`h-9 rounded-lg border text-sm font-semibold tabular-nums transition ${fill} ${cls}`}
                        aria-label={`Question ${it.no}${answered(it) ? ', answered' : ''}${a?.marked ? ', marked' : ''}`}
                        aria-current={i === idx ? 'true' : undefined}
                      >
                        {it.no}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
          <div className="mt-4 border-t border-rule/70 pt-3">
            <p className="text-xs font-semibold text-ink">
              {counts.answered}/{counts.total} answered · {counts.marked} marked
            </p>
            <ul className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-ink-faint" aria-hidden>
              <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-teal" /> Answered</li>
              <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-signal bg-signal-soft" /> Marked</li>
              <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-rule bg-card" /> Not yet</li>
              <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm ring-2 ring-signal" /> Current</li>
            </ul>
          </div>
        </nav>

        <main className="order-1 min-w-0 space-y-4 md:order-2">
          {error && <Notice kind="error">{error}</Notice>}
          {item.passage_id && paper.passages[item.passage_id] && (
            <details className="rounded-2xl border border-rule/80 bg-sand/50 p-5 text-sm" open>
              <summary className="cursor-pointer font-semibold text-ink">{paper.passages[item.passage_id].title}</summary>
              <p className="mt-3 whitespace-pre-line leading-relaxed text-ink">{paper.passages[item.passage_id].body}</p>
            </details>
          )}
          <a href="#palette" className="flex items-center justify-between rounded-xl border border-rule bg-card px-4 py-2.5 text-sm font-medium text-ink shadow-card md:hidden">
            <span className="inline-flex items-center gap-2">
              <LayoutGrid aria-hidden className="h-4 w-4 text-teal" /> All questions
            </span>
            <span className="text-xs text-ink-soft">
              {counts.answered}/{counts.total} done · {counts.marked} marked
            </span>
          </a>
          <article className="rounded-2xl border border-rule/80 bg-card p-5 shadow-card sm:p-7" aria-labelledby="q-title">
            {/* The stem must stay the element right after #q-title (checks and screen readers rely on it). */}
            <p id="q-title" className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-ink-faint">
              <span>
                {item.section} · Question {item.no} of {counts.total}
              </span>
              {ans?.marked && (
                <span className="chip bg-signal-soft normal-case tracking-normal text-signal-deep ring-1 ring-inset ring-signal/30">
                  <Flag aria-hidden className="h-3 w-3" /> Marked for review
                </span>
              )}
            </p>
            <p className="mb-6 whitespace-pre-line text-[17px] font-medium leading-relaxed text-ink">{item.stem}</p>
            <AnswerInput key={item.item_id} item={item} response={ans?.response} onChange={(r) => put(r)} attemptId={aid} />
          </article>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button className="btn-ghost" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>
                <ChevronLeft aria-hidden className="h-4 w-4" />
                Previous
              </button>
              <button className="btn-primary" disabled={idx === items.length - 1} onClick={() => setIdx(idx + 1)}>
                Next
                <ChevronRight aria-hidden className="h-4 w-4" />
              </button>
            </div>
            <div className="flex gap-2">
              <button className={`btn-ghost ${ans?.marked ? 'border-signal/60 bg-signal-soft' : ''}`} onClick={() => put(ans?.response ?? null, !(ans?.marked ?? false))} aria-pressed={!!ans?.marked}>
                <Flag aria-hidden className="h-4 w-4" />
                {ans?.marked ? 'Unmark' : 'Mark for review'}
              </button>
              <button className="btn-quiet" onClick={() => put(null)}>
                <Eraser aria-hidden className="h-4 w-4" />
                Clear answer
              </button>
            </div>
          </div>
        </main>
      </div>

      {level !== 'L0' && !fullscreen && !finishing && !l2Paused && !paused && (
        <Overlay tone="danger" id="fs-title" title="Return to full screen" icon={Maximize}>
          <p className="text-sm text-ink-soft">This exam runs in full screen. Leaving it was recorded as a warning. Your timer is still running.</p>
          <button className="btn-primary btn-lg mt-5 w-full" onClick={enterFullscreen}>
            Back to full screen
          </button>
        </Overlay>
      )}
      {l2Active && (
        <div className="fixed bottom-3 left-3 z-30 w-36 overflow-hidden rounded-xl border border-rule/80 bg-card shadow-lift" aria-label="Proctoring">
          <CameraPreview className="h-24 w-36 rounded-none" />
          <p className="flex items-center gap-1.5 px-2 py-1.5 text-[10px] font-medium leading-tight text-ink-soft" role="status">
            {pr.ai === 'on' ? <span className="text-danger">● Proctoring on</span> : pr.ai === 'loading' ? 'Starting checks…' : pr.ai === 'unavailable' ? 'Pictures only (face check could not load)' : ''}
          </p>
        </div>
      )}
      {examId && <Watermark text={`${examId} · ${new Date(Date.now() + offset).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}`} />}
      {!finishing && <ProctorMessages messages={live.messages} sendHelp={live.sendHelp} />}
      {confirmNext && section && !finishing && (
        <Overlay id="next-title" title="Finish this section?" icon={SkipForward} alert>
          <p className="text-sm text-ink-soft">
            You cannot come back to {paper.sections[section.index].title}. Its answers are saved and locked. The next section starts now with its own time.
          </p>
          <div className="mt-5 flex gap-2">
            <button className="btn-primary flex-1" onClick={moveOn} disabled={moving}>
              {moving ? 'Moving on…' : 'Yes, start the next section'}
            </button>
            <button className="btn-ghost" onClick={() => setConfirmNext(false)}>
              Stay here
            </button>
          </div>
        </Overlay>
      )}
      {paused && !finishing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/85 p-4 backdrop-blur-sm" role="alertdialog" aria-modal="true" aria-labelledby="pause-title">
          <div className="w-full max-w-md space-y-3">
            <div className="rounded-3xl border border-rule/80 bg-card p-7 text-center shadow-lift">
              <span aria-hidden className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-signal-soft text-signal-deep">
                <PauseCircle className="h-6 w-6" />
              </span>
              <h2 id="pause-title" className="mt-4 text-lg font-semibold">
                {paused.onHold ? 'Your exam is on hold' : 'Your exam is paused by the proctor'}
              </h2>
              {paused.reason && <p className="mt-2 text-sm">{paused.reason}</p>}
              <p className="mt-2 text-sm text-ink-soft">
                {paused.onHold
                  ? 'A senior proctor is reviewing your exam. This takes at most 10 minutes. Stay on this page.'
                  : 'Stay on this page. Your timer is stopped; the paused time is given back when the exam continues.'}
              </p>
            </div>
            <ProctorMessages messages={live.messages} sendHelp={live.sendHelp} floating={false} />
          </div>
        </div>
      )}
      {l2Paused && (
        <Overlay tone="danger" id="l2-title" title="Turn proctoring back on" icon={Camera}>
          <p className="text-sm text-ink-soft">Your camera, microphone and entire-screen share must stay on during this exam. This was recorded for the reviewer. Your timer is still running.</p>
          <div className="mt-5 space-y-3">
            {(!pr.cameraOn || !pr.micOn) && (
              <button className="btn-primary btn-lg w-full" onClick={() => turnBackOn('camera')}>
                Turn camera and microphone on
              </button>
            )}
            {pr.cameraOn && pr.micOn && !pr.screenOn && (
              <button className="btn-primary btn-lg w-full" onClick={() => turnBackOn('screen')}>
                Share entire screen
              </button>
            )}
            {reshare && <Notice kind="error">{reshare}</Notice>}
          </div>
        </Overlay>
      )}
      {warning && fullscreen && !finishing && (
        <div className="fixed inset-x-0 bottom-4 z-30 mx-auto flex w-fit max-w-md items-start gap-3 rounded-2xl border border-danger/30 bg-card px-4 py-3 text-sm text-danger shadow-lift" role="alert">
          <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {warning} This is recorded.{' '}
            <button className="ml-1 font-semibold underline" onClick={() => setWarning('')}>
              OK
            </button>
          </span>
        </div>
      )}
      {confirm && !finishing && (
        <Overlay id="submit-title" title="Submit the exam?" icon={Send} modal>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-ok-soft/70 px-2 py-3">
              <p className="font-display text-2xl font-semibold text-ok">{counts.answered}</p>
              <p className="text-[11px] font-medium text-ok">Answered</p>
            </div>
            <div className="rounded-xl bg-sand px-2 py-3">
              <p className="font-display text-2xl font-semibold text-ink">{counts.total - counts.answered}</p>
              <p className="text-[11px] font-medium text-ink-soft">Not answered</p>
            </div>
            <div className="rounded-xl bg-signal-soft/70 px-2 py-3">
              <p className="font-display text-2xl font-semibold text-signal-deep">{counts.marked}</p>
              <p className="text-[11px] font-medium text-signal-deep">Marked</p>
            </div>
          </div>
          <p className="mt-4 text-sm text-ink-soft">
            {counts.answered} of {counts.total} answered{counts.total - counts.answered > 0 && `, ${counts.total - counts.answered} not answered`}
            {counts.marked > 0 && `, ${counts.marked} marked for review`}. You cannot change answers after submitting.
          </p>
          <div className="mt-5 flex gap-2">
            <button className="btn-primary btn-lg flex-1" onClick={() => finish('candidate')}>
              Yes, submit
            </button>
            <button className="btn-ghost btn-lg flex-1" onClick={() => setConfirm(false)}>
              Keep going
            </button>
          </div>
        </Overlay>
      )}
      {finishing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4 backdrop-blur-sm" role="alertdialog" aria-live="assertive">
          <div className="flex items-center gap-3 rounded-2xl bg-card px-6 py-5 font-semibold shadow-lift">
            <Spinner className="h-5 w-5 text-teal" />
            {finishing}
          </div>
        </div>
      )}
    </div>
  );
}

/** A centred dialog over the exam. alert/danger ones use role="alertdialog". */
function Overlay({ id, title, icon: Icon, children, tone = 'plain', alert = false, modal = false }: { id: string; title: string; icon: LucideIcon; children: ReactNode; tone?: 'plain' | 'danger'; alert?: boolean; modal?: boolean }) {
  const role = modal ? 'dialog' : alert || tone === 'danger' ? 'alertdialog' : 'dialog';
  return (
    <div className={`fixed inset-0 z-40 flex items-center justify-center p-4 backdrop-blur-sm ${tone === 'danger' ? 'bg-ink/80' : 'bg-ink/60'}`} role={role} aria-modal="true" aria-labelledby={id}>
      <div className="w-full max-w-md animate-fade-up rounded-3xl border border-rule/80 bg-card p-7 shadow-lift">
        <span aria-hidden className={`flex h-12 w-12 items-center justify-center rounded-2xl ${tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-teal-soft text-teal'}`}>
          <Icon className="h-6 w-6" />
        </span>
        <h2 id={id} className="mt-4 text-xl font-semibold">
          {title}
        </h2>
        <div className="mt-2">{children}</div>
      </div>
    </div>
  );
}

function AnswerInput({ item, response, onChange, attemptId }: { item: DeliveredItem; response: unknown; onChange: (r: unknown) => void; attemptId: string }) {
  if (item.kind === 'mcq_single' || item.kind === 'mcq_multi') {
    const chosen = Array.isArray(response) ? (response as string[]) : [];
    return (
      <fieldset className="space-y-2.5">
        <legend className="sr-only">Options</legend>
        {item.multi && <p className="mb-1 text-xs font-medium text-signal-deep">More than one option can be right.</p>}
        {item.options.map((o, i) => {
          const on = chosen.includes(o.id);
          return (
            <label
              key={o.id}
              className={`group relative flex cursor-pointer items-center gap-3.5 rounded-xl border px-4 py-3.5 text-[15px] transition ${on ? 'border-teal bg-teal-tint shadow-[0_0_0_3px_rgba(11,79,74,0.08)]' : 'border-rule/90 bg-card hover:border-teal/40 hover:bg-paper'}`}
            >
              <input
                type={item.multi ? 'checkbox' : 'radio'}
                name={`q-${item.item_id}`}
                /* Covers the whole row (invisible), so a click anywhere selects it and keyboard focus still works. */
                className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                checked={on}
                onChange={(e) => onChange(item.multi ? (e.target.checked ? [...chosen, o.id] : chosen.filter((x) => x !== o.id)) : [o.id])}
              />
              <span
                aria-hidden
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-semibold transition peer-focus-visible:ring-2 peer-focus-visible:ring-signal ${on ? 'bg-teal text-white' : 'bg-sand text-ink-soft group-hover:bg-teal-soft group-hover:text-teal'}`}
              >
                {String.fromCharCode(65 + i)}
              </span>
              <span className={`flex-1 whitespace-pre-line leading-relaxed ${on ? 'font-medium text-teal-deep' : 'text-ink'}`}>{o.text}</span>
              {on && <CheckCircle2 aria-hidden className="h-5 w-5 shrink-0 text-teal" />}
            </label>
          );
        })}
      </fieldset>
    );
  }
  if (item.kind === 'numeric' || item.kind === 'fill') {
    return (
      <label className="block">
        <span className="label">Your answer</span>
        <input className="input max-w-sm" inputMode={item.kind === 'numeric' ? 'decimal' : 'text'} value={typeof response === 'string' ? response : ''} onChange={(e) => onChange(e.target.value)} />
      </label>
    );
  }
  if (item.kind === 'coding' && item.coding) return <CodeAnswer item={item} response={response as { lang?: string; code?: string } | undefined} onChange={onChange} attemptId={attemptId} />;
  if (item.kind === 'sql' && item.sql) return <SqlAnswer item={item} response={response as { query?: string } | undefined} onChange={onChange} attemptId={attemptId} />;
  if (item.kind === 'subjective') return <WrittenAnswer item={item} response={response} onChange={onChange} />;
  if (item.kind === 'file') return <FileUpload item={item} response={response} onChange={onChange} attemptId={attemptId} />;
  if (item.kind === 'audio') return <AudioRecorder item={item} response={response} onChange={onChange} attemptId={attemptId} />;
  if (item.kind === 'typing' && item.typing) return <TypingTest item={item} response={response} onChange={onChange} />;
  return null;
}

// Run results come in a few shapes (coding tests / SQL rows / errors).
type Any = any;

function useRun(attemptId: string) {
  const [run, setRun] = useState<{ status: string; result: Any } | null>(null);
  const [err, setErr] = useState('');
  const go = async (body: Record<string, unknown>) => {
    setErr('');
    setRun({ status: 'queued', result: null });
    try {
      const r = await api<{ runId: string; queuePosition: number }>(`/candidate/attempts/${attemptId}/runs`, { body });
      for (let i = 0; i < 60; i++) {
        await new Promise((res) => setTimeout(res, 1500));
        const s = await api<{ status: string; result: Any }>(`/candidate/attempts/${attemptId}/runs/${r.runId}`);
        setRun(s);
        if (s.status === 'done' || s.status === 'error') return;
      }
    } catch (e) {
      setErr(errText(e));
      setRun(null);
    }
  };
  return { run, err, go, busy: run?.status === 'queued' || run?.status === 'running' };
}

function CodeAnswer({ item, response, onChange, attemptId }: { item: DeliveredItem; response: { lang?: string; code?: string } | undefined; onChange: (r: unknown) => void; attemptId: string }) {
  const c = item.coding!;
  const lang = response?.lang && c.languages.includes(response.lang) ? response.lang : c.languages[0];
  const code = response?.code ?? c.starter[lang] ?? '';
  const { run, err, go, busy } = useRun(attemptId);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label>
          <span className="label">Language</span>
          <select className="input" value={lang} onChange={(e) => onChange({ lang: e.target.value, code: response?.code ?? c.starter[e.target.value] ?? '' })}>
            {c.languages.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <p className="text-xs text-ink-soft">Time limit {c.time_limit_ms / 1000}s per test. Your code is graded on hidden tests after you submit.</p>
      </div>
      <textarea
        className="input min-h-72 bg-[#FFFDF9] font-mono text-sm leading-relaxed"
        spellCheck={false}
        aria-label="Your code"
        value={code}
        onChange={(e) => onChange({ lang, code: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Tab') {
            e.preventDefault();
            const t = e.currentTarget;
            const v = t.value.slice(0, t.selectionStart) + '    ' + t.value.slice(t.selectionEnd);
            const pos = t.selectionStart + 4;
            onChange({ lang, code: v });
            requestAnimationFrame(() => t.setSelectionRange(pos, pos));
          }
        }}
      />
      <div>
        <p className="label">Sample tests</p>
        {c.samples.map((t, i) => (
          <div key={i} className="mb-2 grid gap-2 text-xs sm:grid-cols-2">
            <pre className="overflow-x-auto rounded-lg border border-rule/70 bg-sand/50 p-3 font-mono">Input:{'\n'}{t.input}</pre>
            <pre className="overflow-x-auto rounded-lg border border-rule/70 bg-sand/50 p-3 font-mono">Expected:{'\n'}{t.output}</pre>
          </div>
        ))}
      </div>
      <button className="btn-ghost" disabled={busy || !code.trim()} onClick={() => go({ itemId: item.item_id, lang, code })}>
        {busy ? 'Running…' : 'Run sample tests'}
      </button>
      {err && <Notice kind="warn">{err}</Notice>}
      {run?.status === 'done' && run.result?.tests && (
        <div className="space-y-2 text-sm">
          <p className="font-semibold">
            {run.result.passed} of {run.result.total} sample tests passed
          </p>
          {run.result.tests.map((t: Any, i: number) => (
            <details key={i} className="rounded-xl border border-rule/80 bg-card p-3">
              <summary className={t.pass ? 'text-ok' : 'text-danger'}>
                Test {i + 1}: {t.pass ? 'passed' : t.status === 'ok' ? 'wrong output' : t.status.replace('_', ' ')}
              </summary>
              <pre className="mt-2 overflow-x-auto font-mono text-xs">{t.stdout || t.stderr}</pre>
            </details>
          ))}
        </div>
      )}
      {(run?.status === 'error' || (run?.status === 'done' && run.result?.error)) && <Notice kind="warn">{run.result?.error || run.result?.tests?.[0]?.stderr || 'The code runner is not available right now. Your code is saved and will be graded after you submit.'}</Notice>}
    </div>
  );
}

function SqlAnswer({ item, response, onChange, attemptId }: { item: DeliveredItem; response: { query?: string } | undefined; onChange: (r: unknown) => void; attemptId: string }) {
  const query = response?.query ?? '';
  const { run, err, go, busy } = useRun(attemptId);
  return (
    <div className="space-y-3">
      <details className="text-sm">
        <summary className="cursor-pointer font-semibold">Tables and data</summary>
        <pre className="mt-2 overflow-x-auto rounded-lg border border-rule/70 bg-sand/50 p-3 font-mono text-xs">{item.sql!.setup}</pre>
      </details>
      <textarea className="input min-h-40 font-mono text-sm" spellCheck={false} aria-label="Your SQL query" value={query} onChange={(e) => onChange({ query: e.target.value })} placeholder="SELECT …" />
      <button className="btn-ghost" disabled={busy || !query.trim()} onClick={() => go({ itemId: item.item_id, code: query })}>
        {busy ? 'Running…' : 'Run query'}
      </button>
      {err && <Notice kind="warn">{err}</Notice>}
      {run?.status === 'done' && run.result?.error && <Notice kind="warn">{run.result.error}</Notice>}
      {run?.status === 'done' && run.result?.columns && (
        <div className="table-wrap">
          <table className="table font-mono text-xs">
            <thead>
              <tr>
                {run.result.columns.map((c: string) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {run.result.rows.map((r: unknown[], i: number) => (
                <tr key={i}>
                  {r.map((v, j) => (
                    <td key={j}>{String(v)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-4 py-2 text-xs text-ink-soft">{run.result.total_rows} row(s)</p>
        </div>
      )}
    </div>
  );
}

/**
 * A faint, tiled Exam ID + time over the questions (plan §7.2/7.3): a photo of
 * the screen posted anywhere shows whose exam it was. It does not block clicks.
 */
function Watermark({ text }: { text: string }) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-10 select-none overflow-hidden" data-watermark>
      <div className="absolute -inset-1/2 flex rotate-[-24deg] flex-wrap content-start gap-x-24 gap-y-20 opacity-[0.07]">
        {Array.from({ length: 120 }, (_, i) => (
          <span key={i} className="whitespace-nowrap font-mono text-sm font-semibold text-ink">
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function RunPage() {
  return <Runner />;
}

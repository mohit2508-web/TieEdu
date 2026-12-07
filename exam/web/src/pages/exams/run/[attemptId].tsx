import Head from 'next/head';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CameraPreview } from '@/components/L2Setup';
import ProctorMessages from '@/components/ProctorMessages';
import { AudioRecorder, FileUpload, WrittenAnswer } from '@/components/MarkedAnswer';
import TypingTest from '@/components/TypingTest';
import { useLive } from '@/lib/live';
import { Notice, Wordmark } from '@/components/ui';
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
  if (!paper || !sync.current) return <p className="p-8 text-sm text-ink-soft">Opening your paper…</p>;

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

  return (
    <div className="min-h-screen bg-paper">
      <Head>
        <title>{paper.title} · TiEEdu Exam</title>
      </Head>
      <header className="sticky top-0 z-20 border-b border-rule bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2">
          <div className="min-w-0">
            <Wordmark small />
            <p className="truncate text-xs text-ink-soft">{paper.title}</p>
          </div>
          <p className={`text-xs ${syncState === 'offline' ? 'font-semibold text-danger' : 'text-ink-soft'}`} role="status">
            {SYNC_TEXT[syncState]}
          </p>
          {section && (
            <div className={`rounded-lg px-3 py-1 text-center ${sectionLeft < 2 * 60_000 ? 'bg-danger-soft text-danger' : 'bg-signal-soft text-ink'}`} aria-label="Time left in this section" data-testid="section-clock">
              <p className="text-[10px] font-semibold uppercase tracking-wide">
                Section {section.index + 1} of {paper.sections.length}
              </p>
              <p className="font-mono text-lg font-bold">{paused ? 'Paused' : fmtClock(sectionLeft)}</p>
            </div>
          )}
          <div className={`rounded-lg px-3 py-1 font-mono text-xl font-bold ${remaining < 5 * 60_000 ? 'bg-danger-soft text-danger' : 'bg-teal-soft text-teal'}`} aria-label="Time left">
            {paused ? 'Paused' : fmtClock(remaining)}
          </div>
          {section && !section.last && (
            <button className="btn-ghost" onClick={() => setConfirmNext(true)} disabled={!!finishing || moving}>
              Finish this section
            </button>
          )}
          <button className="btn-primary" onClick={() => setConfirm(true)} disabled={!!finishing}>
            Submit
          </button>
        </div>
        {level !== 'L0' && strikes.n > 0 && (
          <div className="bg-danger-soft px-4 py-1 text-center text-xs font-semibold text-danger">
            Warning {strikes.n} of {strikes.limit}. At {strikes.limit} the exam is submitted automatically.
          </div>
        )}
      </header>

      <div className="mx-auto grid max-w-6xl gap-4 px-4 py-4 md:grid-cols-[220px_1fr]">
        <nav aria-label="Questions" className="card order-2 h-fit p-3 md:order-1">
          {paper.sections.map((sec, si) => (
            <div key={sec.key} className="mb-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">
                {sec.title}
                {section && si < section.index && ' · finished'}
                {section && si > section.index && ' · not started'}
              </p>
              {section && si !== section.index ? null : (
              <div className="grid grid-cols-5 gap-1.5">
                {sec.items.map((it) => {
                  const i = items.findIndex((x) => x.item_id === it.item_id);
                  const a = s.get(it.item_id);
                  const cls = i === idx ? 'ring-2 ring-signal' : '';
                  const fill = a?.marked ? 'bg-signal-soft border-signal' : answered(it) ? 'bg-teal text-white border-teal' : 'bg-card border-rule';
                  return (
                    <button key={it.item_id} onClick={() => setIdx(i)} className={`h-9 rounded-md border text-sm font-semibold ${fill} ${cls}`} aria-label={`Question ${it.no}${answered(it) ? ', answered' : ''}${a?.marked ? ', marked' : ''}`} aria-current={i === idx ? 'true' : undefined}>
                      {it.no}
                    </button>
                  );
                })}
              </div>
              )}
            </div>
          ))}
          <p className="mt-2 text-xs text-ink-soft">
            {counts.answered}/{counts.total} answered · {counts.marked} marked
          </p>
        </nav>

        <main className="order-1 space-y-4 md:order-2">
          {error && <Notice kind="error">{error}</Notice>}
          {item.passage_id && paper.passages[item.passage_id] && (
            <details className="card text-sm" open>
              <summary className="cursor-pointer font-semibold">{paper.passages[item.passage_id].title}</summary>
              <p className="mt-2 whitespace-pre-line leading-relaxed">{paper.passages[item.passage_id].body}</p>
            </details>
          )}
          <article className="card space-y-4" aria-labelledby="q-title">
            <p id="q-title" className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
              {item.section} · Question {item.no} of {counts.total}
            </p>
            <p className="whitespace-pre-line text-base leading-relaxed">{item.stem}</p>
            <AnswerInput key={item.item_id} item={item} response={ans?.response} onChange={(r) => put(r)} attemptId={aid} />
          </article>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button className="btn-ghost" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>
                Previous
              </button>
              <button className="btn-ghost" disabled={idx === items.length - 1} onClick={() => setIdx(idx + 1)}>
                Next
              </button>
            </div>
            <div className="flex gap-2">
              <button className="btn-ghost" onClick={() => put(ans?.response ?? null, !(ans?.marked ?? false))} aria-pressed={!!ans?.marked}>
                {ans?.marked ? 'Unmark' : 'Mark for review'}
              </button>
              <button className="btn-ghost" onClick={() => put(null)}>
                Clear answer
              </button>
            </div>
          </div>
        </main>
      </div>

      {level !== 'L0' && !fullscreen && !finishing && !l2Paused && !paused && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/80 p-4" role="alertdialog" aria-modal="true" aria-labelledby="fs-title">
          <div className="card max-w-md space-y-3 text-center">
            <h2 id="fs-title" className="text-lg font-bold">Return to full screen</h2>
            <p className="text-sm text-ink-soft">This exam runs in full screen. Leaving it was recorded as a warning. Your timer is still running.</p>
            <button className="btn-primary w-full" onClick={enterFullscreen}>
              Back to full screen
            </button>
          </div>
        </div>
      )}
      {l2Active && (
        <div className="fixed bottom-3 left-3 z-30 w-32 overflow-hidden rounded-lg border border-rule bg-card shadow" aria-label="Proctoring">
          <CameraPreview className="h-24 w-32 rounded-none" />
          <p className="px-2 py-1 text-[10px] leading-tight text-ink-soft" role="status">
            {pr.ai === 'on' ? '● Proctoring on' : pr.ai === 'loading' ? 'Starting checks…' : pr.ai === 'unavailable' ? 'Pictures only (face check could not load)' : ''}
          </p>
        </div>
      )}
      {examId && <Watermark text={`${examId} · ${new Date(Date.now() + offset).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}`} />}
      {!finishing && <ProctorMessages messages={live.messages} sendHelp={live.sendHelp} />}
      {confirmNext && section && !finishing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/70 p-4" role="alertdialog" aria-modal="true" aria-labelledby="next-title">
          <div className="card max-w-md space-y-3">
            <h2 id="next-title" className="text-lg font-bold">Finish this section?</h2>
            <p className="text-sm text-ink-soft">
              You cannot come back to {paper.sections[section.index].title}. Its answers are saved and locked. The next section starts now with its own time.
            </p>
            <div className="flex gap-2">
              <button className="btn-primary" onClick={moveOn} disabled={moving}>
                {moving ? 'Moving on…' : 'Yes, start the next section'}
              </button>
              <button className="btn-ghost" onClick={() => setConfirmNext(false)}>
                Stay here
              </button>
            </div>
          </div>
        </div>
      )}
      {paused && !finishing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/90 p-4" role="alertdialog" aria-modal="true" aria-labelledby="pause-title">
          <div className="w-full max-w-md space-y-3">
            <div className="card space-y-2 text-center">
              <h2 id="pause-title" className="text-lg font-bold">
                {paused.onHold ? 'Your exam is on hold' : 'Your exam is paused by the proctor'}
              </h2>
              {paused.reason && <p className="text-sm">{paused.reason}</p>}
              <p className="text-sm text-ink-soft">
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
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/85 p-4" role="alertdialog" aria-modal="true" aria-labelledby="l2-title">
          <div className="card max-w-md space-y-3 text-center">
            <h2 id="l2-title" className="text-lg font-bold">Turn proctoring back on</h2>
            <p className="text-sm text-ink-soft">Your camera, microphone and entire-screen share must stay on during this exam. This was recorded for the reviewer. Your timer is still running.</p>
            {(!pr.cameraOn || !pr.micOn) && (
              <button className="btn-primary w-full" onClick={() => turnBackOn('camera')}>
                Turn camera and microphone on
              </button>
            )}
            {pr.cameraOn && pr.micOn && !pr.screenOn && (
              <button className="btn-primary w-full" onClick={() => turnBackOn('screen')}>
                Share entire screen
              </button>
            )}
            {reshare && <Notice kind="error">{reshare}</Notice>}
          </div>
        </div>
      )}
      {warning && fullscreen && !finishing && (
        <div className="fixed inset-x-0 bottom-4 z-30 mx-auto w-fit max-w-md rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger shadow" role="alert">
          {warning} This is recorded.{' '}
          <button className="ml-2 font-semibold underline" onClick={() => setWarning('')}>
            OK
          </button>
        </div>
      )}
      {confirm && !finishing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/60 p-4" role="dialog" aria-modal="true" aria-labelledby="submit-title">
          <div className="card max-w-md space-y-3">
            <h2 id="submit-title" className="text-lg font-bold">Submit the exam?</h2>
            <p className="text-sm">
              {counts.answered} of {counts.total} answered{counts.total - counts.answered > 0 && `, ${counts.total - counts.answered} not answered`}
              {counts.marked > 0 && `, ${counts.marked} marked for review`}. You cannot change answers after submitting.
            </p>
            <div className="flex gap-2">
              <button className="btn-primary flex-1" onClick={() => finish('candidate')}>
                Yes, submit
              </button>
              <button className="btn-ghost flex-1" onClick={() => setConfirm(false)}>
                Keep going
              </button>
            </div>
          </div>
        </div>
      )}
      {finishing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4" role="alertdialog" aria-live="assertive">
          <div className="card text-center font-semibold">{finishing}</div>
        </div>
      )}
    </div>
  );
}

function AnswerInput({ item, response, onChange, attemptId }: { item: DeliveredItem; response: unknown; onChange: (r: unknown) => void; attemptId: string }) {
  if (item.kind === 'mcq_single' || item.kind === 'mcq_multi') {
    const chosen = Array.isArray(response) ? (response as string[]) : [];
    return (
      <fieldset className="space-y-2">
        <legend className="sr-only">Options</legend>
        {item.options.map((o, i) => (
          <label key={o.id} className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-3 text-sm ${chosen.includes(o.id) ? 'border-teal bg-teal-soft' : 'border-rule hover:bg-paper'}`}>
            <input
              type={item.multi ? 'checkbox' : 'radio'}
              name={`q-${item.item_id}`}
              className="mt-0.5"
              checked={chosen.includes(o.id)}
              onChange={(e) => onChange(item.multi ? (e.target.checked ? [...chosen, o.id] : chosen.filter((x) => x !== o.id)) : [o.id])}
            />
            <span className="font-mono text-ink-soft">{String.fromCharCode(65 + i)}</span>
            <span className="whitespace-pre-line">{o.text}</span>
          </label>
        ))}
        {item.multi && <p className="text-xs text-ink-soft">More than one option can be right.</p>}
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
        className="input min-h-72 font-mono text-sm"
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
            <pre className="overflow-x-auto rounded bg-paper p-2 font-mono">Input:{'\n'}{t.input}</pre>
            <pre className="overflow-x-auto rounded bg-paper p-2 font-mono">Expected:{'\n'}{t.output}</pre>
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
            <details key={i} className="rounded border border-rule p-2">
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
        <pre className="mt-2 overflow-x-auto rounded bg-paper p-2 font-mono text-xs">{item.sql!.setup}</pre>
      </details>
      <textarea className="input min-h-40 font-mono text-sm" spellCheck={false} aria-label="Your SQL query" value={query} onChange={(e) => onChange({ query: e.target.value })} placeholder="SELECT …" />
      <button className="btn-ghost" disabled={busy || !query.trim()} onClick={() => go({ itemId: item.item_id, code: query })}>
        {busy ? 'Running…' : 'Run query'}
      </button>
      {err && <Notice kind="warn">{err}</Notice>}
      {run?.status === 'done' && run.result?.error && <Notice kind="warn">{run.result.error}</Notice>}
      {run?.status === 'done' && run.result?.columns && (
        <div className="overflow-x-auto">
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
          <p className="mt-1 text-xs text-ink-soft">{run.result.total_rows} row(s)</p>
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

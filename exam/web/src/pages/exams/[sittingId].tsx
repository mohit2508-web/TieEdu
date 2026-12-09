import { useRouter } from 'next/router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, DoorOpen, Minus, MonitorCheck, ScrollText, X } from 'lucide-react';
import CandidateShell from '@/components/CandidateShell';
import L2Setup from '@/components/L2Setup';
import SebPanel, { type SebStatus } from '@/components/SebPanel';
import { CandidateCentre } from '@/components/CentrePanel';
import { sebJsProof, sebTokenStore } from '@/lib/seb';
import ProctorMessages from '@/components/ProctorMessages';
import { useLive } from '@/lib/live';
import { Notice, PageHead, Skeleton, Spinner } from '@/components/ui';
import { api, errText, fmtDate, setSebHeader } from '@/lib/api';
import { clientChecks, fmtClock, keyStore, serverOffset, type ClientChecks } from '@/lib/exam';
import { proctor } from '@/lib/proctor';

interface Preload {
  blob: string;
  sitting: { title: string; mode: 'scheduled' | 'window'; level: 'L0' | 'L1' | 'L2' | 'L3' | 'L4'; opensAt: string; closesAt: string; minutes: number; strikeLimit: number; snapshotSeconds: number; requireSideCam: boolean; seb?: boolean };
  serverNow: string;
}

/**
 * The lobby: checks the device, shows the rules, downloads the paper
 * (encrypted) early, and starts at the right time. The key that opens the
 * paper only comes from the server at the start.
 */
function Lobby() {
  const router = useRouter();
  const sittingId = typeof router.query.sittingId === 'string' ? router.query.sittingId : '';
  const [attemptId, setAttemptId] = useState('');
  const [pre, setPre] = useState<Preload | null>(null);
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [checks, setChecks] = useState<ClientChecks | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [l2Ready, setL2Ready] = useState(false);
  const [sebSt, setSebSt] = useState<SebStatus | null>(null);
  const [checkedIn, setCheckedIn] = useState(false);
  const live = useLive(attemptId, !!attemptId, 10_000);
  const opened = useRef(false);

  const open = useCallback(async () => {
    if (!sittingId || opened.current) return;
    opened.current = true;
    try {
      const o = await api<{ attemptId: string; status: string }>(`/candidate/sittings/${sittingId}/open`, { body: {} });
      setAttemptId(o.attemptId);
      if (o.status === 'submitted') return router.replace(`/exams/receipt/${o.attemptId}`);
      if (o.status === 'in_progress') return router.replace(`/exams/run/${o.attemptId}`);
      const p = await api<Preload>(`/candidate/attempts/${o.attemptId}/paper`);
      setPre(p);
      setOffset(serverOffset(p.serverNow));
      try {
        sessionStorage.setItem(`exam:blob:${o.attemptId}`, p.blob);
      } catch {
        /* the runner downloads it again if needed */
      }
    } catch (e) {
      setError(errText(e));
      opened.current = false;
    }
  }, [sittingId, router]);

  useEffect(() => {
    open();
  }, [open]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    const c = () => setChecks(clientChecks());
    c();
    const t2 = setInterval(c, 2000);
    return () => {
      clearInterval(t);
      clearInterval(t2);
    };
  }, []);

  // L3: is this Safe Exam Browser with this exam's settings? (the server checks the keys)
  const sittingSeb = pre?.sitting.level === 'L3' || (pre?.sitting.level === 'L4' && !!pre?.sitting.seb);
  const checkSeb = useCallback(async () => {
    if (!sittingSeb) return;
    try {
      setSebSt(await api<SebStatus>(`/seb/${sittingId}/check`, { body: { seb: await sebJsProof() } }));
    } catch {
      setSebSt(null);
    }
  }, [sittingSeb, sittingId]);
  useEffect(() => {
    void checkSeb();
  }, [checkSeb]);

  if (error && !pre) return <Notice kind="error">{error}</Notice>;
  if (!pre || !checks) return <Skeleton lines={3} label="Getting your paper ready…" />;

  const s = pre.sitting;
  const serverNow = now + offset;
  const startsIn = new Date(s.opensAt).getTime() - serverNow;
  const l1 = s.level !== 'L0';
  const l2 = s.level === 'L2';
  const l4 = s.level === 'L4';
  // Safe Exam Browser: L3, or an L4 centre whose PCs use it
  const l3 = s.level === 'L3' || (l4 && !!s.seb);
  const problems: string[] = [];
  if (l1 && !l3 && !checks.chromium) problems.push('Use Google Chrome or Microsoft Edge on a laptop or desktop for this exam.');
  if (l1 && !l3 && checks.extendedScreen) problems.push('A second screen is connected. Disconnect it, or set your display to show on one screen only.');
  if (!navigator.onLine) problems.push('You are offline. Connect to the internet.');
  const canStart = startsIn <= 0 && agreed && problems.length === 0 && (!l2 || l2Ready) && (!l3 || !!sebSt?.ok) && (!l4 || checkedIn);

  const start = async () => {
    setBusy(true);
    setError('');
    try {
      if (l1 && !l3) await document.documentElement.requestFullscreen().catch(() => {});
      const c = { ...clientChecks(), ...(l2 ? proctor.clientFlags() : {}) };
      const r = await api<{ key: string; endsAt: string; sebToken?: string | null }>(`/candidate/attempts/${attemptId}/start`, { body: { client: c, seb: l3 ? await sebJsProof() : undefined } });
      keyStore.set(attemptId, r.key);
      if (r.sebToken) {
        sebTokenStore.set(attemptId, r.sebToken);
        setSebHeader(r.sebToken);
      }
      router.push(`/exams/run/${attemptId}`);
    } catch (e) {
      setError(errText(e));
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const levelLabel = l4 ? 'Test centre' : l3 ? 'Safe Exam Browser' : l2 ? 'Proctored (camera and screen)' : l1 ? 'Secure mode' : 'Practice mode';
  const steps: [string, boolean][] = [
    ['Device ready', problems.length === 0],
    ...(l4 ? ([['Checked in at the door', checkedIn]] as [string, boolean][]) : []),
    ...(l3 ? ([['Opened in Safe Exam Browser', !!sebSt?.ok]] as [string, boolean][]) : []),
    ...(l2 ? ([['Proctoring set up', l2Ready]] as [string, boolean][]) : []),
    ['Rules accepted', agreed],
    ['Start time reached', startsIn <= 0],
  ];
  const Dev = ({ ok, children }: { ok: boolean | null; children: ReactNode }) => (
    <li className="flex items-center gap-2.5">
      <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${ok === true ? 'bg-ok-soft text-ok' : ok === false ? 'bg-danger-soft text-danger' : 'bg-sand text-ink-faint'}`}>
        {ok === true ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : ok === false ? <X className="h-3.5 w-3.5" strokeWidth={3} /> : <Minus className="h-3.5 w-3.5" strokeWidth={3} />}
      </span>
      <span>{children}</span>
    </li>
  );

  return (
    <>
      <PageHead
        eyebrow="Exam lobby"
        title={s.title}
        sub={`${s.minutes} minutes · ${levelLabel} · ${s.mode === 'scheduled' ? `starts ${fmtDate(s.opensAt)}` : `open until ${fmtDate(s.closesAt)}`}`}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start">
        <div className="space-y-5">
          {error && <Notice kind="error">{error}</Notice>}
          <div className={`relative overflow-hidden rounded-2xl border p-6 text-center shadow-card ${startsIn > 0 ? 'border-rule/80 bg-card' : 'border-ok/25 bg-gradient-to-br from-ok-soft/80 to-card'}`}>
            {startsIn > 0 ? (
              <>
                <p className="text-sm font-medium text-ink-soft">The exam starts in</p>
                <p className="mt-1 font-mono text-5xl font-semibold tabular-nums tracking-tight text-teal" aria-live="polite">
                  {fmtClock(startsIn)}
                </p>
                <p className="mx-auto mt-3 max-w-md text-xs leading-relaxed text-ink-soft">Your paper is already downloaded and locked. It opens at the start time; stay on this page.</p>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-full bg-ok text-white shadow-card">
                  <DoorOpen className="h-5 w-5" />
                </span>
                <p className="text-lg font-semibold text-ok">The exam is open. You can start when ready.</p>
              </div>
            )}
          </div>

          <div className="card">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <MonitorCheck aria-hidden className="h-4 w-4 text-teal" /> Device check
            </h2>
            <ul className="mt-4 grid gap-2.5 text-sm sm:grid-cols-2">
              <Dev ok={checks.chromium}>Browser: {checks.browser}</Dev>
              <Dev ok={checks.extendedScreen === true ? false : checks.extendedScreen === false ? true : null}>
                {checks.extendedScreen === true ? 'Second screen detected' : checks.extendedScreen === false ? 'One screen' : 'Screen count cannot be checked in this browser'}
              </Dev>
              <Dev ok={navigator.onLine}>{navigator.onLine ? 'Online' : 'Offline'}</Dev>
              <Dev ok>Paper downloaded and encrypted</Dev>
            </ul>
            {problems.length > 0 && (
              <div className="mt-4">
                <Notice kind="warn">
                  <ul className="list-disc space-y-1 pl-4">
                    {problems.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </Notice>
              </div>
            )}
          </div>

          {live.messages.length > 0 && <ProctorMessages messages={live.messages} sendHelp={live.sendHelp} floating={false} />}

          {l4 && <CandidateCentre sittingId={sittingId} onCheckedIn={setCheckedIn} />}
          {l3 && sebSt && <SebPanel st={sebSt} onRecheck={checkSeb} />}
          {l2 && attemptId && <L2Setup attemptId={attemptId} requireSideCam={s.requireSideCam} onReady={setL2Ready} />}

          <div className="card text-sm">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <ScrollText aria-hidden className="h-4 w-4 text-teal" /> Rules
            </h2>
            <ul className="mt-4 space-y-3 leading-relaxed text-ink">
              {[
                'The timer runs on our server. Closing the tab or losing internet does not stop it.',
                'Every answer is saved as you go. If you lose internet, answers stay on this device and are sent when you are back online. Do not clear your browser data during the exam.',
                ...(l1 ? [`The exam runs in full screen. Leaving it, switching tabs or windows, or connecting a second screen counts as a warning. After ${s.strikeLimit} warnings the exam is submitted automatically.`, 'Copy, paste and right-click are turned off.'] : []),
                ...(l2
                  ? [`Your camera, microphone and entire screen stay on until you submit. A picture is taken about every ${s.snapshotSeconds} seconds. If your face is not seen, another person or a phone is seen, or there is talking, it is noted for a reviewer.`]
                  : []),
                ...(l2 && s.requireSideCam ? ['Keep your phone side camera on and connected for the whole exam.'] : []),
                'Every attempt is recorded. Any doubt is checked by a person before a decision.',
              ].map((t, i) => (
                <li key={i} className="flex gap-3">
                  <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-soft text-[11px] font-semibold text-teal">
                    {i + 1}
                  </span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
            <label className={`mt-5 flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${agreed ? 'border-teal/40 bg-teal-tint' : 'border-rule/80 bg-sand/40 hover:border-[#dcc9ad]'}`}>
              <input type="checkbox" className="mt-0.5 h-4 w-4" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span className="font-medium">I have read the rules and I will take this exam on my own.</span>
            </label>
          </div>
        </div>

        <aside className="lg:sticky lg:top-24">
          <div className="card">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-faint">Before you start</p>
            <ul className="mt-3 space-y-2.5 text-sm">
              {steps.map(([t, ok]) => (
                <li key={t} className="flex items-center gap-2.5">
                  <span aria-hidden className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${ok ? 'bg-ok text-white' : 'border-2 border-rule bg-card'}`}>
                    {ok && <Check className="h-3 w-3" strokeWidth={3.5} />}
                  </span>
                  <span className={ok ? 'text-ink' : 'text-ink-soft'}>{t}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-5 space-y-2 border-t border-rule/70 pt-4 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-soft">Duration</dt>
                <dd className="font-medium">{s.minutes} minutes</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-soft">Level</dt>
                <dd className="text-right font-medium">{levelLabel}</dd>
              </div>
              {l1 && (
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-soft">Warnings allowed</dt>
                  <dd className="font-medium">{s.strikeLimit}</dd>
                </div>
              )}
            </dl>
            <button className="btn-primary btn-lg mt-5 w-full" disabled={!canStart || busy} onClick={start}>
              {busy && <Spinner />}
              {busy ? 'Starting…' : startsIn > 0 ? 'Waiting for the start time' : l2 && !l2Ready ? 'Finish the proctoring set-up above' : l4 && !checkedIn ? 'Check in at the door first' : l3 && !sebSt?.ok ? 'Open this exam in Safe Exam Browser' : l3 ? 'Start the exam' : l1 ? 'Start in full screen' : 'Start the exam'}
            </button>
            <p className="mt-3 text-center text-xs text-ink-faint">Your answers are saved as you go.</p>
          </div>
        </aside>
      </div>
    </>
  );
}

export default function LobbyPage() {
  return <CandidateShell title="Exam lobby">{() => <Lobby />}</CandidateShell>;
}

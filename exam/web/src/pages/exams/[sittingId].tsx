import { useRouter } from 'next/router';
import { useCallback, useEffect, useRef, useState } from 'react';
import CandidateShell from '@/components/CandidateShell';
import L2Setup from '@/components/L2Setup';
import SebPanel, { type SebStatus } from '@/components/SebPanel';
import { CandidateCentre } from '@/components/CentrePanel';
import { sebJsProof, sebTokenStore } from '@/lib/seb';
import ProctorMessages from '@/components/ProctorMessages';
import { useLive } from '@/lib/live';
import { Notice, PageHead } from '@/components/ui';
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
  if (!pre || !checks) return <p className="text-sm text-ink-soft">Getting your paper ready…</p>;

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

  return (
    <>
      <PageHead title={s.title} sub={`${s.minutes} minutes · ${l4 ? 'Test centre' : l3 ? 'Safe Exam Browser' : l2 ? 'Proctored (camera and screen)' : l1 ? 'Secure mode' : 'Practice mode'} · ${s.mode === 'scheduled' ? `starts ${fmtDate(s.opensAt)}` : `open until ${fmtDate(s.closesAt)}`}`} />
      <div className="space-y-6">
        {error && <Notice kind="error">{error}</Notice>}
        <div className="card text-center">
          {startsIn > 0 ? (
            <>
              <p className="text-sm text-ink-soft">The exam starts in</p>
              <p className="mt-1 font-mono text-4xl font-bold text-teal" aria-live="polite">
                {fmtClock(startsIn)}
              </p>
              <p className="mt-2 text-xs text-ink-soft">Your paper is already downloaded and locked. It opens at the start time; stay on this page.</p>
            </>
          ) : (
            <p className="text-lg font-semibold text-ok">The exam is open. You can start when ready.</p>
          )}
        </div>

        <div className="card space-y-2">
          <h2 className="font-bold">Device check</h2>
          <ul className="space-y-1 text-sm">
            <li>{checks.chromium ? '✓' : '✗'} Browser: {checks.browser}</li>
            <li>{checks.extendedScreen === true ? '✗ Second screen detected' : checks.extendedScreen === false ? '✓ One screen' : '• Screen count cannot be checked in this browser'}</li>
            <li>{navigator.onLine ? '✓ Online' : '✗ Offline'}</li>
            <li>✓ Paper downloaded and encrypted</li>
          </ul>
          {problems.length > 0 && (
            <Notice kind="warn">
              <ul className="list-disc pl-5">
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </Notice>
          )}
        </div>

        {live.messages.length > 0 && <ProctorMessages messages={live.messages} sendHelp={live.sendHelp} floating={false} />}

        {l4 && <CandidateCentre sittingId={sittingId} onCheckedIn={setCheckedIn} />}
        {l3 && sebSt && <SebPanel st={sebSt} onRecheck={checkSeb} />}
        {l2 && attemptId && <L2Setup attemptId={attemptId} requireSideCam={s.requireSideCam} onReady={setL2Ready} />}

        <div className="card space-y-3 text-sm">
          <h2 className="font-bold">Rules</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>The timer runs on our server. Closing the tab or losing internet does not stop it.</li>
            <li>Every answer is saved as you go. If you lose internet, answers stay on this device and are sent when you are back online. Do not clear your browser data during the exam.</li>
            {l1 && <li>The exam runs in full screen. Leaving it, switching tabs or windows, or connecting a second screen counts as a warning. After {s.strikeLimit} warnings the exam is submitted automatically.</li>}
            {l1 && <li>Copy, paste and right-click are turned off.</li>}
            {l2 && <li>Your camera, microphone and entire screen stay on until you submit. A picture is taken about every {s.snapshotSeconds} seconds. If your face is not seen, another person or a phone is seen, or there is talking, it is noted for a reviewer.</li>}
            {l2 && s.requireSideCam && <li>Keep your phone side camera on and connected for the whole exam.</li>}
            <li>Every attempt is recorded. Any doubt is checked by a person before a decision.</li>
          </ul>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>I have read the rules and I will take this exam on my own.</span>
          </label>
        </div>

        <button className="btn-primary w-full py-3 text-base" disabled={!canStart || busy} onClick={start}>
          {busy ? 'Starting…' : startsIn > 0 ? 'Waiting for the start time' : l2 && !l2Ready ? 'Finish the proctoring set-up above' : l4 && !checkedIn ? 'Check in at the door first' : l3 && !sebSt?.ok ? 'Open this exam in Safe Exam Browser' : l3 ? 'Start the exam' : l1 ? 'Start in full screen' : 'Start the exam'}
        </button>
      </div>
    </>
  );
}

export default function LobbyPage() {
  return <CandidateShell title="Exam lobby">{() => <Lobby />}</CandidateShell>;
}

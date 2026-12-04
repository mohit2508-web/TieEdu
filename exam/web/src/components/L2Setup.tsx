import QRCode from 'qrcode';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Notice } from '@/components/ui';
import { api, errText } from '@/lib/api';
import { proctor, useProctor } from '@/lib/proctor';

interface Readiness { consent: boolean; idCard: boolean; selfie: boolean; roomScans: number; sideCam: { required: boolean; paired: boolean; live: boolean } }
const ROOM_SCAN_MIN = 4;

/** The candidate's own camera, live. */
export function CameraPreview({ className = '', label = 'Your camera' }: { className?: string; label?: string }) {
  const p = useProctor();
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== p.camera) ref.current.srcObject = p.camera;
  }, [p.camera]);
  return <video ref={ref} muted playsInline autoPlay aria-label={label} className={`-scale-x-100 rounded-lg bg-ink object-cover ${className}`} />;
}

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <section className={`card space-y-3 ${done ? 'border-ok' : ''}`} aria-labelledby={`l2-step-${n}`}>
      <h3 id={`l2-step-${n}`} className="flex items-center gap-2 font-bold">
        <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${done ? 'bg-ok text-white' : 'bg-rule text-ink'}`} aria-hidden="true">
          {done ? '✓' : n}
        </span>
        {title}
        {done && <span className="sr-only">(done)</span>}
      </h3>
      {children}
    </section>
  );
}

/**
 * L2 set-up in the lobby (plan §7.3): notice → camera and microphone → ID card
 * → selfie → room scan → entire-screen share → phone side camera (if asked).
 * The server checks the same list again before it starts the exam.
 */
export default function L2Setup({ attemptId, requireSideCam, onReady }: { attemptId: string; requireSideCam: boolean; onReady: (ready: boolean) => void }) {
  const p = useProctor();
  const [r, setR] = useState<Readiness | null>(null);
  const [consent, setConsent] = useState<{ version: string; text: string; hash: string } | null>(null);
  const [read, setRead] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState<Record<string, string>>({});
  const [room, setRoom] = useState<{ taking: boolean; left: number }>({ taking: false, left: 0 });
  const [side, setSide] = useState<{ url: string; qr: string } | null>(null);

  const refresh = useCallback(async () => {
    const st = await api<{ proctoring: { readiness: Readiness } | null }>(`/candidate/attempts/${attemptId}/state`);
    if (st.proctoring) setR(st.proctoring.readiness);
  }, [attemptId]);

  useEffect(() => {
    proctor.bind(attemptId);
    void refresh().catch(() => {});
    void api<{ version: string; text: string; hash: string }>('/candidate/proctoring/consent').then(setConsent).catch(() => {});
  }, [attemptId, refresh]);

  // The phone pairs on its own: check for it every few seconds.
  useEffect(() => {
    if (!requireSideCam) return;
    const t = setInterval(() => void refresh().catch(() => {}), 5000);
    return () => clearInterval(t);
  }, [requireSideCam, refresh]);

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setErr((e) => ({ ...e, [key]: '' }));
    try {
      await fn();
      await refresh();
    } catch (e) {
      setErr((x) => ({ ...x, [key]: errText(e) }));
    } finally {
      setBusy('');
    }
  };

  const camOk = p.cameraOn && p.micOn;
  const done = {
    consent: !!r?.consent,
    camera: camOk,
    id: !!r?.idCard,
    selfie: !!r?.selfie,
    room: (r?.roomScans ?? 0) >= ROOM_SCAN_MIN,
    screen: p.screenOn,
    side: !requireSideCam || !!r?.sideCam.live,
  };
  const ready = Object.values(done).every(Boolean);
  useEffect(() => onReady(ready), [ready, onReady]);

  const picture = async (kind: 'id_card' | 'selfie', maxW: number, maxBytes: number) => {
    const b = await proctor.cameraPicture(maxW, maxBytes);
    if (!b) throw new Error('The camera is not showing a picture yet. Wait a second and try again.');
    await proctor.upload(kind, b);
  };

  const scanRoom = async () => {
    const need = Math.max(1, ROOM_SCAN_MIN - (r?.roomScans ?? 0));
    for (let i = 0; i < need; i++) {
      setRoom({ taking: true, left: need - i });
      await new Promise((res) => setTimeout(res, 2500));
      const b = await proctor.cameraPicture(640, 390_000);
      if (b) await proctor.upload('room', b);
    }
    setRoom({ taking: false, left: 0 });
  };

  const pairPhone = async () => {
    const s = await api<{ url: string }>(`/candidate/attempts/${attemptId}/side-cam`, { body: {} });
    setSide({ url: s.url, qr: await QRCode.toDataURL(s.url, { margin: 1, width: 220 }) });
  };

  const E = ({ k }: { k: string }) => (err[k] ? <Notice kind="error">{err[k]}</Notice> : null);
  let n = 0;

  return (
    <div className="space-y-4" aria-label="Proctoring set-up">
      <h2 className="text-lg font-bold">Set up proctoring</h2>
      <p className="text-sm text-ink-soft">This exam uses your camera, microphone and screen. Finish every step below; the exam cannot start until they are all done.</p>

      <Step n={++n} title="Read the proctoring notice" done={done.consent}>
        {consent ? (
          <>
            <div className="max-h-56 overflow-y-auto whitespace-pre-line rounded-lg border border-rule bg-paper p-3 text-sm leading-relaxed" tabIndex={0} aria-label="Proctoring notice">
              {consent.text}
            </div>
            {!done.consent && (
              <>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={read} onChange={(e) => setRead(e.target.checked)} />
                  <span>I have read this notice and I agree to be proctored for this exam.</span>
                </label>
                <button className="btn-primary" disabled={!read || busy === 'consent'} onClick={() => run('consent', () => api(`/candidate/attempts/${attemptId}/consent`, { body: { version: consent.version, hash: consent.hash } }))}>
                  {busy === 'consent' ? 'Saving…' : 'I agree'}
                </button>
              </>
            )}
          </>
        ) : (
          <p className="text-sm text-ink-soft">Loading the notice…</p>
        )}
        <E k="consent" />
      </Step>

      <Step n={++n} title="Turn on your camera and microphone" done={done.camera}>
        <div className="flex flex-wrap items-start gap-4">
          <CameraPreview className="h-36 w-48" />
          <div className="space-y-2 text-sm">
            <p>Sit facing the camera in good light. Your whole face should be in view.</p>
            {!camOk && (
              <button className="btn-primary" disabled={!done.consent || busy === 'camera'} onClick={() => run('camera', () => proctor.startCamera())}>
                {busy === 'camera' ? 'Starting…' : 'Turn on camera and microphone'}
              </button>
            )}
            {camOk && <p className="text-ok">✓ Camera and microphone are on.</p>}
          </div>
        </div>
        <E k="camera" />
      </Step>

      <Step n={++n} title="Show your ID card" done={done.id}>
        <p className="text-sm">Hold your college ID, Aadhaar or another photo ID up to the camera, photo side facing it, close enough to read. Then take the picture.</p>
        <button className={done.id ? 'btn-ghost' : 'btn-primary'} disabled={!camOk || !done.consent || busy === 'id'} onClick={() => run('id', () => picture('id_card', 1280, 590_000))}>
          {busy === 'id' ? 'Uploading…' : done.id ? 'Take it again' : 'Take ID picture'}
        </button>
        <E k="id" />
      </Step>

      <Step n={++n} title="Take a selfie" done={done.selfie}>
        <p className="text-sm">Put the ID card away and look straight at the camera. A reviewer compares this with your ID and the pictures taken during the exam.</p>
        <button className={done.selfie ? 'btn-ghost' : 'btn-primary'} disabled={!camOk || !done.consent || busy === 'selfie'} onClick={() => run('selfie', () => picture('selfie', 960, 390_000))}>
          {busy === 'selfie' ? 'Uploading…' : done.selfie ? 'Take it again' : 'Take selfie'}
        </button>
        <E k="selfie" />
      </Step>

      <Step n={++n} title="Scan your room" done={done.room}>
        <p className="text-sm">
          Slowly turn your laptop (or camera) around the room: the desk, the walls and behind the screen. We take {ROOM_SCAN_MIN} pictures, one every few seconds.
        </p>
        {room.taking ? (
          <p className="font-semibold text-teal" aria-live="polite">
            Keep turning… {room.left} picture{room.left === 1 ? '' : 's'} left
          </p>
        ) : (
          !done.room && (
            <button className="btn-primary" disabled={!camOk || !done.consent || !!busy} onClick={() => run('room', scanRoom)}>
              Start room scan
            </button>
          )
        )}
        {done.room && <p className="text-sm text-ok">✓ {r?.roomScans} pictures taken.</p>}
        <E k="room" />
      </Step>

      <Step n={++n} title="Share your entire screen" done={done.screen}>
        <p className="text-sm">
          Click the button and choose <strong>Entire screen</strong> (not a window or a tab). Keep sharing until you submit; if it stops, the exam pauses until you share again.
        </p>
        {!done.screen && (
          <button className="btn-primary" disabled={!done.consent || busy === 'screen'} onClick={() => run('screen', () => proctor.startScreen())}>
            {busy === 'screen' ? 'Choose a screen…' : 'Share entire screen'}
          </button>
        )}
        {done.screen && <p className="text-sm text-ok">✓ Your entire screen is shared.</p>}
        <E k="screen" />
      </Step>

      {requireSideCam && (
        <Step n={++n} title="Connect your phone as a side camera" done={done.side}>
          <p className="text-sm">
            Scan this code with your phone. Put the phone about 1 metre to your side so it shows you, your screen and your desk. Plug it into a charger and keep that page open during the exam.
          </p>
          {side ? (
            <div className="flex flex-wrap items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={side.qr} alt="QR code to open the side-camera page on your phone" className="h-44 w-44 rounded-lg border border-rule" />
              <div className="min-w-0 space-y-1 text-sm">
                <p>Or open this link on the phone:</p>
                <p className="break-all font-mono text-xs">{side.url}</p>
                <p aria-live="polite" className={r?.sideCam.live ? 'font-semibold text-ok' : 'text-ink-soft'}>
                  {r?.sideCam.live ? '✓ Your phone is connected.' : r?.sideCam.paired ? 'The phone was connected but has stopped. Open the page on it again.' : 'Waiting for your phone…'}
                </p>
              </div>
            </div>
          ) : (
            <button className="btn-primary" disabled={!done.consent || busy === 'side'} onClick={() => run('side', pairPhone)}>
              Show QR code
            </button>
          )}
          <E k="side" />
        </Step>
      )}
    </div>
  );
}

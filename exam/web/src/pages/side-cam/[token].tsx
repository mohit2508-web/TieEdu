import Head from 'next/head';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Notice, Wordmark } from '@/components/ui';
import { api, ApiError, errText } from '@/lib/api';
import { frameToJpeg, uploadPicture } from '@/lib/proctor';

type Phase = 'checking' | 'ready' | 'running' | 'over' | 'error';

/**
 * The phone side camera (plan §7.3). Opened from the QR code in the lobby;
 * no sign-in: the link itself is the secret, and a new QR code replaces it.
 * Takes a picture every ~20 s and keeps the pairing alive.
 */
export default function SideCamPage() {
  const router = useRouter();
  const token = typeof router.query.token === 'string' ? router.query.token : '';
  const [phase, setPhase] = useState<Phase>('checking');
  const [exam, setExam] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(0);
  const [lastAt, setLastAt] = useState<Date | null>(null);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const interval = useRef(20);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);

  const over = useCallback((e: unknown) => {
    if (e instanceof ApiError && (e.status === 409 || e.status === 404)) {
      setPhase(e.status === 409 ? 'over' : 'error');
      setError(e.message);
      stream.current?.getTracks().forEach((t) => t.stop());
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    if (!token) return;
    api<{ exam: string; status: string; intervalSeconds: number }>(`/side-cam/${token}/hello`, { body: {} })
      .then((h) => {
        setExam(h.exam);
        interval.current = h.intervalSeconds;
        setPhase('ready');
      })
      .catch((e) => {
        if (!over(e)) {
          setPhase('error');
          setError(errText(e));
        }
      });
  }, [token, over]);

  const startCamera = async (want = facing) => {
    setError('');
    try {
      stream.current?.getTracks().forEach((t) => t.stop());
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: want, width: { ideal: 960 }, height: { ideal: 720 } }, audio: false });
      stream.current = s;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play().catch(() => {});
      }
      setFacing(want);
      setPhase('running');
      // keep the phone screen on (where the browser allows it)
      await (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<unknown> } }).wakeLock?.request('screen').catch(() => {});
    } catch {
      setError('The camera could not start. Allow camera access for this page in your browser settings and try again.');
    }
  };

  // Pictures + heartbeat while running.
  useEffect(() => {
    if (phase !== 'running') return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const shoot = async () => {
      if (stop || !video.current) return;
      let ok = false;
      try {
        const b = await frameToJpeg(video.current, 640, 290_000, 0.75);
        if (b) {
          await uploadPicture(`/side-cam/${token}/media`, {}, (m) => `/side-cam/${token}/media/${m}/done`, b);
          setSent((n) => n + 1);
          setLastAt(new Date());
          ok = true;
        } else {
          await api(`/side-cam/${token}/hello`, { body: {} });
        }
      } catch (e) {
        if (over(e)) stop = true;
      }
      // Until a picture goes through (camera warming up, a dropped network), try again soon.
      if (!stop) timer = setTimeout(shoot, ok ? interval.current * 1000 : 3000);
    };
    timer = setTimeout(shoot, 1000);
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
    };
  }, [phase, token, over]);

  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);

  return (
    <div className="min-h-screen bg-paper p-4">
      <Head>
        <title>Side camera · TiEEdu Exam</title>
        <meta name="robots" content="noindex" />
      </Head>
      <div className="mx-auto max-w-md space-y-4">
        <Wordmark small />
        <h1 className="text-xl font-bold">Side camera</h1>
        {exam && <p className="text-sm text-ink-soft">For: {exam}</p>}
        {phase === 'checking' && <p className="text-sm text-ink-soft">Checking the link…</p>}
        {(phase === 'error' || phase === 'over') && <Notice kind={phase === 'over' ? 'info' : 'error'}>{error}</Notice>}
        {error && phase !== 'error' && phase !== 'over' && <Notice kind="error">{error}</Notice>}

        <video ref={video} muted playsInline autoPlay aria-label="What your phone camera sees" className={`w-full rounded-lg bg-ink ${phase === 'running' ? '' : 'hidden'}`} />

        {phase === 'ready' && (
          <div className="card space-y-3 text-sm">
            <ol className="list-decimal space-y-1 pl-5">
              <li>Put this phone about 1 metre to your side, a little behind you.</li>
              <li>It should show you, your computer screen and your desk.</li>
              <li>Plug it into a charger. Keep this page open and the screen on.</li>
            </ol>
            <button className="btn-primary w-full" onClick={() => startCamera()}>
              Start side camera
            </button>
          </div>
        )}

        {phase === 'running' && (
          <div className="card space-y-2 text-sm" role="status" aria-live="polite">
            <p className="font-semibold text-ok">● Connected. A picture is sent every {interval.current} seconds.</p>
            <p className="text-ink-soft">
              {sent} sent{lastAt ? `, last at ${lastAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : ''}. Go back to your computer; leave this phone where it is.
            </p>
            <button className="btn-ghost" onClick={() => startCamera(facing === 'environment' ? 'user' : 'environment')}>
              Switch camera
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

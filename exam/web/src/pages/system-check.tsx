import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Gauge, Globe, KeyRound, Lock, Maximize, MinusCircle, Monitor, MonitorSmartphone, Wifi, XCircle, type LucideIcon } from 'lucide-react';
import { PublicPage } from '@/components/PublicHeader';
import { Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { clientChecks, type ClientChecks } from '@/lib/exam';

interface Row { name: string; ok: boolean | null; detail: string }

/** Run days before the exam: browser, screens, full screen, clock, connection speed. */
export default function SystemCheck() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [fsOk, setFsOk] = useState<boolean | null>(null);

  useEffect(() => {
    (async () => {
      const c: ClientChecks = clientChecks();
      const out: Row[] = [
        { name: 'Browser', ok: c.chromium, detail: c.chromium ? `${c.browser}: supported.` : 'Use the latest Google Chrome or Microsoft Edge for secure-mode exams.' },
        { name: 'Screens', ok: c.extendedScreen === null ? null : !c.extendedScreen, detail: c.extendedScreen === null ? 'This browser cannot report extra screens; Chrome or Edge can.' : c.extendedScreen ? 'A second screen is connected. Disconnect it before the exam.' : 'One screen.' },
        { name: 'Screen size', ok: c.screen.w >= 1024, detail: `${c.screen.w} × ${c.screen.h}. ${c.screen.w >= 1024 ? 'Good.' : 'Use a laptop or desktop; phones are not allowed for secure-mode exams.'}` },
        { name: 'Secure connection', ok: window.isSecureContext, detail: window.isSecureContext ? 'Encrypted connection.' : 'Open the site over https.' },
        { name: 'Encryption support', ok: !!crypto?.subtle, detail: crypto?.subtle ? 'Your browser can unlock the paper at the start time.' : 'This browser cannot unlock papers. Update it.' },
      ];
      try {
        const t0 = performance.now();
        const r = await api<{ serverNow: string }>('/server-time');
        const rtt = performance.now() - t0;
        const drift = Math.abs(new Date(r.serverNow).getTime() + rtt / 2 - Date.now());
        out.push({ name: 'Connection', ok: rtt < 1500, detail: `Round trip ${Math.round(rtt)} ms. ${rtt < 1500 ? 'Good.' : 'Slow; use a better connection on exam day.'}` });
        out.push({ name: 'Clock', ok: true, detail: drift > 60_000 ? `Your device clock is ${Math.round(drift / 1000)} s off. That is fine: the exam timer uses our server's clock.` : 'In sync.' });
      } catch {
        out.push({ name: 'Connection', ok: false, detail: 'Could not reach TiEEdu Exam. Check your internet.' });
      }
      setRows(out);
    })();
  }, []);

  const tryFullscreen = async () => {
    try {
      await document.documentElement.requestFullscreen();
      setFsOk(true);
      setTimeout(() => document.exitFullscreen().catch(() => {}), 1500);
    } catch {
      setFsOk(false);
    }
  };

  const bad = (rows || []).filter((r) => r.ok === false).length;
  const done = !!rows;
  const ICONS: Record<string, LucideIcon> = { Browser: Globe, Screens: MonitorSmartphone, 'Screen size': Monitor, 'Secure connection': Lock, 'Encryption support': KeyRound, Connection: Wifi, Clock };

  return (
    <PublicPage title="System check · TiEEdu Exam" width="max-w-4xl">
      <div className="mb-8 flex items-start gap-4">
        <span aria-hidden className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-soft text-teal sm:flex">
          <Gauge className="h-6 w-6" />
        </span>
        <div>
          <p className="eyebrow">Before your exam</p>
          <h1 className="mt-1 text-3xl font-semibold">System check</h1>
          <p className="mt-2 max-w-2xl text-ink-soft">Run this on the same device and network you will use for the exam, a day or two before.</p>
        </div>
      </div>

      <div
        role="status"
        className={`mb-6 flex items-center gap-4 rounded-2xl border p-5 ${!done ? 'border-rule/80 bg-card' : bad ? 'border-danger/25 bg-danger-soft/60' : 'border-ok/25 bg-ok-soft/60'}`}
      >
        <span aria-hidden className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${!done ? 'bg-sand text-ink-faint' : bad ? 'bg-danger text-white' : 'bg-ok text-white'}`}>
          {!done ? <Spinner className="h-5 w-5" /> : bad ? <XCircle className="h-6 w-6" /> : <CheckCircle2 className="h-6 w-6" />}
        </span>
        <div>
          <p className="font-semibold text-ink">{!done ? 'Checking your device…' : bad ? `Fix ${bad} thing${bad === 1 ? '' : 's'} before your exam` : 'Your device is ready'}</p>
          <p className="text-sm text-ink-soft">{!done ? 'This takes a few seconds.' : bad ? 'Each item below says what to do.' : 'Everything we can check from here looks good.'}</p>
        </div>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2">
        {(rows || []).map((r) => {
          const Icon = ICONS[r.name] || Gauge;
          return (
            <li key={r.name} className="flex items-start gap-3.5 rounded-2xl border border-rule/80 bg-card p-4 shadow-card">
              <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${r.ok === true ? 'bg-ok-soft text-ok' : r.ok === false ? 'bg-danger-soft text-danger' : 'bg-sand text-ink-faint'}`}>
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">{r.name}</p>
                  <span aria-hidden className={r.ok === true ? 'text-ok' : r.ok === false ? 'text-danger' : 'text-ink-faint'}>
                    {r.ok === true ? <CheckCircle2 className="h-4 w-4" /> : r.ok === false ? <XCircle className="h-4 w-4" /> : <MinusCircle className="h-4 w-4" />}
                  </span>
                </div>
                <p className="mt-0.5 text-sm leading-relaxed text-ink-soft">{r.detail}</p>
              </div>
            </li>
          );
        })}
        {!rows && [0, 1, 2, 3].map((k) => <li key={k} className="skeleton h-[5.5rem]" />)}
      </ul>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="card">
          <div className="flex items-center gap-2">
            <Maximize aria-hidden className="h-4 w-4 text-teal" />
            <p className="font-semibold">Full screen</p>
          </div>
          <p className="mt-1.5 text-sm text-ink-soft">Secure-mode exams run in full screen. Try it now (it closes after a second).</p>
          <button className="btn-ghost mt-4" onClick={tryFullscreen}>
            Try full screen
          </button>
          {fsOk === true && <p className="mt-3 text-sm font-medium text-ok">Full screen works.</p>}
          {fsOk === false && <p className="mt-3 text-sm font-medium text-danger">Full screen was blocked. Allow it for this site in your browser settings.</p>}
        </div>
        <div className="panel">
          <p className="font-semibold">On exam day</p>
          <ul className="mt-3 space-y-2 text-sm text-ink-soft">
            {['Charge your laptop and keep the charger near.', 'Close other apps and browser tabs.', 'Sit somewhere quiet with steady internet.', 'Keep your ID card next to you.'].map((t) => (
              <li key={t} className="flex gap-2">
                <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-teal" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="mt-8 text-sm text-ink-soft">
        Signed in?{' '}
        <Link href="/exams" className="link">
          Back to my exams
        </Link>
      </p>
    </PublicPage>
  );
}

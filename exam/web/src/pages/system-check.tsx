import Head from 'next/head';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Wordmark } from '@/components/ui';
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

  return (
    <>
      <Head>
        <title>System check · TiEEdu Exam</title>
      </Head>
      <header className="border-b border-rule bg-card">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link href="/exams">
            <Wordmark small />
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-5 py-8">
        <h1 className="text-2xl font-bold">System check</h1>
        <p className="text-sm text-ink-soft">Run this on the same device and network you will use for the exam, a day or two before.</p>
        <div className="card p-0">
          <ul>
            {(rows || []).map((r) => (
              <li key={r.name} className="flex items-start gap-3 border-b border-rule/70 px-5 py-3 last:border-0">
                <span aria-hidden className={`mt-0.5 font-bold ${r.ok === true ? 'text-ok' : r.ok === false ? 'text-danger' : 'text-ink-soft'}`}>
                  {r.ok === true ? '✓' : r.ok === false ? '✗' : '•'}
                </span>
                <div>
                  <p className="font-semibold">{r.name}</p>
                  <p className="text-sm text-ink-soft">{r.detail}</p>
                </div>
              </li>
            ))}
            {!rows && <li className="px-5 py-3 text-sm text-ink-soft">Checking…</li>}
          </ul>
        </div>
        <div className="card space-y-2">
          <p className="font-semibold">Full screen</p>
          <p className="text-sm text-ink-soft">Secure-mode exams run in full screen. Try it now (it closes after a second).</p>
          <button className="btn-ghost" onClick={tryFullscreen}>
            Try full screen
          </button>
          {fsOk === true && <p className="text-sm text-ok">Full screen works.</p>}
          {fsOk === false && <p className="text-sm text-danger">Full screen was blocked. Allow it for this site in your browser settings.</p>}
        </div>
      </main>
    </>
  );
}

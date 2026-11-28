import React, { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { AiqShell, aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow, aiqInput } from '@/components/aiq/AiqUi';
import { AiqBanner } from '@/components/aiq/AiqBanner';
import { AIQ_HELP_CATEGORIES, AiqApiError, aiqHelp } from '@/lib/aiqApi';

/** Test-day help (AIQ_NEXT_LEVEL_PLAN.md §3.5): quick answers first, then a message to the AIQ team. */

const ANSWERS: [string, string][] = [
  ['My internet dropped during the test', 'Keep the test page open. Your answers are kept on your phone and are sent as soon as you are back online. If the page closed, open tieedu.in/aiq/test again: you continue from where you were and your clock kept running.'],
  ['The page closed or my phone restarted', 'Open tieedu.in/aiq/test on the same account. Your saved answers are there and you carry on. The 25-minute clock does not stop, so come back quickly.'],
  ['My test closed before I finished', 'Each question has 60 seconds and the whole test has 25 minutes; when either runs out, the test moves on or ends by itself. Everything you answered before that is saved.'],
  ['I cannot start the test', 'The test opens at 11:00 am IST and the last start is 1:35 pm. If it says starts are paused, wait a minute on the page and try again. Make sure you are signed in with the account you registered with.'],
  ['Will switching apps affect me?', 'Leaving the test page is recorded. A few switches will not change your score, but many may be reviewed. Opening this help page in a new tab counts as one.'],
  ['When are the results?', 'Results are out at 3:30 pm IST on 20 December on your dashboard, and the Grand Finale starts at 4:30 pm.'],
];

export default function AiqHelp() {
  const { user } = useAuth();
  const [category, setCategory] = useState(AIQ_HELP_CATEGORIES[0][0]);
  const [msg, setMsg] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [err, setErr] = useState('');

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setState('sending');
    try { await aiqHelp(category, msg); setState('sent'); } catch (x) {
      setErr(x instanceof AiqApiError ? x.message : 'Could not send. Please email contact@tieedu.in.');
      setState('idle');
    }
  };

  return (
    <>
      <Head>
        <title>Help — AIQ India 2026 | TiEEdu</title>
        <meta name="description" content="Help for AIQ India 2026 test day: internet drops, the page closing, starting the test and results." />
      </Head>
      <AiqShell>
        <div className="mx-auto max-w-3xl px-4 pb-20 pt-10 sm:px-6">
          <Link href="/aiq/dashboard" className="text-sm font-semibold text-[#A3A8B8] hover:text-[#F5F3EE]">← My AIQ dashboard</Link>
          <AiqBanner className="mt-6" />
          <p className={`${aiqEyebrow} mt-6`}>Help</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold">Something went wrong?</h1>
          <p className="mt-2 text-[#C9CCD6]">Most problems on test day are solved by reopening the test page. Your answers are safe.</p>

          <div className="mt-8 space-y-3">
            {ANSWERS.map(([q, a]) => (
              <details key={q} className={`${aiqCard} group p-5`}>
                <summary className="cursor-pointer list-none font-semibold marker:hidden">
                  <span className="flex items-center justify-between gap-4">{q}<span aria-hidden="true" className="text-[#F84109] transition group-open:rotate-45">+</span></span>
                </summary>
                <p className="mt-3 text-[#C9CCD6]">{a}</p>
              </details>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/aiq/test" className={aiqBtn}>Back to my test</Link>
          </div>

          <section className={`${aiqCard} mt-10 p-6`} aria-labelledby="help-form">
            <h2 id="help-form" className="font-display text-2xl font-extrabold">Still stuck? Tell the AIQ team</h2>
            {!user ? (
              <p className="mt-3 text-[#C9CCD6]">Sign in to send a message, or email <a className="font-semibold text-[#FF6A3D] underline" href="mailto:contact@tieedu.in?subject=AIQ%20India%202026%20help">contact@tieedu.in</a>.</p>
            ) : state === 'sent' ? (
              <p role="status" className="mt-3 font-semibold text-[#9EE8DD]">Got it. Our team can see your account and test, and will reply by email. Meanwhile, go back to your test: the clock keeps running.</p>
            ) : (
              <form onSubmit={send} className="mt-4 space-y-4">
                <label className="block text-sm font-semibold">What happened?
                  <select className={aiqInput} value={category} onChange={(e) => setCategory(e.target.value)}>
                    {AIQ_HELP_CATEGORIES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-semibold">A few words
                  <textarea className={`${aiqInput} min-h-[110px]`} value={msg} maxLength={1000} onChange={(e) => setMsg(e.target.value)} placeholder="e.g. My internet went off at question 12 and the page closed" required />
                </label>
                {err && <p role="alert" className="text-sm text-[#FFB59A]">{err}</p>}
                <div className="flex flex-wrap gap-3">
                  <button type="submit" className={aiqBtn} disabled={state === 'sending' || msg.trim().length < 5}>{state === 'sending' ? 'Sending…' : 'Send'}</button>
                  <a className={aiqBtnGhost} href="mailto:contact@tieedu.in?subject=AIQ%20India%202026%20help">Email instead</a>
                </div>
              </form>
            )}
          </section>
        </div>
      </AiqShell>
    </>
  );
}

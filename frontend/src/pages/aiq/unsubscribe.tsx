import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { AiqShell, aiqBtnGhost, aiqCard } from '@/components/aiq/AiqUi';
import { AiqApiError, aiqUnsubscribe } from '@/lib/aiqApi';

/** Reminder-email opt-out from the signed link in every AIQ email (AIQ_NEXT_LEVEL_PLAN.md §2.3). */
export default function AiqUnsubscribe() {
  const router = useRouter();
  const [state, setState] = useState<'working' | 'out' | 'in' | 'error'>('working');
  const [error, setError] = useState('');
  const u = typeof router.query.u === 'string' ? router.query.u : '';
  const t = typeof router.query.t === 'string' ? router.query.t : '';

  useEffect(() => {
    if (!router.isReady) return;
    if (!u || !t) { setState('error'); setError('This link is not complete.'); return; }
    aiqUnsubscribe(u, t).then(() => setState('out')).catch((e) => { setState('error'); setError(e instanceof AiqApiError ? e.message : 'Something went wrong.'); });
  }, [router.isReady, u, t]);

  const undo = async () => {
    try { await aiqUnsubscribe(u, t, true); setState('in'); } catch (e) { setState('error'); setError(e instanceof AiqApiError ? e.message : 'Something went wrong.'); }
  };

  return (
    <>
      <Head>
        <title>AIQ emails — AIQ India 2027 | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AiqShell>
        <div className="mx-auto max-w-xl px-4 py-20">
          <div className={`${aiqCard} p-8 text-center`} role="status">
            {state === 'working' && <p className="text-[#40566D]">Updating your email settings…</p>}
            {state === 'out' && (
              <>
                <h1 className="font-display text-2xl font-extrabold">You won&apos;t get AIQ reminders</h1>
                <p className="mt-2 text-[#40566D]">You are still registered for AIQ India 2027, and we will still email you your result after the test.</p>
                <button type="button" onClick={undo} className={`${aiqBtnGhost} mt-6`}>Keep sending me reminders</button>
              </>
            )}
            {state === 'in' && <h1 className="font-display text-2xl font-extrabold">Reminders are back on</h1>}
            {state === 'error' && <p className="text-[#C2410C]">{error}</p>}
            <Link href="/aiq" className="mt-6 block text-sm font-semibold text-[#5B6B7F] underline">Back to AIQ India 2027</Link>
          </div>
        </div>
      </AiqShell>
    </>
  );
}

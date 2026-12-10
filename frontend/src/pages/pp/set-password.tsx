import React, { useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { pp } from '@/lib/ppApi';
import { PpLink } from '@/components/pp/PpShell';

/** One-time link from the invite or purchase email: choose a password. */
export default function PpSetPassword() {
  const router = useRouter();
  const token = typeof router.query.token === 'string' ? router.query.token : '';
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw !== pw2) return setError('The two passwords do not match.');
    setBusy(true);
    setError('');
    try {
      await pp('/auth/set-password', { body: { token, password: pw } });
      setDone(true);
    } catch (err: any) {
      setError(err?.message || 'Could not set the password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center bg-[#f7f6f2] px-4 dark:bg-slate-950">
      <Head>
        <title>Set your password · TiEEdu Prep</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-lg font-semibold">Set your password</h1>
        {done ? (
          <>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Your password is set. Sign in to start.</p>
            <PpLink href="/pp/login" className="mt-4 block rounded-lg bg-slate-900 py-2.5 text-center text-sm font-semibold text-white dark:bg-white dark:text-slate-900">Go to sign in</PpLink>
          </>
        ) : !token ? (
          <p className="mt-2 text-sm text-slate-600">This link is incomplete. Open the link from your email again.</p>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-3">
            <input type="password" autoComplete="new-password" placeholder="New password" required value={pw} onChange={(e) => setPw(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
            <input type="password" autoComplete="new-password" placeholder="Type it again" required value={pw2} onChange={(e) => setPw2(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
            <p className="text-xs text-slate-500">At least 8 characters, with letters and a number.</p>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <button disabled={busy} className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-semibold text-white disabled:opacity-60 dark:bg-white dark:text-slate-900">{busy ? 'Saving…' : 'Set password'}</button>
          </form>
        )}
      </div>
    </div>
  );
}

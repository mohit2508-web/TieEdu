import React, { useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { pp, PpApiError } from '@/lib/ppApi';
import { ppGo } from '@/lib/ppHost';

/**
 * prep.tieedu.in sign-in. Separate accounts (plan §17.1): a tieedu.in login
 * does not work here and there is no sign-up — accounts come from the college
 * list or a purchase.
 */
export default function PpLogin() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [devices, setDevices] = useState<{ id: string; device: string; last_seen: string }[] | null>(null);

  const go = async (replace?: string) => {
    setBusy(true);
    setError('');
    try {
      await pp('/auth/login', { body: { email, password, replace_session: replace } });
      const next = typeof router.query.next === 'string' && router.query.next.startsWith('/') ? router.query.next : '/pp';
      ppGo(router, next.startsWith('/pp') ? next : `/pp${next === '/' ? '' : next}`);
    } catch (e: any) {
      if (e instanceof PpApiError && e.code === 'device_limit') setDevices(e.body?.sessions || []);
      setError(e?.message || 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center bg-[#f7f6f2] px-4 dark:bg-slate-950">
      <Head>
        <title>Sign in · TiEEdu Prep</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-slate-900 font-bold text-white dark:bg-white dark:text-slate-900">T</div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">TiEEdu Prep</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in with the account your college or TiEEdu gave you.</p>
        </div>
        <form
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          onSubmit={(e) => {
            e.preventDefault();
            void go();
          }}
        >
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Email</span>
            <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Password</span>
            <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
          </label>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          {devices && devices.length > 0 && (
            <div className="rounded-lg bg-amber-50 p-3 text-sm dark:bg-amber-950/40">
              <p className="mb-2 font-medium">Sign out of one device to continue:</p>
              {devices.map((d) => (
                <button key={d.id} type="button" disabled={busy} onClick={() => void go(d.id)}
                  className="mb-1 flex w-full justify-between rounded-md border border-amber-200 bg-white px-3 py-2 text-left dark:border-amber-900 dark:bg-slate-900">
                  <span>{d.device}</span><span className="text-xs text-slate-500">Sign out</span>
                </button>
              ))}
            </div>
          )}
          <button type="submit" disabled={busy} className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-semibold text-white disabled:opacity-60 dark:bg-white dark:text-slate-900">
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="mt-4 text-center text-xs text-slate-500">
          First time here? Use the &quot;Set your password&quot; link in your invite email. Lost it? Ask your TPO or the TiEEdu team for a new one.
        </p>
      </div>
    </div>
  );
}

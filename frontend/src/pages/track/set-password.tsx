import { FormEvent, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import { apiResetPassword } from '@/lib/auth';
import { inputCls } from '@/components/track/ui';

/** Landing page for the invitation / reset link: choose a password, then straight into the portal. */
export default function TrackSetPassword() {
  const router = useRouter();
  const { adoptSession } = useAuth();
  const token = typeof router.query.token === 'string' ? router.query.token : '';
  const isReset = router.query.reset === '1';
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pw.length < 8) return setError('Use at least 8 characters.');
    if (pw !== pw2) return setError('The two passwords do not match.');
    setBusy(true);
    try {
      const data = await apiResetPassword(token, pw);
      adoptSession(data);
      void router.replace('/track');
    } catch (err: any) {
      setError(err?.message || 'This link is invalid or has expired.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center bg-paper px-5">
      <Head><title>Set your password</title><meta name="robots" content="noindex, nofollow" /></Head>
      <form onSubmit={submit} className="w-full max-w-sm rounded-3xl border border-line bg-card p-7 shadow-sm">
        <h1 className="text-xl font-bold text-heading">{isReset ? 'Choose a new password' : 'Welcome! Set your password'}</h1>
        <p className="mt-1 text-sm text-muted">You will use your email and this password to sign in from now on.</p>
        {!token && <div className="mt-4 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">This link is incomplete. Open the full link from your email.</div>}
        <div className="mt-5 space-y-4">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">New password</span>
            <input className={inputCls} type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">Type it again</span>
            <input className={inputCls} type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          </label>
        </div>
        {error && <div role="alert" className="mt-4 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{error}</div>}
        <button disabled={busy || !token} className="mt-6 w-full rounded-xl bg-heading py-2.5 text-sm font-semibold text-card disabled:opacity-50">
          {busy ? 'Saving…' : 'Save and open the portal'}
        </button>
        <Link href="/track/login" className="mt-4 block text-center text-sm text-link hover:underline">Link expired? Ask for a new one</Link>
      </form>
    </div>
  );
}

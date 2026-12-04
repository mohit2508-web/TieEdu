import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState, type FormEvent } from 'react';
import { api, errText } from '@/lib/api';
import { Field, Notice, Wordmark } from '@/components/ui';

/** One-time invite link: the new staff member sets their password here. */
export default function InviteAccept({ api: base, loginPath, heading }: { api: '/staff' | '/org'; loginPath: string; heading: string }) {
  const router = useRouter();
  const token = typeof router.query.token === 'string' ? router.query.token : '';
  const [info, setInfo] = useState<{ valid: boolean; email?: string; name?: string; orgName?: string } | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (token) api(`${base}/invite/${encodeURIComponent(token)}`).then(setInfo, () => setInfo({ valid: false }));
  }, [token, base]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirm) return setError('The two passwords do not match.');
    setBusy(true);
    try {
      await api(`${base}/invite/${encodeURIComponent(token)}`, { body: { password } });
      setDone(true);
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Head>
        <title>{`${heading} · TiEEdu Exam`}</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <main className="flex min-h-screen items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-6 text-center">
            <Wordmark />
          </div>
          <div className="card space-y-4">
            {!info && <p className="text-sm text-ink-soft">Checking your invite…</p>}
            {info && !info.valid && <Notice kind="error">This invite link is invalid, used or expired. Ask your admin for a new one.</Notice>}
            {info?.valid && !done && (
              <form onSubmit={submit} className="space-y-4">
                <h1 className="text-lg font-bold">Welcome{info.name ? `, ${info.name}` : ''}{info.orgName ? ` (${info.orgName})` : ''}</h1>
                <p className="text-sm text-ink-soft">
                  Set a password for <strong>{info.email}</strong>. Use at least 12 characters; a short sentence works well. After this you will set up two-factor sign-in.
                </p>
                {error && <Notice kind="error">{error}</Notice>}
                <Field label="New password">
                  <input className="input" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={(e) => setPassword(e.target.value)} />
                </Field>
                <Field label="Type it again">
                  <input className="input" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                </Field>
                <button className="btn-primary w-full" disabled={busy}>
                  {busy ? 'Saving…' : 'Set password'}
                </button>
              </form>
            )}
            {done && (
              <div className="space-y-4">
                <Notice kind="ok">Password set. Now sign in and set up two-factor.</Notice>
                <Link href={loginPath} className="btn-primary w-full">
                  Go to sign in
                </Link>
              </div>
            )}
          </div>
        </div>
      </main>
    </>
  );
}

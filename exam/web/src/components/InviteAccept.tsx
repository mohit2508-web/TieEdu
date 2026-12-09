import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState, type FormEvent } from 'react';
import { api, errText } from '@/lib/api';
import { Check } from 'lucide-react';
import AuthLayout from '@/components/AuthLayout';
import { Field, Notice, Spinner } from '@/components/ui';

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
      <AuthLayout audience={base === '/org' ? 'org' : 'staff'}>
        {!info && (
          <div className="flex items-center gap-2 text-sm text-ink-soft">
            <Spinner /> Checking your invite…
          </div>
        )}
        {info && !info.valid && (
          <div className="space-y-4">
            <h1 className="text-[1.65rem] font-semibold leading-tight text-ink">This link no longer works</h1>
            <Notice kind="error">This invite link is invalid, used or expired. Ask your admin for a new one.</Notice>
          </div>
        )}
        {info?.valid && !done && (
          <form onSubmit={submit} className="space-y-4">
            <div className="mb-2">
              <p className="eyebrow mb-2">{heading}</p>
              <h1 className="text-[1.65rem] font-semibold leading-tight text-ink">
                Welcome{info.name ? `, ${info.name}` : ''}
              </h1>
              {info.orgName && <p className="mt-1 text-sm font-medium text-ink-soft">({info.orgName})</p>}
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                Set a password for <strong className="font-semibold text-ink">{info.email}</strong>. Use at least 12 characters; a short sentence works well. After this you will set up two-factor sign-in.
              </p>
            </div>
            {error && <Notice kind="error">{error}</Notice>}
            <Field label="New password">
              <input className="input" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label="Type it again">
              <input className="input" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
            {password.length > 0 && (
              <p className={`flex items-center gap-1.5 text-xs ${password.length >= 12 ? 'text-ok' : 'text-ink-faint'}`}>
                <Check aria-hidden className="h-3.5 w-3.5" /> {password.length >= 12 ? 'Long enough' : `${12 - password.length} more character${12 - password.length === 1 ? '' : 's'}`}
              </p>
            )}
            <button className="btn-primary btn-lg w-full" disabled={busy}>
              {busy && <Spinner />}
              {busy ? 'Saving…' : 'Set password'}
            </button>
          </form>
        )}
        {done && (
          <div className="space-y-5">
            <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ok-soft text-ok">
              <Check className="h-6 w-6" strokeWidth={2.5} />
            </span>
            <h1 className="text-[1.65rem] font-semibold leading-tight text-ink">You are almost in</h1>
            <Notice kind="ok">Password set. Now sign in and set up two-factor.</Notice>
            <Link href={loginPath} className="btn-primary btn-lg w-full">
              Go to sign in
            </Link>
          </div>
        )}
      </AuthLayout>
    </>
  );
}

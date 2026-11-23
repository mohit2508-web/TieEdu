import { FormEvent, useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useTrackSession } from '@/lib/trackSession';
import { API_BASE_URL } from '@/lib/api';
import { apiForgotPassword } from '@/lib/auth';
import { inputCls } from '@/components/track/ui';

interface Brand { name: string; short_name: string; logo_url: string; theme_color: string }

/** Branded sign-in for the training portal (?org=<code> shows the college's name and logo). */
export default function TrackLogin() {
  const router = useRouter();
  const { user, loading, login } = useTrackSession();
  const [brand, setBrand] = useState<Brand | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'login' | 'forgot' | 'sent'>('login');

  const org = typeof router.query.org === 'string' ? router.query.org : '';
  const next = typeof router.query.next === 'string' && router.query.next.startsWith('/track') ? router.query.next : '/track';

  useEffect(() => {
    if (!org) return;
    fetch(`${API_BASE_URL}/track/brand/${encodeURIComponent(org)}`).then((r) => (r.ok ? r.json() : null)).then(setBrand).catch(() => {});
  }, [org]);

  useEffect(() => {
    if (!loading && user) void router.replace(next);
  }, [loading, user]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'forgot') {
        await apiForgotPassword(email.trim(), 'track');
        setMode('sent');
      } else {
        await login(email.trim(), password);
        // The effect on `user` moves on to the portal.
      }
    } catch (err: any) {
      setError(err?.message || 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  };

  const accent = brand?.theme_color || '#1F6F5C';
  const title = brand?.name || 'Training portal';

  return (
    <div className="flex min-h-screen bg-paper">
      <Head>
        <title>{`Sign in · ${title}`}</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="theme-color" content={accent} />
      </Head>
      <div className="relative hidden w-[44%] flex-col justify-between overflow-hidden p-10 text-white lg:flex" style={{ background: accent }}>
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-black/10" />
        <div className="relative flex items-center gap-3">
          {brand?.logo_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={brand.logo_url} alt="" className="h-11 w-11 rounded-xl bg-white object-contain p-1" />
            : <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/20 text-lg font-bold">{title.slice(0, 1)}</span>}
          <span className="text-lg font-semibold">{title}</span>
        </div>
        <div className="relative">
          <h2 className="text-3xl font-bold leading-tight">Placement preparation,<br />tracked every day.</h2>
          <p className="mt-3 max-w-sm text-white/80">Attendance, test marks, readiness and every conversation with students, in one place for trainers and programme heads.</p>
        </div>
        <div className="relative text-xs text-white/70">Powered by TiEEdu</div>
      </div>

      <div className="flex flex-1 items-center justify-center px-5 py-10">
        <form onSubmit={submit} className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-xl text-base font-bold text-white" style={{ background: accent }}>{title.slice(0, 1)}</span>
            <span className="text-base font-semibold text-heading">{title}</span>
          </div>
          <h1 className="text-2xl font-bold text-heading">{mode === 'login' ? 'Sign in' : 'Reset your password'}</h1>
          <p className="mt-1 text-sm text-muted">
            {mode === 'login' ? 'Use the email your college registered for you.' : mode === 'forgot' ? 'We will email you a link to choose a new password.' : 'If that email has an account, a reset link is on its way. It expires in 30 minutes.'}
          </p>

          {mode !== 'sent' && (
            <div className="mt-6 space-y-4">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-muted">Email</span>
                <input className={inputCls} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              {mode === 'login' && (
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-muted">Password</span>
                  <input className={inputCls} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                </label>
              )}
            </div>
          )}
          {error && <div role="alert" className="mt-4 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{error}</div>}
          {mode !== 'sent' && (
            <button type="submit" disabled={busy} className="mt-6 w-full rounded-xl py-2.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60" style={{ background: accent }}>
              {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Send reset link'}
            </button>
          )}
          <button type="button" className="mt-4 w-full text-center text-sm text-link hover:underline" onClick={() => { setError(null); setMode(mode === 'login' ? 'forgot' : 'login'); }}>
            {mode === 'login' ? 'Forgot password?' : 'Back to sign in'}
          </button>
          <p className="mt-8 text-center text-xs text-muted">First time here? Open the link in the email from your college to set your password.</p>
          <p className="mt-3 text-center text-xs"><a href={`/track/app${org ? `?org=${encodeURIComponent(org)}` : ''}`} className="font-semibold text-link hover:underline">Get the app on your phone</a></p>
        </form>
      </div>
    </div>
  );
}

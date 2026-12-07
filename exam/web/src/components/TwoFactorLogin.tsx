import Head from 'next/head';
import { useRouter } from 'next/router';
import { useEffect, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { api, errText } from '@/lib/api';
import { Field, Notice, Wordmark } from '@/components/ui';

type Step = 'password' | 'enroll' | 'codes' | 'verify';

/**
 * Staff sign-in. Step 1 password. First time: set up an authenticator app
 * (QR + key), confirm a code, save recovery codes. Every later time: a code.
 */
export interface LoginRealm {
  /** API base: '/staff' or '/org'. */
  api: '/staff' | '/org';
  /** Where the console lives: '/ops' or '/org'. */
  home: '/ops' | '/org';
  title: string;
  subtitle: string;
  note: string;
  /** Other console paths this sign-in may return to (E8a: organisations use parts of /ops). */
  alsoNext?: string;
  /** A link to the other sign-in, keeping ?next=. */
  other?: { href: string; label: string };
}

export default function TwoFactorLogin({ realm }: { realm: LoginRealm }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
  const [enroll, setEnroll] = useState<{ secret: string; otpauth: string; qr: string } | null>(null);
  const [recovery, setRecovery] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const want = typeof router.query.next === 'string' ? router.query.next : '';
  const next = want.startsWith(`${realm.home}/`) || want === realm.home || (realm.alsoNext && want.startsWith(realm.alsoNext)) ? want : realm.home;

  useEffect(() => {
    if (step !== 'enroll' || enroll) return;
    api<{ secret: string; otpauth: string }>(`${realm.api}/auth/enroll`)
      .then(async (r) => setEnroll({ ...r, qr: await QRCode.toDataURL(r.otpauth, { margin: 1, width: 220 }) }))
      .catch((e) => {
        setError(errText(e));
        setStep('password');
      });
  }, [step, enroll, realm.api]);

  const run = (fn: () => Promise<void>) => async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  };

  const submitPassword = run(async () => {
    const r = await api<{ stage: 'enroll' | '2fa_enroll' | '2fa_verify' }>(`${realm.api}/auth/login`, { body: { email, password } });
    setPassword('');
    setStep(r.stage === '2fa_verify' ? 'verify' : 'enroll');
  });

  const submitEnroll = run(async () => {
    const r = await api<{ recoveryCodes: string[] }>(`${realm.api}/auth/enroll`, { body: { code: code.replace(/\s/g, '') } });
    setRecovery(r.recoveryCodes);
    setCode('');
    setStep('codes');
  });

  const submitVerify = run(async () => {
    await api(`${realm.api}/auth/verify`, { body: useRecovery ? { recoveryCode: code.trim() } : { code: code.replace(/\s/g, '') } });
    router.replace(next);
  });

  return (
    <>
      <Head>
        <title>{`Sign in · ${realm.title}`}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <main className="flex min-h-screen items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-6 text-center">
            <Wordmark />
            <p className="mt-1 text-sm text-ink-soft">{realm.subtitle}</p>
          </div>
          <div className="card space-y-5">
            {error && <Notice kind="error">{error}</Notice>}

            {step === 'password' && (
              <form onSubmit={submitPassword} className="space-y-4">
                <h1 className="text-lg font-bold">Sign in</h1>
                <Field label="Work email">
                  <input className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </Field>
                <Field label="Password">
                  <input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                </Field>
                <button className="btn-primary w-full" disabled={busy}>
                  {busy ? 'Checking…' : 'Continue'}
                </button>
                <p className="text-xs text-ink-soft">{realm.note}</p>
                {realm.other && (
                  <p className="text-xs">
                    <a className="font-semibold text-teal underline" href={`${realm.other.href}${want ? `?next=${encodeURIComponent(want)}` : ''}`}>
                      {realm.other.label}
                    </a>
                  </p>
                )}
              </form>
            )}

            {step === 'enroll' && (
              <form onSubmit={submitEnroll} className="space-y-4">
                <h1 className="text-lg font-bold">Set up two-factor sign-in</h1>
                <p className="text-sm text-ink-soft">
                  Two-factor is required for every exam staff account. Open Google Authenticator, Microsoft Authenticator or any authenticator app and scan this code.
                </p>
                {enroll ? (
                  <div className="flex flex-col items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={enroll.qr} alt="QR code for your authenticator app" width={220} height={220} className="rounded-lg border border-rule" />
                    <p className="text-center text-xs text-ink-soft">
                      Can&apos;t scan? Enter this key by hand:
                      <br />
                      <code className="mt-1 inline-block break-all rounded bg-paper px-2 py-1 font-mono text-sm text-ink">{enroll.secret.match(/.{1,4}/g)?.join(' ')}</code>
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-ink-soft">Preparing…</p>
                )}
                <Field label="6-digit code from the app">
                  <input className="input font-mono tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required value={code} onChange={(e) => setCode(e.target.value)} />
                </Field>
                <button className="btn-primary w-full" disabled={busy || !enroll}>
                  {busy ? 'Checking…' : 'Turn on two-factor'}
                </button>
              </form>
            )}

            {step === 'codes' && (
              <div className="space-y-4">
                <h1 className="text-lg font-bold">Save your recovery codes</h1>
                <Notice kind="warn">
                  If you lose your phone, each code below signs you in once. They are shown only now. Store them somewhere safe and offline.
                </Notice>
                <ul className="grid grid-cols-2 gap-2 rounded-lg bg-paper p-4 font-mono text-sm">
                  {recovery.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I have saved these codes
                </label>
                <button className="btn-primary w-full" disabled={!saved} onClick={() => router.replace(next)}>
                  Open the console
                </button>
              </div>
            )}

            {step === 'verify' && (
              <form onSubmit={submitVerify} className="space-y-4">
                <h1 className="text-lg font-bold">{useRecovery ? 'Use a recovery code' : 'Enter your code'}</h1>
                <Field label={useRecovery ? 'Recovery code' : '6-digit code from your authenticator app'}>
                  <input
                    className="input font-mono tracking-widest"
                    inputMode={useRecovery ? 'text' : 'numeric'}
                    autoComplete="one-time-code"
                    required
                    autoFocus
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </Field>
                <button className="btn-primary w-full" disabled={busy}>
                  {busy ? 'Checking…' : 'Sign in'}
                </button>
                <button
                  type="button"
                  className="w-full text-sm font-semibold text-teal underline"
                  onClick={() => {
                    setUseRecovery(!useRecovery);
                    setCode('');
                  }}
                >
                  {useRecovery ? 'Use the authenticator app instead' : 'Lost your phone? Use a recovery code'}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </>
  );
}

import Head from 'next/head';
import { useRouter } from 'next/router';
import { useEffect, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { api, errText } from '@/lib/api';
import { Check, Copy, Download, LifeBuoy, Smartphone } from 'lucide-react';
import AuthLayout from '@/components/AuthLayout';
import { PasswordField } from '@/components/CandidateAuth';
import { Field, Notice, Spinner } from '@/components/ui';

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
  const [copied, setCopied] = useState(false);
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

  const stepNo = step === 'password' ? 1 : step === 'enroll' ? 2 : step === 'codes' ? 3 : 2;
  const firstTime = step === 'enroll' || step === 'codes';
  const copyCodes = () => navigator.clipboard?.writeText(recovery.join('\n')).then(() => setCopied(true), () => {});
  const downloadCodes = () => {
    const blob = new Blob([`${realm.title}: recovery codes\nEach code signs you in once. Keep this file offline.\n\n${recovery.join('\n')}\n`], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'tieedu-exam-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <Head>
        <title>{`Sign in · ${realm.title}`}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <AuthLayout audience={realm.api === '/org' ? 'org' : 'staff'} footer={<>{realm.note}</>}>
        <p className="eyebrow mb-2">{realm.subtitle}</p>
        {firstTime && (
          <ol className="mb-6 flex items-center gap-2 text-xs font-medium text-ink-faint" aria-label="Setup steps">
            {['Password', 'Authenticator', 'Recovery codes'].map((label, i) => (
              <li key={label} className="flex items-center gap-2">
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold ${i + 1 < stepNo ? 'bg-ok text-white' : i + 1 === stepNo ? 'bg-teal text-white' : 'bg-sand text-ink-faint ring-1 ring-rule'}`}>
                  {i + 1 < stepNo ? <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
                </span>
                <span className={i + 1 === stepNo ? 'text-ink' : ''}>{label}</span>
                {i < 2 && <span aria-hidden className="mx-1 h-px w-5 bg-rule" />}
              </li>
            ))}
          </ol>
        )}
        <div className="space-y-5">
          {error && <Notice kind="error">{error}</Notice>}

          {step === 'password' && (
            <form onSubmit={submitPassword} className="space-y-4">
              <div className="mb-2">
                <h1 className="text-[1.65rem] font-semibold leading-tight text-ink">Sign in</h1>
                <p className="mt-2 text-sm text-ink-soft">Use your work email. You will confirm with your authenticator app next.</p>
              </div>
              <Field label="Work email">
                <input className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <PasswordField value={password} onChange={setPassword} autoComplete="current-password" />
              <button className="btn-primary btn-lg w-full" disabled={busy}>
                {busy && <Spinner />}
                {busy ? 'Checking…' : 'Continue'}
              </button>
              {realm.other && (
                <p className="border-t border-rule/70 pt-5 text-center text-sm">
                  <a className="link" href={`${realm.other.href}${want ? `?next=${encodeURIComponent(want)}` : ''}`}>
                    {realm.other.label}
                  </a>
                </p>
              )}
            </form>
          )}

          {step === 'enroll' && (
            <form onSubmit={submitEnroll} className="space-y-5">
              <div>
                <h1 className="text-[1.65rem] font-semibold leading-tight text-ink">Set up two-factor sign-in</h1>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                  Two-factor is required for every exam staff account. Open Google Authenticator, Microsoft Authenticator or any authenticator app and scan this code.
                </p>
              </div>
              {enroll ? (
                <div className="flex flex-col items-center gap-4 rounded-2xl border border-rule/80 bg-card p-5 shadow-card sm:flex-row sm:items-start">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={enroll.qr} alt="QR code for your authenticator app" width={176} height={176} className="rounded-xl border border-rule" />
                  <div className="text-center text-xs leading-relaxed text-ink-soft sm:text-left">
                    <p className="font-semibold text-ink">Can&apos;t scan?</p>
                    <p className="mt-1">Choose &ldquo;Enter a setup key&rdquo; in the app and type this key:</p>
                    <code className="mt-2 inline-block break-all rounded-lg bg-sand px-2.5 py-1.5 font-mono text-sm tracking-wide text-ink">{enroll.secret.match(/.{1,4}/g)?.join(' ')}</code>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-sm text-ink-soft">
                  <Spinner /> Preparing…
                </div>
              )}
              <Field label="6-digit code from the app">
                <input className="input text-center font-mono text-lg tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required value={code} onChange={(e) => setCode(e.target.value)} />
              </Field>
              <button className="btn-primary btn-lg w-full" disabled={busy || !enroll}>
                {busy && <Spinner />}
                {busy ? 'Checking…' : 'Turn on two-factor'}
              </button>
            </form>
          )}

          {step === 'codes' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-[1.65rem] font-semibold leading-tight text-ink">Save your recovery codes</h1>
                <p className="mt-2 text-sm text-ink-soft">Your account is protected. One last step.</p>
              </div>
              <Notice kind="warn">If you lose your phone, each code below signs you in once. They are shown only now. Store them somewhere safe and offline.</Notice>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-2xl border border-rule/80 bg-card p-5 font-mono text-sm tracking-wide shadow-card">
                {recovery.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <div className="flex gap-2">
                <button type="button" className="btn-ghost btn-sm flex-1" onClick={copyCodes}>
                  {copied ? <Check aria-hidden className="h-4 w-4 text-ok" /> : <Copy aria-hidden className="h-4 w-4" />}
                  {copied ? 'Copied' : 'Copy codes'}
                </button>
                <button type="button" className="btn-ghost btn-sm flex-1" onClick={downloadCodes}>
                  <Download aria-hidden className="h-4 w-4" />
                  Download as a file
                </button>
              </div>
              <label className="flex items-center gap-2.5 rounded-xl border border-rule/80 bg-card px-4 py-3 text-sm font-medium">
                <input type="checkbox" className="h-4 w-4" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I have saved these codes
              </label>
              <button className="btn-primary btn-lg w-full" disabled={!saved} onClick={() => router.replace(next)}>
                Open the console
              </button>
            </div>
          )}

          {step === 'verify' && (
            <form onSubmit={submitVerify} className="space-y-5">
              <div>
                <span aria-hidden className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-soft text-teal">
                  {useRecovery ? <LifeBuoy className="h-6 w-6" /> : <Smartphone className="h-6 w-6" />}
                </span>
                <h1 className="text-[1.65rem] font-semibold leading-tight text-ink">{useRecovery ? 'Use a recovery code' : 'Enter your code'}</h1>
                <p className="mt-2 text-sm text-ink-soft">{useRecovery ? 'Each recovery code works once.' : 'Open your authenticator app and type the 6-digit code it shows now.'}</p>
              </div>
              <Field label={useRecovery ? 'Recovery code' : '6-digit code from your authenticator app'}>
                <input
                  className={`input font-mono ${useRecovery ? 'tracking-wider' : 'text-center text-lg tracking-[0.4em]'}`}
                  inputMode={useRecovery ? 'text' : 'numeric'}
                  autoComplete="one-time-code"
                  required
                  autoFocus
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </Field>
              <button className="btn-primary btn-lg w-full" disabled={busy}>
                {busy && <Spinner />}
                {busy ? 'Checking…' : 'Sign in'}
              </button>
              <button
                type="button"
                className="w-full text-sm font-semibold text-teal underline decoration-teal/30 underline-offset-[3px] hover:decoration-teal"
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
      </AuthLayout>
    </>
  );
}

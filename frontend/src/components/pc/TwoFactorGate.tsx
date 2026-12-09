'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck, KeyRound, Copy, Check } from 'lucide-react';
import s from './pc.module.css';
import { twofaEnable, twofaSetup, twofaVerify, type PcError, type TwofaStatus } from '@/lib/placementCloudApi';

/**
 * Two-step sign-in screen for TPO Head, Officer, Data Officer and the platform
 * super admin (TPO_PLACEMENT_CLOUD_PLAN.md §9.3). Three states:
 *  - not enrolled → QR + secret, then a code, then recovery codes shown once;
 *  - enrolled → one 6-digit code (or a recovery code);
 *  - locked → wait message from the server.
 */
export const TwoFactorGate: React.FC<{ status: TwofaStatus; email?: string; onDone: () => void; onSignOut: () => void }> = ({
  status,
  email,
  onDone,
  onSignOut,
}) => {
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [useRecovery, setUseRecovery] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    // Once only: a second setup call would replace the secret the QR shows.
    if (status.enrolled || started.current) return;
    started.current = true;
    twofaSetup()
      .then((r) => setSetup({ secret: r.secret, qr: r.qr }))
      .catch((e: PcError) => setError(e.message));
  }, [status.enrolled]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (status.enrolled) {
        await twofaVerify(code.trim());
        onDone();
      } else {
        const r = await twofaEnable(code.trim());
        setCodes(r.recovery_codes);
      }
    } catch (err: any) {
      setError(err?.message || 'Could not check the code');
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const copyCodes = async () => {
    if (!codes) return;
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      setCopied(true);
    } catch {
      /* clipboard blocked: the codes are on screen to write down */
    }
  };

  if (codes) {
    return (
      <div className={s.gate}>
        <div className={s.gateCard}>
          <ShieldCheck style={{ width: 28, height: 28, color: 'var(--pc-ok)' }} />
          <h1 style={{ fontSize: 22 }}>Two-step sign-in is on</h1>
          <p className={s.note} style={{ margin: 0 }}>
            Save these recovery codes somewhere safe. Each works once if you lose your phone. They will not be shown again.
          </p>
          <div className={s.codes} aria-label="Recovery codes">
            {codes.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
          <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={copyCodes}>
            {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copied' : 'Copy codes'}
          </button>
          <button type="button" className={s.btn} onClick={onDone}>
            I have saved them, continue
          </button>
        </div>
      </div>
    );
  }

  const locked = status.locked_until && new Date(status.locked_until).getTime() > Date.now();

  return (
    <div className={s.gate}>
      <form className={s.gateCard} onSubmit={submit}>
        <KeyRound style={{ width: 28, height: 28, color: 'var(--pc-t)' }} />
        <h1 style={{ fontSize: 22 }}>{status.enrolled ? 'Enter your sign-in code' : 'Turn on two-step sign-in'}</h1>
        <p className={s.note} style={{ margin: 0 }}>
          {status.enrolled
            ? 'Open your authenticator app and type the 6-digit code for TiEEdu Placement Cloud.'
            : 'Your role can see every student of the college, so a code from your phone is needed as well as your password. Scan this with Google Authenticator, Microsoft Authenticator or 1Password.'}
        </p>

        {!status.enrolled && (
          <>
            {setup ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className={s.qr} src={setup.qr} alt="QR code to add TiEEdu Placement Cloud to your authenticator app" />
            ) : (
              <div className={s.qr} aria-hidden="true" />
            )}
            {setup && (
              <p className={s.note} style={{ margin: 0, textAlign: 'center' }}>
                Can&apos;t scan? Enter this key: <span className="num" style={{ color: 'var(--pc-ink)', wordBreak: 'break-all' }}>{setup.secret}</span>
              </p>
            )}
          </>
        )}

        <label className={s.label} htmlFor="pc-otp" style={{ marginBottom: 0 }}>
          {useRecovery ? 'Recovery code' : '6-digit code'}
        </label>
        <input
          id="pc-otp"
          className={s.otp}
          style={useRecovery ? { letterSpacing: '0.08em', fontSize: 20 } : undefined}
          inputMode={useRecovery ? 'text' : 'numeric'}
          autoComplete="one-time-code"
          maxLength={useRecovery ? 14 : 6}
          value={code}
          onChange={(e) => setCode(useRecovery ? e.target.value : e.target.value.replace(/\D/g, ''))}
          autoFocus
          disabled={Boolean(locked)}
        />
        {error && <div className={s.err} role="alert">{error}</div>}
        {locked && <div className={s.err}>Too many wrong codes. Try again after {new Date(status.locked_until!).toLocaleTimeString()}.</div>}
        <button className={s.btn} type="submit" disabled={busy || Boolean(locked) || (useRecovery ? code.trim().length < 10 : code.length !== 6)}>
          {busy ? 'Checking…' : status.enrolled ? 'Continue' : 'Turn on and continue'}
        </button>
        {status.enrolled && (
          <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => { setUseRecovery(!useRecovery); setCode(''); setError(null); }}>
            {useRecovery ? 'Use the app code instead' : 'Lost your phone? Use a recovery code'}
          </button>
        )}
        <p className={s.note} style={{ margin: 0, textAlign: 'center' }}>
          Signed in as {email}.{' '}
          <button type="button" onClick={onSignOut} style={{ all: 'unset', cursor: 'pointer', color: 'var(--pc-t)', textDecoration: 'underline' }}>
            Sign out
          </button>
        </p>
      </form>
    </div>
  );
};

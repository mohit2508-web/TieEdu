import React, { useState } from 'react';
import { useRouter } from 'next/router';
import { pp, PpApiError } from '@/lib/ppApi';
import { ppGo } from '@/lib/ppHost';
import { PpAuthFrame, authButton, authInput } from '@/components/pp/PpAuthFrame';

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
    <PpAuthFrame title="Sign in" heading="Welcome back" sub="Sign in with the account your college or TiEEdu gave you.">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void go();
        }}
      >
        <label className="block text-[13px] font-bold text-[#33463e]">Email
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={authInput} />
        </label>
        <label className="block text-[13px] font-bold text-[#33463e]">Password
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={authInput} />
        </label>
        {error && <p role="alert" className="rounded-xl bg-[#fbe9e3] px-3.5 py-2.5 text-sm text-[#7a2a12]">{error}</p>}
        {devices && devices.length > 0 && (
          <div className="rounded-2xl bg-[#f6ecc8] p-4 text-sm">
            <p className="mb-2 font-bold text-[#5c4a10]">Sign out of one device to continue:</p>
            {devices.map((d) => (
              <button key={d.id} type="button" disabled={busy} onClick={() => void go(d.id)} className="mb-1.5 flex min-h-[44px] w-full items-center justify-between rounded-xl bg-white px-3.5 text-left">
                <span>{d.device}</span><span className="text-xs font-bold text-[#b3261e]">Sign out</span>
              </button>
            ))}
          </div>
        )}
        <button type="submit" disabled={busy} className={authButton}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="mt-6 text-[13px] leading-relaxed text-[#5c6e66]">
        First time here? Use the &quot;Set your password&quot; link in your invite email. Lost it? Ask your TPO or the TiEEdu team for a new one.
      </p>
    </PpAuthFrame>
  );
}

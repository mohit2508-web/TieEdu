import React, { useState } from 'react';
import { useRouter } from 'next/router';
import { pp } from '@/lib/ppApi';
import { PpLink } from '@/components/pp/PpShell';
import { PpAuthFrame, authButton, authInput } from '@/components/pp/PpAuthFrame';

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
    <PpAuthFrame title="Set your password" heading={done ? 'You are all set' : 'Set your password'} sub={done ? 'Your password is saved. Sign in to start.' : 'Choose a password for your TiEEdu Prep account.'}>
      {done ? (
        <PpLink href="/pp/login" className={`${authButton} flex items-center justify-center`}>Go to sign in</PpLink>
      ) : !token ? (
        <p className="rounded-xl bg-[#fbe9e3] p-4 text-sm text-[#7a2a12]">This link is incomplete. Open the link from your email again.</p>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          <label className="block text-[13px] font-bold text-[#33463e]">New password<input type="password" autoComplete="new-password" required value={pw} onChange={(e) => setPw(e.target.value)} className={authInput} /></label>
          <label className="block text-[13px] font-bold text-[#33463e]">Type it again<input type="password" autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} className={authInput} /></label>
          <p className="text-[13px] text-[#5c6e66]">At least 8 characters, with letters and a number.</p>
          {error && <p role="alert" className="rounded-xl bg-[#fbe9e3] px-3.5 py-2.5 text-sm text-[#7a2a12]">{error}</p>}
          <button type="submit" disabled={busy} className={authButton}>{busy ? 'Saving…' : 'Set password'}</button>
        </form>
      )}
    </PpAuthFrame>
  );
}

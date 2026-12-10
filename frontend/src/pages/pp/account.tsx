import React from 'react';
import Head from 'next/head';
import { Card, Loading, PpLink, usePp, usePpMe } from '@/components/pp/PpShell';

/** Devices signed in to this prep account (max 2). */
export default function PpAccount() {
  const { me } = usePpMe();
  const { data } = usePp<{ current: string; sessions: { id: string; device: string; created_at: string; last_seen: string }[] }>(me ? '/auth/sessions' : null);
  const first = me?.programmes.find((p) => p.active);
  return (
    <div className="min-h-screen bg-[#f7f6f2] px-4 py-8 dark:bg-slate-950">
      <Head><title>Devices · TiEEdu Prep</title><meta name="robots" content="noindex, nofollow" /></Head>
      <div className="mx-auto max-w-md space-y-4">
        {first && <PpLink href={`/pp/${first.slug}`} className="text-sm text-slate-500">← Back</PpLink>}
        <Card>
          <h1 className="font-semibold">Signed-in devices</h1>
          <p className="mt-1 text-sm text-slate-500">You can be signed in on 2 devices at a time. Sharing your account is not allowed and ends access.</p>
          {!data ? <Loading /> : (
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {data.sessions.map((s) => (
                <li key={s.id} className="flex justify-between py-2 text-sm">
                  <span>{s.device}{s.id === data.current && <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] text-emerald-800">This device</span>}</span>
                  <span className="text-xs text-slate-500">{new Date(s.last_seen).toLocaleDateString('en-IN')}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

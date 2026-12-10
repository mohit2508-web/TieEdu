import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import { CohortProgressView } from '@/components/pp/CohortProgressView';
import { ppStaff } from '@/lib/ppStaffApi';

/**
 * The college TPO's view of the training programmes it bought (plan §6):
 * one batch per programme, with live readiness of every student. Only this
 * college's batches; the server pins the college from the login.
 */
function Inner() {
  const [cohorts, setCohorts] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState('');
  useEffect(() => {
    ppStaff<any[]>('/tpo/cohorts')
      .then((c) => {
        setCohorts(c);
        if (c.length) setOpen(c[0].id);
      })
      .catch((e) => setError(e.message));
  }, []);
  return (
    <div className="mx-auto max-w-7xl p-4 md:p-6">
      <h1 className="text-2xl font-bold">Training programmes</h1>
      <p className="mb-4 text-sm text-slate-500">Your students&apos; progress in each company programme, updated after every class, practice session and mock test.</p>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      {cohorts && cohorts.length === 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="font-medium">No programme yet</p>
          <p className="mt-1 text-sm text-slate-500">Talk to the TiEEdu team to start a programme such as HackWithInfy readiness for your batch.</p>
        </div>
      )}
      {cohorts && cohorts.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {cohorts.map((c) => (
            <button key={c.id} onClick={() => setOpen(c.id)} className={`rounded-full px-3 py-1.5 text-sm ${open === c.id ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'border border-slate-300 dark:border-slate-700'}`}>{c.programme_name} · {c.name}</button>
          ))}
        </div>
      )}
      {open && <CohortProgressView path={`/tpo/cohorts/${open}`} addonPath={`/tpo/cohorts/${open}/addon`} />}
    </div>
  );
}

export default function TpoProgrammes() {
  return (
    <RequirePlacement>
      <TpoShell title="Training programmes">
        <Head>
          <title>Training programmes · Placement Cloud</title>
          <meta name="robots" content="noindex, nofollow" />
        </Head>
        <Inner />
      </TpoShell>
    </RequirePlacement>
  );
}

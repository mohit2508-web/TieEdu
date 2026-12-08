import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Plus, School } from 'lucide-react';
import { createSchool, listSchools, type SchoolRow } from '@/lib/classroom/api';
import { RequireAuth } from '@/components/auth/RequireAuth';

/** /principal: a principal's schools for the Agent Playground (phase 4 part 3). */
function PrincipalHome() {
  const [schools, setSchools] = useState<SchoolRow[] | null>(null);
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => listSchools().then(setSchools).catch((e) => (setError(e.message), setSchools([])));
  useEffect(() => void load(), []);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-muted">Agent Playground · For principals</p>
        <h1 className="text-3xl font-extrabold text-heading">Your school</h1>
        <p className="max-w-2xl text-body">Add your school and share its invite code with your teachers. Their classes join with it, and you see how the school is doing: totals per class and per mission, never a child&apos;s name.</p>
      </header>
      {error && (
        <p role="alert" className="rounded-xl bg-warning-soft p-3 text-sm text-heading">
          {error}
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          createSchool(name, city)
            .then(() => (setName(''), setCity(''), load()))
            .catch((err) => setError(err.message))
            .finally(() => setBusy(false));
        }}
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-card p-4"
      >
        <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-sm font-bold text-heading">
          School name
          <input id="pr-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="rounded-xl border border-line bg-paper px-3 py-2 font-normal" />
        </label>
        <label className="flex min-w-[140px] flex-col gap-1 text-sm font-bold text-heading">
          City
          <input id="pr-city" value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} className="rounded-xl border border-line bg-paper px-3 py-2 font-normal" />
        </label>
        <button type="submit" disabled={name.trim().length < 3 || busy} className="inline-flex items-center gap-1 rounded-xl bg-heading px-4 py-2.5 font-bold text-card disabled:opacity-50">
          <Plus className="h-4 w-4" aria-hidden /> Add school
        </button>
      </form>
      {schools === null ? (
        <p className="text-muted">Loading…</p>
      ) : !schools.length ? (
        <p className="text-muted">No school yet.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {schools.map((s) => (
            <li key={s.school_id}>
              <Link href={`/principal/${s.school_id}`} className="flex h-full flex-col gap-1 rounded-2xl border border-line bg-card p-5 transition hover:-translate-y-0.5 hover:shadow-md">
                <span className="flex items-center gap-2 text-xl font-extrabold text-heading">
                  <School className="h-5 w-5" aria-hidden /> {s.name}
                </span>
                <span className="text-sm text-muted">
                  {s.city ? `${s.city} · ` : ''}
                  {s.classes ?? 0} classes
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function PrincipalPage() {
  return (
    <>
      <Head>
        <title>Your school | Agent Playground for Principals | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <RequireAuth>
        <PrincipalHome />
      </RequireAuth>
    </>
  );
}

import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Plus, Users } from 'lucide-react';
import { CLASS_LIMITS, GRADES, prettyCode } from '@/lib/agentkit';
import { createClass, listClasses, type ClassRow } from '@/lib/classroom/api';
import { RequireAuth } from '@/components/auth/RequireAuth';

/** /teach: a teacher's classes for the Agent Playground (phase 4). */
function TeachHome() {
  const [classes, setClasses] = useState<ClassRow[] | null>(null);
  const [name, setName] = useState('');
  const [grade, setGrade] = useState(4);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => listClasses().then(setClasses).catch((e) => (setError(e.message), setClasses([])));
  useEffect(() => void load(), []);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await createClass(name, grade);
      setName('');
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-muted">Agent Playground · For teachers</p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-extrabold text-heading">Your classes</h1>
          <Link href="/teach/lessons" className="rounded-xl border border-line bg-card px-4 py-2 text-sm font-bold text-heading hover:bg-surface-hover">
            Lessons and printables →
          </Link>
          <Link href="/principal" className="text-sm font-semibold text-link">
            For principals →
          </Link>
        </div>
        <p className="max-w-2xl text-body">
          Make a class, add your students by first name, and print their login cards. Children join at <b>tieedu.in/playground/join</b> with the class code and three pictures: no email or phone needed. You see their stars, who is stuck, and can run the class live.
        </p>
      </header>

      {error && (
        <p role="alert" className="rounded-xl bg-warning-soft p-3 text-sm text-heading">
          {error}
        </p>
      )}

      <form onSubmit={add} className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-card p-4">
        <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-sm font-bold text-heading">
          Class name
          <input id="tc-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={CLASS_LIMITS.className} placeholder="Class 4B" className="rounded-xl border border-line bg-paper px-3 py-2 font-normal" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-heading">
          Grade
          <select id="tc-grade" value={grade} onChange={(e) => setGrade(Number(e.target.value))} className="rounded-xl border border-line bg-paper px-3 py-2 font-normal">
            {GRADES.map((g) => (
              <option key={g} value={g}>
                Class {g}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={!name.trim() || busy} className="inline-flex items-center gap-1 rounded-xl bg-heading px-4 py-2.5 font-bold text-card disabled:opacity-50">
          <Plus className="h-4 w-4" aria-hidden /> Make class
        </button>
      </form>

      {classes === null ? (
        <p className="text-muted">Loading…</p>
      ) : classes.length === 0 ? (
        <p className="text-muted">No classes yet. Make your first one above.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {classes.map((c) => (
            <li key={c.class_id}>
              <Link href={`/teach/${c.class_id}`} className="flex h-full flex-col gap-2 rounded-2xl border border-line bg-card p-5 transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xl font-extrabold text-heading">{c.name}</h2>
                  <span className="rounded-full bg-secondary-soft px-2.5 py-1 font-mono text-sm font-bold text-heading">{prettyCode(c.code)}</span>
                </div>
                <p className="flex items-center gap-1 text-sm text-muted">
                  <Users className="h-4 w-4" aria-hidden /> {c.students ?? 0} students · Class {c.grade}
                  {c.live && <span className="ml-2 rounded-full bg-signal px-2 py-0.5 text-xs font-bold text-on-primary">Live</span>}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function TeachPage() {
  return (
    <>
      <Head>
        <title>Your classes | Agent Playground for Teachers | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <RequireAuth>
        <TeachHome />
      </RequireAuth>
    </>
  );
}

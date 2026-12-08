import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowLeft, Copy, Printer, RefreshCw } from 'lucide-react';
import { deleteSchool, removeClassFromSchool, renewInvite, schoolReport, type SchoolReport } from '@/lib/classroom/api';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { Sheet } from '@/components/common/Sheet';
import { SchoolReportView } from '@/components/teach/SchoolReportView';

/** /principal/[id]: a school's report (aggregates only), invite code and classes (phase 4 part 3). */
function SchoolPage({ id }: { id: string }) {
  const router = useRouter();
  const [r, setR] = useState<SchoolReport | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<null | { kind: 'school' } | { kind: 'class'; id: string; name: string }>(null);
  const load = useCallback(() => schoolReport(id).then((x) => (setR(x), setError(''))).catch((e) => setError(e.message)), [id]);
  useEffect(() => void load(), [load]);
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!r)
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        {error ? (
          <p role="alert" className="text-heading">
            {error}{' '}
            <Link href="/principal" className="font-bold text-link">
              Back
            </Link>
          </p>
        ) : (
          <p className="text-muted">Loading…</p>
        )}
      </div>
    );

  const invite = `${r.school.invite_code.slice(0, 4)}-${r.school.invite_code.slice(4)}`;
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-2">
        <Link href="/principal" className="inline-flex items-center gap-1 text-sm font-semibold text-link">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Your schools
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-extrabold text-heading">
            {r.school.name}
            {r.school.city && <span className="text-xl font-semibold text-muted">, {r.school.city}</span>}
          </h1>
          <Link href={`/teach/print/school?s=${id}`} className="inline-flex items-center gap-1 rounded-xl bg-heading px-4 py-2 font-bold text-card">
            <Printer className="h-4 w-4" aria-hidden /> Print or save as PDF
          </Link>
        </div>
      </header>

      {error && (
        <p role="alert" className="rounded-xl bg-warning-soft p-3 text-sm text-heading">
          {error}
        </p>
      )}

      <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card p-4" aria-label="Invite code for teachers">
        <div className="mr-auto">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">Invite code for teachers</p>
          <p className="font-mono text-2xl font-extrabold tracking-widest text-heading">{invite}</p>
          <p className="text-sm text-muted">Teachers enter it under their class → Settings → School.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            try {
              void navigator.clipboard.writeText(r.school.invite_code).then(() => setCopied(true));
            } catch {
              /* clipboard blocked: the code is on screen */
            }
          }}
          className="inline-flex items-center gap-1 rounded-xl border border-line px-3 py-2 text-sm font-semibold text-heading"
        >
          <Copy className="h-4 w-4" aria-hidden /> {copied ? 'Copied' : 'Copy'}
        </button>
        <button type="button" disabled={busy} onClick={() => void act(() => renewInvite(id))} className="inline-flex items-center gap-1 rounded-xl border border-line px-3 py-2 text-sm font-semibold text-heading" title="The old code stops working; classes already joined stay">
          <RefreshCw className="h-4 w-4" aria-hidden /> New code
        </button>
      </section>

      <SchoolReportView r={r} />

      {r.classes.length > 0 && (
        <section className="flex flex-col gap-2" aria-labelledby="pr-manage">
          <h2 id="pr-manage" className="text-lg font-extrabold text-heading">
            Manage classes
          </h2>
          <ul className="flex flex-wrap gap-2">
            {r.classes.map((c) => (
              <li key={c.class_id}>
                <button type="button" onClick={() => setConfirm({ kind: 'class', id: c.class_id, name: c.name })} className="rounded-xl border border-line px-3 py-1.5 text-sm font-semibold text-heading hover:border-danger">
                  Remove {c.name}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <button type="button" onClick={() => setConfirm({ kind: 'school' })} className="self-start text-sm font-semibold text-danger">
        Delete this school
      </button>

      <Sheet open={!!confirm} onClose={() => setConfirm(null)} title={confirm?.kind === 'school' ? 'Delete this school?' : 'Remove this class?'} side="bottom">
        <div className="flex flex-col gap-3 pb-2">
          <p className="text-sm text-body">{confirm?.kind === 'school' ? 'Classes leave the school but keep everything; only the school and its report go away.' : confirm?.kind === 'class' ? `${confirm.name} leaves the school. The teacher's class and its progress stay as they are.` : ''}</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const cf = confirm;
                setConfirm(null);
                if (cf?.kind === 'school')
                  void act(async () => {
                    await deleteSchool(id);
                    await router.push('/principal');
                  });
                else if (cf?.kind === 'class') void act(() => removeClassFromSchool(id, cf.id));
              }}
              className="rounded-xl bg-danger px-4 py-2 font-bold text-white"
            >
              {confirm?.kind === 'school' ? 'Delete school' : 'Remove'}
            </button>
            <button type="button" onClick={() => setConfirm(null)} className="rounded-xl border border-line px-4 py-2 font-semibold text-heading">
              Cancel
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}

export default function PrincipalSchoolPage() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  return (
    <>
      <Head>
        <title>School report | Agent Playground for Principals | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <RequireAuth>{id ? <SchoolPage id={id} /> : null}</RequireAuth>
    </>
  );
}

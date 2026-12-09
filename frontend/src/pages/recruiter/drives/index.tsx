import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Building2, ChevronRight, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, Skeleton } from '@/components/ui';
import { recruiterDrives, type RecruiterDriveRow } from '@/lib/placementCloudApi';

/**
 * Campus drives for a TiEEdu-verified recruiter (P6c). A college gives the
 * recruiter access to one drive at a time; inside, they see only students who
 * agreed to share their profile with the company.
 */

const fmt = (d: string | null) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Date not set');

export default function RecruiterDrivesPage() {
  const { user, loading } = useAuth();
  const [data, setData] = useState<{ company: string; drives: RecruiterDriveRow[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const uid = user?.id;
  useEffect(() => {
    if (loading || !uid) return;
    recruiterDrives().then(setData).catch((e) => setErr(e?.message || 'This page could not be loaded.'));
  }, [loading, uid]);

  return (
    <>
      <Head>
        <title>Campus drives · TiEEdu for recruiters</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <main className="mx-auto w-full max-w-[900px] px-4 pb-14 pt-6 sm:px-6 sm:pt-10">
        <p className="eyebrow text-link">For recruiters</p>
        <h1 className="mt-1 font-display text-3xl font-bold text-heading sm:text-4xl">Campus drives</h1>
        <p className="mt-2 text-base text-body">
          {data?.company ? `${data.company}: drives` : 'Drives'} that a college placement cell has opened to you. You see students who agreed to share their profile with your company.
        </p>

        {!loading && !user && (
          <Card pad="lg" className="mt-6 text-center">
            <p className="font-display text-xl font-bold text-heading">Sign in to continue</p>
            <Button href="/login?next=%2Frecruiter%2Fdrives" className="mt-4">Sign in</Button>
          </Card>
        )}
        {user && !data && !err && <Skeleton className="mt-6 h-40 w-full rounded-card" />}
        {err && (
          <Card pad="lg" className="mt-6">
            <p className="text-body">{err}</p>
            <Button href="/recruiters" kind="secondary" className="mt-3">Recruiter account</Button>
          </Card>
        )}
        {data && data.drives.length === 0 && (
          <Card pad="lg" className="mt-6">
            <p className="font-semibold text-heading">No drives yet</p>
            <p className="mt-1 text-sm text-muted">When a college gives you access to a drive, it appears here.</p>
          </Card>
        )}
        {data && data.drives.length > 0 && (
          <ul className="mt-6 space-y-3">
            {data.drives.map((d) => (
              <li key={d.id}>
                <Link href={`/recruiter/drives/${d.id}`} className="focus-ring block rounded-card">
                  <Card className="flex items-center gap-4 hover:border-line-strong">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-ink text-white">
                      <Building2 className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-lg font-bold text-heading">{d.college}</span>
                      <span className="block text-sm text-muted">
                        {d.role} · {fmt(d.drive_date)}
                        {d.pool_id ? ' · TiEEdu pool drive' : ''}
                        {d.status !== 'open' ? ` · ${d.status}` : ''}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-sm text-body">
                      <Users className="h-4 w-4" aria-hidden /> <span className="tabular-nums">{d.candidates}</span>
                    </span>
                    <ChevronRight className="h-5 w-5 text-muted" aria-hidden />
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}

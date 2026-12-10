import React, { useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { Card, Loading, PpLink, usePpMe } from '@/components/pp/PpShell';
import { ppGo } from '@/lib/ppHost';

/** Home: straight to the student's programme, or a picker when there are several. */
export default function PpHome() {
  const { me, loading } = usePpMe();
  const router = useRouter();
  const active = (me?.programmes || []).filter((p) => p.active);

  useEffect(() => {
    if (active.length === 1) ppGo(router, `/pp/${active[0].slug}`);
  }, [active.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="min-h-screen bg-[#f7f6f2] px-4 py-10 dark:bg-slate-950">
      <Head>
        <title>TiEEdu Prep</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className="mx-auto max-w-md">
        {loading || active.length === 1 ? (
          <Loading />
        ) : active.length === 0 ? (
          <Card className="text-center">
            <h1 className="font-semibold">No active programme</h1>
            <p className="mt-1 text-sm text-slate-500">Your access may have ended. Contact your TPO or the TiEEdu team.</p>
          </Card>
        ) : (
          <>
            <h1 className="mb-4 text-lg font-semibold">Your programmes</h1>
            <div className="space-y-3">
              {active.map((p) => (
                <PpLink key={p.slug} href={`/pp/${p.slug}`} className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900">
                  <div className="font-medium">{p.name}</div>
                  <div className="text-xs text-slate-500">{p.company}</div>
                </PpLink>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

import React, { useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { Card, Loading, PpLink, usePpMe } from '@/components/pp/PpShell';
import { ppGo } from '@/lib/ppHost';
import s from '@/components/pp/pp.module.css';

/** Home: straight to the student's programme, or a picker when there are several. */
export default function PpHome() {
  const { me, loading } = usePpMe();
  const router = useRouter();
  const active = (me?.programmes || []).filter((p) => p.active);

  useEffect(() => {
    if (active.length === 1) ppGo(router, `/pp/${active[0].slug}`);
  }, [active.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`${s.root} px-4 py-12`}>
      <Head>
        <title>TiEEdu Prep</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className="mx-auto max-w-md">
        {loading || active.length === 1 ? (
          <Loading />
        ) : active.length === 0 ? (
          <Card className="text-center">
            <h1 className="text-xl font-extrabold">No active programme</h1>
            <p className="mt-1 text-[15px] text-[#5c6e66]">Your access may have ended. Contact your TPO or the TiEEdu team.</p>
          </Card>
        ) : (
          <>
            <h1 className="mb-5 text-2xl font-extrabold">Your programmes</h1>
            <div className="space-y-3">
              {active.map((p) => (
                <PpLink key={p.slug} href={`/pp/${p.slug}`} className={`${s.card} block p-5 transition hover:-translate-y-0.5`}>
                  <div className="text-lg font-extrabold">{p.name}</div>
                  <div className="text-sm text-[#5c6e66]">{p.company}</div>
                </PpLink>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

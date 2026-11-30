import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { buildMadeMission, getSandbox, type Mission } from '@/lib/agentkit';
import { Workbench } from '@/components/playground/Workbench';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { getMade } from '@/lib/playground/made';

/** /playground/made/[id]: play a community mission in the editor (full screen). Scored on the server. */
export default function PlayMade() {
  const { query, isReady } = useRouter();
  const id = typeof query.id === 'string' ? query.id : '';
  const [state, setState] = useState<{ mission: Mission; by: string } | null | undefined>(undefined);
  useEffect(() => {
    if (!isReady) return;
    getMade(id).then(
      (m) => {
        const sb = getSandbox(m.world);
        setState(sb ? { mission: buildMadeMission(m, sb), by: m.maker_name } : null);
      },
      () => setState(null)
    );
  }, [id, isReady]);
  if (state === undefined) return <div className="min-h-[100dvh] animate-pulse bg-[#FFF8EE]" />;
  if (!state)
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-[#FFF8EE] p-6 text-center">
        <div className="flex flex-col gap-3">
          <h1 className="text-2xl font-extrabold">This mission is not out yet</h1>
          <Link href="/playground/made" className="font-bold text-[#5B3F9E]">
            See community missions →
          </Link>
        </div>
      </div>
    );
  return (
    <>
      <Head>
        <title>{`${state.mission.title} | Community mission | TiEEdu`}</title>
        <meta name="robots" content="noindex" />
      </Head>
      <ErrorBoundary area="playground">
        <Workbench key={state.mission.id} mission={state.mission} madeBy={state.by} />
      </ErrorBoundary>
    </>
  );
}

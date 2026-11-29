import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { arenaById, type Mission } from '@/lib/agentkit';
import { Workbench } from '@/components/playground/Workbench';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { getArena } from '@/lib/playground/arena';

/** /playground/arena/build: this week's Arena scenario in the editor (full screen). */
export default function ArenaBuild() {
  const [mission, setMission] = useState<Mission | null | undefined>(undefined);
  useEffect(() => {
    getArena().then(
      (a) => setMission(arenaById(a.scenario.id) || null),
      () => setMission(null)
    );
  }, []);
  if (mission === undefined) return <div className="min-h-[100dvh] animate-pulse bg-[#FFF8EE]" />;
  if (!mission)
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-[#FFF8EE] p-6 text-center">
        <div className="flex flex-col gap-3">
          <h1 className="text-2xl font-extrabold">The Arena could not be opened</h1>
          <Link href="/playground/arena" className="font-bold text-[#5B3F9E]">
            Back to the Arena →
          </Link>
        </div>
      </div>
    );
  return (
    <>
      <Head>
        <title>{`${mission.title} | Weekly Arena | TiEEdu`}</title>
        <meta name="robots" content="noindex" />
      </Head>
      <ErrorBoundary area="playground">
        <Workbench key={mission.id} mission={mission} />
      </ErrorBoundary>
    </>
  );
}

import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { getMission } from '@/lib/agentkit';
import { Workbench } from '@/components/playground/Workbench';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';

/** /playground/m/[id]: one mission's workbench (full screen, no site chrome). */
export default function MissionPage() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const mission = id ? getMission(id) : undefined;

  if (!router.isReady) return null;
  if (!mission)
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-paper p-6 text-center">
        <div className="flex flex-col gap-3">
          <h1 className="text-2xl font-extrabold text-heading">This mission does not exist</h1>
          <Link href="/playground" className="font-bold text-link">
            See all missions →
          </Link>
        </div>
      </div>
    );

  return (
    <>
      <Head>
        <title>{`${mission.title} | Agent Playground | TiEEdu`}</title>
        <meta name="robots" content="noindex" />
      </Head>
      <ErrorBoundary area="playground">
        <Workbench key={mission.id} mission={mission} />
      </ErrorBoundary>
    </>
  );
}

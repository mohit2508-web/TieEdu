import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { getLab, isOpenLabId, openLab, type Lab } from '@/lib/agentkit';
import { openAgentName } from '@/lib/studio/openAgents';
import { findLab } from '@/lib/studio/labsApi';
import { StudioWorkbench } from '@/components/studio/StudioWorkbench';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';

/** /studio/lab/[id]: one Pro Studio lab (full screen). */
export default function LabPage() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const [ownName, setOwnName] = useState<string | undefined>(undefined);
  useEffect(() => setOwnName(id && isOpenLabId(id) ? openAgentName(id) : undefined), [id]);
  // An open lab id is the learner's own agent: show its name.
  const builtIn = useMemo(() => (id ? (isOpenLabId(id) ? openLab(id, ownName || 'My agent') : getLab(id)) : undefined), [id, ownName]);
  // Labs published from the authoring studio come from the server (public parts only).
  const [remote, setRemote] = useState<{ id: string; lab?: Lab } | null>(null);
  useEffect(() => {
    if (!id || builtIn) return;
    let live = true;
    findLab(id).then((lab) => live && setRemote({ id, lab }));
    return () => {
      live = false;
    };
  }, [id, builtIn]);
  const lab = builtIn || (remote?.id === id ? remote.lab : undefined);
  if (!router.isReady || (!builtIn && remote?.id !== id)) return null;
  if (!lab)
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-paper p-6 text-center">
        <div className="flex flex-col gap-3">
          <h1 className="text-2xl font-extrabold text-heading">This lab does not exist</h1>
          <Link href="/studio" className="font-bold text-link">
            See all labs →
          </Link>
        </div>
      </div>
    );
  return (
    <>
      <Head>
        <title>{`${lab.title} | Pro Studio | TiEEdu`}</title>
        <meta name="robots" content="noindex" />
      </Head>
      <ErrorBoundary area="studio">
        <StudioWorkbench key={lab.id} lab={lab} />
      </ErrorBoundary>
    </>
  );
}

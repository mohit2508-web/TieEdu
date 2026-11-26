import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { getLab } from '@/lib/agentkit';
import { StudioWorkbench } from '@/components/studio/StudioWorkbench';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';

/** /studio/lab/[id]: one Pro Studio lab (full screen). */
export default function LabPage() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const lab = id ? getLab(id) : undefined;
  if (!router.isReady) return null;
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

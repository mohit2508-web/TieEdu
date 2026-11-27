import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { FREE_WORLDS, FREE_WORLD_TEXT, freeMission, getSandbox } from '@/lib/agentkit';
import type { BWorkspace, KidAgent } from '@/lib/agentkit';
import { Workbench } from '@/components/playground/Workbench';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { agentShareUrl, createAgent, getAgent, readSharedAgent, syncAgents, updateAgent } from '@/lib/playground/agents';
import { readLang, type Lang } from '@/lib/playground/i18n';
import { PublishDialog } from '@/components/playground/PublishDialog';
import { useAuth } from '@/context/AuthContext';

/**
 * /playground/a/[id]: build your own agent (plan §17, phase B). Full screen.
 * /playground/a/shared#a=… opens someone's shared agent to try and copy.
 */
export default function MyAgentPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const [lang, setLang] = useState<Lang>('en');
  const [agent, setAgent] = useState<KidAgent | null | undefined>(undefined);
  const [shared, setShared] = useState<ReturnType<typeof readSharedAgent>>(null);
  const [publishing, setPublishing] = useState<KidAgent | null>(null);

  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    if (!router.isReady) return;
    if (id === 'shared') {
      setShared(readSharedAgent(window.location.hash));
      setAgent(null);
      return;
    }
    setAgent(getAgent(id));
  }, [router.isReady, id]);
  // A signed-in learner may have made this agent on another device.
  useEffect(() => {
    if (loading || id === 'shared' || !router.isReady) return;
    void syncAgents(!!user).then(() => setAgent((a) => a ?? getAgent(id)));
  }, [loading, user, id, router.isReady]);

  const worldId = agent?.world || shared?.world || '';
  const sandbox = worldId ? getSandbox(worldId) : undefined;
  const mission = useMemo(() => (sandbox && FREE_WORLDS.some((w) => w.id === sandbox.id) ? freeMission(sandbox) : undefined), [sandbox]);

  if (!router.isReady || agent === undefined) return null;
  if (!mission || (!agent && !shared))
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-paper p-6 text-center">
        <div className="flex flex-col gap-3">
          <h1 className="text-2xl font-extrabold text-heading">{id === 'shared' ? 'This link has no agent in it' : 'This agent is not on this device'}</h1>
          <p className="text-muted">{id === 'shared' ? 'Ask for the link again.' : 'Sign in to open agents saved on your account.'}</p>
          <Link href="/playground" className="font-bold text-link">
            Go to the playground →
          </Link>
        </div>
      </div>
    );

  const worldTitle = FREE_WORLD_TEXT[worldId]?.title[lang] || worldId;
  const a = agent;
  return (
    <>
      <Head>
        <title>{`${a ? a.name : shared!.name} | Agent Playground | TiEEdu`}</title>
        <meta name="robots" content="noindex" />
      </Head>
      <ErrorBoundary area="playground">
        {a ? (
          <Workbench
            key={a.id}
            mission={mission}
            free={{
              name: a.name,
              emoji: a.emoji,
              tint: a.tint,
              worldTitle,
              initial: (a.workspace as BWorkspace) || null,
              onSave: (ws) => updateAgent(a.id, { workspace: ws }),
              onRename: (name) => setAgent(updateAgent(a.id, { name })),
              shareLink: () => agentShareUrl(window.location.origin, getAgent(a.id) || a),
              onPublish: (ws) => setPublishing((ws ? updateAgent(a.id, { workspace: ws }) : null) || getAgent(a.id) || a),
            }}
          />
        ) : (
          <Workbench
            key="shared"
            mission={mission}
            free={{
              name: shared!.name,
              emoji: shared!.emoji,
              tint: shared!.tint,
              worldTitle,
              initial: (shared!.workspace as BWorkspace) || null,
              shared: true,
              onSaveCopy: (ws) => {
                const made = createAgent({ name: shared!.name, emoji: shared!.emoji, tint: shared!.tint, world: worldId, workspace: ws ?? shared!.workspace });
                if ('id' in made) void router.replace(`/playground/a/${made.id}`);
              },
            }}
          />
        )}
      </ErrorBoundary>
      {publishing && <PublishDialog agent={publishing} lang={lang} onClose={() => setPublishing(null)} />}
    </>
  );
}

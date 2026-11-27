import React from 'react';
import type { Mission, SandboxDef, Trace } from '@/lib/agentkit';
import type { HomeState } from '@/lib/agentkit/worlds/home';
import type { CityState } from '@/lib/agentkit/worlds/city';
import type { CanteenState } from '@/lib/agentkit/worlds/canteen';
import type { Lang } from '@/lib/playground/i18n';
import { HomeWorld } from './HomeWorld';
import { CityWorld } from './CityWorld';
import { CanteenWorld } from './CanteenWorld';
import { ChatWorld } from './ChatWorld';

/** The right picture for each kids' world, at the moment shown. Used by the editor and the gallery's Try it. */
export function WorldView({ sandbox, state, trace, at, mission, lang }: { sandbox: SandboxDef<any>; state: unknown; trace: Trace; at: number; mission: Mission; lang: Lang }) {
  if (sandbox.id === 'home') return <HomeWorld state={state as HomeState} trace={trace} at={at} lang={lang} />;
  if (sandbox.id === 'city') return <CityWorld state={state as CityState} lang={lang} />;
  if (sandbox.id === 'canteen') return <CanteenWorld state={state as CanteenState} trace={trace} at={at} sandbox={sandbox} mission={mission} lang={lang} />;
  return <ChatWorld trace={trace} at={at} sandbox={sandbox} mission={mission} lang={lang} />;
}

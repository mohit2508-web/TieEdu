// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * A blank world for professionals (plan §17, phase B part 2): no built-in
 * tools or data. The learner brings their own: HTTP tools (OpenAPI import),
 * documents and a prompt, and talks to the agent in Try it.
 */

import { defineSandbox } from '../sandbox';

export const blank = defineSandbox<Record<string, never>>({
  id: 'blank',
  family: 'general',
  title: 'Your own agent',
  band: 'pro',
  version: 1,
  create: () => ({}),
  observe: () => ({}),
  tools: {},
  goals: {},
  safety: {},
  eventTypes: [{ id: 'message', label: { en: 'a message comes', hi: 'कोई संदेश आए' } }],
});

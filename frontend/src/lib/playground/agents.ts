/**
 * My Agents (plan §17, phase B). Every agent is kept on this device, so it
 * works offline and without an account. A signed-in learner's agents are
 * also kept on the account; the newer copy of each agent wins.
 */

import { apiFetch, API_BASE_URL } from '@/lib/api';
import { AGENT_EMOJI, AGENT_LIMITS, AGENT_TINTS, type AgentTint, type KidAgent } from '@/lib/agentkit';

const KEY = 'tieedu.pg.v1.agents';
const EVENT = 'tieedu-agents';

function readAll(): KidAgent[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}
function writeAll(list: KidAgent[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or off: the agent stays in this page only */
  }
  try {
    window.dispatchEvent(new Event(EVENT));
  } catch {
    /* no window */
  }
}

export const onAgentsChange = (fn: () => void) => {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
};

export const listAgents = () => readAll().sort((a, b) => b.updated_at.localeCompare(a.updated_at));
export const getAgent = (id: string) => readAll().find((a) => a.id === id) || null;

const newId = () => {
  try {
    return `ag-${crypto.randomUUID().slice(0, 18)}`;
  } catch {
    return `ag-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  }
};

export function createAgent(input: { name: string; emoji: string; tint: AgentTint; world: string; workspace?: unknown }): KidAgent | { error: string } {
  const list = readAll();
  if (list.length >= AGENT_LIMITS.perUser) return { error: `You can keep up to ${AGENT_LIMITS.perUser} agents. Delete one first.` };
  const now = new Date().toISOString();
  const a: KidAgent = {
    id: newId(),
    name: input.name.trim().slice(0, AGENT_LIMITS.name) || 'My agent',
    emoji: (AGENT_EMOJI as readonly string[]).includes(input.emoji) ? input.emoji : '🤖',
    tint: (AGENT_TINTS as readonly string[]).includes(input.tint) ? input.tint : 'sun',
    world: input.world,
    workspace: input.workspace ?? null,
    created_at: now,
    updated_at: now,
  };
  writeAll([a, ...list]);
  void pushOne(a);
  return a;
}

export function updateAgent(id: string, patch: Partial<Pick<KidAgent, 'name' | 'emoji' | 'tint' | 'workspace'>>) {
  const list = readAll();
  const i = list.findIndex((a) => a.id === id);
  if (i < 0) return null;
  const next: KidAgent = { ...list[i], ...patch, name: (patch.name ?? list[i].name).trim().slice(0, AGENT_LIMITS.name) || list[i].name, updated_at: new Date().toISOString() };
  list[i] = next;
  writeAll(list);
  schedulePush(next);
  return next;
}

export function duplicateAgent(id: string) {
  const a = getAgent(id);
  if (!a) return null;
  return createAgent({ name: `${a.name} (copy)`.slice(0, AGENT_LIMITS.name), emoji: a.emoji, tint: a.tint, world: a.world, workspace: a.workspace });
}

export function deleteAgent(id: string) {
  writeAll(readAll().filter((a) => a.id !== id));
  if (signedIn) void apiFetch(`${API_BASE_URL}/playground/agents/${id}`, { method: 'DELETE' }).catch(() => {});
}

// ---- account sync ----

let signedIn = false;
const timers = new Map<string, ReturnType<typeof setTimeout>>();

async function pushOne(a: KidAgent) {
  if (!signedIn) return;
  try {
    const r = await apiFetch(`${API_BASE_URL}/playground/agents/${a.id}`, { method: 'PUT', body: JSON.stringify(a) });
    if (!r.ok) return;
    const b = await r.json();
    // The account had a newer copy (edited on another device): take it.
    if (b.kept === 'server' && b.agent) mergeIn([b.agent]);
  } catch {
    /* offline: it goes up on the next sync */
  }
}

function schedulePush(a: KidAgent) {
  if (!signedIn) return;
  clearTimeout(timers.get(a.id));
  timers.set(a.id, setTimeout(() => void pushOne(a), 2500));
}

function mergeIn(remote: KidAgent[]) {
  const local = readAll();
  const byId = new Map(local.map((a) => [a.id, a]));
  let changed = false;
  for (const r of remote) {
    const l = byId.get(r.id);
    if (!l || Date.parse(r.updated_at) > Date.parse(l.updated_at)) {
      byId.set(r.id, r);
      changed = true;
    }
  }
  if (changed) writeAll([...byId.values()]);
}

/** Bring the device and the account in step: newer copies win both ways. */
export async function syncAgents(isSignedIn: boolean) {
  signedIn = isSignedIn;
  if (!isSignedIn) return;
  try {
    const r = await apiFetch(`${API_BASE_URL}/playground/agents`);
    if (!r.ok) return;
    const remote: KidAgent[] = (await r.json()).agents || [];
    mergeIn(remote);
    const rmap = new Map(remote.map((a) => [a.id, a]));
    for (const l of readAll()) {
      const r2 = rmap.get(l.id);
      if (!r2 || Date.parse(l.updated_at) > Date.parse(r2.updated_at)) await pushOne(l);
    }
  } catch {
    /* offline: try again next time */
  }
}

// ---- share links (no account needed; the agent rides in the URL hash) ----

function toB64Url(s: string) {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64Url(s: string) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export const MAX_AGENT_SHARE = 24_000;

export function agentShareUrl(origin: string, a: KidAgent) {
  const payload = toB64Url(JSON.stringify({ n: a.name, e: a.emoji, t: a.tint, w: a.world, ws: a.workspace }));
  return `${origin}/playground/a/shared#a=${payload}`;
}

export function readSharedAgent(hash: string): { name: string; emoji: string; tint: AgentTint; world: string; workspace: unknown } | null {
  const m = /(?:^#|&)a=([A-Za-z0-9_-]+)/.exec(hash);
  if (!m || m[1].length > MAX_AGENT_SHARE) return null;
  try {
    const o = JSON.parse(fromB64Url(m[1]));
    if (!o || typeof o !== 'object') return null;
    return { name: String(o.n || 'Shared agent').slice(0, AGENT_LIMITS.name), emoji: String(o.e || '🤖'), tint: (AGENT_TINTS as readonly string[]).includes(o.t) ? o.t : 'sun', world: String(o.w || 'home'), workspace: o.ws ?? null };
  } catch {
    return null;
  }
}

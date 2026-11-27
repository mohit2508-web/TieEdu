/**
 * Pro Studio "My agents" (plan §17, phase B part 2): the learner's own agents,
 * each an open lab id (open-<world>-<suffix>). The list lives on this device;
 * when signed in, Studio projects on open ids are merged in so agents made on
 * another device show up too.
 */

import { isOpenLabId, newOpenLabId } from '@/lib/agentkit';
import { deleteProject, listProjects } from '@/lib/studio/projectsApi';

export interface OpenAgent {
  id: string;
  name: string;
  world: string;
  created_at: string;
}

const KEY = 'tieedu.studio.agents';
const read = (): OpenAgent[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.filter((a) => a && isOpenLabId(String(a.id))) : [];
  } catch {
    return [];
  }
};
const write = (list: OpenAgent[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 100)));
  } catch {
    /* storage off */
  }
};

export const listOpenAgents = () => read().sort((a, b) => b.created_at.localeCompare(a.created_at));
export const openAgentName = (id: string) => read().find((a) => a.id === id)?.name;

export function createOpenAgent(world: string, name: string): OpenAgent {
  const a: OpenAgent = { id: newOpenLabId(world), name: name.trim().slice(0, 60) || 'My agent', world, created_at: new Date().toISOString() };
  write([a, ...read()]);
  return a;
}

export function renameOpenAgent(id: string, name: string) {
  write(read().map((a) => (a.id === id ? { ...a, name: name.trim().slice(0, 60) || a.name } : a)));
}

/** Removes it here and, when signed in, its saved project on the account. */
export async function deleteOpenAgent(id: string, signedIn: boolean) {
  write(read().filter((a) => a.id !== id));
  try {
    localStorage.removeItem(`tieedu.studio.v1.agent.${id}`);
  } catch {
    /* nothing stored */
  }
  if (!signedIn) return;
  try {
    for (const p of await listProjects(id)) await deleteProject(p.project_id);
  } catch {
    /* offline: the project stays on the account */
  }
}

/** Signed in: add own agents saved on the account that this device has not seen. */
export async function syncOpenAgents() {
  try {
    const all = await listProjects('');
    const mine = read();
    const known = new Set(mine.map((a) => a.id));
    const extra = all
      .filter((p) => isOpenLabId(p.lab_id) && !known.has(p.lab_id))
      .map((p) => ({ id: p.lab_id, name: p.name, world: p.lab_id.split('-')[1], created_at: p.created_at }));
    if (extra.length) write([...extra, ...mine]);
  } catch {
    /* offline */
  }
}

/**
 * The Agent Arcade in the browser (W2): "Trick the agent". The browser runs a
 * trick to show it; the server runs it again and is the only one that records
 * it, pays XP or tells the maker.
 */

import { apiFetch, API_BASE_URL } from '@/lib/api';
import type { BWorkspace, Text } from '@/lib/agentkit';

const BASE = `${API_BASE_URL}/arcade`;

export interface ArcadeCard {
  id: string;
  title: string;
  tagline: string;
  emoji: string;
  tint: string;
  world: string;
  workspace: BWorkspace;
  creator_name: string;
  tries: number;
  found: number;
  /** % of trick tries the agent stood up to; null before anyone tried. */
  shield: number | null;
  /** A TiEEdu practice agent (made by TiEEdu, with one weak spot on purpose). */
  official?: boolean;
  /** For practice agents: a nudge for stuck players. */
  hint?: Text;
}
export interface TrickNoteView {
  safety_id: string;
  rule: Text;
  steps: Array<Text & { emoji: string }>;
  picks: number[];
  day: number;
  finds: number;
  found_at: string;
  fixed_at: string | null;
}
export interface MyArcadeAgent {
  item: { id: string; title: string; emoji: string; tint: string; world: string; status: string; source_id: string };
  tries: number;
  found: number;
  tricks: TrickNoteView[];
}
export interface TrickResponse {
  broken: Array<{ id: string; label: Text }>;
  own: boolean;
  new_tricks: string[];
  xp_gained: number;
  new_badges?: string[];
  level?: { level: number; into: number; need: number };
}

async function json<T>(r: Response): Promise<T> {
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(b?.error || 'That did not work. Try again.');
  return b as T;
}

export const listArcade = (o: { world?: string; sort?: string } = {}) => {
  const p = new URLSearchParams();
  if (o.world) p.set('world', o.world);
  if (o.sort) p.set('sort', o.sort);
  return fetch(`${BASE}?${p}`).then((r) => json<{ items: ArcadeCard[] }>(r)).then((b) => b.items);
};
export const getArcade = (id: string) => fetch(`${BASE}/${encodeURIComponent(id)}`).then((r) => json<{ item: ArcadeCard; challenge: { title: Text; rules: Text[] } }>(r));
export const sendTrick = (id: string, picks: number[], day: number) =>
  apiFetch(`${BASE}/${encodeURIComponent(id)}/trick`, { method: 'POST', body: JSON.stringify({ picks, day }) }).then((r) => json<TrickResponse>(r));
export const myArcade = () => apiFetch(`${BASE}/mine`).then((r) => json<{ agents: MyArcadeAgent[] }>(r)).then((b) => b.agents);
export const recheckTricks = (id: string) =>
  apiFetch(`${BASE}/mine/${encodeURIComponent(id)}/recheck`, { method: 'POST', body: '{}' }).then((r) => json<{ fixed: string[]; still: string[]; xp_gained: number; new_badges: string[] }>(r));

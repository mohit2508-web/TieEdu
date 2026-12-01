/** Squads in the browser (W4). Every rule is checked on the server. */

import { apiFetch, API_BASE_URL } from '@/lib/api';
import type { KidAgent, MyBotLook, TeamUp, Text } from '@/lib/agentkit';

const BASE = `${API_BASE_URL}/squads`;

export interface SquadView {
  name: string;
  emoji: string;
  code: string;
  minors: boolean;
  mine: boolean;
  size: number;
  max: number;
  members: Array<{ you: boolean; name: string; bot: MyBotLook; role: { id: string; name: Text; job: Text }; xp_week: number }>;
  xp_week: number;
  feed: Array<{ name: string; you: boolean; emoji: string; text: Text; at: string }>;
}
export interface SquadResponse {
  squad: SquadView | null;
  name_choices: string[];
}

async function json<T>(r: Response): Promise<T> {
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(b?.error || 'That did not work. Try again.');
  return b as T;
}
const post = (path: string, body: unknown = {}) => apiFetch(`${BASE}${path}`, { method: 'POST', body: JSON.stringify(body) }).then((r) => json<SquadResponse>(r));

export const mySquad = () => apiFetch(`${BASE}/mine`).then((r) => json<SquadResponse>(r));
export const makeSquad = (name: string, emoji: string) => post('', { name, emoji });
export const joinSquad = (code: string) => post('/join', { code });
export const leaveSquad = () => post('/mine/leave');
export const squadMessage = (msg: string) => post('/mine/message', { msg });
export const newSquadCode = () => post('/mine/code');
export const squadTeamUps = () => apiFetch(`${BASE}/mine/teamups`).then((r) => json<{ teamups: TeamUp[] }>(r)).then((b) => b.teamups);
export const borrowAgent = (key: string) => apiFetch(`${BASE}/mine/borrow`, { method: 'POST', body: JSON.stringify({ key }) }).then((r) => json<{ agent: KidAgent }>(r)).then((b) => b.agent);

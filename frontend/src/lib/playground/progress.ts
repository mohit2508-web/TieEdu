/**
 * Per-device progress for the playground: each mission's blocks and best
 * stars. Kept in localStorage so a child never loses work, even offline
 * (plan §3.5). Server sync arrives with accounts for schools (phase 4).
 * Every access is wrapped: storage can be missing or full.
 */

import type { AgentSpec, BWorkspace } from '@/lib/agentkit';
import { readClassSession } from '@/lib/classroom/api';

const BASE = 'tieedu.pg.v1';
/**
 * A child signed in to a class keeps work under their own key: school lab
 * computers are shared, and one child must never open another's blocks.
 */
const prefix = () => {
  const s = readClassSession();
  return s ? `${BASE}.s.${s.student_id}` : BASE;
};

const read = <T,>(k: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};

export const loadWork = (missionId: string) => read<BWorkspace | null>(`${prefix()}.work.${missionId}`, null);
export const saveWork = (missionId: string, ws: BWorkspace) => write(`${prefix()}.work.${missionId}`, ws);
export const clearWork = (missionId: string) => {
  try {
    localStorage.removeItem(`${prefix()}.work.${missionId}`);
  } catch {
    /* nothing to clear */
  }
};

export const getStars = () => read<Record<string, number>>(`${prefix()}.stars`, {});
export function recordStars(missionId: string, stars: number) {
  const all = getStars();
  if ((all[missionId] || 0) >= stars) return all;
  all[missionId] = stars;
  write(`${prefix()}.stars`, all);
  return all;
}

// Share links carry the agent in the URL hash: no account or server needed,
// and the hash never reaches our server logs. The spec is data, validated on open.
function toB64Url(s: string) {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64Url(s: string) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export const MAX_SHARE_CHARS = 12_000;

export function shareUrl(origin: string, missionId: string, spec: AgentSpec) {
  return `${origin}/playground/m/${missionId}#agent=${toB64Url(JSON.stringify(spec))}`;
}

export function readSharedSpec(hash: string): unknown | null {
  const m = /(?:^#|&)agent=([A-Za-z0-9_-]+)/.exec(hash);
  if (!m || m[1].length > MAX_SHARE_CHARS) return null;
  try {
    return JSON.parse(fromB64Url(m[1]));
  } catch {
    return null;
  }
}

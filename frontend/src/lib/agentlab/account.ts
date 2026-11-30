/**
 * The Agent Lab account in the browser (AGENT_LAB_MASTER_PLAN.md W1).
 * The server scores runs and is the only one that grants stars, XP and
 * badges; this file only asks and shows. Signed-out learners keep playing
 * on this device exactly as before.
 */

import { useCallback, useEffect, useState } from 'react';
import { apiFetch, API_BASE_URL } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { getStars } from '@/lib/playground/progress';
import type { AgentSpec, GlitchCard, IdeaCard, LabBand, MyBotLook, SeasonReward, Text } from '@/lib/agentkit';

export type Consent = 'not_needed' | 'none' | 'pending' | 'granted';
export interface LabQuestView {
  id: string;
  qkey: string;
  text: string;
  hi: string;
  goal: number;
  progress: number;
  done: boolean;
  xp: number;
}
export interface LabMe {
  profile: { band: LabBand | null; display_name: string | null; avatar: { emoji: string; tint: string } | null; consent: Consent; guardian_email_hint: string | null };
  can_share: boolean;
  stars: Record<string, number>;
  xp: number;
  level: { level: number; into: number; need: number };
  badges: string[];
  new_badges: string[];
  quests: { daily: LabQuestView; weekly: LabQuestView };
  stats: { stars: number; perfect: number; runs: number; streak: number; quests_done: number; agents: number };
  name_choices: string[];
  /** Predict missions already guessed: mission id → right on the first try. */
  predicted: Record<string, boolean>;
  summary_on: boolean;
  /** This season (or the next one), and tiers reached per season. */
  season: SeasonView | null;
  seasons: Record<string, number>;
  board_hidden: boolean;
  bot: MyBotLook;
  bot_owned: string[];
  coins: number;
}
export interface LabRunResult {
  stars: number;
  best: number;
  xp_gained: number;
  xp: number;
  level: { level: number; into: number; need: number };
  quests_done: string[];
  new_badges: string[];
  coins_gained?: number;
  /** Boss levels: the server's verdict on its secret days. */
  boss?: { secret_days: number; passed: boolean };
}

const BASE = `${API_BASE_URL}/agentlab`;
const EVENT = 'tieedu-agentlab';
const MERGED_KEY = 'tieedu.al.merged';

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await apiFetch(BASE + path, init);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body?.error || 'That did not work. Try again.');
  return body as T;
}

let cache: LabMe | null = null;
const announce = (me: LabMe | null) => {
  cache = me;
  try {
    window.dispatchEvent(new CustomEvent(EVENT, { detail: me }));
  } catch {
    /* no window */
  }
};

export const fetchLabMe = async () => {
  const me = await call<LabMe>('/me');
  announce(me);
  return me;
};
export const saveLabProfile = async (body: { band?: LabBand; display_name?: string; avatar?: { emoji: string; tint: string }; board_hidden?: boolean }) => {
  const me = await call<LabMe>('/me/profile', { method: 'PUT', body: JSON.stringify(body) });
  announce(me);
  return me;
};
export const saveBotLook = async (look: MyBotLook) => {
  const me = await call<LabMe>('/me/bot', { method: 'PUT', body: JSON.stringify({ look }) });
  announce(me);
  return me;
};
export const buyBotPart = async (part: string) => {
  const me = await call<LabMe>('/me/bot/buy', { method: 'POST', body: JSON.stringify({ part }) });
  announce(me);
  return me;
};
export interface AgentCardView { id: string; title: string; emoji: string; tint: string; world: string; status: string; likes: number; remixes: number; tries: number; found: number; shield: number | null }
export const fetchCards = () => call<{ ideas: IdeaCard[]; glitches: GlitchCard[]; agents: AgentCardView[] }>('/me/cards');
/** A Team Board run, scored on the server (stars, XP, badges). */
export const runTeamOnServer = (mission_id: string, members: Array<{ name: string; starter?: string; workspace?: unknown }>, routes: Array<{ on: string; to: string }>) =>
  call<{ stars: number; best: number; xp_gained: number; new_badges: string[] }>('/me/team-runs', { method: 'POST', body: JSON.stringify({ mission_id, members, routes }) });
/** Maker Test Bench: the server runs the learner's tests on their agent; a good set pays XP once. */
export const runBenchOnServer = (mission_id: string, workspace: unknown, cases: unknown[]) =>
  call<{ results: Array<{ id: string; pass: boolean; reply: string }>; passed: number; total: number; earns: boolean; why: { en: string; hi: string } | null; xp_gained: number; new_badges: string[] }>('/me/bench', {
    method: 'POST',
    body: JSON.stringify({ mission_id, workspace, cases }),
  });
export interface SeasonView {
  id: string;
  title: Text;
  blurb: Text;
  emoji: string;
  start: string;
  end: string;
  starts_at: string;
  ends_at: string;
  live: boolean;
  tiers: number;
  xp_per_tier: number;
  xp: number;
  tier: number;
  into: number;
  title_now: string | null;
  rewards: SeasonReward[];
  episodes_open: number;
  episodes: Array<{ title: Text; story: Text }>;
}
export const fetchSeason = () => call<{ season: SeasonView | null }>('/season').then((r) => r.season);
export const askGuardian = (guardian_email: string) => call<{ consent: Consent; sent: boolean }>('/me/consent', { method: 'POST', body: JSON.stringify({ guardian_email }) });
export const moreNames = (shuffle: number) => call<{ names: string[] }>(`/names?shuffle=${shuffle}`).then((r) => r.names);
export const consentInfo = (token: string) => call<{ display_name: string | null; band: LabBand | null }>(`/consent/${encodeURIComponent(token)}`);
export const approveConsent = (token: string, weekly = false) => call<{ ok: true; display_name: string | null; weekly: boolean }>(`/consent/${encodeURIComponent(token)}/approve`, { method: 'POST', body: JSON.stringify({ weekly }) });
export const summaryInfo = (token: string) => call<{ display_name: string | null; on: boolean }>(`/summary/${encodeURIComponent(token)}`);
export const setSummary = (token: string, on: boolean) => call<{ display_name: string | null; on: boolean }>(`/summary/${encodeURIComponent(token)}`, { method: 'POST', body: JSON.stringify({ on }) });

/** A finished mission run, scored again on the server. Fails quietly when offline. */
export async function reportLabRun(missionId: string, spec: AgentSpec, work: unknown): Promise<LabRunResult | null> {
  try {
    const res = await call<LabRunResult>('/me/runs', { method: 'POST', body: JSON.stringify({ mission_id: missionId, spec, work }) });
    if (cache) announce({ ...cache, xp: res.xp, level: res.level, stars: { ...cache.stars, [missionId]: Math.max(cache.stars[missionId] || 0, res.best) }, badges: [...cache.badges, ...res.new_badges] });
    return res;
  } catch {
    return null;
  }
}

/** A Predict guess, sent before the run. Only the first guess for a mission counts on the server. */
export async function sendPrediction(missionId: string, choice: number) {
  try {
    const r = await call<{ correct: boolean; first: boolean; xp_gained: number; xp: number; level: LabMe['level']; new_badges: string[] }>('/me/predict', { method: 'POST', body: JSON.stringify({ mission_id: missionId, choice }) });
    if (cache) announce({ ...cache, xp: r.xp, level: r.level, predicted: { ...cache.predicted, [missionId]: cache.predicted?.[missionId] ?? (r.first && r.correct) }, badges: [...cache.badges, ...r.new_badges] });
    return r;
  } catch {
    return null;
  }
}

/** Once per account on this device: bring the stars earned here before signing in. */
async function mergeOnce(userId: string) {
  let done: string[] = [];
  try {
    done = JSON.parse(localStorage.getItem(MERGED_KEY) || '[]');
  } catch {
    /* storage off */
  }
  if (done.includes(userId)) return null;
  const stars = getStars();
  const r = Object.keys(stars).length ? await call<{ merged: number; me: LabMe }>('/me/merge', { method: 'POST', body: JSON.stringify({ stars }) }) : null;
  try {
    localStorage.setItem(MERGED_KEY, JSON.stringify([...done, userId].slice(-20)));
  } catch {
    /* storage off: we try again next time, which is harmless */
  }
  return r?.me || null;
}

/** The signed-in learner's Agent Lab account, or null when signed out. */
export function useLabAccount() {
  const { user, loading } = useAuth();
  const [me, setMe] = useState<LabMe | null>(cache);
  const [state, setState] = useState<'loading' | 'signed-out' | 'ready' | 'error'>(cache ? 'ready' : 'loading');
  const uid = user ? String((user as { id?: string | number }).id ?? user.email ?? '') : '';

  const refresh = useCallback(async () => {
    try {
      const merged = uid ? await mergeOnce(uid) : null;
      const fresh = merged || (await fetchLabMe());
      if (merged) announce(merged);
      setMe(fresh);
      setState('ready');
      return fresh;
    } catch {
      setState('error');
      return null;
    }
  }, [uid]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      cache = null;
      setMe(null);
      setState('signed-out');
      return;
    }
    void refresh();
  }, [loading, user, refresh]);

  useEffect(() => {
    const on = (e: Event) => setMe((e as CustomEvent<LabMe | null>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);

  return { me, state, refresh, signedIn: !!user };
}

/** Device stars and account stars together: the better of the two for each mission. */
export const bestStars = (device: Record<string, number>, me: LabMe | null) => {
  if (!me) return device;
  const out = { ...device };
  for (const [k, v] of Object.entries(me.stars)) out[k] = Math.max(out[k] || 0, v);
  return out;
};

export const AVATARS = ['🦊', '🐼', '🐯', '🦉', '🐬', '🦚', '🐢', '🚀', '🤖', '🦄', '🐙', '🦁'] as const;
export const AVATAR_TINTS = ['sun', 'sky', 'mint', 'rose', 'grape', 'peach'] as const;
export const TINT_BG: Record<string, string> = { sun: '#FFE3A3', sky: '#CFE6FF', mint: '#D4F0C8', rose: '#FAD3E0', grape: '#E4DBFA', peach: '#FFD9C2' };

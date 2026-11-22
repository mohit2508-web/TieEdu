import { useEffect, useState } from 'react';
import { API_BASE_URL } from './api';
import { apiLogin, apiResetPassword, AuthLoginPayload, AuthUser } from './auth';

/**
 * The Campus Track portal's own sign-in (CAMPUS_TRACK_PLAN.md §4).
 *
 * The portal keeps a session apart from the main TiEEdu app: its own refresh
 * cookie on the server (`portal: 'track'`) and its own access token here. So a
 * student signed in to tieedu.in is not signed in to the training portal, and
 * signing in or out of one never touches the other. Both can be installed on
 * the same phone.
 */

let token: string | null = null;
let user: AuthUser | null = null;
let ready = false;
let inFlight: Promise<boolean> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

function adopt(data: { accessToken?: string; user?: AuthUser } | null) {
  token = data?.accessToken || null;
  user = token ? data?.user || null : null;
  ready = true;
  emit();
}

/** Renews the portal session from its cookie. Concurrent callers share one request (the token rotates). */
export function refreshTrackSession(): Promise<boolean> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ portal: 'track' }),
      });
      const data = res.ok ? await res.json().catch(() => null) : null;
      adopt(data?.accessToken ? data : null);
    } catch {
      adopt(null);
    }
    return !!token;
  })().finally(() => { inFlight = null; });
  return inFlight;
}

export const getTrackToken = () => token;

export async function trackLogin(email: string, password: string): Promise<AuthUser> {
  const data = await apiLogin(email, password, 'track');
  adopt(data);
  return data.user;
}

export async function trackSetPassword(resetToken: string, password: string): Promise<AuthLoginPayload> {
  const data = await apiResetPassword(resetToken, password, 'track');
  adopt(data);
  return data;
}

export async function trackLogout(): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portal: 'track' }),
    });
  } catch { /* the local session clears regardless */ }
  adopt(null);
}

/** fetch with the portal's token; on 401 renews once and retries. */
export async function trackFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const send = () => fetch(url, {
    ...init,
    credentials: 'include',
    headers: { ...(init.headers || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (!token && !ready) await refreshTrackSession();
  let res = await send();
  if (res.status === 401 && (await refreshTrackSession())) res = await send();
  return res;
}

/** The portal's signed-in person; `loading` until the first renewal has answered. */
export function useTrackSession() {
  const [, bump] = useState(0);
  useEffect(() => {
    const fn = () => bump((n) => n + 1);
    listeners.add(fn);
    if (!ready) void refreshTrackSession();
    return () => { listeners.delete(fn); };
  }, []);
  return { user, loading: !ready, login: trackLogin, logout: trackLogout };
}

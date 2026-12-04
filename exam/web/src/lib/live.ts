import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api';

export interface LiveMessage { id: string; kind: 'message' | 'warning' | 'broadcast' | 'help'; body: string; mine: boolean; at: string }
export interface LiveState {
  status: 'lobby' | 'in_progress' | 'submitted';
  submitReason: string | null;
  paused: { reason: string | null; onHold: boolean } | null;
  endsAt: string | null;
  serverNow: string;
}

/**
 * Checks in with the server every few seconds (that is also the heartbeat the
 * proctors see) and collects proctor messages, broadcasts and pause state.
 */
export function useLive(attemptId: string, enabled: boolean, everyMs = 5000) {
  const [state, setState] = useState<LiveState | null>(null);
  const [messages, setMessages] = useState<LiveMessage[]>([]);
  const after = useRef('');
  useEffect(() => {
    if (!attemptId || !enabled) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const poll = async () => {
      try {
        const r = await api<LiveState & { messages: LiveMessage[] }>(`/candidate/attempts/${attemptId}/live${after.current ? `?after=${encodeURIComponent(after.current)}` : ''}`);
        if (stop) return;
        setState({ status: r.status, submitReason: r.submitReason, paused: r.paused, endsAt: r.endsAt, serverNow: r.serverNow });
        if (r.messages.length) {
          after.current = r.messages[r.messages.length - 1].at;
          setMessages((m) => [...m, ...r.messages].slice(-50));
        }
      } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 404)) return; // signed out / not ours: stop
      }
      if (!stop) timer = setTimeout(poll, everyMs);
    };
    void poll();
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
    };
  }, [attemptId, enabled, everyMs]);

  const sendHelp = (body: string) => api(`/candidate/attempts/${attemptId}/help`, { body: { body } });
  return { state, messages, sendHelp };
}

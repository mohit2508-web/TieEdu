'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { HqMe, hqMe } from '@/lib/hqApi';

/**
 * Fellowship HQ session state. Boots once per sign-in from `GET /api/hq/me`;
 * permissions come from the server, never the JWT, so a removed grant takes
 * effect on the next request.
 *
 * `denied` (403) and `error` (5xx/503) are separate states, as in the TPO
 * portal: losing access and a database outage must not look the same.
 */

export type HqStatus = 'loading' | 'ready' | 'signed-out' | 'denied' | 'error';

interface HqContextValue {
  status: HqStatus;
  me: HqMe | null;
  errorMessage: string | null;
  can: (permission: string) => boolean;
  refresh: () => Promise<void>;
}

const HqContext = createContext<HqContextValue | null>(null);

export const HqProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  const [status, setStatus] = useState<HqStatus>('loading');
  const [me, setMe] = useState<HqMe | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await hqMe();
      setMe(data);
      setErrorMessage(null);
      setStatus('ready');
    } catch (err: any) {
      setMe(null);
      setErrorMessage(err?.message || null);
      if (err?.status === 401) setStatus('signed-out');
      else if (err?.status === 403) setStatus('denied');
      else setStatus('error');
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      setStatus('signed-out');
      return;
    }
    setStatus('loading');
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user?.id]);

  const can = useCallback(
    (permission: string) => !!me && (me.permissions.includes('*') || me.permissions.includes(permission)),
    [me]
  );

  const value = useMemo(() => ({ status, me, errorMessage, can, refresh: load }), [status, me, errorMessage, can, load]);
  return <HqContext.Provider value={value}>{children}</HqContext.Provider>;
};

export const useHq = (): HqContextValue => {
  const ctx = useContext(HqContext);
  if (!ctx) throw new Error('useHq must be used inside HqProvider');
  return ctx;
};

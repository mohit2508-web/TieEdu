'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import s from './pc.module.css';
import { pcFont } from '@/styles/placementFonts';
import { TwoFactorGate } from './TwoFactorGate';
import { twofaSignout, twofaStatus, type TwofaStatus } from '@/lib/placementCloudApi';

/**
 * Wraps every /tpo page ABOVE the page's own code (inside RequirePlacement),
 * so no page fetches data before two-step sign-in is settled. If the server
 * later answers placement_2fa_required (idle timeout), the status is fetched
 * again and the code screen comes back.
 */
export const TwofaBoundary: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [status, setStatus] = useState<TwofaStatus | null>(null);

  const load = useCallback(() => {
    twofaStatus()
      .then(setStatus)
      // Status unreachable: let the page load; data routes still enforce 2FA server-side.
      .catch(() => setStatus({ required: false, verified: true, enrolled: false, recovery_left: 0, locked_until: null }));
  }, []);

  useEffect(() => {
    load();
    const on = () => {
      setStatus(null);
      load();
    };
    window.addEventListener('pc:2fa-required', on);
    return () => window.removeEventListener('pc:2fa-required', on);
  }, [load]);

  const signOut = async () => {
    try {
      await twofaSignout();
    } catch {
      /* the main sign-out still ends the session */
    }
    await logout();
    router.replace('/tpo/login');
  };

  if (!status) {
    return (
      <div className={`${pcFont.variable} ${s.root}`} style={{ display: 'grid', placeItems: 'center' }} aria-busy="true">
        <div className={s.skel} style={{ width: 160, height: 14 }} />
      </div>
    );
  }
  if (status.required && !status.verified) {
    return (
      <div className={`${pcFont.variable} ${s.root}`} style={{ display: 'block' }}>
        <TwoFactorGate status={status} email={user?.email} onDone={() => setStatus({ ...status, verified: true, enrolled: true })} onSignOut={signOut} />
      </div>
    );
  }
  return <>{children}</>;
};

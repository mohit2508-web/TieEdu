import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';

/** `/track` and everything under it. */
export const isTrackPath = (pathname: string) => pathname === '/track' || pathname.startsWith('/track/');

/**
 * Keeps a Campus Track account inside its portal (CAMPUS_TRACK_PLAN.md §4).
 * The server already refuses every other API for these accounts; this stops
 * the site's own pages from even rendering for them.
 */
export function TrackScopeGuard() {
  const router = useRouter();
  const { user } = useAuth();
  const locked = user?.portal_scope === 'track';
  useEffect(() => {
    if (!router.isReady || !locked) return;
    if (!isTrackPath(router.pathname)) void router.replace('/track');
  }, [router, locked]);
  return null;
}

import { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useTrackSession } from '@/lib/trackSession';
import { tget, TrackMe } from '@/lib/trackApi';

/** /track → the signed-in person's home in the portal. */
export default function TrackIndex() {
  const router = useRouter();
  const { user, loading, logout } = useTrackSession();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) { void router.replace('/track/login'); return; }
    tget<TrackMe>('/me')
      .then((me) => router.replace(me.home))
      .catch((e) => setError(e?.message || 'Could not open the portal.'));
  }, [loading, user, router]);

  return (
    <div className="grid min-h-screen place-items-center bg-paper px-4">
      <Head><title>Training portal</title><meta name="robots" content="noindex, nofollow" /></Head>
      {error ? (
        <div className="max-w-sm rounded-2xl border border-line bg-card p-6 text-center">
          <div className="text-base font-semibold text-heading">No training programme on this account</div>
          <p className="mt-2 text-sm text-muted">{error} If you think this is wrong, ask your programme head to check the email they added for you.</p>
          <button className="mt-4 text-sm font-medium text-link underline" onClick={async () => { await logout(); void router.replace('/track/login'); }}>Sign in with another account</button>
        </div>
      ) : (
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-heading" aria-label="Loading" />
      )}
    </div>
  );
}

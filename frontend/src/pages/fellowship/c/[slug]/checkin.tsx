import React, { useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { scanCheckin } from '@/lib/fellowshipApi';

/**
 * Where the lab-screen QR code lands (plan §4.5). Checks the student in or
 * out once, then sends them to their programme page (for the daily log).
 */
export default function FellowshipCheckinPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const slug = typeof router.query.slug === 'string' ? router.query.slug : '';
  const t = typeof router.query.t === 'string' ? router.query.t : '';
  const [result, setResult] = useState<{ ok: boolean; text: string; needsLog?: boolean } | null>(null);
  const sent = useRef(false);

  useEffect(() => {
    if (loading || !router.isReady) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(router.asPath)}`);
      return;
    }
    if (sent.current || !slug || !t) return;
    sent.current = true;
    scanCheckin(slug, t)
      .then((r) => {
        const at = new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(r.at));
        setResult({
          ok: true,
          text: r.kind === 'in' ? (r.already ? `You were already checked in at ${at}.` : `Checked in at ${at}. Have a good lab day.`) : `Checked out at ${at}.`,
          needsLog: r.needs_log,
        });
      })
      .catch((e) => setResult({ ok: false, text: e.message }));
  }, [loading, user, router, slug, t]);

  return (
    <>
      <Head>
        <title>Lab check-in · TiEEdu Fellowship</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className="mx-auto max-w-[520px] px-4 py-16">
        <div className="rounded-2xl border border-line bg-[var(--bg-surface)] p-6 text-center space-y-3">
          {!result ? (
            <p className="text-base text-[--text-muted]">Checking you in…</p>
          ) : result.ok ? (
            <>
              <CheckCircle2 className="w-12 h-12 text-success mx-auto" />
              <p className="text-lg font-semibold text-heading">{result.text}</p>
              {result.needsLog && <p className="text-sm text-amber-deep">Write today’s log, or today counts as half a day.</p>}
            </>
          ) : (
            <>
              <XCircle className="w-12 h-12 text-danger mx-auto" />
              <p className="text-lg font-semibold text-heading">{result.text}</p>
            </>
          )}
          <Link href={`/fellowship/c/${slug}`} className="btn btn-primary px-6 h-11 text-base inline-flex focus-ring">
            {result?.needsLog ? 'Write today’s log' : 'Go to my programme'}
          </Link>
        </div>
      </div>
    </>
  );
}

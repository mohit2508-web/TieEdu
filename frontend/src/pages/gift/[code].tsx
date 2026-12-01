// /gift/[code] — open a course someone gave you (COURSE_LIBRARY_PLAN.md §10.5).
import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Gift, PartyPopper } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { useAuth } from '@/context/AuthContext';
import { fetchGift, redeemGift, type GiftView } from '@/lib/communityApi';

export default function OpenGift() {
  const router = useRouter();
  const code = typeof router.query.code === 'string' ? router.query.code : '';
  const { user, loading } = useAuth();
  const [gift, setGift] = React.useState<GiftView | null>(null);
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [opened, setOpened] = React.useState(false);

  React.useEffect(() => {
    if (!code) return;
    fetchGift(code)
      .then((r) => setGift(r.gift))
      .catch((e) => setError(e instanceof Error ? e.message : 'Gift not found'));
  }, [code]);

  const open = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await redeemGift(code);
      setGift(r.gift);
      setOpened(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open the gift');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Head>
        <title>A gift for you · TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <main className="mx-auto w-full max-w-[640px] px-5 pb-24 pt-12 text-center sm:px-8">
        <span className="mx-auto inline-flex h-20 w-20 items-center justify-center rounded-full bg-signal-soft text-link">
          {opened ? <PartyPopper size={40} aria-hidden /> : <Gift size={40} aria-hidden />}
        </span>
        {error && !gift && <p className="mt-6 text-lg font-bold text-heading">{error}</p>}
        {gift && (
          <>
            <h1 className="mt-6 font-display text-4xl font-bold leading-tight text-heading">
              {opened ? 'Your gift is open!' : `${gift.from_name} sent you a gift`}
            </h1>
            {gift.message && <p className="mx-auto mt-4 max-w-md rounded-2xl bg-card p-4 text-lg italic text-body">&ldquo;{gift.message}&rdquo;</p>}
            <ul className="mx-auto mt-6 max-w-md space-y-2 text-left">
              {gift.courses.map((c) => (
                <li key={c.slug} className="rounded-2xl border border-line bg-card p-4">
                  <p className="font-display text-lg font-bold text-heading">{c.title}</p>
                  {c.subtitle && <p className="text-sm text-muted">{c.subtitle}</p>}
                  {opened && (
                    <Link href={`/courses/${c.slug}`} className="mt-2 inline-flex min-h-[44px] items-center font-bold text-link hover:underline">
                      Start learning →
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            {error && <p className="mt-4 text-sm font-semibold text-danger">{error}</p>}
            {!opened && gift.status === 'pending' && (
              <div className="mt-8">
                {loading ? null : user ? (
                  <button type="button" onClick={open} disabled={busy} className="inline-flex min-h-[56px] items-center rounded-full bg-[var(--brand-sky)] px-8 text-lg font-bold text-white disabled:opacity-50">
                    {busy ? 'Opening…' : 'Open my gift'}
                  </button>
                ) : (
                  <div className="space-y-3">
                    <Link href={`/signup?next=/gift/${code}`} className="inline-flex min-h-[56px] items-center rounded-full bg-[var(--brand-sky)] px-8 text-lg font-bold text-white">
                      Create a free account to open it
                    </Link>
                    <p className="text-sm text-muted">
                      Already have one? <Link href={`/login?next=/gift/${code}`} className="font-bold text-link hover:underline">Sign in</Link>
                    </p>
                  </div>
                )}
              </div>
            )}
            {!opened && gift.status === 'redeemed' && <p className="mt-6 text-base text-muted">This gift has already been opened.</p>}
          </>
        )}
      </main>
      <Footer />
    </>
  );
}

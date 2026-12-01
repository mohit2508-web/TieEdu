// /gifts — courses you bought for someone else, with the link to send them (COURSE_LIBRARY_PLAN.md §10.5).
import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Copy, Gift, Mail, MessageCircle } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { useAuth } from '@/context/AuthContext';
import { fetchMyGifts, type GiftView } from '@/lib/communityApi';

const SITE = 'https://tieedu.in';

export default function MyGifts() {
  const { user, loading } = useAuth();
  const [gifts, setGifts] = React.useState<GiftView[] | null>(null);
  const [copied, setCopied] = React.useState('');
  React.useEffect(() => {
    if (!user) return;
    fetchMyGifts()
      .then((r) => setGifts(r.gifts))
      .catch(() => setGifts([]));
  }, [user]);

  const link = (g: GiftView) => `${SITE}/gift/${g.code}`;
  const text = (g: GiftView) =>
    `${g.from_name} has given you ${g.courses.length === 1 ? `the course "${g.courses[0]?.title}"` : `${g.courses.length} courses`} on TiEEdu.${g.message ? ` "${g.message}"` : ''} Open your gift: ${link(g)}`;

  return (
    <>
      <Head>
        <title>Your gifts · TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <main className="mx-auto w-full max-w-[860px] px-5 pb-24 pt-10 sm:px-8">
        <h1 className="inline-flex items-center gap-2 font-display text-4xl font-bold text-heading">
          <Gift size={32} aria-hidden className="text-link" /> Your gifts
        </h1>
        <p className="mt-3 text-base text-body">Send each link to the person it is for. They sign in (or sign up) and the courses open in their account.</p>
        {!loading && !user && (
          <p className="mt-6">
            <Link href="/login?next=/gifts" className="font-bold text-link hover:underline">Sign in</Link> to see your gifts.
          </p>
        )}
        {user && gifts === null && <p className="mt-6 text-muted">Loading…</p>}
        {gifts && gifts.length === 0 && <p className="mt-6 text-muted">You have not bought a gift yet. Choose &ldquo;This is a gift&rdquo; in the cart when you buy a course.</p>}
        <ul className="mt-8 space-y-4">
          {(gifts || []).map((g) => (
            <li key={g.code} className="rounded-3xl border border-line bg-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-xl font-bold text-heading">For {g.recipient_name || 'someone special'}</p>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${g.status === 'redeemed' ? 'bg-emerald-50 text-emerald-800' : 'bg-signal-soft text-link'}`}>
                  {g.status === 'redeemed' ? `Opened ${g.redeemed_at ? new Date(g.redeemed_at).toLocaleDateString('en-IN') : ''}` : 'Not opened yet'}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted">{g.courses.map((c) => c.title).join(', ')}</p>
              <p className="mt-3 rounded-xl bg-[var(--bg-surface-hover)] px-3 py-2 font-mono text-sm text-heading">{g.code}</p>
              {g.status === 'pending' && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(link(g)).then(() => setCopied(g.code));
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line px-4 text-sm font-bold text-heading"
                  >
                    <Copy size={15} aria-hidden /> {copied === g.code ? 'Link copied' : 'Copy link'}
                  </button>
                  <a href={`https://wa.me/?text=${encodeURIComponent(text(g))}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line px-4 text-sm font-bold text-heading">
                    <MessageCircle size={15} aria-hidden /> WhatsApp
                  </a>
                  <a
                    href={`mailto:${encodeURIComponent(g.recipient_email || '')}?subject=${encodeURIComponent('A course for you on TiEEdu')}&body=${encodeURIComponent(text(g))}`}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line px-4 text-sm font-bold text-heading"
                  >
                    <Mail size={15} aria-hidden /> Email
                  </a>
                </div>
              )}
            </li>
          ))}
        </ul>
      </main>
      <Footer />
    </>
  );
}

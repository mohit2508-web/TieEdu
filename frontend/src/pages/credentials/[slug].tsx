// /credentials/[slug] — a set of courses that earns one signed credential (COURSE_LIBRARY_PLAN.md §10.2).
import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSideProps } from 'next';
import { Award, CheckCircle2, Circle, Download, ExternalLink, ShoppingBag } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { LibraryBreadcrumbs } from '@/components/library/LibraryUi';
import { serverApiBase } from '@/lib/companyPagesApi';
import { claimCredential, fetchCredential, setPendingCoupon, type CredentialView } from '@/lib/libraryApi';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { useShell } from '@/context/ShellContext';
import { certificateDownloadPath, downloadCertificatePdf } from '@/lib/coursesApi';
import { formatLevel } from '@/lib/courseFormat';

export default function CredentialPage({ initial }: { initial: CredentialView }) {
  const { user } = useAuth();
  const { addMany } = useCart();
  const { openOverlay } = useShell();
  const [cred, setCred] = React.useState<CredentialView>(initial);
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!user) return;
    fetchCredential(initial.slug)
      .then((r) => setCred(r.credential))
      .catch(() => undefined);
  }, [user, initial.slug]);

  const allDone = cred.complete_count === cred.total && cred.total > 0;
  const toBuy = cred.courses.filter((c) => !c.is_free && !c.complete);

  const claim = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await claimCredential(cred.slug);
      setCred(r.credential);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not claim');
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    if (!cred.certificate) return;
    try {
      const { blobUrl, filename } = await downloadCertificatePdf(certificateDownloadPath(cred.certificate.serial));
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename || `TiEEdu-Credential-${cred.certificate.serial}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not download');
    }
  };

  const buyBundle = () => {
    addMany(toBuy.map((c) => ({ kind: 'course' as const, id: c.id, slug: c.slug, name: c.title, price: c.price_inr })));
    if (cred.bundle?.coupon) setPendingCoupon(cred.bundle.coupon.code);
    openOverlay('cart');
  };

  const off = cred.bundle?.coupon
    ? cred.bundle.coupon.discount_percent
      ? `${cred.bundle.coupon.discount_percent}% off`
      : `₹${cred.bundle.coupon.discount_flat} off`
    : null;

  return (
    <>
      <Head>
        <title>{`${cred.title} · TiEEdu credential`}</title>
        <meta name="description" content={cred.description || `Finish ${cred.total} courses to earn the ${cred.title} credential.`} />
        <link key="canonical" rel="canonical" href={`https://tieedu.in/credentials/${cred.slug}`} />
      </Head>
      <main className="mx-auto w-full max-w-[960px] px-5 pb-24 pt-10 sm:px-8">
        <LibraryBreadcrumbs
          items={[
            { label: 'Courses', href: '/courses' },
            ...(cred.category ? [{ label: cred.category.name, href: `/learn/${cred.category.slug}` }] : []),
            { label: cred.title },
          ]}
        />
        <header className="mt-6">
          <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-link">
            <Award size={16} aria-hidden /> TiEEdu credential
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold leading-tight text-heading sm:text-5xl">{cred.title}</h1>
          {cred.description && <p className="mt-4 text-lg leading-relaxed text-body">{cred.description}</p>}
          <p className="mt-3 text-sm text-muted">
            Finish all {cred.total} courses — including each course&apos;s final exam and project — to earn one signed certificate anyone can verify.
          </p>
        </header>

        {user && (
          <div className="mt-8">
            <div className="flex items-center justify-between text-sm font-bold text-heading">
              <span>Your progress</span>
              <span>
                {cred.complete_count} of {cred.total} courses
              </span>
            </div>
            <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-[var(--bg-surface-hover)]" role="progressbar" aria-valuemin={0} aria-valuemax={cred.total} aria-valuenow={cred.complete_count}>
              <div className="h-full rounded-full bg-[var(--brand-sky)]" style={{ width: `${(cred.complete_count / Math.max(1, cred.total)) * 100}%` }} />
            </div>
          </div>
        )}

        <ol className="mt-8 space-y-3">
          {cred.courses.map((c, i) => (
            <li key={c.id}>
              <Link href={`/courses/${c.slug}`} className="group flex min-h-[64px] items-center gap-4 rounded-card border border-line bg-card px-4 py-3 shadow-edge-neutral hover:border-[var(--brand-sky)] focus-ring">
                {c.complete ? <CheckCircle2 size={24} aria-label="Complete" className="shrink-0 text-success" /> : <Circle size={24} aria-hidden className="shrink-0 text-muted" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-lg font-bold text-heading group-hover:text-link">
                    {i + 1}. {c.title}
                  </span>
                  <span className="text-sm text-muted">
                    {formatLevel(c.level)} · {c.is_free ? 'Free' : `₹${c.price_inr.toLocaleString('en-IN')}`}
                    {user && !c.complete && c.percent > 0 ? ` · ${c.percent}% done` : ''}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>

        {cred.bundle && toBuy.length > 0 && (
          <section className="mt-8 rounded-3xl border border-line bg-card p-6">
            <h2 className="font-display text-xl font-bold text-heading">Get the whole set</h2>
            <p className="mt-2 text-base text-body">
              {toBuy.length} paid {toBuy.length === 1 ? 'course' : 'courses'} · list price ₹{toBuy.reduce((s, c) => s + c.price_inr, 0).toLocaleString('en-IN')}
              {off ? (
                <>
                  {' '}
                  · <b className="text-success">{off} as a bundle</b> with code <b>{cred.bundle.coupon!.code}</b>
                </>
              ) : null}
            </p>
            <button type="button" onClick={buyBundle} className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[var(--brand-sky)] px-6 font-bold text-white">
              <ShoppingBag size={18} aria-hidden /> Add {toBuy.length === 1 ? 'it' : `all ${toBuy.length}`} to cart
            </button>
          </section>
        )}

        <section className="mt-8 rounded-3xl border border-line bg-card p-6">
          {cred.certificate ? (
            <>
              <h2 className="inline-flex items-center gap-2 font-display text-xl font-bold text-heading">
                <Award size={20} aria-hidden className="text-success" /> Credential earned
              </h2>
              <p className="mt-2 text-sm text-muted">
                Serial {cred.certificate.serial} · issued {new Date(cred.certificate.issued_at).toLocaleDateString('en-IN')}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={download} className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--brand-sky)] px-5 font-bold text-white">
                  <Download size={16} aria-hidden /> Download PDF
                </button>
                <a href={cred.certificate.verification_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line px-5 font-bold text-heading">
                  <ExternalLink size={16} aria-hidden /> Verification page
                </a>
              </div>
            </>
          ) : (
            <>
              <h2 className="font-display text-xl font-bold text-heading">Your credential</h2>
              <p className="mt-2 text-sm text-muted">
                {allDone ? 'Every course is finished — claim your signed credential.' : 'Finish every course above, then claim it here.'}
              </p>
              {error && <p className="mt-2 text-sm font-semibold text-danger">{error}</p>}
              {user ? (
                <button type="button" disabled={!allDone || busy} onClick={claim} className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[var(--brand-sky)] px-6 font-bold text-white disabled:opacity-50">
                  <Award size={18} aria-hidden /> {busy ? 'Issuing…' : 'Claim credential'}
                </button>
              ) : (
                <Link href={`/login?next=/credentials/${cred.slug}`} className="mt-4 inline-flex min-h-[48px] items-center rounded-full border border-line px-6 font-bold text-heading">
                  Sign in to track your progress
                </Link>
              )}
            </>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}

export const getServerSideProps: GetServerSideProps = async ({ params }) => {
  try {
    const res = await fetch(`${serverApiBase()}/credentials/${encodeURIComponent(String(params?.slug || ''))}`);
    if (!res.ok) return { notFound: true };
    const body = await res.json();
    return { props: { initial: body.credential } };
  } catch {
    return { notFound: true };
  }
};

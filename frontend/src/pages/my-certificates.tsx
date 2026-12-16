import { useEffect, useState } from 'react';
import Head from 'next/head';
import { CertificateBFit } from '@/components/courses/CertificateB';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Award, Download, ExternalLink, Lock } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { CertificateLinkedInStep } from '@/components/courses/CertificateLinkedInStep';
import { downloadCertificatePdf, certificateDownloadPath, fetchMyCertificates } from '@/lib/coursesApi';
import type { CertificateSummary } from '@/types';
import { CredentialsRail, SubjectBadges } from '@/components/library/CredentialsAndBadges';

function formatDate(s: string) {
  try {
    return new Date(s).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return s;
  }
}

export default function MyCertificatesPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [certs, setCerts] = useState<CertificateSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      if (!user) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        setError(null);
        const data = await fetchMyCertificates();
        setCerts(data.certificates || []);
      } catch (e: any) {
        setError(e?.message || 'Failed to load certificates');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [user]);

  const download = async (c: CertificateSummary) => {
    try {
      setDownloading(c.serial);
      const { blobUrl, filename } = await downloadCertificatePdf(certificateDownloadPath(c.serial));
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename || `TiEEdu-Certificate-${c.serial}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch (e: any) {
      setError(e?.message || 'Could not download certificate');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <>
      <Head>
        <title>My Certificates · TiEEdu</title>
        <meta name="description" content="Your earned certificates, verifiable and downloadable." />
      </Head>

      <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-gradient-to-r from-white to-[var(--bg-surface)] px-5 py-5 shadow-[var(--shadow-elevated)] sm:px-6">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-[var(--ink)] sm:text-2xl">
              My Certificates
            </h1>
            <p className="mt-1 text-sm text-[var(--text-body)]">
              Earned certificates — verified, tamper-evident and downloadable as PDF.
            </p>
          </div>
          <Link
            href="/courses"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-2 text-xs font-bold text-[var(--ink)] shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
          >
            Browse courses
          </Link>
        </header>

        {!authLoading && !user && (
          <div className="mt-16 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center">
            <p className="text-sm text-[var(--text-body)]">Sign in to see your certificates.</p>
            <button
              type="button"
              onClick={() => router.push('/login?next=/my-certificates')}
              className="mt-4 rounded-lg bg-[var(--brand-sky)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--brand-sky-strong)]"
            >
              Sign in
            </button>
          </div>
        )}

        {loading && user && (
          <p className="mt-12 text-sm text-[var(--text-muted)]">Loading your certificates…</p>
        )}

        {error && (
          <p className="mt-8 rounded-xl border border-[var(--color-error)]/30 bg-[var(--color-error)]/5 px-4 py-3 text-sm text-[var(--color-error)]">
            {error}
          </p>
        )}

        {user && !loading && certs.length === 0 && (
          <section className="mt-8 flex flex-wrap items-center gap-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8">
            <div className="min-w-0 flex-[1_1_360px]">
              <CertificateBFit
                maxWidth={480}
                name="Your name"
                courseTitle="The course you finish"
                hours="Your hours"
                issued="The day you finish"
                signers={[{ name: 'Course author', role: 'Course author' }, { name: 'TiEEdu', role: 'Issuer', organisation: true }]}
              />
            </div>
            <div className="min-w-0 flex-[1_1_300px]">
              <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">Your first certificate is waiting</h2>
              <p className="mt-2 text-[17px] leading-relaxed text-[var(--text-body)]">
                Finish every lesson of a certificate course and pass its tests. Your certificate appears here, signed by the
                authors, with a QR code anyone can scan to check it, ready to download and add to LinkedIn.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link
                  href="/my-courses"
                  className="focus-ring inline-flex min-h-[48px] items-center rounded-xl bg-[var(--brand-sky)] px-5 font-display text-[15px] font-semibold text-[var(--ink)]"
                >
                  Continue learning
                </Link>
                <Link
                  href="/courses"
                  className="focus-ring inline-flex min-h-[48px] items-center rounded-xl border border-[var(--border-strong)] px-5 text-[15px] font-semibold text-[var(--ink)]"
                >
                  Browse courses
                </Link>
              </div>
            </div>
          </section>
        )}

        {certs.length > 0 && (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {certs.map((c) => (
              <div
                key={c.serial}
                className="group flex flex-col rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-raised)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--brand-sky-soft)] text-link">
                      <Award size={18} />
                    </div>
                    <div>
                      <p className="text-xs text-[var(--text-muted)]">{c.serial}</p>
                      <h3 className="mt-0.5 text-base font-bold leading-snug text-[var(--ink)]">
                        {c.course_title}
                      </h3>
                    </div>
                  </div>
                  <span
                    className={[
                      'rounded-full px-2 py-0.5 text-chip capitalize font-semibold ',
                      c.status === 'active'
                        ? 'bg-[var(--bg-sky-soft)] text-[var(--color-success)]'
                        : 'bg-[var(--color-error)]/10 text-[var(--color-error)]',
                    ].join(' ')}
                  >
                    {c.status}
                  </span>
                </div>

                <div className="mt-3 grid gap-1.5 text-xs text-[var(--text-body)]">
                  <p>
                    Issued <span className="font-semibold">{formatDate(c.issued_at)}</span>
                  </p>
                  {c.tier && (
                    <p>
                      Tier <span className="font-semibold capitalize">{c.tier.replace(/_/g, ' ')}</span>
                    </p>
                  )}
                  {c.distinction && (
                    <p className="font-semibold text-link">
                      With Distinction — first attempt
                    </p>
                  )}
                  {c.score_percent != null && (
                    <p>
                      Exam score <span className="font-semibold">{c.score_percent}%</span>
                    </p>
                  )}
                  {c.skills && c.skills.length > 0 && (
                    <p className="line-clamp-2 text-[var(--text-muted)]">
                      Skills: {c.skills.slice(0, 4).join(', ')}
                      {c.skills.length > 4 ? '…' : ''}
                    </p>
                  )}
                  {c.project_title && (
                    <p className="truncate">
                      Project <span className="font-semibold">{c.project_title}</span>
                    </p>
                  )}
                </div>

                {c.linkedin && c.status === 'active' && (
                  <CertificateLinkedInStep
                    serial={c.serial}
                    linkedin={c.linkedin}
                    onSaved={(saved) => setCerts((list) => list.map((x) => (x.serial === saved.serial ? saved : x)))}
                  />
                )}

                <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                  <a
                    href={c.verification_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-xs font-bold text-[var(--ink)] shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <ExternalLink size={13} /> Verify
                  </a>
                  {(() => {
                    const locked = !!c.linkedin?.required && !c.linkedin?.post_url;
                    return (
                      <button
                        type="button"
                        onClick={() => download(c)}
                        disabled={locked || downloading === c.serial}
                        title={locked ? 'Share on LinkedIn above to unlock the PDF' : undefined}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand-sky)] px-3 py-1.5 text-xs font-bold text-white hover:bg-[var(--brand-sky-strong)] disabled:opacity-60"
                      >
                        {locked ? <Lock size={13} /> : <Download size={13} />}{' '}
                        {locked ? 'Download PDF (locked)' : downloading === c.serial ? 'Downloading…' : 'Download PDF'}
                      </button>
                    );
                  })()}
                  {c.project_url && (
                    <a
                      href={c.project_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-xs font-bold text-[var(--ink)] shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                    >
                      <ExternalLink size={13} /> Project
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {user && <SubjectBadges />}
        {user && <CredentialsRail title="Credentials you can earn" />}
      </div>
    </>
  );
}

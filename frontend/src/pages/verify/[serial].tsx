import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { Footer } from '@/components/layout/Footer';
import { ShieldCheck, ShieldAlert, ShieldX } from 'lucide-react';
import { verifyCertificate } from '@/lib/coursesApi';
import type { CertificateVerifyResponse } from '@/types';
import { AdSlot } from '@/components/ads/AdSlot';
import Link from 'next/link';
import { CertificateBFit } from '@/components/courses/CertificateB';
import { linkedInShareUrl } from '@/lib/shareCard';
import { formatDuration } from '@/lib/courseFormat';

/**
 * The public verification page.
 *
 * Deliberately has no Header-driven session dependency: this is the page an
 * employer opens cold, in a private window, with no cookies. It must render a
 * truthful answer with zero state from the reader.
 */
export default function VerifyPage() {
  const router = useRouter();
  const serial = typeof router.query.serial === 'string' ? router.query.serial : '';

  const [data, setData] = useState<CertificateVerifyResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Pulled out of `router` so the dependency list names the two values this
  // effect actually reads. Listing `router` itself would satisfy the lint rule
  // too, but the whole object is a new reference on every navigation, so the
  // effect would refetch the certificate on unrelated route changes.
  const { isReady, replace } = router;

  useEffect(() => {
    // `router.query` is empty until hydration finishes, so "no serial yet" and
    // "no serial at all" are the same string. Waiting for `isReady` is what
    // keeps this page from sitting on "Checking…" forever when it is opened
    // without a serial — the reader gets the entry form instead.
    if (!isReady) return;
    if (!serial) {
      replace('/verify');
      return;
    }
    let cancelled = false;
    setLoading(true);

    verifyCertificate(serial)
      .then((res) => { if (!cancelled) setData(res); })
      .catch(() => {
        if (!cancelled) {
          // Network failure is reported as a truthful "we cannot vouch for
          // this" — never as a pass, and never as a definite forgery.
          setData({
            status: 'invalid',
            found: false,
            check: {
              signature_valid: false,
              record_exists: false,
              status: 'unknown',
              revoked_reason: '',
              revoked_at: null,
              // Empty, not a key id: no signature was checked, so there is no key
              // to name. This is the same value the API writes when a record has
              // none — see lib/certificate.ts — so the two never disagree.
              signing_key_id: '',
            },
            explanation: 'We could not reach the verification service, so this is unconfirmed.',
          });
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [serial, isReady, replace]);

  const check = data?.check;
  // Four genuinely different answers, and the difference between "active" and
  // "signature does not match" is the whole point of the page: the first means
  // we issued it and have not withdrawn it, the second means the stored record
  // has been altered since it was signed.
  const state: 'loading' | 'unknown' | 'tampered' | 'revoked' | 'valid' = !check
    ? 'loading'
    : !check.record_exists
      ? 'unknown'
      : !check.signature_valid
        ? 'tampered'
        : check.status === 'revoked'
          ? 'revoked'
          : 'valid';

  const cert = data?.certificate;
  const explain = data?.explanation || data?.message;
  // A genuine course certificate gets the full certificate view; Fellowship,
  // AIQ and Agent Lab certificates keep their own rows below.
  const courseView = !loading && state === 'valid' && !!cert && !cert.fellowship && !data?.details && !data?.kind;

  if (courseView && cert) {
    return (
      <>
        <Head>
          <title>{`Verified: ${cert.recipient_name} · ${cert.course_title} · TiEEdu`}</title>
          <meta name="robots" content="noindex" />
        </Head>
        <VerifiedCourseCertificate cert={cert} signingKeyId={check?.signing_key_id || ''} />
        <Footer />
      </>
    );
  }

  return (
    <>
      <Head>
        <title>{serial ? `Verify ${serial} · TiEEdu` : 'Verify a certificate · TiEEdu'}</title>
        <meta name="robots" content="noindex" />
      </Head>

      <main className="mx-auto w-full max-w-2xl px-6 pb-24 pt-16">
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--ink)]">
          Certificate verification
        </h1>
        <p className="mt-2 text-sm text-[var(--text-body)]">
          Every certificate TiEEdu issues is signed. Enter a serial to check the signature against
          the record we hold.
        </p>

        <div className="mt-8 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          {loading && <p className="text-sm text-[var(--text-muted)]">Checking…</p>}

          {!loading && state === 'valid' && (
            <Result tone="valid">
              <ShieldCheck size={26} className="text-[var(--color-success)]" />
              <h2 className="mt-3 text-lg font-bold text-[var(--ink)]">This certificate is genuine</h2>
              <p className="mt-1 text-sm text-[var(--text-body)]">
                The signature matches the record we hold, and the certificate has not been revoked.
              </p>
            </Result>
          )}

          {!loading && state === 'revoked' && (
            <Result tone="revoked">
              <ShieldX size={26} className="text-[var(--color-error)]" />
              <h2 className="mt-3 text-lg font-bold text-[var(--ink)]">This certificate was revoked</h2>
              <p className="mt-1 text-sm text-[var(--text-body)]">
                {check?.revoked_reason || 'It should no longer be accepted as proof of completion.'}
              </p>
              {check?.revoked_at && (
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Revoked on {new Date(check.revoked_at).toLocaleDateString()}.
                </p>
              )}
            </Result>
          )}

          {!loading && state === 'tampered' && (
            <Result tone="tampered">
              <ShieldAlert size={26} className="text-[var(--color-error)]" />
              <h2 className="mt-3 text-lg font-bold text-[var(--ink)]">
                This certificate failed its signature check
              </h2>
              <p className="mt-1 text-sm text-[var(--text-body)]">
                A record exists for this serial, but its contents do not match the signature we
                issued. Treat it as invalid and contact us.
              </p>
            </Result>
          )}

          {!loading && state === 'unknown' && (
            <Result tone="unknown">
              <ShieldAlert size={26} className="text-[var(--color-warning)]" />
              <h2 className="mt-3 text-lg font-bold text-[var(--ink)]">No matching certificate</h2>
              <p className="mt-1 text-sm text-[var(--text-body)]">
                {explain ||
                  'We have no record of this serial. Check it for typos, or ask the holder for a fresh copy.'}
              </p>
            </Result>
          )}

          {cert && (
            <dl className="mt-6 space-y-2.5 border-t border-[var(--border-subtle)] pt-5 text-sm">
              <Row label="Serial" value={<span className="font-mono">{cert.serial}</span>} />
              <Row label="Issued to" value={cert.recipient_name} />
              {cert.college && <Row label={data?.kind === 'aiq' ? 'Institution' : 'College'} value={cert.college} />}
              {cert.fellowship && <Row label="Programme" value={cert.course_title} />}
              {cert.fellowship ? (

                <>

                  <Row label="Certification bar" value="All 7 conditions met" />

                  <Row

                    label="Evidence"

                    value={

                      <ul className="space-y-0.5">

                        {cert.fellowship.evidence.map((x) => (

                          <li key={x}>{x}</li>

                        ))}

                      </ul>

                    }

                  />

                  {cert.fellowship.capstone_title && (

                    <Row

                      label="Capstone"

                      value={

                        cert.fellowship.capstone_url ? (

                          <a href={cert.fellowship.capstone_url} target="_blank" rel="noopener noreferrer" className="text-link underline">

                            {cert.fellowship.capstone_title}

                          </a>

                        ) : (

                          cert.fellowship.capstone_title

                        )

                      }

                    />

                  )}

                  {cert.fellowship.agent_layer_valid_until && (

                    <Row

                      label="Agent layer"

                      value={`${cert.fellowship.agent_layer_current ? 'Valid until' : 'Expired on'} ${new Date(cert.fellowship.agent_layer_valid_until).toLocaleDateString()}`}

                    />

                  )}

                  <Row label="Issued on" value={new Date(cert.issued_at).toLocaleDateString()} />

                </>

              ) : data?.details ? (
                <>
                  {/* AIQ India certificates: award, track, score and rank instead of lessons and XP. */}
                  {data.details.map((d) => <Row key={d.label} label={d.label} value={d.value} />)}
                  <Row label="Issued on" value={new Date(cert.issued_at).toLocaleDateString()} />
                </>
              ) : (
                <>
                  <Row label="Course" value={cert.course_title} />
                  <Row
                    label="Lessons completed"
                    value={`${cert.lessons_completed} of ${cert.lessons_required}`}
                  />
                  <Row label="Issued on" value={new Date(cert.issued_at).toLocaleDateString()} />
                  <Row label="XP at issue" value={String(cert.xp_at_issue)} />
                </>
              )}
              {check?.signing_key_id && (
                <Row
                  label="Signing key"
                  value={<span className="font-mono text-xs">{check.signing_key_id}</span>}
                />
              )}
            </dl>
          )}
        </div>

        <p className="mt-6 text-xs leading-relaxed text-[var(--text-muted)]">
          {data?.kind === 'agentlab'
            ? 'The name, award, missions, Maker Check and issue date above are all covered by the signature. For learners under 18, only the first name and an initial are shown here.'
            : data?.kind === 'aiq'
            ? 'The name, institution, award, track, score, rank and dates above are all covered by the signature.'
            : 'The name, course title, lesson count and issue date above are covered by the signature. The XP figure is shown for context; XP itself is recorded in a separate append-only ledger.'}
        </p>

        <p className="mt-3 text-xs leading-relaxed text-[var(--text-muted)]">
          Certificates are signed with Ed25519, so the check does not rest on trusting this site: the
          matching public key is published at{' '}
          <span className="font-mono">/api/courses/verify/key</span> and anyone can verify a
          certificate themselves against it. The key id above identifies which key was used, and
          older certificates stay verifiable after we rotate to a new one.
        </p>
        {/* One ad, after the content (PROFESSIONAL_PLATFORM_PLAN §7.2). */}
        <AdSlot className="mt-12" />
      </main>
      <Footer />
    </>
  );
}

const Row: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="flex justify-between gap-4">
    <dt className="shrink-0 text-[var(--text-muted)]">{label}</dt>
    <dd className="text-right font-semibold text-[var(--ink)]">{value}</dd>
  </div>
);

const Result: React.FC<{ tone: 'valid' | 'revoked' | 'unknown' | 'tampered'; children: React.ReactNode }> = ({
  children,
}) => <div>{children}</div>;

type VerifiedCert = NonNullable<CertificateVerifyResponse['certificate']>;

/** The verify page for a genuine course certificate: what an employer sees. */
const VerifiedCourseCertificate: React.FC<{ cert: VerifiedCert; signingKeyId: string }> = ({ cert, signingKeyId }) => {
  const [copied, setCopied] = useState(false);
  const issued = new Date(cert.issued_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const hours = cert.course_minutes ? formatDuration(cert.course_minutes) : null;
  const score = typeof cert.score_percent === 'number' ? `${cert.score_percent}%` : null;
  const tier = cert.tier === 'professional' || cert.tier === 'premium' ? 'Professional Certificate' : 'Certificate of Completion';
  const signers = [...(cert.signers || []), { name: 'TiEEdu', role: 'Issuer', organisation: true }];
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(cert.verification_url);
      setCopied(true);
    } catch {
      /* the link is also shown on the page */
    }
  };

  return (
    <main className="mx-auto w-full max-w-[1200px] px-4 pb-24 pt-10 sm:px-8">
      <div className="flex items-center gap-4 rounded-2xl border border-[#A8D8BF] bg-[rgb(var(--rgb-success-soft))] px-5 py-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-success)] text-white">
          <ShieldCheck size={22} aria-hidden />
        </span>
        <div>
          <h1 className="font-display text-lg font-semibold text-[var(--ink)] sm:text-xl">This certificate is genuine</h1>
          <p className="text-[15px] text-[var(--text-body)]">
            Issued by TiEEdu on {issued}. Checked just now against our signed record, and not revoked.
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-start gap-8">
        <div className="min-w-0 flex-[1_1_560px]">
          <CertificateBFit
            maxWidth={760}
            name={cert.recipient_name}
            courseTitle={cert.course_title}
            tier={tier}
            hours={hours}
            score={score}
            issued={issued}
            skills={cert.skills_short || []}
            signers={signers}
            credentialId={cert.serial}
          />
          <div className="mt-4 flex flex-wrap gap-3">
            <a
              href={linkedInShareUrl(cert.verification_url)}
              target="_blank"
              rel="noopener noreferrer"
              className="focus-ring inline-flex min-h-[48px] items-center rounded-xl bg-[#0A66C2] px-5 font-display text-[15px] font-semibold text-white"
            >
              Share on LinkedIn
            </a>
            <button
              type="button"
              onClick={copy}
              className="focus-ring inline-flex min-h-[48px] items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 text-[15px] font-semibold text-[var(--ink)]"
            >
              {copied ? 'Link copied' : 'Copy link'}
            </button>
          </div>
        </div>

        <aside className="min-w-0 flex-[1_1_340px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <dl className="space-y-4">
            <div>
              <dt className="text-sm text-[var(--text-muted)]">Awarded to</dt>
              <dd className="font-display text-2xl font-semibold text-[var(--ink)]">{cert.recipient_name}</dd>
              {cert.college && <dd className="text-[15px] text-[var(--text-body)]">{cert.college}</dd>}
            </div>
            <div>
              <dt className="text-sm text-[var(--text-muted)]">Course</dt>
              <dd className="font-display text-lg font-semibold text-[var(--ink)]">{cert.course_title}</dd>
              {cert.course_slug && (
                <dd>
                  <Link href={`/courses/${cert.course_slug}`} className="text-[15px] font-semibold text-link hover:underline">
                    See the course
                  </Link>
                </dd>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <dt className="text-sm text-[var(--text-muted)]">Learning</dt>
                <dd className="font-display font-semibold text-[var(--ink)]">
                  {cert.lessons_completed} lessons{hours ? ` · ${hours}` : ''}
                </dd>
              </div>
              {score && (
                <div>
                  <dt className="text-sm text-[var(--text-muted)]">Final assessment</dt>
                  <dd className="font-display font-semibold text-[var(--ink)]">{score}</dd>
                </div>
              )}
              <div>
                <dt className="text-sm text-[var(--text-muted)]">Issued</dt>
                <dd className="font-display font-semibold text-[var(--ink)]">{issued}</dd>
              </div>
              <div>
                <dt className="text-sm text-[var(--text-muted)]">Credential ID</dt>
                <dd className="break-all font-display text-sm font-semibold text-[var(--ink)]">{cert.serial}</dd>
              </div>
            </div>
            {(cert.signers || []).length > 0 && (
              <div className="border-t border-[var(--border-subtle)] pt-4">
                <dt className="text-sm text-[var(--text-muted)]">Signed by</dt>
                <dd className="text-[15px] text-[var(--ink)]">{signers.map((g) => g.name).join(', ')}</dd>
              </div>
            )}
          </dl>
          <p className="mt-5 text-sm leading-relaxed text-[var(--text-muted)]">
            What this proves: the holder finished {cert.lessons_completed === cert.lessons_required ? 'every' : `${cert.lessons_completed} of ${cert.lessons_required}`} lesson
            {cert.lessons_completed === 1 ? '' : 's'} in order{score ? ' and passed the final assessment' : ''}. Progress is tracked by TiEEdu,
            not self-reported.
          </p>
        </aside>
      </div>

      <p className="mt-8 max-w-3xl text-xs leading-relaxed text-[var(--text-muted)]">
        The name, course, lesson count, score and issue date are covered by an Ed25519 signature. The public key is published
        at <span className="font-mono">/api/courses/verify/key</span>, so anyone can check this without trusting this site.
        {signingKeyId ? <> Key id: <span className="font-mono">{signingKeyId}</span>.</> : null}
      </p>
    </main>
  );
};

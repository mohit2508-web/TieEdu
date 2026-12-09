import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import CandidateShell from '@/components/CandidateShell';
import { Empty, Notice, PageHead, Wordmark } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { Award } from 'lucide-react';

interface Cert { code: string; kind: 'winner' | 'merit' | 'participation'; rank: number; score: number; ofTotal: number; issuedAt: string; team: string | null; contest: string; slug: string; name: string; org: string }
const KIND: Record<Cert['kind'], string> = { winner: 'Certificate of Excellence: Winner', merit: 'Certificate of Merit', participation: 'Certificate of Participation' };

/** The candidate's contest certificates; ?code=… shows one, ready to print or save as PDF. */
function Certificates() {
  const router = useRouter();
  const code = typeof router.query.code === 'string' ? router.query.code : '';
  const [list, setList] = useState<Cert[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<{ certificates: Cert[] }>('/candidate/certificates').then((r) => setList(r.certificates), (e) => setError(errText(e)));
  }, []);
  if (error) return <Notice kind="error">{error}</Notice>;
  if (!list) return <p className="text-sm text-ink-soft">Loading…</p>;
  const one = code ? list.find((c) => c.code === code) : null;
  if (one) {
    const verify = `${typeof window !== 'undefined' ? window.location.origin : ''}/verify-certificate/${one.code}`;
    return (
      <div className="space-y-4">
        <div className="flex gap-2 print:hidden">
          <button className="btn-primary" onClick={() => window.print()}>
            Print or save as PDF
          </button>
          <Link className="btn-ghost" href="/certificates">
            All certificates
          </Link>
        </div>
        <article className="mx-auto max-w-3xl space-y-6 rounded-xl border-4 border-double border-teal bg-card p-10 text-center print:border-teal" aria-label="Certificate">
          <Wordmark />
          <p className="text-sm uppercase tracking-[0.2em] text-ink-soft">{KIND[one.kind]}</p>
          <p className="text-sm">This is to certify that</p>
          <p className="text-4xl font-bold">{one.name}</p>
          <p className="text-base leading-relaxed">
            {one.kind === 'winner' ? 'won' : one.kind === 'merit' ? 'earned a place in the top ranks of' : 'took part in'} <strong>{one.contest}</strong>
            {one.team ? ` as part of team ${one.team}` : ''}, organised by {one.org}, ranking <strong>{one.rank}</strong> of {one.ofTotal}.
          </p>
          <p className="text-xs text-ink-soft">
            Ranks are final after a fairness check of every attempt. Issued {fmtDate(one.issuedAt)} · Certificate {one.code}
          </p>
          <p className="text-xs">
            Check it at <span className="font-mono">{verify}</span>
          </p>
        </article>
      </div>
    );
  }
  return (
    <>
      <PageHead icon={Award} eyebrow="Achievements" title="My certificates" sub="From contests you took part in. Anyone can check one with its code." />
      {list.length === 0 && (
        <Empty
          icon={Award}
          title="No certificates yet."
          action={
            <Link href="/contests" className="btn-primary btn-sm">
              See contests
            </Link>
          }
        >
          Take part in a contest and finish it fairly: winners, merit and every participant get a certificate that anyone can verify.
        </Empty>
      )}
      <ul className="space-y-2">
        {list.map((c) => (
          <li key={c.code} className="card flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold">{c.contest}</p>
              <p className="text-sm text-ink-soft">
                {KIND[c.kind]} · rank {c.rank} of {c.ofTotal} · {fmtDate(c.issuedAt)}
              </p>
            </div>
            <div className="flex gap-2">
              <Link className="btn-ghost" href={`/certificates?code=${c.code}`}>
                View and print
              </Link>
              <Link className="btn-ghost" href={`/share/${c.code}`}>
                Share
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function CertificatesPage() {
  return <CandidateShell title="Certificates">{() => <Certificates />}</CandidateShell>;
}

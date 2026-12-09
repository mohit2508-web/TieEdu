import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import PublicHeader, { PublicFooter } from '@/components/PublicHeader';
import { fmtDate } from '@/lib/api';
import { serverGet } from '@/lib/server';

interface V { valid: boolean; name: string; boardName: string; kind: string; rank: number; ofTotal: number; team: string | null; contest: string; slug: string; org: string; issuedAt: string }
interface Props { v: V | null; code: string }

export const getServerSideProps: GetServerSideProps<Props> = async ({ params, res }) => {
  const code = String(params?.code ?? '').slice(0, 20);
  const r = await serverGet<V>(`/public/certificates/${encodeURIComponent(code)}`);
  res.setHeader('X-Robots-Tag', 'noindex');
  return { props: { v: r.data, code } };
};

/** Anyone (an employer, a college) can check a certificate. The real name is masked. */
export default function VerifyCertificate({ v, code }: Props) {
  return (
    <>
      <Head>
        <title>Check a certificate · TiEEdu Exam</title>
        <meta name="robots" content="noindex" />
      </Head>
      <PublicHeader />
      <main className="mx-auto max-w-xl space-y-4 px-5 py-10">
        <h1 className="text-2xl font-bold">Certificate check</h1>
        {v ? (
          <section className="card space-y-2 border-ok" aria-label="Result">
            <p className="text-lg font-semibold text-ok">✓ Genuine certificate</p>
            <p>
              <strong>{v.name}</strong> (on the leaderboard as {v.boardName})
            </p>
            <p>
              {v.kind === 'winner' ? 'Winner' : v.kind === 'merit' ? 'Merit' : 'Participation'} · rank {v.rank} of {v.ofTotal}
              {v.team ? ` · team ${v.team}` : ''}
            </p>
            <p>
              <Link className="text-teal underline" href={`/contests/${v.slug}`}>
                {v.contest}
              </Link>{' '}
              by {v.org} · issued {fmtDate(v.issuedAt)}
            </p>
            <p className="text-xs text-ink-soft">Code {code}. Names are partly hidden to protect privacy.</p>
          </section>
        ) : (
          <section className="card border-danger">
            <p className="font-semibold text-danger">No certificate has the code {code}.</p>
            <p className="text-sm">Check the code letter by letter. A certificate that is not found here is not genuine.</p>
          </section>
        )}
      </main>
      <PublicFooter />
    </>
  );
}

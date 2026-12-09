import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import PublicHeader, { PublicFooter } from '@/components/PublicHeader';
import VerifyCard from '@/components/VerifyCard';
import { DefList } from '@/components/ui';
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
      <main className="mx-auto max-w-xl space-y-6 px-5 py-12 sm:py-16">
        <div>
          <p className="eyebrow">Verify</p>
          <h1 className="mt-2 text-3xl font-semibold">Certificate check</h1>
        </div>
        {v ? (
          <VerifyCard ok title="✓ Genuine certificate" kind="Certificate" code={code} note="Names are partly hidden to protect privacy.">
            <p className="text-lg">
              <strong className="font-semibold">{v.name}</strong> <span className="text-ink-soft">(on the leaderboard as {v.boardName})</span>
            </p>
            <DefList
              items={[
                ['Award', `${v.kind === 'winner' ? 'Winner' : v.kind === 'merit' ? 'Merit' : 'Participation'}`],
                ['Rank', `${v.rank} of ${v.ofTotal}${v.team ? ` · team ${v.team}` : ''}`],
                [
                  'Contest',
                  <Link key="c" className="link" href={`/contests/${v.slug}`}>
                    {v.contest}
                  </Link>,
                ],
                ['Organised by', v.org],
                ['Issued', fmtDate(v.issuedAt)],
              ]}
            />
          </VerifyCard>
        ) : (
          <VerifyCard ok={false} title={`No certificate has the code ${code}.`} kind="Certificate" code={code} note="Check the code letter by letter. A certificate that is not found here is not genuine." />
        )}
      </main>
      <PublicFooter />
    </>
  );
}

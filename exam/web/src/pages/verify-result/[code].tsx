import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import PublicHeader, { PublicFooter } from '@/components/PublicHeader';
import VerifyCard from '@/components/VerifyCard';
import { DefList } from '@/components/ui';
import { serverGet } from '@/lib/server';

interface Card { name: string; examId: string; org: string; drive: string; round: string; decision: string; releasedAt: string; scores: { score: number; max: number; percentile: number | null } | null }

export const getServerSideProps: GetServerSideProps<{ card: Card | null; code: string }> = async ({ params }) => {
  const code = String(params?.code ?? '').slice(0, 20);
  const r = await serverGet<Card>(`/public/scorecard/${encodeURIComponent(code)}`);
  return { props: { card: r.data, code } };
};

/** A candidate can share this link as proof of a released result. Personal details are masked. */
export default function VerifyResult({ card, code }: { card: Card | null; code: string }) {
  return (
    <>
      <Head>
        <title>Verify a result · TiEEdu Exam</title>
        <meta name="robots" content="noindex" />
      </Head>
      <PublicHeader />
      <main className="mx-auto max-w-xl space-y-6 px-5 py-12 sm:py-16">
        <div>
          <p className="eyebrow">Verify</p>
          <h1 className="mt-2 text-3xl font-semibold">Result check</h1>
        </div>
        {!card ? (
          <VerifyCard ok={false} title="✗ No released result has this code." kind="Result" code={code} note="Check the link or code you were given. A result that is not found here is not genuine." />
        ) : (
          <VerifyCard
            ok
            title="✓ Genuine result, issued by TiEEdu Exam"
            kind="Result"
            code={code}
            note={`Personal details are partly hidden to protect privacy. Released ${new Date(card.releasedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.`}
          >
            <p className="mb-2 text-lg font-semibold">
              {card.name} <span className="font-normal text-ink-soft">({card.examId})</span>
            </p>
            <DefList
              items={[
                ['Organisation', card.org],
                ['Drive', card.drive],
                ['Round', card.round],
                ['Decision', <span key="d" className={card.decision === 'shortlisted' ? 'text-ok' : ''}>{card.decision === 'shortlisted' ? 'Shortlisted' : 'Not taken forward'}</span>],
                ...(card.scores
                  ? ([['Score', `${card.scores.score} / ${card.scores.max}${card.scores.percentile !== null ? ` · ${card.scores.percentile} percentile` : ''}`]] as [string, string][])
                  : []),
              ]}
            />
          </VerifyCard>
        )}
      </main>
      <PublicFooter />
    </>
  );
}

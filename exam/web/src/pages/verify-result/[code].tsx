import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { Wordmark } from '@/components/ui';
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
      <main className="mx-auto max-w-md px-5 py-12">
        <Link href="/">
          <Wordmark />
        </Link>
        <div className="card mt-6 space-y-3">
          <p className="font-mono text-sm text-ink-soft">{code}</p>
          {!card ? (
            <p className="text-lg font-bold text-danger">✗ No released result has this code.</p>
          ) : (
            <>
              <p className="text-lg font-bold text-ok">✓ Genuine result, issued by TiEEdu Exam</p>
              <dl className="space-y-1 text-sm">
                <div>
                  {card.name} ({card.examId})
                </div>
                <div>
                  {card.org} · {card.drive} · {card.round}
                </div>
                <div className="font-semibold">{card.decision === 'shortlisted' ? 'Shortlisted' : 'Not taken forward'}</div>
                {card.scores && (
                  <div>
                    Score {card.scores.score} / {card.scores.max}
                    {card.scores.percentile !== null && ` · ${card.scores.percentile} percentile`}
                  </div>
                )}
                <div className="text-xs text-ink-soft">Released {new Date(card.releasedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
              </dl>
            </>
          )}
        </div>
      </main>
    </>
  );
}

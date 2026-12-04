import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { Wordmark } from '@/components/ui';
import { serverGet } from '@/lib/server';

interface Check { valid: boolean; name: string; examId: string; drive: string; org: string; round: string; startsAt: string }

export const getServerSideProps: GetServerSideProps<{ check: Check | null; code: string }> = async ({ params }) => {
  const code = String(params?.code ?? '').slice(0, 20);
  const r = await serverGet<Check>(`/public/admit/${encodeURIComponent(code)}`);
  return { props: { check: r.data, code } };
};

/** What the QR on an admit card opens: is this card genuine? Personal details are masked. */
export default function VerifyAdmit({ check, code }: { check: Check | null; code: string }) {
  return (
    <>
      <Head>
        <title>Check an admit card · TiEEdu Exam</title>
        <meta name="robots" content="noindex" />
      </Head>
      <main className="mx-auto max-w-md px-5 py-12">
        <Link href="/">
          <Wordmark />
        </Link>
        <div className="card mt-6 space-y-3">
          <p className="font-mono text-sm text-ink-soft">{code}</p>
          {!check && <p className="text-lg font-bold text-danger">✗ No admit card has this code.</p>}
          {check && (
            <>
              <p className={`text-lg font-bold ${check.valid ? 'text-ok' : 'text-danger'}`}>{check.valid ? '✓ Genuine admit card' : '✗ This candidate withdrew'}</p>
              <dl className="space-y-1 text-sm">
                <div>Candidate: {check.name} ({check.examId})</div>
                <div>
                  {check.org} · {check.drive} · {check.round}
                </div>
                <div>Exam: {new Date(check.startsAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
              </dl>
            </>
          )}
        </div>
      </main>
    </>
  );
}

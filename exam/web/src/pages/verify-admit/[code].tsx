import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import PublicHeader, { PublicFooter } from '@/components/PublicHeader';
import VerifyCard from '@/components/VerifyCard';
import { DefList } from '@/components/ui';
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
      <PublicHeader />
      <main className="mx-auto max-w-xl space-y-6 px-5 py-12 sm:py-16">
        <div>
          <p className="eyebrow">Verify</p>
          <h1 className="mt-2 text-3xl font-semibold">Admit card check</h1>
        </div>
        {!check ? (
          <VerifyCard ok={false} title="✗ No admit card has this code." kind="Admit card" code={code} note="Check the code on the card. A card that is not found here is not genuine." />
        ) : (
          <VerifyCard ok={check.valid} title={check.valid ? '✓ Genuine admit card' : '✗ This candidate withdrew'} kind="Admit card" code={code} note="Personal details are partly hidden to protect privacy.">
            <DefList
              items={[
                ['Candidate', `${check.name} (${check.examId})`],
                ['Organisation', check.org],
                ['Drive', check.drive],
                ['Round', check.round],
                ['Exam', new Date(check.startsAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })],
              ]}
            />
          </VerifyCard>
        )}
      </main>
      <PublicFooter />
    </>
  );
}

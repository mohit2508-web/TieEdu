import Head from 'next/head';
import { Wordmark } from '@/components/ui';

/**
 * The quit URL in every TiEEdu .seb config: when Safe Exam Browser loads this
 * page it closes by itself. In a normal browser it just says so.
 */
export default function SebQuit() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper p-4">
      <Head>
        <title>Exam finished · TiEEdu Exam</title>
        <meta name="robots" content="noindex" />
      </Head>
      <div className="card max-w-md space-y-3 text-center">
        <Wordmark small />
        <h1 className="text-lg font-bold">You can close Safe Exam Browser now</h1>
        <p className="text-sm text-ink-soft">Your exam was received. If Safe Exam Browser does not close by itself, quit it from its menu.</p>
      </div>
    </div>
  );
}

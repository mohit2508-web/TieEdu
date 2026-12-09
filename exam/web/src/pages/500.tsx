import Head from 'next/head';
import Link from 'next/link';
import { RefreshCw, ServerCrash } from 'lucide-react';

/** Static error page (no data fetching, so it works even when the API is down). */
export default function ServerError() {
  return (
    <>
      <Head>
        <title>Something went wrong · TiEEdu Exam</title>
        <meta name="robots" content="noindex" />
      </Head>
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-5 py-20 text-center">
        <span aria-hidden className="flex h-16 w-16 items-center justify-center rounded-2xl bg-danger-soft text-danger">
          <ServerCrash className="h-8 w-8" />
        </span>
        <h1 className="mt-6 text-3xl font-semibold">Something went wrong on our side</h1>
        <p className="mt-3 text-ink-soft">Please try again in a minute. If you were in an exam, your answers are saved and the team is told about the problem.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {/* A full reload on purpose. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/exams" className="btn-primary">
            <RefreshCw aria-hidden className="h-4 w-4" />
            Try again
          </a>
          <Link href="/" className="btn-ghost">
            Home
          </Link>
        </div>
      </main>
    </>
  );
}

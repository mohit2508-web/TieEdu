import Head from 'next/head';
import Link from 'next/link';
import { ArrowLeft, Compass } from 'lucide-react';
import PublicHeader, { PublicFooter } from '@/components/PublicHeader';

export default function NotFound() {
  return (
    <>
      <Head>
        <title>Page not found · TiEEdu Exam</title>
        <meta name="robots" content="noindex" />
      </Head>
      <div className="flex min-h-screen flex-col">
        <PublicHeader />
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-5 py-20 text-center">
          <span aria-hidden className="flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-soft text-teal">
            <Compass className="h-8 w-8" />
          </span>
          <p className="mt-6 font-mono text-sm font-semibold text-ink-faint">404</p>
          <h1 className="mt-1 text-3xl font-semibold">This page could not be found</h1>
          <p className="mt-3 text-ink-soft">The link may be old or mistyped. If you were in an exam, your answers are safe: open My exams and continue from there.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/exams" className="btn-primary">
              My exams
            </Link>
            <Link href="/" className="btn-ghost">
              <ArrowLeft aria-hidden className="h-4 w-4" />
              Home
            </Link>
          </div>
        </main>
        <PublicFooter />
      </div>
    </>
  );
}

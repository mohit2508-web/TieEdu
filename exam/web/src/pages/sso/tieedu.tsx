import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import { Notice, Wordmark } from '@/components/ui';
import { api, errText } from '@/lib/api';

/**
 * Where tieedu.in sends a student who pressed "Start" (?lt=<one-time token>).
 * The token is exchanged server-to-server; the student lands signed in on the
 * exam lobby. The token is removed from the address bar straight away.
 */
export default function TieeduSso() {
  const router = useRouter();
  const [error, setError] = useState('');
  const done = useRef(false);
  useEffect(() => {
    if (!router.isReady || done.current) return;
    done.current = true;
    const token = typeof router.query.lt === 'string' ? router.query.lt : '';
    window.history.replaceState(null, '', '/sso/tieedu');
    if (!token) return setError('This link has no launch code. Go back to tieedu.in and press Start again.');
    api<{ redirect: string }>('/sso/tieedu', { body: { token } }).then((r) => router.replace(r.redirect), (e) => setError(errText(e)));
  }, [router]);
  return (
    <>
      <Head>
        <title>Opening your exam · TiEEdu Exam</title>
        <meta name="robots" content="noindex" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <main className="mx-auto max-w-md px-5 py-16 text-center">
        <Wordmark />
        {!error ? (
          <p className="mt-6 text-sm text-ink-soft" role="status">
            Signing you in from tieedu.in…
          </p>
        ) : (
          <div className="mt-6 space-y-4 text-left">
            <Notice kind="error">{error}</Notice>
            <a href="https://tieedu.in" className="btn-ghost">
              Back to tieedu.in
            </a>
            <p className="text-xs text-ink-soft">
              Already have an Exam ID?{' '}
              <Link href="/login" className="text-teal underline">
                Sign in here
              </Link>
            </p>
          </div>
        )}
      </main>
    </>
  );
}

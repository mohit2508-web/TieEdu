import Head from 'next/head';
import Link from 'next/link';
import { Wordmark } from '@/components/ui';
import { SITE_URL } from '@/lib/site';

const CONTACT = (process.env.NEXT_PUBLIC_SECURITY_CONTACT || 'mailto:security@tieedu.in').replace(/^mailto:/, '');

/** E9a: what TiEEdu Exam does to keep exams and data safe, and how to report a problem (plan §10). */
export default function Security() {
  return (
    <>
      <Head>
        <title>Security · TiEEdu Exam</title>
        <meta name="description" content="How TiEEdu Exam protects exams and personal data, and how to report a security problem." />
        <link rel="canonical" href={`${SITE_URL}/security`} />
      </Head>
      <header className="border-b border-rule bg-card">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link href="/">
            <Wordmark />
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-8 px-5 py-10 leading-relaxed">
        <div>
          <h1 className="text-3xl font-bold">Security</h1>
          <p className="mt-2 text-ink-soft">What we do to keep exams fair and your data safe, what we do not claim, and how to tell us about a problem.</p>
        </div>

        <section aria-labelledby="done">
          <h2 id="done" className="text-xl font-bold">What we do</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5">
            <li>TiEEdu Exam runs separately from tieedu.in: its own database, its own sign-in, its own team.</li>
            <li>Questions and exam evidence (pictures, files) are encrypted when stored. Each paper is sent to the browser encrypted and opened only when the exam starts.</li>
            <li>The exam timer runs on our server, not in your browser. Answers save automatically and survive a dropped connection.</li>
            <li>Every exam is scored twice by two separately written scorers. If they disagree, the result is held until a person checks it.</li>
            <li>Staff and organisation accounts need a password and an authenticator app. Important actions need a second person to approve them.</li>
            <li>Every action by staff is written to an audit log that cannot be changed without it showing.</li>
            <li>Requests are rate-limited, and the site is served over HTTPS only.</li>
            <li>Camera pictures from proctored exams are deleted after 90 days unless they are needed for an open review or appeal. Sound is never recorded.</li>
          </ul>
        </section>

        <section aria-labelledby="claim">
          <h2 id="claim" className="text-xl font-bold">What we do not claim</h2>
          <p className="mt-3">
            No online exam can promise zero cheating. We combine security levels (from secure browser mode up to test centres with an invigilator), evidence and review by people. A flag is never a verdict: a person decides, and every candidate can appeal once.
          </p>
        </section>

        <section aria-labelledby="report">
          <h2 id="report" className="text-xl font-bold">Report a security problem</h2>
          <p className="mt-3">
            Email <a className="font-semibold text-teal underline" href={`mailto:${CONTACT}`}>{CONTACT}</a> with what you found, the steps to see it, and what an attacker could do with it. Please do not include other people’s personal data.
          </p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5">
            <li>We will confirm we received it and keep you updated until it is fixed.</li>
            <li>If you act in good faith and follow this page, we will not take legal action against you for your research.</li>
            <li>With your permission, we will thank you by name once the problem is fixed.</li>
          </ul>
          <h3 className="mt-5 font-semibold">Please do not</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>test during a live exam, or in a way that could disturb candidates;</li>
            <li>flood the service (denial of service), send spam, or trick our staff or users;</li>
            <li>open, change or keep data that is not yours: stop and tell us as soon as you see it;</li>
            <li>share the problem publicly before we have fixed it.</li>
          </ul>
        </section>

        <p className="text-sm text-ink-soft">
          Machine-readable contact: <a className="underline" href="/.well-known/security.txt">/.well-known/security.txt</a>
        </p>
      </main>
    </>
  );
}

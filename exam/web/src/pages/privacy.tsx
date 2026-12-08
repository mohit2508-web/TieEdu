import Head from 'next/head';
import Link from 'next/link';
import { Wordmark } from '@/components/ui';
import { SITE_URL } from '@/lib/site';

/**
 * E9c: privacy notice (Digital Personal Data Protection Act, 2023). The
 * retention periods match exam/api/src/services/privacy.ts RETENTION. Names
 * come from settings: NEXT_PUBLIC_LEGAL_NAME, NEXT_PUBLIC_GRIEVANCE_NAME,
 * NEXT_PUBLIC_GRIEVANCE_EMAIL. Until NEXT_PUBLIC_PRIVACY_REVIEWED=1 the page
 * says the text is still being reviewed by our lawyers.
 */
const LEGAL = process.env.NEXT_PUBLIC_LEGAL_NAME || 'TiEEdu';
const OFFICER = process.env.NEXT_PUBLIC_GRIEVANCE_NAME || 'Grievance Officer, TiEEdu Exam';
const OFFICER_EMAIL = process.env.NEXT_PUBLIC_GRIEVANCE_EMAIL || 'grievance@tieedu.in';
const REVIEWED = process.env.NEXT_PUBLIC_PRIVACY_REVIEWED === '1';

const Row = ({ what, how }: { what: string; how: string }) => (
  <tr>
    <td className="py-2 pr-4 align-top font-semibold">{what}</td>
    <td className="py-2 align-top">{how}</td>
  </tr>
);

export default function Privacy() {
  return (
    <>
      <Head>
        <title>Privacy notice · TiEEdu Exam</title>
        <meta name="description" content="What personal data TiEEdu Exam collects, why, who sees it, how long we keep it and your rights." />
        <link rel="canonical" href={`${SITE_URL}/privacy`} />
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
          <h1 className="text-3xl font-bold">Privacy notice</h1>
          <p className="mt-2 text-ink-soft">TiEEdu Exam (exam.tieedu.in) is run by {LEGAL}. This notice explains, in plain words, what we collect, why, who sees it, how long we keep it, and what you can do.</p>
          {!REVIEWED && <p className="mt-3 rounded-lg bg-signal-soft px-3 py-2 text-sm">This notice is being reviewed by our lawyers. The facts in it are accurate today; the wording may change.</p>}
        </div>

        <section aria-labelledby="what">
          <h2 id="what" className="text-xl font-bold">What we collect and why</h2>
          <table className="mt-3 w-full text-sm">
            <tbody className="divide-y divide-rule">
              <Row what="Your account" how="Name, email, optional phone, Exam ID, a password (stored only as a one-way hash). To sign you in and put you on the right exams." />
              <Row what="Your profile" how="College, degree, branch, batch, CGPA, backlogs, city: only what you type. To check eligibility for hiring drives you choose to apply to." />
              <Row what="Your exams" how="Your answers, the time you took, and events like leaving the exam window. To mark your exam and check that it was fair." />
              <Row what="Proctored exams only (when the exam says so, and only after you agree on screen)" how="Pictures from your camera every few seconds, pictures of your screen, a picture of your ID card and of your room. Face and phone checks run on your own device. Sound is never recorded." />
              <Row what="Test centres" how="Your seat and when you were checked in at the door." />
              <Row what="Device and network" how="Your IP address and browser, to keep your account safe and to spot shared or unusual logins." />
            </tbody>
          </table>
          <p className="mt-3 text-sm">We do not ask for your Aadhaar number. We do not sell your data or show you advertising.</p>
        </section>

        <section aria-labelledby="who">
          <h2 id="who" className="text-xl font-bold">Who sees it</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5">
            <li>The organisation running an exam you take (a company or college) sees your results for that exam when they are released, and your answers where they mark them. They never see your other exams.</li>
            <li>The TiEEdu Exam team: proctors during the exam, reviewers if an exam is flagged. Every look at your pictures is recorded.</li>
            <li>If you came from tieedu.in, your result for that test is sent back to your tieedu.in account.</li>
            <li>Our service providers, who store data for us under contract: the servers and file storage we rent, and the service that runs code answers. They may not use it for anything else.</li>
          </ul>
        </section>

        <section aria-labelledby="keep">
          <h2 id="keep" className="text-xl font-bold">How long we keep it</h2>
          <table className="mt-3 w-full text-sm">
            <tbody className="divide-y divide-rule">
              <Row what="Proctoring pictures" how="90 days after the exam closes (longer only while a review or appeal about that exam is open)." />
              <Row what="Answers, events, the paper, device details" how="3 years after the exam; after that only the score stays." />
              <Row what="Accounts" how="Until you delete yours. Accounts with no sign-in and no exam for 3 years are anonymised." />
              <Row what="Sign-in records" how="Sessions 30 days after they end; sign-in attempts 90 days." />
              <Row what="The security log" how="Kept, because it cannot be changed without that showing. It holds ids and IP addresses of actions, not your answers or pictures." />
            </tbody>
          </table>
        </section>

        <section aria-labelledby="rights">
          <h2 id="rights" className="text-xl font-bold">Your rights</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5">
            <li><strong>See your data:</strong> on <Link href="/profile" className="underline">My profile</Link>, “Download my data” gives you a file with everything we hold about you.</li>
            <li><strong>Correct it:</strong> edit your profile any time; write to us to correct anything else.</li>
            <li><strong>Delete it:</strong> “Delete my account” on My profile removes your name, email, phone, profile and pictures at once. Scores of exams you took stay without your name, because organisations rely on them. While an exam is running, or a review or appeal about it is open, deleting waits until it is decided.</li>
            <li><strong>Withdraw consent</strong> for proctoring by not starting a proctored exam; past pictures follow the periods above.</li>
            <li><strong>Nominate</strong> someone to act for you if you cannot: write to the Grievance Officer.</li>
          </ul>
        </section>

        <section aria-labelledby="grievance">
          <h2 id="grievance" className="text-xl font-bold">Grievance Officer</h2>
          <p className="mt-3">
            {OFFICER} · <a className="font-semibold text-teal underline" href={`mailto:${OFFICER_EMAIL}`}>{OFFICER_EMAIL}</a>
          </p>
          <p className="mt-2 text-sm">
            We reply to every complaint. If you are not satisfied with our answer, you may complain to the Data Protection Board of India.
          </p>
        </section>

        <p className="text-sm text-ink-soft">
          See also: <Link href="/security" className="underline">Security</Link>.
        </p>
      </main>
    </>
  );
}

import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Notice, Wordmark } from '@/components/ui';
import { api, ApiError, errText, fmtDate } from '@/lib/api';

interface Admit { code: string; name: string; examId: string; drive: string; org: string; round: string; startsAt: string; lobbyOpensAt: string; minutes: number; level: string; status: string }

/** Printable admit card with a QR code anyone can scan to check it is genuine. */
export default function AdmitCard() {
  const router = useRouter();
  const roundId = typeof router.query.roundId === 'string' ? router.query.roundId : '';
  const [a, setA] = useState<Admit | null>(null);
  const [qr, setQr] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!roundId) return;
    api<Admit>(`/candidate/rounds/${roundId}/admit`).then(
      async (r) => {
        setA(r);
        setQr(await QRCode.toDataURL(`${window.location.origin}/verify-admit/${r.code}`, { margin: 1, width: 160 }));
      },
      (e) => {
        if (e instanceof ApiError && e.status === 401) void router.replace(`/login?next=/admit/${roundId}`);
        else setError(errText(e));
      }
    );
  }, [roundId, router]);
  if (error) return <div className="mx-auto max-w-xl p-8"><Notice kind="error">{error}</Notice></div>;
  if (!a) return <p className="p-8 text-sm text-ink-soft">Loading…</p>;
  return (
    <>
      <Head>
        <title>Admit card · {a.drive}</title>
      </Head>
      <main className="mx-auto max-w-2xl px-5 py-8 print:p-0">
        <div className="mb-4 flex gap-2 print:hidden">
          <button className="btn-primary" onClick={() => window.print()}>
            Print / save as PDF
          </button>
          <Link href="/exams" className="btn-ghost">
            My exams
          </Link>
        </div>
        <article className="card space-y-4 border-2 border-ink" aria-label="Admit card">
          <div className="flex items-start justify-between gap-4">
            <div>
              <Wordmark />
              <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">Admit card</p>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {qr && <img src={qr} width={120} height={120} alt={`QR code to verify admit card ${a.code}`} />}
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-ink-soft">Name</dt>
              <dd className="font-semibold">{a.name}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-soft">Exam ID</dt>
              <dd className="font-mono font-semibold">{a.examId}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-soft">Organisation</dt>
              <dd className="font-semibold">{a.org}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-soft">Drive / round</dt>
              <dd className="font-semibold">
                {a.drive} · {a.round}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-soft">Exam starts</dt>
              <dd className="font-semibold">{fmtDate(a.startsAt)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-soft">Lobby opens</dt>
              <dd className="font-semibold">{fmtDate(a.lobbyOpensAt)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-soft">Duration</dt>
              <dd className="font-semibold">{a.minutes} minutes</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-soft">Admit code</dt>
              <dd className="font-mono font-semibold">{a.code}</dd>
            </div>
          </dl>
          <div className="border-t border-rule pt-3 text-xs">
            <p className="font-semibold">On the day</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>Use a laptop or desktop with Google Chrome or Microsoft Edge. Run the system check the day before.</li>
              {a.level === 'L1' && <li>The exam runs in full screen. Leaving it, switching windows or connecting a second screen counts as a warning; 3 warnings submit the exam.</li>}
              <li>Enter the lobby from “My exams” any time after it opens. The timer starts at the exam start time for everyone.</li>
              <li>Keep your college ID card ready.</li>
            </ul>
          </div>
        </article>
      </main>
    </>
  );
}

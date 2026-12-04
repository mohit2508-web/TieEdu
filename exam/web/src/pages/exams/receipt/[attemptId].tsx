import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import CandidateShell from '@/components/CandidateShell';
import { Notice, PageHead } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';

interface Receipt { title: string; submittedAt: string; reason: string; receipt: string; answered: number; total: number; returnUrl: string | null }

const REASON: Record<string, string> = {
  candidate: 'You submitted it.',
  time_up: 'Time ran out, so it was submitted automatically with the answers saved until then.',
  strike_limit: 'It was submitted automatically after the warning limit for leaving the exam.',
  terminated: 'It was ended by the proctoring team (decided by two people). Your answers until then are kept. If you think this is wrong, you can appeal once the result is out.',
  staff: 'The exam team submitted it.',
};

function ReceiptView() {
  const router = useRouter();
  const id = typeof router.query.attemptId === 'string' ? router.query.attemptId : '';
  const [r, setR] = useState<Receipt | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (id) api<Receipt>(`/candidate/attempts/${id}/receipt`).then(setR, (e) => setError(errText(e)));
  }, [id]);
  if (error) return <Notice kind="error">{error}</Notice>;
  if (!r) return <p className="text-sm text-ink-soft">Loading…</p>;
  return (
    <>
      <PageHead title="Submitted" sub={r.title} />
      <div className="card space-y-3">
        <Notice kind="ok">Your exam was received at {fmtDate(r.submittedAt)}.</Notice>
        <p className="text-sm">{REASON[r.reason] || ''}</p>
        <p className="text-sm">
          You answered <strong>{r.answered}</strong> of {r.total} questions.
        </p>
        <div>
          <p className="label">Submission receipt</p>
          <code className="block break-all rounded bg-paper p-3 font-mono text-xs">{r.receipt}</code>
          <p className="mt-1 text-xs text-ink-soft">
            This code is a fingerprint of every answer you submitted. Keep it (a screenshot is fine). If there is ever a question about your answers, it proves exactly what you sent.
          </p>
        </div>
        <p className="text-sm text-ink-soft">Results are shared by the organisation when they release them.</p>
        <div className="flex flex-wrap gap-2">
          {r.returnUrl && (
            <a href={r.returnUrl} className="btn-primary" rel="noopener">
              Back to tieedu.in
            </a>
          )}
          <Link href="/exams" className="btn-ghost">
            Back to my exams
          </Link>
        </div>
      </div>
    </>
  );
}

export default function ReceiptPage() {
  return <CandidateShell title="Receipt">{() => <ReceiptView />}</CandidateShell>;
}

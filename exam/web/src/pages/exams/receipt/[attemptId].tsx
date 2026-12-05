import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState } from 'react';
import CandidateShell from '@/components/CandidateShell';
import { Notice, PageHead } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { looksLikeSeb } from '@/lib/seb';

interface Integrity { status: 'invalid' | 'cleared'; reason: string | null; decidedAt: string | null; appeal: { status: 'open' | 'upheld' | 'overturned'; message: string | null; at: string; decidedAt: string | null } | null; canAppeal: boolean; appealBy: string | null }
interface Receipt { title: string; submittedAt: string; reason: string; receipt: string; answered: number; total: number; returnUrl: string | null; integrity: Integrity | null }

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
  const load = useCallback(() => {
    if (id) api<Receipt>(`/candidate/attempts/${id}/receipt`).then(setR, (e) => setError(errText(e)));
  }, [id]);
  useEffect(() => load(), [load]);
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
        {r.integrity ? <IntegrityBox attemptId={id} i={r.integrity} onChange={load} /> : <p className="text-sm text-ink-soft">Results are shared by the organisation when they release them.</p>}
        <div className="flex flex-wrap gap-2">
          {r.returnUrl && (
            <a href={r.returnUrl} className="btn-primary" rel="noopener">
              Back to tieedu.in
            </a>
          )}
          <Link href="/exams" className="btn-ghost">
            Back to my exams
          </Link>
          {looksLikeSeb() && (
            // A real page load on purpose: SEB closes when it loads its quit URL.
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a href="/exams/seb-quit" className="btn-primary">
              Exit Safe Exam Browser
            </a>
          )}
        </div>
      </div>
    </>
  );
}

/** A final integrity decision, and the one appeal a candidate may make (plan §7.4). */
function IntegrityBox({ attemptId, i, onChange }: { attemptId: string; i: Integrity; onChange: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const send = async () => {
    setBusy(true);
    setErr('');
    try {
      await api(`/candidate/attempts/${attemptId}/appeal`, { body: { body: text } });
      onChange();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-3 rounded-lg border border-rule p-3" aria-labelledby="integrity-h">
      <h2 id="integrity-h" className="font-bold">
        Integrity review
      </h2>
      {i.status === 'invalid' ? (
        <Notice kind="error">
          After a review by two people, this attempt was marked <strong>invalid</strong>. Reason: {i.reason}
        </Notice>
      ) : (
        <Notice kind="ok">This attempt counts. An earlier decision was changed on appeal.</Notice>
      )}
      {i.appeal && (
        <div className="text-sm">
          <p>
            <strong>Your appeal</strong> (sent {fmtDate(i.appeal.at)}):{' '}
            {i.appeal.status === 'open' ? 'a person who did not review your exam is checking it. You will see the answer here.' : i.appeal.status === 'overturned' ? 'accepted.' : 'not accepted.'}
          </p>
          {i.appeal.message && <p className="mt-1 whitespace-pre-line rounded bg-paper p-2">{i.appeal.message}</p>}
        </div>
      )}
      {i.canAppeal && (
        <div className="space-y-2">
          <p className="text-sm">
            You can appeal once, until {fmtDate(i.appealBy)}. A person who did not review your exam will decide. Explain what happened; for example, what was on camera or why you left the window.
          </p>
          <label className="block text-sm">
            <span className="font-semibold">Your appeal</span>
            <textarea className="input mt-1 h-28" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          {err && <Notice kind="error">{err}</Notice>}
          <button className="btn-primary" disabled={busy || text.trim().length < 30} onClick={send}>
            {busy ? 'Sending…' : 'Send appeal'}
          </button>
          <p className="text-xs text-ink-soft">At least 30 characters. You cannot change it after sending.</p>
        </div>
      )}
    </section>
  );
}

export default function ReceiptPage() {
  return <CandidateShell title="Receipt">{() => <ReceiptView />}</CandidateShell>;
}

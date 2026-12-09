import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState } from 'react';
import CandidateShell from '@/components/CandidateShell';
import { Check, Clock, Copy, Fingerprint } from 'lucide-react';
import { Notice, Skeleton } from '@/components/ui';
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
  const [copied, setCopied] = useState(false);
  const load = useCallback(() => {
    if (id) api<Receipt>(`/candidate/attempts/${id}/receipt`).then(setR, (e) => setError(errText(e)));
  }, [id]);
  useEffect(() => load(), [load]);
  if (error) return <Notice kind="error">{error}</Notice>;
  if (!r) return <Skeleton lines={2} />;
  const copy = () => navigator.clipboard?.writeText(r.receipt).then(() => {
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }, () => {});
  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-8 flex flex-col items-center text-center">
        <span aria-hidden className="relative flex h-16 w-16 items-center justify-center rounded-full bg-ok text-white shadow-lift">
          <span className="absolute inset-0 animate-ping rounded-full bg-ok/30 [animation-iteration-count:2]" />
          <Check className="relative h-8 w-8" strokeWidth={2.75} />
        </span>
        <h1 className="mt-5 text-3xl font-semibold">Submitted</h1>
        <p className="mt-1 text-ink-soft">{r.title}</p>
      </div>
      <div className="space-y-4">
        <Notice kind="ok">Your exam was received at {fmtDate(r.submittedAt)}.</Notice>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="card-flat">
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-faint">Answered</p>
            <p className="mt-1 font-display text-3xl font-semibold tabular-nums">
              {r.answered}
              <span className="text-lg font-medium text-ink-faint"> / {r.total}</span>
            </p>
            <p className="mt-1 text-sm">
              You answered <strong>{r.answered}</strong> of {r.total} questions.
            </p>
          </div>
          <div className="card-flat">
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-faint">How it ended</p>
            <p className="mt-2 text-sm leading-relaxed">{REASON[r.reason] || ''}</p>
          </div>
        </div>
        <div className="card">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 font-semibold">
              <Fingerprint aria-hidden className="h-4 w-4 text-teal" /> Submission receipt
            </p>
            <button type="button" className="btn-ghost btn-sm" onClick={copy}>
              {copied ? <Check aria-hidden className="h-3.5 w-3.5 text-ok" /> : <Copy aria-hidden className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <code className="mt-3 block break-all rounded-xl border border-rule/70 bg-sand/50 p-4 font-mono text-[13px] leading-relaxed tracking-wide text-ink">{r.receipt}</code>
          <p className="mt-2 text-xs leading-relaxed text-ink-soft">
            This code is a fingerprint of every answer you submitted. Keep it (a screenshot is fine). If there is ever a question about your answers, it proves exactly what you sent.
          </p>
        </div>
        {r.integrity ? (
          <IntegrityBox attemptId={id} i={r.integrity} onChange={load} />
        ) : (
          <p className="flex items-center gap-2 rounded-xl bg-sand/60 px-4 py-3 text-sm text-ink-soft">
            <Clock aria-hidden className="h-4 w-4 shrink-0 text-teal" /> Results are shared by the organisation when they release them.
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {r.returnUrl && (
            <a href={r.returnUrl} className="btn-primary btn-lg" rel="noopener">
              Back to tieedu.in
            </a>
          )}
          <Link href="/exams" className="btn-ghost btn-lg">
            Back to my exams
          </Link>
          {looksLikeSeb() && (
            // A real page load on purpose: SEB closes when it loads its quit URL.
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a href="/exams/seb-quit" className="btn-primary btn-lg">
              Exit Safe Exam Browser
            </a>
          )}
        </div>
      </div>
    </div>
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
    <section className="card space-y-3" aria-labelledby="integrity-h">
      <h2 id="integrity-h" className="text-base font-semibold">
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
          {i.appeal.message && <p className="mt-2 whitespace-pre-line rounded-xl bg-sand/60 p-3">{i.appeal.message}</p>}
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

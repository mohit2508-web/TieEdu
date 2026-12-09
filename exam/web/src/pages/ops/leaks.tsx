import { useState } from 'react';
import OpsShell from '@/components/OpsShell';
import { Notice, PageHead } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { ScanSearch } from 'lucide-react';

interface Hit { attemptId: string; name: string; examId: string; exam: string; submittedAt: string | null; how: 'mark' | 'option_order' }
interface Result { byMark: Hit[]; byQuestion: { itemId: string; code: string; question: string; match: number; order: string[]; samePaperOrder: number; attempts: Hit[] }[] }

/**
 * Leak tracing (plan §7.3): paste text found in a chat group or on a site.
 * Every question a candidate sees carries an invisible mark of their paper;
 * if it was retyped, the order of the options narrows it down.
 * Photos show the visible Exam ID watermark instead.
 */
function Leaks() {
  const [text, setText] = useState('');
  const [r, setR] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setError('');
    setR(null);
    try {
      setR(await api<Result>('/ops/leaks/trace', { body: { text } }));
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const Row = ({ h }: { h: Hit }) => (
    <li className="text-sm">
      <strong>{h.name}</strong> ({h.examId}) · {h.exam}
      {h.submittedAt ? ` · submitted ${fmtDate(h.submittedAt)}` : ''}
    </li>
  );
  return (
    <>
      <PageHead icon={ScanSearch} title="Leak tracing" sub="Paste leaked text exactly as found (copy it from the chat or page; do not retype it). Every search is recorded. Retire every leaked question from the bank." />
      <section className="card mb-4 space-y-3">
        <label className="block text-sm">
          <span className="font-semibold">Leaked text</span>
          <textarea className="input mt-1 h-48 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <button className="btn-primary" disabled={busy || text.trim().length < 20} onClick={run}>
          {busy ? 'Searching…' : 'Trace'}
        </button>
        <p className="text-xs text-ink-soft">For a photo or screenshot, read the Exam ID in the faint watermark on the picture instead.</p>
      </section>
      {error && <Notice kind="error">{error}</Notice>}
      {r && (
        <div className="space-y-4" aria-live="polite">
          <section className="card space-y-2">
            <h2 className="font-bold">From the invisible mark</h2>
            {r.byMark.length ? (
              <>
                <Notice kind="warn">This text was copied from the paper of:</Notice>
                <ul className="space-y-1">{r.byMark.map((h) => <Row key={h.attemptId} h={h} />)}</ul>
              </>
            ) : (
              <p className="text-sm text-ink-soft">No mark found (the text was retyped, photographed, or is not from our papers).</p>
            )}
          </section>
          <section className="card space-y-3">
            <h2 className="font-bold">From the question text</h2>
            {r.byQuestion.length === 0 && <p className="text-sm text-ink-soft">No question from the last 180 days matches.</p>}
            {r.byQuestion.map((q) => (
              <div key={q.itemId} className="space-y-1 border-t border-rule pt-2">
                <p className="text-sm">
                  <strong>{q.code}</strong> ({Math.round(q.match * 100)}% match): {q.question}…
                </p>
                {q.order.length ? (
                  <p className="text-sm">
                    Options appear in the order {q.order.join(', ')}: <strong>{q.samePaperOrder}</strong> paper(s) showed them in that order.
                  </p>
                ) : (
                  <p className="text-xs text-ink-soft">Too few options in the text to narrow it down by their order.</p>
                )}
                {q.attempts.length > 0 && <ul className="space-y-1">{q.attempts.map((h) => <Row key={h.attemptId} h={h} />)}</ul>}
              </div>
            ))}
          </section>
        </div>
      )}
    </>
  );
}

export default function LeaksPage() {
  return (
    <OpsShell title="Leak tracing">
      <Leaks />
    </OpsShell>
  );
}

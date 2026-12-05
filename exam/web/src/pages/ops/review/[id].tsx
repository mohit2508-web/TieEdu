import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import OpsShell from '@/components/OpsShell';
import { Field, Notice, PageHead } from '@/components/ui';
import { api, errText } from '@/lib/api';

interface View {
  item: { item_id: string; code: string; version: number; topic: string; difficulty: string; kind: string; bank_name: string };
  blind: boolean;
  passage: { title: string; body: string } | null;
  content: any;
}

/**
 * Blind review: for choice, numeric and fill-in questions the reviewer
 * answers first and only sees the key after deciding. A wrong blind answer
 * means the key or the wording is unclear, so approval is refused.
 */
function Review() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const [v, setV] = useState<View | null>(null);
  const [answer, setAnswer] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ status: string; blindMatch: boolean | null; answer: any; explanation: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (id) api<View>(`/ops/items/${id}/review`).then(setV, (e) => setError(errText(e)));
  }, [id]);

  const blindAnswer = () => {
    if (!v) return null;
    if (v.item.kind === 'mcq_single' || v.item.kind === 'mcq_multi') return answer;
    if (v.item.kind === 'numeric' || v.item.kind === 'fill') return text.trim() || null;
    return null;
  };

  const decide = async (decision: 'approve' | 'return') => {
    setBusy(true);
    setError('');
    try {
      setResult(await api(`/ops/items/${id}/review`, { body: { decision, blindAnswer: blindAnswer(), comment } }));
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  if (!v) return error ? <Notice kind="error">{error}</Notice> : <p className="text-sm text-ink-soft">Loading…</p>;
  const c = v.content;
  const choice = v.item.kind === 'mcq_single' || v.item.kind === 'mcq_multi';

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/ops/review" className="text-teal underline">
          ← Review queue
        </Link>
      </p>
      <PageHead title={`Review ${v.item.code} · v${v.item.version}`} sub={`${v.item.bank_name} · ${v.item.topic} · ${v.item.difficulty} · ${v.item.kind.replace('_', ' ')}`} />
      {error && <div className="mb-4"><Notice kind="error">{error}</Notice></div>}

      {result ? (
        <div className="card space-y-4">
          <Notice kind={result.status === 'approved' ? 'ok' : 'warn'}>
            {result.status === 'approved' ? 'Approved. It can now be drawn into papers.' : 'Returned to the author with your comment.'}
            {result.blindMatch === false && ' Your blind answer did not match the key.'}
          </Notice>
          {result.answer && (
            <p className="text-sm">
              <strong>Key:</strong> <code className="font-mono">{JSON.stringify(result.answer)}</code>
            </p>
          )}
          {result.explanation && (
            <p className="text-sm">
              <strong>Explanation:</strong> {result.explanation}
            </p>
          )}
          <Link href="/ops/review" className="btn-primary">
            Next question
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="card space-y-4 lg:col-span-2">
            {v.passage && (
              <details className="rounded-lg bg-paper p-3 text-sm" open>
                <summary className="font-semibold">{v.passage.title}</summary>
                <p className="mt-2 whitespace-pre-line">{v.passage.body}</p>
              </details>
            )}
            <p className="whitespace-pre-line text-base">{c.stem}</p>
            {choice && (
              <fieldset className="space-y-2">
                <legend className="label">{v.blind ? 'Your answer (before you see the key)' : 'Options'}</legend>
                {c.options.map((o: { id: string; text: string }) => (
                  <label key={o.id} className="flex items-start gap-3 rounded-lg border border-rule px-3 py-2 text-sm hover:bg-paper">
                    <input
                      type={v.item.kind === 'mcq_multi' ? 'checkbox' : 'radio'}
                      name="blind"
                      checked={answer.includes(o.id)}
                      onChange={(e) => setAnswer(v.item.kind === 'mcq_multi' ? (e.target.checked ? [...answer, o.id] : answer.filter((x) => x !== o.id)) : [o.id])}
                    />
                    <span className="font-mono">{o.id}</span>
                    <span>{o.text}</span>
                  </label>
                ))}
              </fieldset>
            )}
            {(v.item.kind === 'numeric' || v.item.kind === 'fill') && (
              <Field label="Your answer (before you see the key)">
                <input className="input" value={text} onChange={(e) => setText(e.target.value)} />
              </Field>
            )}
            {v.item.kind === 'coding' && (
              <div className="space-y-3 text-sm">
                <p>
                  <strong>Languages:</strong> {c.coding.languages.join(', ')} · <strong>Time limit:</strong> {c.coding.time_limit_ms} ms
                </p>
                <pre className="overflow-x-auto rounded-lg bg-paper p-3 font-mono text-xs">{c.coding.reference.code}</pre>
                <table className="table font-mono text-xs">
                  <thead>
                    <tr>
                      <th>Input</th>
                      <th>Expected</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {c.coding.tests.map((tc: any, i: number) => (
                      <tr key={i}>
                        <td className="whitespace-pre">{tc.input}</td>
                        <td className="whitespace-pre">{tc.output}</td>
                        <td>{tc.sample ? 'sample' : 'hidden'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-xs text-ink-soft">Check the tests by hand: edge cases (empty, one item, largest input), and that the expected outputs follow from the reference.</p>
              </div>
            )}
            {v.item.kind === 'sql' && (
              <div className="space-y-3 text-sm">
                <pre className="overflow-x-auto rounded-lg bg-paper p-3 font-mono text-xs">{c.sql.setup}</pre>
                <pre className="overflow-x-auto rounded-lg bg-paper p-3 font-mono text-xs">{c.sql.reference}</pre>
                {c.sql.expected && <p className="text-xs text-ink-soft">The reference returns {c.sql.expected.rows.length} row(s) with columns {c.sql.expected.columns.join(', ')}.</p>}
              </div>
            )}
            {c.marked && (
              <div className="space-y-2 text-sm">
                <p className="label">Marking guide (markers only)</p>
                <p className="whitespace-pre-line rounded-lg bg-paper p-3">{c.marked.rubric}</p>
                <p className="text-xs text-ink-soft">
                  {c.marked.word_limit ? `Word limit ${c.marked.word_limit}. ` : ''}
                  {c.marked.file_types?.length ? `Files: ${c.marked.file_types.join(', ')}. ` : ''}
                  {c.marked.max_seconds ? `Recording up to ${c.marked.max_seconds} s. ` : ''}
                  Check that two markers would give the same mark from this guide alone.
                </p>
              </div>
            )}
          </div>
          <div className="card space-y-4">
            <Field label="Comment" hint="Required when returning. For coding and SQL, say what you checked.">
              <textarea className="input min-h-28" value={comment} onChange={(e) => setComment(e.target.value)} />
            </Field>
            <button className="btn-primary w-full" disabled={busy} onClick={() => decide('approve')}>
              Approve
            </button>
            <button className="btn-danger w-full" disabled={busy} onClick={() => decide('return')}>
              Return to author
            </button>
            {v.blind && <p className="text-xs text-ink-soft">If your answer differs from the key, approval is refused and you return it with a comment.</p>}
          </div>
        </div>
      )}
    </>
  );
}

export default function ReviewPage() {
  return (
    <OpsShell title="Review">
      <Review />
    </OpsShell>
  );
}

import { useCallback, useEffect, useState } from 'react';
import OpsShell from '@/components/OpsShell';
import { Empty, Notice, PageHead } from '@/components/ui';
import { api, errText } from '@/lib/api';
import { PenLine } from 'lucide-react';

interface Summary { exams: { sittingId: string; title: string; waiting: number; forMe: number }[]; forMe: number }
interface Task {
  attemptId: string; itemId: string; code: string; exam: string; questionNo: number; kind: 'subjective' | 'file' | 'audio'; maxPoints: number; round: number;
  question: string; rubric: string; limits: { wordLimit: number | null; maxSeconds: number | null } | null;
  answer: { text?: string; words?: number; file?: { url: string | null; name: string; type: string } };
}

/**
 * Blind marking (plan §4.5, E6): one answer at a time, no candidate name and
 * no other marker's mark. Two markers per answer; a third when they differ.
 */
function Marking() {
  const [sum, setSum] = useState<Summary | null>(null);
  const [exam, setExam] = useState('');
  const [task, setTask] = useState<Task | null | undefined>(undefined);
  const [left, setLeft] = useState(0);
  const [points, setPoints] = useState('');
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const loadSum = useCallback(() => api<Summary>('/ops/marking').then(setSum, (e) => setError(errText(e))), []);
  const next = useCallback(async () => {
    setPoints('');
    setComment('');
    setMsg('');
    try {
      const r = await api<{ task: Task | null; left: number }>(`/ops/marking/next${exam ? `?sittingId=${exam}` : ''}`);
      setTask(r.task);
      setLeft(r.left);
    } catch (e) {
      setError(errText(e));
    }
  }, [exam]);
  useEffect(() => {
    void loadSum();
  }, [loadSum]);

  const save = async () => {
    if (!task) return;
    setError('');
    setMsg('');
    try {
      const r = await api<{ state: string }>('/ops/marking', { body: { attemptId: task.attemptId, itemId: task.itemId, points: Number(points), comment } });
      // Load the next answer first, so the marks box never changes under the marker's hands.
      await next();
      void loadSum();
      setMsg(r.state === 'final' ? 'Saved. This answer is now fully marked.' : r.state === 'needs_third' ? 'Saved. The two marks differ a lot, so a third marker will look.' : 'Saved. A second marker will mark it too.');
    } catch (e) {
      setError(errText(e));
    }
  };

  const valid = points !== '' && Number(points) >= 0 && task && Number(points) <= task.maxPoints && Number.isInteger(Number(points) * 2);

  return (
    <>
      <PageHead icon={PenLine} title="Marking" sub="Mark from the guide only. You will not see who wrote the answer or what other markers gave." />
      <div className="mb-4 space-y-2" aria-live="polite">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
      </div>
      {sum && sum.exams.length === 0 && <Empty>Nothing waiting for marks.</Empty>}
      {sum && sum.exams.length > 0 && task === undefined && (
        <section className="card space-y-3">
          <p className="text-sm">
            <strong>{sum.forMe}</strong> answer(s) waiting for your mark.
          </p>
          <label className="block text-sm">
            <span className="font-semibold">Exam</span>
            <select className="input mt-1" value={exam} onChange={(e) => setExam(e.target.value)}>
              <option value="">All exams</option>
              {sum.exams.map((e) => (
                <option key={e.sittingId} value={e.sittingId}>
                  {e.title}: {e.forMe} for you ({e.waiting} waiting)
                </option>
              ))}
            </select>
          </label>
          <button className="btn-primary" disabled={!sum.forMe} onClick={() => void next()}>
            Start marking
          </button>
        </section>
      )}
      {task === null && <Empty>Nothing left for you to mark{exam ? ' in this exam' : ''}. Thank you.</Empty>}
      {task && (
        <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
          <section className="card space-y-3" aria-labelledby="ans-h">
            <p className="text-xs text-ink-soft">
              {task.exam} · question {task.questionNo} · answer {task.code} · {task.round === 3 ? 'third marker' : `marker ${task.round}`} · {left} left for you
            </p>
            <h2 id="ans-h" className="whitespace-pre-line font-semibold">
              {task.question}
            </h2>
            {task.kind === 'subjective' && (
              <>
                <div className="whitespace-pre-line rounded-lg border border-rule bg-paper p-3 text-base leading-relaxed">{task.answer.text}</div>
                <p className={`text-xs ${task.limits?.wordLimit && (task.answer.words ?? 0) > task.limits.wordLimit ? 'font-semibold text-danger' : 'text-ink-soft'}`}>
                  {task.answer.words} words{task.limits?.wordLimit ? ` (limit ${task.limits.wordLimit})` : ''}
                </p>
              </>
            )}
            {task.kind === 'audio' && task.answer.file?.url && <audio controls src={task.answer.file.url} className="w-full" aria-label="The spoken answer" />}
            {task.kind === 'file' && task.answer.file?.url && (
              <div className="space-y-2">
                {task.answer.file.type.startsWith('image/') ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={task.answer.file.url} alt="The uploaded answer" className="max-h-[32rem] rounded-lg border border-rule" />
                ) : (
                  <iframe src={task.answer.file.url} title="The uploaded answer (PDF)" className="h-[32rem] w-full rounded-lg border border-rule" />
                )}
                <a className="text-sm text-teal underline" href={task.answer.file.url} target="_blank" rel="noreferrer">
                  Open in a new tab
                </a>
              </div>
            )}
            {task.answer.file && !task.answer.file.url && <Notice kind="warn">The file could not be opened. Tell the exam team.</Notice>}
          </section>
          <aside className="space-y-4">
            <section className="card space-y-2">
              <h3 className="font-bold">Marking guide</h3>
              <p className="whitespace-pre-line text-sm">{task.rubric}</p>
            </section>
            <section className="card space-y-3">
              <label className="block text-sm">
                <span className="font-semibold">Marks (0 to {task.maxPoints}, steps of 0.5)</span>
                <input className="input mt-1 w-32 text-lg" inputMode="decimal" value={points} onChange={(e) => setPoints(e.target.value)} />
              </label>
              <label className="block text-sm">
                <span className="font-semibold">Comment {task.round === 3 ? '(required for the third marker)' : '(optional)'}</span>
                <textarea className="input mt-1 h-20" maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
              </label>
              <div className="flex gap-2">
                <button className="btn-primary" disabled={!valid || (task.round === 3 && comment.trim().length < 10)} onClick={save}>
                  Save and next
                </button>
                <button className="btn-ghost" onClick={() => setTask(undefined)}>
                  Stop
                </button>
              </div>
            </section>
          </aside>
        </div>
      )}
    </>
  );
}

export default function MarkingPage() {
  return (
    <OpsShell title="Marking">
      <Marking />
    </OpsShell>
  );
}

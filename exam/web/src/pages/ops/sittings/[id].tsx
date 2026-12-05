import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState } from 'react';
import OpsShell, { canDo, useMe } from '@/components/OpsShell';
import SebStaffPanel from '@/components/SebStaffPanel';
import { StaffCentre } from '@/components/CentrePanel';
import { Field, Notice, PageHead } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { fmtClock } from '@/lib/exam';

interface RosterRow {
  candidateId: string; examId: string; name: string; email: string; attemptId: string | null; status: string; endsAt: string | null; submittedAt: string | null;
  submitReason: string | null; strikes: number; flags: number; answered: number; total: number | null; score: number | null; maxScore: number | null; scoreStatus: string | null; extraMinutes: number;
}
interface Detail {
  sitting: { sitting_id: string; title: string; mode: string; level: string; opens_at: string; closes_at: string; duration_minutes: number; strike_limit: number; join_code: string | null; status: string; version: number };
  serverNow: string;
  roster: RosterRow[];
}

const STATUS_CLS: Record<string, string> = { not_started: 'text-ink-soft', lobby: 'text-ink', in_progress: 'text-teal font-semibold', submitted: 'text-ok' };

function SittingView() {
  const me = useMe();
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const [d, setD] = useState<Detail | null>(null);
  const [ids, setIds] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [offset, setOffset] = useState(0);
  const [, tick] = useState(0);
  const manage = canDo(me, 'ex.sitting.manage');

  const load = useCallback(() => {
    if (!id) return;
    api<Detail>(`/ops/sittings/${id}`).then(
      (r) => {
        setD(r);
        setOffset(new Date(r.serverNow).getTime() - Date.now());
      },
      (e) => setError(errText(e))
    );
  }, [id]);
  useEffect(() => {
    load();
    const t = setInterval(load, 10_000);
    const t2 = setInterval(() => tick((x) => x + 1), 1000);
    return () => {
      clearInterval(t);
      clearInterval(t2);
    };
  }, [load]);

  const act = async (path: string, body: Record<string, unknown>, ok: string, method = 'POST') => {
    setError('');
    setMsg('');
    try {
      const r = await api<{ added?: number; notFound?: string[]; requeued?: number }>(path, { method, body });
      setMsg(r.notFound?.length ? `${ok} Not found: ${r.notFound.join(', ')}` : r.requeued !== undefined ? `${ok} ${r.requeued} run(s) queued again.` : ok);
      load();
    } catch (e) {
      setError(errText(e));
    }
  };

  if (!d) return error ? <Notice kind="error">{error}</Notice> : <p className="text-sm text-ink-soft">Loading…</p>;
  const s = d.sitting;
  const now = Date.now() + offset;
  const c = { total: d.roster.length, live: d.roster.filter((r) => r.status === 'in_progress').length, done: d.roster.filter((r) => r.status === 'submitted').length };

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/ops/sittings" className="text-teal underline">
          ← Exams
        </Link>
      </p>
      <PageHead
        title={s.title}
        sub={`${s.level} · ${s.mode} · ${s.duration_minutes} min · ${fmtDate(s.opens_at)} to ${fmtDate(s.closes_at)}${s.join_code ? ` · code ${s.join_code}` : ''}${s.status === 'cancelled' ? ' · CANCELLED' : ''}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link className="btn-primary" href={`/ops/sittings/${id}/live`}>
              Open control room
            </Link>
            {manage && (
              <button className="btn-ghost" onClick={() => act(`/ops/sittings/${id}/integrity`, {}, 'Integrity check done. Amber and red attempts are in Integrity review.')}>
                Run integrity check
              </button>
            )}
            <a className="btn-ghost" href={`/v1/ops/sittings/${id}/results.csv`}>
              Download results (CSV)
            </a>
          </div>
        }
      />
      <div className="mb-4 space-y-3">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
      </div>
      {s.level === 'L3' && <SebStaffPanel sittingId={id} manage={manage} />}
      {s.level === 'L4' && <StaffCentre sittingId={id} manage={canDo(me, 'ex.centre.manage')} />}
      <section className="mb-6 grid grid-cols-3 gap-3" aria-label="Live counts">
        {[['Registered', c.total], ['In the exam now', c.live], ['Submitted', c.done]].map(([l, v]) => (
          <div key={l} className="card">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{l}</p>
            <p className="mt-1 text-3xl font-bold">{v}</p>
          </div>
        ))}
      </section>

      {manage && s.status === 'scheduled' && (
        <div className="card mb-6 space-y-3">
          <Field label="Add candidates" hint="Paste Exam IDs (TXM-…) or emails, separated by commas, spaces or new lines. Candidates must already have a TiEEdu Exam account.">
            <textarea className="input min-h-20 font-mono text-xs" value={ids} onChange={(e) => setIds(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={!ids.trim()} onClick={() => act(`/ops/sittings/${id}/candidates`, { identifiers: ids }, 'Candidates added.').then(() => setIds(''))}>
              Add
            </button>
            <button className="btn-ghost" onClick={() => act(`/ops/sittings/${id}/regrade`, {}, 'Re-grading started.')}>
              Re-run failed grading
            </button>
            <button
              className="btn-danger"
              onClick={() => {
                const reason = window.prompt('Why is this exam cancelled? (only possible before anyone starts)');
                if (reason) act(`/ops/sittings/${id}/cancel`, { reason }, 'Cancelled.');
              }}
            >
              Cancel exam
            </button>
          </div>
        </div>
      )}

      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Candidate</th>
              <th>Status</th>
              <th>Answered</th>
              <th>Warnings / flags</th>
              <th>Score</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {d.roster.map((r) => (
              <tr key={r.candidateId}>
                <td>
                  <span className="font-semibold">{r.name}</span>
                  <p className="font-mono text-xs text-ink-soft">{r.examId}</p>
                </td>
                <td className={`text-sm ${STATUS_CLS[r.status] || ''}`}>
                  {r.status.replace('_', ' ')}
                  {r.status === 'in_progress' && r.endsAt && <p className="font-mono text-xs">{fmtClock(new Date(r.endsAt).getTime() - now)} left</p>}
                  {r.submitReason && r.submitReason !== 'candidate' && <p className="text-xs text-ink-soft">({r.submitReason.replace('_', ' ')})</p>}
                  {r.extraMinutes > 0 && <p className="text-xs text-ink-soft">+{r.extraMinutes} min given</p>}
                </td>
                <td className="text-sm">{r.total ? `${r.answered}/${r.total}` : '—'}</td>
                <td className={`text-sm ${r.strikes >= s.strike_limit ? 'font-semibold text-danger' : ''}`}>
                  {s.level !== 'L0' ? `${r.strikes}/${s.strike_limit}` : '—'} · {r.flags}
                </td>
                <td className="text-sm">{r.score !== null ? `${r.score} / ${r.maxScore}${r.scoreStatus === 'pending' ? ' (grading)' : ''}` : '—'}</td>
                <td className="space-y-1 text-right">
                  {manage && r.attemptId && (r.status === 'in_progress' || r.status === 'lobby') && (
                    <>
                      <button
                        className="btn-ghost"
                        onClick={() => {
                          const minutes = window.prompt('Extra minutes (1–60)?', '10');
                          if (!minutes) return;
                          const reason = window.prompt('Reason (recorded), e.g. "Power cut, confirmed on call":');
                          if (reason) act(`/ops/attempts/${r.attemptId}/extend`, { minutes: Number(minutes), reason }, 'Extra time given.');
                        }}
                      >
                        Extra time
                      </button>
                      {r.status === 'in_progress' && (
                        <button
                          className="btn-danger"
                          onClick={() => {
                            const reason = window.prompt('Why submit this exam for the candidate? (recorded)');
                            if (reason) act(`/ops/attempts/${r.attemptId}/submit`, { reason }, 'Submitted.');
                          }}
                        >
                          Submit
                        </button>
                      )}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-ink-soft">Refreshes every 10 seconds. The full proctor control room (live flags, messages, webcam) arrives with phase E4.</p>
    </>
  );
}

export default function SittingPage() {
  return (
    <OpsShell title="Exam">
      <SittingView />
    </OpsShell>
  );
}

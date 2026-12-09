import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState } from 'react';
import OpsShell, { canDo, useMe } from '@/components/OpsShell';
import SebStaffPanel from '@/components/SebStaffPanel';
import { StaffCentre } from '@/components/CentrePanel';
import { Avatar, Field, Notice, PageHead, Stat, StatusChip } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { fmtClock } from '@/lib/exam';
import { Activity, CheckCheck, Users } from 'lucide-react';

interface RosterRow {
  candidateId: string; examId: string; name: string; email: string; attemptId: string | null; status: string; endsAt: string | null; submittedAt: string | null;
  submitReason: string | null; strikes: number; flags: number; answered: number; total: number | null; score: number | null; maxScore: number | null; scoreStatus: string | null; extraMinutes: number;
}
interface Detail {
  sitting: { on_demand?: boolean; sitting_id: string; title: string; mode: string; level: string; opens_at: string; closes_at: string; duration_minutes: number; strike_limit: number; join_code: string | null; status: string; version: number };
  serverNow: string;
  roster: RosterRow[];
  invites?: { email: string; invitedAt: string }[];
  personal?: { sittingId: string; createdAt: string; name: string; examId: string; status: string; score: number | null; maxScore: number | null; submittedAt: string | null }[] | null;
}

const STATUS_CLS: Record<string, string> = { not_started: 'text-ink-soft', lobby: 'text-ink', in_progress: 'text-teal font-semibold', submitted: 'text-ok' };

function SittingView() {
  const me = useMe();
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const [d, setD] = useState<Detail | null>(null);
  const [ids, setIds] = useState('');
  const [inviteUnknown, setInviteUnknown] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [offset, setOffset] = useState(0);
  const [, tick] = useState(0);
  const manage = canDo(me, 'ex.sitting.manage');
  const tieedu = !me.org; // proctoring, integrity, re-grading and force-submit stay with the TiEEdu team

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
      const r = await api<{ added?: number; notFound?: string[]; invited?: string[]; requeued?: number }>(path, { method, body });
      const parts = [r.added !== undefined ? `${r.added} added.` : ok];
      if (r.invited?.length) parts.push(`${r.invited.length} invited: they get their seat when they sign up with that email.`);
      if (r.notFound?.length) parts.push(`Not found: ${r.notFound.join(', ')}`);
      setMsg(r.requeued !== undefined ? `${ok} ${r.requeued} run(s) queued again.` : parts.join(' '));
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
        <Link href="/ops/sittings" className="back-link">
          ← Exams
        </Link>
      </p>
      <PageHead
        title={s.title}
        sub={`${s.level} · ${s.mode} · ${s.duration_minutes} min · ${fmtDate(s.opens_at)} to ${fmtDate(s.closes_at)}${s.join_code ? ` · code ${s.join_code}` : ''}${s.status === 'cancelled' ? ' · CANCELLED' : ''}`}
        action={
          d.sitting.on_demand ? undefined : (
          <div className="flex flex-wrap gap-2">
            {tieedu && (
              <Link className="btn-primary" href={`/ops/sittings/${id}/live`}>
                Open control room
              </Link>
            )}
            {tieedu && manage && (
              <button className="btn-ghost" onClick={() => act(`/ops/sittings/${id}/integrity`, {}, 'Integrity check done. Amber and red attempts are in Integrity review.')}>
                Run integrity check
              </button>
            )}
            <a className="btn-ghost" href={`/v1/ops/sittings/${id}/results.csv`}>
              Download results (CSV)
            </a>
          </div>
          )
        }
      />
      <div className="mb-4 space-y-3">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
      </div>
      {s.level === 'L3' && <SebStaffPanel sittingId={id} manage={manage} />}
      {s.level === 'L4' && <StaffCentre sittingId={id} manage={canDo(me, 'ex.centre.manage')} />}
      {!s.on_demand && (
      <section className="mb-6 grid grid-cols-3 gap-3" aria-label="Live counts">
        {[['Registered', c.total], ['In the exam now', c.live], ['Submitted', c.done]].map(([l, v]) => (
          <Stat key={l as string} label={l as string} value={String(v)} icon={l === 'Registered' ? Users : l === 'Submitted' ? CheckCheck : Activity} tone={l === 'In the exam now' && Number(v) > 0 ? 'attention' : 'plain'} />
        ))}
      </section>
      )}

      {s.on_demand && (
        <section className="card mb-6 space-y-3" aria-labelledby="od-h">
          <h2 id="od-h" className="font-semibold">On demand from tieedu.in</h2>
          <p className="text-sm text-ink-soft">
            Students start this test from tieedu.in. Each start gets its own exam (fresh paper), shown below. To connect a tieedu.in test, paste this id in Admin → Skill tests → the test → Run on TiEEdu Exam:
          </p>
          <p className="font-mono text-sm" data-testid="on-demand-id">{s.sitting_id}</p>
          {d.personal && d.personal.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Started from tieedu.in</th>
                    <th>Status</th>
                    <th>Score</th>
                  </tr>
                </thead>
                <tbody>
                  {d.personal.map((p) => (
                    <tr key={p.sittingId}>
                      <td>
                        <Link href={`/ops/sittings/${p.sittingId}`} className="font-semibold text-teal underline">
                          {p.name}
                        </Link>
                        <p className="font-mono text-xs text-ink-soft">{p.examId}</p>
                      </td>
                      <td className="text-xs">{fmtDate(p.createdAt)}</td>
                      <td className="text-sm">{p.status.replace('_', ' ')}</td>
                      <td className="text-sm">{p.score !== null ? `${p.score} / ${p.maxScore}` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-ink-soft">Nobody has started it yet.</p>
          )}
        </section>
      )}

      {manage && s.status === 'scheduled' && !s.on_demand && (
        <div className="card mb-6 space-y-3">
          <Field label="Add candidates" hint="Paste Exam IDs (TXM-…) or emails, separated by commas, spaces or new lines.">
            <textarea className="input min-h-20 font-mono text-xs" value={ids} onChange={(e) => setIds(e.target.value)} />
          </Field>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={inviteUnknown} onChange={(e) => setInviteUnknown(e.target.checked)} />
            <span>Keep emails without an account as invites. The seat is given when someone signs up with that email (tell your students to sign up with their college email).</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={!ids.trim()} onClick={() => act(`/ops/sittings/${id}/candidates`, { identifiers: ids, inviteUnknown }, 'Candidates added.').then(() => setIds(''))}>
              Add
            </button>
            {tieedu && (
              <button className="btn-ghost" onClick={() => act(`/ops/sittings/${id}/regrade`, {}, 'Re-grading started.')}>
                Re-run failed grading
              </button>
            )}
            <button
              className="btn-ghost"
              onClick={() => {
                const minutes = window.prompt('A problem on our side (outage, slow server, lab network)? Extra minutes for EVERYONE writing now (1–60):', '10');
                if (!minutes) return;
                const reason = window.prompt('What went wrong? (recorded in the audit log)');
                if (reason) act(`/ops/sittings/${id}/extend-all`, { minutes: Number(minutes), reason }, 'Extra time given to everyone writing.');
              }}
            >
              Problem on our side: extra time for all
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/20 bg-danger-soft/40 px-4 py-3">
            <p className="text-sm text-ink-soft">
              <span className="font-semibold text-danger">Danger zone.</span> Cancelling is only possible before anyone starts, and is recorded.
            </p>
            <button
              className="btn-danger btn-sm"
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

      {!!d.invites?.length && (
        <details className="card mb-6">
          <summary className="cursor-pointer text-sm font-semibold">Waiting to sign up ({d.invites.length})</summary>
          <p className="mt-2 text-xs text-ink-soft">These emails have no TiEEdu Exam account yet. They join this exam when they sign up with the same email.</p>
          <ul className="mt-2 columns-1 font-mono text-xs md:columns-2" data-testid="invites">
            {d.invites.map((i) => (
              <li key={i.email}>{i.email}</li>
            ))}
          </ul>
        </details>
      )}

      {!s.on_demand && (
      <div className="table-wrap">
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
                  <span className="flex items-center gap-2.5">
                    <Avatar name={r.name} size="sm" />
                    <span>
                      <span className="block font-semibold">{r.name}</span>
                      <span className="block font-mono text-xs text-ink-soft">{r.examId}</span>
                    </span>
                  </span>
                </td>
                <td className="text-sm">
                  <StatusChip status={r.status} />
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
                      {tieedu && r.status === 'in_progress' && (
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
      )}
      <p className="mt-3 text-xs text-ink-soft">Refreshes every 10 seconds.{tieedu ? ' Live flags, messages and camera pictures are in the control room.' : ''}</p>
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

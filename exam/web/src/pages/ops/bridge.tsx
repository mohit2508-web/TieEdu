import { useCallback, useEffect, useState } from 'react';
import OpsShell, { canDo, useMe } from '@/components/OpsShell';
import { Empty, Notice, PageHead } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { Link2 } from 'lucide-react';

interface Status {
  configured: boolean;
  provider: string | null;
  baseUrl: string | null;
  outbox: Record<string, number>;
  failed: { event_id: string; event_type: string; attempt_id: string; attempts: number; last_error: string; created_at: string }[];
  retrying: { event_id: string; event_type: string; attempts: number; last_error: string; next_attempt_at: string }[];
  launches: { created_at: string; tieedu_user_id: string; drive_ref: string; test_ref: string; sitting_title: string; exam_id: string }[];
}

/** The link with tieedu.in: sign-ins that came from there, and results going back. */
function Bridge() {
  const me = useMe();
  const [s, setS] = useState<Status | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(() => {
    api<Status>('/ops/bridge').then(setS, (e) => setError(errText(e)));
  }, []);
  useEffect(load, [load]);
  if (!s) return error ? <Notice kind="error">{error}</Notice> : <p className="text-sm text-ink-soft">Loading…</p>;
  return (
    <>
      <PageHead icon={Link2} title="tieedu.in link" sub="Students who press Start on a tieedu.in mock drive arrive here signed in; their results are sent back to tieedu.in automatically." />
      <div className="mb-4 space-y-3">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
        {!s.configured && <Notice kind="warn">Not switched on yet. The server team links the two sites with exam/ops/link-tieedu.sh (see the server handbook).</Notice>}
      </div>
      <section className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Results outbox">
        {[['Sent', s.outbox.sent ?? 0], ['Waiting', s.outbox.pending ?? 0], ['Failed', s.outbox.failed ?? 0], ['Provider', s.provider ?? '—']].map(([k, v]) => (
          <div key={k as string} className="card">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{k}</p>
            <p className={`mt-1 text-2xl font-bold ${k === 'Failed' && Number(v) > 0 ? 'text-danger' : ''}`}>{v}</p>
          </div>
        ))}
      </section>
      {(s.failed.length > 0 || s.retrying.length > 0) && (
        <div className="card mb-6 space-y-2">
          <h2 className="font-bold">Results not delivered yet</h2>
          {[...s.failed.map((f) => ({ ...f, state: 'failed' })), ...s.retrying.map((f) => ({ ...f, state: 'retrying' }))].map((f) => (
            <p key={f.event_id} className="text-sm">
              <span className={f.state === 'failed' ? 'font-semibold text-danger' : 'text-ink-soft'}>{f.state}</span> · {f.event_type} · {f.attempts} tries · <span className="font-mono text-xs">{f.last_error}</span>
            </p>
          ))}
          {s.failed.length > 0 && canDo(me, 'ex.sitting.manage') && (
            <button
              className="btn-primary"
              onClick={async () => {
                try {
                  const r = await api<{ requeued: number }>('/ops/bridge/retry', { body: {} });
                  setMsg(`${r.requeued} event(s) will be sent again.`);
                  load();
                } catch (e) {
                  setError(errText(e));
                }
              }}
            >
              Try the failed ones again
            </button>
          )}
        </div>
      )}
      <h2 className="mb-2 font-bold">Recent sign-ins from tieedu.in</h2>
      {s.launches.length === 0 ? (
        <Empty>None yet.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Exam ID</th>
                <th>Exam</th>
                <th>tieedu.in drive / test</th>
              </tr>
            </thead>
            <tbody>
              {s.launches.map((l, i) => (
                <tr key={i}>
                  <td className="text-xs">{fmtDate(l.created_at)}</td>
                  <td className="font-mono text-xs">{l.exam_id}</td>
                  <td>{l.sitting_title}</td>
                  <td className="font-mono text-xs text-ink-soft">
                    {l.drive_ref} / {l.test_ref}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function BridgePage() {
  return (
    <OpsShell title="tieedu.in link">
      <Bridge />
    </OpsShell>
  );
}

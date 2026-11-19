import React, { useCallback, useEffect, useState } from 'react';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, StatusPill, fmtDateTime, textareaCls } from '@/components/hq/HqShell';
import { ApprovalState, HqApproval, hqGet, hqPost } from '@/lib/hqApi';

/**
 * Approvals (plan §7.1): anything that cannot be undone needs a maker and a
 * different checker. The server enforces it; this screen shows what is
 * waiting for me and what I asked for.
 */

const Detail: React.FC<{ a: HqApproval }> = ({ a }) => {
  if (a.kind === 'claims_override' && a.payload?.text) {
    return (
      <div className="mt-2 space-y-2">
        <pre className="whitespace-pre-wrap text-sm text-body bg-app-warm border border-line rounded-xl p-3 font-sans">{a.payload.text}</pre>
        {Array.isArray(a.payload.warnings) && (
          <ul className="text-xs text-amber-deep space-y-0.5">
            {a.payload.warnings.map((w: any, i: number) => (
              <li key={i}>
                &ldquo;{w.match}&rdquo; — {w.message}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }
  return null;
};

const Waiting: React.FC<{ a: HqApproval; onDone: () => void }> = ({ a, onDone }) => {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const decide = async (decision: 'approve' | 'reject') => {
    setBusy(true);
    setError(null);
    try {
      await hqPost(`/approvals/${a.approval_id}/decide`, { decision, note });
      onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="py-4">
      <p className="text-sm font-semibold text-heading">{a.summary}</p>
      <p className="text-xs text-[--text-muted]">
        {a.kind_label} · from {a.maker_email} · {fmtDateTime(a.created_at)} · expires {fmtDateTime(a.expires_at)}
      </p>
      {a.maker_note && <p className="text-sm text-body mt-1">Reason given: {a.maker_note}</p>}
      <Detail a={a} />
      <label className="block text-sm font-semibold text-heading mt-3">
        Your note (required to reject)
        <textarea className={`${textareaCls} mt-1`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
      </label>
      <div className="flex flex-wrap items-center gap-2 mt-2">
        <button disabled={busy} onClick={() => decide('approve')} className="btn btn-primary px-4 text-sm focus-ring">
          Approve
        </button>
        <button disabled={busy} onClick={() => decide('reject')} className="btn btn-ghost px-4 text-sm focus-ring">
          Reject
        </button>
        <ErrorNote message={error} />
      </div>
    </li>
  );
};

const STATES: Array<ApprovalState | 'all'> = ['pending', 'approved', 'rejected', 'withdrawn', 'expired', 'all'];

const ApprovalsBody: React.FC = () => {
  const [state, setState] = useState<ApprovalState | 'all'>('pending');
  const [data, setData] = useState<{ mine: HqApproval[]; waiting: HqApproval[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await hqGet(`/approvals?state=${state}`));
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [state]);

  useEffect(() => {
    void load();
  }, [load]);

  const withdraw = async (id: string) => {
    if (!window.confirm('Withdraw this request?')) return;
    try {
      await hqPost(`/approvals/${id}/withdraw`);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <>
      <PageTitle title="Approvals" lead="Two people for anything that cannot be undone. You can never approve your own request; requests expire after 14 days." />
      <ErrorNote message={error} />
      <div className="space-y-5">
        <Panel title="Waiting for me">
          {!data ? (
            <Empty>Loading…</Empty>
          ) : data.waiting.length === 0 ? (
            <Empty>Nothing is waiting for your decision.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {data.waiting.map((a) => (
                <Waiting key={a.approval_id} a={a} onDone={load} />
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="My requests"
          action={
            <label className="text-sm text-body flex items-center gap-2">
              Show
              <select
                value={state}
                onChange={(e) => setState(e.target.value as ApprovalState | 'all')}
                className="h-9 rounded-xl border border-line bg-[var(--bg-surface)] px-2 text-sm font-semibold text-heading"
              >
                {STATES.map((s) => (
                  <option key={s} value={s}>
                    {s === 'all' ? 'All' : s[0].toUpperCase() + s.slice(1)}
                  </option>
                ))}
              </select>
            </label>
          }
        >
          {!data ? (
            <Empty>Loading…</Empty>
          ) : data.mine.length === 0 ? (
            <Empty>No requests.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {data.mine.map((a) => (
                <li key={a.approval_id} className="py-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-heading">{a.summary}</p>
                      <p className="text-xs text-[--text-muted]">
                        {a.kind_label} · {fmtDateTime(a.created_at)}
                        {a.checker_email ? ` · decided by ${a.checker_email}` : ''}
                      </p>
                      {a.checker_note && <p className="text-sm text-body mt-1">Note: {a.checker_note}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusPill status={a.state} />
                      {a.state === 'pending' && (
                        <button onClick={() => withdraw(a.approval_id)} className="text-sm font-bold text-link focus-ring rounded">
                          Withdraw
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
};

export default function HqApprovalsPage() {
  return (
    <HqPage title="Approvals">
      <ApprovalsBody />
    </HqPage>
  );
}

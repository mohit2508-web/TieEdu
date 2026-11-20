import React, { useCallback, useEffect, useState } from 'react';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, fmtDateTime, inputCls } from '@/components/hq/HqShell';
import { HqAuditEntry, hqDownload, hqGet } from '@/lib/hqApi';

/**
 * Audit log (plan §4.15, §7.5): every HQ write, who made it, what changed, why.
 * College-scoped readers see only their colleges' entries (server-enforced).
 */

const ACTION_LABEL: Record<string, string> = {
  'grant.bootstrap': 'Owner access created at start-up',
  'grant.create': 'Access granted',
  'grant.update': 'Access changed',
  'approval.request': 'Approval requested',
  'approval.approved': 'Approved',
  'approval.rejected': 'Rejected',
  'approval.withdrawn': 'Request withdrawn',
  'task.create': 'Task created',
  'task.update': 'Task updated',
  'task.escalate': 'Task escalated',
};

const Change: React.FC<{ before: any; after: any }> = ({ before, after }) => {
  if (!before && !after) return null;
  const keys = [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])].filter(
    (k) => JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k])
  );
  if (!keys.length) return null;
  const show = (v: unknown) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));
  return (
    <ul className="text-xs text-body mt-1 space-y-0.5">
      {keys.slice(0, 8).map((k) => (
        <li key={k} className="break-all">
          <span className="font-mono text-[--text-muted]">{k}</span>: {before ? <>{show(before[k])} → </> : null}
          <span className="font-semibold">{show(after?.[k])}</span>
        </li>
      ))}
    </ul>
  );
};

const AuditBody: React.FC = () => {
  const [entries, setEntries] = useState<HqAuditEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actor, setActor] = useState('');
  const [objectType, setObjectType] = useState('');
  const [action, setAction] = useState('');
  const query = () => {
    const q = new URLSearchParams({ limit: '200' });
    if (actor.trim()) q.set('actor', actor.trim());
    if (objectType) q.set('object_type', objectType);
    if (action.trim()) q.set('action', action.trim());
    return q;
  };

  const load = useCallback(async () => {
    const q = query();
    try {
      const r = await hqGet<{ entries: HqAuditEntry[] }>(`/audit?${q.toString()}`);
      setEntries(r.entries);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actor, objectType, action]);

  useEffect(() => {
    void load();
    // Reload on filter type change only; the actor box applies on submit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [objectType]);

  return (
    <>
      <PageTitle title="Audit log" lead="Every change made in Fellowship HQ: who, what, before and after, and the reason given." />
      <ErrorNote message={error} />
      <Panel>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
          className="flex flex-wrap items-end gap-3 mb-4"
        >
          <label className="text-sm font-semibold text-heading">
            Person (email contains)
            <input className={`${inputCls} mt-1 w-64`} value={actor} onChange={(e) => setActor(e.target.value)} />
          </label>
          <label className="text-sm font-semibold text-heading">
            Kind
            <select className={`${inputCls} mt-1 w-44`} value={objectType} onChange={(e) => setObjectType(e.target.value)}>
              <option value="">Everything</option>
              <option value="access">Access</option>
              <option value="approval">Approvals</option>
              <option value="task">Tasks</option>
              <option value="programme">College programmes</option>
              <option value="lead">Sales leads</option>
              <option value="certificate">Certificates</option>
              <option value="ticket">Support tickets</option>
              <option value="candidate">Hiring</option>
              <option value="setting">Settings</option>
            </select>
          </label>
          <label className="text-sm font-semibold text-heading">
            Action starts with
            <input className={`${inputCls} mt-1 w-44`} value={action} onChange={(e) => setAction(e.target.value)} placeholder="invoice." />
          </label>
          <button type="submit" className="btn btn-ghost px-4 text-sm focus-ring">
            Filter
          </button>
          <button
            type="button"
            onClick={() => {
              const q = query();
              q.set('format', 'csv');
              q.set('limit', '10000');
              hqDownload(`/audit?${q.toString()}`, 'fellowship-audit.csv').catch((e) => setError(e.message));
            }}
            className="btn btn-ghost px-4 text-sm focus-ring"
          >
            Export CSV
          </button>
        </form>
        {!entries ? (
          <Empty>Loading…</Empty>
        ) : entries.length === 0 ? (
          <Empty>No entries match.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {entries.map((e) => (
              <li key={e.id} className="py-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-heading">{ACTION_LABEL[e.action] || e.action}</p>
                  <p className="text-xs text-[--text-muted] tabular-nums">{fmtDateTime(e.at)}</p>
                </div>
                <p className="text-xs text-[--text-muted]">
                  {e.actor_email} · {e.object_type} <span className="font-mono">{e.object_id.slice(0, 12)}</span>
                </p>
                {e.reason && <p className="text-xs text-body mt-0.5">Reason: {e.reason}</p>}
                <Change before={e.before} after={e.after} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
};

export default function HqAuditPage() {
  return (
    <HqPage title="Audit log">
      <AuditBody />
    </HqPage>
  );
}

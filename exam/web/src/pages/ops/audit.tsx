import { useCallback, useEffect, useState } from 'react';
import OpsShell from '@/components/OpsShell';
import { Notice, PageHead } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { ScrollText } from 'lucide-react';

interface Entry {
  seq: string;
  at: string;
  actor_type: string;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  detail: Record<string, unknown>;
  ip: string | null;
  hash: string;
}

interface ChainReport {
  ok: boolean;
  count: number;
  brokenAt?: number;
  reason?: string;
}

function Audit() {
  const [rows, setRows] = useState<Entry[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [action, setAction] = useState('');
  const [error, setError] = useState('');
  const [chain, setChain] = useState<ChainReport | null>(null);
  const [checking, setChecking] = useState(false);

  const load = useCallback(
    (before?: number) => {
      const p = new URLSearchParams({ limit: '50' });
      if (before) p.set('before', String(before));
      if (action.trim()) p.set('action', action.trim());
      api<{ rows: Entry[]; next: number | null }>(`/ops/audit?${p}`).then(
        (r) => {
          setRows((old) => (before ? [...old, ...r.rows] : r.rows));
          setNext(r.next);
        },
        (e) => setError(errText(e))
      );
    },
    [action]
  );
  useEffect(() => load(), [load]);

  const verify = async () => {
    setChecking(true);
    try {
      setChain(await api<ChainReport>('/ops/audit/verify'));
    } catch (e) {
      setError(errText(e));
    } finally {
      setChecking(false);
    }
  };

  return (
    <>
      <PageHead icon={ScrollText}
        title="Audit log"
        sub="Every change in the exam portal, in order. Each entry is sealed with the hash of the one before it, so nobody, not even a super admin, can quietly change or remove history."
        action={
          <button className="btn-primary" onClick={verify} disabled={checking}>
            {checking ? 'Checking…' : 'Check the whole chain'}
          </button>
        }
      />
      <div className="mb-4 space-y-3">
        {error && <Notice kind="error">{error}</Notice>}
        {chain &&
          (chain.ok ? (
            <Notice kind="ok">All {chain.count.toLocaleString('en-IN')} entries are intact.</Notice>
          ) : (
            <Notice kind="error">
              The chain is broken at entry #{chain.brokenAt}: {chain.reason} Tell both super admins now.
            </Notice>
          ))}
      </div>
      <input className="input mb-4 max-w-xs" placeholder="Filter by action, e.g. org. or staff.login" value={action} onChange={(e) => setAction(e.target.value)} aria-label="Filter by action" />
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>When</th>
              <th>Who</th>
              <th>What</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.seq}>
                <td className="font-mono text-xs text-ink-soft" title={`hash ${r.hash}`}>
                  {r.seq}
                </td>
                <td className="whitespace-nowrap text-xs">{fmtDate(r.at)}</td>
                <td className="text-xs">
                  {r.actor_name || r.actor_type}
                  {r.ip && <p className="text-ink-soft">{r.ip}</p>}
                </td>
                <td className="font-mono text-xs">{r.action}</td>
                <td className="max-w-md break-words font-mono text-xs text-ink-soft">
                  {r.target_type && (
                    <span>
                      {r.target_type}:{r.target_id?.slice(0, 8)}{' '}
                    </span>
                  )}
                  {Object.keys(r.detail || {}).length > 0 && JSON.stringify(r.detail)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {next && (
        <button className="btn-ghost mt-4" onClick={() => load(next)}>
          Older entries
        </button>
      )}
    </>
  );
}

export default function AuditPage() {
  return (
    <OpsShell title="Audit log">
      <Audit />
    </OpsShell>
  );
}

import { useRouter } from 'next/router';
import { useCallback, useEffect, useState } from 'react';
import OpsShell, { canDo, useMe } from '@/components/OpsShell';
import { Empty, Notice, PageHead, StatusChip } from '@/components/ui';
import { api, errText, fmtDate, human } from '@/lib/api';
import { Briefcase } from 'lucide-react';

interface Row { drive_id: string; slug: string; title: string; org_name: string; role_title: string; status: string; capacity: number | null; registered: number; registration_closes_at: string; visibility: string; description: string }

/** Every drive on the platform; big ones (above 500) wait here for the Ops Manager. */
function Drives() {
  const me = useMe();
  const router = useRouter();
  const status = typeof router.query.status === 'string' ? router.query.status : '';
  const [rows, setRows] = useState<Row[] | null>(null);
  const [pending, setPending] = useState<{ round_id: string; seq: number; title: string; drive_title: string; org_name: string; results_proposed_at: string }[]>([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(() => {
    api<{ drives: Row[] }>(`/ops/drives${status ? `?status=${status}` : ''}`).then((r) => setRows(r.drives), (e) => setError(errText(e)));
    if (canDo(me, 'ex.results.release')) api<{ rounds: typeof pending }>('/ops/results/pending').then((r) => setPending(r.rounds), () => {});
  }, [status, me]);
  useEffect(() => {
    if (router.isReady) load();
  }, [router.isReady, load]);
  const act = async (path: string, body: Record<string, unknown>, ok: string) => {
    setError('');
    setMsg('');
    try {
      await api(path, { body });
      setMsg(ok);
      load();
    } catch (e) {
      setError(errText(e));
    }
  };
  return (
    <>
      <PageHead icon={Briefcase} title="Drives" sub="All hiring drives. A drive above 500 candidates waits for the Ops Manager, so proctors and servers can be planned before it opens." />
      <div className="mb-4 space-y-3">
        {error && <Notice kind="error">{error}</Notice>}
        {msg && <Notice kind="ok">{msg}</Notice>}
      </div>
      {pending.length > 0 && (
        <div className="card mb-6 space-y-2">
          <h2 className="font-bold">Results waiting for a second person</h2>
          <p className="text-sm text-ink-soft">The organisation proposed these. Releasing shows candidates their results and opens the next round. Check with the organisation first if anything looks wrong.</p>
          {pending.map((p) => (
            <div key={p.round_id} className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-2 text-sm">
              <span>
                {p.org_name} · {p.drive_title} · round {p.seq} ({p.title}) · proposed {fmtDate(p.results_proposed_at)}
              </span>
              <button className="btn-primary" onClick={() => window.confirm('Release these results? This cannot be undone.') && act(`/ops/rounds/${p.round_id}/results/release`, {}, 'Released.')}>
                Release
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="mb-4 flex flex-wrap gap-2">
        {['', 'pending_approval', 'open', 'draft', 'closed', 'cancelled'].map((s) => (
          <button key={s || 'all'} className={status === s ? 'btn-primary' : 'btn-ghost'} onClick={() => router.replace({ pathname: '/ops/drives', query: s ? { status: s } : {} }, undefined, { shallow: true })}>
            {s ? human(s) : 'All'}
          </button>
        ))}
      </div>
      {rows && rows.length === 0 && <Empty>No drives here.</Empty>}
      {rows && rows.length > 0 && (
        <div className="space-y-3">
          {rows.map((d) => (
            <div key={d.drive_id} className="card space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-bold">{d.title}</p>
                  <p className="text-sm text-ink-soft">
                    {d.org_name} · {d.role_title} · {d.visibility === 'invite_only' ? 'invite only' : 'public'} · limit {d.capacity ?? 'none'} · {d.registered} registered · closes {fmtDate(d.registration_closes_at)}
                  </p>
                </div>
                <StatusChip status={d.status === 'open' ? 'active' : d.status === 'pending_approval' ? 'pending' : d.status} />
              </div>
              {d.status === 'pending_approval' && (
                <>
                  <p className="whitespace-pre-line text-sm">{d.description}</p>
                  {canDo(me, 'ex.drive.approve') && (
                    <div className="flex gap-2">
                      <button className="btn-primary" onClick={() => window.confirm('Approve and open registration?') && act(`/ops/drives/${d.drive_id}/approve`, {}, 'Approved; registration is open.')}>
                        Approve
                      </button>
                      <button
                        className="btn-danger"
                        onClick={() => {
                          const reason = window.prompt('What must the organisation change?');
                          if (reason) act(`/ops/drives/${d.drive_id}/send-back`, { reason }, 'Sent back to the organisation.');
                        }}
                      >
                        Send back
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export default function OpsDrivesPage() {
  return (
    <OpsShell title="Drives">
      <Drives />
    </OpsShell>
  );
}

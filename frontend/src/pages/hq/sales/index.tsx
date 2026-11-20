import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, fmtDate, inputCls } from '@/components/hq/HqShell';
import { hqGet, hqPost } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * College sales pipeline (plan §4.2): every lead with its stage, value, next
 * step and staleness, the weighted forecast, and a form to add a lead.
 * Sales executives see their own leads; managers and the programme head see all.
 */

interface Lead {
  lead_id: string;
  name: string;
  city: string;
  state: string;
  stage: string;
  stage_label: string;
  owner_email: string;
  value_inr: number;
  expected_close: string | null;
  next_step: string;
  next_step_at: string | null;
  source: string;
  stale: string | null;
}
interface List {
  leads: Lead[];
  stages: Array<{ key: string; label: string }>;
  forecast: {
    by_stage: Array<{ stage: string; label: string; count: number; value_inr: number; weighted_inr: number }>;
    by_month: Array<{ month: string; count: number; weighted_inr: number }>;
    open_value_inr: number;
    weighted_inr: number;
  };
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });

const SalesBody: React.FC = () => {
  const { can } = useHq();
  const [l, setL] = useState<List | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState('open');
  const [showForm, setShowForm] = useState(false);
  const [f, setF] = useState({ name: '', city: '', state: '', website: '', aishe_code: '', next_step: '', next_step_at: '', expected_close: '' });
  const load = useCallback(async () => {
    try {
      setL(await hqGet<List>('/sales'));
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const rows = useMemo(() => {
    const all = l?.leads || [];
    if (stage === 'open') return all.filter((x) => !['lost', 'live', 'renewal'].includes(x.stage));
    if (stage === 'stale') return all.filter((x) => x.stale);
    return all.filter((x) => x.stage === stage);
  }, [l, stage]);
  const create = async () => {
    setError(null);
    try {
      await hqPost('/sales/leads', { ...f, next_step_at: f.next_step_at ? new Date(`${f.next_step_at}T18:00:00+05:30`).toISOString() : '' });
      setF({ name: '', city: '', state: '', website: '', aishe_code: '', next_step: '', next_step_at: '', expected_close: '' });
      setShowForm(false);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <>
      <PageTitle
        title="College sales"
        lead="Every college from first contact to a live lab. A lead moves one stage at a time, only when that stage’s checks are met."
        action={
          <span className="flex gap-2">
            <Link href="/hq/sales/setup" className="btn btn-ghost px-4 text-sm focus-ring">
              Pricing and sequences
            </Link>
            {can('hq.sales.write') && (
              <button onClick={() => setShowForm(!showForm)} className="btn btn-primary px-4 text-sm focus-ring">
                Add a college
              </button>
            )}
          </span>
        }
      />
      <ErrorNote message={error} />
      {showForm && (
        <Panel title="New lead">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <input className={inputCls} placeholder="College name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="College name" />
            <input className={inputCls} placeholder="City" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} aria-label="City" />
            <input className={inputCls} placeholder="State" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} aria-label="State" />
            <input className={inputCls} placeholder="Website" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} aria-label="Website" />
            <input className={inputCls} placeholder="AISHE code (if known)" value={f.aishe_code} onChange={(e) => setF({ ...f, aishe_code: e.target.value })} aria-label="AISHE code" />
            <input className={inputCls} placeholder="Next step" value={f.next_step} onChange={(e) => setF({ ...f, next_step: e.target.value })} aria-label="Next step" />
            <label className="text-xs text-[--text-muted]">
              Next step date
              <input className={inputCls} type="date" value={f.next_step_at} onChange={(e) => setF({ ...f, next_step_at: e.target.value })} />
            </label>
            <label className="text-xs text-[--text-muted]">
              Expected close
              <input className={inputCls} type="date" value={f.expected_close} onChange={(e) => setF({ ...f, expected_close: e.target.value })} />
            </label>
          </div>
          <button onClick={create} className="btn btn-primary px-4 text-sm mt-3 focus-ring">
            Create lead
          </button>
        </Panel>
      )}

      {l && (
        <Panel title="Forecast" className="mt-5">
          <p className="text-sm text-body">
            Open pipeline {inr(l.forecast.open_value_inr)} · weighted {inr(l.forecast.weighted_inr)} (before GST; weights rise with the stage).
          </p>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-3">
            {l.forecast.by_month.map((m) => (
              <div key={m.month} className="rounded-xl border border-line p-2 text-center">
                <p className="text-xs text-[--text-muted]">{monthLabel(m.month)}</p>
                <p className="font-display font-bold tabular-nums">{inr(m.weighted_inr)}</p>
                <p className="text-xs text-[--text-muted]">{m.count} closing</p>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <div className="flex flex-wrap gap-2 my-4" role="tablist" aria-label="Stage">
        {[{ key: 'open', label: 'Open' }, { key: 'stale', label: 'Needs attention' }, ...(l?.stages || [])].map((s) => {
          const n = s.key === 'open' || s.key === 'stale' ? null : l?.forecast.by_stage.find((x) => x.stage === s.key)?.count;
          return (
            <button key={s.key} role="tab" aria-selected={stage === s.key} onClick={() => setStage(s.key)} className={`px-3 py-1 rounded-full text-xs font-bold focus-ring ${stage === s.key ? 'bg-brand-ink text-white' : 'text-body hover:bg-surface-hover'}`}>
              {s.label}
              {n ? ` (${n})` : ''}
            </button>
          );
        })}
      </div>

      <Panel title={`Leads (${rows.length})`}>
        {!l ? (
          <Empty>Loading…</Empty>
        ) : rows.length === 0 ? (
          <Empty>No leads here.</Empty>
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-sm min-w-[760px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted] border-b border-line">
                  <th className="py-1.5 pr-3 font-bold">College</th>
                  <th className="py-1.5 pr-3 font-bold">Stage</th>
                  <th className="py-1.5 pr-3 font-bold">Value</th>
                  <th className="py-1.5 pr-3 font-bold">Next step</th>
                  <th className="py-1.5 font-bold">Owner</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((x) => (
                  <tr key={x.lead_id} className="align-top">
                    <td className="py-2 pr-3">
                      <Link href={`/hq/sales/${x.lead_id}`} className="font-semibold text-heading hover:underline focus-ring rounded">
                        {x.name}
                      </Link>
                      <span className="block text-xs text-[--text-muted]">
                        {[x.city, x.state].filter(Boolean).join(', ')}
                        {x.source === 'website' && ' · from the website'}
                      </span>
                    </td>
                    <td className="py-2 pr-3">{x.stage_label}</td>
                    <td className="py-2 pr-3 tabular-nums">{x.value_inr ? inr(x.value_inr) : '—'}</td>
                    <td className="py-2 pr-3">
                      {x.next_step || '—'} <span className="text-xs text-[--text-muted]">{fmtDate(x.next_step_at)}</span>
                      {x.stale && <span className="block text-xs font-bold text-amber-deep">{x.stale}</span>}
                    </td>
                    <td className="py-2 text-xs">{x.owner_email || 'unassigned'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
};

export default function HqSalesPage() {
  return (
    <HqPage title="College sales">
      <SalesBody />
    </HqPage>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, StatusPill, fmtDateTime, inputCls, textareaCls } from '@/components/hq/HqShell';
import { hqGet, hqPost, hqPut } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * Pricing (list price, floor, cost, payment schedule) and email sequences to
 * college contacts. Every sequence passes the claims checker; a sequence stops
 * on unsubscribe, when the lead is lost, or once it reaches the proposal.
 */

interface Pricing {
  price_per_student_inr: number;
  floor_per_student_inr: number;
  cost_per_student_inr: number;
  gst_pct: number;
  advance_pct: number;
  milestone_pct: number;
  outcome_pct: number;
  updated_at: string | null;
  is_default: boolean;
}
interface Seq {
  sequence_id: string;
  name: string;
  steps: Array<{ day: number; subject: string; body: string }>;
  status: string;
  active: number;
  created_at: string;
}

const FIELDS: Array<[keyof Pricing, string]> = [
  ['price_per_student_inr', 'List price per student (₹, before GST)'],
  ['floor_per_student_inr', 'Price floor per student (₹)'],
  ['cost_per_student_inr', 'Delivery cost per student (₹)'],
  ['gst_pct', 'GST %'],
  ['advance_pct', 'Advance on signing %'],
  ['milestone_pct', 'At the mid-lab milestone %'],
  ['outcome_pct', 'After the outcome report %'],
];

const SetupBody: React.FC = () => {
  const { can } = useHq();
  const [p, setP] = useState<Pricing | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [seqs, setSeqs] = useState<Seq[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [ns, setNs] = useState({ name: '', claims_approval_id: '', steps: [{ day: '0', subject: '', body: '' }] });
  const load = useCallback(async () => {
    try {
      const pr = await hqGet<Pricing>('/sales/pricing');
      setP(pr);
      setForm(Object.fromEntries(FIELDS.map(([k]) => [k, String(pr[k])])));
      setSeqs((await hqGet<{ sequences: Seq[] }>('/sales/sequences')).sequences);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setError(null);
    setMsg(null);
    try {
      await fn();
      setMsg(ok);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };
  if (!p) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;

  return (
    <>
      <p className="text-sm mb-2">
        <Link href="/hq/sales" className="text-link font-semibold focus-ring rounded">
          ← College sales
        </Link>
      </p>
      <PageTitle title="Pricing and sequences" />
      <ErrorNote message={error} />
      {msg && <p className="text-sm font-semibold text-success mb-3">{msg}</p>}

      <Panel title="Pricing">
        {p.is_default && <p className="text-sm font-semibold text-amber-deep mb-2">These are placeholder numbers. The owner sets the real price, floor and cost before the first proposal.</p>}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {FIELDS.map(([k, label]) => (
            <label key={k} className="text-xs text-[--text-muted]">
              {label}
              <input className={inputCls} inputMode="numeric" disabled={!can('hq.pricing.write')} value={form[k] || ''} onChange={(e) => setForm({ ...form, [k]: e.target.value.replace(/[^\d.]/g, '') })} />
            </label>
          ))}
        </div>
        {can('hq.pricing.write') && (
          <div className="flex flex-wrap gap-2 mt-3">
            <input className={`${inputCls} flex-1 min-w-[220px]`} placeholder="Why the pricing is changing" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason" />
            <button onClick={() => run(() => hqPut('/sales/pricing', { ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, Number(v)])), reason }), 'Pricing saved.')} className="btn btn-primary px-4 text-sm focus-ring">
              Save pricing
            </button>
          </div>
        )}
        <p className="text-xs text-[--text-muted] mt-2">Any discount needs the sales manager. A price per student below the floor needs the programme head. The floor must cover the delivery cost. {p.updated_at && `Last changed ${fmtDateTime(p.updated_at)}.`}</p>
      </Panel>

      <Panel title="Email sequences to college contacts" className="mt-5">
        {seqs.length === 0 ? (
          <Empty>No sequences yet.</Empty>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {seqs.map((s) => (
              <li key={s.sequence_id} className="py-2">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-heading">{s.name}</span> <StatusPill status={s.status === 'active' ? 'active' : 'retired'} /> {s.active} people in it now
                  {can('hq.sales.manage') && s.status === 'active' && (
                    <button onClick={() => run(() => hqPost(`/sales/sequences/${s.sequence_id}/archive`), 'Archived; everyone in it is stopped.')} className="text-xs font-bold text-link focus-ring rounded">
                      Archive
                    </button>
                  )}
                </p>
                <p className="text-xs text-[--text-muted]">{s.steps.map((x) => `Day ${x.day}: ${x.subject}`).join(' · ')}</p>
              </li>
            ))}
          </ul>
        )}
        {can('hq.sales.manage') && (
          <div className="rounded-xl border border-line p-3 mt-3 space-y-2 text-sm">
            <input className={inputCls} placeholder="Sequence name" value={ns.name} onChange={(e) => setNs({ ...ns, name: e.target.value })} aria-label="Sequence name" />
            {ns.steps.map((st, i) => (
              <div key={i} className="grid sm:grid-cols-[90px_1fr] gap-2">
                <input className={inputCls} inputMode="numeric" value={st.day} onChange={(e) => setNs({ ...ns, steps: ns.steps.map((x, k) => (k === i ? { ...x, day: e.target.value.replace(/\D/g, '') } : x)) })} aria-label={`Email ${i + 1} day`} />
                <input className={inputCls} placeholder={`Email ${i + 1} subject`} value={st.subject} onChange={(e) => setNs({ ...ns, steps: ns.steps.map((x, k) => (k === i ? { ...x, subject: e.target.value } : x)) })} aria-label={`Email ${i + 1} subject`} />
                <textarea className={`${textareaCls} sm:col-span-2`} rows={4} placeholder="Body. {{name}} and {{college}} are filled in." value={st.body} onChange={(e) => setNs({ ...ns, steps: ns.steps.map((x, k) => (k === i ? { ...x, body: e.target.value } : x)) })} aria-label={`Email ${i + 1} body`} />
              </div>
            ))}
            {ns.steps.length < 6 && (
              <button onClick={() => setNs({ ...ns, steps: [...ns.steps, { day: String(Number(ns.steps[ns.steps.length - 1].day || 0) + 4), subject: '', body: '' }] })} className="text-xs font-bold text-link focus-ring rounded">
                Add an email
              </button>
            )}
            <input className={`${inputCls} w-72`} placeholder="Claims approval id (only if asked)" value={ns.claims_approval_id} onChange={(e) => setNs({ ...ns, claims_approval_id: e.target.value })} aria-label="Claims approval id" />
            <button onClick={() => run(async () => { await hqPost('/sales/sequences', { name: ns.name, claims_approval_id: ns.claims_approval_id || undefined, steps: ns.steps.map((x) => ({ ...x, day: Number(x.day) })) }); setNs({ name: '', claims_approval_id: '', steps: [{ day: '0', subject: '', body: '' }] }); }, 'Sequence created.')} className="btn btn-primary px-4 text-sm focus-ring">
              Create sequence
            </button>
          </div>
        )}
      </Panel>
    </>
  );
};

export default function HqSalesSetupPage() {
  return (
    <HqPage title="Pricing and sequences">
      <SetupBody />
    </HqPage>
  );
}

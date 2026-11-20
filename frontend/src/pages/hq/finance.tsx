import React, { useCallback, useEffect, useState } from 'react';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, StatusPill, fmtDate, inputCls } from '@/components/hq/HqShell';
import { hqDownload, hqGet, hqPost, hqPut } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * Finance (plan §4.12): invoices from each MoU's schedule, payments and
 * ageing, credit notes for guarantee misses and refunds (the programme head
 * approves both), costs, and the margin per college.
 */

const inr = (n: number) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const AGE: Record<string, string> = { current: 'Not yet due', '1_30': '1–30 days late', '31_60': '31–60', '61_90': '61–90', '90_plus': 'Over 90' };

const ProgrammeMoney: React.FC<{ id: string; onChanged: () => void }> = ({ id, onChanged }) => {
  const { can } = useHq();
  const write = can('hq.finance.write');
  const [d, setD] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pay, setPay] = useState<Record<string, { amount: string; ref: string; on: string; method: string }>>({});
  const [cr, setCr] = useState({ kind: 'credit', guarantee_item: '', amount_inr: '', extra_weeks: '0', reason: '' });
  const [cost, setCost] = useState({ kind: 'mentor', month: new Date().toISOString().slice(0, 7), amount_inr: '', note: '' });
  const [manual, setManual] = useState({ description: '', amount_inr: '', due_on: '' });
  const load = useCallback(async () => {
    try {
      setD(await hqGet(`/finance/programmes/${id}`));
    } catch (e: any) {
      setError(e.message);
    }
  }, [id]);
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
      onChanged();
    } catch (e: any) {
      setError(e.message);
    }
  };
  if (!d) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;
  const t = d.totals;

  return (
    <div className="rounded-xl border border-line p-3 space-y-4 text-sm">
      <ErrorNote message={error} />
      {msg && <p className="font-semibold text-success">{msg}</p>}
      <p className="text-body">
        Invoiced {inr(t.invoiced_inr)} before GST · received {inr(t.received_inr)} · outstanding {inr(t.outstanding_inr)} · costs {inr(t.costs_inr)} (AI spend {inr(d.llm.inr)} from ${d.llm.usd} at ₹{d.llm.usd_inr}) · margin {inr(t.margin_inr)}
        {t.margin_pct !== null && ` (${t.margin_pct}%)`}
      </p>

      <div>
        <p className="font-semibold text-heading mb-1">Invoices</p>
        {write && d.schedule_available && (
          <button onClick={() => run(() => hqPost(`/finance/programmes/${id}/schedule`), 'Schedule drafted from the MoU.')} className="btn btn-ghost px-3 text-xs mb-2 focus-ring">
            Draft the MoU schedule
          </button>
        )}
        {d.invoices.length === 0 ? (
          <Empty>No invoices yet.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {d.invoices.map((i: any) => {
              const p = pay[i.invoice_id] || { amount: '', ref: '', on: new Date().toISOString().slice(0, 10), method: 'bank' };
              return (
                <li key={i.invoice_id} className="py-2 space-y-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-mono">{i.number || 'draft'}</span> {i.description} · {inr(i.total_inr)} incl. GST · due {fmtDate(i.due_on)} <StatusPill status={i.status === 'paid' ? 'done' : i.status === 'issued' ? 'open' : i.status === 'part_paid' ? 'in_progress' : i.status} />
                    {i.days_overdue > 0 && <span className="text-danger font-semibold">{i.days_overdue} days late</span>}
                  </p>
                  {i.payments.length > 0 && <p className="text-xs text-[--text-muted]">Received: {i.payments.map((x: any) => `${inr(x.amount_inr)} on ${x.received_on} (${x.method} ${x.reference})`).join(' · ')}</p>}
                  <p className="flex flex-wrap gap-2 text-xs">
                    {i.number && (
                      <button onClick={() => run(() => hqDownload(`/finance/invoices/${i.invoice_id}/pdf`), 'Downloaded.')} className="font-bold text-link focus-ring rounded">
                        PDF
                      </button>
                    )}
                    {write && i.status === 'draft' && (
                      <button
                        onClick={() => {
                          const billTo = window.prompt('Bill to (name and address of the college)', i.bill_to);
                          const gstin = billTo ? window.prompt('College GSTIN (leave empty if none)', '') : null;
                          if (billTo) void run(() => hqPost(`/finance/invoices/${i.invoice_id}/issue`, { bill_to: billTo, college_gstin: gstin || '' }), 'Invoice issued.');
                        }}
                        className="font-bold text-link focus-ring rounded"
                      >
                        Issue
                      </button>
                    )}
                    {write && ['draft', 'issued'].includes(i.status) && i.paid_inr === 0 && (
                      <button
                        onClick={() => {
                          const reason = window.prompt('Why cancel this invoice?');
                          if (reason) void run(() => hqPost(`/finance/invoices/${i.invoice_id}/cancel`, { reason }), 'Cancelled.');
                        }}
                        className="font-bold text-link focus-ring rounded"
                      >
                        Cancel
                      </button>
                    )}
                  </p>
                  {write && ['issued', 'part_paid'].includes(i.status) && (
                    <div className="flex flex-wrap gap-2">
                      <input className={`${inputCls} w-32`} inputMode="numeric" placeholder={`₹ (due ${i.balance_inr})`} value={p.amount} onChange={(e) => setPay({ ...pay, [i.invoice_id]: { ...p, amount: e.target.value.replace(/\D/g, '') } })} aria-label="Amount received" />
                      <select className={`${inputCls} w-auto`} value={p.method} onChange={(e) => setPay({ ...pay, [i.invoice_id]: { ...p, method: e.target.value } })} aria-label="Method">
                        <option value="bank">Bank transfer</option>
                        <option value="upi">UPI</option>
                        <option value="cheque">Cheque</option>
                        <option value="other">Other</option>
                      </select>
                      <input className={`${inputCls} w-40`} placeholder="UTR / reference" value={p.ref} onChange={(e) => setPay({ ...pay, [i.invoice_id]: { ...p, ref: e.target.value } })} aria-label="Reference" />
                      <input className={`${inputCls} w-auto`} type="date" value={p.on} onChange={(e) => setPay({ ...pay, [i.invoice_id]: { ...p, on: e.target.value } })} aria-label="Received on" />
                      <button onClick={() => run(() => hqPost(`/finance/invoices/${i.invoice_id}/payments`, { amount_inr: Number(p.amount), method: p.method, reference: p.ref, received_on: p.on }), 'Payment recorded.')} className="btn btn-ghost px-3 text-xs focus-ring">
                        Record payment
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {write && (
          <div className="flex flex-wrap gap-2 mt-2">
            <input className={`${inputCls} flex-1 min-w-[200px]`} placeholder="Other invoice: what for" value={manual.description} onChange={(e) => setManual({ ...manual, description: e.target.value })} aria-label="Invoice description" />
            <input className={`${inputCls} w-32`} inputMode="numeric" placeholder="₹ before GST" value={manual.amount_inr} onChange={(e) => setManual({ ...manual, amount_inr: e.target.value.replace(/\D/g, '') })} aria-label="Amount" />
            <input className={`${inputCls} w-auto`} type="date" value={manual.due_on} onChange={(e) => setManual({ ...manual, due_on: e.target.value })} aria-label="Due on" />
            <button onClick={() => run(() => hqPost(`/finance/programmes/${id}/invoices`, { ...manual, amount_inr: Number(manual.amount_inr) }), 'Draft invoice added.')} className="btn btn-ghost px-3 text-xs focus-ring">
              Add draft
            </button>
          </div>
        )}
      </div>

      <div>
        <p className="font-semibold text-heading mb-1">Credits and refunds</p>
        {d.credits.length > 0 && (
          <ul className="space-y-1 mb-2">
            {d.credits.map((x: any) => (
              <li key={x.credit_id}>
                {x.kind === 'refund' ? 'Refund' : 'Credit note'} {inr(x.amount_inr)} {x.guarantee_label && `· ${x.guarantee_label}`} {x.extra_weeks > 0 && `· ${x.extra_weeks} free extra weeks`} <StatusPill status={x.status} />
                <span className="block text-xs text-[--text-muted]">{x.reason}</span>
              </li>
            ))}
          </ul>
        )}
        {write && (
          <div className="flex flex-wrap gap-2">
            <select className={`${inputCls} w-auto`} value={cr.kind} onChange={(e) => setCr({ ...cr, kind: e.target.value })} aria-label="Credit or refund">
              <option value="credit">Credit note</option>
              <option value="refund">Refund</option>
            </select>
            {cr.kind === 'credit' && (
              <select className={`${inputCls} w-auto`} value={cr.guarantee_item} onChange={(e) => setCr({ ...cr, guarantee_item: e.target.value })} aria-label="Missed guarantee">
                <option value="">Which guarantee was missed?</option>
                {d.guarantee_items.map((g: any) => (
                  <option key={g.key} value={g.key}>
                    {g.label}
                  </option>
                ))}
                <option value="goodwill">Goodwill</option>
              </select>
            )}
            <input className={`${inputCls} w-32`} inputMode="numeric" placeholder="₹" value={cr.amount_inr} onChange={(e) => setCr({ ...cr, amount_inr: e.target.value.replace(/\D/g, '') })} aria-label="Amount" />
            {cr.kind === 'credit' && <input className={`${inputCls} w-36`} inputMode="numeric" placeholder="Free extra weeks" value={cr.extra_weeks} onChange={(e) => setCr({ ...cr, extra_weeks: e.target.value.replace(/\D/g, '') })} aria-label="Free extra weeks for students" />}
            <input className={`${inputCls} flex-1 min-w-[220px]`} placeholder="What happened (the programme head and the college read this)" value={cr.reason} onChange={(e) => setCr({ ...cr, reason: e.target.value })} aria-label="Reason" />
            <button onClick={() => run(() => hqPost(`/finance/programmes/${id}/credits`, { ...cr, amount_inr: Number(cr.amount_inr), extra_weeks: Number(cr.extra_weeks) }), 'Sent to the programme head in Approvals.')} className="btn btn-ghost px-3 text-xs focus-ring">
              Request approval
            </button>
          </div>
        )}
      </div>

      <div>
        <p className="font-semibold text-heading mb-1">Costs</p>
        {d.costs.length > 0 && <p className="text-xs text-[--text-muted] mb-2">{d.costs.map((x: any) => `${x.month} ${x.kind} ${inr(x.amount_inr)}${x.note ? ` (${x.note})` : ''}`).join(' · ')}</p>}
        {write && (
          <div className="flex flex-wrap gap-2">
            <select className={`${inputCls} w-auto`} value={cost.kind} onChange={(e) => setCost({ ...cost, kind: e.target.value })} aria-label="Cost kind">
              {['mentor', 'ta', 'travel', 'venue', 'other'].map((k) => (
                <option key={k} value={k}>
                  {k === 'ta' ? 'TAs' : k === 'mentor' ? 'Mentors' : k[0].toUpperCase() + k.slice(1)}
                </option>
              ))}
            </select>
            <input className={`${inputCls} w-auto`} type="month" value={cost.month} onChange={(e) => setCost({ ...cost, month: e.target.value })} aria-label="Month" />
            <input className={`${inputCls} w-32`} inputMode="numeric" placeholder="₹" value={cost.amount_inr} onChange={(e) => setCost({ ...cost, amount_inr: e.target.value.replace(/\D/g, '') })} aria-label="Amount" />
            <input className={`${inputCls} w-48`} placeholder="Note" value={cost.note} onChange={(e) => setCost({ ...cost, note: e.target.value })} aria-label="Note" />
            <button onClick={() => run(() => hqPost(`/finance/programmes/${id}/costs`, { ...cost, amount_inr: Number(cost.amount_inr) }), 'Cost added.')} className="btn btn-ghost px-3 text-xs focus-ring">
              Add cost
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

const FinanceBody: React.FC = () => {
  const { can } = useHq();
  const [o, setO] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [st, setSt] = useState<any | null>(null);
  const load = useCallback(async () => {
    try {
      const x = await hqGet<any>('/finance');
      setO(x);
      setSt((s: any) => s || { ...x.settings });
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  if (!o) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;
  const t = o.totals;

  return (
    <>
      <PageTitle title="Finance" lead="Invoices from each MoU, payments, ageing, credits and margin per college. Credit notes and refunds need the programme head." />
      <ErrorNote message={error} />
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-5">
        {[
          ['Invoiced', t.invoiced_inr],
          ['Received', t.received_inr],
          ['Outstanding', t.outstanding_inr],
          ['Overdue', t.overdue_inr],
          ['Margin', t.margin_inr],
        ].map(([k, v]) => (
          <div key={k as string} className="rounded-2xl border border-line bg-[var(--bg-surface)] p-4">
            <p className="text-xs uppercase tracking-wider text-[--text-muted]">{k}</p>
            <p className="font-display text-xl font-bold tabular-nums">{inr(v as number)}</p>
          </div>
        ))}
      </div>
      <Panel title="Ageing of unpaid invoices">
        <div className="flex flex-wrap gap-4 text-sm">
          {Object.entries(t.ageing).map(([k, v]) => (
            <span key={k} className={k !== 'current' && Number(v) > 0 ? 'text-danger font-semibold' : 'text-body'}>
              {AGE[k]}: {inr(v as number)}
            </span>
          ))}
        </div>
      </Panel>
      <Panel title="Colleges" className="mt-5">
        {o.programmes.length === 0 ? (
          <Empty>No college programmes yet.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {o.programmes.map((p: any) => (
              <li key={p.programme_id} className="py-2">
                <button onClick={() => setOpen(open === p.programme_id ? null : p.programme_id)} aria-expanded={open === p.programme_id} className="w-full text-left flex flex-wrap items-center justify-between gap-2 focus-ring rounded">
                  <span>
                    <span className="font-semibold text-heading">{p.college}</span> <span className="text-sm text-body">· {p.cohort}</span>
                    {p.pending_credits > 0 && <span className="ml-2 text-xs font-bold text-amber-deep">{p.pending_credits} waiting for approval</span>}
                  </span>
                  <span className="text-sm tabular-nums">
                    {inr(p.invoiced_inr)} invoiced · {inr(p.outstanding_inr)} outstanding{p.overdue_inr > 0 && <span className="text-danger"> ({inr(p.overdue_inr)} overdue)</span>} · margin {p.margin_pct === null ? '—' : `${p.margin_pct}%`}
                  </span>
                </button>
                {open === p.programme_id && (
                  <div className="mt-2">
                    <ProgrammeMoney id={p.programme_id} onChanged={load} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {st && (
        <Panel title="Invoice details" className="mt-5">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 text-sm">
            <input className={inputCls} placeholder="Legal name" value={st.legal_name} disabled={!can('hq.finance.write')} onChange={(e) => setSt({ ...st, legal_name: e.target.value })} aria-label="Legal name" />
            <input className={inputCls} placeholder="GSTIN" value={st.gstin} disabled={!can('hq.finance.write')} onChange={(e) => setSt({ ...st, gstin: e.target.value })} aria-label="GSTIN" />
            <input className={inputCls} placeholder="Address" value={st.address} disabled={!can('hq.finance.write')} onChange={(e) => setSt({ ...st, address: e.target.value })} aria-label="Address" />
            <input className={inputCls} placeholder="₹ per US dollar (AI spend)" value={st.usd_inr} disabled={!can('hq.finance.write')} onChange={(e) => setSt({ ...st, usd_inr: e.target.value })} aria-label="Rupees per dollar" />
          </div>
          {can('hq.finance.write') && (
            <button
              onClick={async () => {
                setError(null);
                try {
                  await hqPut('/finance/settings', { ...st, usd_inr: Number(st.usd_inr) });
                  await load();
                } catch (e: any) {
                  setError(e.message);
                }
              }}
              className="btn btn-primary px-4 text-sm mt-2 focus-ring"
            >
              Save
            </button>
          )}
          <p className="text-xs text-[--text-muted] mt-2">Without a GSTIN, invoices print as proforma invoices.</p>
        </Panel>
      )}
    </>
  );
};

export default function HqFinancePage() {
  return (
    <HqPage title="Finance">
      <FinanceBody />
    </HqPage>
  );
}

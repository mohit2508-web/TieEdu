import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { CheckCircle2, Circle } from 'lucide-react';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, StatusPill, fmtDate, fmtDateTime, inputCls, textareaCls } from '@/components/hq/HqShell';
import { hqDownload, hqGet, hqPatch, hqPost, hqPut } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * One college lead (plan §4.2): its record, the checks to leave the current
 * stage, contacts with their lawful basis, the activity log, proposals from
 * the pricing calculator, the MoU against the standard, sequences, and the
 * hand-over that creates the college programme.
 */

interface Detail {
  lead: any;
  exit_criteria: Array<{ label: string; met: boolean }>;
  contacts: Array<{ contact_id: string; name: string; role: string; email: string; phone: string; decision_maker: boolean; lawful_basis: string; basis_note: string; unsubscribed: boolean }>;
  activities: Array<{ kind: string; text: string; at: string; case_study: boolean; actor_email: string }>;
  proposals: Array<{ proposal_id: string; version: number; status: string; quote: any; notes: string; created_at: string; sent_at: string | null }>;
  mous: Array<{ mou_id: string; version: number; cohort: string; std_version: string; clauses: Array<{ id: string; title: string; text: string }>; diff: any; status: string; signed_by_name: string | null; signed_on: string | null }>;
  sequences: Array<{ seq_enrol_id: string; name: string; contact_id: string; step: number; status: string; stop_reason: string | null; next_at: string }>;
}

const STAGES = ['lead', 'contacted', 'qualified', 'demo', 'proposal', 'negotiation', 'mou_signed', 'onboarding', 'live', 'renewal'];
const LABEL: Record<string, string> = { lead: 'Lead', contacted: 'Contacted', qualified: 'Qualified', demo: 'Meeting / demo', proposal: 'Proposal', negotiation: 'Negotiation', mou_signed: 'MoU signed', onboarding: 'Onboarding', live: 'Live', renewal: 'Renewal / expansion', lost: 'Lost' };
const LOST = [
  ['price', 'Price'],
  ['timing', 'Timing'],
  ['competitor', 'Chose a competitor'],
  ['no_lab', 'No suitable lab'],
  ['not_a_fit', 'Not a fit'],
  ['other', 'Other'],
];
const inr = (n: number) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const toDay = (iso: string | null) => (iso ? iso.slice(0, 10) : '');
const ist = (d: string) => (d ? new Date(`${d}T18:00:00+05:30`).toISOString() : '');

const LeadBody: React.FC<{ id: string }> = ({ id }) => {
  const { can } = useHq();
  const write = can('hq.sales.write');
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [edit, setEdit] = useState<any | null>(null);
  const [ct, setCt] = useState({ name: '', role: '', email: '', phone: '', decision_maker: false, lawful_basis: 'legitimate_interest', basis_note: '' });
  const [act, setAct] = useState({ kind: 'call', text: '', at: '', case_study: false, next_step: '', next_step_at: '' });
  const [prop, setProp] = useState({ students: '', discount_pct: '0', notes: '', reason: '', claims_approval_id: '' });
  const [preview, setPreview] = useState<any | null>(null);
  const [mouEdit, setMouEdit] = useState<{ clauses: Array<{ id: string; title: string; text: string }>; reason: string; claims_approval_id: string } | null>(null);
  const [sign, setSign] = useState({ by: '', on: '', file: '' as string });
  const [ho, setHo] = useState({ advisor_email: '', cohort_label: '', test_date: '', lab_start: '', lab_end: '' });
  const [seqs, setSeqs] = useState<Array<{ sequence_id: string; name: string; status: string }>>([]);

  const load = useCallback(async () => {
    try {
      setD(await hqGet<Detail>(`/sales/leads/${id}`));
      setSeqs((await hqGet<{ sequences: any[] }>('/sales/sequences')).sequences.filter((s) => s.status === 'active'));
    } catch (e: any) {
      setError(e.message);
    }
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const n = Number(prop.students);
    if (!(n >= 10)) {
      setPreview(null);
      return;
    }
    const t = setTimeout(() => {
      hqGet(`/sales/quote?students=${n}&discount_pct=${Number(prop.discount_pct) || 0}`).then(setPreview).catch(() => setPreview(null));
    }, 300);
    return () => clearTimeout(t);
  }, [prop.students, prop.discount_pct]);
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
  if (!d) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;
  const l = d.lead;
  const idx = STAGES.indexOf(l.stage);
  const next = idx >= 0 && idx < STAGES.length - 1 ? STAGES[idx + 1] : null;
  const viaAction = ['negotiation', 'mou_signed'].includes(l.stage);
  const mou = d.mous[0];
  const stageMove = (to: string, reason = '', lost_reason?: string) => run(() => hqPost(`/sales/leads/${id}/stage`, { stage: to, reason, lost_reason }), `Moved to ${LABEL[to]}.`);

  return (
    <>
      <p className="text-sm mb-2">
        <Link href="/hq/sales" className="text-link font-semibold focus-ring rounded">
          ← College sales
        </Link>
      </p>
      <PageTitle title={l.name} lead={`${LABEL[l.stage]} · owner ${l.owner_email || 'unassigned'} · ${l.value_inr ? inr(l.value_inr) : 'no value yet'} · next: ${l.next_step || '—'} (${fmtDate(l.next_step_at)})`} />
      <ErrorNote message={error} />
      {msg && <p className="text-sm font-semibold text-success mb-3">{msg}</p>}
      {l.stale && <p className="text-sm font-bold text-amber-deep mb-3">Needs attention: {l.stale}.</p>}

      <div className="grid lg:grid-cols-2 gap-5">
        <Panel title="Stage">
          {l.stage === 'lost' ? (
            <>
              <p className="text-sm text-body">
                Lost: {l.lost_reason} — {l.lost_note}
              </p>
              {write && (
                <button
                  onClick={() => {
                    const r = window.prompt('Why is this college being reopened?');
                    if (r) void stageMove('lead', r);
                  }}
                  className="btn btn-ghost px-3 text-sm mt-2 focus-ring"
                >
                  Reopen as a lead
                </button>
              )}
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-heading">To leave {LABEL[l.stage]}:</p>
              <ul className="mt-1 space-y-1 text-sm">
                {d.exit_criteria.map((k) => (
                  <li key={k.label} className="flex gap-2">
                    {k.met ? <CheckCircle2 className="w-4 h-4 mt-0.5 text-success shrink-0" /> : <Circle className="w-4 h-4 mt-0.5 text-[--text-muted] shrink-0" />}
                    {k.label}
                  </li>
                ))}
                {!d.exit_criteria.length && <li className="text-[--text-muted]">Nothing more to check at this stage.</li>}
              </ul>
              {write && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {next && !viaAction && (
                    <button disabled={!d.exit_criteria.every((k) => k.met)} onClick={() => stageMove(next)} className="btn btn-primary px-3 text-sm focus-ring">
                      Move to {LABEL[next]}
                    </button>
                  )}
                  {viaAction && <span className="text-xs text-[--text-muted] self-center">{l.stage === 'negotiation' ? 'Record the signed MoU below to move on.' : 'Hand over below to move on.'}</span>}
                  {idx > 0 && (
                    <select
                      className={`${inputCls} w-auto`}
                      defaultValue=""
                      onChange={(e) => {
                        const to = e.target.value;
                        e.target.value = '';
                        const r = to && window.prompt(`Why move back to ${LABEL[to]}?`);
                        if (to && r) void stageMove(to, r);
                      }}
                      aria-label="Move back"
                    >
                      <option value="">Move back…</option>
                      {STAGES.slice(0, idx).map((s) => (
                        <option key={s} value={s}>
                          {LABEL[s]}
                        </option>
                      ))}
                    </select>
                  )}
                  <select
                    className={`${inputCls} w-auto`}
                    defaultValue=""
                    onChange={(e) => {
                      const reason = e.target.value;
                      e.target.value = '';
                      const note = reason && window.prompt('A short note on why the college was lost:');
                      if (reason && note) void stageMove('lost', note, reason);
                    }}
                    aria-label="Mark lost"
                  >
                    <option value="">Mark lost…</option>
                    {LOST.map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </>
          )}
        </Panel>

        <Panel
          title="College record"
          action={
            write && (
              <button
                onClick={() => setEdit(edit ? null : { city: l.city, state: l.state, university: l.university, aishe_code: l.aishe_code || '', website: l.website, approvals: l.approvals, final_year_size: l.final_year_size ?? '', lab_seats: l.lab_seats ?? '', bandwidth_link_sent: l.bandwidth_link_sent, budget_window: l.budget_window, next_step: l.next_step, next_step_at: toDay(l.next_step_at), expected_close: l.expected_close || '', owner_email: l.owner_email })}
                className="text-sm font-bold text-link focus-ring rounded"
              >
                {edit ? 'Close' : 'Edit'}
              </button>
            )
          }
        >
          {!edit ? (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              {[
                ['City', [l.city, l.state].filter(Boolean).join(', ')],
                ['University', l.university],
                ['AISHE', l.aishe_code],
                ['Website', l.website],
                ['Approvals', l.approvals],
                ['Final-year students', l.final_year_size],
                ['Lab seats', l.lab_seats],
                ['Bandwidth test link sent', l.bandwidth_link_sent ? 'Yes' : 'No'],
                ['Budget window', l.budget_window],
                ['Expected close', l.expected_close],
                ['Source', l.source],
              ].map(([k, v]) => (
                <React.Fragment key={k as string}>
                  <dt className="text-[--text-muted]">{k}</dt>
                  <dd className="text-heading">{v === null || v === undefined || v === '' ? '—' : String(v)}</dd>
                </React.Fragment>
              ))}
            </dl>
          ) : (
            <div className="grid sm:grid-cols-2 gap-2 text-sm">
              {(['city', 'state', 'university', 'aishe_code', 'website', 'approvals', 'final_year_size', 'lab_seats', 'budget_window', 'next_step'] as const).map((k) => (
                <input key={k} className={inputCls} placeholder={k.replace(/_/g, ' ')} value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} aria-label={k.replace(/_/g, ' ')} />
              ))}
              <label className="text-xs text-[--text-muted]">
                Next step date
                <input className={inputCls} type="date" value={edit.next_step_at} onChange={(e) => setEdit({ ...edit, next_step_at: e.target.value })} />
              </label>
              <label className="text-xs text-[--text-muted]">
                Expected close
                <input className={inputCls} type="date" value={edit.expected_close} onChange={(e) => setEdit({ ...edit, expected_close: e.target.value })} />
              </label>
              {can('hq.sales.manage') && <input className={inputCls} placeholder="Owner email" value={edit.owner_email} onChange={(e) => setEdit({ ...edit, owner_email: e.target.value })} aria-label="Owner email" />}
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={edit.bandwidth_link_sent} onChange={(e) => setEdit({ ...edit, bandwidth_link_sent: e.target.checked })} /> Bandwidth test link sent
              </label>
              <button
                onClick={() => run(async () => { await hqPatch(`/sales/leads/${id}`, { ...edit, next_step_at: ist(edit.next_step_at) }); setEdit(null); }, 'Saved.')}
                className="btn btn-primary px-4 text-sm focus-ring sm:col-span-2"
              >
                Save
              </button>
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Contacts" className="mt-5">
        {d.contacts.length === 0 ? (
          <Empty>No contacts yet. Add the decision-maker first.</Empty>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {d.contacts.map((c) => (
              <li key={c.contact_id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-semibold text-heading">{c.name}</span> {c.role && `· ${c.role}`} {c.decision_maker && <span className="text-xs font-bold text-success">decision-maker</span>}
                  <span className="block text-xs text-[--text-muted]">
                    {[c.email, c.phone].filter(Boolean).join(' · ')} · basis: {c.lawful_basis === 'consent' ? 'consent' : `legitimate interest (${c.basis_note})`}
                    {c.unsubscribed && ' · unsubscribed'}
                  </span>
                </span>
                {write && c.email && !c.unsubscribed && seqs.length > 0 && (
                  <select
                    className={`${inputCls} w-auto`}
                    defaultValue=""
                    onChange={(e) => {
                      const sid = e.target.value;
                      e.target.value = '';
                      if (sid) void run(() => hqPost(`/sales/leads/${id}/sequences`, { contact_id: c.contact_id, sequence_id: sid }), 'Added to the sequence.');
                    }}
                    aria-label={`Add ${c.name} to a sequence`}
                  >
                    <option value="">Add to a sequence…</option>
                    {seqs.map((s) => (
                      <option key={s.sequence_id} value={s.sequence_id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}
              </li>
            ))}
          </ul>
        )}
        {d.sequences.length > 0 && (
          <ul className="mt-2 text-xs text-[--text-muted] space-y-1">
            {d.sequences.map((s) => (
              <li key={s.seq_enrol_id}>
                {s.name} → {d.contacts.find((c) => c.contact_id === s.contact_id)?.name}: <StatusPill status={s.status === 'active' ? 'in_progress' : s.status} /> {s.status === 'active' ? `email ${s.step + 1} on ${fmtDate(s.next_at)}` : s.stop_reason || ''}
                {write && s.status === 'active' && (
                  <button onClick={() => run(() => hqPost(`/sales/sequence-enrolments/${s.seq_enrol_id}/stop`, { reason: 'Stopped by hand' }), 'Sequence stopped.')} className="ml-2 font-bold text-link focus-ring rounded">
                    Stop
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {write && (
          <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2 mt-3 text-sm">
            <input className={inputCls} placeholder="Name" value={ct.name} onChange={(e) => setCt({ ...ct, name: e.target.value })} aria-label="Contact name" />
            <input className={inputCls} placeholder="Role" value={ct.role} onChange={(e) => setCt({ ...ct, role: e.target.value })} aria-label="Role" />
            <input className={inputCls} placeholder="Email" value={ct.email} onChange={(e) => setCt({ ...ct, email: e.target.value })} aria-label="Email" />
            <input className={inputCls} placeholder="Phone" value={ct.phone} onChange={(e) => setCt({ ...ct, phone: e.target.value })} aria-label="Phone" />
            <select className={inputCls} value={ct.lawful_basis} onChange={(e) => setCt({ ...ct, lawful_basis: e.target.value })} aria-label="Lawful basis">
              <option value="legitimate_interest">Legitimate interest</option>
              <option value="consent">Consent</option>
            </select>
            <input className={inputCls} placeholder="Why (for legitimate interest)" value={ct.basis_note} onChange={(e) => setCt({ ...ct, basis_note: e.target.value })} aria-label="Basis note" />
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={ct.decision_maker} onChange={(e) => setCt({ ...ct, decision_maker: e.target.checked })} /> Decision-maker
            </label>
            <button onClick={() => run(async () => { await hqPost(`/sales/leads/${id}/contacts`, ct); setCt({ name: '', role: '', email: '', phone: '', decision_maker: false, lawful_basis: 'legitimate_interest', basis_note: '' }); }, 'Contact added.')} className="btn btn-ghost px-3 text-sm focus-ring">
              Add contact
            </button>
          </div>
        )}
      </Panel>

      <Panel title="Activity" className="mt-5">
        {write && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 text-sm mb-3">
            <select className={inputCls} value={act.kind} onChange={(e) => setAct({ ...act, kind: e.target.value })} aria-label="Activity kind">
              {[
                ['call', 'Call'],
                ['meeting', 'Meeting'],
                ['visit', 'Visit'],
                ['email', 'Email'],
                ['demo', 'Demo'],
                ['note', 'Note'],
                ['reference_visit', 'GLA reference visit (booked)'],
                ['outcome_report', 'Outcome report shared'],
              ].map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <input className={`${inputCls} lg:col-span-2`} placeholder="What happened" value={act.text} onChange={(e) => setAct({ ...act, text: e.target.value })} aria-label="What happened" />
            <input className={inputCls} type="date" value={act.at} onChange={(e) => setAct({ ...act, at: e.target.value })} aria-label="Date (today if empty)" />
            {act.kind === 'demo' && (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={act.case_study} onChange={(e) => setAct({ ...act, case_study: e.target.checked })} /> GLA case study shown
              </label>
            )}
            <input className={inputCls} placeholder="New next step (optional)" value={act.next_step} onChange={(e) => setAct({ ...act, next_step: e.target.value })} aria-label="Next step" />
            <input className={inputCls} type="date" value={act.next_step_at} onChange={(e) => setAct({ ...act, next_step_at: e.target.value })} aria-label="Next step date" />
            <button
              onClick={() => run(async () => { await hqPost(`/sales/leads/${id}/activities`, { ...act, at: act.at ? new Date(`${act.at}T12:00:00+05:30`).toISOString() : undefined, next_step_at: ist(act.next_step_at) }); setAct({ kind: 'call', text: '', at: '', case_study: false, next_step: '', next_step_at: '' }); }, 'Logged.')}
              className="btn btn-ghost px-3 text-sm focus-ring"
            >
              Log
            </button>
          </div>
        )}
        <ul className="divide-y divide-line text-sm">
          {d.activities.map((a, i) => (
            <li key={i} className="py-1.5">
              <span className="font-semibold">{a.kind.replace('_', ' ')}</span> · {a.text}
              {a.case_study && ' (GLA case study shown)'} <span className="text-xs text-[--text-muted]">· {a.actor_email || 'system'} · {fmtDateTime(a.at)}</span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Proposals" className="mt-5">
        {['demo', 'proposal', 'negotiation'].includes(l.stage) && write && (
          <div className="rounded-xl border border-line p-3 mb-3 text-sm space-y-2">
            <div className="flex flex-wrap gap-2">
              <input className={`${inputCls} w-32`} inputMode="numeric" placeholder="Students" value={prop.students} onChange={(e) => setProp({ ...prop, students: e.target.value.replace(/\D/g, '') })} aria-label="Students" />
              <input className={`${inputCls} w-32`} inputMode="numeric" placeholder="Discount %" value={prop.discount_pct} onChange={(e) => setProp({ ...prop, discount_pct: e.target.value.replace(/[^\d.]/g, '') })} aria-label="Discount percent" />
              <input className={`${inputCls} flex-1 min-w-[200px]`} placeholder="Why this discount (for the approver)" value={prop.reason} onChange={(e) => setProp({ ...prop, reason: e.target.value })} aria-label="Reason" />
            </div>
            <textarea className={textareaCls} rows={2} placeholder="Notes printed on the proposal (optional; checked for promises)" value={prop.notes} onChange={(e) => setProp({ ...prop, notes: e.target.value })} aria-label="Notes" />
            <input className={`${inputCls} w-72`} placeholder="Claims approval id (only if asked)" value={prop.claims_approval_id} onChange={(e) => setProp({ ...prop, claims_approval_id: e.target.value })} aria-label="Claims approval id" />
            {preview && (
              <p className="text-body">
                {inr(preview.per_student_inr)} per student · {inr(preview.subtotal_inr)} + GST {inr(preview.gst_inr)} = {inr(preview.total_inr)} · margin {preview.margin_pct}% ·{' '}
                <span className={preview.approval === 'none' ? 'text-success font-semibold' : 'text-amber-deep font-semibold'}>
                  {preview.approval === 'none' ? 'no approval needed' : preview.approval === 'sales_manager' ? 'the sales manager approves the discount' : 'below the floor: the programme head approves'}
                </span>
              </p>
            )}
            <button onClick={() => run(() => hqPost(`/sales/leads/${id}/proposals`, { ...prop, students: Number(prop.students), discount_pct: Number(prop.discount_pct) || 0 }), 'Proposal created.')} className="btn btn-primary px-4 text-sm focus-ring">
              Create proposal
            </button>
          </div>
        )}
        {d.proposals.length === 0 ? (
          <Empty>No proposal yet.</Empty>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {d.proposals.map((p) => (
              <li key={p.proposal_id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <span>
                  v{p.version} · {p.quote.students} students · {p.quote.discount_pct}% off · {inr(p.quote.subtotal_inr)} before GST <StatusPill status={p.status === 'sent' ? 'done' : p.status} />
                  {p.sent_at && <span className="text-xs text-[--text-muted]"> sent {fmtDate(p.sent_at)}</span>}
                </span>
                <span className="flex gap-3 text-xs">
                  <button onClick={() => run(() => hqDownload(`/sales/proposals/${p.proposal_id}/pdf`), 'Downloaded.')} className="font-bold text-link focus-ring rounded">
                    PDF
                  </button>
                  {write && p.status === 'approved' && (
                    <button onClick={() => run(() => hqPost(`/sales/proposals/${p.proposal_id}/sent`), 'Marked as sent.')} className="font-bold text-link focus-ring rounded">
                      Mark as sent
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-[--text-muted] mt-2">Approvals for discounts (sales manager) and quotes below the floor (programme head) appear in Approvals.</p>
      </Panel>

      <Panel title="MoU" className="mt-5">
        {write && ['proposal', 'negotiation'].includes(l.stage) && (!mou || mou.status === 'superseded') && (
          <button
            onClick={() => {
              const cohort = window.prompt('Cohort name, for example "Final year 2026-27"');
              if (cohort) void run(() => hqPost(`/sales/leads/${id}/mou`, { cohort }), 'Standard MoU drafted.');
            }}
            className="btn btn-ghost px-3 text-sm focus-ring"
          >
            Draft the standard MoU
          </button>
        )}
        {!mou ? (
          <Empty>No MoU yet. It is drafted from the sent proposal.</Empty>
        ) : (
          <div className="space-y-3 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              v{mou.version} · {mou.cohort} · standard {mou.std_version} <StatusPill status={mou.status === 'signed' ? 'done' : mou.status} />
              {mou.diff?.standard === false && <span className="text-amber-deep">differs from the standard: {[...(mou.diff.changed || []), ...(mou.diff.added || [])].join(', ')}{mou.diff.removed?.length ? `; removed ${mou.diff.removed.join(', ')}` : ''}</span>}
              {mou.signed_by_name && <span>signed by {mou.signed_by_name} on {mou.signed_on}</span>}
            </p>
            <div className="flex flex-wrap gap-3 text-xs">
              <button onClick={() => run(() => hqDownload(`/sales/mou/${mou.mou_id}/pdf`), 'Downloaded.')} className="font-bold text-link focus-ring rounded">
                MoU PDF
              </button>
              {mou.status === 'signed' && (
                <button onClick={() => run(() => hqDownload(`/sales/mou/${mou.mou_id}/signed`), 'Downloaded.')} className="font-bold text-link focus-ring rounded">
                  Signed copy
                </button>
              )}
              {write && ['draft', 'pending', 'approved'].includes(mou.status) && (
                <button onClick={() => setMouEdit(mouEdit ? null : { clauses: mou.clauses.map((c) => ({ ...c })), reason: '', claims_approval_id: '' })} className="font-bold text-link focus-ring rounded">
                  {mouEdit ? 'Close editor' : 'Change clauses'}
                </button>
              )}
            </div>
            {mouEdit && (
              <div className="rounded-xl border border-line p-3 space-y-2">
                {mouEdit.clauses.map((c, i) => (
                  <div key={c.id}>
                    <input className={inputCls} value={c.title} onChange={(e) => setMouEdit({ ...mouEdit, clauses: mouEdit.clauses.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)) })} aria-label={`Clause ${i + 1} title`} />
                    <textarea className={`${textareaCls} mt-1`} rows={3} value={c.text} onChange={(e) => setMouEdit({ ...mouEdit, clauses: mouEdit.clauses.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)) })} aria-label={`Clause ${i + 1} text`} />
                  </div>
                ))}
                <button onClick={() => setMouEdit({ ...mouEdit, clauses: [...mouEdit.clauses, { id: '', title: 'New clause', text: '' }] })} className="text-xs font-bold text-link focus-ring rounded">
                  Add a clause
                </button>
                <input className={inputCls} placeholder="Why the clauses differ (the programme head reads this)" value={mouEdit.reason} onChange={(e) => setMouEdit({ ...mouEdit, reason: e.target.value })} aria-label="Reason" />
                <input className={`${inputCls} w-72`} placeholder="Claims approval id (only if asked)" value={mouEdit.claims_approval_id} onChange={(e) => setMouEdit({ ...mouEdit, claims_approval_id: e.target.value })} aria-label="Claims approval id" />
                <button onClick={() => run(async () => { await hqPut(`/sales/mou/${mou.mou_id}`, mouEdit); setMouEdit(null); }, 'Saved. Changed clauses wait for the programme head in Approvals.')} className="btn btn-primary px-4 text-sm focus-ring">
                  Save clauses
                </button>
              </div>
            )}
            {write && mou.status === 'approved' && l.stage === 'negotiation' && (
              <div className="rounded-xl border border-line p-3 flex flex-wrap gap-2 items-end">
                <input
                  type="file"
                  accept="application/pdf"
                  aria-label="Signed MoU PDF"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 5 * 1024 * 1024) {
                      setError('The PDF is larger than 5 MB.');
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => setSign((sg) => ({ ...sg, file: String(reader.result || '') }));
                    reader.readAsDataURL(file);
                  }}
                />
                <input className={`${inputCls} w-48`} placeholder="Signed for the college by" value={sign.by} onChange={(e) => setSign({ ...sign, by: e.target.value })} aria-label="Signed by" />
                <input className={`${inputCls} w-auto`} type="date" value={sign.on} onChange={(e) => setSign({ ...sign, on: e.target.value })} aria-label="Signing date" />
                <button disabled={!sign.file} onClick={() => run(() => hqPost(`/sales/mou/${mou.mou_id}/sign`, { pdf_base64: sign.file, signed_by_name: sign.by, signed_on: sign.on }), 'Signed MoU recorded. Finance has the advance-invoice task.')} className="btn btn-primary px-4 text-sm focus-ring">
                  Record the signed MoU
                </button>
              </div>
            )}
          </div>
        )}
      </Panel>

      {l.stage === 'mou_signed' && can('hq.colleges.write') && (
        <Panel title="Hand over to the College Advisor" className="mt-5">
          <p className="text-sm text-body">
            {l.college_id ? 'The college record exists. Make sure the advisor has a College Advisor grant for it in People and access.' : 'The first hand-over creates the college record; then grant the advisor access to it and hand over again.'}
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2 mt-2 text-sm">
            <input className={inputCls} placeholder="Advisor email" value={ho.advisor_email} onChange={(e) => setHo({ ...ho, advisor_email: e.target.value })} aria-label="Advisor email" />
            <input className={inputCls} placeholder="Cohort (from the MoU if empty)" value={ho.cohort_label} onChange={(e) => setHo({ ...ho, cohort_label: e.target.value })} aria-label="Cohort" />
            {(['test_date', 'lab_start', 'lab_end'] as const).map((k) => (
              <label key={k} className="text-xs text-[--text-muted]">
                {k === 'test_date' ? 'Entry test' : k === 'lab_start' ? 'Lab starts' : 'Lab ends'}
                <input className={inputCls} type="date" value={ho[k]} onChange={(e) => setHo({ ...ho, [k]: e.target.value })} />
              </label>
            ))}
          </div>
          <button onClick={() => run(() => hqPost(`/sales/leads/${id}/handover`, ho), 'Handed over. The college programme and its checklist are ready.')} className="btn btn-primary px-4 text-sm mt-3 focus-ring">
            Hand over
          </button>
        </Panel>
      )}
      {l.programme_id && (
        <p className="text-sm mt-4">
          <Link href={`/hq/colleges/${l.programme_id}`} className="font-bold text-link focus-ring rounded">
            Open the college workspace →
          </Link>
        </p>
      )}
    </>
  );
};

export default function HqLeadPage() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  return <HqPage title="College lead">{id ? <LeadBody id={id} /> : <Empty>Loading…</Empty>}</HqPage>;
}

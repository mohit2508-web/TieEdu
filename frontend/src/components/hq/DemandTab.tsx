'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Panel, Empty, ErrorNote, StatusPill, fmtDateTime, inputCls } from '@/components/hq/HqShell';
import { hqGet, hqPost } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * Demo Day, interviews and outcomes for one college (plan §4.11).
 * Fellows appear only as anonymous references until they accept an interview;
 * outcomes count only once the student confirms them.
 */

interface Overview {
  fellows: Array<{ ref: string; track: string; track_label: string; grade: string; evidence: string[]; capstone: string | null }>;
  demo_days: Array<{ demo_id: string; title: string; starts_at: string; venue: string; status: string; slots: Array<{ slot_id: string; slot_at: string; fellow: string | null; project_title: string; project_url: string }>; invites: Array<{ employer_id: string; name: string; status: string }> }>;
  interviews: Array<{ interview_id: string; employer_name: string; fellow: string; role: string; proposed_at: string; status: string; contact: { name: string; email: string } | null }>;
  outcomes: Array<{ outcome_id: string; fellow: string; kind: string; employer_name: string; ctc_label: string | null; gig_value_inr: number | null; occurred_on: string; status: string; reporter_kind: string }>;
  totals: Record<string, any>;
  public_totals: Record<string, any>;
  outcomes_published_at: string | null;
  lab_over: boolean;
  ctc_bands: Array<{ key: string; label: string }>;
}
interface Employer { employer_id: string; name: string; verified: boolean; stage: string }

const KIND: Record<string, string> = { interview: 'Interview', offer: 'Offer', gig: 'Paid gig', joined: 'Joined' };
const n = (v: any) => (v === null || v === undefined ? 'under 5' : String(v));

export const DemandTab: React.FC<{ programmeId: string }> = ({ programmeId }) => {
  const { can } = useHq();
  const manage = can('hq.demand.manage');
  const [o, setO] = useState<Overview | null>(null);
  const [emps, setEmps] = useState<Employer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [demo, setDemo] = useState({ title: '', starts_at: '', venue: '', slots: '20' });
  const [iv, setIv] = useState({ employer_id: '', fellow: '', role: '', proposed_at: '' });
  const [oc, setOc] = useState({ fellow: '', kind: 'offer', employer_name: '', ctc_band: '', gig_value_inr: '', occurred_on: '' });

  const load = useCallback(async () => {
    try {
      setO(await hqGet<Overview>(`/programmes/${programmeId}/demand`));
      setEmps((await hqGet<{ employers: Employer[] }>('/employers')).employers);
    } catch (e: any) {
      setError(e.message);
    }
  }, [programmeId]);
  useEffect(() => {
    void load();
  }, [load]);
  const act = async (fn: () => Promise<unknown>, ok: string) => {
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
  if (!o) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;
  const verified = emps.filter((e) => e.verified && e.stage !== 'lost');
  const t = o.totals;

  return (
    <div className="space-y-5">
      <ErrorNote message={error} />
      {msg && <p className="text-sm font-semibold text-success">{msg}</p>}

      <Panel title={`Fellows open to employers (${o.fellows.length})`}>
        {o.fellows.length === 0 ? (
          <Empty>No certified Fellow has opted in yet. Fellows choose this on their own page.</Empty>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {o.fellows.map((f) => (
              <li key={f.ref} className="py-2">
                <p className="font-semibold text-heading">
                  <span className="font-mono">{f.ref}</span> · {f.track_label} · {f.grade}
                </p>
                <p className="text-xs text-[--text-muted]">
                  {f.evidence.join(' · ')}
                  {f.capstone && ` · Capstone: ${f.capstone}`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Demo Day">
        {o.demo_days.map((d) => (
          <div key={d.demo_id} className="rounded-xl border border-line p-3 mb-3 text-sm space-y-2">
            <p className="font-semibold text-heading">
              {d.title} · {fmtDateTime(d.starts_at)} {d.venue && `· ${d.venue}`} <StatusPill status={d.status === 'scheduled' ? 'open' : d.status} />
            </p>
            <p className="text-xs text-[--text-muted]">
              {d.slots.filter((x) => x.fellow).length} of {d.slots.length} slots booked:{' '}
              {d.slots
                .filter((x) => x.fellow)
                .map((x) => `${new Date(x.slot_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })} ${x.fellow} (${x.project_title})`)
                .join(' · ') || 'none yet'}
            </p>
            <p className="text-xs text-[--text-muted]">Employers: {d.invites.map((v) => `${v.name} (${v.status})`).join(', ') || 'none invited yet'}</p>
            {manage && d.status === 'scheduled' && (
              <div className="flex flex-wrap gap-2">
                <select
                  className={`${inputCls} w-auto`}
                  defaultValue=""
                  onChange={(e) => e.target.value && act(() => hqPost(`/programmes/${programmeId}/demand/demo-days/${d.demo_id}/invite`, { employer_id: e.target.value }), 'Employer invited.')}
                  aria-label="Invite an employer"
                >
                  <option value="">Invite a verified employer…</option>
                  {verified.map((e) => (
                    <option key={e.employer_id} value={e.employer_id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        ))}
        {manage && (
          <div className="flex flex-wrap gap-2 items-end">
            <input className={`${inputCls} w-56`} placeholder="Title (optional)" value={demo.title} onChange={(e) => setDemo({ ...demo, title: e.target.value })} aria-label="Demo Day title" />
            <input className={`${inputCls} w-auto`} type="datetime-local" value={demo.starts_at} onChange={(e) => setDemo({ ...demo, starts_at: e.target.value })} aria-label="Starts at" />
            <input className={`${inputCls} w-48`} placeholder="Venue or link" value={demo.venue} onChange={(e) => setDemo({ ...demo, venue: e.target.value })} aria-label="Venue" />
            <input className={`${inputCls} w-24`} inputMode="numeric" value={demo.slots} onChange={(e) => setDemo({ ...demo, slots: e.target.value.replace(/\D/g, '') })} aria-label="Number of 15-minute slots" />
            <button
              onClick={() => act(() => hqPost(`/programmes/${programmeId}/demand/demo-days`, { title: demo.title, starts_at: demo.starts_at ? new Date(`${demo.starts_at}:00+05:30`).toISOString() : '', venue: demo.venue, slots: Number(demo.slots) }), 'Demo Day created.')}
              className="btn btn-ghost px-4 text-sm focus-ring"
            >
              Schedule Demo Day
            </button>
          </div>
        )}
      </Panel>

      <Panel title="Interview requests">
        {o.interviews.length === 0 ? (
          <Empty>No interview requests yet.</Empty>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {o.interviews.map((i) => (
              <li key={i.interview_id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-semibold text-heading">{i.employer_name}</span> · <span className="font-mono">{i.fellow}</span> · {i.role} · {fmtDateTime(i.proposed_at)} <StatusPill status={i.status} />
                  <span className="block text-xs text-[--text-muted]">{i.contact ? `Contact shared: ${i.contact.name}, ${i.contact.email}` : 'Contact is shared only after the Fellow accepts.'}</span>
                </span>
                {manage && (i.status === 'requested' || i.status === 'accepted') && (
                  <span className="flex gap-3 text-xs">
                    {i.status === 'accepted' && (
                      <>
                        <button onClick={() => act(() => hqPost(`/programmes/${programmeId}/demand/interviews/${i.interview_id}`, { status: 'done' }), 'Marked as held. The Fellow confirms the outcome.')} className="font-bold text-link focus-ring rounded">
                          Held
                        </button>
                        <button onClick={() => act(() => hqPost(`/programmes/${programmeId}/demand/interviews/${i.interview_id}`, { status: 'no_show' }), 'Marked as no show.')} className="font-bold text-link focus-ring rounded">
                          No show
                        </button>
                      </>
                    )}
                    <button onClick={() => act(() => hqPost(`/programmes/${programmeId}/demand/interviews/${i.interview_id}`, { status: 'withdrawn' }), 'Withdrawn.')} className="font-bold text-link focus-ring rounded">
                      Withdraw
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {manage && (
          <div className="flex flex-wrap gap-2 items-end mt-3">
            <select className={`${inputCls} w-auto`} value={iv.employer_id} onChange={(e) => setIv({ ...iv, employer_id: e.target.value })} aria-label="Employer">
              <option value="">Employer</option>
              {verified.map((e) => (
                <option key={e.employer_id} value={e.employer_id}>
                  {e.name}
                </option>
              ))}
            </select>
            <select className={`${inputCls} w-auto`} value={iv.fellow} onChange={(e) => setIv({ ...iv, fellow: e.target.value })} aria-label="Fellow">
              <option value="">Fellow</option>
              {o.fellows.map((f) => (
                <option key={f.ref} value={f.ref}>
                  {f.ref} · {f.track_label}
                </option>
              ))}
            </select>
            <input className={`${inputCls} w-48`} placeholder="Role" value={iv.role} onChange={(e) => setIv({ ...iv, role: e.target.value })} aria-label="Role" />
            <input className={`${inputCls} w-auto`} type="datetime-local" value={iv.proposed_at} onChange={(e) => setIv({ ...iv, proposed_at: e.target.value })} aria-label="Proposed time" />
            <button onClick={() => act(() => hqPost(`/programmes/${programmeId}/demand/interviews`, { ...iv, proposed_at: iv.proposed_at ? new Date(`${iv.proposed_at}:00+05:30`).toISOString() : '' }), 'Request sent to the Fellow.')} className="btn btn-ghost px-4 text-sm focus-ring">
              Ask for an interview
            </button>
          </div>
        )}
      </Panel>

      <Panel
        title="Outcomes"
        action={
          can('hq.certs.sign') && (
            <button
              disabled={!o.lab_over}
              onClick={() => act(() => hqPost(`/programmes/${programmeId}/demand/outcomes/publish`, { on: !o.outcomes_published_at }), o.outcomes_published_at ? 'Outcomes unpublished.' : 'Totals published on the public outcomes page.')}
              className="btn btn-ghost px-4 text-sm focus-ring"
            >
              {o.outcomes_published_at ? 'Unpublish totals' : 'Publish totals'}
            </button>
          )
        }
      >
        <p className="text-sm text-body">
          Confirmed: {t.interviewed} interviewed · {t.offered} offered · {t.joined} joined · {t.gig_students} with paid gigs (₹{Number(t.gig_value_inr || 0).toLocaleString('en-IN')}) · {t.certified} certified.
        </p>
        <p className="text-xs text-[--text-muted] mt-1">
          Public page shows: {n(o.public_totals.interviewed)} interviewed, {n(o.public_totals.offered)} offered, {n(o.public_totals.joined)} joined. Numbers under 5 are hidden so no student can be picked out.
          {o.outcomes_published_at ? ` Published ${fmtDateTime(o.outcomes_published_at)}.` : ' Not published.'}
        </p>
        {o.outcomes.length > 0 && (
          <ul className="divide-y divide-line text-sm mt-3">
            {o.outcomes.map((x) => (
              <li key={x.outcome_id} className="py-1.5">
                <span className="font-mono">{x.fellow}</span> · {KIND[x.kind]} · {x.employer_name}
                {x.ctc_label ? ` · ${x.ctc_label}` : ''}
                {x.gig_value_inr ? ` · ₹${x.gig_value_inr.toLocaleString('en-IN')}` : ''} · {x.occurred_on} <StatusPill status={x.status} /> <span className="text-xs text-[--text-muted]">({x.reporter_kind === 'student' ? 'reported by the Fellow' : 'logged by staff'})</span>
              </li>
            ))}
          </ul>
        )}
        {manage && (
          <div className="flex flex-wrap gap-2 items-end mt-3">
            <select className={`${inputCls} w-auto`} value={oc.fellow} onChange={(e) => setOc({ ...oc, fellow: e.target.value })} aria-label="Fellow">
              <option value="">Fellow</option>
              {o.fellows.map((f) => (
                <option key={f.ref} value={f.ref}>
                  {f.ref}
                </option>
              ))}
            </select>
            <select className={`${inputCls} w-auto`} value={oc.kind} onChange={(e) => setOc({ ...oc, kind: e.target.value, ctc_band: '', gig_value_inr: '' })} aria-label="Outcome kind">
              {Object.entries(KIND).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <input className={`${inputCls} w-48`} placeholder="Employer or client" value={oc.employer_name} onChange={(e) => setOc({ ...oc, employer_name: e.target.value })} aria-label="Employer" />
            {(oc.kind === 'offer' || oc.kind === 'joined') && (
              <select className={`${inputCls} w-auto`} value={oc.ctc_band} onChange={(e) => setOc({ ...oc, ctc_band: e.target.value })} aria-label="Pay band">
                <option value="">Pay band</option>
                {o.ctc_bands.map((b) => (
                  <option key={b.key} value={b.key}>
                    {b.label}
                  </option>
                ))}
              </select>
            )}
            {oc.kind === 'gig' && <input className={`${inputCls} w-32`} inputMode="numeric" placeholder="₹ value" value={oc.gig_value_inr} onChange={(e) => setOc({ ...oc, gig_value_inr: e.target.value.replace(/\D/g, '') })} aria-label="Gig value" />}
            <input className={`${inputCls} w-auto`} type="date" value={oc.occurred_on} onChange={(e) => setOc({ ...oc, occurred_on: e.target.value })} aria-label="Date" />
            <button
              onClick={() => act(() => hqPost(`/programmes/${programmeId}/demand/outcomes`, { ...oc, ctc_band: oc.ctc_band || null, gig_value_inr: oc.gig_value_inr ? Number(oc.gig_value_inr) : null }), 'Logged. It counts once the Fellow confirms it.')}
              className="btn btn-ghost px-4 text-sm focus-ring"
            >
              Log outcome
            </button>
          </div>
        )}
      </Panel>
    </div>
  );
};

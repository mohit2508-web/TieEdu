'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Circle, XCircle } from 'lucide-react';
import {
  MyCertification,
  MyDemand,
  bookDemoSlot,
  cancelDemoSlot,
  confirmOutcome,
  decideInterview,
  myCertification,
  myDemand,
  reportOutcome,
  setDemandOptIn,
} from '@/lib/fellowshipApi';
import { downloadCertificatePdf } from '@/lib/coursesApi';

/**
 * The student's distance to the certification bar, their certificate, and —
 * once certified — Demo Day, interview requests and outcomes (plan §4.10,
 * §4.11). Employers never see a name until the student accepts an interview.
 */

const GRADE: Record<string, string> = { distinction: 'Distinction', merit: 'Merit', pass: 'Pass' };
const KIND: Record<string, string> = { interview: 'Interview', offer: 'Offer', gig: 'Paid gig', joined: 'Joined' };
const input = 'h-11 rounded-xl border border-line bg-[var(--bg-surface)] px-3 text-base text-heading focus:border-signal focus:outline-none focus:ring-4 focus:ring-signal/10';
const when = (iso: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(iso));
const dayOf = (iso: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(iso));

export const CertificationCard: React.FC<{ slug: string }> = ({ slug }) => {
  const [c, setC] = useState<MyCertification | null>(null);
  const [d, setD] = useState<MyDemand | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [book, setBook] = useState<{ slot: string; title: string; url: string }>({ slot: '', title: '', url: '' });
  const [oc, setOc] = useState({ kind: 'offer', employer_name: '', ctc_band: '', gig_value_inr: '', occurred_on: '' });

  const load = useCallback(async () => {
    try {
      const cert = await myCertification(slug);
      setC(cert);
      if (cert.certificate) setD(await myDemand(slug));
    } catch (e: any) {
      setError(e.message);
    }
  }, [slug]);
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
  if (!c || !c.track) return null;
  const cert = c.certificate;
  const met = c.conditions.filter((k) => k.state === 'met').length;

  return (
    <section className="rounded-2xl border border-line bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-[--text-muted]">Certification</p>
        {cert?.status === 'active' ? (
          <p className="text-lg font-display font-bold text-heading mt-1 flex items-center gap-2">
            <Award className="w-5 h-5 text-success" /> Certified TiEEdu Fellow · {GRADE[cert.grade]}
          </p>
        ) : cert?.status === 'revoked' ? (
          <p className="text-sm font-semibold text-danger mt-1">Your certificate was revoked: {cert.revoke_reason}</p>
        ) : (
          <p className="text-sm text-body mt-1">
            {met} of 7 conditions met. {c.eligible ? 'You meet the bar; your certificate is issued with the next signed batch.' : c.lab_over ? 'Your College Advisor will talk to you about an extension round if one can help.' : 'Conditions marked “in progress” are decided as the lab goes on.'}
          </p>
        )}
      </div>

      {cert?.status === 'active' ? (
        <div className="rounded-xl border border-line bg-app-warm p-3 text-sm space-y-1">
          <p>
            Serial <span className="font-mono">{cert.serial}</span> · issued {dayOf(cert.issued_at)}
          </p>
          <p>
            Agent layer {cert.layer_state === 'expired' ? 'expired on' : 'valid until'} {dayOf(cert.layer_valid_until)}
            {cert.layer_state === 'renewal_due' && ' — renewal is due: pass a graded evaluation of every agent again.'}
            {cert.deploy_check === 'due' && ' · Your 90-day check is due: run a graded evaluation of every agent.'}
            {cert.deploy_check === 'passed' && ' · 90-day check passed.'}
          </p>
          <p className="flex flex-wrap gap-3 pt-1">
            <a href={cert.verification_url} className="font-bold text-link focus-ring rounded">
              Public verify page
            </a>
            <button
              onClick={() =>
                act(async () => {
                  const { blobUrl, filename } = await downloadCertificatePdf(cert.download_path);
                  const a = document.createElement('a');
                  a.href = blobUrl;
                  a.download = filename;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
                }, 'Downloaded.')
              }
              className="font-bold text-link focus-ring rounded"
            >
              Download PDF
            </button>
          </p>
        </div>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {c.conditions.map((k) => (
            <li key={k.n} className="flex items-start gap-2">
              {k.state === 'met' ? <CheckCircle2 className="w-4 h-4 mt-0.5 text-success shrink-0" /> : k.state === 'not_met' ? <XCircle className="w-4 h-4 mt-0.5 text-danger shrink-0" /> : <Circle className="w-4 h-4 mt-0.5 text-[--text-muted] shrink-0" />}
              <span>
                <span className="font-semibold text-heading">{k.label}</span> <span className="text-body">· {k.detail}</span>
                {k.state === 'pending' && <span className="text-[--text-muted]"> (in progress)</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {c.extension?.status === 'open' && <p className="text-sm text-amber-deep">Extension round open until {dayOf(c.extension.due_at)}.</p>}

      {cert?.status === 'active' && d && (
        <div className="space-y-4 border-t border-line pt-4">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={d.opted_in} onChange={(e) => act(() => setDemandOptIn(slug, e.target.checked), e.target.checked ? 'Verified employers can now see your anonymous Fellow card.' : 'Your Fellow card is hidden from employers.')} />
            <span>
              <span className="font-semibold text-heading">Show my Fellow card to verified employers</span>
              <span className="block text-body">They see your track, grade, agent scores and capstone title under the reference {d.fellow_ref}, never your name or contact. Your contact is shared only if you accept an interview.</span>
            </span>
          </label>

          {d.demo_days.map((x) => (
            <div key={x.demo_id} className="rounded-xl border border-line p-3 text-sm space-y-2">
              <p className="font-semibold text-heading">
                {x.title} · {when(x.starts_at)} {x.venue && `· ${x.venue}`}
              </p>
              {x.my_slot ? (
                <p>
                  Your slot: {when(x.my_slot.slot_at)} · {x.my_slot.project_title}{' '}
                  <button onClick={() => act(() => cancelDemoSlot(slug, x.my_slot!.slot_id), 'Slot cancelled.')} className="font-bold text-link ml-2 focus-ring rounded">
                    Cancel
                  </button>
                </p>
              ) : x.free.length === 0 ? (
                <p className="text-[--text-muted]">All slots are taken.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <select className={input} value={book.slot} onChange={(e) => setBook({ ...book, slot: e.target.value })} aria-label="Demo slot">
                    <option value="">Choose a slot</option>
                    {x.free.map((f) => (
                      <option key={f.slot_id} value={f.slot_id}>
                        {when(f.slot_at)}
                      </option>
                    ))}
                  </select>
                  <input className={`${input} flex-1 min-w-[180px]`} placeholder="Project you will demo" value={book.title} onChange={(e) => setBook({ ...book, title: e.target.value })} aria-label="Project title" />
                  <input className={`${input} flex-1 min-w-[180px]`} placeholder="https:// link (optional)" value={book.url} onChange={(e) => setBook({ ...book, url: e.target.value })} aria-label="Project link" />
                  <button disabled={!book.slot} onClick={() => act(() => bookDemoSlot(slug, book.slot, book.title, book.url), 'Slot booked.')} className="btn btn-primary px-4 text-sm focus-ring">
                    Book
                  </button>
                </div>
              )}
            </div>
          ))}

          {d.interviews.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-heading">Interview requests</p>
              {d.interviews.map((i) => (
                <div key={i.interview_id} className="rounded-xl border border-line p-3 text-sm flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-semibold text-heading">{i.employer_name}</span> · {i.role} · {when(i.proposed_at)} · {i.status}
                    {i.note && <span className="block text-body">{i.note}</span>}
                  </span>
                  {i.status === 'requested' && (
                    <span className="flex gap-2">
                      <button onClick={() => act(() => decideInterview(slug, i.interview_id, true), 'Accepted. The employer now gets your name and email.')} className="btn btn-primary px-3 text-sm focus-ring">
                        Accept
                      </button>
                      <button onClick={() => act(() => decideInterview(slug, i.interview_id, false), 'Declined.')} className="btn btn-ghost px-3 text-sm focus-ring">
                        Decline
                      </button>
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <p className="text-sm font-semibold text-heading">Outcomes</p>
            <p className="text-xs text-[--text-muted]">Tell us about interviews, offers, gigs and joinings. Only outcomes you confirm are counted, and only totals are ever published.</p>
            {d.outcomes.map((o) => (
              <div key={o.outcome_id} className="text-sm flex flex-wrap items-center gap-2">
                <span>
                  {KIND[o.kind]} · {o.employer_name}
                  {o.ctc_label ? ` · ${o.ctc_label}` : ''}
                  {o.gig_value_inr ? ` · ₹${o.gig_value_inr.toLocaleString('en-IN')}` : ''} · {o.occurred_on} · {o.status}
                </span>
                {o.status === 'pending' && (
                  <>
                    <button onClick={() => act(() => confirmOutcome(slug, o.outcome_id, true), 'Confirmed.')} className="font-bold text-link focus-ring rounded">
                      Confirm
                    </button>
                    <button onClick={() => act(() => confirmOutcome(slug, o.outcome_id, false), 'Marked as not right.')} className="font-bold text-link focus-ring rounded">
                      This is not right
                    </button>
                  </>
                )}
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <select className={input} value={oc.kind} onChange={(e) => setOc({ ...oc, kind: e.target.value, ctc_band: '', gig_value_inr: '' })} aria-label="Outcome kind">
                {Object.entries(KIND).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <input className={`${input} flex-1 min-w-[160px]`} placeholder="Employer or client" value={oc.employer_name} onChange={(e) => setOc({ ...oc, employer_name: e.target.value })} aria-label="Employer" />
              {(oc.kind === 'offer' || oc.kind === 'joined') && (
                <select className={input} value={oc.ctc_band} onChange={(e) => setOc({ ...oc, ctc_band: e.target.value })} aria-label="Pay band">
                  <option value="">Pay band</option>
                  {d.ctc_bands.map((b) => (
                    <option key={b.key} value={b.key}>
                      {b.label}
                    </option>
                  ))}
                </select>
              )}
              {oc.kind === 'gig' && <input className={`${input} w-36`} inputMode="numeric" placeholder="Value in ₹" value={oc.gig_value_inr} onChange={(e) => setOc({ ...oc, gig_value_inr: e.target.value.replace(/\D/g, '') })} aria-label="Gig value" />}
              <input className={input} type="date" value={oc.occurred_on} onChange={(e) => setOc({ ...oc, occurred_on: e.target.value })} aria-label="Date" />
              <button
                onClick={() =>
                  act(
                    () => reportOutcome(slug, { kind: oc.kind, employer_name: oc.employer_name, ctc_band: oc.ctc_band || null, gig_value_inr: oc.gig_value_inr ? Number(oc.gig_value_inr) : null, occurred_on: oc.occurred_on }),
                    'Thank you. Recorded.'
                  )
                }
                className="btn btn-ghost px-4 text-sm focus-ring"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )}

      {msg && <p className="text-sm font-semibold text-success">{msg}</p>}
      {error && <p className="text-sm font-semibold text-danger">{error}</p>}
    </section>
  );
};

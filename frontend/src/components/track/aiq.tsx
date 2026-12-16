import { useCallback, useEffect, useState } from 'react';
import { Button, Field, inputCls, Sheet, toast, cx } from './ui';
import { fmtDate, fmtDateTime, istToday, tget, tsend } from '@/lib/trackApi';

/**
 * AIQ outreach pieces shared by the /track/aiq pages: labels, the person
 * sheet (details, call log, visits) and the call-outcome form.
 */

export type LeadStatus = 'new' | 'retry' | 'follow_up' | 'volunteer' | 'closed' | 'do_not_call';
export type Outcome = 'no_answer' | 'call_back' | 'thinking' | 'agreed' | 'not_interested' | 'wrong_number' | 'do_not_call';
export type VisitStatus = 'planned' | 'visited' | 'shared' | 'registering';

export interface Lead {
  user_id: string; name: string; phone: string; email: string; track: string; grade: string;
  institution: string; city: string; state: string; registered_at: string; parent_name: string; ref_code: string;
  joined: number; visits: number; status: LeadStatus; assigned_to: string; caller: string;
  last_outcome: Outcome | ''; last_call_at: string | null; follow_up_on: string | null; calls: number;
}
export interface Visit {
  id: string; reg_user_id: string; volunteer_name: string; volunteer_phone: string;
  inst_name: string; inst_kind: string; city: string; contact_name: string; contact_phone: string;
  status: VisitStatus; visit_on: string | null; notes: string; registrations: number; updated_at: string;
}
export interface Caller { id: string; name: string }

export const TRACK_LABEL: Record<string, string> = { junior: 'Class 8–10', senior: 'Class 11–12', college: 'College' };
export const STATUS_LABEL: Record<LeadStatus, string> = {
  new: 'Not called', retry: 'Call again', follow_up: 'Follow-up', volunteer: 'Volunteer', closed: 'Closed', do_not_call: 'Do not call',
};
const STATUS_PILL: Record<LeadStatus, string> = {
  new: 'trk-pill-not_started', retry: 'trk-pill-on_track', follow_up: 'trk-pill-on_track', volunteer: 'trk-pill-ready', closed: 'trk-pill-not_started', do_not_call: 'trk-pill-at_risk',
};
export const OUTCOMES: { id: Outcome; label: string; needsDate?: boolean; hint?: string }[] = [
  { id: 'agreed', label: 'Agreed to spread the word', hint: 'They join the volunteer list. Add the schools or colleges they will reach.' },
  { id: 'thinking', label: 'Will think about it', needsDate: true },
  { id: 'call_back', label: 'Asked to call later', needsDate: true },
  { id: 'no_answer', label: 'Did not pick up', hint: 'They stay on the list to try again.' },
  { id: 'not_interested', label: 'Not interested' },
  { id: 'wrong_number', label: 'Wrong number' },
  { id: 'do_not_call', label: 'Asked not to be called', hint: 'Nobody will call them again.' },
];
export const outcomeLabel = (o: string) => OUTCOMES.find((x) => x.id === o)?.label || '';
export const VISIT_STATUS: { id: VisitStatus; label: string }[] = [
  { id: 'planned', label: 'Planned' },
  { id: 'visited', label: 'Visited / spoke to them' },
  { id: 'shared', label: 'Poster or link shared with students' },
  { id: 'registering', label: 'Students are registering' },
];
export const visitLabel = (s: string) => VISIT_STATUS.find((x) => x.id === s)?.label || s;
const VISIT_PILL: Record<VisitStatus, string> = { planned: 'trk-pill-not_started', visited: 'trk-pill-on_track', shared: 'trk-pill-on_track', registering: 'trk-pill-ready' };
export const KIND_LABEL: Record<string, string> = { school: 'School', college: 'College', coaching: 'Coaching centre', other: 'Other' };

export function StatusPill({ status }: { status: LeadStatus }) {
  return <span className={cx('trk-pill whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', STATUS_PILL[status])}>{STATUS_LABEL[status]}</span>;
}
export function VisitPill({ status }: { status: VisitStatus }) {
  return <span className={cx('trk-pill whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', VISIT_PILL[status])}>{visitLabel(status)}</span>;
}

export const inviteLink = (refCode: string) =>
  `${typeof window !== 'undefined' ? window.location.origin : 'https://tieedu.in'}/aiq?ref=${encodeURIComponent(refCode)}`;

/** WhatsApp text a volunteer can forward to classmates and teachers. */
export const volunteerMessage = (l: Pick<Lead, 'name' | 'ref_code'>) =>
  `Hi! ${l.name.split(' ')[0]} here. I registered for AIQ India 2027, a free national AI quiz for school and college students on 1 January 2027. Register free with my link: ${inviteLink(l.ref_code)}`;

const isMinor = (track: string) => track === 'junior' || track === 'senior';

// ---------------------------------------------------------------------------
// Call outcome form
// ---------------------------------------------------------------------------

export function CallSheet({ lead, open, onClose, onSaved }: { lead: Lead | null; open: boolean; onClose: () => void; onSaved: (outcome: Outcome) => void }) {
  const [outcome, setOutcome] = useState<Outcome | ''>('');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setOutcome(''); setNotes(''); setDate(''); } }, [open, lead?.user_id]);
  const pick = OUTCOMES.find((o) => o.id === outcome);
  const save = async () => {
    if (!lead || !outcome) return;
    setBusy(true);
    try {
      await tsend('POST', '/aiq/calls', { reg_user_id: lead.user_id, outcome, notes, follow_up_on: pick?.needsDate ? date : null });
      toast('Call saved');
      onSaved(outcome);
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  if (!lead) return null;
  return (
    <Sheet open={open} onClose={onClose} title={`How did the call with ${lead.name.split(' ')[0]} go?`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy || !outcome || (!!pick?.needsDate && !date)} onClick={save}>{busy ? 'Saving…' : 'Save call'}</Button></>}>
      <div className="space-y-3">
        <div className="rounded-xl bg-paper px-3 py-2 text-sm">
          <a href={`tel:${lead.phone}`} className="font-semibold text-link">☏ {lead.phone}</a>
          <span className="text-muted"> · {TRACK_LABEL[lead.track] || lead.track} · {lead.institution}, {lead.city}</span>
          {isMinor(lead.track) && <div className="mt-1 text-xs text-muted">School student: speak politely and, if a parent answers, explain AIQ to them first{lead.parent_name ? ` (parent: ${lead.parent_name})` : ''}.</div>}
        </div>
        <div className="grid gap-1.5">
          {OUTCOMES.map((o) => (
            <label key={o.id} className={cx('flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2 text-sm', outcome === o.id ? 'border-line-strong bg-paper' : 'border-line')}>
              <input type="radio" name="outcome" className="mt-0.5" checked={outcome === o.id} onChange={() => setOutcome(o.id)} />
              <span><span className="font-medium text-heading">{o.label}</span>{o.hint && <span className="block text-xs text-muted">{o.hint}</span>}</span>
            </label>
          ))}
        </div>
        {pick?.needsDate && (
          <Field label="Call again on"><input type="date" min={istToday()} className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        )}
        <Field label="Notes (optional)" hint="For example: will talk to the principal on Monday; best time after 5 pm.">
          <textarea className={inputCls} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
        </Field>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Visit form
// ---------------------------------------------------------------------------

const EMPTY_VISIT = { inst_name: '', inst_kind: 'school', city: '', contact_name: '', contact_phone: '', status: 'planned', visit_on: '', notes: '' };

export function VisitSheet({ open, onClose, regUserId, volunteerName, visit, onSaved }: {
  open: boolean; onClose: () => void; regUserId: string; volunteerName: string; visit?: Visit | null; onSaved: () => void;
}) {
  const [f, setF] = useState<Record<string, string>>(EMPTY_VISIT);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setF(visit ? {
      inst_name: visit.inst_name, inst_kind: visit.inst_kind, city: visit.city, contact_name: visit.contact_name,
      contact_phone: visit.contact_phone, status: visit.status, visit_on: visit.visit_on || '', notes: visit.notes,
    } : EMPTY_VISIT);
  }, [open, visit]);
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    setBusy(true);
    try {
      if (visit) await tsend('PUT', `/aiq/visits/${visit.id}`, f);
      else await tsend('POST', '/aiq/visits', { ...f, reg_user_id: regUserId });
      toast(visit ? 'Visit updated' : 'Visit added');
      onSaved();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!visit || !window.confirm(`Remove ${visit.inst_name}?`)) return;
    try { await tsend('DELETE', `/aiq/visits/${visit.id}`); toast('Visit removed'); onSaved(); } catch (e: any) { toast(e.message, 'err'); }
  };
  return (
    <Sheet open={open} onClose={onClose} title={visit ? `${visit.inst_name}` : `New school or college for ${volunteerName.split(' ')[0]}`}
      footer={<>
        {visit && <Button variant="danger" className="mr-auto" onClick={remove}>Remove</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={busy || f.inst_name.trim().length < 2} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button>
      </>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="School or college name"><input className={inputCls} value={f.inst_name} onChange={(e) => set('inst_name', e.target.value)} placeholder="Delhi Public School, Jaipur" /></Field></div>
        <Field label="Type">
          <select className={inputCls} value={f.inst_kind} onChange={(e) => set('inst_kind', e.target.value)}>
            {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="City"><input className={inputCls} value={f.city} onChange={(e) => set('city', e.target.value)} /></Field>
        <Field label="Contact person (optional)" hint="Teacher, principal or TPO"><input className={inputCls} value={f.contact_name} onChange={(e) => set('contact_name', e.target.value)} /></Field>
        <Field label="Contact mobile (optional)"><input className={inputCls} inputMode="tel" value={f.contact_phone} onChange={(e) => set('contact_phone', e.target.value)} /></Field>
        <Field label="Status">
          <select className={inputCls} value={f.status} onChange={(e) => set('status', e.target.value)}>
            {VISIT_STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Visit date"><input type="date" className={inputCls} value={f.visit_on} onChange={(e) => set('visit_on', e.target.value)} /></Field>
        <div className="sm:col-span-2"><Field label="Notes (optional)"><textarea className={inputCls} rows={2} value={f.notes} onChange={(e) => set('notes', e.target.value)} maxLength={1000} /></Field></div>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Person sheet: details, friends they brought, calls, visits
// ---------------------------------------------------------------------------

interface Detail {
  lead: Lead;
  calls: { id: string; caller_name: string; outcome: Outcome; notes: string; follow_up_on: string | null; at: string }[];
  visits: Visit[];
  friends: { name: string; institution: string; city: string; at: string }[];
  callers: Caller[];
}

export function PersonSheet({ userId, onClose, onChanged, canWrite, isHead, myId }: {
  userId: string | null; onClose: () => void; onChanged: () => void; canWrite: boolean; isHead: boolean; myId: string | null;
}) {
  const [d, setD] = useState<Detail | null>(null);
  const [callOpen, setCallOpen] = useState(false);
  const [visitOpen, setVisitOpen] = useState(false);
  const [editVisit, setEditVisit] = useState<Visit | null>(null);
  const load = useCallback(async () => {
    if (!userId) return;
    try { setD(await tget<Detail>(`/aiq/leads/${encodeURIComponent(userId)}`)); } catch (e: any) { toast(e.message, 'err'); onClose(); }
  }, [userId, onClose]);
  useEffect(() => { setD(null); void load(); }, [load]);
  const changed = () => { void load(); onChanged(); };

  const assign = async (to: string) => {
    try { await tsend('PUT', `/aiq/leads/${encodeURIComponent(userId!)}`, { assigned_to: to }); toast('Saved'); changed(); } catch (e: any) { toast(e.message, 'err'); }
  };
  const reopen = async () => {
    try { await tsend('PUT', `/aiq/leads/${encodeURIComponent(userId!)}`, { status: 'new' }); toast('Back on the call list'); changed(); } catch (e: any) { toast(e.message, 'err'); }
  };
  const copy = (t: string, what: string) => { void navigator.clipboard?.writeText(t); toast(`${what} copied`); };

  const l = d?.lead;
  return (
    <>
      <Sheet open={!!userId && !callOpen && !visitOpen} onClose={onClose} title={l?.name || 'Loading…'} wide>
        {!l ? <div className="h-40 animate-pulse rounded-xl bg-paper" /> : (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-0.5">
                <div><a href={`tel:${l.phone}`} className="font-semibold text-link">☏ {l.phone}</a> <span className="text-muted">· {l.email}</span></div>
                <div className="text-muted">{TRACK_LABEL[l.track] || l.track}{l.grade ? ` (${l.grade})` : ''} · {l.institution} · {l.city}, {l.state}</div>
                <div className="text-xs text-muted">Registered {fmtDateTime(l.registered_at)}{l.parent_name ? ` · Parent: ${l.parent_name}` : ''}</div>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <StatusPill status={l.status} />
                <span className="text-xs text-muted">{l.caller ? `Caller: ${l.caller}` : 'Not taken by a caller yet'}</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-paper p-3"><div className="text-2xl font-bold tabular-nums text-heading">{l.joined}</div><div className="text-xs text-muted">friends registered</div></div>
              <div className="rounded-xl bg-paper p-3"><div className="text-2xl font-bold tabular-nums text-heading">{d!.visits.length}</div><div className="text-xs text-muted">schools / colleges</div></div>
              <div className="rounded-xl bg-paper p-3"><div className="text-2xl font-bold tabular-nums text-heading">{l.calls}</div><div className="text-xs text-muted">calls</div></div>
            </div>

            <div className="flex flex-wrap gap-2">
              {canWrite && l.status !== 'do_not_call' && <Button variant="primary" onClick={() => setCallOpen(true)}>☏ Log a call</Button>}
              {canWrite && <Button onClick={() => { setEditVisit(null); setVisitOpen(true); }}>⚑ Add school / college</Button>}
              <Button onClick={() => copy(inviteLink(l.ref_code), 'Invite link')}>Copy invite link</Button>
              <Button onClick={() => copy(volunteerMessage(l), 'WhatsApp message')}>Copy WhatsApp message</Button>
              {canWrite && (l.status === 'closed' || l.status === 'do_not_call') && <Button variant="ghost" onClick={reopen}>Put back on the list</Button>}
            </div>

            {canWrite && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line px-3 py-2">
                <span className="text-xs font-medium uppercase tracking-wide text-muted">Caller</span>
                {isHead ? (
                  <select className={`${inputCls} max-w-[220px] py-1.5`} value={l.assigned_to} onChange={(e) => assign(e.target.value)}>
                    <option value="">Nobody (shared pool)</option>
                    {d!.callers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                ) : l.assigned_to ? (
                  <><span>{l.caller || 'You'}</span><button className="text-xs text-link hover:underline" onClick={() => assign('')}>Hand back to the pool</button></>
                ) : (
                  myId && <button className="text-sm text-link hover:underline" onClick={() => assign(myId)}>Take this person</button>
                )}
              </div>
            )}

            <section>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Schools and colleges ({d!.visits.length})</h4>
              {d!.visits.length === 0 ? <p className="text-muted">None yet.</p> : (
                <ul className="space-y-1.5">
                  {d!.visits.map((v) => (
                    <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-paper px-3 py-2">
                      <div>
                        <div className="font-medium text-heading">{v.inst_name} <span className="text-xs font-normal text-muted">· {KIND_LABEL[v.inst_kind] || v.inst_kind}{v.city ? `, ${v.city}` : ''}</span></div>
                        <div className="text-xs text-muted">{v.visit_on ? fmtDate(v.visit_on) : 'No date'}{v.contact_name ? ` · ${v.contact_name}` : ''}{v.contact_phone ? ` ${v.contact_phone}` : ''} · {v.registrations} registered from here</div>
                      </div>
                      <div className="flex items-center gap-2"><VisitPill status={v.status} />{canWrite && <button className="text-xs text-link hover:underline" onClick={() => { setEditVisit(v); setVisitOpen(true); }}>Edit</button>}</div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Calls ({d!.calls.length})</h4>
              {d!.calls.length === 0 ? <p className="text-muted">Not called yet.</p> : (
                <ul className="space-y-1.5">
                  {d!.calls.map((c) => (
                    <li key={c.id} className="rounded-xl bg-paper px-3 py-2">
                      <div className="text-xs text-muted">{fmtDateTime(c.at)} · {c.caller_name}</div>
                      <div className="font-medium text-heading">{outcomeLabel(c.outcome)}{c.follow_up_on ? <span className="font-normal text-muted"> · call again {fmtDate(c.follow_up_on)}</span> : null}</div>
                      {c.notes && <div className="whitespace-pre-wrap text-body">{c.notes}</div>}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Friends who registered with their link ({d!.friends.length})</h4>
              {d!.friends.length === 0 ? <p className="text-muted">Nobody yet.</p> : (
                <ul className="grid gap-1 sm:grid-cols-2">
                  {d!.friends.map((f, i) => <li key={i} className="truncate text-body">{f.name} <span className="text-xs text-muted">· {f.institution}, {f.city} · {fmtDate(f.at)}</span></li>)}
                </ul>
              )}
            </section>
          </div>
        )}
      </Sheet>
      <CallSheet lead={l || null} open={callOpen} onClose={() => setCallOpen(false)} onSaved={(o) => {
        setCallOpen(false);
        changed();
        if (o === 'agreed') { setEditVisit(null); setVisitOpen(true); }
      }} />
      {l && (
        <VisitSheet open={visitOpen} onClose={() => setVisitOpen(false)} regUserId={l.user_id} volunteerName={l.name} visit={editVisit}
          onSaved={() => { setVisitOpen(false); changed(); }} />
      )}
    </>
  );
}

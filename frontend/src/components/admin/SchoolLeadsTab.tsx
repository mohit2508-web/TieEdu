import React, { useEffect, useMemo, useState } from 'react';
import { LEAD_BOARDS, LEAD_INTERESTS, LEAD_ROLES, LEAD_SIZES, LEAD_STATUSES, LEAD_TIMES, adminSchoolLeads, labelOf, updateSchoolLead, type LeadStatus, type SchoolLead } from '@/lib/schoolLeads';
import { cn } from '@/lib/cn';

/**
 * School leads from /schools (SCHOOLS_LANDING_PAGE_PLAN.md §6): every demo
 * request, worked from New to Won or Lost. Call each one within a working day.
 */
export function SchoolLeadsTab() {
  const [items, setItems] = useState<SchoolLead[] | null>(null);
  const [msg, setMsg] = useState('');
  const [filter, setFilter] = useState<LeadStatus | ''>('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  useEffect(() => {
    adminSchoolLeads()
      .then(setItems)
      .catch((e) => (setMsg(e.message), setItems([])));
  }, []);
  const save = async (l: SchoolLead, patch: { status?: LeadStatus; notes?: string }) => {
    setMsg('');
    try {
      const r = await updateSchoolLead(l.id, patch);
      setItems((xs) => (xs || []).map((x) => (x.id === r.id ? r : x)));
    } catch (e: any) {
      setMsg(e.message);
    }
  };
  const shown = useMemo(() => (items || []).filter((l) => !filter || l.status === filter), [items, filter]);
  const wa = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}`;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-extrabold text-heading">School leads</h2>
        <p className="text-sm text-muted">Demo requests from tieedu.in/schools. Call or WhatsApp each one within one working day, then move it along.</p>
      </div>
      <div className="flex flex-wrap gap-2 text-sm" role="group" aria-label="Filter by stage">
        <button type="button" onClick={() => setFilter('')} aria-pressed={!filter} className={cn('rounded-full border px-3 py-1', !filter ? 'border-heading bg-heading text-card' : 'border-line text-heading')}>
          All: <b>{(items || []).length}</b>
        </button>
        {LEAD_STATUSES.map((s) => (
          <button key={s.id} type="button" onClick={() => setFilter(s.id)} aria-pressed={filter === s.id} className={cn('rounded-full border px-3 py-1', filter === s.id ? 'border-heading bg-heading text-card' : 'border-line text-heading')}>
            {s.label}: <b>{(items || []).filter((l) => l.status === s.id).length}</b>
          </button>
        ))}
      </div>
      {msg && (
        <p role="status" className="rounded-lg bg-warning-soft p-2 text-sm text-heading">
          {msg}
        </p>
      )}
      {items === null ? (
        <p className="text-muted">Loading…</p>
      ) : !shown.length ? (
        <p className="text-muted">No leads here yet.</p>
      ) : (
        <ul className="flex flex-col gap-3" data-testid="admin-school-leads">
          {shown.map((l) => (
            <li key={l.id} className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-extrabold text-heading">
                    {l.school} <span className="font-normal text-muted">· {[l.city, l.state].filter(Boolean).join(', ')}</span>
                  </p>
                  <p className="text-sm text-body">
                    {l.name} ({labelOf(LEAD_ROLES, l.role)}) ·{' '}
                    <a href={`tel:${l.phone}`} className="text-link">
                      {l.phone}
                    </a>{' '}
                    ·{' '}
                    <a href={wa(l.phone)} target="_blank" rel="noreferrer" className="text-link">
                      WhatsApp
                    </a>
                    {l.email && (
                      <>
                        {' '}
                        ·{' '}
                        <a href={`mailto:${l.email}`} className="text-link">
                          {l.email}
                        </a>
                      </>
                    )}
                  </p>
                  <p className="text-xs text-muted">
                    {[labelOf(LEAD_BOARDS, l.board), l.size && labelOf(LEAD_SIZES, l.size), l.classes, labelOf(LEAD_INTERESTS, l.interest), `Call: ${labelOf(LEAD_TIMES, l.time)}`, `From: ${l.source}`, new Date(l.created_at).toLocaleString('en-IN')]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <label className="text-sm font-semibold text-heading">
                  <span className="sr-only">Stage for {l.school}</span>
                  <select value={l.status} onChange={(e) => void save(l, { status: e.target.value as LeadStatus })} className="rounded-lg border border-line bg-card px-2 py-1.5">
                    {LEAD_STATUSES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {l.message && <p className="whitespace-pre-line rounded-lg bg-surface-hover p-2 text-sm text-heading">{l.message}</p>}
              <div className="flex flex-wrap gap-2">
                <textarea rows={2} value={notes[l.id] ?? l.notes} onChange={(e) => setNotes((n) => ({ ...n, [l.id]: e.target.value }))} placeholder="Notes for the team" className="min-w-[220px] flex-1 rounded-lg border border-line bg-card px-2 py-1.5 text-sm" aria-label={`Notes for ${l.school}`} />
                <button type="button" onClick={() => void save(l, { notes: notes[l.id] ?? l.notes })} className="self-start rounded-lg border border-line px-3 py-1.5 text-sm font-bold text-heading">
                  Save note
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

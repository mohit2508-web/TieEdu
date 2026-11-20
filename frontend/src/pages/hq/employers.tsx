import React, { useCallback, useEffect, useState } from 'react';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, fmtDateTime, inputCls } from '@/components/hq/HqShell';
import { hqGet, hqPatch, hqPost } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * Employer CRM (plan §4.11): Lead → Contacted → Interested → MoU → Active
 * hiring → Repeat. MoU and hiring stages need a verified recruiter account
 * (the existing recruiter verification), so unverified companies never reach
 * students. Two weeks without activity alerts the owner.
 */

interface Employer {
  employer_id: string;
  name: string;
  website: string;
  stage: string;
  stage_label: string;
  owner_email: string;
  contact_name: string;
  contact_email: string;
  roles: string;
  tracks: string[];
  verified: boolean;
  recruiter_company: string | null;
  last_activity: string;
  stale: boolean;
}
interface List {
  employers: Employer[];
  counts: Record<string, number>;
  stages: Array<{ key: string; label: string }>;
}
interface Detail {
  employer: Employer;
  activities: Array<{ kind: string; text: string; actor_email: string; created_at: string }>;
  interviews: Array<{ interview_id: string; fellow: string; role: string; proposed_at: string; status: string }>;
}

const EmployerDetail: React.FC<{ id: string; stages: List['stages']; manage: boolean; onChanged: () => void }> = ({ id, stages, manage, onChanged }) => {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState({ kind: 'note', text: '' });
  const load = useCallback(async () => {
    try {
      setD(await hqGet<Detail>(`/employers/${id}`));
    } catch (e: any) {
      setError(e.message);
    }
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);
  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      await load();
      onChanged();
    } catch (e: any) {
      setError(e.message);
    }
  };
  if (!d) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;
  const e = d.employer;
  const idx = stages.findIndex((s) => s.key === e.stage);
  const next = stages[idx + 1] && stages[idx + 1].key !== 'lost' ? stages[idx + 1] : null;

  return (
    <div className="rounded-xl border border-line p-3 space-y-3 text-sm">
      <ErrorNote message={error} />
      <p>
        {e.website && (
          <a href={e.website} target="_blank" rel="noopener noreferrer" className="text-link font-semibold mr-3">
            {e.website}
          </a>
        )}
        Contact: {e.contact_name || '—'} {e.contact_email && `(${e.contact_email})`} · Owner: {e.owner_email} · Roles: {e.roles || '—'}
      </p>
      <p>{e.verified ? `Verified recruiter account: ${e.recruiter_company}` : 'No verified recruiter account linked. MoU and hiring stages, Demo Day invites and interviews need one.'}</p>
      {manage && (
        <div className="flex flex-wrap gap-2">
          {next && (
            <button onClick={() => act(() => hqPost(`/employers/${id}/stage`, { stage: next.key, reason: '' }))} className="btn btn-primary px-3 text-sm focus-ring">
              Move to {next.label}
            </button>
          )}
          <select
            className={`${inputCls} w-auto`}
            defaultValue=""
            onChange={(ev) => {
              const to = ev.target.value;
              ev.target.value = '';
              if (!to) return;
              const reason = window.prompt('Skipping a stage, going back or marking lost needs a reason:') || '';
              void act(() => hqPost(`/employers/${id}/stage`, { stage: to, reason }));
            }}
            aria-label="Move to another stage"
          >
            <option value="">Other stage…</option>
            {stages
              .filter((s) => s.key !== e.stage)
              .map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
          </select>
          <button
            onClick={() => {
              const email = window.prompt('Recruiter account email (their work email or sign-in email). Leave empty to unlink.', '');
              if (email !== null) void act(() => hqPatch(`/employers/${id}`, { recruiter_email: email }));
            }}
            className="btn btn-ghost px-3 text-sm focus-ring"
          >
            {e.verified ? 'Change recruiter account' : 'Link recruiter account'}
          </button>
        </div>
      )}
      {manage && (
        <div className="flex flex-wrap gap-2">
          <select className={`${inputCls} w-auto`} value={note.kind} onChange={(ev) => setNote({ ...note, kind: ev.target.value })} aria-label="Activity kind">
            {['note', 'call', 'email', 'meeting', 'brief'].map((k) => (
              <option key={k} value={k}>
                {k === 'brief' ? 'Project brief' : k[0].toUpperCase() + k.slice(1)}
              </option>
            ))}
          </select>
          <input className={`${inputCls} flex-1 min-w-[220px]`} placeholder="What happened" value={note.text} onChange={(ev) => setNote({ ...note, text: ev.target.value })} aria-label="Activity" />
          <button onClick={() => act(async () => { await hqPost(`/employers/${id}/activity`, note); setNote({ kind: 'note', text: '' }); })} className="btn btn-ghost px-3 text-sm focus-ring">
            Add
          </button>
        </div>
      )}
      <ul className="divide-y divide-line">
        {d.activities.map((a, i) => (
          <li key={i} className="py-1.5">
            <span className="font-semibold">{a.kind}</span> · {a.text} <span className="text-xs text-[--text-muted]">· {a.actor_email} · {fmtDateTime(a.created_at)}</span>
          </li>
        ))}
      </ul>
      {d.interviews.length > 0 && <p className="text-xs text-[--text-muted]">Interviews: {d.interviews.map((i) => `${i.fellow} ${i.role} (${i.status})`).join(' · ')}</p>}
    </div>
  );
};

const EmployersBody: React.FC = () => {
  const { can } = useHq();
  const manage = can('hq.demand.manage');
  const [l, setL] = useState<List | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [stage, setStage] = useState<string>('all');
  const [form, setForm] = useState({ name: '', website: '', contact_name: '', contact_email: '', roles: '' });
  const load = useCallback(async () => {
    try {
      setL(await hqGet<List>('/employers'));
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const create = async () => {
    setError(null);
    try {
      const e = await hqPost<Employer>('/employers', form);
      setForm({ name: '', website: '', contact_name: '', contact_email: '', roles: '' });
      await load();
      setOpen(e.employer_id);
    } catch (e: any) {
      setError(e.message);
    }
  };
  const rows = (l?.employers || []).filter((e) => stage === 'all' || e.stage === stage);

  return (
    <>
      <PageTitle title="Employers" lead="The hiring pipeline for certified Fellows. Employers see anonymous Fellow cards; a name is shared only after the Fellow accepts an interview." />
      <ErrorNote message={error} />
      {l && (
        <div className="flex flex-wrap gap-2 mb-4" role="tablist" aria-label="Stage">
          {[{ key: 'all', label: 'All' }, ...l.stages].map((s) => (
            <button key={s.key} role="tab" aria-selected={stage === s.key} onClick={() => setStage(s.key)} className={`px-3 py-1 rounded-full text-xs font-bold focus-ring ${stage === s.key ? 'bg-brand-ink text-white' : 'text-body hover:bg-surface-hover'}`}>
              {s.label}
              {s.key !== 'all' && l.counts[s.key] ? ` (${l.counts[s.key]})` : ''}
            </button>
          ))}
        </div>
      )}
      {manage && (
        <Panel title="Add an employer">
          <div className="flex flex-wrap gap-2">
            <input className={`${inputCls} w-48`} placeholder="Company name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Company name" />
            <input className={`${inputCls} w-56`} placeholder="https://website" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} aria-label="Website" />
            <input className={`${inputCls} w-40`} placeholder="Contact name" value={form.contact_name} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} aria-label="Contact name" />
            <input className={`${inputCls} w-52`} placeholder="Contact email" value={form.contact_email} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} aria-label="Contact email" />
            <input className={`${inputCls} flex-1 min-w-[180px]`} placeholder="Roles they hire for" value={form.roles} onChange={(e) => setForm({ ...form, roles: e.target.value })} aria-label="Roles" />
            <button onClick={create} className="btn btn-primary px-4 text-sm focus-ring">
              Add
            </button>
          </div>
        </Panel>
      )}
      <Panel title={`Pipeline (${rows.length})`} className="mt-5">
        {!l ? (
          <Empty>Loading…</Empty>
        ) : rows.length === 0 ? (
          <Empty>No employers here yet.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((e) => (
              <li key={e.employer_id} className="py-2">
                <button onClick={() => setOpen(open === e.employer_id ? null : e.employer_id)} aria-expanded={open === e.employer_id} className="w-full text-left flex flex-wrap items-center justify-between gap-2 focus-ring rounded">
                  <span>
                    <span className="font-semibold text-heading">{e.name}</span> <span className="text-sm text-body">· {e.stage_label}</span>
                    {e.verified && <span className="ml-2 text-xs font-bold text-success">verified</span>}
                    {e.stale && <span className="ml-2 text-xs font-bold text-amber-deep">no activity for 2 weeks</span>}
                  </span>
                  <span className="text-xs text-[--text-muted]">last activity {fmtDateTime(e.last_activity)}</span>
                </button>
                {open === e.employer_id && l && (
                  <div className="mt-2">
                    <EmployerDetail id={e.employer_id} stages={l.stages} manage={manage} onChanged={load} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
};

export default function HqEmployersPage() {
  return (
    <HqPage title="Employers">
      <EmployersBody />
    </HqPage>
  );
}

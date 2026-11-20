import React, { useCallback, useEffect, useState } from 'react';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, StatusPill, fmtDateTime, inputCls, textareaCls } from '@/components/hq/HqShell';
import { hqGet, hqPost } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * Support desk (plan §4.14): the queue ordered by response time, a ticket with
 * its conversation and internal notes, macros, assignment and escalation.
 * Missed response times escalate a level by themselves.
 */

const Ticket: React.FC<{ id: string; macros: any[]; onChanged: () => void }> = ({ id, macros, onChanged }) => {
  const { can } = useHq();
  const [d, setD] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const load = useCallback(async () => {
    try {
      setD(await hqGet(`/support/tickets/${id}`));
    } catch (e: any) {
      setError(e.message);
    }
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);
  const act = async (body: any) => {
    setError(null);
    try {
      await hqPost(`/support/tickets/${id}/action`, body);
      setText('');
      await load();
      onChanged();
    } catch (e: any) {
      setError(e.message);
    }
  };
  if (!d) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;
  const t = d.ticket;
  return (
    <div className="rounded-xl border border-line p-3 space-y-3 text-sm">
      <ErrorNote message={error} />
      <p className="text-xs text-[--text-muted]">
        {t.requester_name} {t.requester_email && `(${t.requester_email})`} · {t.requester_kind.replace('_', ' ')} · {t.college || 'no college'} · {t.category}
        {t.issue && ` · ${t.issue}`} · {t.level_label} · reply due {fmtDateTime(t.sla_due_at)} {t.assignee_email && `· with ${t.assignee_email}`}
      </p>
      <ul className="space-y-2">
        {d.events.map((e: any, i: number) => (
          <li key={i} className={`rounded-lg p-2 ${e.internal ? 'bg-warning-soft' : e.author_kind === 'requester' ? 'bg-app-warm' : 'bg-[var(--bg-surface)] border border-line'}`}>
            <p className="text-xs text-[--text-muted]">
              {e.internal ? 'Internal · ' : ''}
              {e.author_kind === 'requester' ? t.requester_name : e.author_name || 'System'} · {fmtDateTime(e.at)}
            </p>
            <p className="whitespace-pre-wrap text-body">{e.body}</p>
          </li>
        ))}
      </ul>
      {t.status !== 'closed' && (
        <>
          <textarea className={textareaCls} rows={3} placeholder="Write a reply to the requester, or an internal note" value={text} onChange={(e) => setText(e.target.value)} aria-label="Reply or note" />
          <div className="flex flex-wrap gap-2">
            <button onClick={() => act({ action: 'reply', body: text })} className="btn btn-primary px-3 text-xs focus-ring">
              Reply
            </button>
            <button onClick={() => act({ action: 'reply', body: text, resolve: true })} className="btn btn-ghost px-3 text-xs focus-ring">
              Reply and resolve
            </button>
            <button onClick={() => act({ action: 'note', body: text })} className="btn btn-ghost px-3 text-xs focus-ring">
              Internal note
            </button>
            {macros.length > 0 && (
              <select
                className={`${inputCls} w-auto`}
                defaultValue=""
                onChange={(e) => {
                  const m = e.target.value;
                  e.target.value = '';
                  if (m) void act({ action: 'macro', macro_id: m });
                }}
                aria-label="Reply with a macro"
              >
                <option value="">Reply with a macro…</option>
                {macros.map((m) => (
                  <option key={m.macro_id} value={m.macro_id}>
                    {m.title}
                  </option>
                ))}
              </select>
            )}
            <button onClick={() => act({ action: 'assign' })} className="btn btn-ghost px-3 text-xs focus-ring">
              Take it
            </button>
            {can('hq.support.manage') && (
              <button
                onClick={() => {
                  const email = window.prompt('Assign to (HQ email)');
                  if (email) void act({ action: 'assign', email });
                }}
                className="btn btn-ghost px-3 text-xs focus-ring"
              >
                Assign…
              </button>
            )}
            {t.level < 3 && (
              <button
                onClick={() => {
                  const reason = window.prompt('Why does this need the next level?');
                  if (reason) void act({ action: 'escalate', reason });
                }}
                className="btn btn-ghost px-3 text-xs focus-ring"
              >
                Escalate
              </button>
            )}
            <button
              onClick={() => {
                const issue = window.prompt('Tag the issue (similar tickets are counted together)', t.issue || '');
                if (issue !== null) void act({ action: 'issue', issue });
              }}
              className="btn btn-ghost px-3 text-xs focus-ring"
            >
              Tag issue
            </button>
            <button onClick={() => act({ action: 'status', status: t.status === 'resolved' ? 'closed' : 'resolved' })} className="btn btn-ghost px-3 text-xs focus-ring">
              {t.status === 'resolved' ? 'Close' : 'Mark resolved'}
            </button>
          </div>
        </>
      )}
      {t.status === 'closed' && (
        <button onClick={() => act({ action: 'status', status: 'open' })} className="btn btn-ghost px-3 text-xs focus-ring">
          Reopen
        </button>
      )}
    </div>
  );
};

const SupportBody: React.FC = () => {
  const { can } = useHq();
  const [d, setD] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('active');
  const [mine, setMine] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [nt, setNt] = useState({ requester_kind: 'college_staff', requester_name: '', requester_email: '', programme_id: '', category: 'other', subject: '', body: '', priority: 'normal' });
  const [mac, setMac] = useState({ title: '', body: '' });
  const [progs, setProgs] = useState<any[]>([]);
  const load = useCallback(async () => {
    try {
      setD(await hqGet(`/support/tickets?status=${status}${mine ? '&mine=1' : ''}`));
    } catch (e: any) {
      setError(e.message);
    }
  }, [status, mine]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    hqGet<{ programmes: any[] }>('/programmes')
      .then((r) => setProgs(r.programmes))
      .catch(() => setProgs([]));
  }, []);
  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };
  if (!d) return error ? <ErrorNote message={error} /> : <Empty>Loading…</Empty>;

  return (
    <>
      <PageTitle title="Support desk" lead={`${d.counts.open} open · ${d.counts.overdue} past their response time · ${d.counts.test_day} from a test day`} />
      <ErrorNote message={error} />
      <div className="flex flex-wrap gap-2 mb-4" role="tablist" aria-label="Filter">
        {[
          ['active', 'Open and waiting'],
          ['open', 'Needs a reply'],
          ['resolved', 'Resolved'],
          ['closed', 'Closed'],
          ['all', 'All'],
        ].map(([k, v]) => (
          <button key={k} role="tab" aria-selected={status === k} onClick={() => setStatus(k)} className={`px-3 py-1 rounded-full text-xs font-bold focus-ring ${status === k ? 'bg-brand-ink text-white' : 'text-body hover:bg-surface-hover'}`}>
            {v}
          </button>
        ))}
        <label className="flex items-center gap-1 text-xs font-bold text-body">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Mine only
        </label>
      </div>
      <Panel title={`Tickets (${d.tickets.length})`}>
        {d.tickets.length === 0 ? (
          <Empty>Nothing here.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {d.tickets.map((t: any) => (
              <li key={t.ticket_id} className="py-2">
                <button onClick={() => setOpen(open === t.ticket_id ? null : t.ticket_id)} aria-expanded={open === t.ticket_id} className="w-full text-left flex flex-wrap items-center justify-between gap-2 focus-ring rounded">
                  <span className="text-sm">
                    <span className="font-mono text-xs">{t.number}</span> <span className="font-semibold text-heading">{t.subject}</span> · {t.college || 'no college'} · {t.category}
                    {t.test_day && <span className="ml-1 text-xs font-bold text-danger">test day</span>}
                    {t.priority === 'urgent' && <span className="ml-1 text-xs font-bold text-danger">urgent</span>}
                  </span>
                  <span className="text-xs flex items-center gap-2">
                    <StatusPill status={t.status === 'waiting' ? 'pending' : t.status === 'resolved' ? 'done' : t.status} /> {t.level_label}
                    <span className={t.overdue ? 'font-bold text-danger' : 'text-[--text-muted]'}>reply by {fmtDateTime(t.sla_due_at)}</span>
                  </span>
                </button>
                {open === t.ticket_id && (
                  <div className="mt-2">
                    <Ticket id={t.ticket_id} macros={d.macros} onChanged={load} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Log a ticket for college staff, a recruiter or a colleague" className="mt-5">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 text-sm">
          <select className={inputCls} value={nt.requester_kind} onChange={(e) => setNt({ ...nt, requester_kind: e.target.value })} aria-label="Who raised it">
            <option value="college_staff">College staff</option>
            <option value="recruiter">Recruiter</option>
            <option value="staff">TiEEdu staff</option>
          </select>
          <input className={inputCls} placeholder="Their name" value={nt.requester_name} onChange={(e) => setNt({ ...nt, requester_name: e.target.value })} aria-label="Name" />
          <input className={inputCls} placeholder="Their email" value={nt.requester_email} onChange={(e) => setNt({ ...nt, requester_email: e.target.value })} aria-label="Email" />
          <select className={inputCls} value={nt.programme_id} onChange={(e) => setNt({ ...nt, programme_id: e.target.value })} aria-label="College">
            <option value="">No particular college</option>
            {progs.map((p: any) => (
              <option key={p.programme_id} value={p.programme_id}>
                {p.college_name} · {p.cohort_label}
              </option>
            ))}
          </select>
          <select className={inputCls} value={nt.category} onChange={(e) => setNt({ ...nt, category: e.target.value })} aria-label="Category">
            {d.categories.map((c: string) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select className={inputCls} value={nt.priority} onChange={(e) => setNt({ ...nt, priority: e.target.value })} aria-label="Priority">
            {['low', 'normal', 'high', 'urgent'].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <input className={`${inputCls} lg:col-span-2`} placeholder="Subject" value={nt.subject} onChange={(e) => setNt({ ...nt, subject: e.target.value })} aria-label="Subject" />
          <textarea className={`${textareaCls} sm:col-span-2 lg:col-span-4`} rows={3} placeholder="What is the problem?" value={nt.body} onChange={(e) => setNt({ ...nt, body: e.target.value })} aria-label="Description" />
        </div>
        <button onClick={() => run(async () => { await hqPost('/support/tickets', { ...nt, programme_id: nt.programme_id || undefined }); setNt({ ...nt, subject: '', body: '' }); })} className="btn btn-primary px-4 text-sm mt-2 focus-ring">
          Log ticket
        </button>
      </Panel>

      {can('hq.support.manage') && (
        <Panel title="Macros" className="mt-5">
          {d.macros.length > 0 && <p className="text-xs text-[--text-muted] mb-2">{d.macros.map((m: any) => m.title).join(' · ')}</p>}
          <div className="grid sm:grid-cols-[220px_1fr_auto] gap-2 text-sm">
            <input className={inputCls} placeholder="Title" value={mac.title} onChange={(e) => setMac({ ...mac, title: e.target.value })} aria-label="Macro title" />
            <input className={inputCls} placeholder="Reply text. {{name}} becomes the requester's first name." value={mac.body} onChange={(e) => setMac({ ...mac, body: e.target.value })} aria-label="Macro text" />
            <button onClick={() => run(async () => { await hqPost('/support/macros', mac); setMac({ title: '', body: '' }); })} className="btn btn-ghost px-3 text-sm focus-ring">
              Save macro
            </button>
          </div>
        </Panel>
      )}
    </>
  );
};

export default function HqSupportPage() {
  return (
    <HqPage title="Support desk">
      <SupportBody />
    </HqPage>
  );
}

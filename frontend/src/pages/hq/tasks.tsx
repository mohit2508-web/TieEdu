import React, { useCallback, useEffect, useState } from 'react';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, StatusPill, fmtDate, inputCls, textareaCls } from '@/components/hq/HqShell';
import { HqTask, TaskStatus, hqGet, hqPatch, hqPost } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * Tasks (plan §1 rule 3, §8): every task has one owner and a due date.
 * Blocking needs a reason; moving a due date needs a reason; an assigned task
 * escalates to the assigner 24 hours after it is due, or after 2 days blocked.
 */

const STATUS_OPTIONS: Array<{ value: TaskStatus; label: string }> = [
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'done', label: 'Done' },
];

const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** A date picked in the form means "end of that day", India time. */
const endOfDayIst = (yyyyMmDd: string) => new Date(`${yyyyMmDd}T23:59:00+05:30`).toISOString();

const TaskRow: React.FC<{ task: HqTask; onChanged: () => void }> = ({ task, onChanged }) => {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const overdue = task.status !== 'done' && !!task.due_at && new Date(task.due_at).getTime() < Date.now();

  const patch = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await hqPatch(`/tasks/${task.task_id}`, body);
      onChanged();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = (status: TaskStatus) => {
    if (status === 'blocked') {
      const reason = window.prompt('What is blocking this task? The right person needs to know to unblock it.');
      if (!reason || !reason.trim()) return;
      void patch({ status, blocked_reason: reason.trim() });
    } else {
      void patch({ status });
    }
  };

  const changeDue = (value: string) => {
    if (!value) return;
    const reason = task.due_at ? window.prompt('Why is the due date moving?') : '';
    if (task.due_at && (!reason || !reason.trim())) return;
    void patch({ due_at: endOfDayIst(value), reason: reason || undefined });
  };

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-semibold ${task.status === 'done' ? 'text-[--text-muted] line-through' : 'text-heading'}`}>{task.title}</p>
          {task.detail && <p className="text-sm text-body mt-0.5 whitespace-pre-line">{task.detail}</p>}
          <p className="text-xs text-[--text-muted] mt-1">
            Owner {task.owner_email} · Due {fmtDate(task.due_at)}
            {task.escalated_at ? ' · Escalated' : ''}
          </p>
          {task.blocked_reason && <p className="text-xs font-semibold text-amber-deep mt-1">Blocked: {task.blocked_reason}</p>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {overdue && <StatusPill status="overdue" />}
          <label className="sr-only" htmlFor={`st-${task.task_id}`}>
            Status
          </label>
          <select
            id={`st-${task.task_id}`}
            value={task.status}
            disabled={busy}
            onChange={(e) => changeStatus(e.target.value as TaskStatus)}
            className="h-9 rounded-xl border border-line bg-[var(--bg-surface)] px-2 text-sm font-semibold text-heading focus:border-signal focus:outline-none"
          >
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor={`due-${task.task_id}`}>
            Due date
          </label>
          <input
            id={`due-${task.task_id}`}
            type="date"
            disabled={busy || task.status === 'done'}
            defaultValue={toLocalInput(task.due_at)}
            onBlur={(e) => e.target.value !== toLocalInput(task.due_at) && changeDue(e.target.value)}
            className="h-9 rounded-xl border border-line bg-[var(--bg-surface)] px-2 text-sm text-heading focus:border-signal focus:outline-none"
          />
        </div>
      </div>
      {error && <p className="text-xs font-semibold text-danger mt-1">{error}</p>}
    </li>
  );
};

const NewTask: React.FC<{ onCreated: () => void }> = ({ onCreated }) => {
  const { can, me } = useHq();
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [owner, setOwner] = useState('');
  const [due, setDue] = useState('');
  const [escalate, setEscalate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canAssign = can('hq.tasks.write');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!due) return setError('Every task needs a due date.');
    setBusy(true);
    try {
      await hqPost('/tasks', {
        title,
        detail,
        owner_email: canAssign && owner.trim() ? owner.trim() : me?.user.email,
        due_at: endOfDayIst(due),
        escalate_to_email: escalate.trim() || undefined,
      });
      setTitle('');
      setDetail('');
      setOwner('');
      setDue('');
      setEscalate('');
      onCreated();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="New task">
      <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <label className="md:col-span-2 text-sm font-semibold text-heading">
          Title
          <input className={`${inputCls} mt-1`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required placeholder="Upload the GLA roll list" />
        </label>
        <label className="md:col-span-2 text-sm font-semibold text-heading">
          Details (optional)
          <textarea className={`${textareaCls} mt-1`} rows={2} value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={4000} />
        </label>
        {canAssign && (
          <label className="text-sm font-semibold text-heading">
            Owner email (blank = me)
            <input className={`${inputCls} mt-1`} type="email" value={owner} onChange={(e) => setOwner(e.target.value)} placeholder={me?.user.email} />
          </label>
        )}
        <label className="text-sm font-semibold text-heading">
          Due date
          <input className={`${inputCls} mt-1`} type="date" value={due} onChange={(e) => setDue(e.target.value)} required />
        </label>
        <label className="text-sm font-semibold text-heading">
          Escalate to (optional email)
          <input className={`${inputCls} mt-1`} type="email" value={escalate} onChange={(e) => setEscalate(e.target.value)} placeholder="Defaults to you when you assign it" />
        </label>
        <div className="md:col-span-2 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy} className="btn btn-primary px-5 text-sm focus-ring">
            {busy ? 'Saving…' : 'Create task'}
          </button>
          <ErrorNote message={error} />
        </div>
      </form>
    </Panel>
  );
};

const TasksBody: React.FC = () => {
  const [scope, setScope] = useState<'mine' | 'created'>('mine');
  const [tasks, setTasks] = useState<HqTask[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await hqGet<{ tasks: HqTask[] }>(`/tasks?scope=${scope}`);
      setTasks(r.tasks);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [scope]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = (tasks || []).filter((t) => showDone || t.status !== 'done');

  return (
    <>
      <PageTitle title="Tasks" lead="One owner and one due date per task. Blocking or moving a date needs a reason. Assigned tasks escalate to the assigner when they slip." />
      <div className="space-y-5">
        <NewTask onCreated={load} />
        <Panel
          action={
            <div className="flex flex-wrap items-center gap-2">
              {(['mine', 'created'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setScope(s)}
                  aria-pressed={scope === s}
                  className={`px-3 py-1.5 rounded-full text-sm font-bold focus-ring ${scope === s ? 'bg-brand-ink text-white' : 'text-body hover:bg-surface-hover'}`}
                >
                  {s === 'mine' ? 'Assigned to me' : 'Created by me'}
                </button>
              ))}
              <label className="flex items-center gap-1.5 text-sm text-body ml-2">
                <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show done
              </label>
            </div>
          }
        >
          <ErrorNote message={error} />
          {!tasks && !error && <Empty>Loading…</Empty>}
          {tasks && visible.length === 0 && <Empty>No tasks here.</Empty>}
          {visible.length > 0 && (
            <ul className="divide-y divide-line">
              {visible.map((t) => (
                <TaskRow key={`${t.task_id}-${t.updated_at}`} task={t} onChanged={load} />
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
};

export default function HqTasksPage() {
  return (
    <HqPage title="Tasks">
      <TasksBody />
    </HqPage>
  );
}

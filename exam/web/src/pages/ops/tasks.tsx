import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import OpsShell, { canDo, useMe } from '@/components/OpsShell';
import { Empty, Notice, PageHead, StatusChip } from '@/components/ui';
import { api, errText, fmtDate, human } from '@/lib/api';
import { ListChecks } from 'lucide-react';

interface Task {
  task_id: string;
  kind: string;
  title: string;
  ref_type: string;
  ref_id: string;
  owner_role: string;
  due_at: string;
  escalation_level: number;
  status: string;
  overdue: boolean;
}

const refLink = (t: Task) =>
  t.ref_type === 'org' ? `/ops/orgs/${t.ref_id}` : t.ref_type === 'assessment' ? `/ops/assessments/${t.ref_id}` : t.ref_type === 'drive' ? '/ops/drives' : t.ref_type === 'access_grant' ? '/ops/access?status=pending' : t.ref_type === 'staff_role' ? '/ops/staff' : null;

const SELF_CLOSING = ['verify_org', 'approve_access', 'approve_role', 'publish_assessment', 'approve_drive'];

function Tasks() {
  const me = useMe();
  const [status, setStatus] = useState<'open' | 'done'>('open');
  const [mine, setMine] = useState(false);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api<{ tasks: Task[] }>(`/ops/tasks?status=${status}${mine ? '&mine=1' : ''}`).then((r) => setTasks(r.tasks), (e) => setError(errText(e)));
  }, [status, mine]);
  useEffect(load, [load]);

  const close = async (t: Task) => {
    const note = window.prompt('What was done? (saved in the audit log)');
    if (!note) return;
    try {
      await api(`/ops/tasks/${t.task_id}/close`, { body: { note } });
      load();
    } catch (e) {
      setError(errText(e));
    }
  };

  return (
    <>
      <PageHead icon={ListChecks}
        title="Tasks"
        sub="Nothing gets stuck: a task past its due time moves to the Ops Manager, and 24 hours later to the super admins."
        action={
          <div className="flex gap-2">
            <button className={status === 'open' ? 'btn-primary' : 'btn-ghost'} onClick={() => setStatus('open')}>
              Open
            </button>
            <button className={status === 'done' ? 'btn-primary' : 'btn-ghost'} onClick={() => setStatus('done')}>
              Done
            </button>
            <button className={mine ? 'btn-primary' : 'btn-ghost'} onClick={() => setMine(!mine)} aria-pressed={mine}>
              Mine
            </button>
          </div>
        }
      />
      {error && <Notice kind="error">{error}</Notice>}
      {tasks && tasks.length === 0 && <Empty>No {status} tasks.</Empty>}
      {tasks && tasks.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Task</th>
                <th>With</th>
                <th>Due</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => {
                const href = refLink(t);
                return (
                  <tr key={t.task_id} className={t.overdue ? 'bg-danger-soft/40' : ''}>
                    <td>
                      {href ? (
                        <Link href={href} className="font-semibold text-teal underline">
                          {t.title}
                        </Link>
                      ) : (
                        <span className="font-semibold">{t.title}</span>
                      )}
                      <p className="text-xs text-ink-soft">{human(t.kind)}</p>
                    </td>
                    <td>
                      {human(t.owner_role)}
                      {t.escalation_level > 0 && <p className="text-xs font-semibold text-danger">Escalated (level {t.escalation_level})</p>}
                    </td>
                    <td className={t.overdue ? 'font-semibold text-danger' : ''}>{fmtDate(t.due_at)}</td>
                    <td>
                      <StatusChip status={t.status} />
                    </td>
                    <td className="text-right">
                      {t.status === 'open' && canDo(me, 'ex.task.manage') && !SELF_CLOSING.includes(t.kind) && (
                        <button className="btn-ghost" onClick={() => close(t)}>
                          Mark done
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function TasksPage() {
  return (
    <OpsShell title="Tasks">
      <Tasks />
    </OpsShell>
  );
}

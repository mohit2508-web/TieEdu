import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, StatusPill, fmtDate, fmtDateTime } from '@/components/hq/HqShell';
import { HqHome, hqGet, hqPost } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * HQ Home (plan §4.1): what needs me today. Counts, my open tasks, approvals
 * waiting for me, and my alerts. Everything links to the screen that acts on it.
 */

const Tile: React.FC<{ label: string; value: number; tone?: 'warn' | 'ok'; href: string }> = ({ label, value, tone, href }) => (
  <Link
    href={href}
    className="rounded-2xl border border-line bg-[var(--bg-surface)] px-4 py-3 hover:border-signal focus-ring block"
  >
    <p className="text-xs font-bold uppercase tracking-wider text-[--text-muted]">{label}</p>
    <p className={`font-display text-3xl font-bold tabular-nums ${tone === 'warn' && value > 0 ? 'text-danger' : 'text-heading'}`}>{value}</p>
  </Link>
);

const HomeBody: React.FC = () => {
  const { me } = useHq();
  const [data, setData] = useState<HqHome | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await hqGet<HqHome>('/home'));
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const markAllRead = async () => {
    try {
      await hqPost('/alerts/read', { ids: 'all' });
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const now = Date.now();
  const first = (me?.user.name || '').split(' ')[0];

  return (
    <>
      <PageTitle title={first ? `Good to see you, ${first}` : 'Home'} lead="What needs you today. Every task has an owner and a due date; anything that slips is escalated automatically." />
      <ErrorNote message={error} />
      {!data && !error && <Empty>Loading…</Empty>}
      {data && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Tile label="Open tasks" value={data.counts.open} href="/hq/tasks" />
            <Tile label="Overdue" value={data.counts.overdue} tone="warn" href="/hq/tasks" />
            <Tile label="Blocked" value={data.counts.blocked} tone="warn" href="/hq/tasks" />
            <Tile label="Waiting for my approval" value={data.counts.approvals_waiting} tone="warn" href="/hq/approvals" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Panel title="My open tasks" action={<Link href="/hq/tasks" className="text-sm font-bold text-link focus-ring rounded">All tasks</Link>}>
              {data.tasks.length === 0 ? (
                <Empty>Nothing open. New tasks assigned to you appear here.</Empty>
              ) : (
                <ul className="divide-y divide-line">
                  {data.tasks.slice(0, 8).map((t) => {
                    const overdue = !!t.due_at && new Date(t.due_at).getTime() < now;
                    return (
                      <li key={t.task_id} className="py-2.5 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-heading truncate">{t.title}</p>
                          <p className="text-xs text-[--text-muted]">
                            Due {fmtDate(t.due_at)}
                            {t.blocked_reason ? ` · Blocked: ${t.blocked_reason}` : ''}
                          </p>
                        </div>
                        <StatusPill status={overdue ? 'overdue' : t.status} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            <Panel title="Waiting for my approval" action={<Link href="/hq/approvals" className="text-sm font-bold text-link focus-ring rounded">Approvals</Link>}>
              {data.approvals_waiting.length === 0 ? (
                <Empty>No requests are waiting for you.</Empty>
              ) : (
                <ul className="divide-y divide-line">
                  {data.approvals_waiting.slice(0, 6).map((a) => (
                    <li key={a.approval_id} className="py-2.5">
                      <p className="text-sm font-semibold text-heading">{a.summary}</p>
                      <p className="text-xs text-[--text-muted]">
                        {a.kind_label} · from {a.maker_email} · {fmtDateTime(a.created_at)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <Panel
            title="Alerts"
            action={
              data.counts.unread_alerts > 0 ? (
                <button onClick={markAllRead} className="text-sm font-bold text-link focus-ring rounded">
                  Mark all read
                </button>
              ) : null
            }
          >
            {data.alerts.length === 0 ? (
              <Empty>No alerts.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {data.alerts.map((a) => (
                  <li key={a.alert_id} className="py-2.5 flex items-start gap-3">
                    <span
                      aria-hidden
                      className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${a.read_at ? 'bg-line' : a.severity === 'warning' || a.severity === 'critical' ? 'bg-danger' : 'bg-signal'}`}
                    />
                    <div className="min-w-0">
                      <p className={`text-sm ${a.read_at ? 'text-body' : 'font-semibold text-heading'}`}>{a.title}</p>
                      <p className="text-xs text-[--text-muted]">
                        {a.body ? `${a.body} · ` : ''}
                        {fmtDateTime(a.created_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </>
  );
};

export default function HqHomePage() {
  return (
    <HqPage title="Home">
      <HomeBody />
    </HqPage>
  );
}

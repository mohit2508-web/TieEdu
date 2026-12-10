import React, { useState } from 'react';
import { useRouter } from 'next/router';
import { pp } from '@/lib/ppApi';
import { Card, ErrorBox, Loading, PpShell, usePp } from '@/components/pp/PpShell';

interface T {
  id: string; title: string; kind: string; week: number; opens_at: string; closes_at: string;
  state: 'open' | 'upcoming' | 'closed' | 'done' | 'locked'; on_exam_portal: boolean; result: { pct: number; at: string; flagged: boolean } | null;
}

const KIND: Record<string, string> = { diagnostic: 'Diagnostic', quiz: 'Quiz', weekly: 'Weekly mock', mock: 'Full mock', grand: 'Grand mock', interview: 'Interview' };
const when = (s: string) => (s ? new Date(s).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');

/** Tests run on TiEEdu Exam (exam.tieedu.in); Start signs the student in there (plan §16.4). */
export default function PpTest() {
  const router = useRouter();
  const slug = String(router.query.slug || '');
  const base = slug ? `/me/${encodeURIComponent(slug)}` : '';
  const { data, error } = usePp<T[]>(slug ? `${base}/tests` : null);
  const today = usePp<{ sections: any[] }>(slug ? `${base}/today` : null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  const start = async (id: string) => {
    setBusy(id);
    setMsg('');
    try {
      const r = await pp<{ launch_url: string }>(`${base}/tests/${encodeURIComponent(id)}/start`, { method: 'POST' });
      window.location.href = r.launch_url;
    } catch (e: any) {
      setMsg(e?.message || 'Could not start the test.');
      setBusy('');
    }
  };

  const groups: [string, T[]][] = data ? [
    ['Open now', data.filter((t) => t.state === 'open')],
    ['Coming up', data.filter((t) => t.state === 'upcoming')],
    ['Done', data.filter((t) => t.state === 'done')],
    ['Closed', data.filter((t) => t.state === 'closed' || t.state === 'locked')],
  ] : [];

  return (
    <PpShell slug={slug} tab="test" title="Tests" sections={today.data?.sections}>
      {error ? <ErrorBox error={error} /> : !data ? <Loading /> : (
        <div className="space-y-4">
          <div>
            <h1 className="text-xl font-semibold">Tests</h1>
            <p className="text-sm text-slate-500">Tests open on TiEEdu Exam in exam mode: full screen, one sitting, proctored. Keep 3 quiet hours for a mock.</p>
          </div>
          {msg && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200">{msg}</p>}
          {data.length === 0 && <Card><p className="text-sm text-slate-500">No tests scheduled yet.</p></Card>}
          {groups.filter(([, list]) => list.length).map(([title, list]) => (
            <section key={title}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
              <div className="space-y-2">
                {list.map((t) => (
                  <Card key={t.id} className="!p-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{t.title}</p>
                        <p className="text-xs text-slate-500">
                          {KIND[t.kind] || t.kind}{t.week ? ` · Week ${t.week}` : ''}
                          {t.state === 'upcoming' && t.opens_at ? ` · Opens ${when(t.opens_at)}` : ''}
                          {t.state === 'open' && t.closes_at ? ` · Closes ${when(t.closes_at)}` : ''}
                          {t.state === 'locked' ? ' · Part of an add-on' : ''}
                        </p>
                      </div>
                      {t.result ? (
                        <span className="text-right">
                          <span className="block text-2xl font-bold tabular-nums">{t.result.pct}%</span>
                          {t.result.flagged && <span className="text-[11px] text-amber-700">Under review</span>}
                        </span>
                      ) : t.state === 'open' ? (
                        t.on_exam_portal ? (
                          <button disabled={busy === t.id} onClick={() => void start(t.id)} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 dark:bg-white dark:text-slate-900">{busy === t.id ? 'Opening…' : 'Start'}</button>
                        ) : <span className="text-xs text-slate-500">Taken in class</span>
                      ) : null}
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </PpShell>
  );
}

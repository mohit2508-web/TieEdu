import React from 'react';
import { useRouter } from 'next/router';
import { Card, ErrorBox, Loading, PpShell, usePp } from '@/components/pp/PpShell';

interface Track {
  readiness: { score: number | null; band: { key: string; label: string } | null; parts: { key: string; label: string; weight: number; value: number | null }[]; next: { label: string; gain: number } | null };
  bands: { key: string; label: string; min: number }[];
  tier: { key: string; label: string; target: string } | null;
  history: { kind: string; pct: number; at: string }[];
  active_days: string[];
}

const KIND: Record<string, string> = { diagnostic: 'Diagnostic', quiz: 'Quiz', weekly: 'Weekly', mock: 'Mock', grand: 'Grand', interview: 'Interview' };

export default function PpTrack() {
  const router = useRouter();
  const slug = String(router.query.slug || '');
  const base = slug ? `/me/${encodeURIComponent(slug)}` : '';
  const { data, error } = usePp<Track>(slug ? `${base}/track` : null);
  const today = usePp<{ sections: any[] }>(slug ? `${base}/today` : null);

  const days: { d: string; on: boolean }[] = [];
  if (data) {
    const set = new Set(data.active_days);
    const now = new Date();
    for (let k = 27; k >= 0; k--) {
      const d = new Date(now.getTime() + 5.5 * 3600_000 - k * 86_400_000).toISOString().slice(0, 10);
      days.push({ d, on: set.has(d) });
    }
  }
  const tests = data?.history.filter((h) => ['weekly', 'mock', 'grand', 'diagnostic'].includes(h.kind)) || [];
  const bands = [...(data?.bands || [])].sort((a, b) => a.min - b.min);

  return (
    <PpShell slug={slug} tab="track" title="Track" sections={today.data?.sections}>
      {error ? <ErrorBox error={error} /> : !data ? <Loading /> : (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Readiness score</p>
              <p className="mt-1 text-5xl font-bold tabular-nums">{data.readiness.score ?? '—'}</p>
              <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{data.readiness.band?.label || 'After your first mock'}</p>
              {data.tier && <p className="mt-2 text-xs text-slate-500">{data.tier.label} track · target: {data.tier.target}</p>}
            </Card>
            <Card className="md:col-span-2">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Bands</p>
              <div className="relative mt-6 h-3 rounded-full bg-gradient-to-r from-slate-200 via-amber-200 to-emerald-300 dark:from-slate-700 dark:via-amber-800 dark:to-emerald-700">
                {data.readiness.score !== null && (
                  <span className="absolute -top-6 -translate-x-1/2 text-xs font-bold" style={{ left: `${data.readiness.score}%` }}>▼ {data.readiness.score}</span>
                )}
              </div>
              <div className="relative mt-1 h-5 text-[11px] text-slate-500">
                {bands.map((b) => <span key={b.key} className="absolute whitespace-nowrap" style={{ left: `${b.min}%` }}>{b.label}</span>)}
              </div>
              {data.readiness.next && <p className="mt-3 text-sm">Fastest way up: <strong>{data.readiness.next.label}</strong>. Getting it to 100% adds up to {data.readiness.next.gain} points.</p>}
            </Card>
          </div>

          <Card>
            <h2 className="font-semibold">What makes your score</h2>
            <div className="mt-3 space-y-3">
              {data.readiness.parts.map((p) => (
                <div key={p.key}>
                  <div className="flex justify-between text-sm"><span>{p.label} <span className="text-xs text-slate-400">({p.weight}%)</span></span><span className="font-medium tabular-nums">{p.value === null ? 'Not yet' : `${p.value}%`}</span></div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${p.value ?? 0}%` }} /></div>
                </div>
              ))}
            </div>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <h2 className="font-semibold">Mock scores</h2>
              {tests.length === 0 ? <p className="mt-2 text-sm text-slate-500">No mocks yet.</p> : (
                <div className="mt-4 flex h-40 items-end gap-2" role="img" aria-label="Mock scores over time">
                  {tests.slice(-12).map((t, i) => (
                    <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                      <span className="text-[10px] tabular-nums text-slate-500">{t.pct}</span>
                      <div className="w-full max-w-[3rem] rounded-t bg-indigo-500/80" style={{ height: `${Math.max(4, t.pct) * 0.8}%` }} />
                      <span className="text-[10px] text-slate-400">{KIND[t.kind] || t.kind}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card>
              <h2 className="font-semibold">Last 4 weeks</h2>
              <div className="mt-4 grid grid-cols-7 gap-1.5">
                {days.map((d) => <div key={d.d} title={d.d} className={`aspect-square rounded ${d.on ? 'bg-emerald-500' : 'bg-slate-100 dark:bg-slate-800'}`} />)}
              </div>
              <p className="mt-2 text-xs text-slate-500">Green = a day you practised or took a test.</p>
            </Card>
          </div>
        </div>
      )}
    </PpShell>
  );
}

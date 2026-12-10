import React from 'react';
import { useRouter } from 'next/router';
import { Card, ErrorBox, Loading, PpLink, PpShell, usePp } from '@/components/pp/PpShell';

interface Train {
  week: number;
  tier: string;
  weeks: { week: number; open: boolean; total: number; done: number; items: { id: string; kind: string; title: string; minutes: number; done: boolean; score: number | null }[] }[];
}

const KIND: Record<string, { label: string; cls: string }> = {
  lesson: { label: 'Lesson', cls: 'bg-sky-50 text-sky-800 dark:bg-sky-950 dark:text-sky-200' },
  video: { label: 'Video', cls: 'bg-violet-50 text-violet-800 dark:bg-violet-950 dark:text-violet-200' },
  problem: { label: 'Problem', cls: 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200' },
  quiz: { label: 'Quiz', cls: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' },
};

export default function PpTrain() {
  const router = useRouter();
  const slug = String(router.query.slug || '');
  const { data, error } = usePp<Train>(slug ? `/me/${encodeURIComponent(slug)}/train` : null);
  const today = usePp<{ sections: any[] }>(slug ? `/me/${encodeURIComponent(slug)}/today` : null);

  return (
    <PpShell slug={slug} tab="train" title="Train" sections={today.data?.sections}>
      {error ? <ErrorBox error={error} /> : !data ? <Loading /> : (
        <div className="space-y-4">
          <div>
            <h1 className="text-xl font-semibold">Syllabus</h1>
            <p className="text-sm text-slate-500">A new week opens every 7 days. Finish each week in order.</p>
          </div>
          {data.weeks.length === 0 && <Card><p className="text-sm text-slate-500">Content for your track is being added. Check back soon.</p></Card>}
          {data.weeks.map((w) => (
            <Card key={w.week} className={w.open ? '' : 'opacity-70'}>
              <div className="flex items-center gap-3">
                <h2 className="font-semibold">Week {w.week}{w.week === data.week && <span className="ml-2 rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-white dark:bg-white dark:text-slate-900">This week</span>}</h2>
                <span className="ml-auto text-xs text-slate-500">{w.open ? `${w.done}/${w.total} done` : `${w.total} ${w.total === 1 ? 'item' : 'items'} · opens later`}</span>
              </div>
              {w.open && (
                <>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${w.total ? (w.done / w.total) * 100 : 0}%` }} />
                  </div>
                  <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                    {w.items.map((i) => (
                      <li key={i.id}>
                        <PpLink href={`/pp/${slug}/learn/${i.id}`} className="flex items-center gap-3 py-2.5">
                          <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[10px] ${i.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 dark:border-slate-600'}`} aria-label={i.done ? 'Done' : 'Not done'}>{i.done ? '✓' : ''}</span>
                          <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${KIND[i.kind]?.cls || ''}`}>{KIND[i.kind]?.label || i.kind}</span>
                          <span className="min-w-0 flex-1 truncate text-sm">{i.title}</span>
                          {i.score !== null && <span className="text-xs text-slate-500">{i.score}%</span>}
                          {i.minutes > 0 && <span className="hidden text-xs text-slate-400 sm:inline">{i.minutes} min</span>}
                        </PpLink>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Card>
          ))}
        </div>
      )}
    </PpShell>
  );
}

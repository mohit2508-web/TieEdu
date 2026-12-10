import React from 'react';
import { useRouter } from 'next/router';
import { Card, ErrorBox, Loading, PpLink, PpShell, usePp } from '@/components/pp/PpShell';

interface Section { locked: boolean; label: string; items: { id: string; kind: string; title: string; minutes: number; done: boolean; score: number | null }[] }

/** An add-on section such as the Interview Sprint (plan §18.1). */
export default function PpSection() {
  const router = useRouter();
  const slug = String(router.query.slug || '');
  const addon = String(router.query.addon || '');
  const base = slug ? `/me/${encodeURIComponent(slug)}` : '';
  const { data, error } = usePp<Section>(slug && addon ? `${base}/section/${encodeURIComponent(addon)}` : null);
  const today = usePp<{ sections: any[] }>(slug ? `${base}/today` : null);

  return (
    <PpShell slug={slug} tab={`section:${addon}`} title={data?.label || 'Section'} sections={today.data?.sections}>
      {error ? <ErrorBox error={error} /> : !data ? <Loading /> : data.locked ? (
        <Card className="text-center">
          <h1 className="font-semibold">{data.label} is an add-on</h1>
          <p className="mt-1 text-sm text-slate-500">Ask your TPO (college students), or buy it on the TiEEdu programme page.</p>
        </Card>
      ) : (
        <div className="space-y-4">
          <h1 className="text-xl font-semibold">{data.label}</h1>
          <Card>
            {data.items.length === 0 ? <p className="text-sm text-slate-500">Content is being added.</p> : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.items.map((i) => (
                  <li key={i.id}>
                    <PpLink href={`/pp/${slug}/learn/${i.id}`} className="flex items-center gap-3 py-2.5">
                      <span className={`grid h-5 w-5 place-items-center rounded-full border text-[10px] ${i.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300'}`}>{i.done ? '✓' : ''}</span>
                      <span className="min-w-0 flex-1 truncate text-sm">{i.title}</span>
                      <span className="text-xs capitalize text-slate-400">{i.kind}</span>
                    </PpLink>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <PpLink href={`/pp/${slug}/test`} className="inline-block text-sm font-medium text-indigo-700 dark:text-indigo-300">Mock interviews are on the Test tab →</PpLink>
        </div>
      )}
    </PpShell>
  );
}

import React from 'react';
import { useRouter } from 'next/router';
import { Card, ErrorBox, Loading, PpShell, usePp } from '@/components/pp/PpShell';

interface Doubt { id: string; question: string; answer: string; at: string; answered_at: string }

export default function PpDoubts() {
  const router = useRouter();
  const slug = String(router.query.slug || '');
  const { data, error } = usePp<Doubt[]>(slug ? `/me/${encodeURIComponent(slug)}/doubts` : null);
  return (
    <PpShell slug={slug} tab="" title="My doubts">
      {error ? <ErrorBox error={error} /> : !data ? <Loading /> : (
        <div className="space-y-3">
          <h1 className="text-xl font-semibold">My doubts</h1>
          {data.length === 0 && <Card><p className="text-sm text-slate-500">No doubts yet. Ask from the bottom of any lesson or problem.</p></Card>}
          {data.map((d) => (
            <Card key={d.id} className="!p-4">
              <p className="whitespace-pre-wrap text-sm">{d.question}</p>
              <p className="mt-1 text-xs text-slate-400">{new Date(d.at).toLocaleString('en-IN')}</p>
              {d.answered_at ? (
                <div className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm dark:bg-emerald-950/40"><p className="whitespace-pre-wrap">{d.answer}</p></div>
              ) : <p className="mt-2 text-xs font-medium text-amber-700">Waiting for a trainer</p>}
            </Card>
          ))}
        </div>
      )}
    </PpShell>
  );
}

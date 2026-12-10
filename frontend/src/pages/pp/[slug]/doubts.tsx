import React from 'react';
import { useRouter } from 'next/router';
import { Card, ErrorBox, Loading, PageHead, PpShell, usePp } from '@/components/pp/PpShell';

interface Doubt { id: string; question: string; answer: string; at: string; answered_at: string }

function DoubtsBody({ slug }: { slug: string }) {
  const { data, error } = usePp<Doubt[]>(`/me/${encodeURIComponent(slug)}/doubts`);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  return (
    <div className="space-y-4">
      <PageHead eyebrow="A trainer replies within 12 hours" title="My doubts" />
      {data.length === 0 && <Card><p className="text-[15px] text-[#5c6e66]">No doubts yet. Ask from the side of any lesson or problem.</p></Card>}
      {data.map((d) => (
        <Card key={d.id}>
          <p className="whitespace-pre-wrap text-[15px]">{d.question}</p>
          <p className="mt-1 text-xs text-[#8a9a92]">{new Date(d.at).toLocaleString('en-IN')}</p>
          {d.answered_at ? (
            <div className="mt-3 rounded-2xl bg-[#e3efe8] p-4 text-[15px]"><div className="mb-1 text-xs font-extrabold text-[#0e5e45]">TRAINER</div><p className="whitespace-pre-wrap">{d.answer}</p></div>
          ) : <p className="mt-3 inline-block rounded-full bg-[#f6ecc8] px-3 py-1 text-xs font-bold text-[#6b5512]">Waiting for a trainer</p>}
        </Card>
      ))}
    </div>
  );
}

export default function PpDoubts() {
  const router = useRouter();
  const slug = String(router.query.slug || '');
  return (
    <PpShell slug={slug} tab="doubts" title="My doubts">
      {slug && <DoubtsBody slug={slug} />}
    </PpShell>
  );
}

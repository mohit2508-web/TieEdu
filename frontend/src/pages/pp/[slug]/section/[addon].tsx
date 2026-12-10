import React from 'react';
import { useRouter } from 'next/router';
import { ACTION, Card, ErrorBox, KIND, Loading, PageHead, PpLink, PpShell, usePp } from '@/components/pp/PpShell';

interface Section { locked: boolean; label: string; items: { id: string; kind: string; title: string; minutes: number; done: boolean; score: number | null }[] }

/** An add-on section such as the Interview Sprint (plan §18.1). */
function SectionBody({ slug, addon }: { slug: string; addon: string }) {
  const { data, error } = usePp<Section>(`/me/${encodeURIComponent(slug)}/section/${encodeURIComponent(addon)}`);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  if (data.locked) {
    return (
      <Card className="mx-auto mt-6 max-w-xl text-center">
        <div className="text-xs font-extrabold text-[#6b5512]">ADD-ON</div>
        <h1 className="mt-2 text-2xl font-extrabold">{data.label}</h1>
        <p className="mt-2 text-[15px] text-[#5c6e66]">College students: ask your TPO. Others: buy it on the TiEEdu programme page.</p>
      </Card>
    );
  }
  const done = data.items.filter((i) => i.done).length;
  return (
    <div className="space-y-5">
      <PageHead eyebrow="Add-on" title={data.label} right={<span className="rounded-full bg-[#e3efe8] px-3.5 py-2 text-[13px] font-bold text-[#0e5e45]">{done} of {data.items.length} done</span>} />
      {data.items.length === 0 ? <Card><p className="text-sm text-[#5c6e66]">Content is being added.</p></Card> : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.items.map((i) => {
            const k = KIND[i.kind] || KIND.lesson;
            return (
              <PpLink key={i.id} href={`/pp/${slug}/learn/${i.id}`} className={`flex flex-col gap-2.5 rounded-[18px] p-5 transition hover:-translate-y-0.5 ${k.bg}`}>
                <span className={`flex justify-between text-xs font-extrabold uppercase ${k.fg}`}><span>{k.label}{i.minutes ? ` · ${i.minutes} min` : ''}</span>{i.done && <span>Done ✓</span>}</span>
                <span className="text-[17px] font-extrabold leading-snug">{i.title}</span>
                {!i.done && <span className="mt-auto text-sm font-extrabold text-[#0e5e45]">{ACTION[i.kind] || 'Open'}</span>}
              </PpLink>
            );
          })}
        </div>
      )}
      <PpLink href={`/pp/${slug}/test`} className="inline-block text-sm font-bold text-[#0e5e45]">Mock interviews are on the Test tab →</PpLink>
    </div>
  );
}

export default function PpSection() {
  const router = useRouter();
  const slug = String(router.query.slug || '');
  const addon = String(router.query.addon || '');
  return (
    <PpShell slug={slug} tab={`section:${addon}`} title="Interview Sprint">
      {slug && addon && <SectionBody slug={slug} addon={addon} />}
    </PpShell>
  );
}

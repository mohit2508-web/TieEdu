import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { ppStaff } from '@/lib/ppStaffApi';

const MarkdownContent = dynamic(() => import('@/components/blocks/MarkdownContent'), { ssr: false });

/** "Preview as a student" for one library item (plan §17.5): phone and desktop widths side by side. */
export default function PpPreview() {
  const router = useRouter();
  const id = String(router.query.item || '');
  const [item, setItem] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (id) ppStaff(`/admin/items/${encodeURIComponent(id)}`).then(setItem).catch((e) => setError(e.message));
  }, [id]);
  const body = (
    <div className="text-[15.5px] leading-7">
      <h1 className="mb-3 text-2xl font-bold">{item?.title}</h1>
      {item?.body_md && <MarkdownContent>{item.body_md}</MarkdownContent>}
      {item?.kind === 'problem' && <pre className="mt-4 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{item.data?.statement}</pre>}
      {item?.kind === 'quiz' && (item.data?.questions || []).map((q: any, i: number) => <p key={i} className="mt-2 text-sm">{i + 1}. {q.q} <span className="text-[#8a9a92]">({q.options.join(' / ')})</span></p>)}
    </div>
  );
  return (
    <div className="min-h-screen bg-[#eef1ec] p-6">
      <Head><title>Preview · Network Control</title><meta name="robots" content="noindex, nofollow" /></Head>
      {error && <p className="text-red-600">{error}</p>}
      {item && (
        <div className="flex flex-wrap items-start gap-6">
          <div><p className="mb-2 text-xs font-semibold uppercase text-[#5c6e66]">Phone (360 px)</p><div className="w-[360px] overflow-hidden rounded-2xl border bg-white p-4 shadow">{body}</div></div>
          <div className="min-w-0 flex-1"><p className="mb-2 text-xs font-semibold uppercase text-[#5c6e66]">Desktop</p><div className="max-w-3xl rounded-2xl border bg-white p-6 shadow">{body}</div></div>
        </div>
      )}
    </div>
  );
}

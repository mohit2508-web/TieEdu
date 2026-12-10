import React, { useState } from 'react';
import { useRouter } from 'next/router';
import dynamic from 'next/dynamic';
import { pp } from '@/lib/ppApi';
import { Card, ErrorBox, Loading, PpLink, PpShell, usePp } from '@/components/pp/PpShell';
import { ProtectedReader } from '@/components/pp/ProtectedReader';

const MarkdownContent = dynamic(() => import('@/components/blocks/MarkdownContent'), { ssr: false, loading: () => <Loading /> });

interface Item {
  id: string;
  kind: 'lesson' | 'problem' | 'quiz' | 'video';
  title: string;
  minutes: number;
  week: number;
  body_md: string;
  video_url: string;
  data: any;
  done: boolean;
  score: number | null;
  watermark: { name: string; roll: string; code: string; day: string };
}

function embedUrl(url: string): string {
  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{6,})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&modestbranding=1`;
  return url;
}

export default function PpLearn() {
  const router = useRouter();
  const slug = String(router.query.slug || '');
  const id = String(router.query.id || '');
  const base = slug ? `/me/${encodeURIComponent(slug)}` : '';
  const { data, error, reload } = usePp<Item>(slug && id ? `${base}/items/${encodeURIComponent(id)}` : null);
  const [video, setVideo] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [doubt, setDoubt] = useState('');

  const markDone = async (body: any = {}) => {
    setBusy(true);
    setMsg('');
    try {
      const r = await pp<{ score: number | null }>(`${base}/items/${encodeURIComponent(id)}/done`, { body });
      setMsg(r.score !== null ? `You scored ${r.score}%.` : 'Marked as done.');
      reload();
    } catch (e: any) {
      setMsg(e?.message || 'Could not save.');
    } finally {
      setBusy(false);
    }
  };

  const loadVideo = async () => {
    const r = await pp<{ url: string }>(`${base}/video/${encodeURIComponent(id)}`);
    setVideo(r.url ? embedUrl(r.url) : '');
  };

  const sendDoubt = async () => {
    await pp(`${base}/doubts`, { body: { item_id: id, question: doubt } });
    setDoubt('');
    setMsg('Doubt sent. A trainer replies within 12 hours; see "My doubts".');
  };

  return (
    <PpShell slug={slug} tab="train" title={data?.title || 'Lesson'}>
      {error ? <ErrorBox error={error} /> : !data ? <Loading /> : (
        <div className="mx-auto max-w-3xl">
          <PpLink href={`/pp/${slug}/train`} className="text-sm text-slate-500">← Week {data.week}</PpLink>
          <h1 className="mt-2 text-2xl font-bold leading-tight tracking-tight md:text-3xl">{data.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{data.kind[0].toUpperCase() + data.kind.slice(1)}{data.minutes ? ` · ${data.minutes} min` : ''}{data.done ? ' · Done ✓' : ''}</p>

          <ProtectedReader watermark={data.watermark}>
            <Card className="mt-5">
              {data.video_url && (
                <div className="mb-5 overflow-hidden rounded-xl bg-slate-900">
                  {video === null ? (
                    <button onClick={() => void loadVideo()} className="grid aspect-video w-full place-items-center text-sm font-medium text-white">▶ Play video</button>
                  ) : video ? (
                    <iframe src={video} title={data.title} className="aspect-video w-full" allow="encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin" />
                  ) : <p className="p-6 text-sm text-white">Video unavailable.</p>}
                </div>
              )}

              {data.body_md && (
                <div className="text-[15.5px] leading-7">
                  <MarkdownContent>{data.body_md}</MarkdownContent>
                </div>
              )}

              {data.kind === 'problem' && (
                <div className="mt-4 space-y-4">
                  {data.data.statement && <div className="whitespace-pre-wrap text-[15px] leading-7">{data.data.statement}</div>}
                  {Array.isArray(data.data.samples) && data.data.samples.map((s: any, i: number) => (
                    <div key={i} className="grid gap-2 sm:grid-cols-2">
                      <div><p className="mb-1 text-xs font-semibold uppercase text-slate-500">Sample input {i + 1}</p><pre className="overflow-x-auto rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">{s.in}</pre></div>
                      <div><p className="mb-1 text-xs font-semibold uppercase text-slate-500">Sample output {i + 1}</p><pre className="overflow-x-auto rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">{s.out}</pre></div>
                    </div>
                  ))}
                  {Array.isArray(data.data.hints) && data.data.hints.length > 0 && (
                    <div className="space-y-2">
                      {data.data.hints.map((h: string, i: number) => (
                        <details key={i} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                          <summary className="cursor-pointer text-sm font-medium">{['Hint 1: the idea', 'Hint 2: the approach', 'Hint 3: the code plan'][i] || `Hint ${i + 1}`}</summary>
                          <p className="mt-2 whitespace-pre-wrap text-sm">{h}</p>
                        </details>
                      ))}
                    </div>
                  )}
                  {data.data.solution ? (
                    <details className="rounded-lg border border-emerald-200 p-3 dark:border-emerald-900">
                      <summary className="cursor-pointer text-sm font-medium">Editorial</summary>
                      <div className="mt-2 text-sm"><MarkdownContent>{String(data.data.solution)}</MarkdownContent></div>
                    </details>
                  ) : <p className="text-xs text-slate-500">The editorial opens after you mark this problem as attempted.</p>}
                  {data.data.practice_url && <a href={data.data.practice_url} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-medium text-indigo-700 dark:text-indigo-300">Open the code editor →</a>}
                </div>
              )}

              {data.kind === 'quiz' && (
                <div className="mt-2 space-y-5">
                  {(data.data.questions || []).map((x: any, qi: number) => (
                    <fieldset key={qi}>
                      <legend className="mb-2 text-[15px] font-medium">{qi + 1}. {x.q}</legend>
                      <div className="space-y-1.5">
                        {x.options.map((o: string, oi: number) => {
                          const picked = answers[qi] === oi;
                          const right = x.answer !== undefined && x.answer === oi;
                          return (
                            <label key={oi} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${right ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40' : picked ? 'border-slate-900 dark:border-white' : 'border-slate-200 dark:border-slate-700'}`}>
                              <input type="radio" name={`q${qi}`} checked={picked} onChange={() => setAnswers({ ...answers, [qi]: oi })} />
                              {o}
                            </label>
                          );
                        })}
                      </div>
                      {x.why && <p className="mt-1 text-xs text-slate-500">{x.why}</p>}
                    </fieldset>
                  ))}
                </div>
              )}
            </Card>
          </ProtectedReader>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {data.kind === 'quiz' ? (
              <button disabled={busy} onClick={() => void markDone({ answers: (data.data.questions || []).map((_: any, i: number) => answers[i] ?? -1) })} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 dark:bg-white dark:text-slate-900">
                {data.done ? 'Submit again' : 'Submit quiz'}
              </button>
            ) : !data.done && (
              <button disabled={busy} onClick={() => void markDone()} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 dark:bg-white dark:text-slate-900">
                {data.kind === 'problem' ? 'I attempted this' : 'Mark as done'}
              </button>
            )}
            {msg && <span className="text-sm text-slate-600 dark:text-slate-300">{msg}</span>}
          </div>

          <Card className="mt-6">
            <h2 className="text-sm font-semibold">Stuck? Ask a doubt</h2>
            <textarea value={doubt} onChange={(e) => setDoubt(e.target.value)} rows={3} placeholder="Write what you tried and where you are stuck." className="mt-2 w-full rounded-lg border border-slate-300 p-2 text-sm dark:border-slate-700 dark:bg-slate-950" data-allow-copy />
            <button disabled={doubt.trim().length < 5} onClick={() => void sendDoubt()} className="mt-2 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium disabled:opacity-50 dark:border-slate-700">Send doubt</button>
          </Card>
        </div>
      )}
    </PpShell>
  );
}

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import dynamic from 'next/dynamic';
import { pp } from '@/lib/ppApi';
import { ACTION, Card, ErrorBox, KIND, Loading, PpLink, PpShell, usePp } from '@/components/pp/PpShell';
import { ProtectedReader } from '@/components/pp/ProtectedReader';
import s from '@/components/pp/pp.module.css';

const MarkdownContent = dynamic(() => import('@/components/blocks/MarkdownContent'), { ssr: false, loading: () => <Loading /> });

interface Item {
  id: string;
  kind: 'lesson' | 'problem' | 'quiz' | 'video';
  title: string;
  minutes: number;
  week: number;
  week_title: string;
  section: string;
  body_md: string;
  video_url: string;
  data: any;
  done: boolean;
  score: number | null;
  watermark: { name: string; roll: string; code: string; day: string };
  position: { index: number; total: number };
  next: { id: string; kind: string; title: string; minutes: number } | null;
}

function embedUrl(url: string): string {
  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{6,})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&modestbranding=1`;
  return url;
}

/** "## Heading" lines of the lesson, for the outline. */
const headingsOf = (md: string) => md.split('\n').filter((l) => /^##\s+/.test(l)).map((l) => l.replace(/^##\s+/, '').replace(/[*_`]/g, '').replace(/[​‌]/g, '').trim()).slice(0, 12);

function scrollToHeading(text: string) {
  const h = Array.from(document.querySelectorAll('article h2')).find((el) => (el.textContent || '').replace(/[​‌]/g, '').trim() === text);
  h?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function LearnBody({ slug, id }: { slug: string; id: string }) {
  const base = `/me/${encodeURIComponent(slug)}`;
  const { data, error, reload } = usePp<Item>(`${base}/items/${encodeURIComponent(id)}`);
  const [video, setVideo] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [doubt, setDoubt] = useState('');
  const [doubtMsg, setDoubtMsg] = useState('');
  const outline = useMemo(() => headingsOf(data?.body_md || ''), [data?.body_md]);

  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const k = KIND[data.kind] || KIND.lesson;
  const back = data.section ? `/pp/${slug}/section/${data.section}` : `/pp/${slug}/train`;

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
    try {
      await pp(`${base}/doubts`, { body: { item_id: id, question: doubt } });
      setDoubt('');
      setDoubtMsg('Sent. A trainer replies within 12 hours.');
    } catch (e: any) {
      setDoubtMsg(e?.message || 'Could not send.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-[#0e3b2e] px-5 py-3 text-[#e8f2ec]">
        <PpLink href={back} className="flex min-h-[40px] items-center gap-2 text-sm font-semibold">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
          {data.section ? 'Interview Sprint' : `Week ${data.week}`}
        </PpLink>
        <span className="hidden h-6 w-px bg-[#2b5e4d] sm:block" />
        <span className="text-sm text-[#a9c7b9]">{k.label} {data.position.index} of {data.position.total}{data.week_title ? ` · ${data.week_title}` : ''}</span>
        <div className="ml-auto h-1.5 w-full max-w-[220px] rounded-full bg-[#1e5c49] sm:w-48"><div className="h-1.5 rounded-full bg-[#d9c36a]" style={{ width: `${(data.position.index / Math.max(1, data.position.total)) * 100}%` }} /></div>
      </div>

      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        <div className="min-w-0 flex-1">
          <ProtectedReader watermark={data.watermark}>
            <article className={`${s.card} !rounded-[28px] px-6 py-8 sm:px-12 sm:py-11`}>
              <div className="flex flex-wrap gap-2">
                <span className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase ${k.bg} ${k.fg}`}>{k.label}</span>
                {data.minutes > 0 && <span className="rounded-full bg-[#f4f5f1] px-3 py-1 text-xs font-bold text-[#5c6e66]">{data.minutes} min</span>}
                {data.done && <span className="rounded-full bg-[#e3efe8] px-3 py-1 text-xs font-bold text-[#0e5e45]">Done ✓</span>}
              </div>
              <h1 className="mt-4 text-[30px] font-extrabold leading-[1.1] tracking-[-1px] sm:text-[42px]">{data.title}</h1>

              {data.video_url && (
                <div className="mt-6 overflow-hidden rounded-2xl bg-[#0e2a21]">
                  {video === null ? (
                    <button type="button" onClick={() => void loadVideo()} className="grid aspect-video w-full place-items-center text-sm font-bold text-white">▶ Play video</button>
                  ) : video ? (
                    <iframe src={video} title={data.title} className="aspect-video w-full" allow="encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin" />
                  ) : <p className="p-6 text-sm text-white">Video unavailable.</p>}
                </div>
              )}

              {data.body_md && <div className={`mt-6 ${s.prose}`}><MarkdownContent>{data.body_md}</MarkdownContent></div>}

              {data.kind === 'problem' && (
                <div className="mt-6 space-y-4">
                  {data.data.statement && <div className="whitespace-pre-wrap text-[16px] leading-7 text-[#33463e]">{data.data.statement}</div>}
                  {Array.isArray(data.data.samples) && data.data.samples.map((x: any, i: number) => (
                    <div key={i} className="grid gap-3 sm:grid-cols-2">
                      <div><p className="mb-1.5 text-xs font-extrabold uppercase text-[#5c6e66]">Sample input {i + 1}</p><pre className={`${s.mono} overflow-x-auto rounded-xl bg-[#f4f5f1] p-3.5 text-sm`}>{x.in}</pre></div>
                      <div><p className="mb-1.5 text-xs font-extrabold uppercase text-[#5c6e66]">Sample output {i + 1}</p><pre className={`${s.mono} overflow-x-auto rounded-xl bg-[#f4f5f1] p-3.5 text-sm`}>{x.out}</pre></div>
                    </div>
                  ))}
                  {Array.isArray(data.data.hints) && data.data.hints.map((h: string, i: number) => (
                    <details key={i} className="rounded-xl border border-[#e3e8e4] p-4">
                      <summary className="cursor-pointer text-sm font-bold">{['Hint 1: the idea', 'Hint 2: the approach', 'Hint 3: the code plan'][i] || `Hint ${i + 1}`}</summary>
                      <p className="mt-2 whitespace-pre-wrap text-[15px] text-[#33463e]">{h}</p>
                    </details>
                  ))}
                  {data.data.solution ? (
                    <details className="rounded-xl border-2 border-[#cfe3d9] p-4">
                      <summary className="cursor-pointer text-sm font-bold text-[#0e5e45]">Editorial</summary>
                      <div className={`mt-2 ${s.prose}`}><MarkdownContent>{String(data.data.solution)}</MarkdownContent></div>
                    </details>
                  ) : <p className="text-xs text-[#5c6e66]">The editorial opens after you mark this problem as attempted.</p>}
                  {data.data.practice_url && <a href={data.data.practice_url} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-bold text-[#0e5e45]">Open the code editor →</a>}
                </div>
              )}

              {data.kind === 'quiz' && (
                <div className="mt-6 space-y-6">
                  {(data.data.questions || []).map((x: any, qi: number) => (
                    <fieldset key={qi}>
                      <legend className="mb-2.5 text-[16px] font-bold">{qi + 1}. {x.q}</legend>
                      <div className="space-y-2">
                        {x.options.map((o: string, oi: number) => {
                          const picked = answers[qi] === oi;
                          const right = x.answer !== undefined && x.answer === oi;
                          return (
                            <label key={oi} className={`flex min-h-[46px] cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[15px] ${right ? 'border-[#0e5e45] bg-[#e3efe8]' : picked ? 'border-[#10201a] bg-[#f4f5f1]' : 'border-[#e3e8e4]'}`}>
                              <input type="radio" name={`q${qi}`} checked={picked} onChange={() => setAnswers({ ...answers, [qi]: oi })} className="accent-[#0e5e45]" />
                              {o}
                            </label>
                          );
                        })}
                      </div>
                      {x.why && <p className="mt-1.5 text-[13px] text-[#5c6e66]">{x.why}</p>}
                    </fieldset>
                  ))}
                </div>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-[#eef1ed] pt-6">
                {data.kind === 'quiz' ? (
                  <button type="button" disabled={busy} onClick={() => void markDone({ answers: (data.data.questions || []).map((_: any, i: number) => answers[i] ?? -1) })} className="h-12 rounded-[14px] bg-[#0e5e45] px-6 font-bold text-white disabled:opacity-60">
                    {data.done ? 'Submit again' : 'Submit quiz'}
                  </button>
                ) : !data.done ? (
                  <button type="button" disabled={busy} onClick={() => void markDone()} className="h-12 rounded-[14px] bg-[#0e5e45] px-6 font-bold text-white disabled:opacity-60">
                    {data.kind === 'problem' ? 'I attempted this' : 'Mark as done'}
                  </button>
                ) : <span className="text-sm font-bold text-[#0e5e45]">Done ✓</span>}
                {msg && <span className="text-sm text-[#33463e]" role="status">{msg}</span>}
              </div>
            </article>
          </ProtectedReader>
        </div>

        <aside className="flex w-full flex-col gap-4 xl:sticky xl:top-8 xl:w-[320px]">
          {outline.length > 1 && (
            <Card className="!p-5">
              <div className="text-xs font-extrabold text-[#5c6e66]">ON THIS PAGE</div>
              <div className="mt-2.5 flex flex-col gap-1 text-sm">
                {outline.map((h) => (
                  <button key={h} type="button" onClick={() => scrollToHeading(h)} className="rounded-lg px-3 py-2 text-left text-[#33463e] hover:bg-[#e3efe8] hover:text-[#0e5e45]">{h}</button>
                ))}
              </div>
            </Card>
          )}
          <Card className="!p-5">
            <label htmlFor="doubt" className="block text-base font-extrabold">Stuck? Ask a doubt</label>
            <div className="mt-0.5 text-[13px] text-[#5c6e66]">A trainer replies within 12 hours.</div>
            <textarea id="doubt" data-allow-copy rows={4} value={doubt} onChange={(e) => setDoubt(e.target.value)} placeholder="What did you try, and where are you stuck?" className="mt-3 w-full resize-none rounded-xl border border-[#d5ddd8] p-2.5 text-[15px]" />
            <button type="button" disabled={doubt.trim().length < 5} onClick={() => void sendDoubt()} className="mt-2.5 h-11 w-full rounded-xl bg-[#10201a] text-sm font-bold text-white disabled:opacity-50">Send doubt</button>
            {doubtMsg && <p className="mt-2 text-[13px] text-[#33463e]" role="status">{doubtMsg}</p>}
            <PpLink href={`/pp/${slug}/doubts`} className="mt-3 inline-block text-[13px] font-bold text-[#0e5e45]">See my doubts →</PpLink>
          </Card>
          {data.next && (
            <PpLink href={`/pp/${slug}/learn/${data.next.id}`} className={`flex flex-col gap-1.5 rounded-[22px] p-5 ${(KIND[data.next.kind] || KIND.lesson).bg}`}>
              <span className={`text-xs font-extrabold uppercase ${(KIND[data.next.kind] || KIND.lesson).fg}`}>Up next · {(KIND[data.next.kind] || KIND.lesson).label}{data.next.minutes ? ` · ${data.next.minutes} min` : ''}</span>
              <span className="text-[17px] font-extrabold">{data.next.title}</span>
              <span className="text-sm font-bold text-[#0e5e45]">{ACTION[data.next.kind] || 'Open'} →</span>
            </PpLink>
          )}
        </aside>
      </div>
    </div>
  );
}

export default function PpLearn() {
  const router = useRouter();
  const slug = String(router.query.slug || '');
  const id = String(router.query.id || '');
  return (
    <PpShell slug={slug} tab="train" title="Lesson">
      {slug && id && <LearnBody key={id} slug={slug} id={id} />}
    </PpShell>
  );
}

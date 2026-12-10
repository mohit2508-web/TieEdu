import React from 'react';
import { useRouter } from 'next/router';
import { ACTION, Card, ErrorBox, KIND, Loading, PageHead, PpLink, PpShell, fmtDate, usePp } from '@/components/pp/PpShell';

interface Item { id: string; kind: string; title: string; minutes: number; tier: string; summary: string; done: boolean; score: number | null }
interface Week { week: number; title: string; opens_on: string | null; open: boolean; total: number; done: number; items: Item[] }
interface Train { week: number; weeks_total: number; tier: string; weeks: Week[]; done: number; total: number }

const Ring: React.FC<{ pct: number }> = ({ pct }) => (
  <div className="relative h-[54px] w-[54px]">
    <svg width="54" height="54" viewBox="0 0 54 54" aria-hidden="true">
      <circle cx="27" cy="27" r="22" fill="none" stroke="#e7ece8" strokeWidth="6" />
      <circle cx="27" cy="27" r="22" fill="none" stroke="#0e5e45" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(138 * pct) / 100} 138`} transform="rotate(-90 27 27)" />
    </svg>
    <span className="absolute inset-0 grid place-items-center text-[13px] font-extrabold">{pct}%</span>
  </div>
);

function TrainBody({ slug }: { slug: string }) {
  const { data, error } = usePp<Train>(`/me/${encodeURIComponent(slug)}/train`);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const current = data.weeks.find((w) => w.week === data.week && w.open) || [...data.weeks].reverse().find((w) => w.open) || null;
  const past = data.weeks.filter((w) => w.open && w !== current).reverse();
  const later = data.weeks.filter((w) => !w.open);
  const byWeek = new Map(data.weeks.map((w) => [w.week, w]));
  const pct = data.total ? Math.round((data.done / data.total) * 100) : 0;
  const left = current ? current.items.filter((i) => !i.done).reduce((n, i) => n + (i.minutes || 0), 0) : 0;

  return (
    <div className="space-y-5">
      <PageHead
        eyebrow={`${data.weeks_total}-week syllabus · a new week opens every 7 days`}
        title="Train"
        right={
          <div className={`flex items-center gap-3.5 rounded-[18px] bg-white px-[18px] py-3.5 shadow-[0_10px_28px_-18px_rgba(16,32,26,.3)]`}>
            <Ring pct={pct} />
            <div><div className="text-[15px] font-bold">{data.done} of {data.total} done so far</div><div className="text-[13px] text-[#5c6e66]">{data.weeks.filter((w) => w.open).length} weeks open</div></div>
          </div>
        }
      />

      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${data.weeks_total + 1}, minmax(0, 1fr))` }} aria-label="Weeks">
        {Array.from({ length: data.weeks_total + 1 }, (_, w) => {
          const wk = byWeek.get(w);
          const full = wk && wk.open && wk.total > 0 && wk.done === wk.total;
          const cur = current?.week === w;
          return (
            <span key={w} title={wk?.title || ''} className={`rounded-xl py-2.5 text-center text-[12px] font-bold sm:text-[13px] ${cur ? 'bg-[#d9c36a] font-extrabold text-[#10201a]' : full ? 'bg-[#0e5e45] text-white' : wk?.open ? 'bg-[#e3efe8] text-[#0e5e45]' : 'border border-[#e3e8e4] bg-white font-medium text-[#8a9a92]'}`}>
              W{w}{full ? ' ✓' : ''}
            </span>
          );
        })}
      </div>

      {current ? (
        <Card className="!p-6 sm:!p-7">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-[#f6ecc8] px-3 py-1.5 text-xs font-extrabold text-[#6b5512]">{current.week === data.week ? 'THIS WEEK' : `WEEK ${current.week}`}</span>
            <h2 className="text-[20px] font-extrabold sm:text-[22px]">Week {current.week}{current.title ? ` · ${current.title}` : ''}</h2>
            <span className="ml-auto text-sm text-[#5c6e66]">{current.done} of {current.total} done{left ? ` · ${left} min left` : ''}</span>
          </div>
          <div className="mt-4 h-2 rounded-full bg-[#e7ece8]"><div className="h-2 rounded-full bg-[#0e5e45]" style={{ width: `${current.total ? (current.done / current.total) * 100 : 0}%` }} /></div>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {current.items.map((i) => {
              const k = KIND[i.kind] || KIND.lesson;
              const extra = i.tier && i.tier !== '*';
              return (
                <PpLink key={i.id} href={`/pp/${slug}/learn/${i.id}`} className={`flex flex-col gap-2.5 rounded-[18px] p-5 transition hover:-translate-y-0.5 ${extra ? 'border-2 border-dashed border-[#d9c36a] bg-[#eef0ea]' : k.bg}`}>
                  <span className={`flex justify-between gap-2 text-xs font-extrabold uppercase ${k.fg}`}>
                    <span>{extra ? 'Your track · ' : ''}{k.label}{i.minutes ? ` · ${i.minutes} min` : ''}</span>
                    {i.done && <span>{i.score !== null && i.kind === 'quiz' ? `${i.score}%` : 'Done ✓'}</span>}
                  </span>
                  <span className="text-[17px] font-extrabold leading-snug">{i.title}</span>
                  {i.summary && <span className={`text-[13px] ${k.sub}`}>{i.summary}</span>}
                  {!i.done && <span className="mt-auto pt-1 text-sm font-extrabold text-[#0e5e45]">{ACTION[i.kind] || 'Open'}</span>}
                </PpLink>
              );
            })}
          </div>
        </Card>
      ) : (
        <Card><p className="text-[15px] text-[#5c6e66]">{data.week < 0 ? 'Your programme has not started yet.' : 'Content for your track is being added. Check back soon.'}</p></Card>
      )}

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          {past.map((w) => (
            <Card key={w.week}>
              <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-[18px] font-extrabold">Week {w.week}{w.title ? ` · ${w.title}` : ''}</h2><span className={`text-[13px] font-extrabold ${w.done === w.total ? 'text-[#0e5e45]' : 'text-[#6b5512]'}`}>{w.done} of {w.total}{w.done === w.total ? ' ✓' : ''}</span></div>
              <ul className="mt-2 text-sm">
                {w.items.map((i, n) => (
                  <li key={i.id} className={n ? 'border-t border-[#eef1ed]' : ''}>
                    <PpLink href={`/pp/${slug}/learn/${i.id}`} className="flex gap-2.5 py-2.5 hover:text-[#0e5e45]">
                      <span className={`w-4 font-extrabold ${i.done ? 'text-[#0e5e45]' : 'text-[#c2ccc6]'}`}>{i.done ? '✓' : '○'}</span>
                      <span className="min-w-0 flex-1">{i.title}</span>
                      <span className="text-[#8a9a92]">{(KIND[i.kind] || KIND.lesson).label}{i.kind === 'quiz' && i.score !== null ? ` · ${i.score}%` : ''}</span>
                    </PpLink>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
          {past.length === 0 && <Card><p className="text-sm text-[#5c6e66]">Finished weeks will show here.</p></Card>}
        </div>
        <div className="flex flex-col rounded-3xl bg-[#0e3b2e] p-6 text-[#e8f2ec]">
          <div className="flex items-center gap-2.5">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#d9c36a" strokeWidth="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></svg>
            <h2 className="text-[18px] font-extrabold">Coming up</h2>
          </div>
          <div className="mt-4 flex flex-col gap-2.5 text-sm">
            {later.slice(0, 6).map((w) => (
              <div key={w.week} className="flex flex-wrap justify-between gap-2 rounded-xl bg-[#134a3a] px-3.5 py-3">
                <span>Week {w.week}{w.title ? ` · ${w.title}` : ''}</span>
                <span className="text-[#a9c7b9]">{w.opens_on ? `opens ${fmtDate(w.opens_on)}` : 'opens later'} · {w.total} {w.total === 1 ? 'item' : 'items'}</span>
              </div>
            ))}
            {later.length === 0 && <p className="text-[#a9c7b9]">Every week is open.</p>}
          </div>
          <div className="mt-auto pt-4 text-xs text-[#a9c7b9]">Lesson and problem names stay hidden until a week opens.</div>
        </div>
      </section>
    </div>
  );
}

export default function PpTrain() {
  const router = useRouter();
  const slug = String(router.query.slug || '');
  return (
    <PpShell slug={slug} tab="train" title="Train">
      {slug && <TrainBody slug={slug} />}
    </PpShell>
  );
}

import React, { useState } from 'react';
import { useRouter } from 'next/router';
import { pp } from '@/lib/ppApi';
import { Card, ErrorBox, Loading, PageHead, PpShell, closesIn, fmtDate, usePp } from '@/components/pp/PpShell';

interface T {
  id: string; title: string; kind: string; week: number; opens_at: string; closes_at: string; addon: string | null;
  state: 'open' | 'upcoming' | 'closed' | 'done' | 'locked'; on_exam_portal: boolean;
  result: { pct: number; at: string; flagged: boolean; parts: { title: string; state: 'full' | 'partial' | 'none' }[] } | null;
}

const KIND: Record<string, string> = { diagnostic: 'Diagnostic', quiz: 'Quiz', weekly: 'Weekly mock', mock: 'Full mock', grand: 'Grand mock', interview: 'Interview' };
const MOCK = new Set(['weekly', 'mock', 'grand', 'diagnostic']);
const PART = { full: 'bg-[#0e5e45]', partial: 'bg-[#d9c36a]', none: 'bg-[#e7ece8]' };

function partsLabel(parts: { state: string }[]) {
  const full = parts.filter((p) => p.state === 'full').length;
  const partial = parts.filter((p) => p.state === 'partial').length;
  return [full ? `${full} full` : '', partial ? `${partial} partial` : ''].filter(Boolean).join(', ') || 'none solved';
}

function TestBody({ slug }: { slug: string }) {
  const base = `/me/${encodeURIComponent(slug)}`;
  const { data, error } = usePp<T[]>(`${base}/tests`);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;

  const start = async (id: string) => {
    setBusy(id);
    setMsg('');
    try {
      const r = await pp<{ launch_url: string }>(`${base}/tests/${encodeURIComponent(id)}/start`, { method: 'POST' });
      window.location.href = r.launch_url;
    } catch (e: any) {
      setMsg(e?.message || 'Could not start the test.');
      setBusy('');
    }
  };

  const core = data.filter((t) => t.kind !== 'interview');
  const hero = core.find((t) => t.state === 'open') || null;
  const upcoming = core.filter((t) => t.state === 'upcoming').sort((a, b) => (a.opens_at < b.opens_at ? -1 : 1));
  const done = data.filter((t) => t.result).sort((a, b) => (a.result!.at < b.result!.at ? 1 : -1));
  const lastMock = done.find((t) => MOCK.has(t.kind) && t.kind !== 'diagnostic') || done.find((t) => MOCK.has(t.kind));
  const interview = data.filter((t) => t.kind === 'interview');

  return (
    <div className="space-y-5">
      <PageHead eyebrow="Every mock runs on TiEEdu Exam: full screen, one sitting, proctored" title="Test" />
      {msg && <p role="alert" className="rounded-2xl bg-[#fbe9e3] p-4 text-sm text-[#7a2a12]">{msg}</p>}

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {hero ? (
          <div className="flex flex-col gap-6 rounded-[26px] bg-[#0e5e45] p-6 text-white sm:p-8 md:flex-row lg:col-span-2">
            <div className="flex flex-1 flex-col">
              <span className="self-start rounded-full bg-[#d9c36a] px-3 py-1.5 text-xs font-extrabold text-[#10201a]">OPEN NOW</span>
              <h2 className="mt-4 text-[30px] font-extrabold leading-[1.1] sm:text-[34px]">{hero.title}</h2>
              <div className="mt-2 text-base text-[#cfe3d9]">{KIND[hero.kind] || hero.kind}{hero.week ? ` · Week ${hero.week}` : ''}</div>
              <ul className="mt-4 space-y-2 text-sm text-[#e8f2ec]">
                <li className="flex gap-2.5"><span className="font-extrabold text-[#d9c36a]">✓</span>Keep quiet time and a charged laptop ready</li>
                <li className="flex gap-2.5"><span className="font-extrabold text-[#d9c36a]">✓</span>Leaving full screen counts as a warning</li>
                <li className="flex gap-2.5"><span className="font-extrabold text-[#d9c36a]">✓</span>Your result comes back here by itself</li>
              </ul>
              {hero.on_exam_portal ? (
                <button type="button" disabled={busy === hero.id} onClick={() => void start(hero.id)} className="mt-6 flex h-[52px] items-center gap-2.5 self-start rounded-2xl bg-[#d9c36a] px-6 text-base font-extrabold text-[#10201a] disabled:opacity-60">
                  {busy === hero.id ? 'Opening…' : 'Start the test'}
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </button>
              ) : <p className="mt-6 text-sm text-[#cfe3d9]">This test is taken in class.</p>}
            </div>
            <div className="flex flex-col gap-3 md:w-[220px]">
              <div className="rounded-[18px] bg-[#134a3a] p-[18px]"><div className="text-xs text-[#a9c7b9]">Closes</div><div className="mt-1 text-[22px] font-extrabold">{hero.closes_at ? closesIn(hero.closes_at).replace('Closes ', '') || 'soon' : 'Any time'}</div>{hero.closes_at && <div className="text-xs text-[#a9c7b9]">{fmtDate(hero.closes_at, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</div>}</div>
              <div className="rounded-[18px] bg-[#134a3a] p-[18px]"><div className="text-xs text-[#a9c7b9]">Your last mock</div><div className="mt-1 text-[30px] font-extrabold">{lastMock?.result ? `${lastMock.result.pct}%` : '—'}</div><div className="text-xs text-[#a9c7b9]">{lastMock ? 'Beat it to move up' : 'This will be your first'}</div></div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col justify-center rounded-[26px] bg-[#0e5e45] p-8 text-white lg:col-span-2">
            <div className="text-sm text-[#bfe0d1]">No test is open right now</div>
            <div className="mt-2 text-2xl font-extrabold">{upcoming[0] ? `Next: ${upcoming[0].title}` : 'Tests appear here when scheduled'}</div>
            {upcoming[0]?.opens_at && <div className="mt-1 text-[15px] text-[#cfe3d9]">Opens {fmtDate(upcoming[0].opens_at, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}</div>}
          </div>
        )}

        <Card>
          <h2 className="text-lg font-extrabold">Coming up</h2>
          <div className="mt-4 flex flex-col gap-3.5">
            {upcoming.slice(0, 4).map((t) => (
              <div key={t.id} className="flex items-center gap-3.5">
                <div className={`w-[54px] rounded-[14px] py-2 text-center ${t.kind === 'grand' ? 'bg-[#f6ecc8]' : 'bg-[#e3efe8]'}`}>
                  <div className={`text-[11px] font-extrabold uppercase ${t.kind === 'grand' ? 'text-[#6b5512]' : 'text-[#0e5e45]'}`}>{t.opens_at ? fmtDate(t.opens_at, { month: 'short' }) : '—'}</div>
                  <div className="text-xl font-extrabold">{t.opens_at ? new Date(t.opens_at).getDate() : '?'}</div>
                </div>
                <div className="min-w-0"><div className="truncate text-[15px] font-bold">{t.title}</div><div className="text-[13px] text-[#5c6e66]">{KIND[t.kind] || t.kind}{t.opens_at ? ` · ${fmtDate(t.opens_at, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}</div></div>
              </div>
            ))}
            {upcoming.length === 0 && <p className="text-sm text-[#5c6e66]">Nothing else scheduled yet.</p>}
          </div>
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className={interview.length ? 'lg:col-span-2' : 'lg:col-span-3'}>
          <div className="flex items-center justify-between"><h2 className="text-lg font-extrabold">Your results</h2><span className="text-[13px] text-[#5c6e66]">{done.length} {done.length === 1 ? 'test' : 'tests'} taken</span></div>
          {done.length === 0 ? <p className="mt-3 text-sm text-[#5c6e66]">Your scores appear here after each test.</p> : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-sm">
                <thead><tr className="text-left text-xs text-[#5c6e66]"><th className="py-2.5 font-bold">TEST</th><th className="py-2.5 font-bold">DATE</th><th className="py-2.5 font-bold">PROBLEMS</th><th className="py-2.5 text-right font-bold">SCORE</th></tr></thead>
                <tbody>
                  {done.map((t) => (
                    <tr key={t.id} className="border-t border-[#eef1ed]">
                      <td className="py-4 font-bold">{t.title}</td>
                      <td className="whitespace-nowrap py-4 text-[#5c6e66]">{fmtDate(t.result!.at)}</td>
                      <td className="py-4">
                        {t.result!.parts.length ? (
                          <span className="inline-flex items-center gap-2.5">
                            <span className="inline-flex gap-1">{t.result!.parts.map((p, i) => <span key={i} title={`${p.title}: ${p.state}`} className={`h-2 w-[22px] rounded ${PART[p.state]}`} />)}</span>
                            <span className="text-[#5c6e66]">{partsLabel(t.result!.parts)}</span>
                          </span>
                        ) : <span className="text-[#8a9a92]">{KIND[t.kind] || t.kind}</span>}
                      </td>
                      <td className="py-4 text-right"><b className="text-lg">{t.result!.pct}%</b>{t.result!.flagged && <div className="text-[11px] text-[#9a6a00]">Under review</div>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-2 flex flex-wrap gap-4 text-xs text-[#5c6e66]">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#0e5e45]" />Fully solved</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#d9c36a]" />Partial</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#e7ece8]" />Not solved</span>
              </div>
            </div>
          )}
        </Card>

        {interview.length > 0 && (
          <div className="flex flex-col rounded-[26px] bg-[#10201a] p-6 text-white">
            <div className="text-xs font-extrabold text-[#d9c36a]">INTERVIEW SPRINT</div>
            {interview.map((t) => (
              <div key={t.id} className="mt-3">
                <h2 className="text-xl font-extrabold">{t.title}</h2>
                <div className="mt-1 text-sm text-[#cfe3d9]">{t.state === 'locked' ? 'Part of the Interview Sprint add-on. Ask your TPO, or buy it on the programme page.' : t.result ? `Done · ${t.result.pct}%` : 'Technical and HR, with feedback.'}</div>
                {t.state === 'open' && t.on_exam_portal && (
                  <button type="button" disabled={busy === t.id} onClick={() => void start(t.id)} className="mt-4 h-12 w-full rounded-[14px] bg-white font-extrabold text-[#10201a] disabled:opacity-60">{busy === t.id ? 'Opening…' : 'Start'}</button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function PpTest() {
  const router = useRouter();
  const slug = String(router.query.slug || '');
  return (
    <PpShell slug={slug} tab="test" title="Test">
      {slug && <TestBody slug={slug} />}
    </PpShell>
  );
}

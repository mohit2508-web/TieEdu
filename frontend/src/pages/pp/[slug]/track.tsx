import React from 'react';
import { useRouter } from 'next/router';
import { Card, ErrorBox, Loading, PageHead, PpShell, fmtDate, usePp } from '@/components/pp/PpShell';
import { Gauge, PartBars, PracticeDays } from '@/components/pp/PpCharts';

interface Track {
  readiness: { score: number | null; band: { key: string; label: string } | null; parts: { key: string; label: string; weight: number; value: number | null }[]; next: { label: string; gain: number } | null };
  target: { band: string; min: number; points: number | null; mock_pct: number | null } | null;
  rank: { rank: number; total: number; change: number | null } | null;
  bands: { key: string; label: string; min: number }[];
  tier: { key: string; label: string; target: string } | null;
  history: { kind: string; pct: number; at: string }[];
  active_days: string[];
}

const BAND_FILL = ['bg-[#e7ece8]', 'bg-[#f0e2a8]', 'bg-[#8fc9b0]', 'bg-[#0e5e45]', 'bg-[#0b4a37]', 'bg-[#083a2b]'];

function TrackBody({ slug }: { slug: string }) {
  const { data, error } = usePp<Track>(`/me/${encodeURIComponent(slug)}/track`);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const r = data.readiness;
  const bands = [...data.bands].sort((a, b) => a.min - b.min);
  const mocks = data.history.filter((h) => ['diagnostic', 'weekly', 'mock', 'grand'].includes(h.kind)).slice(-8);
  const W = 300;
  const H = 150;
  const pts = mocks.map((m, i) => [mocks.length === 1 ? W / 2 : 10 + (i * (W - 20)) / (mocks.length - 1), H - 10 - (m.pct / 100) * (H - 30)] as const);
  const change = mocks.length >= 2 ? mocks[mocks.length - 1].pct - mocks[0].pct : null;

  return (
    <div className="space-y-5">
      <PageHead eyebrow="Updated after every mock, quiz and practice day" title="Track" />

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="flex flex-col items-center !p-6 sm:!p-7">
          <div className="self-stretch text-sm text-[#5c6e66]">Readiness score</div>
          <Gauge value={r.score} size="lg" />
          <div className="mt-2.5 text-[17px] font-extrabold text-[#0e5e45]">{r.band?.label || 'After your first mock'}</div>
          {data.tier && <div className="mt-1 text-center text-[13px] text-[#5c6e66]">{data.tier.label} track · target: {data.tier.target}</div>}
        </Card>

        <Card className="!p-6 sm:!p-7 lg:col-span-2">
          <h2 className="text-lg font-extrabold">Where you are on the road</h2>
          <div className="relative mt-11">
            <div className="flex gap-1.5">
              {bands.map((b, i) => {
                const next = bands[i + 1]?.min ?? 100;
                return <div key={b.key} className={`h-4 rounded-full ${BAND_FILL[i] || 'bg-[#0e5e45]'}`} style={{ flex: Math.max(1, next - b.min) }} />;
              })}
            </div>
            {r.score !== null && (
              <div className="absolute -top-8 flex -translate-x-1/2 flex-col items-center" style={{ left: `${r.score}%` }}>
                <span className="whitespace-nowrap rounded-lg bg-[#10201a] px-2 py-0.5 text-xs font-extrabold text-white">You · {r.score}</span>
                <span className="h-[30px] w-[3px] bg-[#10201a]" />
              </div>
            )}
            <div className="mt-2.5 flex text-[12px] text-[#5c6e66] sm:text-[13px]">
              {bands.map((b, i) => <span key={b.key} className="min-w-0 truncate" style={{ flex: Math.max(1, (bands[i + 1]?.min ?? 100) - b.min) }}>{b.label} · {b.min}</span>)}
            </div>
          </div>
          <div className="mt-6 flex flex-col gap-3.5 sm:flex-row">
            <div className="flex-1 rounded-2xl bg-[#e3efe8] p-4">
              <div className="text-xs font-extrabold text-[#0e5e45]">NEXT BAND</div>
              <div className="mt-1 text-[20px] font-extrabold">{data.target ? (data.target.points !== null ? `${data.target.points} points to ${data.target.band}` : data.target.band) : 'Top band reached'}</div>
            </div>
            <div className="flex-[2] rounded-2xl bg-[#f6ecc8] p-4">
              <div className="text-xs font-extrabold text-[#6b5512]">FASTEST WAY UP</div>
              <div className="mt-1 text-[15px]">
                {data.target?.mock_pct !== null && data.target?.mock_pct !== undefined
                  ? <>Score <b>{data.target.mock_pct}% or more</b> in your next mock to reach {data.target.band}.</>
                  : r.next ? <><b>{r.next.label}</b> can add up to {r.next.gain} points.</> : 'Keep going: every mock and practice day counts.'}
              </div>
            </div>
          </div>
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <Card>
          <h2 className="mb-4 text-lg font-extrabold">What makes your score</h2>
          <PartBars parts={r.parts} />
        </Card>
        <Card>
          <div className="flex justify-between"><h2 className="text-lg font-extrabold">Mock scores</h2>{change !== null && <span className={`text-[13px] font-extrabold ${change >= 0 ? 'text-[#0e5e45]' : 'text-[#9a3b1c]'}`}>{change >= 0 ? '+' : ''}{change}</span>}</div>
          {mocks.length === 0 ? <p className="mt-3 text-sm text-[#5c6e66]">Your scores appear after your first mock.</p> : (
            <>
              <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="mt-4" role="img" aria-label={`Mock scores: ${mocks.map((m) => m.pct).join(', ')}`}>
                {data.target?.mock_pct != null && <line x1="0" x2={W} y1={H - 10 - (data.target.mock_pct / 100) * (H - 30)} y2={H - 10 - (data.target.mock_pct / 100) * (H - 30)} stroke="#d9c36a" strokeDasharray="4 4" />}
                {pts.length > 1 && <path d={`M${pts[0][0]} ${H} ${pts.map((p) => `L${p[0]} ${p[1]}`).join(' ')} L${pts[pts.length - 1][0]} ${H} Z`} fill="#e3efe8" />}
                {pts.length > 1 && <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="#0e5e45" strokeWidth="3" vectorEffect="non-scaling-stroke" />}
                {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="5" fill="#0e5e45" />)}
              </svg>
              <div className="mt-1.5 flex justify-between text-xs text-[#5c6e66]">
                <span>{mocks[0].kind === 'diagnostic' ? 'Diagnostic' : fmtDate(mocks[0].at)} · {mocks[0].pct}</span>
                {mocks.length > 1 && <span>{fmtDate(mocks[mocks.length - 1].at)} · {mocks[mocks.length - 1].pct}</span>}
              </div>
              {data.target?.mock_pct != null && <div className="mt-1 text-xs text-[#6b5512]">Dashed line: {data.target.mock_pct}% target for the next mock</div>}
            </>
          )}
        </Card>
        <div className="rounded-3xl bg-[#0e3b2e] p-6 text-[#e8f2ec]">
          <div className="flex justify-between"><h2 className="text-lg font-extrabold">Practice days</h2><span className="text-[13px] font-bold text-[#d9c36a]">Last 3 weeks</span></div>
          <PracticeDays days={data.active_days} count={21} dark />
          <div className="mt-3 text-xs text-[#a9c7b9]">Gold outline = today.</div>
        </div>
      </section>

      {data.rank && (
        <Card className="flex flex-wrap items-center gap-x-7 gap-y-3 !py-5">
          <div className="text-[48px] font-extrabold leading-none text-[#0e5e45]">#{data.rank.rank}</div>
          <div className="min-w-0 flex-1"><div className="text-[17px] font-extrabold">Your rank in your batch</div><div className="text-sm text-[#5c6e66]">Out of {data.rank.total} students, by readiness. Other students&apos; names are never shown.</div></div>
          {data.rank.change !== null && data.rank.change !== 0 && (
            <div className={`flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-extrabold ${data.rank.change > 0 ? 'bg-[#e3efe8] text-[#0e5e45]' : 'bg-[#fbe9e3] text-[#9a3b1c]'}`}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path d={data.rank.change > 0 ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'} /></svg>
              {data.rank.change > 0 ? 'Up' : 'Down'} {Math.abs(data.rank.change)} {Math.abs(data.rank.change) === 1 ? 'place' : 'places'} this week
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

export default function PpTrack() {
  const router = useRouter();
  const slug = String(router.query.slug || '');
  return (
    <PpShell slug={slug} tab="track" title="Track">
      {slug && <TrackBody slug={slug} />}
    </PpShell>
  );
}

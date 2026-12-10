import React, { useState } from 'react';
import { useRouter } from 'next/router';
import { pp } from '@/lib/ppApi';
import { ACTION, Card, ErrorBox, KIND, Loading, PpLink, PpShell, closesIn, fmtDate, usePp, usePpShell } from '@/components/pp/PpShell';
import { Gauge, PartBars, PracticeDays, WeekStrip } from '@/components/pp/PpCharts';

interface Today {
  programme: { slug: string; name: string; company: string; disclaimer: string };
  countdown: { label: string; date: string; days: number } | null;
  week: number;
  weeks: number;
  week_title: string;
  tier: { key: string; label: string; target: string; daily_quota: number } | null;
  this_week: { done: number; total: number } | null;
  todo: { id: string; kind: string; title: string; minutes: number; summary?: string }[];
  next_test: { id: string; title: string; kind: string; state: string; opens_at: string; closes_at: string } | null;
  streak: number;
  readiness: { score: number | null; band: { label: string } | null; parts: { key: string; label: string; weight: number; value: number | null }[] };
  target: { band: string; min: number; points: number | null; mock_pct: number | null } | null;
  rank: { rank: number; total: number; change: number | null } | null;
  last_mock: number | null;
  registration: { label: string; date: string; done: boolean } | null;
}

interface TrackLite { history: { kind: string; pct: number; at: string }[]; active_days: string[] }

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function TodayBody({ slug }: { slug: string }) {
  const base = `/me/${encodeURIComponent(slug)}`;
  const { data, error, reload } = usePp<Today>(`${base}/today`);
  const { data: track } = usePp<TrackLite>(`${base}/track`);
  const { me, reloadMe } = usePpShell();
  const [regOpen, setRegOpen] = useState(false);
  const [note, setNote] = useState('');

  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const first = (me?.account.name || '').split(' ')[0];
  const mocks = (track?.history || []).filter((h) => ['diagnostic', 'weekly', 'mock', 'grand'].includes(h.kind));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <div className="text-sm text-[#5c6e66]">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          <h1 className="mt-1 text-[28px] font-extrabold leading-tight tracking-[-0.5px] sm:text-[32px]">{greeting()}, {first || 'there'}</h1>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          {data.tier && <span className="rounded-full bg-[#e3efe8] px-3.5 py-2 text-[13px] font-bold text-[#0e5e45]">{data.tier.label} track</span>}
          <span className="rounded-full bg-[#f6ecc8] px-3.5 py-2 text-[13px] font-bold text-[#6b5512]">{data.streak}-day streak</span>
        </div>
      </header>

      {me && !me.account.terms_accepted_at && (
        <Card className="border-2 border-[#d9c36a]">
          <h2 className="text-lg font-extrabold">Before you start</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px] text-[#33463e]">
            <li>This content is for you only. Sharing your login, screenshots, videos or questions ends your access.</li>
            <li>Every page carries your name and a code, so leaked copies can be traced to the account.</li>
            <li>You can be signed in on at most 2 devices.</li>
          </ul>
          <button type="button" onClick={() => void pp('/auth/accept-terms', { method: 'POST' }).then(reloadMe)} className="mt-4 h-11 rounded-xl bg-[#0e5e45] px-5 text-sm font-bold text-white">I agree</button>
        </Card>
      )}

      <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
        <div className="flex flex-col gap-4 rounded-3xl bg-[#0e5e45] p-6 text-white sm:p-7 md:col-span-2">
          <div className="flex flex-wrap justify-between gap-2 text-sm text-[#bfe0d1]"><span>Countdown</span>{data.countdown && <span>{data.countdown.label} · {fmtDate(data.countdown.date, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}</span>}</div>
          {data.countdown ? (
            <div className="flex items-baseline gap-3"><span className="text-[72px] font-extrabold leading-[0.9] tracking-[-3px] sm:text-[96px]">{Math.max(0, data.countdown.days)}</span><span className="text-lg font-semibold sm:text-xl">days left</span></div>
          ) : <div className="text-3xl font-extrabold">{data.programme.name}</div>}
          <WeekStrip week={data.week} weeks={data.weeks} />
          <div className="flex justify-between text-xs text-[#bfe0d1]"><span>Week 0</span><span>{data.week < 0 ? 'Starts soon' : `You are in week ${data.week}`}</span><span>Week {data.weeks}</span></div>
        </div>

        <Card className="flex flex-col items-center">
          <div className="self-stretch text-sm text-[#5c6e66]">Readiness</div>
          <Gauge value={data.readiness.score} />
          <div className="mt-2 font-bold text-[#0e5e45]">{data.readiness.band?.label || 'After your first mock'}</div>
          {data.target && data.target.points !== null && <div className="mt-1 text-center text-[13px] text-[#5c6e66]">{data.target.points} points to {data.target.band}</div>}
        </Card>

        <Card className="flex flex-col">
          <div className="text-sm text-[#5c6e66]">Rank in your batch</div>
          {data.rank ? (
            <>
              <div className="mt-4 text-[56px] font-extrabold leading-none">#{data.rank.rank}</div>
              <div className="mt-1.5 text-[13px] text-[#5c6e66]">of {data.rank.total} students · names stay private</div>
              {data.rank.change !== null && data.rank.change !== 0 && (
                <div className={`mt-auto flex items-center gap-2 pt-4 text-[13px] font-bold ${data.rank.change > 0 ? 'text-[#0e5e45]' : 'text-[#9a3b1c]'}`}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden="true"><path d={data.rank.change > 0 ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'} /></svg>
                  {data.rank.change > 0 ? 'Up' : 'Down'} {Math.abs(data.rank.change)} {Math.abs(data.rank.change) === 1 ? 'place' : 'places'} this week
                </div>
              )}
            </>
          ) : <div className="mt-4 text-sm text-[#5c6e66]">Your rank appears after your first mock.</div>}
        </Card>
      </section>

      {data.registration && !data.registration.done && (
        <Card className="border-2 border-[#f0c9b8]">
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-extrabold">Register on the official site</p>
              <p className="text-sm text-[#5c6e66]">{data.registration.label}{data.registration.date ? ` on ${fmtDate(data.registration.date)}` : ''}. Without registering you cannot take the exam, however well you prepare.</p>
            </div>
            <button type="button" onClick={() => setRegOpen(!regOpen)} className="h-11 rounded-xl border border-[#cfd8d3] px-4 text-sm font-bold">I have registered</button>
          </div>
          {regOpen && (
            <div className="mt-3 flex gap-2">
              <label className="sr-only" htmlFor="regnote">Registration id</label>
              <input id="regnote" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Registration id or note (optional)" className="h-11 min-w-0 flex-1 rounded-xl border border-[#cfd8d3] px-3 text-[15px]" />
              <button type="button" onClick={() => void pp(`/me/${encodeURIComponent(slug)}/registered`, { body: { note } }).then(reload)} className="h-11 rounded-xl bg-[#0e5e45] px-4 text-sm font-bold text-white">Save</button>
            </div>
          )}
        </Card>
      )}

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[19px] font-bold">Today&apos;s plan</h2>
            {data.this_week && <span className="text-[13px] text-[#5c6e66]">{data.this_week.done} of {data.this_week.total} done this week</span>}
          </div>
          {data.week_title && <div className="mt-1 text-sm text-[#5c6e66]">Week {Math.max(0, data.week)} · {data.week_title}</div>}
          {data.todo.length === 0 ? (
            <p className="mt-4 text-[15px] text-[#5c6e66]">{data.week < 0 ? 'Your programme has not started yet.' : 'All caught up for this week. Revise, or try an extra problem.'}</p>
          ) : (
            <div className={`mt-4 grid grid-cols-1 gap-3.5 ${data.todo.length >= 3 ? 'sm:grid-cols-3' : data.todo.length === 2 ? 'sm:grid-cols-2' : ''}`}>
              {data.todo.slice(0, 3).map((i) => {
                const k = KIND[i.kind] || KIND.lesson;
                return (
                  <PpLink key={i.id} href={`/pp/${slug}/learn/${i.id}`} className={`flex flex-col gap-2 rounded-[18px] p-[18px] transition hover:-translate-y-0.5 ${k.bg}`}>
                    <span className={`text-xs font-bold uppercase ${k.fg}`}>{k.label}{i.minutes ? ` · ${i.minutes} min` : ''}</span>
                    <span className="text-base font-bold leading-snug">{i.title}</span>
                    {i.summary && <span className={`text-[13px] ${k.sub}`}>{i.summary}</span>}
                    <span className="mt-auto pt-1 text-sm font-bold text-[#0e5e45]">{ACTION[i.kind] || 'Open'}</span>
                  </PpLink>
                );
              })}
            </div>
          )}
          <PpLink href={`/pp/${slug}/train`} className="mt-4 inline-block text-sm font-bold text-[#0e5e45]">Full syllabus →</PpLink>
        </Card>

        <div className="flex min-h-[220px] flex-col rounded-3xl bg-[#10201a] p-6 text-white">
          {data.next_test ? (
            <>
              <div className="text-[13px] text-[#a9c7b9]">Next test · {data.next_test.state === 'open' ? 'open now' : 'coming up'}</div>
              <div className="mt-2 text-2xl font-extrabold">{data.next_test.title}</div>
              <div className="mt-3 text-[13px] text-[#a9c7b9]">
                {data.next_test.state === 'open' ? (data.next_test.closes_at ? closesIn(data.next_test.closes_at) : 'Open any time') : data.next_test.opens_at ? `Opens ${fmtDate(data.next_test.opens_at, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}
              </div>
              {data.last_mock !== null && <div className="mt-1 text-[13px] text-[#a9c7b9]">Your last mock: {data.last_mock}%</div>}
              <PpLink href={`/pp/${slug}/test`} className="mt-auto flex h-[50px] items-center justify-center rounded-[14px] bg-[#d9c36a] font-extrabold text-[#10201a]">{data.next_test.state === 'open' ? 'Start the mock' : 'See tests'}</PpLink>
            </>
          ) : (
            <>
              <div className="text-[13px] text-[#a9c7b9]">Next test</div>
              <div className="mt-2 text-lg font-bold">Nothing scheduled yet</div>
            </>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <Card>
          <h2 className="mb-3.5 text-[17px] font-bold">What makes your score</h2>
          <PartBars parts={data.readiness.parts.slice(0, 3)} />
        </Card>
        <Card>
          <h2 className="text-[17px] font-bold">Mock scores</h2>
          {mocks.length === 0 ? <p className="mt-3 text-sm text-[#5c6e66]">No mock taken yet.</p> : (
            <div className="mt-4 flex h-[150px] items-end gap-4" role="img" aria-label={`Mock scores: ${mocks.map((m) => m.pct).join(', ')}`}>
              {mocks.slice(-4).map((m, i, arr) => (
                <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <span className="text-xs font-bold">{m.pct}</span>
                  <div className={`w-full rounded-b rounded-t-[10px] ${i === arr.length - 1 ? 'bg-[#0e5e45]' : 'bg-[#cfe3d9]'}`} style={{ height: `${Math.max(6, m.pct * 0.75)}%` }} />
                  <span className="text-[11px] text-[#5c6e66]">{m.kind === 'diagnostic' ? 'Diagnostic' : fmtDate(m.at)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card>
          <div className="flex justify-between"><h2 className="text-[17px] font-bold">Practice days</h2><span className="text-[13px] text-[#5c6e66]">Last 2 weeks</span></div>
          <PracticeDays days={track?.active_days || []} count={14} />
          <div className="mt-2.5 text-xs text-[#5c6e66]">Gold outline = today. Practise today to keep the streak.</div>
        </Card>
      </section>

      <p className="pt-2 text-center text-[11px] text-[#8a9a92]">{data.programme.disclaimer}</p>
    </div>
  );
}

export default function PpToday() {
  const router = useRouter();
  const slug = String(router.query.slug || '');
  return (
    <PpShell slug={slug} tab="today" title="Today">
      {slug && <TodayBody slug={slug} />}
    </PpShell>
  );
}

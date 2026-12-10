import React, { useState } from 'react';
import { useRouter } from 'next/router';
import { pp } from '@/lib/ppApi';
import { Card, ErrorBox, Loading, PpLink, PpShell, usePp, usePpMe } from '@/components/pp/PpShell';

interface Today {
  programme: { slug: string; name: string; company: string; disclaimer: string };
  countdown: { label: string; date: string; days: number } | null;
  week: number;
  weeks: number;
  tier: { key: string; label: string; target: string; daily_quota: number } | null;
  daily_quota: number;
  this_week: { done: number; total: number } | null;
  todo: { id: string; kind: string; title: string; minutes: number }[];
  next_test: { id: string; title: string; state: string; opens_at: string } | null;
  streak: number;
  readiness: { score: number | null; band: { label: string } | null; next: { label: string; gain: number } | null };
  registration: { label: string; date: string; done: boolean } | null;
  sections: { key: string; label: string; unlocked: boolean }[];
}

const KIND: Record<string, string> = { lesson: 'Lesson', problem: 'Problem', quiz: 'Quiz', video: 'Video' };

export default function PpToday() {
  const router = useRouter();
  const slug = String(router.query.slug || '');
  const { me, reload: reloadMe } = usePpMe();
  const { data, error, reload } = usePp<Today>(slug ? `/me/${encodeURIComponent(slug)}/today` : null);
  const [regOpen, setRegOpen] = useState(false);
  const [note, setNote] = useState('');

  const needsTerms = me && !me.account.terms_accepted_at;

  return (
    <PpShell slug={slug} tab="today" title="Today" sections={data?.sections}>
      {error ? <ErrorBox error={error} /> : !data ? <Loading /> : (
        <div className="space-y-4">
          {needsTerms && (
            <Card className="border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30">
              <h2 className="font-semibold">Before you start</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
                <li>This content is for you only. Sharing your login, screenshots, videos or questions ends your access.</li>
                <li>Every page carries your name and a code, so leaked copies can be traced to the account.</li>
                <li>You can be signed in on at most 2 devices.</li>
              </ul>
              <button onClick={() => void pp('/auth/accept-terms', { method: 'POST' }).then(reloadMe)} className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white dark:bg-white dark:text-slate-900">I agree</button>
            </Card>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            <Card className="md:col-span-2">
              <p className="text-sm text-slate-500">Hi {me?.account.name?.split(' ')[0] || 'there'} 👋</p>
              {data.countdown ? (
                <div className="mt-2 flex items-end gap-3">
                  <span className="text-5xl font-bold tabular-nums tracking-tight">{Math.max(0, data.countdown.days)}</span>
                  <span className="pb-1.5 text-sm text-slate-600 dark:text-slate-300">days to {data.countdown.label}<br /><span className="text-xs text-slate-400">{new Date(data.countdown.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span></span>
                </div>
              ) : <h1 className="mt-1 text-xl font-semibold">{data.programme.name}</h1>}
              <div className="mt-4 flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-slate-100 px-2.5 py-1 dark:bg-slate-800">Week {Math.max(0, data.week)} of {data.weeks}</span>
                {data.tier && <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">{data.tier.label} track · {data.tier.target}</span>}
                <span className="rounded-full bg-orange-50 px-2.5 py-1 text-orange-800 dark:bg-orange-950 dark:text-orange-200">🔥 {data.streak}-day streak</span>
              </div>
            </Card>
            <Card>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Readiness</p>
              {data.readiness.score === null ? (
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Your score appears after your first mock test.</p>
              ) : (
                <>
                  <p className="mt-1 text-4xl font-bold tabular-nums">{data.readiness.score}</p>
                  <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{data.readiness.band?.label}</p>
                </>
              )}
              {data.readiness.next && <p className="mt-2 text-xs text-slate-500">Fastest gain: {data.readiness.next.label} (up to +{data.readiness.next.gain})</p>}
              <PpLink href={`/pp/${slug}/track`} className="mt-3 inline-block text-xs font-medium text-indigo-700 dark:text-indigo-300">See details →</PpLink>
            </Card>
          </div>

          {data.registration && !data.registration.done && (
            <Card className="border-red-200 dark:border-red-900">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">Register for {data.programme.name.replace(/\s\d{4}$/, '')}</p>
                  <p className="text-sm text-slate-500">{data.registration.label}{data.registration.date ? ` on ${new Date(data.registration.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}. Without registering you cannot take the exam, however well you prepare.</p>
                </div>
                <button onClick={() => setRegOpen(!regOpen)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium dark:border-slate-700">I have registered</button>
              </div>
              {regOpen && (
                <div className="mt-3 flex gap-2">
                  <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Registration id or note (optional)" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  <button onClick={() => void pp(`/me/${encodeURIComponent(slug)}/registered`, { body: { note } }).then(reload)} className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white dark:bg-white dark:text-slate-900">Save</button>
                </div>
              )}
            </Card>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            <Card className="md:col-span-2">
              <div className="flex items-baseline justify-between">
                <h2 className="font-semibold">Today&apos;s work</h2>
                {data.this_week && <span className="text-xs text-slate-500">This week: {data.this_week.done}/{data.this_week.total} done</span>}
              </div>
              {data.this_week && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${data.this_week.total ? (data.this_week.done / data.this_week.total) * 100 : 0}%` }} />
                </div>
              )}
              {data.todo.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">{data.week < 0 ? 'Your programme has not started yet.' : 'All caught up for this week. Revise, or try an extra problem.'}</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                  {data.todo.map((i) => (
                    <li key={i.id}>
                      <PpLink href={`/pp/${slug}/learn/${i.id}`} className="flex items-center gap-3 py-2.5">
                        <span className="w-16 shrink-0 text-[11px] font-medium uppercase tracking-wide text-slate-400">{KIND[i.kind] || i.kind}</span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{i.title}</span>
                        {i.minutes > 0 && <span className="text-xs text-slate-400">{i.minutes} min</span>}
                      </PpLink>
                    </li>
                  ))}
                </ul>
              )}
              <PpLink href={`/pp/${slug}/train`} className="mt-3 inline-block text-xs font-medium text-indigo-700 dark:text-indigo-300">Full syllabus →</PpLink>
            </Card>
            <Card>
              <h2 className="font-semibold">Next test</h2>
              {data.next_test ? (
                <>
                  <p className="mt-2 text-sm font-medium">{data.next_test.title}</p>
                  <p className="text-xs text-slate-500">{data.next_test.state === 'open' ? 'Open now' : data.next_test.opens_at ? `Opens ${new Date(data.next_test.opens_at).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : 'Coming soon'}</p>
                  <PpLink href={`/pp/${slug}/test`} className="mt-3 inline-block rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white dark:bg-white dark:text-slate-900">Go to tests</PpLink>
                </>
              ) : <p className="mt-2 text-sm text-slate-500">No test scheduled yet.</p>}
            </Card>
          </div>
          <p className="text-center text-[11px] text-slate-400">{data.programme.disclaimer}</p>
        </div>
      )}
    </PpShell>
  );
}

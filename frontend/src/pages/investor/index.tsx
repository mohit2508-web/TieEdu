import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { InvestorPage, PageHead, Card, Skeleton, useInvestor } from '@/components/investor/InvestorShell';
import { ImpactCard, KpiTile, RevenueChartCard, TodayStrip } from '@/components/investor/Widgets';
import { Funnel } from '@/components/investor/Charts';
import { dateText, inr, num } from '@/lib/investorApi';

/** Overview (INVESTOR_DASHBOARD_PLAN.md §5.1): the whole business on one screen. */

const greeting = () => {
  const h = Number(new Date().toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

const Body: React.FC = () => {
  const { snap: s, me } = useInvestor();
  const first = (s?.viewer.investor?.name || '').split(' ')[0];
  return (
    <>
      <PageHead
        title={first ? `${greeting()}, ${first}` : me?.kind === 'admin' ? 'Business overview' : greeting()}
        lead="Revenue, schools and colleges, reach and learners — counted live from TiEEdu's own records."
      />
      {!s ? (
        <div className="grid gap-4">
          <Skeleton h={56} />
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} h={150} />)}</div>
          <Skeleton h={320} />
        </div>
      ) : (
        <>
          <TodayStrip s={s} />
          <ImpactCard s={s} />
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {s.kpis.map((k) => (
              <KpiTile key={k.key} k={k} masked={!s.viewer.show_amounts} />
            ))}
          </div>

          {s.by_investor && s.by_investor.length > 0 && (
            <Card title="By investor" sub="Only you (the owner) see this table. Use “View as” in the header to see exactly what each investor sees.">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted]">
                      <th className="py-1.5 pr-3">Investor</th>
                      <th className="py-1.5 pr-3 text-right">Deals won</th>
                      <th className="py-1.5 pr-3 text-right">In progress</th>
                      <th className="py-1.5 pr-3 text-right">Revenue (period)</th>
                      <th className="py-1.5 text-right">Link visits</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {s.by_investor.map((i) => (
                      <tr key={i.id} className={i.active ? '' : 'opacity-50'}>
                        <td className="py-2 pr-3 font-semibold text-heading">
                          {i.name}
                          {i.firm && <span className="text-[--text-muted] font-normal"> · {i.firm}</span>}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">{num(i.deals_won)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{num(i.deals_open)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums font-bold">{inr(i.revenue_inr)}</td>
                        <td className="py-2 text-right tabular-nums">{num(i.visits)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <RevenueChartCard s={s} />

          <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
            <Card
              title="Schools & colleges pipeline"
              sub={`${num(s.deals.won)} won · ${num(s.deals.open)} in progress · win rate ${s.deals.win_rate_pct ?? '—'}%`}
              action={
                <Link href="/investor/deals" className="inline-flex items-center gap-1 text-xs font-bold text-link focus-ring rounded">
                  All deals <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              }
            >
              {s.deals.total === 0 ? (
                <p className="py-10 text-center text-sm text-[--text-muted]">No deals recorded yet.</p>
              ) : (
                <Funnel steps={s.deals.funnel.map((f) => ({ label: f.label, count: f.count, value: s.viewer.show_amounts ? inr(f.value_inr) : '' }))} />
              )}
            </Card>
            <Card
              title="Latest from TiEEdu"
              action={
                <Link href="/investor/updates" className="inline-flex items-center gap-1 text-xs font-bold text-link focus-ring rounded">
                  All updates <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              }
            >
              {s.updates.length === 0 ? (
                <p className="py-10 text-center text-sm text-[--text-muted]">Milestones posted by the team will appear here.</p>
              ) : (
                <ol className="relative border-l border-line ml-1.5 space-y-4">
                  {s.updates.map((u) => (
                    <li key={u.id} className="pl-4">
                      <span aria-hidden className="absolute -left-[5px] mt-1.5 w-2.5 h-2.5 rounded-full bg-signal ring-4 ring-[var(--bg-surface)]" />
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[--text-muted]">
                        {u.tag} · {dateText(u.date)}
                      </p>
                      <p className="text-sm font-bold text-heading">{u.title}</p>
                      {u.body && <p className="text-sm text-[--text-muted] line-clamp-2">{u.body}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>
        </>
      )}
    </>
  );
};

export default function InvestorOverviewPage() {
  return (
    <InvestorPage title="Overview">
      <Body />
    </InvestorPage>
  );
}

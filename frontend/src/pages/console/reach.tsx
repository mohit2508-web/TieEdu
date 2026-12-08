import React, { useState } from 'react';
import { Info } from 'lucide-react';
import { InvestorPage, PageHead, Card, Change, Skeleton, TableToggle, useInvestor } from '@/components/investor/InvestorShell';
import { BarList, Legend, LineChart, SERIES_VAR } from '@/components/investor/Charts';
import { dateText, num, pctText } from '@/lib/investorApi';

/** Website reach (plan §5.4): anonymous, consented, count-only. */

const Body: React.FC = () => {
  const { snap: s } = useInvestor();
  const [table, setTable] = useState(false);
  if (!s) return (<><PageHead title="Website reach" /><Skeleton h={420} /></>);
  const r = s.reach;
  const lines = [
    { name: 'Visits', color: SERIES_VAR[0], values: r.series.map((x) => x.visits) },
    { name: 'Visitors', color: SERIES_VAR[1], values: r.series.map((x) => x.visitors) },
  ];
  const tiles = [
    { label: 'Visitors', value: num(r.visitors), change: r.visitors_change_pct },
    { label: 'Visits', value: num(r.visits), change: r.visits_change_pct },
    { label: 'Page views', value: num(r.views), sub: r.pages_per_visit ? `${r.pages_per_visit} pages per visit` : '' },
    { label: 'Visit → sign-up', value: pctText(r.signup_rate_pct), sub: `${num(s.product.signups)} new accounts` },
  ];
  return (
    <>
      <PageHead title="Website reach" lead="How many people find TiEEdu, where they come from and what they read." />
      <div className="flex items-start gap-2 rounded-2xl border border-line bg-[var(--bg-surface)] px-4 py-2.5 text-xs text-[--text-muted]">
        <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
        <p>
          Counted without cookies or personal data, and only for visitors who allowed analytics, so true traffic is higher than shown.
          {s.tracking_since ? ` Counting since ${dateText(s.tracking_since)}.` : ' Counting starts once this version is live.'}
        </p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-3xl border border-line bg-[var(--bg-surface)] p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[--text-muted]">{t.label}</p>
            <p className="font-display text-2xl font-extrabold tabular-nums text-heading mt-1">{t.value}</p>
            {'change' in t ? <Change pct={t.change ?? null} /> : <p className="text-[11px] text-[--text-muted] mt-1">{t.sub}</p>}
          </div>
        ))}
      </div>
      <Card title="Traffic over time" sub="A visit is one browsing session; a visitor is one browser per day." action={<TableToggle open={table} onToggle={() => setTable((t) => !t)} />}>
        <div className="mb-3">
          <Legend items={lines.map((l) => ({ name: l.name, color: l.color, line: true }))} />
        </div>
        {table ? (
          <div className="overflow-x-auto max-h-[300px]">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted]">
                  <th className="py-1.5 pr-3">Period</th>
                  <th className="py-1.5 pr-3 text-right">Visits</th>
                  <th className="py-1.5 pr-3 text-right">Visitors</th>
                  <th className="py-1.5 text-right">Page views</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {r.series.map((x) => (
                  <tr key={x.key}>
                    <td className="py-1.5 pr-3 font-semibold text-heading">{x.label}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{num(x.visits)}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{num(x.visitors)}</td>
                    <td className="py-1.5 text-right tabular-nums">{num(x.views)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : r.views === 0 ? (
          <p className="py-16 text-center text-sm text-[--text-muted]">No visits counted in this period yet.</p>
        ) : (
          <LineChart labels={r.series.map((x) => x.label)} lines={lines} format={(n) => num(n)} title="Visits and visitors over time" />
        )}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Where visits come from">
          <BarList items={r.sources.map((x) => ({ name: x.name, value: x.count, note: r.visits ? pctText(Math.round((x.count / r.visits) * 1000) / 10) : undefined }))} format={(n) => num(n)} empty="No visits yet." />
        </Card>
        <Card title="What people read" sub="Page views by section">
          <BarList items={r.groups.map((x) => ({ name: x.name, value: x.count }))} format={(n) => num(n)} empty="No page views yet." />
        </Card>
      </div>
      <Card title="Email campaigns" sub="All campaigns sent so far">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: 'Emails sent', value: num(r.email.sent) },
            { label: 'Opened', value: num(r.email.opened) },
            { label: 'Open rate', value: pctText(r.email.open_rate_pct) },
            { label: 'Click rate', value: pctText(r.email.click_rate_pct) },
          ].map((x) => (
            <div key={x.label}>
              <p className="text-xs font-bold uppercase tracking-wider text-[--text-muted]">{x.label}</p>
              <p className="font-display text-xl font-extrabold tabular-nums text-heading">{x.value}</p>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
};

export default function InvestorReachPage() {
  return (
    <InvestorPage title="Website reach">
      <Body />
    </InvestorPage>
  );
}

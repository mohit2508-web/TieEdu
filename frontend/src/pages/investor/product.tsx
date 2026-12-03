import React from 'react';
import { InvestorPage, PageHead, Card, Change, Skeleton, useInvestor } from '@/components/investor/InvestorShell';
import { BarList, StackedBars, SERIES_VAR } from '@/components/investor/Charts';
import { num, pctText } from '@/lib/investorApi';

/** Learners (plan §5.5): how many use TiEEdu and how much they learn. Counts only. */

const Body: React.FC = () => {
  const { snap: s } = useInvestor();
  if (!s) return (<><PageHead title="Learners" /><Skeleton h={420} /></>);
  const p = s.product;
  const tiles = [
    { label: 'Learners, all time', value: num(p.learners_total) },
    { label: 'New sign-ups', value: num(p.signups), change: p.signups_change_pct },
    { label: 'Active learners', value: num(p.active), sub: `${num(p.active_30d)} in the last 30 days` },
    { label: 'Course enrolments', value: num(p.enrolments), sub: `${num(p.completions)} completed (${pctText(p.completion_rate_pct)})` },
    { label: 'Tests taken', value: num(p.tests) },
    { label: 'Certificates issued', value: num(p.certificates) },
  ];
  return (
    <>
      <PageHead title="Learners" lead="Student accounts and what they do. Students are counted, never named." />
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-3xl border border-line bg-[var(--bg-surface)] p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[--text-muted]">{t.label}</p>
            <p className="font-display text-[28px] font-extrabold tabular-nums text-heading mt-1">{t.value}</p>
            {'change' in t ? <Change pct={t.change ?? null} /> : t.sub ? <p className="text-[11px] text-[--text-muted] mt-1">{t.sub}</p> : null}
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Card title="New sign-ups" sub="Accounts created per period">
          {p.signup_series.every((x) => x.value === 0) ? (
            <p className="py-16 text-center text-sm text-[--text-muted]">No sign-ups in this period.</p>
          ) : (
            <StackedBars
              labels={p.signup_series.map((x) => x.label)}
              stacks={[{ name: 'Sign-ups', color: SERIES_VAR[0], values: p.signup_series.map((x) => x.value) }]}
              format={(n) => num(n)}
              title="New sign-ups per period"
            />
          )}
        </Card>
        <Card title="Still active, by month joined" sub="Share of each month's sign-ups who signed in or studied in the last 30 days">
          <BarList
            items={p.cohorts.map((c) => ({ name: c.label, value: c.active_pct, note: `${num(c.signups)} joined` }))}
            format={(n) => pctText(n)}
            max={100}
          />
        </Card>
      </div>
    </>
  );
};

export default function InvestorProductPage() {
  return (
    <InvestorPage title="Learners">
      <Body />
    </InvestorPage>
  );
}

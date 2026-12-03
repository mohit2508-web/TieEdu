import React from 'react';
import { InvestorPage, PageHead, Card, Change, Skeleton, useInvestor } from '@/components/investor/InvestorShell';
import { RevenueChartCard, viaLabel } from '@/components/investor/Widgets';
import { BarList } from '@/components/investor/Charts';
import { inr, num, pctText } from '@/lib/investorApi';

/** Revenue (plan §5.2): channels, products, order quality, recent payments without names. */

const Stat: React.FC<{ label: string; value: string; children?: React.ReactNode }> = ({ label, value, children }) => (
  <div className="rounded-3xl border border-line bg-[var(--bg-surface)] p-4">
    <p className="text-xs font-bold uppercase tracking-wider text-[--text-muted]">{label}</p>
    <p className="font-display text-2xl font-extrabold tabular-nums text-heading mt-1">{value}</p>
    {children}
  </div>
);

const Body: React.FC = () => {
  const { snap: s } = useInvestor();
  if (!s) return (<><PageHead title="Revenue" /><Skeleton h={420} /></>);
  const r = s.revenue;
  const show = s.viewer.show_amounts;
  return (
    <>
      <PageHead title="Revenue" lead="Money actually received: learner payments through the gateway (test payments never count) and payments from schools and colleges." />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Total revenue" value={show ? inr(r.total_inr) : 'Hidden'}>
          <Change pct={r.change_pct} />
        </Stat>
        <Stat label="From learners" value={show ? inr(r.b2c_inr) : 'Hidden'}>
          <p className="text-xs text-[--text-muted] mt-1">{num(r.orders)} paid orders</p>
        </Stat>
        <Stat label="From institutions" value={show ? inr(r.b2b_inr) : 'Hidden'}>
          <p className="text-xs text-[--text-muted] mt-1">Schools and colleges</p>
        </Stat>
        <Stat label="Average learner order" value={show ? inr(r.aov_inr, false) : 'Hidden'}>
          <p className="text-xs text-[--text-muted] mt-1">{pctText(r.coupon_share_pct)} used a coupon</p>
        </Stat>
      </div>
      <RevenueChartCard s={s} title="Revenue by channel" />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card title="By product" sub="A discount is shared across the items in an order, so the parts add up to what was paid.">
          <BarList
            items={r.by_product.map((p) => ({ name: p.name, value: p.amount_inr }))}
            format={(n) => (show ? inr(n) : '—')}
            empty="No payments in this period."
          />
        </Card>
        <Card title="Recent payments" sub="Newest first. Learners are never named.">
          {r.recent.length === 0 ? (
            <p className="py-10 text-center text-sm text-[--text-muted]">No payments in this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted]">
                    <th className="py-1.5 pr-3">Date</th>
                    <th className="py-1.5 pr-3">What</th>
                    <th className="py-1.5 pr-3">Source</th>
                    <th className="py-1.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {r.recent.map((p, i) => (
                    <tr key={i}>
                      <td className="py-2 pr-3 whitespace-nowrap text-[--text-muted]">
                        {new Date(p.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      </td>
                      <td className="py-2 pr-3">
                        <span className="font-semibold text-heading">{p.label}</span>
                        <span className="ml-1.5 text-[11px] text-[--text-muted]">{p.channel === 'b2c' ? 'Learner' : 'Institution'}</span>
                      </td>
                      <td className="py-2 pr-3">{viaLabel(p.via)}</td>
                      <td className="py-2 text-right tabular-nums font-bold text-heading">{show ? inr(p.amount_inr, false) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
};

export default function InvestorRevenuePage() {
  return (
    <InvestorPage title="Revenue">
      <Body />
    </InvestorPage>
  );
}

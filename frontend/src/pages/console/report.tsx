import React, { useEffect, useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { InvestorPage, PageHead, Skeleton, useInvestor } from '@/components/investor/InvestorShell';
import { kpiValue, viaLabel } from '@/components/investor/Widgets';
import { Funnel, Legend, SERIES_VAR, StackedBars } from '@/components/investor/Charts';
import { Snapshot, dateText, inr, investorReport, num, pctText } from '@/lib/investorApi';

/**
 * Monthly report (plan §5.7): one print-ready page per month. "Save as PDF"
 * is the browser's own print dialog, so no file is generated on the server.
 * The investor's name runs across the page as a watermark.
 */

const months = () => {
  const out: { key: string; label: string }[] = [];
  const now = new Date(Date.now() + 330 * 60_000);
  for (let i = 0; i < 12; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 15));
    out.push({ key: d.toISOString().slice(0, 7), label: d.toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }) });
  }
  return out;
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="break-inside-avoid">
    <h2 className="font-display text-sm font-extrabold uppercase tracking-[0.14em] text-[--text-muted] mb-2">{title}</h2>
    {children}
  </section>
);

const Sheet: React.FC<{ r: Snapshot; forName: string }> = ({ r, forName }) => {
  const show = r.viewer.show_amounts;
  const idx = r.revenue.unit === 'index';
  return (
    <article className="relative overflow-hidden rounded-3xl border border-line bg-[var(--bg-surface)] p-6 sm:p-10 space-y-7 print:border-0 print:rounded-none print:p-0">
      <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <p className="-rotate-[28deg] whitespace-nowrap font-display text-[44px] font-extrabold text-heading opacity-[0.05] select-none">
          Prepared for {forName} · Confidential
        </p>
      </div>
      <header className="relative flex items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="font-display text-lg font-extrabold text-brand-ink">TiEEdu</p>
          <h1 className="font-display text-3xl font-extrabold text-heading tracking-tight">Administrator report · {r.range.label}</h1>
          <p className="text-sm text-[--text-muted] mt-1">Prepared for {forName} on {dateText(r.generated_at)}. Counted from TiEEdu&apos;s own records; test payments excluded; no student is named.</p>
        </div>
      </header>

      <Section title="Headline numbers">
        <div className="relative grid grid-cols-2 sm:grid-cols-3 gap-3">
          {r.kpis.map((k) => (
            <div key={k.key} className="rounded-2xl border border-line p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[--text-muted]">{k.label}</p>
              <p className="font-display text-2xl font-extrabold tabular-nums text-heading">{k.unit === 'inr' && !show ? 'Hidden' : kpiValue(k)}</p>
              <p className="text-[11px] text-[--text-muted]">{k.change_pct === null ? 'No earlier month to compare' : `${k.change_pct >= 0 ? '▲' : '▼'} ${Math.abs(k.change_pct)}% vs ${r.range.label.includes('to date') ? 'same days last month' : 'previous month'}`}</p>
            </div>
          ))}
        </div>
      </Section>

      {r.impact && (
        <Section title="Through you">
          <p className="relative text-sm text-body">
            {show ? <>Revenue through you: <b>{inr(r.impact.revenue_inr)}</b> ({pctText(r.impact.share_pct)} of the month). </> : <>Share of revenue through you: <b>{pctText(r.impact.share_pct)}</b>. </>}
            Deals won: <b>{num(r.impact.deals_won)}</b>, in progress: <b>{num(r.impact.deals_open)}</b>, students reached: <b>{num(r.impact.students)}</b>, visits via your link: <b>{num(r.impact.visits_via_link)}</b>.
          </p>
        </Section>
      )}

      <Section title="Revenue by day">
        <div className="relative">
          <div className="mb-2">
            <Legend
              items={[
                { name: 'Learners', color: SERIES_VAR[0] },
                { name: 'Schools & colleges', color: SERIES_VAR[1] },
              ]}
            />
          </div>
          <StackedBars
            labels={r.revenue.series.map((x) => x.label)}
            stacks={[
              { name: 'Learners', color: SERIES_VAR[0], values: r.revenue.series.map((x) => x.b2c) },
              { name: 'Schools & colleges', color: SERIES_VAR[1], values: r.revenue.series.map((x) => x.b2b) },
            ]}
            format={(n) => (idx ? `${Math.round(n)}` : inr(n))}
            height={200}
            title="Revenue by day"
          />
        </div>
      </Section>

      <div className="relative grid gap-6 sm:grid-cols-2">
        <Section title="Schools & colleges">
          <Funnel steps={r.deals.funnel.map((f) => ({ label: f.label, count: f.count, value: show ? inr(f.value_inr) : '' }))} />
          <p className="text-xs text-[--text-muted] mt-2">
            {num(r.deals.won_in_range)} won and {num(r.deals.new_in_range)} new this month · win rate {pctText(r.deals.win_rate_pct)}
          </p>
        </Section>
        <Section title="Reach and learners">
          <ul className="text-sm space-y-1.5">
            <li className="flex justify-between"><span>Website visits</span><b className="tabular-nums">{num(r.reach.visits)}</b></li>
            <li className="flex justify-between"><span>Visitors</span><b className="tabular-nums">{num(r.reach.visitors)}</b></li>
            <li className="flex justify-between"><span>Top source</span><b>{r.reach.sources[0]?.name || '—'}</b></li>
            <li className="flex justify-between"><span>New sign-ups</span><b className="tabular-nums">{num(r.product.signups)}</b></li>
            <li className="flex justify-between"><span>Active learners</span><b className="tabular-nums">{num(r.product.active)}</b></li>
            <li className="flex justify-between"><span>Courses completed</span><b className="tabular-nums">{num(r.product.completions)}</b></li>
            <li className="flex justify-between"><span>Certificates issued</span><b className="tabular-nums">{num(r.product.certificates)}</b></li>
          </ul>
        </Section>
      </div>

      {r.deals.rows.filter((d) => d.signed_at && d.signed_at.slice(0, 7) === r.month).length > 0 && (
        <Section title="Signed this month">
          <table className="relative w-full text-sm">
            <tbody className="divide-y divide-line">
              {r.deals.rows
                .filter((d) => d.signed_at && d.signed_at.slice(0, 7) === r.month)
                .map((d) => (
                  <tr key={d.id}>
                    <td className="py-1.5 font-semibold text-heading">{d.name}</td>
                    <td className="py-1.5 text-[--text-muted]">{d.city}</td>
                    <td className="py-1.5 text-right tabular-nums">{d.students ? `${num(d.students)} students` : ''}</td>
                    <td className="py-1.5 text-right tabular-nums font-bold">{show && d.value_inr ? inr(d.value_inr) : ''}</td>
                    <td className="py-1.5 text-right">{viaLabel(d.via)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Section>
      )}

      {r.month_updates && r.month_updates.length > 0 && (
        <Section title="Updates">
          <ul className="relative space-y-2">
            {r.month_updates.map((u) => (
              <li key={u.id} className="text-sm">
                <b className="text-heading">{u.title}</b> <span className="text-[--text-muted]">· {dateText(u.date)}</span>
                {u.body && <p className="text-body">{u.body}</p>}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </article>
  );
};

const Body: React.FC = () => {
  const { me, as } = useInvestor();
  const list = useMemo(months, []);
  const [month, setMonth] = useState(list[0].key);
  const [r, setR] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setR(null);
    setError(null);
    investorReport(month, me?.kind === 'admin' ? as : null)
      .then(setR)
      .catch((e) => setError(e.message));
  }, [month, as, me]);

  const forName = r?.viewer.investor?.name || (me?.kind === 'admin' ? 'TiEEdu (owner copy)' : 'Investor');

  return (
    <>
      <div className="print:hidden">
        <PageHead
          title="Monthly report"
          eyebrow="Administrator"
          lead="One page per month, ready to print or save as PDF."
          right={
            <div className="flex items-center gap-2">
              <select aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)} className="rounded-xl border border-line bg-[var(--bg-surface)] px-3 py-2 text-sm font-semibold focus-ring">
                {list.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
              <button onClick={() => window.print()} disabled={!r} className="btn btn-primary py-2 px-4 text-sm inline-flex items-center gap-1.5 focus-ring">
                <Printer className="w-4 h-4" /> Print / Save as PDF
              </button>
            </div>
          }
        />
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      {!r && !error && <Skeleton h={700} />}
      {r && <Sheet r={r} forName={forName} />}
    </>
  );
};

export default function InvestorReportPage() {
  return (
    <InvestorPage title="Monthly report">
      <Body />
    </InvestorPage>
  );
}

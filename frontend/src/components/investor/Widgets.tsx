import React, { useState } from 'react';
import { Check, Copy, Handshake, Link2, Sparkles } from 'lucide-react';
import { Kpi, Snapshot, inr, num, pctText } from '@/lib/investorApi';
import { Legend, SERIES_VAR, Sparkline, StackedBars } from './Charts';
import { Card, Change, TableToggle } from './InvestorShell';

export const kpiValue = (k: Kpi) => (k.unit === 'inr' ? inr(k.value_inr ?? null) : num(k.value ?? null));

export const KpiTile: React.FC<{ k: Kpi; masked?: boolean }> = ({ k, masked }) => (
  <div className="rounded-3xl border border-line bg-[var(--bg-surface)] p-4 flex flex-col gap-2 min-w-0" title={k.hint}>
    <p className="text-xs font-bold uppercase tracking-wider text-[--text-muted] truncate">{k.label}</p>
    <p className="font-display text-[28px] leading-none font-extrabold tabular-nums text-heading">
      {k.unit === 'inr' && masked ? <span className="text-lg text-[--text-muted]">Hidden</span> : kpiValue(k)}
    </p>
    <Change pct={k.change_pct} />
    <div className="inv-viz mt-auto pt-1">
      <Sparkline values={k.series} label={`${k.label} trend`} />
    </div>
  </div>
);

export const TodayStrip: React.FC<{ s: Snapshot }> = ({ s }) => {
  const items = [
    { label: 'Sign-ups today', value: num(s.today.signups) },
    { label: 'Payments today', value: num(s.today.payments) },
    { label: 'Revenue today', value: s.viewer.show_amounts ? inr(s.today.revenue_inr) : 'Hidden' },
    { label: 'Visits today', value: num(s.today.visits) },
  ];
  return (
    <div className="rounded-3xl border border-line bg-[var(--bg-surface)] px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2">
      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-success">
        <span className="w-2 h-2 rounded-full bg-success animate-pulse" aria-hidden /> Today, live
      </span>
      {items.map((i) => (
        <span key={i.label} className="text-sm text-[--text-muted]">
          {i.label} <span className="font-display font-extrabold text-heading tabular-nums ml-1">{i.value}</span>
        </span>
      ))}
    </div>
  );
};

/** The "because of you" card. Dark ink panel so it reads as the page's headline. */
export const ImpactCard: React.FC<{ s: Snapshot }> = ({ s }) => {
  const im = s.impact;
  const [copied, setCopied] = useState(false);
  if (!im) return null;
  const link = `https://tieedu.in/?ref=${im.investor.ref_code}`;
  const stats = [
    { label: 'Deals won', value: num(im.deals_won) },
    { label: 'Deals in progress', value: num(im.deals_open) },
    { label: 'Students reached', value: num(im.students) },
    { label: 'Visits via your link', value: num(im.visits_via_link) },
  ];
  return (
    <section className="relative overflow-hidden rounded-3xl bg-brand-ink text-white p-6">
      <div aria-hidden className="absolute -right-20 -top-24 w-72 h-72 rounded-full bg-white/5" />
      <div aria-hidden className="absolute right-24 -bottom-28 w-56 h-56 rounded-full bg-white/5" />
      <div className="relative grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-white/70">
            <Sparkles className="w-3.5 h-3.5" /> Your impact · {s.range.label.toLowerCase()}
          </p>
          <p className="mt-2 font-display text-[40px] leading-none font-extrabold tabular-nums">
            {s.viewer.show_amounts ? inr(im.revenue_inr) : pctText(im.share_pct)}
          </p>
          <p className="mt-2 text-sm text-white/80">
            {s.viewer.show_amounts ? (
              <>
                revenue came through you{im.share_pct !== null ? <> — <b className="text-white">{pctText(im.share_pct)}</b> of all revenue</> : null}.
                {' '}All time: <b className="text-white">{inr(im.revenue_all_time_inr)}</b>.
              </>
            ) : (
              <>of all revenue in this period came through you.</>
            )}
          </p>
          {im.revenue_change_pct !== null && (
            <p className="mt-1 text-xs font-bold text-white/70">
              {im.revenue_change_pct >= 0 ? '▲' : '▼'} {Math.abs(im.revenue_change_pct)}% vs previous period
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold">
              <Link2 className="w-3.5 h-3.5" /> {link.replace('https://', '')}
            </span>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                } catch {
                  /* clipboard blocked */
                }
              }}
              className="inline-flex items-center gap-1 rounded-full bg-white text-brand-ink px-3 py-1.5 text-xs font-bold focus-ring print:hidden"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} {copied ? 'Copied' : 'Copy your link'}
            </button>
          </div>
          <p className="mt-2 text-[11px] text-white/60">Share this link: sign-ups and payments that come through it are credited to you.</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {stats.map((x) => (
            <div key={x.label} className="rounded-2xl bg-white/[0.07] border border-white/10 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/60">{x.label}</p>
              <p className="font-display text-2xl font-extrabold tabular-nums mt-1">{x.value}</p>
            </div>
          ))}
          {s.viewer.show_amounts && (
            <div className="col-span-2 rounded-2xl bg-white/[0.07] border border-white/10 p-3 flex items-center gap-3">
              <Handshake className="w-5 h-5 text-white/70 shrink-0" />
              <p className="text-sm text-white/80">
                Deals won worth <b className="text-white">{inr(im.won_value_inr)}</b>, and <b className="text-white">{inr(im.pipeline_inr)}</b> more in the pipeline.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export const RevenueChartCard: React.FC<{ s: Snapshot; title?: string }> = ({ s, title = 'Revenue over time' }) => {
  const [table, setTable] = useState(false);
  const r = s.revenue;
  const idx = r.unit === 'index';
  const fmt = (n: number) => (idx ? `${Math.round(n)}` : inr(n));
  const stacks = [
    { name: 'Learners', color: SERIES_VAR[0], values: r.series.map((x) => x.b2c) },
    { name: 'Schools & colleges', color: SERIES_VAR[1], values: r.series.map((x) => x.b2b) },
  ];
  const line = s.impact ? { name: 'Via you', color: SERIES_VAR[2], values: r.series.map((x) => x.mine) } : undefined;
  const empty = r.series.every((x) => x.b2c + x.b2b === 0);
  return (
    <Card
      title={title}
      sub={idx ? 'Shown as an index: the biggest period = 100.' : `Total ${inr(r.total_inr)} · learners ${inr(r.b2c_inr)} · institutions ${inr(r.b2b_inr)}`}
      action={<TableToggle open={table} onToggle={() => setTable((t) => !t)} />}
    >
      <div className="mb-3">
        <Legend items={[...stacks.map((x) => ({ name: x.name, color: x.color })), ...(line ? [{ name: line.name, color: line.color, line: true }] : [])]} />
      </div>
      {table ? (
        <div className="overflow-x-auto max-h-[300px]">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted]">
                <th className="py-1.5 pr-3">Period</th>
                <th className="py-1.5 pr-3 text-right">Learners</th>
                <th className="py-1.5 pr-3 text-right">Institutions</th>
                {line && <th className="py-1.5 pr-3 text-right">Via you</th>}
                <th className="py-1.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {r.series.map((x) => (
                <tr key={x.key}>
                  <td className="py-1.5 pr-3 font-semibold text-heading">{x.label}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{fmt(x.b2c)}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{fmt(x.b2b)}</td>
                  {line && <td className="py-1.5 pr-3 text-right tabular-nums">{fmt(x.mine)}</td>}
                  <td className="py-1.5 text-right tabular-nums font-bold">{fmt(x.b2c + x.b2b)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : empty ? (
        <p className="py-16 text-center text-sm text-[--text-muted]">No payments in this period yet.</p>
      ) : (
        <StackedBars labels={r.series.map((x) => x.label)} stacks={stacks} line={line} format={fmt} title={`${title}, stacked by channel`} />
      )}
    </Card>
  );
};

export const viaLabel = (via: string | null) =>
  via === 'you' ? (
    <span className="inline-flex items-center rounded-full bg-success-soft text-success px-2 py-0.5 text-[11px] font-bold">Via you</span>
  ) : via === 'another' ? (
    <span className="inline-flex items-center rounded-full bg-surface-hover text-[--text-muted] px-2 py-0.5 text-[11px] font-bold">Another investor</span>
  ) : via ? (
    <span className="inline-flex items-center rounded-full bg-signal-soft text-brand-ink px-2 py-0.5 text-[11px] font-bold">{via}</span>
  ) : (
    <span className="text-[11px] text-[--text-muted]">Direct</span>
  );

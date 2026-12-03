import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { InvestorPage, PageHead, Card, Skeleton, useInvestor } from '@/components/investor/InvestorShell';
import { viaLabel } from '@/components/investor/Widgets';
import { BarList, Funnel } from '@/components/investor/Charts';
import { dateText, inr, num, pctText } from '@/lib/investorApi';

/**
 * Schools & colleges (plan §5.3): the pipeline from first contact to live,
 * every deal with its stage and value, filters, and where deals come from.
 * Deals have no date-range filter: a pipeline is a "now" picture.
 */

const KIND_LABEL: Record<string, string> = { school: 'School', college: 'College', corporate: 'Corporate', other: 'Other' };
const SOURCE_LABEL: Record<string, string> = { ledger: 'Recorded by TiEEdu', hq: 'TiEEdu sales system', school: 'Live on the school platform' };

const STAGE_TONE: Record<string, string> = {
  live: 'bg-success-soft text-success',
  renewal: 'bg-success-soft text-success',
  signed: 'bg-success-soft text-success',
  lost: 'bg-danger-soft text-danger',
};

const Body: React.FC = () => {
  const { snap: s } = useInvestor();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('all');
  const [stage, setStage] = useState('all');
  const [mine, setMine] = useState(false);

  const rows = useMemo(() => {
    if (!s) return [];
    const needle = q.trim().toLowerCase();
    return s.deals.rows.filter(
      (r) =>
        (kind === 'all' || r.kind === kind) &&
        (stage === 'all' || (stage === 'won' ? ['signed', 'live', 'renewal'].includes(r.stage) : stage === 'open' ? !['signed', 'live', 'renewal', 'lost'].includes(r.stage) : r.stage === stage)) &&
        (!mine || r.via === 'you') &&
        (!needle || `${r.name} ${r.city} ${r.state}`.toLowerCase().includes(needle))
    );
  }, [s, q, kind, stage, mine]);

  if (!s) return (<><PageHead title="Schools & colleges" right={<span />} /><Skeleton h={420} /></>);
  const d = s.deals;
  const show = s.viewer.show_amounts;
  const tiles = [
    { label: 'Won', value: num(d.won), sub: `${num(d.won_in_range)} in ${s.range.label.toLowerCase()}` },
    { label: 'In progress', value: num(d.open), sub: `${num(d.new_in_range)} new in ${s.range.label.toLowerCase()}` },
    { label: 'Win rate', value: pctText(d.win_rate_pct), sub: `${num(d.lost)} lost` },
    { label: 'Avg. days to sign', value: d.avg_days_to_close === null ? '—' : num(d.avg_days_to_close), sub: 'First contact → signed' },
    { label: 'Students in won deals', value: num(d.students_won), sub: 'Across schools and colleges' },
    { label: 'Pipeline value', value: show ? inr(d.pipeline_inr) : 'Hidden', sub: show ? `Won: ${inr(d.won_value_inr)} · received ${inr(d.received_inr)}` : 'Amounts hidden for this account' },
  ];

  return (
    <>
      <PageHead
        title="Schools & colleges"
        lead="Every institution deal, from first contact to live. The pipeline is as of today; the period only changes the “new” and “won in” counts."
      />
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-3xl border border-line bg-[var(--bg-surface)] p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[--text-muted]">{t.label}</p>
            <p className="font-display text-2xl font-extrabold tabular-nums text-heading mt-1">{t.value}</p>
            <p className="text-[11px] text-[--text-muted] mt-1">{t.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card title="Pipeline funnel" sub="Each stage counts every deal that reached it, so the funnel only narrows.">
          {d.total === 0 ? (
            <p className="py-10 text-center text-sm text-[--text-muted]">No deals recorded yet.</p>
          ) : (
            <Funnel steps={d.funnel.map((f) => ({ label: f.label, count: f.count, value: show ? inr(f.value_inr) : '' }))} />
          )}
        </Card>
        <div className="grid gap-4">
          <Card title="Top cities">
            <BarList items={d.cities.map((c) => ({ name: c.name, value: c.count }))} format={(n) => num(n)} empty="Cities appear once deals have one." />
          </Card>
          {d.lost_reasons.length > 0 && (
            <Card title="Why deals were lost">
              <BarList items={d.lost_reasons.map((c) => ({ name: c.name, value: c.count }))} format={(n) => num(n)} />
            </Card>
          )}
        </div>
      </div>

      <Card
        title="All deals"
        sub={
          d.hidden_by_scope > 0
            ? `Showing your deals. ${d.hidden_by_scope} other deals are counted in the totals above.`
            : `${num(rows.length)} of ${num(d.rows.length)} shown`
        }
      >
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <label className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[--text-muted]" aria-hidden />
            <span className="sr-only">Search deals</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name or city"
              className="w-full rounded-xl border border-line bg-[var(--bg-surface)] pl-9 pr-3 py-2 text-sm focus-ring"
            />
          </label>
          <select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value)} className="rounded-xl border border-line bg-[var(--bg-surface)] px-3 py-2 text-sm font-semibold focus-ring">
            <option value="all">All types</option>
            {Object.entries(KIND_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select aria-label="Stage" value={stage} onChange={(e) => setStage(e.target.value)} className="rounded-xl border border-line bg-[var(--bg-surface)] px-3 py-2 text-sm font-semibold focus-ring">
            <option value="all">All stages</option>
            <option value="won">Won</option>
            <option value="open">In progress</option>
            {d.funnel.map((f) => (
              <option key={f.stage} value={f.stage}>
                {f.label}
              </option>
            ))}
            <option value="lost">Lost</option>
          </select>
          {s.impact && (
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-heading px-2">
              <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} className="w-4 h-4" />
              Only via me
            </label>
          )}
        </div>
        {rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-[--text-muted]">No deals match.</p>
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-sm min-w-[760px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted]">
                  <th className="py-2 pr-3">Institution</th>
                  <th className="py-2 pr-3">Stage</th>
                  <th className="py-2 pr-3 text-right">Students</th>
                  <th className="py-2 pr-3 text-right">Deal value</th>
                  <th className="py-2 pr-3 text-right">Received</th>
                  <th className="py-2 pr-3">Signed</th>
                  <th className="py-2">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-heading">{r.name}</p>
                      <p className="text-[11px] text-[--text-muted]">
                        {KIND_LABEL[r.kind]}
                        {r.city ? ` · ${r.city}` : ''}
                        {r.state ? `, ${r.state}` : ''} · <span title={SOURCE_LABEL[r.source]}>{SOURCE_LABEL[r.source]}</span>
                      </p>
                      {r.note && <p className="text-[11px] text-[--text-muted] italic mt-0.5">Owner note: {r.note}</p>}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${STAGE_TONE[r.stage] || 'bg-signal-soft text-brand-ink'}`}>{r.stage_label}</span>
                      {r.lost_reason && <p className="text-[11px] text-[--text-muted] mt-0.5">{r.lost_reason}</p>}
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{r.students ? num(r.students) : '—'}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums font-bold text-heading">{show ? (r.value_inr ? inr(r.value_inr) : '—') : '—'}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{show ? (r.received_inr ? inr(r.received_inr) : '—') : '—'}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-[--text-muted]">{r.signed_at ? dateText(r.signed_at) : '—'}</td>
                    <td className="py-2.5">{viaLabel(r.via)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
};

export default function InvestorDealsPage() {
  return (
    <InvestorPage title="Schools & colleges">
      <Body />
    </InvestorPage>
  );
}

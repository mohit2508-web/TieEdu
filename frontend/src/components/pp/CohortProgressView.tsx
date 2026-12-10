import React, { useEffect, useMemo, useState } from 'react';
import { ppStaff, ppStaffImage } from '@/lib/ppStaffApi';

/**
 * One batch's progress (plan §6): countdown, band funnel, tiers, needs-attention
 * list and the student table. Shared by the college TPO page and Network Control.
 * The TPO sees scores and alerts, never students' code (D8).
 */
interface Progress {
  cohort: { id: string; name: string; starts_on: string; ends_on: string; seats: number; status: string; addons: string[]; addon_scope: string; target: any };
  programme: { name: string; company: string; weeks: number; tiers: { key: string; label: string }[] };
  week: number;
  countdown: { label: string; date: string; days: number } | null;
  totals: { students: number; scored: number; avg: number | null; registered: number; attention: number; last_mock_turnout: number | null };
  bands: { key: string; label: string; min: number; count: number }[];
  tiers: { key: string; label: string; count: number }[];
  students: { account_id: string; photo_v: string | null; name: string; email: string; roll_no: string; branch: string; tier: string; score: number | null; band: { label: string } | null; last_active: string | null; registered: boolean; alerts: string[] }[];
}

/** Student photo for staff (fetched with the staff login, only when the student has one). */
const StaffPhoto: React.FC<{ base: string; id: string; v: string | null; name: string }> = ({ base, id, v, name }) => {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    if (v) void ppStaffImage(`${base}/${encodeURIComponent(id)}?v=${encodeURIComponent(v)}`).then((x) => { u = x; setUrl(x); });
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [base, id, v]);
  const initials = name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
  // eslint-disable-next-line @next/next/no-img-element -- private blob URL
  return url ? <img src={url} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" /> : <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#e3efe8] text-[11px] font-bold text-[#5c6e66]">{initials}</span>;
};

const card = 'rounded-[22px] bg-white p-5 shadow-[0_1px_2px_rgba(16,32,26,.06),0_12px_32px_-18px_rgba(16,32,26,.2)] dark:bg-[#12201a]';
const BAND_COLORS = ['bg-[#0e5e45]', 'bg-[#5aa886]', 'bg-[#d9c36a]', 'bg-[#cfd8d3]'];

export const CohortProgressView: React.FC<{ path: string; addonPath?: string }> = ({ path, addonPath }) => {
  // The same login that reads the batch reads its photos: TPO → /tpo/photo, TiEEdu → /admin/photo.
  const photoBase = path.startsWith('/admin/') ? '/admin/photo' : '/tpo/photo';
  const [data, setData] = useState<Progress | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');
  const [only, setOnly] = useState<'all' | 'attention' | 'unregistered'>('all');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState('');
  const load = () => ppStaff<Progress>(path).then(setData).catch((e) => setError(e.message));
  useEffect(() => {
    void load();
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => {
    const s = filter.toLowerCase();
    return (data?.students || [])
      .filter((r) => !s || r.name.toLowerCase().includes(s) || r.roll_no.toLowerCase().includes(s) || r.branch.toLowerCase().includes(s))
      .filter((r) => only === 'all' || (only === 'attention' ? r.alerts.length > 0 : !r.registered))
      .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  }, [data, filter, only]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!data) return <p className="text-sm text-[#5c6e66]">Loading…</p>;
  const t = data.totals;
  const bandsDesc = [...data.bands].sort((a, b) => b.min - a.min);
  const canGrant = !!addonPath && data.cohort.addons.includes('interview');

  const grant = async () => {
    try {
      const r = await ppStaff<{ granted: number }>(addonPath!, { body: { account_ids: [...picked], addon: 'interview' } });
      setMsg(`Interview Sprint opened for ${r.granted} students.`);
      setPicked(new Set());
    } catch (e: any) { setMsg(e.message); }
  };

  const exportCsv = () => {
    const head = ['Name', 'Roll', 'Branch', 'Tier', 'Score', 'Band', 'Registered', 'Last active', 'Needs attention'];
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [head, ...rows.map((r) => [r.name, r.roll_no, r.branch, r.tier, r.score ?? '', r.band?.label ?? '', r.registered ? 'yes' : 'no', r.last_active ?? '', r.alerts.join('; ')])].map((l) => l.map(esc).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `${data.cohort.name.replace(/[^a-z0-9]+/gi, '-')}-readiness.csv`;
    a.click();
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <div className={card}><p className="text-xs text-[#5c6e66]">{data.countdown ? `Days to ${data.countdown.label}` : 'Week'}</p><p className="text-3xl font-bold tabular-nums">{data.countdown ? Math.max(0, data.countdown.days) : Math.max(0, data.week)}</p><p className="text-xs text-[#5c6e66]">Week {Math.max(0, data.week)} of {data.programme.weeks}</p></div>
        <div className={card}><p className="text-xs text-[#5c6e66]">Students</p><p className="text-3xl font-bold tabular-nums">{t.students}</p><p className="text-xs text-[#5c6e66]">{data.cohort.seats ? `${data.cohort.seats} seats` : ''}</p></div>
        <div className={card}><p className="text-xs text-[#5c6e66]">Average readiness</p><p className="text-3xl font-bold tabular-nums">{t.avg ?? '—'}</p><p className="text-xs text-[#5c6e66]">{t.scored} scored</p></div>
        <div className={card}><p className="text-xs text-[#5c6e66]">Registered for the exam</p><p className="text-3xl font-bold tabular-nums">{t.students ? Math.round((t.registered / t.students) * 100) : 0}%</p><p className="text-xs text-[#5c6e66]">{t.registered} of {t.students}</p></div>
        <div className={card}><p className="text-xs text-[#5c6e66]">Last mock turnout</p><p className="text-3xl font-bold tabular-nums">{t.last_mock_turnout === null ? '—' : `${t.last_mock_turnout}%`}</p><p className="text-xs text-[#5c6e66]">{t.attention} need attention</p></div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <div className={`${card} md:col-span-2`}>
          <h3 className="text-sm font-semibold">Readiness bands</h3>
          <div className="mt-3 flex h-8 overflow-hidden rounded-lg bg-[#eef1ec] dark:bg-[#172a22]" role="img" aria-label="Students per band">
            {bandsDesc.map((b, i) => b.count > 0 && (
              <div key={b.key} className={`${BAND_COLORS[i] || 'bg-slate-400'} grid place-items-center text-xs font-semibold text-white`} style={{ width: `${(b.count / Math.max(1, t.students)) * 100}%` }}>{b.count}</div>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-xs">
            {bandsDesc.map((b, i) => <span key={b.key} className="flex items-center gap-1"><span className={`h-2.5 w-2.5 rounded-sm ${BAND_COLORS[i] || 'bg-slate-400'}`} />{b.label}: {b.count}</span>)}
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#eef1ec] dark:bg-[#172a22]" />No mock yet: {t.students - t.scored}</span>
          </div>
        </div>
        <div className={card}>
          <h3 className="text-sm font-semibold">Tracks</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {data.tiers.map((x) => <li key={x.key} className="flex justify-between"><span>{x.label}</span><span className="tabular-nums">{x.count}</span></li>)}
            <li className="flex justify-between text-[#5c6e66]"><span>Not yet tested</span><span className="tabular-nums">{t.students - data.tiers.reduce((n, x) => n + x.count, 0)}</span></li>
          </ul>
        </div>
      </div>

      <div className={card}>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-auto text-sm font-semibold">Students</h3>
          <input className="rounded-lg border border-[#cfd8d3] px-2.5 py-1.5 text-sm dark:border-[#23362d] dark:bg-slate-950" placeholder="Search name, roll, branch" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <select className="rounded-lg border border-[#cfd8d3] px-2 py-1.5 text-sm dark:border-[#23362d] dark:bg-slate-950" value={only} onChange={(e) => setOnly(e.target.value as any)}>
            <option value="all">All</option><option value="attention">Needs attention</option><option value="unregistered">Not registered</option>
          </select>
          <button className="rounded-lg border border-[#cfd8d3] px-3 py-1.5 text-sm dark:border-[#23362d]" onClick={exportCsv}>Export CSV</button>
          {canGrant && <button disabled={!picked.size} className="min-h-[40px] rounded-xl bg-[#0e5e45] px-4 py-2 text-sm font-bold text-white disabled:opacity-50" onClick={() => void grant()}>Open Interview Sprint ({picked.size})</button>}
        </div>
        {msg && <p className="mt-2 text-sm">{msg}</p>}
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-[#5c6e66]">
                {canGrant && <th className="px-2 py-1.5" />}<th className="px-2 py-1.5">Student</th><th className="px-2 py-1.5">Branch</th><th className="px-2 py-1.5">Track</th><th className="px-2 py-1.5">Score</th><th className="px-2 py-1.5">Band</th><th className="px-2 py-1.5">Registered</th><th className="px-2 py-1.5">Last active</th><th className="px-2 py-1.5">Attention</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.account_id} className="border-t border-[#eef1ed] dark:border-[#23362d]">
                  {canGrant && <td className="px-2 py-1.5"><input type="checkbox" aria-label={`Select ${r.name}`} checked={picked.has(r.account_id)} onChange={(e) => { const n = new Set(picked); if (e.target.checked) n.add(r.account_id); else n.delete(r.account_id); setPicked(n); }} /></td>}
                  <td className="px-2 py-1.5"><span className="flex items-center gap-2.5"><StaffPhoto base={photoBase} id={r.account_id} v={r.photo_v} name={r.name} /><span><span className="font-medium">{r.name}</span><br /><span className="text-xs text-[#5c6e66]">{r.roll_no}</span></span></span></td>
                  <td className="px-2 py-1.5">{r.branch}</td>
                  <td className="px-2 py-1.5">{data.programme.tiers.find((x) => x.key === r.tier)?.label || '—'}</td>
                  <td className="px-2 py-1.5 font-semibold tabular-nums">{r.score ?? '—'}</td>
                  <td className="px-2 py-1.5">{r.band?.label || '—'}</td>
                  <td className="px-2 py-1.5">{r.registered ? 'Yes' : <span className="text-red-600">No</span>}</td>
                  <td className="px-2 py-1.5 text-xs">{r.last_active || 'never'}</td>
                  <td className="px-2 py-1.5 text-xs text-[#9a6f0c]">{r.alerts.join(' · ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

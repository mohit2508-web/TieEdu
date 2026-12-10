import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import { RequirePlacement } from '@/components/placement/RequirePlacement';
import { TpoShell } from '@/components/tpo/TpoShell';
import { CohortProgressView } from '@/components/pp/CohortProgressView';
import { inviteLink, ppStaff, rupees } from '@/lib/ppStaffApi';

/**
 * TiEEdu Network Control (HACKWITHINFY_CAMPUS_PLAN.md §7, §17.3, §17.4, §18, §19):
 * every programme, college batch, price, sale, lead and security flag in one
 * place. TiEEdu super admins only (the API refuses everyone else).
 */

const TABS = ['Overview', 'Programmes', 'Batches', 'Content', 'Tests', 'Pricing', 'Sales', 'Leads', 'Security', 'Doubts'] as const;
type Tab = (typeof TABS)[number];

const box = 'rounded-[22px] bg-white p-5 shadow-[0_1px_2px_rgba(16,32,26,.06),0_12px_32px_-18px_rgba(16,32,26,.2)] dark:bg-[#12201a]';
const btn = 'min-h-[40px] rounded-xl bg-[#0e5e45] px-4 py-2 text-sm font-bold text-white disabled:opacity-50';
const btn2 = 'min-h-[40px] rounded-xl border border-[#cfd8d3] bg-white px-3.5 py-2 text-sm font-semibold text-[#10201a] hover:border-[#0e5e45] dark:bg-transparent dark:text-[#e8f2ec]';
const inp = 'min-h-[40px] rounded-xl border border-[#cfd8d3] bg-white px-3 py-2 text-sm focus:border-[#0e5e45] focus:outline-none dark:bg-[#0b1511]';
const th = 'bg-[#e3efe8] px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[#0e5e45] first:rounded-l-xl last:rounded-r-xl';
const td = 'px-3 py-2.5 text-sm';

function useLoad<T>(path: string | null, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    if (!path) return;
    ppStaff<T>(path).then(setData).catch((e) => setError(e.message));
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, error, reload: load };
}

function Msg({ text }: { text: string }) {
  return text ? <p className="text-sm text-[#5c6e66] dark:text-slate-300" role="status">{text}</p> : null;
}

// ---------------------------------------------------------------------------

function Overview() {
  const { data, error } = useLoad<any>('/admin/overview');
  if (error) return <p className="text-red-600">{error}</p>;
  if (!data) return <p>Loading…</p>;
  const tiles = [
    ['Active colleges', data.active_colleges],
    ['Students (prep accounts)', data.students],
    ['College fees (contracted)', rupees(data.college_fees_paise)],
    ['College fees received', rupees(data.college_paid_paise)],
    ['Individual purchases', data.individual.count],
    ['Individual revenue', rupees(data.individual.revenue_paise)],
    ['Open security flags', data.open_flags],
    ['New leads', data.leads.new || 0],
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([k, v]) => (
          <div key={String(k)} className={box}><p className="text-xs text-[#5c6e66]">{k}</p><p className="mt-1 text-2xl font-bold tabular-nums">{v}</p></div>
        ))}
      </div>
      <div className={box}>
        <h3 className="font-semibold">Renewals due in 30 days</h3>
        {data.renewals_due.length === 0 ? <p className="text-sm text-[#5c6e66]">None.</p> : (
          <ul className="mt-2 text-sm">{data.renewals_due.map((r: any) => <li key={r.id}>{r.name} · ends {r.ends_on}</li>)}</ul>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Programmes({ onPick }: { onPick: (id: string) => void }) {
  const { data, reload } = useLoad<any[]>('/admin/programmes');
  const [form, setForm] = useState({ slug: '', company: '', name: '', template: 'coding_contest' });
  const [msg, setMsg] = useState('');
  const create = async () => {
    try {
      await ppStaff('/admin/programmes', { body: form });
      setMsg('Programme created as a draft.');
      setForm({ slug: '', company: '', name: '', template: 'coding_contest' });
      reload();
    } catch (e: any) { setMsg(e.message); }
  };
  return (
    <div className="space-y-4">
      <div className={box}>
        <h3 className="font-semibold">New programme (any company)</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          <input className={inp} placeholder="slug e.g. tcs-nqt-2027" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          <input className={inp} placeholder="Company" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
          <input className={inp} placeholder="Programme name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <select className={inp} value={form.template} onChange={(e) => setForm({ ...form, template: e.target.value })}>
            <option value="coding_contest">Template: coding contest</option>
            <option value="aptitude_mass">Template: aptitude mass hiring</option>
            <option value="mixed">Template: mixed</option>
          </select>
          <button className={btn} onClick={() => void create()}>Create</button>
        </div>
        <Msg text={msg} />
      </div>
      <div className={box}>
        <table className="w-full">
          <thead><tr><th className={th}>Programme</th><th className={th}>Company</th><th className={th}>Status</th><th className={th}>Slug</th><th className={th} /></tr></thead>
          <tbody>
            {(data || []).map((p) => (
              <tr key={p.id} className="border-t border-[#eef1ed] dark:border-[#23362d]">
                <td className={td}>{p.name}</td><td className={td}>{p.company}</td>
                <td className={td}><span className={`rounded px-1.5 py-0.5 text-xs ${p.status === 'published' ? 'bg-emerald-100 text-emerald-800' : 'bg-[#eef1ec] text-slate-700'}`}>{p.status}</span></td>
                <td className={`${td} font-mono text-xs`}>{p.slug}</td>
                <td className={td}><button className={btn2} onClick={() => onPick(p.id)}>Open</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ProgrammeEditor({ id, onBack }: { id: string; onBack: () => void }) {
  const { data, reload } = useLoad<any>(`/admin/programmes/${id}`);
  const [cfg, setCfg] = useState('');
  const [landing, setLanding] = useState('');
  const [msg, setMsg] = useState('');
  const [copySlug, setCopySlug] = useState('');
  useEffect(() => {
    if (data) {
      setCfg(JSON.stringify(data.programme.config, null, 2));
      setLanding(JSON.stringify(data.programme.landing, null, 2));
    }
  }, [data]);
  if (!data) return <p>Loading…</p>;
  const p = data.programme;
  const save = async (extra: any = {}) => {
    try {
      await ppStaff(`/admin/programmes/${id}`, { method: 'PUT', body: { config: JSON.parse(cfg), landing: JSON.parse(landing), ...extra } });
      setMsg('Saved.');
      reload();
    } catch (e: any) { setMsg(e.message); }
  };
  return (
    <div className="space-y-4">
      <button className={btn2} onClick={onBack}>← All programmes</button>
      <div className={box}>
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="text-lg font-semibold">{p.name}</h3>
          <span className="text-xs text-[#5c6e66]">{p.company} · {p.slug} · {p.status}</span>
          <div className="ml-auto flex gap-2">
            {p.status !== 'published' ? <button className={btn} onClick={() => void save({ status: 'published' })}>Publish on tieedu.in</button>
              : <button className={btn2} onClick={() => void save({ status: 'draft' })}>Unpublish</button>}
            <a className={btn2} href={`/programmes/${p.slug}`} target="_blank" rel="noreferrer">View page</a>
          </div>
        </div>
        <p className="mt-2 text-xs text-[#5c6e66]">Dates, roles, rounds, tiers, readiness weights (must add to 100), bands and add-ons are all data. Nothing about a company is in the code.</p>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="text-sm">Programme config (JSON)<textarea className={`${inp} mt-1 h-96 w-full font-mono text-xs`} value={cfg} onChange={(e) => setCfg(e.target.value)} /></label>
          <label className="text-sm">Landing page text (JSON)<textarea className={`${inp} mt-1 h-96 w-full font-mono text-xs`} value={landing} onChange={(e) => setLanding(e.target.value)} /></label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className={btn} onClick={() => void save()}>Save</button>
          <span className="mx-2 text-slate-300">|</span>
          <input className={inp} placeholder="new slug, e.g. hackwithinfy-2028" value={copySlug} onChange={(e) => setCopySlug(e.target.value)} />
          <button className={btn2} onClick={() => void ppStaff(`/admin/programmes/${id}/copy`, { body: { slug: copySlug } }).then(() => setMsg('Copied as a draft (dates blanked).')).catch((e) => setMsg(e.message))}>Copy season</button>
        </div>
        <Msg text={msg} />
      </div>
      <div className={box}>
        <h3 className="font-semibold">At a glance</h3>
        <p className="text-sm text-[#5c6e66]">{data.syllabus.length} syllabus items · {data.tests.length} tests · {data.plans.length} plans · {data.cohorts.length} batches</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function ProgrammePicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { data } = useLoad<any[]>('/admin/programmes');
  useEffect(() => {
    if (!value && data?.length) onChange(data[0].id);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <select className={inp} value={value} onChange={(e) => onChange(e.target.value)} aria-label="Programme">
      {(data || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  );
}

function Batches({ programmeId }: { programmeId: string }) {
  const { data, reload } = useLoad<any[]>(programmeId ? `/admin/cohorts?programme_id=${programmeId}` : null, [programmeId]);
  const [f, setF] = useState<any>({ kind: 'college', name: '', college_id: '', starts_on: '', ends_on: '', seats: 0, fee: 0, addons: false });
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState('');
  const [csv, setCsv] = useState('');
  const [invites, setInvites] = useState<any[]>([]);
  const create = async () => {
    try {
      await ppStaff('/admin/cohorts', { body: { programme_id: programmeId, kind: f.kind, name: f.name, college_id: f.college_id, starts_on: f.starts_on, ends_on: f.ends_on, seats: Number(f.seats), fee_paise: Math.round(Number(f.fee) * 100), addons: f.addons ? ['interview'] : [] } });
      setMsg('Batch created.');
      reload();
    } catch (e: any) { setMsg(e.message); }
  };
  const importCsv = async () => {
    try {
      const r = await ppStaff<any>(`/admin/cohorts/${open}/roster`, { body: { csv } });
      setInvites(r.invites);
      setMsg(`${r.added} students added (${r.created} new accounts).${r.errors.length ? ` ${r.errors.length} rows skipped: ${r.errors.slice(0, 3).join(' ')}` : ''} No email was sent.`);
      setCsv('');
    } catch (e: any) { setMsg(e.message); }
  };
  return (
    <div className="space-y-4">
      <div className={box}>
        <h3 className="font-semibold">New batch (college contract, TiEEdu Direct or demo)</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          <select className={inp} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="college">College</option><option value="direct">TiEEdu Direct</option><option value="demo">Demo / trial</option></select>
          <input className={inp} placeholder="Name e.g. GLA University · 2028 batch" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input className={inp} placeholder="College id (Placement Cloud)" value={f.college_id} onChange={(e) => setF({ ...f, college_id: e.target.value })} />
          <label className="text-xs">Starts <input type="date" className={inp} value={f.starts_on} onChange={(e) => setF({ ...f, starts_on: e.target.value })} /></label>
          <label className="text-xs">Contract ends <input type="date" className={inp} value={f.ends_on} onChange={(e) => setF({ ...f, ends_on: e.target.value })} /></label>
          <label className="text-xs">Seats <input type="number" className={`${inp} w-24`} value={f.seats} onChange={(e) => setF({ ...f, seats: e.target.value })} /></label>
          <label className="text-xs">Fee ₹ <input type="number" className={`${inp} w-32`} value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} /></label>
          <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={f.addons} onChange={(e) => setF({ ...f, addons: e.target.checked })} /> Bought Interview Sprint (for qualifiers)</label>
          <button className={btn} onClick={() => void create()}>Create batch</button>
        </div>
        <Msg text={msg} />
      </div>
      <div className={box}>
        <table className="w-full">
          <thead><tr><th className={th}>Batch</th><th className={th}>Kind</th><th className={th}>Students</th><th className={th}>Dates</th><th className={th}>Fee / paid</th><th className={th}>Status</th><th className={th} /></tr></thead>
          <tbody>
            {(data || []).map((c) => (
              <tr key={c.id} className="border-t border-[#eef1ed] dark:border-[#23362d]">
                <td className={td}>{c.name}</td><td className={td}>{c.kind}</td><td className={td}>{c.members}{c.seats ? ` / ${c.seats}` : ''}</td>
                <td className={td}>{c.starts_on} → {c.ends_on}</td><td className={td}>{rupees(c.fee_paise)} / {rupees(c.paid_paise)}</td>
                <td className={td}>
                  <select className={inp} value={c.status} onChange={(e) => void ppStaff(`/admin/cohorts/${c.id}`, { method: 'PUT', body: { status: e.target.value } }).then(reload)}>
                    <option value="active">active</option><option value="paused">paused</option><option value="ended">ended</option>
                  </select>
                </td>
                <td className={td}><button className={btn2} onClick={() => { setOpen(c.id); setInvites([]); }}>Open</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open && (
        <div className="space-y-4">
          <div className={box}>
            <h3 className="font-semibold">Add students (CSV)</h3>
            <p className="text-xs text-[#5c6e66]">Columns: name, email, roll, branch, phone. Creates prep.tieedu.in accounts (separate from tieedu.in). No email is sent: copy the set-password links below, or send them from your email tool.</p>
            <textarea className={`${inp} mt-2 h-28 w-full font-mono text-xs`} placeholder={'name,email,roll,branch\nAsha Rao,asha@college.edu,21CS001,CSE'} value={csv} onChange={(e) => setCsv(e.target.value)} />
            <button className={`${btn} mt-2`} disabled={!csv.trim()} onClick={() => void importCsv()}>Import</button>
            {invites.length > 0 && (
              <div className="mt-3">
                <button className={btn2} onClick={() => void navigator.clipboard.writeText(invites.map((i) => `${i.name},${i.email},${inviteLink(i.link_token)}`).join('\n'))}>Copy {invites.length} set-password links (CSV)</button>
                <p className="mt-1 text-xs text-[#5c6e66]">Links work once and expire in 7 days.</p>
              </div>
            )}
          </div>
          <CohortProgressView path={`/admin/cohorts/${open}/progress`} addonPath={`/admin/cohorts/${open}/addon`} />
        </div>
      )}
    </div>
  );
}

function Content({ programmeId }: { programmeId: string }) {
  const { data, reload } = useLoad<any>(programmeId ? `/admin/programmes/${programmeId}` : null, [programmeId]);
  const [json, setJson] = useState('');
  const [msg, setMsg] = useState('');
  const doImport = async () => {
    try {
      const r = await ppStaff<any>(`/admin/programmes/${programmeId}/import`, { body: JSON.parse(json) });
      setMsg(`${r.created} items added to the library and the syllabus.`);
      setJson('');
      reload();
    } catch (e: any) { setMsg(e.message); }
  };
  const sample = JSON.stringify({ items: [
    { kind: 'lesson', title: 'Greedy: exchange argument', week: 4, tier: '*', minutes: 15, body_md: '## Idea\n\nText with **markdown**, tables and code blocks.', video_url: 'https://youtu.be/…', skills: ['greedy'] },
    { kind: 'problem', title: 'Meeting rooms', week: 4, data: { statement: '…', samples: [{ in: '3\n1 2\n…', out: '2' }], hints: ['idea', 'approach', 'code plan'], solution: 'editorial markdown', hidden_tests: [{ in: '…', out: '…' }] }, locked: false },
    { kind: 'quiz', title: 'Greedy check', week: 4, data: { questions: [{ q: 'Question?', options: ['A', 'B'], answer: 1, why: 'Because…' }] } },
    { kind: 'lesson', title: 'Explain your solution in an interview', addon: 'interview' },
  ] }, null, 2);
  return (
    <div className="space-y-4">
      <div className={box}>
        <h3 className="font-semibold">Upload content (JSON)</h3>
        <p className="text-xs text-[#5c6e66]">Each item goes into the shared library and this programme&apos;s syllabus. week = when it opens; tier = A/B/C or *; addon = &quot;interview&quot; puts it in the Interview Sprint tab; locked = true keeps it to this programme only (mock problems). Hidden tests are never sent to students.</p>
        <textarea className={`${inp} mt-2 h-64 w-full font-mono text-xs`} value={json} placeholder={sample} onChange={(e) => setJson(e.target.value)} />
        <div className="mt-2 flex gap-2">
          <button className={btn} disabled={!json.trim()} onClick={() => void doImport()}>Import</button>
          <button className={btn2} onClick={() => setJson(sample)}>Insert example</button>
        </div>
        <Msg text={msg} />
      </div>
      <div className={box}>
        <h3 className="font-semibold">Syllabus ({data?.syllabus.length || 0})</h3>
        <table className="mt-2 w-full">
          <thead><tr><th className={th}>Week</th><th className={th}>Kind</th><th className={th}>Title</th><th className={th}>Tier</th><th className={th}>Section</th><th className={th} /></tr></thead>
          <tbody>
            {(data?.syllabus || []).map((s: any) => (
              <tr key={s.item_id} className="border-t border-[#eef1ed] dark:border-[#23362d]">
                <td className={td}>{s.week}</td><td className={td}>{s.kind}</td><td className={td}>{s.title}</td><td className={td}>{s.tier}</td><td className={td}>{s.addon || 'core'}</td>
                <td className={td}><a className="text-xs text-[#0e5e45]" href={`/tpo/network/preview?item=${s.item_id}`} target="_blank" rel="noreferrer">Preview</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Tests({ programmeId }: { programmeId: string }) {
  const { data, reload } = useLoad<any>(programmeId ? `/admin/programmes/${programmeId}` : null, [programmeId]);
  const [f, setF] = useState<any>({ title: '', kind: 'weekly', week: 1, exam_ref: '', opens_at: '', closes_at: '', cohort_id: '' });
  const [msg, setMsg] = useState('');
  const create = async () => {
    try {
      await ppStaff('/admin/tests', { body: { ...f, programme_id: programmeId, opens_at: f.opens_at ? new Date(f.opens_at).toISOString() : '', closes_at: f.closes_at ? new Date(f.closes_at).toISOString() : '' } });
      setMsg('Test scheduled.');
      reload();
    } catch (e: any) { setMsg(e.message); }
  };
  return (
    <div className="space-y-4">
      <div className={box}>
        <h3 className="font-semibold">Schedule a test</h3>
        <p className="text-xs text-[#5c6e66]">Create the exam on TiEEdu Exam first, then paste its id. Results come back automatically and update every student&apos;s readiness. The diagnostic sets each student&apos;s tier.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <input className={inp} placeholder="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <select className={inp} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
            {['diagnostic', 'weekly', 'mock', 'grand', 'quiz', 'interview'].map((k) => <option key={k}>{k}</option>)}
          </select>
          <label className="text-xs">Week <input type="number" className={`${inp} w-16`} value={f.week} onChange={(e) => setF({ ...f, week: Number(e.target.value) })} /></label>
          <input className={inp} placeholder="TiEEdu Exam id" value={f.exam_ref} onChange={(e) => setF({ ...f, exam_ref: e.target.value })} />
          <label className="text-xs">Opens <input type="datetime-local" className={inp} value={f.opens_at} onChange={(e) => setF({ ...f, opens_at: e.target.value })} /></label>
          <label className="text-xs">Closes <input type="datetime-local" className={inp} value={f.closes_at} onChange={(e) => setF({ ...f, closes_at: e.target.value })} /></label>
          <select className={inp} value={f.cohort_id} onChange={(e) => setF({ ...f, cohort_id: e.target.value })}>
            <option value="">All batches</option>
            {(data?.cohorts || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button className={btn} onClick={() => void create()}>Schedule</button>
        </div>
        <Msg text={msg} />
      </div>
      <div className={box}>
        <table className="w-full">
          <thead><tr><th className={th}>Test</th><th className={th}>Kind</th><th className={th}>Week</th><th className={th}>Exam id</th><th className={th}>Window</th></tr></thead>
          <tbody>
            {(data?.tests || []).map((t: any) => (
              <tr key={t.id} className="border-t border-[#eef1ed] dark:border-[#23362d]">
                <td className={td}>{t.title}</td><td className={td}>{t.kind}</td><td className={td}>{t.week}</td><td className={`${td} font-mono text-xs`}>{t.exam_ref || '—'}</td>
                <td className={td}>{t.opens_at ? new Date(t.opens_at).toLocaleString('en-IN') : 'any time'}{t.closes_at ? ` → ${new Date(t.closes_at).toLocaleString('en-IN')}` : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Pricing({ programmeId }: { programmeId: string }) {
  const { data, reload } = useLoad<any[]>(programmeId ? `/admin/programmes/${programmeId}/plans` : null, [programmeId]);
  const [edits, setEdits] = useState<Record<string, any>>({});
  const [msg, setMsg] = useState('');
  const val = (p: any, k: string) => (edits[p.id]?.[k] !== undefined ? edits[p.id][k] : p[k]);
  const set = (p: any, k: string, v: any) => setEdits({ ...edits, [p.id]: { ...edits[p.id], [k]: v } });
  const save = async (p: any) => {
    try {
      const e = edits[p.id] || {};
      const body = { ...p, ...e, price_paise: Math.round(Number(val(p, 'price_rupees') ?? p.price_paise / 100) * 100), volume: typeof e.volume_text === 'string' ? JSON.parse(e.volume_text || '[]') : p.volume };
      await ppStaff(`/admin/programmes/${programmeId}/plans/${p.id}`, { method: 'PUT', body });
      setMsg(`Saved ${p.name}.`);
      setEdits({ ...edits, [p.id]: undefined });
      reload();
    } catch (err: any) { setMsg(err.message); }
  };
  const groups = ['university', 'individual'];
  return (
    <div className="space-y-4">
      <p className="text-sm text-[#5c6e66]">Prices are only set here. A change shows on tieedu.in, at checkout and on new invoices at once; past purchases keep the price they paid.</p>
      <Msg text={msg} />
      {groups.map((g) => (
        <div key={g} className={box}>
          <h3 className="font-semibold">{g === 'university' ? 'University plans (per student per season)' : 'Individual plans'}</h3>
          <table className="mt-2 w-full">
            <thead><tr><th className={th}>Name</th><th className={th}>Kind</th><th className={th}>Price ₹</th>{g === 'university' && <><th className={th}>Min seats</th><th className={th}>Volume steps (JSON)</th><th className={th}>Public price</th></>}{g === 'individual' && <th className={th}>Validity days (0 = till exam + 30)</th>}<th className={th}>On sale</th><th className={th} /></tr></thead>
            <tbody>
              {(data || []).filter((p) => p.audience === g).map((p) => (
                <tr key={p.id} className="border-t border-[#eef1ed] dark:border-[#23362d]">
                  <td className={td}><input className={`${inp} w-40`} value={val(p, 'name')} onChange={(e) => set(p, 'name', e.target.value)} /></td>
                  <td className={td}>{p.kind === 'addon' ? 'Add-on' : 'Plan'}</td>
                  <td className={td}><input type="number" min={0} className={`${inp} w-28`} value={val(p, 'price_rupees') ?? p.price_paise / 100} onChange={(e) => set(p, 'price_rupees', e.target.value)} /></td>
                  {g === 'university' && <>
                    <td className={td}><input type="number" className={`${inp} w-20`} value={val(p, 'min_seats')} onChange={(e) => set(p, 'min_seats', Number(e.target.value))} /></td>
                    <td className={td}><input className={`${inp} w-56 font-mono text-xs`} placeholder='[{"min":300,"price_paise":150000}]' value={edits[p.id]?.volume_text ?? JSON.stringify(p.volume)} onChange={(e) => set(p, 'volume_text', e.target.value)} /></td>
                    <td className={td}><input type="checkbox" checked={!!val(p, 'public_price')} onChange={(e) => set(p, 'public_price', e.target.checked)} /></td>
                  </>}
                  {g === 'individual' && <td className={td}><input type="number" className={`${inp} w-20`} value={val(p, 'validity_days')} onChange={(e) => set(p, 'validity_days', Number(e.target.value))} /></td>}
                  <td className={td}><input type="checkbox" checked={!!val(p, 'active')} onChange={(e) => set(p, 'active', e.target.checked)} /></td>
                  <td className={td}><button className={btn2} disabled={!edits[p.id]} onClick={() => void save(p)}>Save</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

function Sales() {
  const { data, reload } = useLoad<any[]>('/admin/purchases');
  const [msg, setMsg] = useState('');
  const confirm = async (id: string) => {
    const ref = window.prompt('Payment reference you checked (UPI / bank):');
    if (!ref) return;
    try {
      const r = await ppStaff<any>(`/admin/purchases/${id}/confirm`, { body: { payment_ref: ref } });
      setMsg(r.invite ? `Confirmed. Set-password link: ${inviteLink(r.invite)}` : 'Confirmed.');
      reload();
    } catch (e: any) { setMsg(e.message); }
  };
  const paid = (data || []).filter((p) => p.status === 'paid');
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <div className={box}><p className="text-xs text-[#5c6e66]">Paid purchases</p><p className="text-2xl font-bold">{paid.length}</p></div>
        <div className={box}><p className="text-xs text-[#5c6e66]">Revenue (individual)</p><p className="text-2xl font-bold">{rupees(paid.reduce((n, p) => n + p.amount_paise, 0))}</p></div>
        <div className={box}><p className="text-xs text-[#5c6e66]">With Interview Sprint</p><p className="text-2xl font-bold">{paid.filter((p) => p.addons.length).length}</p></div>
      </div>
      <Msg text={msg} />
      <div className={`${box} overflow-x-auto`}>
        <table className="w-full">
          <thead><tr><th className={th}>Date</th><th className={th}>Name</th><th className={th}>Email</th><th className={th}>Programme</th><th className={th}>Plan</th><th className={th}>Add-ons</th><th className={th}>Amount</th><th className={th}>Status</th><th className={th}>Payment</th><th className={th} /></tr></thead>
          <tbody>
            {(data || []).map((p) => (
              <tr key={p.id} className="border-t border-[#eef1ed] dark:border-[#23362d]">
                <td className={td}>{new Date(p.created_at).toLocaleDateString('en-IN')}</td><td className={td}>{p.name}</td><td className={td}>{p.email}</td>
                <td className={td}>{p.programme_name}</td><td className={td}>{p.plan_name}</td><td className={td}>{p.addons.join(', ') || '—'}</td>
                <td className={td}>{rupees(p.amount_paise)}</td><td className={td}>{p.status}</td><td className={`${td} font-mono text-xs`}>{p.payment_id || '—'}</td>
                <td className={td}>{p.status === 'created' && <button className={btn2} onClick={() => void confirm(p.id)}>Confirm payment</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Leads() {
  const { data, reload } = useLoad<any[]>('/admin/leads');
  return (
    <div className={`${box} overflow-x-auto`}>
      <table className="w-full">
        <thead><tr><th className={th}>Date</th><th className={th}>College</th><th className={th}>Contact</th><th className={th}>Email / phone</th><th className={th}>City</th><th className={th}>Students</th><th className={th}>Message</th><th className={th}>Stage</th></tr></thead>
        <tbody>
          {(data || []).map((l) => (
            <tr key={l.id} className="border-t border-[#eef1ed] dark:border-[#23362d]">
              <td className={td}>{new Date(l.created_at).toLocaleDateString('en-IN')}</td><td className={td}>{l.college}</td><td className={td}>{l.contact_name}</td>
              <td className={td}>{l.email}<br /><span className="text-xs text-[#5c6e66]">{l.phone}</span></td><td className={td}>{l.city}</td><td className={td}>{l.students || '—'}</td>
              <td className={`${td} max-w-xs truncate`} title={l.message}>{l.message}</td>
              <td className={td}>
                <select className={inp} value={l.stage} onChange={(e) => void ppStaff(`/admin/leads/${l.id}`, { method: 'PUT', body: { stage: e.target.value } }).then(reload)}>
                  {['new', 'demo', 'proposal', 'signed', 'lost'].map((s) => <option key={s}>{s}</option>)}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Security() {
  const { data: flags, reload } = useLoad<any[]>('/admin/flags');
  const [code, setCode] = useState('');
  const [text, setText] = useState('');
  const [trace, setTrace] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [accounts, setAccounts] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const find = () => ppStaff<any[]>(`/admin/accounts?search=${encodeURIComponent(search)}`).then(setAccounts);
  const act = async (id: string, what: 'signout' | 'disable' | 'enable' | 'invite') => {
    try {
      if (what === 'signout') await ppStaff(`/admin/accounts/${id}/signout`, { method: 'POST' });
      if (what === 'disable' || what === 'enable') await ppStaff(`/admin/accounts/${id}/status`, { body: { status: what === 'disable' ? 'disabled' : 'active' } });
      if (what === 'invite') {
        const r = await ppStaff<any>(`/admin/accounts/${id}/invite`, { method: 'POST' });
        setMsg(`New set-password link: ${inviteLink(r.token)}`);
        return;
      }
      setMsg('Done.');
      void find();
    } catch (e: any) { setMsg(e.message); }
  };
  return (
    <div className="space-y-4">
      <div className={box}>
        <h3 className="font-semibold">Trace a leak</h3>
        <p className="text-xs text-[#5c6e66]">Paste the code printed in the watermark of a leaked screenshot, or paste leaked lesson text (it carries a hidden mark).</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <input className={inp} placeholder="Watermark code" value={code} onChange={(e) => setCode(e.target.value)} />
          <button className={btn2} onClick={() => void ppStaff('/admin/trace', { body: { code } }).then(setTrace)}>Trace code</button>
        </div>
        <textarea className={`${inp} mt-2 h-20 w-full text-xs`} placeholder="…or paste leaked text" value={text} onChange={(e) => setText(e.target.value)} />
        <button className={`${btn2} mt-1`} onClick={() => void ppStaff('/admin/trace', { body: { text } }).then(setTrace)}>Trace text</button>
        {trace && (
          <div className="mt-3 text-sm">
            {trace.note && <p className="text-xs text-[#5c6e66]">{trace.note}</p>}
            {trace.matches.length === 0 ? <p>No match.</p> : <ul>{trace.matches.map((m: any, i: number) => <li key={i}>{m.name} · {m.email} · {m.roll_no} {m.title ? `· "${m.title}" on ${new Date(m.at).toLocaleString('en-IN')}` : ''}</li>)}</ul>}
          </div>
        )}
      </div>
      <div className={box}>
        <h3 className="font-semibold">Open flags ({flags?.length || 0})</h3>
        <table className="mt-2 w-full">
          <thead><tr><th className={th}>When</th><th className={th}>Student</th><th className={th}>Kind</th><th className={th}>Detail</th><th className={th} /></tr></thead>
          <tbody>
            {(flags || []).map((f) => (
              <tr key={f.id} className="border-t border-[#eef1ed] dark:border-[#23362d]">
                <td className={td}>{new Date(f.at).toLocaleString('en-IN')}</td><td className={td}>{f.name}<br /><span className="text-xs text-[#5c6e66]">{f.email}</span></td>
                <td className={td}>{f.kind}</td><td className={`${td} font-mono text-xs`}>{JSON.stringify(f.detail)}</td>
                <td className={td}><button className={btn2} onClick={() => void ppStaff(`/admin/flags/${f.id}/resolve`, { method: 'POST' }).then(reload)}>Resolve</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={box}>
        <h3 className="font-semibold">Prep accounts</h3>
        <div className="mt-2 flex gap-2"><input className={inp} placeholder="Name, email or roll" value={search} onChange={(e) => setSearch(e.target.value)} /><button className={btn2} onClick={() => void find()}>Search</button></div>
        <Msg text={msg} />
        <table className="mt-2 w-full">
          <tbody>
            {accounts.map((a) => (
              <tr key={a.id} className="border-t border-[#eef1ed] dark:border-[#23362d]">
                <td className={td}>{a.name}<br /><span className="text-xs text-[#5c6e66]">{a.email} · {a.roll_no}</span></td><td className={td}>{a.status}</td>
                <td className={`${td} space-x-1`}>
                  <button className={btn2} onClick={() => void act(a.id, 'signout')}>Sign out everywhere</button>
                  {a.status === 'active' ? <button className={btn2} onClick={() => void act(a.id, 'disable')}>Disable</button> : <button className={btn2} onClick={() => void act(a.id, 'enable')}>Enable</button>}
                  <button className={btn2} onClick={() => void act(a.id, 'invite')}>New password link</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Doubts() {
  const { data, reload } = useLoad<any[]>('/admin/doubts');
  const [ans, setAns] = useState<Record<string, string>>({});
  return (
    <div className="space-y-3">
      {(data || []).length === 0 && <p className="text-sm text-[#5c6e66]">No open doubts.</p>}
      {(data || []).map((d) => (
        <div key={d.id} className={box}>
          <p className="text-xs text-[#5c6e66]">{d.name} · {d.email} · {new Date(d.at).toLocaleString('en-IN')}{d.item_title ? ` · on "${d.item_title}"` : ''}</p>
          <p className="mt-1 whitespace-pre-wrap text-sm">{d.question}</p>
          <textarea className={`${inp} mt-2 h-20 w-full`} value={ans[d.id] || ''} onChange={(e) => setAns({ ...ans, [d.id]: e.target.value })} />
          <button className={`${btn} mt-1`} disabled={!ans[d.id]?.trim()} onClick={() => void ppStaff(`/admin/doubts/${d.id}/answer`, { body: { answer: ans[d.id] } }).then(reload)}>Answer</button>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------

export default function NetworkControl() {
  const [tab, setTab] = useState<Tab>('Overview');
  const [programmeId, setProgrammeId] = useState('');
  const [editing, setEditing] = useState('');
  const needsProgramme = ['Batches', 'Content', 'Tests', 'Pricing'].includes(tab);
  return (
    <RequirePlacement>
      <TpoShell title="Network Control">
        <Head>
          <title>Network Control · TiEEdu</title>
          <meta name="robots" content="noindex, nofollow" />
        </Head>
        <div className="mx-auto max-w-7xl p-4 md:p-6">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div>
              <h1 className="text-2xl font-bold">Network Control</h1>
              <p className="text-sm text-[#5c6e66]">Every programme, college, price, sale and security flag. TiEEdu admins only.</p>
            </div>
            {needsProgramme && <div className="ml-auto"><ProgrammePicker value={programmeId} onChange={setProgrammeId} /></div>}
          </div>
          <div className="mb-5 flex flex-wrap gap-1 border-b border-[#e3e8e4] dark:border-[#23362d]" role="tablist">
            {TABS.map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setEditing(''); }}
                className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === t ? 'border-[#0e5e45] text-[#0e5e45] dark:border-[#5cc79a] dark:text-[#5cc79a]' : 'border-transparent text-[#5c6e66]'}`}>{t}</button>
            ))}
          </div>
          {tab === 'Overview' && <Overview />}
          {tab === 'Programmes' && (editing ? <ProgrammeEditor id={editing} onBack={() => setEditing('')} /> : <Programmes onPick={setEditing} />)}
          {tab === 'Batches' && programmeId && <Batches programmeId={programmeId} />}
          {tab === 'Content' && programmeId && <Content programmeId={programmeId} />}
          {tab === 'Tests' && programmeId && <Tests programmeId={programmeId} />}
          {tab === 'Pricing' && programmeId && <Pricing programmeId={programmeId} />}
          {tab === 'Sales' && <Sales />}
          {tab === 'Leads' && <Leads />}
          {tab === 'Security' && <Security />}
          {tab === 'Doubts' && <Doubts />}
        </div>
      </TpoShell>
    </RequirePlacement>
  );
}

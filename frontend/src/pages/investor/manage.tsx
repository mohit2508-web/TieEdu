import React, { useCallback, useEffect, useState } from 'react';
import { Copy, Pencil, Plus, Trash2, X } from 'lucide-react';
import { InvestorPage, PageHead, Card, Skeleton, Banner, useInvestor } from '@/components/investor/InvestorShell';
import {
  InvestorFull, LedgerDeal, ManageData, dateText, inr, manageCreateDeal, manageCreateInvestor, manageCreateUpdate, manageDeleteDeal, manageDeleteUpdate, manageGet,
  manageLinkOptions, manageUpdateDeal, manageUpdateInvestor,
} from '@/lib/investorApi';

/**
 * Manage (plan §5, owner only): investors and their settings, the deal
 * ledger, updates, and who looked at what. The server refuses all of this
 * to anyone but an admin; the page only hides itself to be polite.
 */

const input = 'w-full rounded-xl border border-line bg-[var(--bg-surface)] px-3 py-2 text-sm focus-ring';
const label = 'block text-xs font-bold text-[--text-muted] mb-1';

type LinkOpts = Awaited<ReturnType<typeof manageLinkOptions>>;

const Toggle: React.FC<{ on: boolean; onChange: (v: boolean) => void; text: string }> = ({ on, onChange, text }) => (
  <label className="inline-flex items-center gap-2 text-sm text-heading cursor-pointer">
    <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="w-4 h-4" />
    {text}
  </label>
);

const InvestorsCard: React.FC<{ data: ManageData; reload: () => void; fail: (m: string) => void }> = ({ data, reload, fail }) => {
  const [form, setForm] = useState({ name: '', firm: '', email: '' });
  const [busy, setBusy] = useState(false);
  const save = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      reload();
    } catch (e: any) {
      fail(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="Investors" sub="An investor signs in with the email below (verified email or Google). Each gets a personal link that credits sign-ups and payments to them.">
      <div className="space-y-3">
        {data.investors.length === 0 && <p className="text-sm text-[--text-muted]">No investors yet. Add the first one below.</p>}
        {data.investors.map((i) => (
          <div key={i.id} className={`rounded-2xl border border-line p-4 ${i.active ? '' : 'opacity-60'}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-bold text-heading">
                  {i.name} {i.firm && <span className="font-normal text-[--text-muted]">· {i.firm}</span>}
                </p>
                <p className="text-xs text-[--text-muted]">{i.email}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => navigator.clipboard?.writeText(`https://tieedu.in/?ref=${i.ref_code}`)}
                  className="inline-flex items-center gap-1 rounded-full bg-signal-soft text-brand-ink px-3 py-1 text-xs font-bold focus-ring"
                  title="Copy their link"
                >
                  <Copy className="w-3.5 h-3.5" /> {i.ref_code}
                </button>
                <button
                  disabled={busy}
                  onClick={() => confirm('Make a new link code? The old link stops crediting this investor.') && save(() => manageUpdateInvestor(i.id, { new_ref_code: true }))}
                  className="text-xs font-bold text-link focus-ring rounded"
                >
                  New code
                </button>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
              <Toggle on={i.active} text="Active" onChange={(v) => save(() => manageUpdateInvestor(i.id, { active: v }))} />
              <Toggle on={i.show_amounts} text="Show rupee amounts" onChange={(v) => save(() => manageUpdateInvestor(i.id, { show_amounts: v }))} />
              <Toggle on={i.can_print} text="Monthly report" onChange={(v) => save(() => manageUpdateInvestor(i.id, { can_print: v }))} />
              <Toggle on={i.deal_scope === 'own'} text="Only their own deals" onChange={(v) => save(() => manageUpdateInvestor(i.id, { deal_scope: v ? 'own' : 'all' }))} />
            </div>
          </div>
        ))}
        <form
          className="rounded-2xl border border-dashed border-line p-4 grid gap-3 sm:grid-cols-[1fr_1fr_1.3fr_auto] items-end"
          onSubmit={(e) => {
            e.preventDefault();
            void save(async () => {
              await manageCreateInvestor(form);
              setForm({ name: '', firm: '', email: '' });
            });
          }}
        >
          <div>
            <label className={label} htmlFor="inv-name">Name</label>
            <input id="inv-name" required className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className={label} htmlFor="inv-firm">Firm (optional)</label>
            <input id="inv-firm" className={input} value={form.firm} onChange={(e) => setForm({ ...form, firm: e.target.value })} />
          </div>
          <div>
            <label className={label} htmlFor="inv-email">Sign-in email</label>
            <input id="inv-email" required type="email" className={input} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <button disabled={busy} className="btn btn-primary py-2 px-4 text-sm inline-flex items-center gap-1 focus-ring">
            <Plus className="w-4 h-4" /> Add
          </button>
        </form>
      </div>
    </Card>
  );
};

const emptyDeal: Partial<LedgerDeal> = { name: '', kind: 'school', city: '', state: '', students: 0, value_inr: 0, received_inr: 0, stage: 'lead', lost_reason: '', investor_id: null, link: null, signed_on: null, note: '' };

const DealForm: React.FC<{ data: ManageData; links: LinkOpts | null; deal: Partial<LedgerDeal>; onDone: () => void; fail: (m: string) => void }> = ({ data, links, deal, onDone, fail }) => {
  const [f, setF] = useState<Partial<LedgerDeal>>(deal);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof LedgerDeal, v: any) => setF((x) => ({ ...x, [k]: v }));
  const linkValue = f.link ? `${f.link.kind}:${f.link.id}` : '';
  return (
    <form
      className="rounded-2xl border border-line bg-surface-hover/40 p-4 grid gap-3 sm:grid-cols-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          if (deal.id) await manageUpdateDeal(deal.id, f);
          else await manageCreateDeal(f);
          onDone();
        } catch (err: any) {
          fail(err.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="sm:col-span-2">
        <label className={label}>Institution name</label>
        <input required className={input} value={f.name || ''} onChange={(e) => set('name', e.target.value)} />
      </div>
      <div>
        <label className={label}>Type</label>
        <select className={input} value={f.kind} onChange={(e) => set('kind', e.target.value)}>
          {data.kinds.map((k) => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}
        </select>
      </div>
      <div>
        <label className={label}>Stage</label>
        <select className={input} value={f.stage} onChange={(e) => set('stage', e.target.value)}>
          {data.stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      </div>
      <div>
        <label className={label}>City</label>
        <input className={input} value={f.city || ''} onChange={(e) => set('city', e.target.value)} />
      </div>
      <div>
        <label className={label}>State</label>
        <input className={input} value={f.state || ''} onChange={(e) => set('state', e.target.value)} />
      </div>
      <div>
        <label className={label}>Students</label>
        <input type="number" min={0} className={input} value={f.students ?? 0} onChange={(e) => set('students', Number(e.target.value))} />
      </div>
      <div>
        <label className={label}>Came through</label>
        <select className={input} value={f.investor_id || ''} onChange={(e) => set('investor_id', e.target.value || null)}>
          <option value="">No investor (direct)</option>
          {data.investors.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
      </div>
      <div>
        <label className={label}>Deal value (₹)</label>
        <input type="number" min={0} className={input} value={f.value_inr ?? 0} onChange={(e) => set('value_inr', Number(e.target.value))} />
      </div>
      <div>
        <label className={label}>Received so far (₹)</label>
        <input type="number" min={0} className={input} value={f.received_inr ?? 0} onChange={(e) => set('received_inr', Number(e.target.value))} disabled={f.link?.kind === 'hq_lead'} title={f.link?.kind === 'hq_lead' ? 'Read from HQ Finance for linked leads' : undefined} />
      </div>
      <div>
        <label className={label}>Signed on</label>
        <input type="date" className={input} value={f.signed_on || ''} onChange={(e) => set('signed_on', e.target.value || null)} />
      </div>
      <div>
        <label className={label}>Lost reason</label>
        <input className={input} value={f.lost_reason || ''} onChange={(e) => set('lost_reason', e.target.value)} disabled={f.stage !== 'lost'} />
      </div>
      <div className="sm:col-span-2">
        <label className={label}>Link to a live record (stage, value and students then update by themselves)</label>
        <select
          className={input}
          value={linkValue}
          onChange={(e) => {
            const [k, ...rest] = e.target.value.split(':');
            set('link', e.target.value ? { kind: k as 'hq_lead' | 'school', id: rest.join(':') } : null);
          }}
        >
          <option value="">Not linked</option>
          {links?.leads.length ? (
            <optgroup label="HQ sales leads (colleges)">
              {links.leads.map((l) => <option key={l.id} value={`hq_lead:${l.id}`}>{l.name}{l.city ? ` · ${l.city}` : ''}</option>)}
            </optgroup>
          ) : null}
          {links?.schools.length ? (
            <optgroup label="Schools on the platform">
              {links.schools.map((s) => <option key={s.id} value={`school:${s.id}`}>{s.name}{s.city ? ` · ${s.city}` : ''}</option>)}
            </optgroup>
          ) : null}
        </select>
        {links && !links.connected && <p className="text-[11px] text-[--text-muted] mt-1">The sales database is not connected on this server, so there is nothing to link yet.</p>}
      </div>
      <div className="sm:col-span-2">
        <label className={label}>Owner note (never shown to investors)</label>
        <input className={input} value={f.note || ''} onChange={(e) => set('note', e.target.value)} />
      </div>
      <div className="sm:col-span-4 flex items-center gap-2 justify-end">
        <button type="button" onClick={onDone} className="btn btn-secondary py-2 px-4 text-sm focus-ring">Cancel</button>
        <button disabled={busy} className="btn btn-primary py-2 px-4 text-sm focus-ring">{deal.id ? 'Save deal' : 'Add deal'}</button>
      </div>
    </form>
  );
};

const DealsCard: React.FC<{ data: ManageData; reload: () => void; fail: (m: string) => void }> = ({ data, reload, fail }) => {
  const [editing, setEditing] = useState<Partial<LedgerDeal> | null>(null);
  const [links, setLinks] = useState<LinkOpts | null>(null);
  useEffect(() => {
    manageLinkOptions().then(setLinks).catch(() => setLinks({ connected: false, leads: [], schools: [] }));
  }, []);
  const invName = (id: string | null) => data.investors.find((i) => i.id === id)?.name || '—';
  const stageLabel = (k: string) => data.stages.find((s) => s.key === k)?.label || k;
  return (
    <Card
      title="Deal ledger"
      sub="Add school and college deals here and say which investor brought them. HQ sales leads and live schools appear on the dashboard automatically; link one here only to credit an investor or add details."
      action={
        !editing && (
          <button onClick={() => setEditing({ ...emptyDeal })} className="btn btn-primary py-1.5 px-3 text-xs inline-flex items-center gap-1 focus-ring">
            <Plus className="w-3.5 h-3.5" /> Add deal
          </button>
        )
      }
    >
      {editing && (
        <div className="mb-4">
          <DealForm
            data={data}
            links={links}
            deal={editing}
            fail={fail}
            onDone={() => {
              setEditing(null);
              reload();
            }}
          />
        </div>
      )}
      {data.deals.length === 0 ? (
        <p className="text-sm text-[--text-muted]">No deals in the ledger yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted]">
                <th className="py-1.5 pr-3">Institution</th>
                <th className="py-1.5 pr-3">Stage</th>
                <th className="py-1.5 pr-3 text-right">Value</th>
                <th className="py-1.5 pr-3">Investor</th>
                <th className="py-1.5 pr-3">Linked</th>
                <th className="py-1.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.deals.map((d) => (
                <tr key={d.id}>
                  <td className="py-2 pr-3">
                    <p className="font-semibold text-heading">{d.name}</p>
                    <p className="text-[11px] text-[--text-muted]">{d.kind}{d.city ? ` · ${d.city}` : ''}</p>
                  </td>
                  <td className="py-2 pr-3">{stageLabel(d.stage)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{inr(d.value_inr)}</td>
                  <td className="py-2 pr-3">{invName(d.investor_id)}</td>
                  <td className="py-2 pr-3 text-xs text-[--text-muted]">{d.link ? (d.link.kind === 'hq_lead' ? 'HQ lead' : 'School') : '—'}</td>
                  <td className="py-2 text-right whitespace-nowrap">
                    <button onClick={() => setEditing(d)} aria-label={`Edit ${d.name}`} className="p-1.5 rounded-lg hover:bg-surface-hover focus-ring"><Pencil className="w-4 h-4" /></button>
                    <button
                      onClick={async () => {
                        if (!confirm(`Delete ${d.name} from the ledger?`)) return;
                        try {
                          await manageDeleteDeal(d.id);
                          reload();
                        } catch (e: any) {
                          fail(e.message);
                        }
                      }}
                      aria-label={`Delete ${d.name}`}
                      className="p-1.5 rounded-lg text-danger hover:bg-danger-soft focus-ring"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};

const UpdatesCard: React.FC<{ data: ManageData; reload: () => void; fail: (m: string) => void }> = ({ data, reload, fail }) => {
  const [f, setF] = useState({ title: '', body: '', tag: 'Milestone', date: '' });
  return (
    <Card title="Updates for investors" sub="Milestones show on the overview, the updates page and the monthly report.">
      <form
        className="grid gap-3 sm:grid-cols-[1.5fr_140px_160px] mb-4"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await manageCreateUpdate({ ...f, date: f.date || undefined });
            setF({ title: '', body: '', tag: 'Milestone', date: '' });
            reload();
          } catch (err: any) {
            fail(err.message);
          }
        }}
      >
        <input required placeholder="Title, e.g. 10th school signed" className={input} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <select className={input} value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value })} aria-label="Tag">
          {['Milestone', 'Product', 'Team', 'Partnership', 'Press'].map((t) => <option key={t}>{t}</option>)}
        </select>
        <input type="date" className={input} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} aria-label="Date" />
        <textarea placeholder="A few lines (optional)" className={`${input} sm:col-span-3 min-h-[70px]`} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
        <div className="sm:col-span-3 flex justify-end">
          <button className="btn btn-primary py-2 px-4 text-sm focus-ring">Post update</button>
        </div>
      </form>
      <ul className="divide-y divide-line">
        {data.updates.map((u) => (
          <li key={u.id} className="py-2 flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-heading">{u.title}</p>
              <p className="text-[11px] text-[--text-muted]">{u.tag} · {dateText(u.date)}</p>
            </div>
            <button
              onClick={async () => {
                if (!confirm('Delete this update?')) return;
                try {
                  await manageDeleteUpdate(u.id);
                  reload();
                } catch (e: any) {
                  fail(e.message);
                }
              }}
              aria-label={`Delete ${u.title}`}
              className="p-1.5 rounded-lg text-danger hover:bg-danger-soft focus-ring"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
};

const ViewsCard: React.FC<{ data: ManageData }> = ({ data }) => {
  const name = (id: string) => data.investors.find((i: InvestorFull) => i.id === id)?.name || id;
  return (
    <Card title="Who looked" sub="Each screen an investor opened, newest first (written every few minutes).">
      {data.views.length === 0 ? (
        <p className="text-sm text-[--text-muted]">No investor has opened the dashboard yet.</p>
      ) : (
        <ul className="divide-y divide-line max-h-[320px] overflow-y-auto text-sm">
          {data.views.map((v, i) => (
            <li key={i} className="py-1.5 flex justify-between gap-3">
              <span className="font-semibold text-heading">{name(v.investor_id)}</span>
              <span className="text-[--text-muted] truncate">{({ '/snapshot': 'Dashboard', '/me': 'Signed in', '/report': 'Monthly report', '/updates': 'Updates' } as Record<string, string>)[v.path] || v.path}</span>
              <span className="text-[--text-muted] whitespace-nowrap">{new Date(v.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
};

const Body: React.FC = () => {
  const { me, refresh } = useInvestor();
  const [data, setData] = useState<ManageData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    manageGet()
      .then((d) => {
        setData(d);
        refresh();
      })
      .catch((e) => setError(e.message));
  }, [refresh]);
  useEffect(() => {
    if (me?.kind === 'admin') reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.kind]);

  if (me?.kind !== 'admin') return <Banner tone="warn">This screen is for the TiEEdu team only.</Banner>;
  return (
    <>
      <PageHead eyebrow="Owner only" title="Manage" lead="Only you see this screen. Investors can never change anything." right={<span />} />
      {error && (
        <Banner tone="warn">
          <span className="inline-flex items-center gap-2">
            {error}
            <button onClick={() => setError(null)} aria-label="Dismiss" className="focus-ring rounded"><X className="w-4 h-4" /></button>
          </span>
        </Banner>
      )}
      {!data ? (
        <Skeleton h={400} />
      ) : (
        <>
          <InvestorsCard data={data} reload={reload} fail={setError} />
          <DealsCard data={data} reload={reload} fail={setError} />
          <div className="grid gap-4 lg:grid-cols-2">
            <UpdatesCard data={data} reload={reload} fail={setError} />
            <ViewsCard data={data} />
          </div>
        </>
      )}
    </>
  );
};

export default function InvestorManagePage() {
  return (
    <InvestorPage title="Manage">
      <Body />
    </InvestorPage>
  );
}

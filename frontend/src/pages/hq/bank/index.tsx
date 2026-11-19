import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { HqPage, Panel, PageTitle, Empty, ErrorNote, StatusPill, fmtDateTime, inputCls, textareaCls } from '@/components/hq/HqShell';
import { BankItem, BankMeta, Blueprint, ITEM_STATUS_LABEL, Passage, hqGet, hqPost, hqPut } from '@/lib/hqApi';
import { useHq } from '@/context/HqContext';

/**
 * Question bank (plan §4.6, GLA plan Pillar 1). Writers draft, reviewers
 * blind-solve then a third person language-checks, the assessment lead
 * manages passages and blueprints, the programme head approves publication.
 */

type Tab = 'items' | 'queue' | 'passages' | 'blueprints' | 'coverage' | 'pilot';

const ItemsTab: React.FC<{ meta: BankMeta | null }> = ({ meta }) => {
  const { can } = useHq();
  const [items, setItems] = useState<BankItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [f, setF] = useState({ mine: false, status: '', section: '', q: '' });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const p = new URLSearchParams();
    if (f.mine) p.set('mine', '1');
    if (f.status) p.set('status', f.status);
    if (f.section) p.set('section', f.section);
    if (f.q.trim()) p.set('q', f.q.trim());
    try {
      const r = await hqGet<{ total: number; items: BankItem[] }>(`/assessment/items?${p.toString()}`);
      setItems(r.items);
      setTotal(r.total);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [f]);
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.mine, f.status, f.section]);

  return (
    <Panel
      action={
        can('hq.items.write') ? (
          <Link href="/hq/bank/new" className="btn btn-primary px-4 text-sm focus-ring">
            New item
          </Link>
        ) : null
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load();
        }}
        className="flex flex-wrap gap-2 mb-4"
      >
        <input className={`${inputCls} w-56`} placeholder="Code or words" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} aria-label="Search items" />
        <select className={`${inputCls} w-40`} value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })} aria-label="Section">
          <option value="">All sections</option>
          {meta &&
            (Object.keys(meta.sections) as Array<keyof BankMeta['sections']>).map((k) => (
              <option key={k} value={k}>
                {k} · {meta.sections[k].title}
              </option>
            ))}
        </select>
        <select className={`${inputCls} w-48`} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} aria-label="Status">
          <option value="">Any status</option>
          {Object.entries(ITEM_STATUS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        {can('hq.items.read') && (
          <label className="flex items-center gap-1.5 text-sm text-body">
            <input type="checkbox" checked={f.mine} onChange={(e) => setF({ ...f, mine: e.target.checked })} /> Only mine
          </label>
        )}
        <button type="submit" className="btn btn-ghost px-4 text-sm focus-ring">
          Search
        </button>
      </form>
      <ErrorNote message={error} />
      {!items ? (
        <Empty>Loading…</Empty>
      ) : items.length === 0 ? (
        <Empty>No items match. {can('hq.items.write') ? 'Write the first one with "New item".' : ''}</Empty>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((it) => (
            <li key={it.item_id}>
              <Link href={`/hq/bank/${it.item_id}`} className="py-3 flex items-start justify-between gap-3 hover:bg-surface-hover -mx-2 px-2 rounded-lg focus-ring">
                <div className="min-w-0">
                  <p className="text-sm text-heading line-clamp-2">{it.stem}</p>
                  <p className="text-xs text-[--text-muted] mt-0.5">
                    <span className="font-mono">{it.code}</span> · {it.section} · {meta?.domains[it.domain] || it.domain} · {it.difficulty} · v{it.version} · {it.author_email}
                    {it.checks?.errors?.length ? <span className="text-danger font-semibold"> · {it.checks.errors.length} to fix</span> : null}
                  </p>
                </div>
                <StatusPill status={it.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {items && total > items.length && <p className="text-xs text-[--text-muted] mt-2">Showing {items.length} of {total}. Narrow the search.</p>}
    </Panel>
  );
};

const QueueTab: React.FC<{ meta: BankMeta | null }> = ({ meta }) => {
  const [q, setQ] = useState<Array<{ item_id: string; code: string; section: string; domain: string; difficulty: string; stage: string; waiting_since: string }> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    hqGet<{ queue: any[] }>('/assessment/queue')
      .then((r) => setQ(r.queue))
      .catch((e) => setError(e.message));
  }, []);
  return (
    <Panel title="Waiting for review">
      <p className="text-sm text-[--text-muted] mb-3">
        Blind solve: answer the item without seeing the key; the system compares. Language check: confirm there is exactly one clear correct answer and no trick wording. You never review your own items, and you cannot language-check an item you blind-solved.
      </p>
      <ErrorNote message={error} />
      {!q ? (
        <Empty>Loading…</Empty>
      ) : q.length === 0 ? (
        <Empty>Nothing waiting for you.</Empty>
      ) : (
        <ul className="divide-y divide-line">
          {q.map((x) => (
            <li key={x.item_id}>
              <Link href={`/hq/bank/${x.item_id}`} className="py-3 flex items-center justify-between gap-3 hover:bg-surface-hover -mx-2 px-2 rounded-lg focus-ring">
                <span className="text-sm text-heading">
                  <span className="font-mono">{x.code}</span> · {x.section} · {meta?.domains[x.domain] || x.domain} · {x.difficulty}
                </span>
                <span className="text-xs text-[--text-muted]">
                  {x.stage === 'blind_solve' ? 'Blind solve' : 'Language check'} · waiting since {fmtDateTime(x.waiting_since)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
};

const PassagesTab: React.FC = () => {
  const { can } = useHq();
  const [list, setList] = useState<Passage[] | null>(null);
  const [edit, setEdit] = useState<{ id: string | null; title: string; body: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setList((await hqGet<{ passages: Passage[] }>('/assessment/passages')).passages);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!edit) return;
    setError(null);
    try {
      if (edit.id) {
        await hqPut(`/assessment/passages/${edit.id}`, { title: edit.title, body: edit.body });
      } else {
        await hqPost('/assessment/passages', { title: edit.title, body: edit.body });
      }
      setEdit(null);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };
  const setStatus = async (p: Passage, status: 'approved' | 'retired') => {
    let reason = '';
    if (status === 'retired') {
      reason = window.prompt('Why is this passage retired?') || '';
      if (!reason.trim()) return;
    }
    try {
      await hqPost(`/assessment/passages/${p.passage_id}/status`, { status, reason });
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-5">
      <Panel
        title="Reading passages (section C)"
        action={
          can('hq.items.write') && !edit ? (
            <button onClick={() => setEdit({ id: null, title: '', body: '' })} className="btn btn-primary px-4 text-sm focus-ring">
              New passage
            </button>
          ) : null
        }
      >
        <p className="text-sm text-[--text-muted] mb-3">
          A short unseen guide (a new tool or API) that students read for 10 minutes, then answer 9 items about. Every paper takes all its section C items from one passage, so each passage needs enough items for every C slot.
        </p>
        <ErrorNote message={error} />
        {edit && (
          <div className="space-y-2 mb-4">
            <input className={inputCls} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder="Title" maxLength={200} />
            <textarea className={textareaCls} rows={12} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} placeholder="The guide students read (at least 300 characters)" />
            <div className="flex gap-2">
              <button onClick={save} className="btn btn-primary px-4 text-sm focus-ring">
                Save passage
              </button>
              <button onClick={() => setEdit(null)} className="btn btn-ghost px-4 text-sm focus-ring">
                Cancel
              </button>
            </div>
          </div>
        )}
        {!list ? (
          <Empty>Loading…</Empty>
        ) : list.length === 0 ? (
          <Empty>No passages yet.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {list.map((p) => (
              <li key={p.passage_id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-heading">{p.title}</p>
                  <p className="text-xs text-[--text-muted]">
                    {p.items} items · {p.author_email} · <span className="font-mono">{p.passage_id.slice(0, 8)}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill status={p.status} />
                  {p.status === 'draft' && can('hq.items.write') && (
                    <button onClick={() => setEdit({ id: p.passage_id, title: p.title, body: p.body })} className="text-sm font-bold text-link focus-ring rounded">
                      Edit
                    </button>
                  )}
                  {p.status === 'draft' && can('hq.items.manage') && (
                    <button onClick={() => setStatus(p, 'approved')} className="text-sm font-bold text-link focus-ring rounded">
                      Approve
                    </button>
                  )}
                  {p.status !== 'retired' && can('hq.items.manage') && (
                    <button onClick={() => setStatus(p, 'retired')} className="text-sm font-bold text-danger focus-ring rounded">
                      Retire
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
};

const BlueprintsTab: React.FC = () => {
  const { can } = useHq();
  const router = useRouter();
  const [list, setList] = useState<Blueprint[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    hqGet<{ blueprints: Blueprint[] }>('/assessment/blueprints')
      .then((r) => setList(r.blueprints))
      .catch((e) => setError(e.message));
  }, []);
  const create = async (purpose: 'pilot' | 'live') => {
    const name = window.prompt(`Name for the new ${purpose} blueprint`, purpose === 'pilot' ? 'GLA pilot' : 'GLA entry test');
    if (!name?.trim()) return;
    try {
      const r = await hqPost<{ blueprint: Blueprint }>('/assessment/blueprints', { name, purpose });
      router.push(`/hq/bank/blueprint/${r.blueprint.blueprint_id}`);
    } catch (e: any) {
      setError(e.message);
    }
  };
  return (
    <Panel
      title="Blueprints"
      action={
        can('hq.items.manage') ? (
          <div className="flex gap-2">
            <button onClick={() => create('pilot')} className="btn btn-ghost px-3 text-sm focus-ring">
              New pilot blueprint
            </button>
            <button onClick={() => create('live')} className="btn btn-primary px-3 text-sm focus-ring">
              New live blueprint
            </button>
          </div>
        ) : null
      }
    >
      <p className="text-sm text-[--text-muted] mb-3">
        A pilot blueprint draws from approved items (for the pilot with 50 to 100 students); a live blueprint draws only from items that passed the pilot. Publishing needs every slot covered 5 times over, papers within 3% of each other in difficulty, and approval by the programme head.
      </p>
      <ErrorNote message={error} />
      {!list ? (
        <Empty>Loading…</Empty>
      ) : list.length === 0 ? (
        <Empty>No blueprints yet.</Empty>
      ) : (
        <ul className="divide-y divide-line">
          {list.map((b) => (
            <li key={b.blueprint_id}>
              <Link href={`/hq/bank/blueprint/${b.blueprint_id}`} className="py-3 flex items-center justify-between gap-3 hover:bg-surface-hover -mx-2 px-2 rounded-lg focus-ring">
                <span className="text-sm font-semibold text-heading">
                  {b.name} <span className="text-xs font-normal text-[--text-muted]">· {b.purpose}</span>
                </span>
                <StatusPill status={b.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
};

const CoverageTab: React.FC<{ meta: BankMeta | null }> = ({ meta }) => {
  const [rows, setRows] = useState<Array<{ section: string; domain: string; difficulty: string; status: string; n: number }> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    hqGet<{ rows: any[] }>('/assessment/summary')
      .then((r) => setRows(r.rows))
      .catch((e) => setError(e.message));
  }, []);
  const table = useMemo(() => {
    if (!meta || !rows) return [];
    const need = new Map<string, number>();
    for (const s of meta.default_blueprint.sections) for (const sl of s.slots) need.set(`${s.code}|${sl.domain}|${sl.difficulty}`, sl.count * 5);
    return [...need.entries()].map(([k, needed]) => {
      const [section, domain, difficulty] = k.split('|');
      const count = (st: string[]) => rows.filter((r) => r.section === section && r.domain === domain && r.difficulty === difficulty && st.includes(r.status)).reduce((a, r) => a + r.n, 0);
      return { section, domain, difficulty, needed, writing: count(['draft', 'returned']), review: count(['in_review', 'language_check']), approved: count(['approved']), live: count(['live']) };
    });
  }, [meta, rows]);
  return (
    <Panel title="Bank coverage against the GLA blueprint">
      <p className="text-sm text-[--text-muted] mb-3">Each slot needs 5 items per question it draws. Red rows still need writing.</p>
      <ErrorNote message={error} />
      {!rows ? (
        <Empty>{error ? 'Your role cannot see the whole bank.' : 'Loading…'}</Empty>
      ) : (
        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-sm min-w-[640px] tabular-nums">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted] border-b border-line">
                <th className="py-2 pr-3 font-bold">Slot</th>
                <th className="py-2 pr-3 font-bold text-right">Needed</th>
                <th className="py-2 pr-3 font-bold text-right">Writing</th>
                <th className="py-2 pr-3 font-bold text-right">In review</th>
                <th className="py-2 pr-3 font-bold text-right">Approved</th>
                <th className="py-2 font-bold text-right">Live</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {table.map((r) => {
                const short = r.approved + r.live < r.needed;
                return (
                  <tr key={`${r.section}${r.domain}${r.difficulty}`} className={short ? 'text-danger' : ''}>
                    <td className="py-1.5 pr-3">
                      {r.section} · {meta?.domains[r.domain] || r.domain} · {r.difficulty}
                    </td>
                    <td className="py-1.5 pr-3 text-right">{r.needed}</td>
                    <td className="py-1.5 pr-3 text-right">{r.writing}</td>
                    <td className="py-1.5 pr-3 text-right">{r.review}</td>
                    <td className="py-1.5 pr-3 text-right">{r.approved}</td>
                    <td className="py-1.5 text-right">{r.live}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
};


interface PilotRow {
  item_id: string;
  code: string;
  status: string;
  n: number;
  p_value: number | null;
  discrimination: number | null;
  ok: boolean;
}

/** Pilot statistics (plan §7.2): share correct between 20% and 90%, discrimination 0.2 or more, at least 30 answers. */
const PilotTab: React.FC = () => {
  const [programmes, setProgrammes] = useState<Array<{ programme_id: string; college_name: string; cohort_label: string }>>([]);
  const [pid, setPid] = useState('');
  const [rows, setRows] = useState<PilotRow[] | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    hqGet<{ programmes: Array<{ programme_id: string; college_name: string; cohort_label: string }> }>('/programmes')
      .then((r) => setProgrammes(r.programmes))
      .catch((e) => setError(e.message));
  }, []);
  const compute = async () => {
    setError(null);
    setMsg(null);
    try {
      const r = await hqPost<{ attempts: number; items: PilotRow[] }>('/assessment/pilot-stats', { programme_id: pid });
      setRows(r.items.sort((a, b) => (a.code || '').localeCompare(b.code || '')));
      setAttempts(r.attempts);
      setPicked(r.items.filter((x) => x.ok && x.status === 'approved').map((x) => x.item_id));
    } catch (e: any) {
      setError(e.message);
    }
  };
  const promote = async () => {
    setError(null);
    try {
      const r = await hqPost<{ promoted: string[]; refused: Array<{ code: string; why: string }> }>('/assessment/promote', { item_ids: picked });
      setMsg(`${r.promoted.length} items are now live.${r.refused.length ? ` Refused: ${r.refused.map((x) => `${x.code} (${x.why})`).join('; ')}.` : ''}`);
      await compute();
    } catch (e: any) {
      setError(e.message);
    }
  };
  return (
    <Panel title="Pilot results">
      <p className="text-sm text-[--text-muted] mb-3">
        Run the pilot blueprint with 50 to 100 students outside the Fellowship, release nothing to them, then compute statistics here. An item goes live only when 20% to 90% answered it correctly, strong students did better on it than weak ones (discrimination 0.2 or more), and at least 30 students saw it.
      </p>
      <div className="flex flex-wrap gap-2 mb-3">
        <select className={`${inputCls} max-w-md`} value={pid} onChange={(e) => setPid(e.target.value)} aria-label="Pilot programme">
          <option value="">Choose the pilot cohort</option>
          {programmes.map((p) => (
            <option key={p.programme_id} value={p.programme_id}>
              {p.college_name} · {p.cohort_label}
            </option>
          ))}
        </select>
        <button onClick={compute} disabled={!pid} className="btn btn-ghost px-4 text-sm focus-ring">
          Compute statistics
        </button>
        {rows && picked.length > 0 && (
          <button onClick={promote} className="btn btn-primary px-4 text-sm focus-ring">
            Make {picked.length} items live
          </button>
        )}
      </div>
      <ErrorNote message={error} />
      {msg && <p className="text-sm font-semibold text-success mb-2">{msg}</p>}
      {rows && (
        <div className="overflow-x-auto -mx-5 px-5">
          <p className="text-xs text-[--text-muted] mb-2">{attempts} scored attempts (re-sits excluded)</p>
          <table className="w-full text-sm min-w-[560px] tabular-nums">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-[--text-muted] border-b border-line">
                <th className="py-2 pr-3 font-bold">Item</th>
                <th className="py-2 pr-3 font-bold text-right">Answers</th>
                <th className="py-2 pr-3 font-bold text-right">Correct</th>
                <th className="py-2 pr-3 font-bold text-right">Discrimination</th>
                <th className="py-2 pr-3 font-bold">Verdict</th>
                <th className="py-2 font-bold">Live</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.item_id}>
                  <td className="py-1.5 pr-3">
                    <Link href={`/hq/bank/${r.item_id}`} className="font-mono text-link">
                      {r.code}
                    </Link>
                  </td>
                  <td className="py-1.5 pr-3 text-right">{r.n}</td>
                  <td className="py-1.5 pr-3 text-right">{r.p_value === null ? '—' : `${Math.round(r.p_value * 100)}%`}</td>
                  <td className="py-1.5 pr-3 text-right">{r.discrimination ?? '—'}</td>
                  <td className={`py-1.5 pr-3 ${r.ok ? 'text-success' : 'text-danger'}`}>{r.ok ? 'Passes' : 'Rewrite or retire'}</td>
                  <td className="py-1.5">
                    {r.status === 'approved' && r.ok ? (
                      <input type="checkbox" checked={picked.includes(r.item_id)} onChange={(e) => setPicked((xs) => (e.target.checked ? [...xs, r.item_id] : xs.filter((x) => x !== r.item_id)))} aria-label={`Make ${r.code} live`} />
                    ) : (
                      <StatusPill status={r.status} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
};

const BankBody: React.FC = () => {
  const { can } = useHq();
  const [meta, setMeta] = useState<BankMeta | null>(null);
  const [tab, setTab] = useState<Tab>('items');
  useEffect(() => {
    hqGet<BankMeta>('/assessment/meta').then(setMeta).catch(() => undefined);
  }, []);
  const tabs: Array<[Tab, string, boolean]> = [
    ['items', 'Items', true],
    ['queue', 'Review queue', can('hq.items.review')],
    ['passages', 'Passages', true],
    ['blueprints', 'Blueprints', true],
    ['coverage', 'Coverage', can('hq.items.read')],
    ['pilot', 'Pilot results', can('hq.results.manage')],
  ];
  return (
    <>
      <PageTitle title="Question bank" lead="Every item is written, blind-solved by a second expert, language-checked by a third, then piloted before it can reach a real test." />
      <div role="tablist" className="flex flex-wrap gap-1 mb-5">
        {tabs
          .filter(([, , show]) => show)
          .map(([k, label]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`px-3 py-1.5 rounded-full text-sm font-bold focus-ring ${tab === k ? 'bg-brand-ink text-white' : 'text-body hover:bg-surface-hover'}`}
            >
              {label}
            </button>
          ))}
      </div>
      {tab === 'items' && <ItemsTab meta={meta} />}
      {tab === 'queue' && <QueueTab meta={meta} />}
      {tab === 'passages' && <PassagesTab />}
      {tab === 'blueprints' && <BlueprintsTab />}
      {tab === 'coverage' && <CoverageTab meta={meta} />}
      {tab === 'pilot' && <PilotTab />}
    </>
  );
};

export default function HqBankPage() {
  return (
    <HqPage title="Question bank">
      <BankBody />
    </HqPage>
  );
}


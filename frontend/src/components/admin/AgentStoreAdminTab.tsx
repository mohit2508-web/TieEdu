import React, { useEffect, useState } from 'react';
import { CheckCircle2, PauseCircle, XCircle } from 'lucide-react';
import { DEAL_STATUSES, QUOTE_BUDGETS, QUOTE_TIMELINES, STORE_CATEGORIES, type DealStatus } from '@/lib/agentkit';
import { adminDeals, adminListings, reviewStoreListing, updateDeal, verifiedLine, type AdminListing, type Deal } from '@/lib/agentStore';
import { cn } from '@/lib/cn';

/**
 * Agent Store admin (plan §17, phase E): approve listings, then work the
 * companies' requests from new to won or lost. Not the swag store tab.
 */

const LISTING_FILTERS = ['pending', 'listed', 'paused', 'rejected'] as const;
const DEAL_LABEL: Record<DealStatus, string> = { new: 'New', contacted: 'Contacted', proposal: 'Proposal sent', won: 'Won', lost: 'Lost' };
const label = (list: readonly { id: string; label: string }[], id: string) => list.find((x) => x.id === id)?.label || id;

export function AgentStoreAdminTab() {
  const [view, setView] = useState<'listings' | 'deals'>('listings');
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-extrabold text-heading">Agent Store</h2>
        <p className="text-sm text-muted">Every listing waits here until a person approves it. Company requests come in as deals; only admins see who asked.</p>
      </div>
      <div className="flex gap-1 self-start rounded-xl bg-surface-hover p-1" role="tablist">
        {(['listings', 'deals'] as const).map((v) => (
          <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} className={cn('rounded-lg px-3 py-1.5 text-sm font-bold capitalize', view === v ? 'bg-card text-heading shadow-sm' : 'text-muted')}>
            {v}
          </button>
        ))}
      </div>
      {view === 'listings' ? <Listings /> : <Deals />}
    </div>
  );
}

function Listings() {
  const [status, setStatus] = useState<(typeof LISTING_FILTERS)[number]>('pending');
  const [items, setItems] = useState<AdminListing[] | null>(null);
  const [msg, setMsg] = useState('');
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const load = () => adminListings(status).then(setItems).catch((e) => (setMsg(e.message), setItems([])));
  useEffect(() => {
    setItems(null);
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const act = async (id: string, action: 'approve' | 'reject' | 'pause') => {
    setMsg('');
    try {
      await reviewStoreListing(id, action, reasons[id]);
      await load();
    } catch (e: any) {
      setMsg(e.message);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {LISTING_FILTERS.map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)} className={cn('rounded-full border px-3 py-1 text-sm font-semibold capitalize', status === s ? 'border-heading bg-heading text-card' : 'border-line text-heading')}>
            {s}
          </button>
        ))}
      </div>
      {msg && (
        <p role="status" className="rounded-lg bg-warning-soft p-2 text-sm text-heading">
          {msg}
        </p>
      )}
      {items === null ? (
        <p className="text-muted">Loading…</p>
      ) : !items.length ? (
        <p className="text-muted">Nothing here.</p>
      ) : (
        <ul className="flex flex-col gap-3" data-testid="admin-listings">
          {items.map((l) => (
            <li key={l.id} className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-4">
              <div className="flex flex-wrap items-start gap-3">
                <span className="text-3xl" aria-hidden>
                  {l.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold text-heading">{l.title}</p>
                  <p className="text-sm text-body">{l.summary}</p>
                  <p className="text-xs text-muted">
                    {l.kind === 'kid' ? 'Young maker' : 'Pro'} · {label(STORE_CATEGORIES, l.category)} · by {l.creator_name} · {l.requests} request{l.requests === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <p className="rounded-lg bg-success/10 p-2 text-xs text-heading">{verifiedLine(l.verification)}</p>
              <ul className="list-disc pl-5 text-sm text-body">
                {l.uses.map((u) => (
                  <li key={u}>{u}</li>
                ))}
              </ul>
              {l.description && <p className="whitespace-pre-line text-sm text-body">{l.description}</p>}
              {l.instructions && (
                <details className="text-xs text-body">
                  <summary className="cursor-pointer font-semibold text-heading">Instructions (private)</summary>
                  <pre className="mt-1 whitespace-pre-wrap rounded-lg bg-surface-hover p-2">{l.instructions}</pre>
                </details>
              )}
              {l.reject_reason && <p className="text-xs text-muted">Last note: {l.reject_reason}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <input value={reasons[l.id] || ''} onChange={(e) => setReasons((r) => ({ ...r, [l.id]: e.target.value }))} placeholder="Note to the maker (for reject or pause)" className="min-w-[200px] flex-1 rounded-lg border border-line bg-card px-2 py-1.5 text-sm" aria-label={`Note for ${l.title}`} />
                {l.status !== 'listed' && (
                  <button type="button" onClick={() => void act(l.id, 'approve')} className="inline-flex items-center gap-1 rounded-lg bg-success px-3 py-1.5 text-sm font-bold text-white">
                    <CheckCircle2 className="h-4 w-4" aria-hidden /> Approve
                  </button>
                )}
                {l.status === 'listed' && (
                  <button type="button" onClick={() => void act(l.id, 'pause')} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-sm font-bold text-heading">
                    <PauseCircle className="h-4 w-4" aria-hidden /> Pause
                  </button>
                )}
                {l.status !== 'rejected' && (
                  <button type="button" onClick={() => void act(l.id, 'reject')} className="inline-flex items-center gap-1 rounded-lg border border-danger px-3 py-1.5 text-sm font-bold text-danger">
                    <XCircle className="h-4 w-4" aria-hidden /> Reject
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Deals() {
  const [items, setItems] = useState<Deal[] | null>(null);
  const [msg, setMsg] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const load = () => adminDeals().then(setItems).catch((e) => (setMsg(e.message), setItems([])));
  useEffect(() => void load(), []);
  const save = async (d: Deal, patch: { status?: DealStatus; notes?: string }) => {
    setMsg('');
    try {
      const r = await updateDeal(d.id, patch);
      setItems((xs) => (xs || []).map((x) => (x.id === r.id ? { ...x, ...r } : x)));
    } catch (e: any) {
      setMsg(e.message);
    }
  };
  const counts = DEAL_STATUSES.map((s) => [s, (items || []).filter((d) => d.status === s).length] as const);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2 text-sm">
        {counts.map(([s, n]) => (
          <span key={s} className="rounded-full border border-line px-3 py-1 text-heading">
            {DEAL_LABEL[s]}: <b>{n}</b>
          </span>
        ))}
      </div>
      {msg && (
        <p role="status" className="rounded-lg bg-warning-soft p-2 text-sm text-heading">
          {msg}
        </p>
      )}
      {items === null ? (
        <p className="text-muted">Loading…</p>
      ) : !items.length ? (
        <p className="text-muted">No requests yet.</p>
      ) : (
        <ul className="flex flex-col gap-3" data-testid="admin-deals">
          {items.map((d) => (
            <li key={d.id} className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-extrabold text-heading">
                    {d.company} <span className="font-normal text-muted">wants</span> {d.listing_title}
                  </p>
                  <p className="text-sm text-body">
                    {d.contact_name} · <a href={`mailto:${d.email}`} className="text-link">{d.email}</a>
                    {d.phone && ` · ${d.phone}`}
                  </p>
                  <p className="text-xs text-muted">
                    {label(QUOTE_TIMELINES, d.timeline)} · {label(QUOTE_BUDGETS, d.budget)} · {new Date(d.created_at).toLocaleString('en-IN')}
                  </p>
                </div>
                <label className="text-sm font-semibold text-heading">
                  <span className="sr-only">Stage for {d.company}</span>
                  <select value={d.status} onChange={(e) => void save(d, { status: e.target.value as DealStatus })} className="rounded-lg border border-line bg-card px-2 py-1.5">
                    {DEAL_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {DEAL_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="whitespace-pre-line rounded-lg bg-surface-hover p-2 text-sm text-heading">{d.need}</p>
              <div className="flex flex-wrap gap-2">
                <textarea rows={2} value={notes[d.id] ?? d.notes} onChange={(e) => setNotes((n) => ({ ...n, [d.id]: e.target.value }))} placeholder="Notes for the team" className="min-w-[220px] flex-1 rounded-lg border border-line bg-card px-2 py-1.5 text-sm" aria-label={`Notes for ${d.company}`} />
                <button type="button" onClick={() => void save(d, { notes: notes[d.id] ?? d.notes })} className="self-start rounded-lg border border-line px-3 py-1.5 text-sm font-bold text-heading">
                  Save note
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

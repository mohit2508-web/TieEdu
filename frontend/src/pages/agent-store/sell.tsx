import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowLeft, CheckCircle2, Clock, PauseCircle, Trash2, XCircle } from 'lucide-react';
import { STORE_CATEGORIES, STORE_LIMITS } from '@/lib/agentkit';
import { myListings, submitListing, withdrawListing, type ListingDraft, type MyListing } from '@/lib/agentStore';
import { myGallery } from '@/lib/playground/gallery';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';

/**
 * /agent-store/sell?project=… | ?gallery=…: list a tested agent in the Store (plan §17, phase E).
 * Without a source it shows the maker's listings. Every listing waits for a person to approve it.
 */

type Form = Omit<ListingDraft, 'kind' | 'source_id' | 'uses'> & { uses: string };
const EMPTY: Form = { title: '', summary: '', description: '', uses: '', category: '', creator_name: '', adult: false, terms: false };
const DRAFT_KEY = 'tieedu.store.selldraft';

const STATUS = {
  pending: { icon: Clock, text: 'Waiting for review', cls: 'bg-info-soft' },
  listed: { icon: CheckCircle2, text: 'Live in the Store', cls: 'bg-success/10' },
  rejected: { icon: XCircle, text: 'Not approved', cls: 'bg-danger/10' },
  paused: { icon: PauseCircle, text: 'Paused', cls: 'bg-warning-soft' },
} as const;

function readDraft(source: string): Form | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
    return d && d.source === source ? { ...EMPTY, ...d.form } : null;
  } catch {
    return null;
  }
}

export default function SellPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const project = typeof router.query.project === 'string' ? router.query.project : '';
  const galleryId = typeof router.query.gallery === 'string' ? router.query.gallery : '';
  const kind: 'pro' | 'kid' | '' = project ? 'pro' : galleryId ? 'kid' : '';
  const source = project || galleryId;
  const [form, setForm] = useState<Form>(EMPTY);
  const [mine, setMine] = useState<MyListing[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<MyListing | null>(null);
  const [confirm, setConfirm] = useState<MyListing | null>(null);

  const refresh = () => myListings().then(setMine, () => setMine([]));
  useEffect(() => {
    if (!loading && user) void refresh();
  }, [loading, user]);
  useEffect(() => {
    if (!router.isReady || !source) return;
    const d = readDraft(source);
    if (d) return setForm(d);
    if (kind === 'kid' && user)
      myGallery()
        .then((items) => {
          const g = items.find((x) => x.id === galleryId);
          if (g) setForm((f) => ({ ...f, title: f.title || g.title, summary: f.summary || g.tagline, creator_name: f.creator_name || g.creator_name, category: f.category || 'fun' }));
        })
        .catch(() => {});
  }, [router.isReady, source, kind, galleryId, user]);

  const update = (patch: Partial<Form>) =>
    setForm((f) => {
      const next = { ...f, ...patch };
      try {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ source, form: next }));
      } catch {}
      return next;
    });

  if (loading || !router.isReady) return null;
  if (!user)
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center gap-3 px-4 py-16 text-center">
        <h1 className="text-2xl font-extrabold text-heading">Sign in to list an agent</h1>
        <Link href={`/login?next=${encodeURIComponent(router.asPath)}`} className="rounded-2xl bg-signal px-5 py-3 font-bold text-on-primary shadow-[0_3px_0_rgb(var(--rgb-signal-hover))]">
          Sign in
        </Link>
      </div>
    );

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kind) return;
    setBusy(true);
    setError('');
    try {
      const l = await submitListing({ ...form, kind, source_id: source, uses: form.uses.split('\n') });
      try {
        sessionStorage.removeItem(DRAFT_KEY);
      } catch {}
      setSent(l);
      void refresh();
    } catch (x: any) {
      setError(x?.message || 'Could not send. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const input = 'w-full rounded-xl border border-line bg-card px-3 py-2.5 text-heading';
  return (
    <>
      <Head>
        <title>List your agent | Agent Store | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <Link href="/agent-store" className="inline-flex items-center gap-1 self-start text-sm font-semibold text-link">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Agent Store
        </Link>
        <div>
          <h1 className="text-3xl font-extrabold text-heading">{kind ? 'List your agent' : 'Your Store listings'}</h1>
          <p className="text-body">Companies see what it does and how it was tested. They never see your blocks or instructions, and TiEEdu handles every deal.</p>
        </div>

        {sent ? (
          <p role="status" className="flex items-start gap-2 rounded-2xl bg-info-soft p-4 font-semibold text-heading" data-testid="sell-sent">
            <Clock className="h-5 w-5 shrink-0" aria-hidden /> Sent for review. A person at TiEEdu will check “{sent.title}” and it will show in the Store once approved.
          </p>
        ) : kind ? (
          <form onSubmit={send} className="flex flex-col gap-4 rounded-3xl border border-line bg-card p-5 sm:p-6" data-testid="sell-form">
            <p className="rounded-xl bg-surface-hover p-3 text-sm text-body">{kind === 'pro' ? 'From the Agent Studio. Your latest L2 pass is attached as proof.' : 'From the Playground gallery. The missions it passes are attached as proof, and companies can try it live.'}</p>
            <Field label="Title" hint={`${form.title.length}/${STORE_LIMITS.title}`}>
              <input required maxLength={STORE_LIMITS.title} value={form.title} onChange={(e) => update({ title: e.target.value })} className={input} name="title" />
            </Field>
            <Field label="One sentence for a business" hint={`${form.summary.length}/${STORE_LIMITS.summary}`}>
              <input required maxLength={STORE_LIMITS.summary} value={form.summary} onChange={(e) => update({ summary: e.target.value })} className={input} name="summary" placeholder="Answers staff questions from the company handbook, with sources." />
            </Field>
            <Field label="What it can do (one per line)">
              <textarea required rows={3} value={form.uses} onChange={(e) => update({ uses: e.target.value })} className={input} name="uses" placeholder={'Answers HR questions\nCites the policy it used'} />
            </Field>
            <Field label="More detail (optional)">
              <textarea rows={4} maxLength={STORE_LIMITS.description} value={form.description} onChange={(e) => update({ description: e.target.value })} className={input} name="description" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category">
                <select required value={form.category} onChange={(e) => update({ category: e.target.value })} className={input} name="category">
                  <option value="">Pick one</option>
                  {STORE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.emoji} {c.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Maker name to show">
                <input required maxLength={STORE_LIMITS.creator} value={form.creator_name} onChange={(e) => update({ creator_name: e.target.value })} className={input} name="creator_name" placeholder="First name and initial" />
              </Field>
            </div>
            <label className="flex items-start gap-2 text-sm text-body">
              <input type="checkbox" checked={form.adult} onChange={(e) => update({ adult: e.target.checked })} className="mt-1 h-4 w-4" name="adult" />
              I am 18 or older. (Under 18? Listing with a parent’s consent is coming soon.)
            </label>
            <label className="flex items-start gap-2 text-sm text-body">
              <input type="checkbox" checked={form.terms} onChange={(e) => update({ terms: e.target.checked })} className="mt-1 h-4 w-4" name="terms" />
              TiEEdu handles the deal with the company, sets the agent up for them, and shares the earnings with me as agreed when a deal is made.
            </label>
            {error && (
              <p role="alert" className="rounded-xl bg-warning-soft p-3 text-sm font-semibold text-heading">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className="self-start rounded-2xl bg-signal px-6 py-3 font-extrabold text-on-primary shadow-[0_3px_0_rgb(var(--rgb-signal-hover))] disabled:opacity-60">
              {busy ? 'Sending…' : 'Send for review'}
            </button>
          </form>
        ) : (
          <p className="rounded-2xl border border-dashed border-line p-5 text-body">
            To list an agent, pass its L2 test in the <Link href="/studio" className="font-bold text-link">Agent Studio</Link>, or publish one from the <Link href="/playground" className="font-bold text-link">Playground</Link>, then press “List it in the Agent Store”.
          </p>
        )}

        {mine && mine.length > 0 && (
          <section className="flex flex-col gap-3" aria-labelledby="as-mine">
            <h2 id="as-mine" className="text-xl font-extrabold text-heading">
              Your listings
            </h2>
            <ul className="flex flex-col gap-2" data-testid="my-listings">
              {mine.map((l) => {
                const s = STATUS[l.status];
                return (
                  <li key={l.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card p-4">
                    <span className="text-3xl" aria-hidden>
                      {l.emoji}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      {l.status === 'listed' ? (
                        <Link href={`/agent-store/${l.id}`} className="truncate font-extrabold text-link">
                          {l.title}
                        </Link>
                      ) : (
                        <span className="truncate font-extrabold text-heading">{l.title}</span>
                      )}
                      <span className="text-xs text-muted">
                        {l.requests} compan{l.requests === 1 ? 'y has' : 'ies have'} asked for it
                        {l.reject_reason && l.status !== 'listed' ? ` · ${l.reject_reason}` : ''}
                      </span>
                    </span>
                    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-heading', s.cls)}>
                      <s.icon className="h-3.5 w-3.5" aria-hidden /> {s.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirm(l)}
                      className="grid h-9 w-9 place-items-center rounded-full text-danger hover:bg-danger/10"
                      aria-label={`Withdraw ${l.title}`}
                      title="Withdraw"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
      {confirm && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-heading/40 p-4" role="dialog" aria-modal="true" aria-labelledby="as-withdraw" onKeyDown={(e) => e.key === 'Escape' && setConfirm(null)}>
          <div className="flex w-full max-w-sm flex-col gap-4 rounded-3xl bg-card p-6 shadow-xl">
            <p id="as-withdraw" className="font-semibold text-heading">
              Take “{confirm.title}” out of the Store? Companies will no longer see it.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" autoFocus onClick={() => setConfirm(null)} className="rounded-xl border border-line px-4 py-2 font-semibold text-heading">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = confirm.id;
                  setConfirm(null);
                  void withdrawListing(id).then(refresh, (x) => setError(x.message));
                }}
                className="rounded-xl bg-danger px-4 py-2 font-bold text-white"
              >
                Withdraw
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold text-heading">
      <span className="flex justify-between">
        {label}
        {hint && <span className="font-normal text-muted">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

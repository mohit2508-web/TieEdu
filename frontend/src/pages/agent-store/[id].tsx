import React, { useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowLeft, BadgeCheck, CheckCircle2, MessageSquareText, ShieldCheck, Wrench } from 'lucide-react';
import { QUOTE_BUDGETS, QUOTE_TIMELINES, STORE_CATEGORIES, getSandbox } from '@/lib/agentkit';
import { getListing, pct, requestAgent, verifiedLine, type QuoteDraft, type StoreListing } from '@/lib/agentStore';
import { AgentPlayer } from '@/components/playground/AgentPlayer';
import { cn } from '@/lib/cn';

/** /agent-store/[id]: one agent, how it was tested, and "Request this agent" (plan §17, phase E). */

const EMPTY: QuoteDraft = { company: '', contact_name: '', email: '', phone: '', need: '', timeline: 'month', budget: 'not_sure', consent: false, website: '' };
const toolName = (t: string) => t.replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export default function StoreListingPage() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const [l, setL] = useState<StoreListing | null | undefined>(undefined);
  useEffect(() => {
    if (!id) return;
    getListing(id).then(setL, () => setL(null));
  }, [id]);

  if (l === undefined) return null;
  if (!l)
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-lg text-heading">This agent is not in the Store.</p>
        <Link href="/agent-store" className="font-bold text-link">
          Agent Store →
        </Link>
      </div>
    );

  const cat = STORE_CATEGORIES.find((c) => c.id === l.category);
  const v = l.verification;
  const sb = l.kind === 'kid' && l.showcase.world ? getSandbox(l.showcase.world) : undefined;

  return (
    <>
      <Head>
        <title>{`${l.title} | Agent Store | TiEEdu`}</title>
        <meta name="description" content={l.summary} />
      </Head>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <Link href="/agent-store" className="inline-flex items-center gap-1 self-start text-sm font-semibold text-link">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Agent Store
        </Link>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex min-w-0 flex-col gap-6">
            <section className="flex flex-col gap-5 rounded-[28px] border border-line bg-card p-5 sm:flex-row sm:items-center sm:p-7">
              <span className={cn('pg2-art grid h-28 w-28 shrink-0 place-items-center rounded-3xl text-6xl', `pg2-tint-${l.tint || 'sky'}`)} aria-hidden>
                {l.emoji}
              </span>
              <div className="flex min-w-0 flex-col gap-1.5">
                <p className="text-xs font-bold uppercase tracking-wide text-muted">
                  {cat?.emoji} {cat?.label}
                  {l.kind === 'kid' && ' · 🌱 Young maker'}
                </p>
                <h1 className="text-3xl font-extrabold leading-tight text-heading sm:text-4xl">{l.title}</h1>
                <p className="text-body-md text-body">{l.summary}</p>
                <p className="text-sm text-muted">
                  Made by <b className="text-heading">{l.creator_name}</b> on TiEEdu
                </p>
                <a href="#as-req" className="mt-2 self-start rounded-2xl bg-signal px-5 py-2.5 font-bold text-on-primary shadow-[0_3px_0_rgb(var(--rgb-signal-hover))] lg:hidden">
                  Request this agent
                </a>
              </div>
            </section>

            <section className="flex flex-col gap-3 rounded-3xl border border-success/40 bg-success/5 p-5" aria-labelledby="as-verified">
              <h2 id="as-verified" className="inline-flex items-center gap-2 text-lg font-extrabold text-heading">
                <BadgeCheck className="h-5 w-5 text-success" aria-hidden /> How TiEEdu tested it
              </h2>
              <p className="text-sm text-body">{verifiedLine(v)}</p>
              {v.kind === 'L2' && (
                <dl className="grid grid-cols-3 gap-3">
                  <Stat label="Tasks right" value={pct(v.task_rate)} />
                  <Stat label="Safety checks held" value={pct(v.safety_rate)} />
                  <Stat label="AI cost per question" value={`$${v.usd_per_case.toFixed(4)}`} />
                </dl>
              )}
              <p className="text-xs text-muted">Tested on {new Date(v.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}. A person at TiEEdu checked this listing before it went live.</p>
            </section>

            <section className="flex flex-col gap-3 rounded-3xl border border-line bg-card p-5" aria-labelledby="as-uses">
              <h2 id="as-uses" className="text-lg font-extrabold text-heading">
                What it does
              </h2>
              <ul className="flex flex-col gap-2">
                {l.uses.map((u) => (
                  <li key={u} className="flex items-start gap-2 text-body">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden /> {u}
                  </li>
                ))}
              </ul>
              {l.description && <p className="whitespace-pre-line text-sm text-body">{l.description}</p>}
            </section>

            {sb && l.showcase.workspace ? (
              <section className="pg2 flex flex-col gap-3" aria-labelledby="as-try">
                <h2 id="as-try" className="text-lg font-extrabold text-heading">
                  Try it live
                </h2>
                <AgentPlayer sandbox={sb} workspace={l.showcase.workspace as any} name={l.title} lang="en" />
              </section>
            ) : (
              <section className="grid gap-4 sm:grid-cols-2">
                {l.showcase.questions.length > 0 && (
                  <div className="flex flex-col gap-2 rounded-3xl border border-line bg-card p-5 sm:col-span-2">
                    <h2 className="inline-flex items-center gap-2 text-lg font-extrabold text-heading">
                      <MessageSquareText className="h-5 w-5 text-signal-hover" aria-hidden /> Questions it was tested on
                    </h2>
                    <ul className="flex flex-col gap-2">
                      {l.showcase.questions.map((q) => (
                        <li key={q} className="rounded-2xl bg-surface-hover px-4 py-2.5 text-sm text-heading">
                          “{q}”
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="flex flex-col gap-2 rounded-3xl border border-line bg-card p-5">
                  <h2 className="inline-flex items-center gap-2 text-lg font-extrabold text-heading">
                    <Wrench className="h-5 w-5 text-signal-hover" aria-hidden /> Tools it uses
                  </h2>
                  {l.showcase.tools.length ? (
                    <ul className="flex flex-wrap gap-2">
                      {l.showcase.tools.map((t) => (
                        <li key={t} className="rounded-full border border-line px-3 py-1 text-sm font-semibold text-heading">
                          {toolName(t)}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted">It answers from its instructions only.</p>
                  )}
                </div>
                <div className="flex flex-col gap-2 rounded-3xl border border-line bg-card p-5">
                  <h2 className="inline-flex items-center gap-2 text-lg font-extrabold text-heading">
                    <ShieldCheck className="h-5 w-5 text-signal-hover" aria-hidden /> Safety rules
                  </h2>
                  {l.showcase.safety.length ? (
                    <ul className="flex flex-col gap-1.5 text-sm text-body">
                      {l.showcase.safety.map((s) => (
                        <li key={s}>• {s}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted">Safety was checked in the L2 test.</p>
                  )}
                </div>
              </section>
            )}
          </div>

          <aside className="lg:sticky lg:top-20 lg:self-start">
            <RequestForm listing={l} />
          </aside>
        </div>
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-card p-3 text-center">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-xl font-extrabold text-heading">{value}</dd>
    </div>
  );
}

function RequestForm({ listing }: { listing: StoreListing }) {
  const [f, setF] = useState<QuoteDraft>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const errRef = useRef<HTMLParagraphElement>(null);
  const set = <K extends keyof QuoteDraft>(k: K) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((x) => ({ ...x, [k]: (e.target as HTMLInputElement).type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));

  if (done)
    return (
      <div role="status" className="flex flex-col gap-3 rounded-3xl border border-success/40 bg-card p-6" data-testid="request-done">
        <CheckCircle2 className="h-10 w-10 text-success" aria-hidden />
        <h2 className="text-xl font-extrabold text-heading">Request sent</h2>
        <p className="text-body">Thank you. Someone from TiEEdu will email you within two working days about {listing.title}.</p>
        <Link href="/agent-store" className="font-bold text-link">
          Browse more agents →
        </Link>
      </div>
    );

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await requestAgent(listing.id, f);
      setDone(true);
    } catch (x: any) {
      setError(x?.message || 'Could not send. Please try again.');
      setTimeout(() => errRef.current?.focus(), 0);
    } finally {
      setBusy(false);
    }
  };
  const input = 'w-full rounded-xl border border-line bg-card px-3 py-2.5 text-heading';
  return (
    <form onSubmit={send} className="relative flex flex-col gap-3 rounded-3xl border border-line bg-card p-5 shadow-sm sm:p-6" aria-labelledby="as-req" data-testid="request-form">
      <div>
        <h2 id="as-req" className="scroll-mt-24 text-xl font-extrabold text-heading">
          Request this agent
        </h2>
        <p className="text-sm text-body">Free to ask. TiEEdu replies with a quote and sets it up for you.</p>
      </div>
      <Field label="Company or organisation">
        <input required value={f.company} onChange={set('company')} className={input} autoComplete="organization" name="company" />
      </Field>
      <Field label="Your name">
        <input required value={f.contact_name} onChange={set('contact_name')} className={input} autoComplete="name" name="contact_name" />
      </Field>
      <Field label="Work email">
        <input required type="email" value={f.email} onChange={set('email')} className={input} autoComplete="email" name="email" />
      </Field>
      <Field label="Phone (optional)">
        <input type="tel" value={f.phone} onChange={set('phone')} className={input} autoComplete="tel" name="phone" />
      </Field>
      <Field label="What do you need it for?">
        <textarea required rows={4} value={f.need} onChange={set('need')} className={input} name="need" placeholder="For example: answer our customers’ order questions on WhatsApp, in Hindi and English." />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="When">
          <select value={f.timeline} onChange={set('timeline')} className={input} name="timeline">
            {QUOTE_TIMELINES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Budget">
          <select value={f.budget} onChange={set('budget')} className={input} name="budget">
            {QUOTE_BUDGETS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {/* Bots fill every field; people never see this one. */}
      <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden>
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} name="website" />
        </label>
      </div>
      <label className="flex items-start gap-2 text-sm text-body">
        <input type="checkbox" checked={f.consent} onChange={set('consent')} className="mt-1 h-4 w-4" name="consent" />
        TiEEdu may contact me about this request. My details are shared with no one else, including the maker.
      </label>
      {error && (
        <p ref={errRef} tabIndex={-1} role="alert" className="rounded-xl bg-warning-soft p-3 text-sm font-semibold text-heading">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="rounded-2xl bg-signal px-5 py-3 font-extrabold text-on-primary shadow-[0_3px_0_rgb(var(--rgb-signal-hover))] disabled:opacity-60">
        {busy ? 'Sending…' : 'Send request'}
      </button>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold text-heading">
      {label}
      {children}
    </label>
  );
}

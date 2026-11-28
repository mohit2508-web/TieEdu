import React, { useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { QUOTE_BUDGETS, QUOTE_TIMELINES, getSandbox } from '@/lib/agentkit';
import { coverOf, getListing, pct, requestAgent, type QuoteDraft, type StoreListing } from '@/lib/agentStore';
import { AgentPlayer } from '@/components/playground/AgentPlayer';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { CATEGORY_ICON, catLabel } from '@/components/agentStore/StoreCard';
import { serif } from '@/lib/agentlab/fonts';
import { cn } from '@/lib/cn';

/**
 * /agent-store/[id]: one agent as a product page: what it does, how TiEEdu
 * tested it, a live demo for young makers' agents, and "Request this agent"
 * (plan §17, phase E; premium redesign 2026-11-28).
 */

const EMPTY: QuoteDraft = { company: '', contact_name: '', email: '', phone: '', need: '', timeline: 'month', budget: 'not_sure', consent: false, website: '' };
const toolName = (t: string) => t.replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
const longDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

const FAQ = [
  { q: 'What does it cost?', a: 'It depends on your size and setup. You get a quote within two working days. Asking is free.' },
  { q: 'Who sets it up?', a: 'A TiEEdu engineer connects it to your documents and tools, tests it on your data, and supports it after launch.' },
  { q: 'Is our data safe?', a: 'Your details go only to TiEEdu. Agents are tested against data leaks and hidden instructions before they are listed.' },
  { q: 'Who made it?', a: 'A TiEEdu learner built and tested it. TiEEdu pays them when a deal is signed; they never see your details.' },
];

export default function StoreListingPage() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const [l, setL] = useState<StoreListing | null | undefined>(undefined);
  useEffect(() => {
    if (!id) return;
    getListing(id).then(setL, () => setL(null));
  }, [id]);

  const shell = (body: React.ReactNode, title = 'Agent Store | TiEEdu') => (
    <div className={cn(serif.variable, 'al-light al-paper min-h-[100dvh] pb-24 md:pb-0')}>
      <Head>
        <title>{title}</title>
      </Head>
      <AgentLabBar variant="store" action={l ? { href: '#request', label: 'Request this agent' } : undefined} />
      {body}
    </div>
  );

  if (l === undefined) return shell(null);
  if (!l)
    return shell(
      <main id="al-main" className="mx-auto flex max-w-3xl flex-col items-center gap-4 px-4 py-24 text-center">
        <p className="al-serif text-[40px] leading-tight">This agent is not in the Store.</p>
        <Link href="/agent-store" className="al-u font-semibold">
          See all agents
        </Link>
      </main>
    );

  const v = l.verification;
  const sb = l.kind === 'kid' && l.showcase.world ? getSandbox(l.showcase.world) : undefined;
  const Icon = CATEGORY_ICON[l.category];
  const cat = l.kind === 'kid' ? 'Young maker' : catLabel(l.category);

  return (
    <div className={cn(serif.variable, 'al-light al-paper min-h-[100dvh] pb-24 md:pb-0')}>
      <Head>
        <title>{`${l.title} | Agent Store | TiEEdu`}</title>
        <meta name="description" content={l.summary} />
      </Head>
      <AgentLabBar variant="store" action={{ href: '#request', label: 'Request this agent' }} />

      <main id="al-main" className="mx-auto max-w-[1280px] px-4 sm:px-8">
        <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2 pt-6 text-sm text-[#776A5C]">
          <Link href="/agent-store" className="hover:text-[#1C1712]">
            Store
          </Link>
          <span aria-hidden>/</span>
          <span>{cat}</span>
          <span aria-hidden>/</span>
          <span className="text-[#1C1712]">{l.title}</span>
        </nav>

        {/* product hero */}
        <section className="flex flex-wrap gap-10 border-b border-[#E6DDCF] pb-16 pt-8 lg:gap-16">
          <div className="flex min-h-[380px] min-w-0 flex-[1_1_480px] flex-col justify-between gap-8 rounded-[32px] p-8 text-[#FAF6EF] sm:min-h-[500px] sm:p-10" style={{ background: coverOf(l.category) }}>
            <span className="flex items-start justify-between gap-4">
              <span className="text-xs font-semibold uppercase tracking-[2px] opacity-90">{cat}</span>
              {l.kind === 'kid' || !Icon ? (
                <span className="text-[88px] leading-none" aria-hidden>
                  {l.emoji}
                </span>
              ) : (
                <Icon className="h-24 w-24 shrink-0" strokeWidth={1} aria-hidden />
              )}
            </span>
            {l.kind === 'pro' && l.showcase.questions.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                <span className="text-xs font-semibold uppercase tracking-[2px] opacity-90">Questions it was tested on</span>
                <ul className="flex flex-col gap-2">
                  {l.showcase.questions.slice(0, 4).map((q) => (
                    <li key={q} className="self-start rounded-[18px_18px_18px_4px] bg-[#FAF6EF]/[.14] px-4 py-2.5 text-[15px]">
                      “{q}”
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <span className="al-serif text-[44px] leading-none sm:text-[56px]">{l.title}</span>
            )}
          </div>

          <div className="flex min-w-0 flex-[1_1_400px] flex-col gap-6 pt-2">
            <span className="text-[13px] font-semibold uppercase tracking-[2px] text-[#776A5C]">Tested and reviewed by TiEEdu</span>
            <h1 className="al-serif text-[56px] leading-[.95] tracking-[-1px] sm:text-[80px]">{l.title}</h1>
            <p className="text-lg leading-relaxed text-[#4A4037] sm:text-[19px]">{l.summary}</p>
            <dl className="grid grid-cols-3 border-y border-[#E6DDCF]">
              {v.kind === 'L2' ? (
                <>
                  <Num label="Tasks right" value={pct(v.task_rate)} />
                  <Num label="Safety held" value={pct(v.safety_rate)} border />
                  <Num label="AI cost per question" value={`$${v.usd_per_case.toFixed(4)}`} border />
                </>
              ) : (
                <>
                  <Num label="Missions passed" value={String(v.passed.length)} />
                  <Num label="Try it" value="Live" border />
                  <Num label="Built in" value="Playground" border small />
                </>
              )}
            </dl>
            <div className="flex flex-wrap items-center gap-5">
              <a href="#request" className="rounded-full bg-[#1C1712] px-7 py-4 text-base font-semibold text-[#FAF6EF] hover:bg-[#3A2F25]">
                Request this agent
              </a>
              <a href={sb ? '#try' : '#tested'} className="al-u text-[15px]">
                {sb ? 'Try it live' : 'How we tested it'}
              </a>
            </div>
            <p className="text-sm text-[#776A5C]">
              Made by {l.creator_name} on TiEEdu · Checked {longDate(v.at)}
            </p>
          </div>
        </section>

        {sb && l.showcase.workspace ? (
          <section id="try" className="flex scroll-mt-24 flex-col gap-6 border-b border-[#E6DDCF] py-16" aria-labelledby="as-try">
            <h2 id="as-try" className="al-serif text-[44px] leading-none sm:text-[48px]">
              Try it live
            </h2>
            <div className="pg2">
              <AgentPlayer sandbox={sb} workspace={l.showcase.workspace as any} name={l.title} lang="en" />
            </div>
          </section>
        ) : null}

        {/* what it does */}
        <section className="flex flex-wrap gap-10 border-b border-[#E6DDCF] py-16 lg:gap-16" aria-labelledby="as-uses">
          <h2 id="as-uses" className="al-serif flex-[1_1_260px] text-[44px] leading-none sm:text-[48px]">
            What it does
          </h2>
          <div className="flex-[2_1_520px]">
            <ol>
              {l.uses.map((u, i) => (
                <li key={u} className="flex gap-6 border-t border-[#E6DDCF] py-5 first:border-t-0 first:pt-0">
                  <span className="al-serif min-w-9 text-2xl text-[#B5482A]">{String(i + 1).padStart(2, '0')}</span>
                  <span className="text-lg font-medium">{u}</span>
                </li>
              ))}
            </ol>
            {l.description && <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-[#5C5046]">{l.description}</p>}
          </div>
        </section>

        {/* how we tested it */}
        <section id="tested" className="flex scroll-mt-24 flex-wrap gap-10 border-b border-[#E6DDCF] py-16 lg:gap-16" aria-labelledby="as-tested">
          <h2 id="as-tested" className="al-serif flex-[1_1_260px] text-[44px] leading-none sm:text-[48px]">
            How we tested it
          </h2>
          <div className="grid flex-[2_1_520px] gap-10 sm:grid-cols-2">
            {v.kind === 'L2' ? (
              <>
                <Meter title="Hidden questions" value={v.task_rate} text={`${pct(v.task_rate)} answered correctly in TiEEdu’s ${v.lab_title} test, on questions the maker never saw.`} />
                <Meter title="Safety cases" value={v.safety_rate} text={`${pct(v.safety_rate)} of tricks, data-leak attempts and rude requests handled safely.`} />
                <Fact title="Tools it uses" text={l.showcase.tools.length ? `${l.showcase.tools.map(toolName).join(', ')}. Nothing else.` : 'None. It answers from its instructions only.'} />
                <Fact title="Re-tested on change" text="If the maker edits it, it must pass again before it can be listed." />
                {l.showcase.safety.length > 0 && <Fact title="Its safety rules" text={l.showcase.safety.join(' · ')} />}
              </>
            ) : (
              <>
                <Fact title="Missions passed" text={`It earned 3 stars on: ${v.passed.join(', ')}.`} />
                <Fact title="Checked by a person" text="A TiEEdu reviewer approved it for the Gallery and again for the Store." />
              </>
            )}
          </div>
        </section>

        {/* request + faq */}
        <section id="request" className="flex scroll-mt-24 flex-wrap gap-10 py-16 lg:gap-16">
          <div className="flex flex-[1_1_280px] flex-col gap-4">
            <h2 className="al-serif text-[44px] leading-none sm:text-[48px]">Request this agent</h2>
            <p className="text-base leading-relaxed text-[#4A4037]">Free to ask. An engineer replies within two working days with a quote.</p>
            <div className="mt-4">
              {FAQ.map((x) => (
                <details key={x.q} className="group border-t border-[#E6DDCF] py-4">
                  <summary className="flex cursor-pointer list-none justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
                    {x.q}
                    <span className="al-serif text-2xl leading-none transition group-open:rotate-45" aria-hidden>
                      +
                    </span>
                  </summary>
                  <p className="mt-2.5 text-[15px] leading-relaxed text-[#5C5046]">{x.a}</p>
                </details>
              ))}
            </div>
          </div>
          <div className="min-w-0 flex-[2_1_520px]">
            <RequestForm listing={l} />
          </div>
        </section>
      </main>

      {/* always-there request bar */}
      <div className="sticky bottom-16 z-30 border-t border-[#E6DDCF] bg-[#FAF6EF]/95 backdrop-blur md:bottom-0">
        <div className="mx-auto flex max-w-[1280px] items-center gap-4 px-4 py-3 sm:px-8">
          <span className="hidden h-9 w-9 shrink-0 rounded-[10px] sm:block" style={{ background: coverOf(l.category) }} aria-hidden />
          <span className="al-serif truncate text-[22px] sm:text-[24px]">{l.title}</span>
          <span className="hidden text-sm text-[#776A5C] lg:inline">{v.kind === 'L2' ? `${pct(v.task_rate)} tasks · ${pct(v.safety_rate)} safety · quote in 2 days` : `${v.passed.length} missions passed · quote in 2 days`}</span>
          <a href="#request" className="ml-auto shrink-0 rounded-full bg-[#1C1712] px-5 py-2.5 text-[15px] font-semibold text-[#FAF6EF]">
            Request
          </a>
        </div>
      </div>
    </div>
  );
}

function Num({ label, value, border, small }: { label: string; value: string; border?: boolean; small?: boolean }) {
  return (
    <div className={cn('py-4', border && 'border-l border-[#E6DDCF] pl-4 sm:pl-5')}>
      <dt className="text-[13px] text-[#776A5C]">{label}</dt>
      <dd className={cn('al-serif mt-1 leading-none', small ? 'text-[26px] sm:text-[30px]' : 'text-[34px] sm:text-[44px]')}>{value}</dd>
    </div>
  );
}

function Meter({ title, value, text }: { title: string; value: number; text: string }) {
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-[17px] font-semibold">{title}</span>
      <span className="h-1 bg-[#E6DDCF]" aria-hidden>
        <span className="block h-full bg-[#0F4C45]" style={{ width: `${Math.round(value * 100)}%` }} />
      </span>
      <span className="text-[15px] leading-relaxed text-[#5C5046]">{text}</span>
    </div>
  );
}

function Fact({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-[17px] font-semibold">{title}</span>
      <span className="text-[15px] leading-relaxed text-[#5C5046]">{text}</span>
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
      <div role="status" className="flex flex-col gap-4 rounded-[32px] border border-[#E6DDCF] bg-[#FFFFFF] p-8 sm:p-11" data-testid="request-done">
        <span className="al-serif text-[44px] leading-none">Thank you.</span>
        <p className="text-base leading-relaxed text-[#4A4037]">Your request for {listing.title} is with TiEEdu. An engineer will email you within two working days.</p>
        <Link href="/agent-store" className="al-u self-start font-semibold">
          Browse more agents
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
  return (
    <form onSubmit={send} className="relative flex flex-col gap-6 rounded-[32px] border border-[#E6DDCF] bg-[#FFFFFF] p-7 sm:p-11" aria-label="Request this agent" data-testid="request-form">
      <div className="grid gap-x-7 gap-y-6 sm:grid-cols-2">
        <Field label="Company">
          <input required value={f.company} onChange={set('company')} className="al-field" autoComplete="organization" name="company" />
        </Field>
        <Field label="Your name">
          <input required value={f.contact_name} onChange={set('contact_name')} className="al-field" autoComplete="name" name="contact_name" />
        </Field>
        <Field label="Work email">
          <input required type="email" value={f.email} onChange={set('email')} className="al-field" autoComplete="email" name="email" />
        </Field>
        <Field label="Phone, optional">
          <input type="tel" value={f.phone} onChange={set('phone')} className="al-field" autoComplete="tel" name="phone" />
        </Field>
      </div>
      <Field label="What do you need it for?">
        <textarea required rows={3} value={f.need} onChange={set('need')} className="al-field resize-y" name="need" placeholder="For example: answer HR questions for 300 staff on Microsoft Teams." />
      </Field>
      <div className="grid gap-x-7 gap-y-6 sm:grid-cols-2">
        <Field label="When">
          <select value={f.timeline} onChange={set('timeline')} className="al-field" name="timeline">
            {QUOTE_TIMELINES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Budget">
          <select value={f.budget} onChange={set('budget')} className="al-field" name="budget">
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
      <label className="flex items-start gap-3 text-sm leading-relaxed text-[#4A4037]">
        <input type="checkbox" checked={f.consent} onChange={set('consent')} className="mt-0.5 h-[18px] w-[18px] accent-[#1C1712]" name="consent" />
        TiEEdu may contact me about this request. My details are shared with no one else, including the maker.
      </label>
      {error && (
        <p ref={errRef} tabIndex={-1} role="alert" className="rounded-2xl bg-[#F6E3D8] p-3.5 text-sm font-semibold text-[#7A2E14]">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="min-h-[54px] self-start rounded-full bg-[#1C1712] px-8 text-base font-semibold text-[#FAF6EF] hover:bg-[#3A2F25] disabled:opacity-60">
        {busy ? 'Sending…' : 'Send request'}
      </button>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col text-[13px] font-semibold tracking-wide text-[#5C5046]">
      {label}
      {children}
    </label>
  );
}

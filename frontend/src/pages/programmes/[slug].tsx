import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { pp, rupees } from '@/lib/ppApi';

/**
 * tieedu.in/programmes/<slug> — the selling page for a company readiness
 * programme (plan §17.3, §18.5). Two audiences: universities (book a demo;
 * prices only if the owner made them public) and individual students (buy,
 * with the Interview Sprint as an add-on). The learning itself happens on
 * prep.tieedu.in with a separate account.
 */

interface Plan { id: string; audience: 'university' | 'individual'; kind: 'plan' | 'addon'; key: string; name: string; blurb: string; features: string[]; validity_days: number; min_seats?: number; price_paise: number | null }
interface Prog {
  slug: string; name: string; company: string; tagline: string; disclaimer: string;
  landing: { headline?: string; points?: string[]; promise?: string };
  dates: { key: string; label: string; date: string }[];
  roles: { key: string; label: string; blurb: string }[];
  rounds: { key: string; label: string; type: string; detail: string }[];
  weeks: number;
  tiers: { key: string; label: string; target: string }[];
  plans: Plan[];
}

const PREP_URL = (process.env.NEXT_PUBLIC_PREP_PORTAL_URL || 'https://prep.tieedu.in').replace(/\/+$/, '');

function loadRazorpay(): Promise<void> {
  return new Promise((resolve, reject) => {
    if ((window as any).Razorpay) return resolve();
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Payment window could not be loaded.'));
    document.head.appendChild(s);
  });
}

export default function ProgrammePage() {
  const router = useRouter();
  const slug = String(router.query.slug || '');
  const [p, setP] = useState<Prog | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState<'university' | 'individual'>('university');

  useEffect(() => {
    if (!slug) return;
    pp<Prog>(`/public/programmes/${encodeURIComponent(slug)}`).then(setP).catch(() => setNotFound(true));
    if (router.query.for === 'students') setTab('individual');
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  if (notFound) return <div className="mx-auto max-w-xl px-4 py-20 text-center"><h1 className="text-xl font-semibold">Programme not found</h1></div>;
  if (!p) return <div className="py-20 text-center text-sm text-slate-500">Loading…</div>;

  const uni = p.plans.filter((x) => x.audience === 'university');
  const ind = p.plans.filter((x) => x.audience === 'individual');

  return (
    <div className="bg-[#fbfaf7] dark:bg-slate-950">
      <Head>
        <title>{`${p.name} readiness programme · TiEEdu`}</title>
        <meta name="description" content={p.tagline || p.landing.headline || p.name} />
      </Head>

      <section className="mx-auto max-w-6xl px-4 pb-10 pt-12 md:pt-16">
        <p className="text-sm font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">{p.company} · Plan · Train · Test · Track</p>
        <h1 className="mt-3 max-w-3xl text-4xl font-bold leading-tight tracking-tight md:text-5xl">{p.landing.headline || p.name}</h1>
        {p.tagline && <p className="mt-4 max-w-2xl text-lg text-slate-600 dark:text-slate-300">{p.tagline}</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <a href="#plans" onClick={() => setTab('university')} className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white dark:bg-white dark:text-slate-900">For universities</a>
          <a href="#plans" onClick={() => setTab('individual')} className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold dark:border-slate-700">For students</a>
        </div>
        {p.dates.length > 0 && (
          <div className="mt-8 flex flex-wrap gap-3">
            {p.dates.map((d) => (
              <div key={d.key} className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs text-slate-500">{d.label}</p>
                <p className="font-semibold">{new Date(d.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}*</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {(p.landing.points || []).length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-8">
          <div className="grid gap-4 md:grid-cols-2">
            {(p.landing.points || []).map((x, i) => (
              <div key={i} className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">{i + 1}</span>
                <p className="text-[15px]">{x}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-4 py-8">
        <div className="grid gap-6 md:grid-cols-3">
          <div>
            <h2 className="text-lg font-semibold">How the exam works</h2>
            <ul className="mt-3 space-y-3">
              {p.rounds.map((r) => <li key={r.key}><p className="font-medium">{r.label}</p><p className="text-sm text-slate-600 dark:text-slate-400">{r.detail}</p></li>)}
            </ul>
          </div>
          <div>
            <h2 className="text-lg font-semibold">Roles it leads to</h2>
            <ul className="mt-3 space-y-3">
              {p.roles.map((r) => <li key={r.key}><p className="font-medium">{r.label}</p><p className="text-sm text-slate-600 dark:text-slate-400">{r.blurb}</p></li>)}
            </ul>
          </div>
          <div>
            <h2 className="text-lg font-semibold">Every student gets a track</h2>
            <ul className="mt-3 space-y-3">
              {p.tiers.map((t) => <li key={t.key}><p className="font-medium">{t.label}</p><p className="text-sm text-slate-600 dark:text-slate-400">{t.target}</p></li>)}
            </ul>
            <p className="mt-3 text-sm text-slate-500">{p.weeks} weeks · a mock every week on TiEEdu Exam</p>
          </div>
        </div>
      </section>

      <section id="plans" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-10">
        <div className="mb-6 inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900" role="tablist">
          {(['university', 'individual'] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === t ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-600'}`}>
              {t === 'university' ? 'For universities' : 'For students'}
            </button>
          ))}
        </div>
        {tab === 'university' ? <University plans={uni} programmeSlug={p.slug} /> : <Individual plans={ind} slug={p.slug} />}
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16">
        {p.landing.promise && <p className="rounded-xl bg-slate-100 p-4 text-sm text-slate-700 dark:bg-slate-900 dark:text-slate-300">{p.landing.promise}</p>}
        <p className="mt-4 text-xs text-slate-500">* Dates follow last season&apos;s pattern and may change; check the official notice. {p.disclaimer}</p>
      </section>
    </div>
  );
}

function PlanCard({ plan, children }: React.PropsWithChildren<{ plan: Plan }>) {
  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
      <h3 className="text-lg font-semibold">{plan.name}</h3>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{plan.blurb}</p>
      <ul className="mt-4 flex-1 space-y-1.5 text-sm">
        {plan.features.map((f) => <li key={f} className="flex gap-2"><span className="text-emerald-600">✓</span>{f}</li>)}
      </ul>
      {children}
    </div>
  );
}

function University({ plans, programmeSlug }: { plans: Plan[]; programmeSlug: string }) {
  const [f, setF] = useState({ college: '', contact_name: '', email: '', phone: '', city: '', students: '', message: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const main = plans.filter((x) => x.kind === 'plan');
  const addons = plans.filter((x) => x.kind === 'addon');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await pp('/public/leads', { body: { ...f, students: Number(f.students) || 0, message: `[${programmeSlug}] ${f.message}` } });
      setMsg('Thank you. The TiEEdu team will contact you within one working day to set up a demo.');
    } catch (err: any) {
      setMsg(err?.message || 'Could not send. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950';
  return (
    <div className="space-y-8">
      {main.length > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          {main.map((pl) => (
            <PlanCard key={pl.id} plan={pl}>
              <p className="mt-4 text-sm text-slate-500">{pl.price_paise !== null ? `${rupees(pl.price_paise)} per student` : 'Price on request'}{pl.min_seats ? ` · from ${pl.min_seats} students` : ''}</p>
            </PlanCard>
          ))}
        </div>
      )}
      {addons.map((a) => (
        <div key={a.id} className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5 dark:border-indigo-900 dark:bg-indigo-950/30">
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">Add-on</p>
          <h3 className="mt-1 font-semibold">{a.name}</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400">{a.blurb} Pay only for students who clear the first round, or for the whole batch.</p>
        </div>
      ))}
      <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-2">
        <h3 className="text-lg font-semibold md:col-span-2">Book a demo for your college</h3>
        <input required className={field} placeholder="College / university" value={f.college} onChange={(e) => setF({ ...f, college: e.target.value })} />
        <input required className={field} placeholder="Your name and role (e.g. TPO)" value={f.contact_name} onChange={(e) => setF({ ...f, contact_name: e.target.value })} />
        <input required type="email" className={field} placeholder="Official email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input className={field} placeholder="Phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <input className={field} placeholder="City" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
        <input type="number" min={0} className={field} placeholder="Students in the batch" value={f.students} onChange={(e) => setF({ ...f, students: e.target.value })} />
        <textarea className={`${field} md:col-span-2`} rows={3} placeholder="Anything we should know (optional)" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />
        <div className="flex items-center gap-3 md:col-span-2">
          <button disabled={busy} className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60 dark:bg-white dark:text-slate-900">{busy ? 'Sending…' : 'Book a demo'}</button>
          {msg && <p className="text-sm" role="status">{msg}</p>}
        </div>
      </form>
    </div>
  );
}

function Individual({ plans, slug }: { plans: Plan[]; slug: string }) {
  const main = plans.filter((x) => x.kind === 'plan' && x.price_paise !== null);
  const addon = plans.find((x) => x.kind === 'addon');
  const [planId, setPlanId] = useState(main[0]?.id || '');
  const [withAddon, setWithAddon] = useState(false);
  const [sprintOnly, setSprintOnly] = useState(false);
  const [buyer, setBuyer] = useState({ name: '', email: '', phone: '' });
  const [msg, setMsg] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);

  if (!main.length && !addon) return <p className="text-sm text-slate-500">Individual plans are not on sale yet. Check back soon.</p>;
  const chosen = sprintOnly ? addon : main.find((x) => x.id === planId);
  const total = (chosen?.price_paise || 0) + (!sprintOnly && withAddon && addon ? addon.price_paise || 0 : 0);

  const buy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chosen) return;
    setBusy(true);
    setMsg('');
    try {
      const r = await pp<any>(`/public/programmes/${encodeURIComponent(slug)}/buy`, {
        body: { ...buyer, plan_id: chosen.id, addon_ids: !sprintOnly && withAddon && addon ? [addon.id] : [] },
      });
      if (r.gateway !== 'razorpay') {
        setMsg(r.message);
        return;
      }
      await loadRazorpay();
      const rzp = new (window as any).Razorpay({
        key: r.key_id,
        order_id: r.order_id,
        amount: r.amount_paise,
        currency: 'INR',
        name: 'TiEEdu',
        description: chosen.name,
        prefill: { name: buyer.name, email: buyer.email, contact: buyer.phone },
        handler: async (resp: any) => {
          try {
            const v = await pp<any>(`/public/purchases/${r.purchase_id}/verify`, { body: { order_id: resp.razorpay_order_id, payment_id: resp.razorpay_payment_id, signature: resp.razorpay_signature } });
            if (v.set_password_token) setLink(`${PREP_URL}/set-password?token=${encodeURIComponent(v.set_password_token)}`);
            setMsg('Payment received. Your prep account is ready.');
          } catch (err: any) {
            setMsg(`${err?.message || 'We could not confirm the payment.'} If money was taken, write to the TiEEdu team with your payment id.`);
          }
        },
      });
      rzp.open();
    } catch (err: any) {
      setMsg(err?.message || 'Could not start the payment.');
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950';
  return (
    <div className="grid gap-6 md:grid-cols-5">
      <div className="space-y-4 md:col-span-3">
        <div className="grid gap-4 sm:grid-cols-2">
          {main.map((pl) => (
            <label key={pl.id} className={`cursor-pointer ${!sprintOnly && planId === pl.id ? 'ring-2 ring-slate-900 dark:ring-white' : ''} rounded-2xl`}>
              <input type="radio" name="plan" className="sr-only" checked={!sprintOnly && planId === pl.id} onChange={() => { setPlanId(pl.id); setSprintOnly(false); }} />
              <PlanCard plan={pl}><p className="mt-4 text-2xl font-bold">{rupees(pl.price_paise)}</p></PlanCard>
            </label>
          ))}
        </div>
        {addon && addon.price_paise !== null && (
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5 dark:border-indigo-900 dark:bg-indigo-950/30">
            <label className="flex items-start gap-3">
              <input type="checkbox" className="mt-1" checked={!sprintOnly && withAddon} disabled={sprintOnly} onChange={(e) => setWithAddon(e.target.checked)} />
              <span><span className="font-semibold">Add {addon.name} ({rupees(addon.price_paise)})</span><br /><span className="text-sm text-slate-600 dark:text-slate-400">{addon.blurb}</span></span>
            </label>
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={sprintOnly} onChange={(e) => setSprintOnly(e.target.checked)} /> I only want the {addon.name} (I already cleared the first round)
            </label>
          </div>
        )}
      </div>
      <form onSubmit={buy} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 md:col-span-2">
        <h3 className="text-lg font-semibold">Buy for myself</h3>
        <input required className={field} placeholder="Full name" value={buyer.name} onChange={(e) => setBuyer({ ...buyer, name: e.target.value })} />
        <input required type="email" className={field} placeholder="Email (your prep login)" value={buyer.email} onChange={(e) => setBuyer({ ...buyer, email: e.target.value })} />
        <input className={field} placeholder="Phone" value={buyer.phone} onChange={(e) => setBuyer({ ...buyer, phone: e.target.value })} />
        <div className="flex items-baseline justify-between border-t border-slate-100 pt-3 dark:border-slate-800"><span className="text-sm text-slate-500">Total</span><span className="text-2xl font-bold">{rupees(total)}</span></div>
        <button disabled={busy || !chosen} className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white disabled:opacity-60 dark:bg-white dark:text-slate-900">{busy ? 'Please wait…' : 'Pay and start'}</button>
        <p className="text-xs text-slate-500">You will learn on prep.tieedu.in with a separate login. If your college already gives you this programme, ask your TPO instead.</p>
        {msg && <p className="text-sm" role="status">{msg}</p>}
        {link && <a href={link} className="block rounded-lg bg-emerald-600 py-2.5 text-center text-sm font-semibold text-white">Set your password</a>}
      </form>
    </div>
  );
}

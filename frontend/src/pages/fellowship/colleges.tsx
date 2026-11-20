import React, { useState } from 'react';
import Head from 'next/head';
import { CheckCircle2 } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { API_BASE_URL } from '@/lib/api';
import { LEGAL } from '@/lib/legal';

/**
 * For colleges: how the Final Year Fellowship runs, and a "Book a call" form
 * that creates a lead in the HQ sales CRM (plan §4.2, §5). The copy makes no
 * promise of jobs, placements or salaries; outcomes are published only after
 * a cohort ends, from numbers students confirm themselves.
 */

const STEPS = [
  { title: 'Entry assessment', text: 'Every final-year student takes the same test in your lab. It is double-scored, and results are released only after a second person checks them.' },
  { title: 'Three tracks', text: 'Each student is mapped to the Standard, Development or Forward Deployed Engineer track by the test, with reviews at weeks 4 and 8.' },
  { title: 'About 500 hours of practice', text: 'Daily lab blocks with mentors, eight graded milestones, vivas, and AI agents built and tested against hidden cases.' },
  { title: 'Certification', text: 'A published seven-condition bar. Certificates carry their evidence and a public verify page.' },
];

const TIMELINE = [
  ['Week 1', 'Call, fit check and a demo with the GLA case study'],
  ['Week 2', 'Proposal and MoU'],
  ['Weeks 3–6', 'Lab audit, roll list, student registration, entry test'],
  ['After that', 'The lab starts; you get a weekly report with totals for the batch'],
];

export default function FellowshipForColleges() {
  const [f, setF] = useState({ college_name: '', city: '', website: '', name: '', role: '', email: '', phone: '', final_year_size: '', message: '', consent: false, company_website: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);
  const field = 'w-full h-11 rounded-xl border border-line bg-[var(--bg-surface)] px-3 text-base text-heading focus:border-signal focus:outline-none focus:ring-4 focus:ring-signal/10';
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setState('sending');
    try {
      const res = await fetch(`${API_BASE_URL}/fellowship/colleges/lead`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, final_year_size: f.final_year_size ? Number(f.final_year_size) : null }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Could not send. Try again in a minute.');
      setState('done');
    } catch (err: any) {
      setError(err.message);
      setState('idle');
    }
  };

  return (
    <>
      <Head>
        <title>{`The Final Year Fellowship for colleges · ${LEGAL.brand}`}</title>
        <meta name="description" content="How TiEEdu runs the Final Year Fellowship in your college lab: entry assessment, three tracks, about 500 hours of practice, and certification against a published bar." />
        <link key="canonical" rel="canonical" href={`${LEGAL.siteUrl}/fellowship/colleges`} />
      </Head>
      <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <header className="max-w-3xl">
          <p className="eyebrow">For colleges</p>
          <h1 className="mt-1 font-display text-4xl font-extrabold tracking-tight text-heading sm:text-5xl">The Final Year Fellowship, run in your lab</h1>
          <p className="mt-3 text-lg leading-relaxed text-body">A structured final year for every student: tested, placed on the right track, trained for about 500 hours, and certified against a bar anyone can check.</p>
        </header>

        <section className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <div key={s.title} className="rounded-2xl border border-line bg-[var(--bg-surface)] p-5">
              <p className="font-mono text-xs text-[--text-muted]">0{i + 1}</p>
              <h2 className="mt-1 font-display text-lg font-bold text-heading">{s.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-body">{s.text}</p>
            </div>
          ))}
        </section>

        <section className="mt-10 grid gap-8 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-heading">What the college gets</h2>
            <ul className="mt-3 space-y-2 text-body">
              {['Mentors and teaching assistants in your lab', 'A weekly report with totals for the batch (never individual scores)', 'A College Advisor who owns every step of the set-up', 'Student data handled under the DPDP Act, with each student’s own consent'].map((x) => (
                <li key={x} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" /> {x}
                </li>
              ))}
            </ul>
            <h2 className="mt-8 font-display text-2xl font-bold text-heading">How the set-up runs</h2>
            <ol className="mt-3 space-y-2 text-body">
              {TIMELINE.map(([w, t]) => (
                <li key={w}>
                  <span className="font-semibold text-heading">{w}:</span> {t}
                </li>
              ))}
            </ol>
            <p className="mt-6 text-sm text-[--text-muted]">Interviews, offers and joinings depend on each student and on employers. We publish real numbers after each cohort ends, confirmed by the students themselves, and make no promise of any job, placement or salary.</p>
          </div>

          <div className="rounded-2xl border border-line bg-[var(--bg-surface)] p-5 sm:p-6">
            <h2 className="font-display text-2xl font-bold text-heading">Book a call</h2>
            {state === 'done' ? (
              <p className="mt-3 text-body">Thank you. Someone from our team will contact you within two working days.</p>
            ) : (
              <form onSubmit={submit} className="mt-4 space-y-3">
                <input className={field} required placeholder="College name" value={f.college_name} onChange={(e) => setF({ ...f, college_name: e.target.value })} aria-label="College name" />
                <div className="grid gap-3 sm:grid-cols-2">
                  <input className={field} placeholder="City" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} aria-label="City" />
                  <input className={field} placeholder="College website" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} aria-label="College website" />
                  <input className={field} required placeholder="Your name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Your name" />
                  <input className={field} placeholder="Your role (TPO, Dean…)" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} aria-label="Your role" />
                  <input className={field} required type="email" placeholder="Work email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} aria-label="Work email" />
                  <input className={field} placeholder="Phone (optional)" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} aria-label="Phone" />
                  <input className={field} inputMode="numeric" placeholder="Final-year students (about)" value={f.final_year_size} onChange={(e) => setF({ ...f, final_year_size: e.target.value.replace(/\D/g, '') })} aria-label="Final-year students" />
                </div>
                <textarea className={`${field} h-24 py-2`} placeholder="Anything we should know (optional)" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} aria-label="Message" />
                <input type="text" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" value={f.company_website} onChange={(e) => setF({ ...f, company_website: e.target.value })} />
                <label className="flex items-start gap-2 text-sm text-body">
                  <input type="checkbox" className="mt-1" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />
                  TiEEdu may contact me by email or phone about this request. I can ask to stop at any time.
                </label>
                {error && <p className="text-sm font-semibold text-danger">{error}</p>}
                <button type="submit" disabled={state === 'sending'} className="btn btn-primary w-full focus-ring">
                  {state === 'sending' ? 'Sending…' : 'Request a call'}
                </button>
              </form>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Download, MessageCircle } from 'lucide-react';
import { LEAD_BOARDS, LEAD_INTERESTS, LEAD_ROLES, LEAD_SIZES, LEAD_TIMES, sendSchoolLead, type LeadDraft } from '@/lib/schoolLeads';
import { SCHOOLS_CONTACT } from '@/lib/schools/content';

/**
 * The /schools demo form (SCHOOLS_LANDING_PAGE_PLAN.md §6). Short on phones:
 * school, city, name, phone and role are required; the rest helps us prepare.
 */

const EMPTY: LeadDraft = {
  school: '',
  city: '',
  state: '',
  board: 'cbse',
  size: '',
  classes: '',
  interest: 'all',
  role: 'principal',
  name: '',
  phone: '',
  email: '',
  time: 'any',
  message: '',
  source: 'form',
  consent: false,
  website: '',
};

const field = 'w-full rounded-xl border border-[#D8CDB8] bg-[#FFFFFF] px-3.5 py-3 text-[15px] text-[#16201B] outline-none transition placeholder:text-[#7C857F] focus:border-[#0E4D3C] focus:ring-2 focus:ring-[#0E4D3C]/20';
const lbl = 'flex flex-col gap-1.5 text-sm font-semibold text-[#16201B]';

export function SchoolLeadForm({ source = 'form', preset }: { source?: string; preset?: Partial<LeadDraft> }) {
  const [d, setD] = useState<LeadDraft>({ ...EMPTY, ...preset, source });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const set = (k: keyof LeadDraft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setD((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await sendSchoolLead({ ...d, source: d.source || source });
      setDone(true);
    } catch (err: any) {
      setError(err.message || 'That did not work. Try again, or WhatsApp us.');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="flex flex-col gap-5 rounded-[28px] border border-[#E7DDCB] bg-[#FFFDF8] p-7 sm:p-9" role="status" data-testid="school-lead-done">
        <CheckCircle2 className="h-12 w-12 text-[#0E4D3C]" strokeWidth={1.6} aria-hidden />
        <h3 className="al-serif text-[38px] leading-[1.05] text-[#16201B]">Thank you. We will call you within one working day.</h3>
        <p className="text-[16px] leading-relaxed text-[#4F5A54]">
          Someone from the TiEEdu schools team will call or WhatsApp <b className="text-[#16201B]">{d.phone}</b> to fix a time for your demo. Meanwhile, the school book has everything in one place.
        </p>
        <div className="flex flex-wrap gap-3">
          <a href="/books/agent-lab-for-schools.pdf" download className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#0E4D3C] px-6 py-3 text-[15px] font-semibold text-[#FAF6EE] hover:bg-[#0A3A2D]">
            <Download className="h-4 w-4" aria-hidden /> Download the school book (PDF)
          </a>
          <Link href="/playground/start" className="inline-flex min-h-[48px] items-center rounded-full border border-[#16201B] px-6 py-3 text-[15px] font-semibold text-[#16201B] hover:bg-[#16201B] hover:text-[#FAF6EE]">
            Try the first mission yourself
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5 rounded-[28px] border border-[#E7DDCB] bg-[#FFFDF8] p-6 shadow-[0_30px_60px_-40px_rgba(22,32,27,.45)] sm:p-8" data-testid="school-lead-form" noValidate>
      <div className="flex flex-col gap-1.5">
        <h3 className="al-serif text-[34px] leading-[1.05] text-[#16201B] sm:text-[40px]">Book a free demo</h3>
        <p className="text-[15px] text-[#4F5A54]">30 minutes, online or at your school. No cost, no obligation.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={`${lbl} sm:col-span-2`}>
          School name
          <input required value={d.school} onChange={set('school')} autoComplete="organization" placeholder="e.g. Sunrise Public School" className={field} />
        </label>
        <label className={lbl}>
          City
          <input required value={d.city} onChange={set('city')} autoComplete="address-level2" placeholder="City" className={field} />
        </label>
        <label className={lbl}>
          State
          <input value={d.state} onChange={set('state')} autoComplete="address-level1" placeholder="State" className={field} />
        </label>
        <label className={lbl}>
          Your name
          <input required value={d.name} onChange={set('name')} autoComplete="name" placeholder="Full name" className={field} />
        </label>
        <label className={lbl}>
          Your role
          <select value={d.role} onChange={set('role')} className={field}>
            {LEAD_ROLES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className={lbl}>
          Mobile (WhatsApp)
          <input required type="tel" inputMode="tel" value={d.phone} onChange={set('phone')} autoComplete="tel" placeholder="10-digit number" className={field} />
        </label>
        <label className={lbl}>
          Email <span className="font-normal text-[#5F6A64]">(optional)</span>
          <input type="email" value={d.email} onChange={set('email')} autoComplete="email" placeholder="name@school.in" className={field} />
        </label>
        <label className={lbl}>
          Board
          <select value={d.board} onChange={set('board')} className={field}>
            {LEAD_BOARDS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className={lbl}>
          School size
          <select value={d.size} onChange={set('size')} className={field}>
            <option value="">Choose</option>
            {LEAD_SIZES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className={lbl}>
          Most interested in
          <select value={d.interest} onChange={set('interest')} className={field}>
            {LEAD_INTERESTS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className={lbl}>
          Best time to call
          <select value={d.time} onChange={set('time')} className={field}>
            {LEAD_TIMES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className={`${lbl} sm:col-span-2`}>
          Anything we should know? <span className="font-normal text-[#5F6A64]">(optional)</span>
          <textarea rows={3} value={d.message} onChange={set('message')} placeholder="Classes you want to start with, computer lab, questions…" className={`${field} resize-y`} />
        </label>
        {/* Hidden from people; bots fill it. */}
        <label className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
          Website
          <input tabIndex={-1} autoComplete="off" value={d.website} onChange={set('website')} />
        </label>
      </div>
      <label className="flex items-start gap-3 text-sm leading-relaxed text-[#4F5A54]">
        <input type="checkbox" checked={d.consent} onChange={set('consent')} className="mt-1 h-5 w-5 shrink-0 accent-[#0E4D3C]" />
        TiEEdu may call, WhatsApp or email me about this demo request. We never share your details.
      </label>
      {error && (
        <p role="alert" className="rounded-xl bg-[#FBE9E7] px-4 py-3 text-sm font-semibold text-[#7A2335]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={busy} className="min-h-[52px] flex-1 rounded-full bg-[#0E4D3C] px-7 py-3.5 text-[16px] font-semibold text-[#FAF6EE] transition hover:bg-[#0A3A2D] disabled:opacity-60 sm:flex-none">
          {busy ? 'Sending…' : 'Book my free demo'}
        </button>
        <a href={SCHOOLS_CONTACT.whatsapp} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-[15px] font-semibold text-[#0E4D3C] underline-offset-4 hover:underline">
          <MessageCircle className="h-4 w-4" aria-hidden /> Or WhatsApp us
        </a>
      </div>
    </form>
  );
}

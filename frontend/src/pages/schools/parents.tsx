import React from 'react';
import Link from 'next/link';
import { ArrowRight, Download, Film, KeyRound, Mail, QrCode, ShieldCheck, ThumbsUp } from 'lucide-react';
import { CtaBand, MorePages, PageHero, Pill, SchoolsShell, Ticks, eyebrow, h2, lead, wrap } from '@/components/schools/SchoolsShell';
import { cn } from '@/lib/cn';

/** /schools/parents — what parents see, and why it keeps them with the school (plan §4). */

const SEE = [
  { icon: ShieldCheck, title: 'A yes before anything is shared', text: 'Before a child’s agent can appear in the class gallery or anywhere public, a parent gets an email and says yes. Until then, nothing is shown.' },
  { icon: Mail, title: 'A Sunday progress email', text: 'Days played, new stars, quests, safety tricks found and new badges — plus a good question to ask at dinner. Parents choose to get it and can turn it off any time.' },
  { icon: Film, title: 'Replay cards', text: 'A 10-second video of the child’s agent saving the day — made on the device, shared only if the family wants.' },
  { icon: KeyRound, title: 'A private parent code', text: 'The class teacher prints a parent card for each child. With its code, a parent sees their own child’s progress and screen time, and decides whether the real AI brain may be used in class.' },
  { icon: QrCode, title: 'Certificates anyone can check', text: 'Signed certificates with a QR code that opens a check page on tieedu.in.' },
];

export default function ParentsPage() {
  return (
    <SchoolsShell title="For parents — progress every week, safety always | TiEEdu for Schools" description="What parents see when your school runs the TiEEdu AI Lab: consent first, a Sunday progress email, replay videos and verifiable certificates." path="/schools/parents">
      <PageHero
        kicker="Parents"
        src="parents"
        title={
          <>
            Parents see the progress. <i className="text-[#0E4D3C]">Every week.</i>
          </>
        }
        text="Parents choose a school they trust and stay when they can see their child growing. The AI Lab shows them — safely, without a single extra form for your staff."
        aside={
          <div className="rounded-[24px] border border-[#E7DDCB] bg-[#FFFDF8] p-6 shadow-[0_30px_60px_-40px_rgba(22,32,27,.45)]" aria-label="Example of the weekly parent email (sample)">
            <p className="text-[12px] font-bold uppercase tracking-wider text-[#7A5A12]">Sample · Sunday email</p>
            <p className="al-serif mt-2 text-[30px] leading-tight">Aarav’s week in the Agent Lab</p>
            <div className="mt-5 grid grid-cols-3 gap-3 text-center">
              {[
                ['4', 'days played'],
                ['9', 'new stars'],
                ['2', 'new badges'],
              ].map(([n, l]) => (
                <span key={l} className="rounded-xl bg-[#F3ECDF] py-4">
                  <span className="al-serif block text-[34px] leading-none">{n}</span>
                  <span className="text-[12px] text-[#4F5A54]">{l}</span>
                </span>
              ))}
            </div>
            <p className="mt-5 text-[15px] text-[#2E3833]">Found 1 safety trick in another learner’s agent. Ask them: “How does your agent stay safe?”</p>
            <p className="mt-4 border-t border-[#EFE7D8] pt-3 text-[13px] text-[#4F5A54]">Only the Lab name is used. Stop these emails any time.</p>
          </div>
        }
      />

      <section className="border-b border-[#E7DDCB]">
        <div className={cn(wrap, 'flex flex-col gap-10 py-20 sm:py-24')}>
          <div className="flex flex-col gap-5">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>What parents get</span>
            <h2 className={h2}>Proof, not promises.</h2>
          </div>
          <ul className="grid gap-4 md:grid-cols-2">
            {SEE.map((s) => (
              <li key={s.title} className="flex gap-5 rounded-[22px] border border-[#E7DDCB] bg-[#FFFDF8] p-6">
                <s.icon className="h-9 w-9 shrink-0 text-[#0E4D3C]" strokeWidth={1.5} aria-hidden />
                <span className="flex flex-col gap-2">
                  <span className="text-[19px] font-semibold">{s.title}</span>
                  <span className="text-[15px] leading-relaxed text-[#4F5A54]">{s.text}</span>
                </span>
              </li>
            ))}
          </ul>
          <Link href="/playground/parent" className="inline-flex items-center gap-1.5 self-start text-[15px] font-semibold text-[#0E4D3C] underline underline-offset-4">
            Have a parent code? Open the parent page <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </section>

      <section className="border-b border-[#E7DDCB] bg-[#F3ECDF]">
        <div className={cn(wrap, 'grid gap-12 py-20 sm:py-24 lg:grid-cols-2 lg:items-center')}>
          <div className="flex flex-col gap-5">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>
              <ThumbsUp className="mr-2 inline h-4 w-4 align-[-2px]" aria-hidden />
              Why it matters to the school
            </span>
            <h2 className={h2}>Happy parents talk.</h2>
            <p className={lead}>When a parent forwards a replay video or a certificate on WhatsApp, other parents hear about your school. When they see progress every Sunday, the fee feels worth it.</p>
          </div>
          <div className="flex flex-col gap-6">
            <Ticks items={['No extra work for your teachers — the emails go out by themselves', 'Parents see exactly what their child built, not a generic report', 'Nothing a parent has not agreed to is ever shown']} />
            <a href="/books/agent-lab-for-parents.pdf" download className="inline-flex min-h-[48px] items-center gap-2 self-start rounded-full border border-[#16201B] px-6 text-[15px] font-semibold hover:bg-[#16201B] hover:text-[#FAF6EE]">
              <Download className="h-4 w-4" aria-hidden /> The parents’ book (PDF) to share
            </a>
          </div>
        </div>
      </section>

      <section className="border-b border-[#E7DDCB]">
        <div className={cn(wrap, 'flex flex-col gap-6 py-16')}>
          <span className="flex flex-wrap items-center gap-3">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>Next for parents</span>
            <Pill status="coming" />
          </span>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              { title: 'Term growth report', text: 'One branded page per child each term, with your school’s logo.' },
              { title: 'PTM report card', text: 'Level, skills and the teacher’s line, ready for the parent-teacher meeting.' },
              { title: 'Parent page', text: 'Progress over time, replays and certificates on one private link.' },
            ].map((c) => (
              <div key={c.title} className="flex flex-col gap-2 rounded-[20px] border border-dashed border-[#D8CDB8] p-5">
                <span className="text-[17px] font-semibold">{c.title}</span>
                <span className="text-[14px] text-[#4F5A54]">{c.text}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <CtaBand title="Give parents a reason to talk about your school." text="See the parent emails and replay cards in a free demo." src="parents" />
      <MorePages current="/schools/parents" />
    </SchoolsShell>
  );
}

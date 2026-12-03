import React from 'react';
import type { GetStaticProps } from 'next';
import Link from 'next/link';
import { BookOpenCheck, ClipboardList, Eye, FileText, LayoutGrid, MonitorPlay, PauseCircle, Printer, Sparkles, UserPlus } from 'lucide-react';
import { CtaBand, MorePages, PageHero, Pill, SchoolsShell, Ticks, eyebrow, h2, lead, wrap } from '@/components/schools/SchoolsShell';
import { PERIOD } from '@/lib/schools/content';
import { cn } from '@/lib/cn';

/** /schools/teachers — what a teacher gets and how a period runs (plan §4). */

const TOOLS = [
  { icon: UserPlus, title: 'A class in two minutes', text: 'Type the class name and your students’ first names. That is all we ask for.' },
  { icon: Printer, title: 'Picture login cards', text: 'Print a card per child. They log in with the class code and three pictures — no email, no phone.' },
  { icon: Eye, title: 'See who is stuck', text: 'Every child’s stars and missions, with the ones who need help on top.' },
  { icon: MonitorPlay, title: 'Run the class live', text: 'Open one mission on every screen and see who is working on what.' },
  { icon: PauseCircle, title: 'Pause all screens', text: 'One button when you need everyone’s attention.' },
  { icon: ClipboardList, title: 'Assignments', text: 'Set the missions for the week; children see them first.' },
];

const PRINTS = ['Lesson sheet', 'Student workbook', 'Exit slips', 'Answer keys', 'Agent Cards for unplugged play', 'Classroom board', 'Badge sheet', 'Teacher guide'];

const LIVE_ROWS = [
  { n: 'Aarav S.', s: 3, w: 'Canteen helper' },
  { n: 'Diya K.', s: 3, w: 'Canteen helper' },
  { n: 'Meera J.', s: 1, w: 'Stuck on “ask first”', stuck: true },
  { n: 'Zoya R.', s: 2, w: 'Canteen helper' },
];

type Unit = { id: string; title: string; grades: string; objectives: string[]; unplugged: string };

export default function TeachersPage({ units }: { units: Unit[] }) {
  return (
    <SchoolsShell title="For teachers — run the AI Lab with no AI expertise | TiEEdu for Schools" description="Lesson plans, slides, printables, picture login cards and a live class view. Your computer teacher runs the TiEEdu AI Lab from day one." path="/schools/teachers">
      <PageHero
        kicker="Teachers"
        src="teachers"
        title={
          <>
            No AI expert needed. <i className="text-[#0E4D3C]">Everything is ready.</i>
          </>
        }
        text="Your computer teacher runs the AI Lab from the first week. Every mission comes with a lesson plan, slides and printables, and the live class view shows exactly who needs help."
        aside={
          <div className="flex flex-col gap-3 rounded-[28px] border border-[#E7DDCB] bg-[#FFFDF8] p-6 shadow-[0_30px_60px_-40px_rgba(22,32,27,.45)]" aria-label="Example of the live class view (sample names)">
            <div className="flex items-center justify-between">
              <span className="text-[16px] font-semibold">Class 6B · live</span>
              <span className="rounded-full bg-[#E3EFE8] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0E4D3C]">Sample</span>
            </div>
            {LIVE_ROWS.map((r) => (
              <div key={r.n} className={cn('flex items-center gap-3 rounded-xl px-3 py-2.5', r.stuck ? 'bg-[#FBEFD9]' : 'bg-[#F6F1E7]')}>
                <span className="grid h-9 w-9 place-items-center rounded-full bg-[#0E4D3C] text-[13px] font-bold text-[#FAF6EE]">{r.n[0]}</span>
                <span className="flex flex-1 flex-col">
                  <span className="text-[15px] font-semibold">{r.n}</span>
                  <span className={cn('text-[13px]', r.stuck ? 'font-semibold text-[#7A5A12]' : 'text-[#4F5A54]')}>{r.w}</span>
                </span>
                <span className="text-[15px] tracking-widest text-[#B98A2E]" aria-label={`${r.s} of 3 stars`}>
                  {'★'.repeat(r.s)}
                  <span className="text-[#D8CDB8]">{'★'.repeat(3 - r.s)}</span>
                </span>
              </div>
            ))}
            <span className="flex gap-2 pt-1">
              <span className="rounded-full bg-[#16201B] px-4 py-2 text-[13px] font-semibold text-[#FAF6EE]">Pause all screens</span>
              <span className="rounded-full border border-[#D8CDB8] px-4 py-2 text-[13px] font-semibold">Open next mission</span>
            </span>
          </div>
        }
      />

      <section className="border-b border-[#E7DDCB]">
        <div className={cn(wrap, 'flex flex-col gap-10 py-20 sm:py-24')}>
          <div className="flex flex-col gap-5">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>Teacher tools</span>
            <h2 className={h2}>Built for a real computer period.</h2>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {TOOLS.map((t) => (
              <li key={t.title} className="flex flex-col gap-3 rounded-[22px] border border-[#E7DDCB] bg-[#FFFDF8] p-6">
                <t.icon className="h-8 w-8 text-[#0E4D3C]" strokeWidth={1.5} aria-hidden />
                <span className="text-[19px] font-semibold">{t.title}</span>
                <span className="text-[15px] leading-relaxed text-[#4F5A54]">{t.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-b border-[#E7DDCB] bg-[#F3ECDF]">
        <div className={cn(wrap, 'grid gap-12 py-20 sm:py-24 lg:grid-cols-2')}>
          <div className="flex flex-col gap-6">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>One period</span>
            <h2 className={h2}>40 minutes, already planned.</h2>
            <ol className="flex flex-col">
              {PERIOD.map((p) => (
                <li key={p.title} className="grid grid-cols-[84px_1fr] gap-4 border-t border-[#DDD1BC] py-4">
                  <span className="al-serif text-[34px] leading-none text-[#0E4D3C]">
                    {p.min}
                    <span className="ml-1 font-sans text-[13px] text-[#4F5A54]">min</span>
                  </span>
                  <span className="flex flex-col gap-1">
                    <span className="text-[17px] font-semibold">{p.title}</span>
                    <span className="text-[15px] text-[#4F5A54]">{p.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex flex-col gap-6">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>
              <Printer className="mr-2 inline h-4 w-4 align-[-2px]" aria-hidden />
              Printables for every unit
            </span>
            <h2 className={h2}>Paper too, not just screens.</h2>
            <p className={lead}>Every unit has an unplugged activity with Agent Cards, so children learn the idea at their desks before they touch a computer.</p>
            <ul className="flex flex-wrap gap-2">
              {PRINTS.map((p) => (
                <li key={p} className="flex items-center gap-2 rounded-full border border-[#DDD1BC] bg-[#FFFDF8] px-4 py-2 text-[15px]">
                  <FileText className="h-4 w-4 text-[#0E4D3C]" aria-hidden /> {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="border-b border-[#E7DDCB]">
        <div className={cn(wrap, 'flex flex-col gap-10 py-20 sm:py-24')}>
          <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
            <div className="flex flex-col gap-5">
              <span className={cn(eyebrow, 'text-[#0E4D3C]')}>
                <BookOpenCheck className="mr-2 inline h-4 w-4 align-[-2px]" aria-hidden />
                Lesson units
              </span>
              <h2 className={h2}>{units.length} units, ready to teach.</h2>
            </div>
            <p className={lead}>Each unit has objectives, missions, a lesson plan per mission, slides for the smart board, an unplugged activity and answer keys.</p>
          </div>
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" data-testid="units">
            {units.map((u) => (
              <li key={u.id} className="flex flex-col gap-3 rounded-[22px] border border-[#E7DDCB] bg-[#FFFDF8] p-6">
                <span className="text-[12px] font-bold uppercase tracking-wider text-[#7A5A12]">{u.grades}</span>
                <span className="al-serif text-[28px] leading-[1.05]">{u.title}</span>
                <ul className="flex flex-col gap-1.5 text-[14px] text-[#4F5A54]">
                  {u.objectives.map((o) => (
                    <li key={o} className="flex gap-2">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0E4D3C]" aria-hidden />
                      {o}
                    </li>
                  ))}
                </ul>
                <span className="mt-auto border-t border-[#EFE7D8] pt-3 text-[13px] font-semibold text-[#0E4D3C]">Unplugged: {u.unplugged}</span>
              </li>
            ))}
          </ul>
          <Link href="/teach/lessons" className="self-start text-[15px] font-semibold text-[#0E4D3C] underline underline-offset-4">
            Open the lesson plans and printables
          </Link>
        </div>
      </section>

      <section className="border-b border-[#E7DDCB] bg-[#0E4D3C] text-[#FAF6EE]">
        <div className={cn(wrap, 'grid gap-10 py-20 sm:py-24 lg:grid-cols-2 lg:items-center')}>
          <div className="flex flex-col gap-5">
            <span className={cn(eyebrow, 'text-[#E2BF6E]')}>Getting started</span>
            <h2 className="al-serif text-[42px] leading-[1.02] tracking-[-0.5px] sm:text-[60px]">We set it up with your teachers.</h2>
          </div>
          <Ticks tone="dark" items={['We create your classes with you', 'An onboarding session for your teachers before the first period', 'Help on WhatsApp when a teacher is stuck', 'A review at the end of the term']} />
        </div>
      </section>

      <section className="border-b border-[#E7DDCB]">
        <div className={cn(wrap, 'flex flex-col gap-6 py-16')}>
          <span className="flex flex-wrap items-center gap-3">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>
              <Sparkles className="mr-2 inline h-4 w-4 align-[-2px]" aria-hidden />
              Next for teachers
            </span>
            <Pill status="coming" />
          </span>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              { icon: FileText, title: 'AI Teacher Assistant', text: 'Question papers, worksheets, lesson plans and report-card remarks — the teacher always reviews first.' },
              { icon: LayoutGrid, title: 'Homework with auto-check', text: 'Set a mission or a Python task with a due date; marks come in by themselves.' },
              { icon: BookOpenCheck, title: 'AI for Teachers course', text: 'A short course with a teacher certificate.' },
            ].map((c) => (
              <div key={c.title} className="flex flex-col gap-2 rounded-[20px] border border-dashed border-[#D8CDB8] p-5">
                <c.icon className="h-6 w-6 text-[#7A5A12]" strokeWidth={1.5} aria-hidden />
                <span className="text-[17px] font-semibold">{c.title}</span>
                <span className="text-[14px] text-[#4F5A54]">{c.text}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <CtaBand title="Let your teachers see it first." text="Book a free demo for your computer teacher. They will run their first mission in the call." src="teachers" />
      <MorePages current="/schools/teachers" />
    </SchoolsShell>
  );
}

export const getStaticProps: GetStaticProps = async () => {
  const { lessonUnits } = await import('@/lib/schools/stats');
  return { props: { units: lessonUnits() } };
};

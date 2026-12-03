import React from 'react';
import { BarChart3, CalendarCheck, ClipboardCheck, MonitorSmartphone, Presentation, UserRound, Users } from 'lucide-react';
import { CtaBand, MorePages, PageHero, SchoolsShell, Ticks, eyebrow, h2, lead, wrap } from '@/components/schools/SchoolsShell';
import { cn } from '@/lib/cn';

/**
 * /schools/pilot — how a school tries the AI Lab before a full rollout (plan §4).
 * Length, cost and class count are the owner's call (plan §12 item 2), so the
 * page shows the shape of a pilot and what we measure, not terms or dates.
 */

const WEEKS = [
  { when: 'Before', title: 'Demo and plan', text: 'A free demo for the principal and computer teacher. Together we pick the classes and the periods.' },
  { when: 'Week 1', title: 'Set up and onboard', text: 'We create the classes, print the login cards and run an onboarding session for your teachers.' },
  { when: 'Weeks 1–2', title: 'First missions', text: 'Children start in their first world. Your teacher runs the period with our lesson plans and slides.' },
  { when: 'Middle', title: 'Check-in', text: 'We look at progress with your teacher and help the children who are stuck.' },
  { when: 'End', title: 'Results and show-and-tell', text: 'A short report for the principal, and children show their agents to their class.' },
];

const MEASURE = [
  { icon: ClipboardCheck, title: 'Children who finish a world', text: 'How many complete every mission in their first world.' },
  { icon: MonitorSmartphone, title: 'Children who build their own agent', text: 'Not just following steps — making something of their own.' },
  { icon: Users, title: 'Children who join a team mission', text: 'Working with classmates and sharing the job between agents.' },
  { icon: Presentation, title: 'Your teacher’s rating', text: 'Your teacher rates every session. Their view decides as much as ours.' },
  { icon: BarChart3, title: 'Zero safety incidents', text: 'The one number that must always be zero.' },
];

export default function PilotPage() {
  return (
    <SchoolsShell title="Start with a pilot — try the AI Lab with one or two classes | TiEEdu for Schools" description="How a TiEEdu AI Lab pilot works: one or two classes, onboarding for your teachers, clear measures and a results report for the principal." path="/schools/pilot">
      <PageHero
        kicker="Pilot"
        src="pilot"
        title={
          <>
            See it work in your school <i className="text-[#0E4D3C]">before you decide.</i>
          </>
        }
        text="Start with one or two classes for a few weeks. Your teachers run it, we support them, and at the end you see clear results — from your own children."
        aside={
          <div className="flex flex-col gap-4 rounded-[28px] bg-[#0E4D3C] p-7 text-[#FAF6EE]">
            <CalendarCheck className="h-10 w-10 text-[#E2BF6E]" strokeWidth={1.5} aria-hidden />
            <span className="al-serif text-[34px] leading-[1.05]">What a pilot needs from you</span>
            <Ticks tone="dark" items={['One or two classes from Class 3 upwards', 'A computer lab or smart class for one period a week', 'One teacher who runs the period', 'One coordinator we can call']} />
          </div>
        }
      />

      <section className="border-b border-[#E7DDCB]">
        <div className={cn(wrap, 'flex flex-col gap-10 py-20 sm:py-24')}>
          <div className="flex flex-col gap-5">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>How it runs</span>
            <h2 className={h2}>A pilot, step by step.</h2>
          </div>
          <ol className="grid gap-4 md:grid-cols-5">
            {WEEKS.map((w, i) => (
              <li key={w.title} className="flex flex-col gap-3 rounded-[22px] border border-[#E7DDCB] bg-[#FFFDF8] p-5">
                <span className="flex items-center gap-3">
                  <span className="al-serif grid h-11 w-11 place-items-center rounded-full border-2 border-[#B98A2E] text-[20px] text-[#7A5A12]">{i + 1}</span>
                  <span className="text-[12px] font-bold uppercase tracking-wider text-[#7A5A12]">{w.when}</span>
                </span>
                <span className="text-[18px] font-semibold">{w.title}</span>
                <span className="text-[14px] leading-relaxed text-[#4F5A54]">{w.text}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-b border-[#E7DDCB] bg-[#F3ECDF]">
        <div className={cn(wrap, 'flex flex-col gap-10 py-20 sm:py-24')}>
          <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
            <div className="flex flex-col gap-5">
              <span className={cn(eyebrow, 'text-[#0E4D3C]')}>What we measure</span>
              <h2 className={h2}>Results you can see, not slogans.</h2>
            </div>
            <p className={lead}>We agree these measures with you before the pilot starts, and you get the numbers for your own classes at the end.</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {MEASURE.map((m) => (
              <li key={m.title} className="flex flex-col gap-3 rounded-[22px] bg-[#FFFDF8] p-5">
                <m.icon className="h-7 w-7 text-[#0E4D3C]" strokeWidth={1.5} aria-hidden />
                <span className="text-[17px] font-semibold">{m.title}</span>
                <span className="text-[14px] leading-relaxed text-[#4F5A54]">{m.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-b border-[#E7DDCB]">
        <div className={cn(wrap, 'grid gap-10 py-20 sm:py-24 lg:grid-cols-2 lg:items-center')}>
          <div className="flex flex-col gap-5">
            <span className={cn(eyebrow, 'text-[#0E4D3C]')}>
              <UserRound className="mr-2 inline h-4 w-4 align-[-2px]" aria-hidden />
              After the pilot
            </span>
            <h2 className={h2}>Grow at your own pace.</h2>
          </div>
          <div className="flex flex-col gap-5">
            <p className={lead}>If the results are right for you, we roll out class by class, set up your school’s admission tools and plan the year’s events with you. If not, you keep the report and the lessons your children learnt.</p>
            <p className="text-[15px] text-[#4F5A54]">Pilot length and terms are agreed with each school in the demo.</p>
          </div>
        </div>
      </section>

      <CtaBand title="Start with one class." text="Book a free demo and we will plan a pilot that fits your timetable." src="pilot" />
      <MorePages current="/schools/pilot" />
    </SchoolsShell>
  );
}

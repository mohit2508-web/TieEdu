import React from 'react';
import { ArrowRight, BadgeCheck, Inbox, Megaphone, MonitorPlay, Newspaper, PartyPopper, School, Sparkles, Users } from 'lucide-react';
import { CtaBand, MorePages, PageHero, SchoolsShell, eyebrow, h2, lead, wrap } from '@/components/schools/SchoolsShell';
import { ADMISSION_FLOW } from '@/lib/schools/content';
import { cn } from '@/lib/cn';

/**
 * /schools/admissions — the Admission Growth Engine (plan §14). These tools
 * are being built, so the page says so and promises no numbers. Area
 * exclusivity and the fee model wait for the owner (§12 items 21–22).
 */

const TOOLS = [
  { icon: Users, group: 'Bring parents to you', title: 'Free Saturday AI workshop kit', text: 'Invite children of your area to your campus. We give you the registration page, invite posters and WhatsApp messages, the workshop plan and certificates.' },
  { icon: Inbox, group: 'Bring parents to you', title: 'Admission leads list', text: 'Every enquiry from the workshop, your website and events in one list — with where it came from, the next call date and a WhatsApp button.' },
  { icon: Sparkles, group: 'Be seen', title: 'Weekly social media posts', text: 'Ready posts and short videos from real student work, with your logo. You approve every post.' },
  { icon: Megaphone, group: 'Be seen', title: 'Your logo on every share', text: 'Replay videos and certificates carry your school’s name. When parents share them, your name travels.' },
  { icon: Newspaper, group: 'Be seen', title: 'Launch and press kit', text: 'A press note, banner and standee designs and a launch-day plan for your AI Lab.' },
  { icon: MonitorPlay, group: 'Admission day', title: 'Reception screen', text: 'A live “AI Lab” display for your reception TV: agents built, this week’s top builders, new certificates.' },
  { icon: PartyPopper, group: 'Admission day', title: 'Open House kit', text: 'A script for student presenters, big-screen slides and a three-minute mission visiting children can try.' },
  { icon: School, group: 'Keep parents', title: 'Term reports and a yearly impact report', text: 'A branded growth report for every parent each term, and one beautiful report of your school’s year.' },
  { icon: BadgeCheck, group: 'Pride', title: 'AI-Ready School badge', text: 'A badge for your gate, brochure and website that anyone can verify on tieedu.in.' },
];

export default function AdmissionsPage() {
  const groups = Array.from(new Set(TOOLS.map((t) => t.group)));
  return (
    <SchoolsShell title="Grow your admissions with an AI Lab | TiEEdu for Schools" description="Free AI workshops on your campus, an admission leads list, weekly social posts, a reception screen and an Open House kit — the TiEEdu admission tools for partner schools." path="/schools/admissions">
      <PageHero
        kicker="Admissions"
        status="coming"
        src="admissions"
        title={
          <>
            More parents at your gate. <i className="text-[#0E4D3C]">More of them saying yes.</i>
          </>
        }
        text="Parents choose a school that is visibly ready for the future. Our admission tools help partner schools show it, bring new families to the campus and keep the ones they have."
      />

      <section className="border-b border-[#E7DDCB] bg-[#0E4D3C] text-[#FAF6EE]">
        <div className={cn(wrap, 'flex flex-col gap-10 py-20 sm:py-24')}>
          <div className="flex flex-col gap-5">
            <span className={cn(eyebrow, 'text-[#E2BF6E]')}>The path</span>
            <h2 className="al-serif text-[42px] leading-[1.02] tracking-[-0.5px] sm:text-[60px]">From a Saturday workshop to a full class.</h2>
          </div>
          <ol className="grid gap-4 md:grid-cols-5">
            {ADMISSION_FLOW.map((s, i) => (
              <li key={s.n} className="relative flex flex-col gap-3 rounded-[22px] border border-[#2C6B57] bg-[#125A46] p-5">
                <span className="al-serif text-[38px] leading-none text-[#E2BF6E]">{s.n}</span>
                <span className="text-[17px] font-semibold">{s.title}</span>
                <span className="text-[14px] leading-relaxed text-[#CFE0D7]">{s.text}</span>
                {i < ADMISSION_FLOW.length - 1 && <ArrowRight className="absolute -right-3.5 top-1/2 hidden h-6 w-6 -translate-y-1/2 rounded-full bg-[#0E4D3C] p-1 text-[#E2BF6E] md:block" aria-hidden />}
              </li>
            ))}
          </ol>
        </div>
      </section>

      {groups.map((g, gi) => (
        <section key={g} className={cn('border-b border-[#E7DDCB]', gi % 2 === 1 && 'bg-[#F3ECDF]')}>
          <div className={cn(wrap, 'grid gap-8 py-16 sm:py-20 lg:grid-cols-[0.7fr_1.3fr]')}>
            <div className="flex flex-col gap-3">
              <span className={cn(eyebrow, 'text-[#0E4D3C]')}>0{gi + 1}</span>
              <h2 className="al-serif text-[38px] leading-[1.02] sm:text-[48px]">{g}</h2>
            </div>
            <ul className="grid gap-4 md:grid-cols-2">
              {TOOLS.filter((t) => t.group === g).map((t) => (
                <li key={t.title} className="flex flex-col gap-3 rounded-[22px] border border-[#E7DDCB] bg-[#FFFDF8] p-6">
                  <t.icon className="h-8 w-8 text-[#0E4D3C]" strokeWidth={1.5} aria-hidden />
                  <span className="text-[19px] font-semibold">{t.title}</span>
                  <span className="text-[15px] leading-relaxed text-[#4F5A54]">{t.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ))}

      <section className="border-b border-[#E7DDCB]">
        <div className={cn(wrap, 'grid gap-8 py-16 lg:grid-cols-2 lg:items-center')}>
          <h2 className={h2}>Our promise.</h2>
          <p className={lead}>These tools are rolling out to partner schools this term. We will never quote you an admission number we cannot show — once partner schools have real results, we will share them with their permission.</p>
        </div>
      </section>

      <CtaBand title="Make your school the one parents talk about." text="Ask about the admission tools in a free demo." src="admissions" />
      <MorePages current="/schools/admissions" />
    </SchoolsShell>
  );
}
